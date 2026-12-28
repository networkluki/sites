// Shared helpers. Every browser test fails on a console error or warning, an uncaught exception, a
// dialog or a request to any other host (the page must make none).
import { test as base, expect } from "@playwright/test";

export const PAGE = "/sites/network-simulator/";
export const NS = "sites.network-simulator.";

export const test = base.extend({
  problems: [
    async ({ page }, use) => {
      const problems = [];
      // Browsers without a graphics card report their own slow reads of the finished picture; the page
      // cannot cause or avoid that message. Everything else counts.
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

/**
 * Opens the page with a fixed language and without animation. Most tests use the flat map, which has
 * the same functions as the 3D view and does not depend on how fast the machine draws.
 */
export async function open(page, { url = "", lang = "en", view = "flat", local = {} } = {}) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((items) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
  }, { [`${NS}lang`]: lang, [`${NS}view`]: view, ...local });
  await page.goto(PAGE + url);
  await expect(page.locator("html")).toHaveAttribute("data-ready", view);
}
export const run = (page, seconds) => page.evaluate((n) => window.__netsim.run(n), seconds);
export const net = (page) => page.evaluate(() => window.__netsim.net());
