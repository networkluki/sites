#!/usr/bin/env node
// Browser smoke test for the dashboard and every site in sites/manifest.json.
//
// Loads each page in headless Chromium from a local static server and fails on
// console errors, uncaught exceptions, failed requests and HTTP errors.
//
// Usage:
//   node tests/smoke.mjs              dashboard + all sites
//   node tests/smoke.mjs SLUG [...]   only the given sites
// Env:
//   CHROMIUM_PATH   use this Chromium binary instead of Playwright's own

import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NAV_TIMEOUT_MS = 15_000;
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(body);
}

async function handle(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method Not Allowed");
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch {
    return send(res, 400, "Bad Request");
  }
  const segments = pathname.split("/").filter(Boolean);
  if (pathname.includes("\0") || segments.some((s) => s.startsWith(".") || s === "node_modules")) {
    return send(res, 404, "Not Found");
  }

  let file = path.resolve(ROOT, ...segments);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return send(res, 404, "Not Found");
  try {
    if ((await stat(file)).isDirectory()) {
      if (!pathname.endsWith("/")) {
        res.writeHead(301, { Location: `${pathname}/` });
        return res.end();
      }
      file = path.join(file, "index.html");
    }
    const body = await readFile(file);
    return send(res, 200, req.method === "HEAD" ? undefined : body, TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream");
  } catch (error) {
    return error.code === "ENOENT" || error.code === "ENOTDIR" ? send(res, 404, "Not Found") : send(res, 500, "Internal Server Error");
  }
}

function startServer() {
  const server = createServer((req, res) => {
    handle(req, res).catch(() => send(res, 500, "Internal Server Error"));
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

async function loadTargets(slugs) {
  const manifest = JSON.parse(await readFile(path.join(ROOT, "sites", "manifest.json"), "utf8"));
  const sites = manifest.sites ?? [];
  const known = new Set(sites.map((s) => s.slug));
  const unknown = slugs.filter((s) => !known.has(s));
  if (unknown.length) throw new Error(`unknown site(s): ${unknown.join(", ")}`);

  const selected = slugs.length ? sites.filter((s) => slugs.includes(s.slug)) : sites;
  const targets = selected.map((s) => ({ name: s.slug, url: `/${s.path}` }));
  if (!slugs.length) targets.unshift({ name: "dashboard", url: "/", expectCards: sites.length });
  return targets;
}

async function visit(browser, origin, target) {
  const problems = [];
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("console", (msg) => {
    if (msg.type() === "error") problems.push(`console error: ${msg.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`uncaught exception: ${error.message}`));
  page.on("requestfailed", (req) => problems.push(`request failed: ${req.url()} (${req.failure()?.errorText ?? "unknown"})`));
  page.on("response", (res) => {
    if (res.status() >= 400) problems.push(`HTTP ${res.status()}: ${res.url()}`);
  });

  try {
    const response = await page.goto(origin + target.url, { waitUntil: "networkidle", timeout: NAV_TIMEOUT_MS });
    if (!response) problems.push("no response for the page");
    if (target.expectCards !== undefined) {
      const cards = await page.locator("[data-site-card]").count();
      if (cards !== target.expectCards) problems.push(`dashboard shows ${cards} card(s), manifest has ${target.expectCards}`);
    }
  } catch (error) {
    problems.push(`navigation: ${error.message.split("\n")[0]}`);
  } finally {
    await context.close();
  }
  return problems;
}

async function main() {
  const targets = await loadTargets(process.argv.slice(2));
  const server = await startServer();
  const origin = `http://127.0.0.1:${server.address().port}`;
  const launchOptions = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {};
  const browser = await chromium.launch(launchOptions);

  let failed = 0;
  try {
    for (const target of targets) {
      const problems = await visit(browser, origin, target);
      if (problems.length) {
        failed += 1;
        console.log(`FAIL ${target.name} (${target.url})`);
        for (const problem of problems) console.log(`     - ${problem}`);
      } else {
        console.log(`ok   ${target.name} (${target.url})`);
      }
    }
  } finally {
    await browser.close();
    server.close();
  }

  console.log(`${failed ? "FAIL" : "OK"}: ${targets.length - failed}/${targets.length} page(s) passed`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((error) => {
  console.error(`error: ${error.message}`);
  process.exitCode = 2;
});
