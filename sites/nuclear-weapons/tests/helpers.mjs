// Shared helpers. Every browser test fails on a console error or warning, an uncaught exception, a
// dialog or a request to any other host (the page must make none).
import { test as base, expect } from "@playwright/test";

export const PAGE = "/sites/nuclear-weapons/";
export const NS = "sites.nuclear-weapons.";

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

/** Opens the page with a fixed language and without map animation, and waits for the map data. */
export async function open(page, { url = "", lang = "en", ready = "true", local = {} } = {}) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((items) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
  }, { [`${NS}lang`]: lang, ...local });
  await page.goto(PAGE + url);
  await expect(page.locator("html")).toHaveAttribute("data-ready", ready);
}
export const state = (page) => page.evaluate(() => window.__nuclear.state());
