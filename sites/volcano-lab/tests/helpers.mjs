// Shared helpers for the browser tests. Every test fails on a console error or warning, an
// uncaught exception, a dialog or a request to any other host (the page must make none).
import { test as base, expect } from "@playwright/test";
import { LAND } from "../terrain.js";

export const PAGE = "/sites/volcano-lab/";
export const NS = "sites.volcano-lab";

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
      // FRAME_DELAY=150 delays every animation frame, to prove that no test depends on a fast one.
      const delay = Number(process.env.FRAME_DELAY || 0);
      if (delay > 0) {
        await page.addInitScript((ms) => {
          const raf = window.requestAnimationFrame.bind(window);
          const timers = new Map();
          let next = 1;
          window.requestAnimationFrame = (callback) => {
            const id = next++;
            timers.set(id, window.setTimeout(() => raf(callback), ms));
            return id;
          };
          window.cancelAnimationFrame = (id) => window.clearTimeout(timers.get(id));
        }, delay);
      }
      await use(problems);
      expect(problems, "console problems, dialogs or outside requests").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/**
 * Opens the page (optionally with a hash, and with localStorage seeded once per test) and waits
 * until everything has been drawn. lang: null leaves the choice to the browser's languages.
 */
export async function open(page, { hash = "", local = null, lang = "en" } = {}) {
  const items = { ...(lang ? { [`${NS}.lang`]: lang } : {}), ...(local ?? {}) };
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
}

/** Seconds of playback since the start, as the page keeps them. */
export const time = async (page) => Number(await page.locator("#sim").getAttribute("data-time"));

/** Presses Step n times (0.5 s each) inside the page, so that nothing depends on the clock on the wall. */
export const step = (page, n = 1) =>
  page.evaluate((count) => {
    for (let i = 0; i < count; i += 1) document.getElementById("step").click();
  }, n);

/** Text of a reading, for example out(page, "plume"). */
export const out = (page, key) => page.locator(`#out-${key}`).textContent();
export const style = (page) => page.locator("#sim").getAttribute("data-style");

/** Scrolls to the map and waits until it has been worked out. */
export async function openMap(page) {
  await page.locator("#map").scrollIntoViewIfNeeded();
  await page.locator("#map-stage").scrollIntoViewIfNeeded();
  await expect(page.locator("#map-stage")).toHaveAttribute("data-ready", "true");
}
/** Clicks a place of the landscape (km) on the map. */
export async function clickLand(page, x, y) {
  const box = await page.locator("#map-view").boundingBox();
  await page.locator("#map-view").click({ position: { x: ((x - LAND.x0) / LAND.width) * box.width, y: ((y - LAND.y0) / LAND.height) * box.height } });
}

/** Waits for `count` animation frames in the page. */
export const frames = (page, count = 3) =>
  page.evaluate(
    (n) =>
      new Promise((resolve) => {
        let left = n;
        const next = () => (left-- > 0 ? window.requestAnimationFrame(next) : resolve());
        next();
      }),
    count,
  );

/** A checksum of the picture and the number of different colours in a grid of sample points. */
export const picture = (page, id = "view") =>
  page.evaluate((name) => {
    const canvas = document.getElementById(name);
    // Read from a copy made for reading, so that the page's own canvas is left as the page made it.
    const copy = document.createElement("canvas");
    copy.width = canvas.width;
    copy.height = canvas.height;
    const context = copy.getContext("2d", { willReadFrequently: true });
    context.drawImage(canvas, 0, 0);
    const data = context.getImageData(0, 0, copy.width, copy.height).data;
    let sum = 0;
    const colours = new Set();
    for (let i = 0; i < data.length; i += 4) {
      sum = (sum * 31 + data[i] * 3 + data[i + 1] * 5 + data[i + 2] * 7) >>> 0;
      if ((i / 4) % 53 === 0) colours.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
    }
    return { sum, colours: colours.size, width: canvas.width, height: canvas.height };
  }, id);

export const playing = (page) => page.locator("html").getAttribute("data-playing");

export const stored = (page, key) => page.evaluate((k) => window.localStorage.getItem(k), `${NS}.${key}`);
export const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Text that must never reach the screen. */
export async function expectNoBrokenNumbers(page) {
  const bad = await page.evaluate(() => {
    const found = [];
    const walker = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.nodeValue;
      if (/\bNaN\b|\bundefined\b|Infinity|\[object /.test(text)) found.push(text.trim().slice(0, 60));
    }
    return found;
  });
  expect(bad, "NaN, undefined or Infinity on the page").toEqual([]);
}
