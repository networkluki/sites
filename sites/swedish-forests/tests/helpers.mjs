// Shared helpers for the browser tests of "Sweden's forests".
import { expect } from "@playwright/test";

export const URL_PATH = "/sites/swedish-forests/";
export const KEY_LANG = "sites.swedish-forests.lang";

/**
 * Collects console errors and warnings, uncaught exceptions and any request that leaves
 * the local server (the page must never use the network beyond its own files). Requests to
 * other origins are aborted, so a test can never reach the real network.
 */
export async function watch(page, { allow = [] } = {}) {
  const problems = [];
  await page.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, (route) => {
    problems.push(`external request: ${route.request().url()}`);
    return route.abort();
  });
  page.on("console", (msg) => {
    const text = msg.text();
    if ((msg.type() === "error" || msg.type() === "warning") && !allow.some((re) => re.test(text))) problems.push(`${msg.type()}: ${text}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

/** Loads the page and waits until the map is drawn (or has failed). */
export async function ready(page, hash = "", { map = "ready" } = {}) {
  await page.goto(URL_PATH + hash);
  await expect(page.locator("#map-frame")).toHaveAttribute("data-state", map);
}

/** A point inside a county's shape on screen (the centre of its box can be outside it). */
export async function pointIn(page, code) {
  await page.locator(`#map-svg path[data-code="${code}"]`).scrollIntoViewIfNeeded();
  const point = await page.evaluate((code) => {
    const path = document.querySelector(`#map-svg path[data-code="${code}"]`);
    const box = path.getBoundingClientRect();
    for (let fy = 0.5, n = 0; n < 9; n += 1, fy = 0.5 + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 0.1) {
      for (const fx of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
        const x = box.left + box.width * fx;
        const y = box.top + box.height * fy;
        if (document.elementFromPoint(x, y) === path) return { x, y };
      }
    }
    return null;
  }, code);
  expect(point, `no visible point inside county ${code}`).not.toBeNull();
  return point;
}
