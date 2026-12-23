// Shared helpers for the browser tests. Every test fails on a console error or warning, an
// uncaught exception, a dialog or a request to any other host (the page must make none).
import { test as base, expect } from "@playwright/test";

export const PAGE = "/sites/dinosaurs/";
export const NS = "sites.dinosaurs";
export const test = base.extend({
  problems: [
    async ({ page }, use) => {
      const problems = [];
      page.on("console", (msg) => { if (["error", "warning"].includes(msg.type())) problems.push(`${msg.type()}: ${msg.text()}`); });
      page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
      page.on("dialog", (dialog) => {
        problems.push(`dialog: ${dialog.type()} ${dialog.message()}`);
        dialog.dismiss().catch(() => {});
      });
      await page.route((url) => url.hostname !== "127.0.0.1", (route) => {
        problems.push(`request to another host: ${route.request().url()}`);
        return route.abort();
      });
      // FRAME_DELAY=150 delays every animation frame, to prove that no test depends on a fast one.
      const delay = Number(process.env.FRAME_DELAY || 0);
      if (delay > 0) await page.addInitScript((ms) => {
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (callback) => window.setTimeout(() => raf(callback), ms);
      }, delay);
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
    if (window.location.protocol === "about:") return; // no storage there
    if (window.sessionStorage.getItem("__test-seeded")) return;
    window.sessionStorage.setItem("__test-seeded", "1");
    for (const [key, value] of Object.entries(seed)) window.localStorage.setItem(key, value);
  }, items);
  await page.goto(PAGE + hash);
  await ready(page);
}
export const ready = (page) => expect(page.locator("html")).toHaveAttribute("data-ready", "true");
export const stored = (page, key) => page.evaluate((k) => window.localStorage.getItem(k), `${NS}.${key}`);
export const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** The ids in the picture, in the order of the select beside it. */
export const lineup = (page) => page.locator("#chosen option").evaluateAll((list) => list.map((o) => o.value));
export const item = (page, id) => page.locator(`#stage [data-item="${id}"]`);
/** The drawn outline of an item without feathers, in CSS pixels: what is seen, not what the code says. */
export const drawn = (page, id) => page.evaluate((name) => {
  const boxes = [...document.querySelectorAll(`#stage [data-item="${name}"] .part`)].map((p) => p.getBoundingClientRect());
  const left = Math.min(...boxes.map((b) => b.left));
  return { left, width: Math.max(...boxes.map((b) => b.right)) - left, height: Math.max(...boxes.map((b) => b.bottom)) - Math.min(...boxes.map((b) => b.top)) };
}, id);

/** Text that must never reach the screen. */
export async function expectNoBrokenText(page) {
  const bad = await page.evaluate(() => {
    const found = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) if (/\bNaN\b|\bundefined\b|Infinity|\[object |\{\w+\}/.test(walker.currentNode.nodeValue)) found.push(walker.currentNode.nodeValue.trim().slice(0, 60));
    for (const el of document.querySelectorAll("[aria-label]")) if (!el.getAttribute("aria-label").trim() || /NaN|undefined|\{\w+\}/.test(el.getAttribute("aria-label"))) found.push(`label: ${el.getAttribute("aria-label")}`);
    for (const el of document.querySelectorAll("svg [d], svg [transform]")) if (/NaN|undefined|Infinity/.test(`${el.getAttribute("d")}${el.getAttribute("transform")}`)) found.push("path");
    return found;
  });
  expect(bad, "broken text on the page").toEqual([]);
}
