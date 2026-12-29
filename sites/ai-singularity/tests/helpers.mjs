// Shared helpers. Every browser test fails on a console error or warning, an uncaught exception, a
// dialog or a request to any other host (the page must make none).
import { test as base, expect } from "@playwright/test";

export const PAGE = "/sites/ai-singularity/";
export const NS = "sites.ai-singularity.";

export const test = base.extend({
  problems: [
    async ({ page }, use) => {
      const problems = [];
      page.on("console", (m) => ["error", "warning"].includes(m.type()) && problems.push(`${m.type()}: ${m.text()}`));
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
/** Moves the experiment n steps of 1/60 s, without waiting for the clock. */
export const run = (page, n) => page.evaluate((x) => window.__aiSingularity.run(x), n);
export const state = (page) => page.evaluate(() => window.__aiSingularity.state());
