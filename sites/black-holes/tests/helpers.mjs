// Shared helpers for the browser tests. Every test fails on a console error or warning, an
// uncaught exception, a dialog or a request to any other host (the page must make none).
import { test as base, expect } from "@playwright/test";

export const PAGE = "/sites/black-holes/";
export const NS = "sites.black-holes";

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
 * Opens the page (optionally with a hash, and with localStorage seeded once per test) and waits
 * until everything has been drawn. `lang: null` leaves the language to the browser.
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

/** The number a demo output carries in data-value. */
export async function value(page, demo, out) {
  const text = await page.locator(`#demo-${demo} [data-out="${out}"]`).getAttribute("data-value");
  return text === null ? null : Number(text);
}

export const out = (page, demo, name) => page.locator(`#demo-${demo} [data-out="${name}"]`);

/** Text that must never reach the screen. */
export const BROKEN_TEXT = /\bNaN\b|Infinity|undefined|\[object|r_s|k_B/;

/** Makes the page believe its tab was hidden (or shown again) and fires the event. */
export async function setHidden(page, hidden) {
  await page.evaluate((state) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => state });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (state ? "hidden" : "visible") });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

/** True when the top of the element is within the window. */
export async function inView(locator) {
  return locator.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return box.top >= -2 && box.top < window.innerHeight;
  });
}
