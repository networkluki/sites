// Shared helpers. Every browser test fails on a console error or warning, an uncaught exception, a
// dialog or a request to any other host (the page must make none).
import { test as base, expect } from "@playwright/test";

export const PAGE = "/sites/engine-lab/";
export const NS = "sites.engine-lab.";

export const test = base.extend({
  problems: [
    async ({ page }, use) => {
      const problems = [];
      // Headless Chromium's software graphics prints a performance note of its own; it does not come from the page.
      const driverNote = /GL Driver Message \(OpenGL, Performance, .*GPU stall due to ReadPixels/;
      page.on("console", (m) => ["error", "warning"].includes(m.type()) && !driverNote.test(m.text()) && problems.push(`${m.type()}: ${m.text()}`));
      page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
      page.on("dialog", (d) => {
        problems.push(`dialog: ${d.message()}`);
        d.dismiss().catch(() => {});
      });
      await page.route((url) => url.hostname !== "127.0.0.1", (route) => {
        problems.push(`request to another host: ${route.request().url()}`);
        return route.abort();
      });
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** Opens the page with a fixed language. With reduced motion nothing starts by itself. */
export async function open(page, { url = "", lang = "en", motion = "reduce", local = {} } = {}) {
  await page.emulateMedia({ reducedMotion: motion });
  await page.addInitScript((items) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
  }, { [`${NS}lang`]: lang, ...local });
  await page.goto(PAGE + url);
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
}
export const k = (page, key) => page.locator(`[data-k="${key}"]`);
export const hud = (page, key) => page.locator(`#hud-${key} dd`);
export const set = (page, key, value) => k(page, key).evaluate((el, v) => {
  el.value = String(v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}, value);
/** Calls a function on the hook that the page leaves for the tests. */
export const run = (page, n) => page.evaluate((x) => window.__site.run(x), n);
export const state = (page) => page.evaluate(() => window.__site.state());
/** How many different colours the canvas shows; an empty one shows a single colour. */
export const colours = (page, id = "canvas") => page.locator(`#${id}`).evaluate((c) => {
  const copy = new OffscreenCanvas(c.width, c.height).getContext("2d", { willReadFrequently: true });
  copy.drawImage(c, 0, 0);
  const { data } = copy.getImageData(0, 0, c.width, c.height);
  const seen = new Set();
  for (let i = 0; i < data.length; i += 4 * 7) seen.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
  return seen.size;
});
/** Everything that sticks out to the right, and every control smaller than 44 px. */
export const layout = (page) => page.evaluate(() => {
  const wide = [...document.querySelectorAll("main *, header *")].filter((el) => el.checkVisibility() && !el.closest(".sr, .scroll") && !(el instanceof SVGElement && el.ownerSVGElement) && el.getBoundingClientRect().right > innerWidth + 0.5).map((el) => `${el.tagName}.${el.className}`);
  const small = [...document.querySelectorAll("button, select, input, textarea, summary, .back, .go")].filter((el) => el.checkVisibility()).filter((el) => {
    const b = (el.type === "checkbox" ? el.closest("label") : el).getBoundingClientRect();
    return b.height < 43.5 || b.width < 43.5;
  }).map((el) => `${el.tagName} ${el.dataset.k ?? el.className}`);
  return { wide, small, over: document.documentElement.scrollWidth - innerWidth };
});
