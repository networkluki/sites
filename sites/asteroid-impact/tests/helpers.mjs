// Shared helpers for the browser tests. Every test fails on a console error or warning, an
// uncaught exception, a dialog or a request to any other host (the page must make none).
import { test as base, expect } from "@playwright/test";

export const PAGE = "/sites/asteroid-impact/";
export const NS = "sites.asteroid-impact";

export const test = base.extend({
  problems: [
    async ({ page }, use) => {
      const problems = [];
      page.on("console", (msg) => {
        if (msg.type() === "error" || msg.type() === "warning") problems.push(`${msg.type()}: ${msg.text()}`);
      });
      page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
      page.on("dialog", (dialog) => {
        problems.push(`dialog: ${dialog.type()} ${dialog.message()}`);
        dialog.dismiss().catch(() => {});
      });
      await page.route(
        (url) => url.hostname !== "127.0.0.1",
        (route) => {
          problems.push(`request to another host: ${route.request().url()}`);
          return route.abort();
        },
      );
      await use(problems);
      expect(problems, "console problems, dialogs or outside requests").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/**
 * Opens the page (optionally with a hash and with localStorage seeded once) and waits until the
 * map data has been loaded and checked.
 */
export async function open(page, { hash = "", local = null, lang = "en" } = {}) {
  const items = { [`${NS}.lang`]: lang, ...(local ?? {}) };
  await page.addInitScript((seed) => {
    if (window.sessionStorage.getItem("__test-seeded")) return;
    window.sessionStorage.setItem("__test-seeded", "1");
    for (const [key, value] of Object.entries(seed)) {
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
    }
  }, items);
  await page.goto(PAGE + hash);
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await expect(page.locator("html")).toHaveAttribute("data-maps", /ready|failed/);
}

/** The model's current result, zones, view and point (read-only snapshot from the page). */
export const snapshot = (page) => page.evaluate(() => window.__impact.snapshot());

/** Waits until the map has been drawn at least `n` times more than `before`. */
export async function drawnAfter(page, before) {
  await expect.poll(async () => Number(await page.locator("#map").getAttribute("data-drawn"))).toBeGreaterThan(before);
}

/** Counts painted (non-background) colours in the map canvas: proof that something was drawn. */
export function canvasColours(page) {
  return page.evaluate(() => {
    const source = document.getElementById("map");
    const copy = document.createElement("canvas");
    copy.width = source.width;
    copy.height = source.height;
    const ctx = copy.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(source, 0, 0);
    const data = ctx.getImageData(0, 0, copy.width, copy.height).data;
    const colours = new Set();
    for (let i = 0; i < data.length && colours.size < 200; i += 16) colours.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
    return colours.size;
  });
}

/** The colour of the map canvas at CSS pixel (x, y). */
export function pixelAt(page, x, y) {
  return page.evaluate(
    ([px, py]) => {
      const c = document.getElementById("map");
      const dpr = c.width / c.getBoundingClientRect().width;
      const copy = document.createElement("canvas");
      copy.width = c.width;
      copy.height = c.height;
      const ctx = copy.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(c, 0, 0);
      return Array.from(ctx.getImageData(Math.round(px * dpr), Math.round(py * dpr), 1, 1).data);
    },
    [x, y],
  );
}
