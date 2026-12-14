// Shared helpers for the Site editor end-to-end tests.
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { execFile } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect } from "@playwright/test";

export const URL = "/sites/site-editor/";
const SITE = new globalThis.URL("../", import.meta.url);

/** Serve CDN requests from the vendored copies (never the real network). */
export async function mockCdn(page, { log = [] } = {}) {
  if (process.env.SE_SLOW_RAF) {
    // Timing check (CI lesson): every animation frame arrives 150 ms late, in every frame.
    await page.addInitScript(() => {
      const r = requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => setTimeout(() => r(cb), 150);
      window.cancelAnimationFrame = (id) => clearTimeout(id);
    });
  }
  const files = {
    "/npm/bootstrap@5.3.9/dist/css/bootstrap.min.css": ["vendor/bootstrap/bootstrap.min.css", "text/css"],
    "/npm/bootstrap@5.3.9/dist/js/bootstrap.bundle.min.js": ["vendor/bootstrap/bootstrap.bundle.min.js", "text/javascript"],
    "/npm/alpinejs@3.17.6/dist/cdn.min.js": ["vendor/alpinejs/cdn.min.js", "text/javascript"],
    "/npm/aos@2.3.4/dist/aos.js": ["vendor/aos/aos.js", "text/javascript"],
    "/npm/aos@2.3.4/dist/aos.css": ["vendor/aos/aos.css", "text/css"],
  };
  await page.route("https://**/*", async (route) => {
    const u = new globalThis.URL(route.request().url());
    log.push(u.href);
    const hit = u.hostname === "cdn.jsdelivr.net" ? files[u.pathname] : null;
    if (hit) {
      const body = await readFile(new globalThis.URL(hit[0], SITE));
      return route.fulfill({ status: 200, body, headers: { "content-type": hit[1], "access-control-allow-origin": "*" } });
    }
    return route.fulfill({ status: 404, body: "not mocked", headers: { "access-control-allow-origin": "*" } });
  });
  return log;
}

/** Collect console errors and page errors (from every frame). */
export function watchErrors(page) {
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  return errors;
}

/** Open the editor in a fresh context and create a project from a template (or blank). */
export async function openEditor(page, { template = "saas", name = null } = {}) {
  await mockCdn(page);
  await page.goto(URL);
  await page.waitForSelector("html[data-ready]");
  const button = page.locator(`[data-template="${template}"]`);
  await expect(button).toBeVisible();
  if (name) await page.locator("#new-name").fill(name);
  await button.click();
  await expect(page.locator("#dialog")).not.toBeVisible();
  await expect(canvas(page).locator("h1").first()).toBeVisible();
  await expect(page.locator("#save-status")).toHaveText(/Saved/);
}

export const canvas = (page) => page.frameLocator('iframe[name="se-design"]');
export const runFrame = (page) => page.frameLocator('iframe[name="se-run"]').last();

export function designFrame(page) {
  return page.frames().find((f) => f.name() === "se-design");
}

export async function pageText(page, path = null) {
  return page.evaluate((p) => { const ctx = window.__siteEditor; return ctx.app.project.files[p || ctx.app.page].text; }, path);
}

/**
 * Click an element on the canvas and wait until the editor has selected it (the selection
 * arrives by postMessage, so it is asynchronous). label: text expected in the overlay tag.
 */
export async function selectInCanvas(page, selector, label, opts = {}) {
  await canvas(page).locator(selector).first().click(opts);
  await expect(page.locator("#overlay .tag")).toContainText(label);
}

/** Wait until the overlay shows the given selection label. */
export async function expectSelected(page, label) {
  await expect(page.locator("#overlay .tag")).toContainText(label);
}

/** Download the export zip and unpack it with Python's zipfile (a standard tool). */
export async function downloadZip(page, trigger) {
  const [download] = await Promise.all([page.waitForEvent("download"), trigger()]);
  const dir = await mkdtemp(path.join(tmpdir(), "site-editor-zip-"));
  const file = path.join(dir, "export.zip");
  await download.saveAs(file);
  const script = [
    "import json, sys, zipfile",
    "z = zipfile.ZipFile(sys.argv[1])",
    "bad = z.testzip()",
    "out = {'bad': bad, 'names': z.namelist(), 'text': {}}",
    "for n in z.namelist():",
    "    if n.endswith(('.html', '.css', '.js', '.txt', '.svg')):",
    "        out['text'][n] = z.read(n).decode('utf-8')",
    "print(json.dumps(out))",
  ].join("\n");
  const scriptFile = path.join(dir, "unzip_check.py");
  await writeFile(scriptFile, script);
  const result = await new Promise((resolve, reject) => {
    execFile("python3", ["-I", scriptFile, file], { maxBuffer: 64 * 1024 * 1024 }, (err, stdout) => (err ? reject(err) : resolve(JSON.parse(stdout))));
  });
  result.bytes = await readFile(file);
  await rm(dir, { recursive: true, force: true });
  return { ...result, filename: download.suggestedFilename() };
}

/** Drag with the mouse from one point to another in small steps. */
export async function mouseDrag(page, from, to, steps = 12) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 10, from.y + 2, { steps: 2 });
  await page.mouse.move(to.x, to.y, { steps });
  await page.waitForTimeout(150);
  await page.mouse.move(to.x + 1, to.y + 1);
  await page.mouse.up();
}

/** Bounding box, waiting while the element is briefly replaced by a re-render. */
export async function box(locator) {
  let b = null;
  await expect.poll(async () => { b = await locator.boundingBox(); return b !== null; }).toBe(true);
  return b;
}

export async function center(locator) {
  const b = await box(locator);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

/** Point in page coordinates for an element inside the design canvas. */
export async function canvasPoint(page, selector, fx = 0.5, fy = 0.5) {
  const frameEl = page.locator('iframe[name="se-design"]');
  const fb = await box(frameEl);
  const b = await box(canvas(page).locator(selector).first());
  // boundingBox() inside a frame is already in page coordinates.
  return { x: b.x + b.width * fx, y: b.y + b.height * fy, frame: fb };
}
