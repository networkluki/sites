// Shared helpers for the browser tests. Every test fails on a console error or warning, an
// uncaught exception, a dialog or a request to any other host (the page must make none).
import { test as base, expect } from "@playwright/test";

export const PAGE = "/sites/learn-data-science/";
export const NS = "sites.learn-data-science";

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
 * until the first view has been drawn.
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
}

/** The text of a measure (an element with data-out). */
export const out = (page, key) => page.locator(`[data-out="${key}"]`);

/** Sets a native slider with the keyboard-equivalent path: focus, set the value, fire input. */
export async function setSlider(page, selector, value) {
  await page.locator(selector).evaluate((el, v) => {
    el.value = String(v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
}

export const stored = (page, key) => page.evaluate((k) => window.localStorage.getItem(k), `${NS}.${key}`);
export const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
