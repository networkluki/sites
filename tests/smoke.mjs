#!/usr/bin/env node
// Browser smoke test for the dashboard and every site in sites/manifest.json.
//
// Loads each page in headless Chromium from a local static server and fails on
// console errors, uncaught exceptions, failed requests and HTTP errors.
//
// Each page is loaded twice: once as a 1280 x 800 desktop and once as a touch
// phone (320 x 640, then turned to 844 x 390). At every size the page must not
// scroll sideways, and on the touch screen every control must offer a target of
// at least 24 x 24 CSS px (WCAG 2.2, 2.5.8). Links inside running text and
// disabled or hidden controls are exempt; a checkbox or radio counts its label.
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
const QUIET_MS = 500; // the same quiet period as Playwright's "networkidle"
const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 320, height: 640 };
const PHONE_LANDSCAPE = { width: 844, height: 390 };
const MIN_TARGET_PX = 24;
const MAX_SMALL_TARGETS_REPORTED = 5;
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

// Runs in the page. Returns layout problems at the current viewport size.
function measureLayout({ checkTargets, minTarget, maxReported }) {
  const problems = [];
  const root = document.documentElement;
  const overflow = root.scrollWidth - root.clientWidth;
  if (overflow > 0) {
    // Name the innermost elements that reach past the right edge, so a failure on another
    // machine (other fonts, slower timing) says what to fix.
    const edge = root.clientWidth + 0.5;
    const past = [...document.body.querySelectorAll("*")].filter((el) => el.getBoundingClientRect().right > edge);
    const innermost = past.filter((el) => !past.some((other) => other !== el && el.contains(other)));
    const named = innermost.slice(0, 3).map((el) => {
      const box = el.getBoundingClientRect();
      const cls = typeof el.className === "string" && el.className.trim() ? `.${el.className.trim().split(/\s+/).join(".")}` : "";
      const text = (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 30);
      const font = getComputedStyle(el).fontFamily.split(",")[0];
      return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${cls} right=${Math.round(box.right)}${text ? ` "${text}"` : ""} (font ${font})`;
    });
    problems.push(`scrolls sideways by ${overflow} px${named.length ? `: ${named.join("; ")}` : ""}`);
  }
  if (!checkTargets) return problems;

  const hidden = (el) => {
    for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden" || style.clip !== "auto") return true;
      if (node.inert || node.getAttribute("aria-hidden") === "true") return true;
    }
    return false;
  };
  const describe = (el) => {
    const text = (el.getAttribute("aria-label") || el.textContent || el.value || "").trim().replace(/\s+/g, " ").slice(0, 30);
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${text ? ` "${text}"` : ""}`;
  };

  const small = [];
  const controls = "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=link]";
  for (const el of document.querySelectorAll(controls)) {
    if (el.disabled || getComputedStyle(el).display === "inline" || el.closest("p")) continue;
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height || hidden(el)) continue;
    let { width, height } = box;
    if (el.matches("input[type=checkbox], input[type=radio]")) {
      const label = el.closest("label") ?? el.labels?.[0];
      if (label) {
        const labelBox = label.getBoundingClientRect();
        width = Math.max(width, labelBox.width);
        height = Math.max(height, labelBox.height);
      }
    }
    // Half a pixel of slack for font rendering differences between machines.
    if (width < minTarget - 0.5 || height < minTarget - 0.5) small.push(`${describe(el)} ${Math.round(width)}x${Math.round(height)}`);
  }
  if (small.length) {
    const more = small.length > maxReported ? ` (+${small.length - maxReported} more)` : "";
    problems.push(`${small.length} touch target(s) under ${minTarget} px: ${small.slice(0, maxReported).join("; ")}${more}`);
  }
  return problems;
}

async function checkLayout(page, label, checkTargets, problems) {
  // Let resize handlers and the next frame settle before measuring.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const found = await page.evaluate(measureLayout, { checkTargets, minTarget: MIN_TARGET_PX, maxReported: MAX_SMALL_TARGETS_REPORTED });
  for (const problem of found) problems.push(`${label}: ${problem}`);
}

// Records problems until the returned stop() is called. Call it once the checks are done:
// closing the context aborts requests still in flight (the dashboard's live previews keep
// loading nested frames), and an abort the test itself causes is not a problem of the page.
function watch(page, prefix, problems) {
  let stopped = false;
  const add = (problem) => {
    if (!stopped) problems.push(`${prefix}${problem}`);
  };
  page.on("console", (msg) => {
    if (msg.type() === "error") add(`console error: ${msg.text()}`);
  });
  page.on("pageerror", (error) => add(`uncaught exception: ${error.message}`));
  page.on("requestfailed", (req) => add(`request failed: ${req.url()} (${req.failure()?.errorText ?? "unknown"})`));
  page.on("response", (res) => {
    if (res.status() >= 400) add(`HTTP ${res.status()}: ${res.url()}`);
  });
  return () => {
    stopped = true;
  };
}

// Loads a page and waits until no request from any of its frames has been in flight for
// QUIET_MS, all within NAV_TIMEOUT_MS. Playwright's own waitUntil "networkidle" is not used:
// on the dashboard, when several WebGL previews start at once, it was seen to stay pending
// for frames with nothing in flight (no open request in Playwright's request events or in
// Chromium's network events), in Chrome 153 and 158 alike. Counting requests here keeps
// the same rule - everything finished, then a quiet network - without that stall.
async function gotoAndSettle(page, url) {
  const deadline = Date.now() + NAV_TIMEOUT_MS;
  const inflight = new Set();
  let lastActivity = Date.now();
  page.on("request", (req) => {
    inflight.add(req);
    lastActivity = Date.now();
  });
  const done = (req) => {
    inflight.delete(req);
    lastActivity = Date.now();
  };
  page.on("requestfinished", done);
  page.on("requestfailed", done);

  const response = await page.goto(url, { waitUntil: "load", timeout: NAV_TIMEOUT_MS });
  while (inflight.size > 0 || Date.now() - lastActivity < QUIET_MS) {
    if (Date.now() > deadline) {
      const open = [...inflight].slice(0, 3).map((req) => req.url());
      const what = open.length ? `still loading ${open.join(", ")}` : "requests kept starting";
      throw new Error(`network not quiet after ${NAV_TIMEOUT_MS} ms: ${what}`);
    }
    await page.waitForTimeout(100);
  }
  return response;
}

// Keeps the smoke test off the real network. Some pages call public APIs as soon as they
// load (world-dashboard: news, weather, rates, crypto); reaching them from a test would make
// CI depend on third parties and their rate limits, and send them traffic on every run.
// Every request to another origin than the local test server is therefore answered here
// with an empty JSON object (CORS allowed), so such a page shows its own "no data" state.
async function isolate(context, origin) {
  await context.route(
    (url) => url.origin !== origin,
    (route) =>
      route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "{}" }),
  );
}

async function visit(browser, origin, target) {
  const problems = [];

  // Desktop: load errors, the dashboard's card count and the wide layout.
  const desktop = await browser.newContext({ viewport: DESKTOP });
  await isolate(desktop, origin);
  let stopDesktop = () => {};
  try {
    const page = await desktop.newPage();
    stopDesktop = watch(page, "", problems);
    const response = await gotoAndSettle(page, origin + target.url);
    if (!response) problems.push("no response for the page");
    if (target.expectCards !== undefined) {
      const cards = await page.locator("[data-site-card]").count();
      if (cards !== target.expectCards) problems.push(`dashboard shows ${cards} card(s), manifest has ${target.expectCards}`);
    }
    await checkLayout(page, `${DESKTOP.width}x${DESKTOP.height}`, false, problems);
  } catch (error) {
    problems.push(`navigation: ${error.message.split("\n")[0]}`);
  } finally {
    stopDesktop();
    await desktop.close();
  }

  // Touch phone, upright and then turned sideways.
  const phone = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true, reducedMotion: "reduce" });
  await isolate(phone, origin);
  let stopPhone = () => {};
  try {
    const page = await phone.newPage();
    stopPhone = watch(page, "phone: ", problems);
    await gotoAndSettle(page, origin + target.url);
    await checkLayout(page, `${PHONE.width}x${PHONE.height} touch`, true, problems);
    await page.setViewportSize(PHONE_LANDSCAPE);
    await checkLayout(page, `${PHONE_LANDSCAPE.width}x${PHONE_LANDSCAPE.height} touch`, true, problems);
  } catch (error) {
    problems.push(`phone: ${error.message.split("\n")[0]}`);
  } finally {
    stopPhone();
    await phone.close();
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
