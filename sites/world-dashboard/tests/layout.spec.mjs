// Layout at phone, landscape-phone, desktop and wide sizes, with every widget filled from
// mocked data: no sideways scrolling, 44 px touch targets on touch screens, a sticky "now"
// bar, the right number of columns, both colour schemes and reduced motion.
import { expect, test } from "@playwright/test";
import { FAIL, LIVE, NS, TEST_KEY, mockApis, open, waitFor, watchConsole } from "./helpers.mjs";

const SIZES = [
  { width: 320, height: 640, touch: true, columns: 1 },
  { width: 390, height: 844, touch: true, columns: 1 },
  { width: 844, height: 390, touch: true, columns: 2 },
  { width: 1280, height: 800, touch: false, columns: 3 },
  { width: 1920, height: 1080, touch: false, columns: 3 },
];

// Runs in the page: controls (not inline links in running text) smaller than `min` px.
function smallTargets(min) {
  const hidden = (el) => {
    for (let node = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden" || node.hidden) return true;
    }
    return false;
  };
  const out = [];
  for (const el of document.querySelectorAll("a[href], button, input, select, summary")) {
    if (el.disabled || el.closest("p") || getComputedStyle(el).display === "inline" || hidden(el)) continue;
    if (el.closest("dialog") && !el.closest("dialog").open) continue;
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    let { width, height } = box;
    if (el.matches("input[type=checkbox], input[type=radio]")) {
      const label = el.closest("label")?.getBoundingClientRect();
      if (label) {
        width = Math.max(width, label.width);
        height = Math.max(height, label.height);
      }
    }
    if (width < min - 0.5 || height < min - 0.5) out.push(`${el.tagName.toLowerCase()}#${el.id}.${el.className} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 25)}" ${Math.round(width)}x${Math.round(height)}`);
  }
  return out;
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function filled(page, lang) {
  const calls = await mockApis(page);
  await open(page, { local: { ...LIVE, [`${NS}.lang`]: lang }, session: { [`${NS}.finnhub-key`]: TEST_KEY } });
  for (const name of ["news", "weather", "rates", "crypto", "stocks"]) await waitFor(page, name);
  return calls;
}

for (const size of SIZES) {
  test.describe(`${size.width}x${size.height}${size.touch ? " touch" : ""}`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch, locale: "en-GB", timezoneId: "Europe/Stockholm" });

    for (const lang of ["en", "sv"]) {
      test(`${lang}: no sideways scrolling, big enough targets, sticky bar and ${size.columns} column(s)`, async ({ page }) => {
        const problems = watchConsole(page);
        const calls = await filled(page, lang);
        expect(await overflow(page)).toBe(0);
        if (size.touch) expect(await page.evaluate(smallTargets, 44)).toEqual([]);
        else expect(await page.evaluate(smallTargets, 24)).toEqual([]);

        const columns = await page.locator(".grid").evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(" ").length);
        expect(columns).toBe(size.columns);

        // The "now" bar stays at the top while the page scrolls, and stays small.
        await page.evaluate(() => window.scrollTo(0, 1200));
        const bar = await page.locator("#nowbar").boundingBox();
        expect(Math.round(bar.y)).toBe(0);
        expect(bar.height).toBeLessThanOrEqual(size.height < 500 ? 56 : 64);
        await expect(page.locator("#bar-time")).toBeInViewport();

        // The settings dialog fits too.
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.locator("#open-settings").click();
        const dialog = page.locator("#settings");
        await expect(dialog).toBeVisible();
        const box = await dialog.boundingBox();
        expect(box.width).toBeLessThanOrEqual(size.width);
        expect(await dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0);
        if (size.touch) expect(await page.evaluate(smallTargets, 44)).toEqual([]);
        await page.keyboard.press("Escape");

        expect(calls.other).toEqual([]);
        expect(problems).toEqual([]);
      });
    }

    test("errors, empty lists and the key form fit as well", async ({ page }) => {
      const problems = watchConsole(page);
      const calls = await mockApis(page, { news: FAIL.http(500), weather: FAIL.malformed(), rates: FAIL.network() });
      const empty = { v: 1, cities: [], base: "SEK", currencies: [], coins: [], stocks: [], temp: "c", wind: "kmh", widgets: { news: true, weather: true, rates: true, crypto: true, stocks: true } };
      await open(page, { local: { ...LIVE, [`${NS}.lang`]: "sv", [`${NS}.settings.v1`]: JSON.stringify(empty) } });
      await waitFor(page, "news", "error");
      await waitFor(page, "rates", "error");
      await expect(page.locator("#coin-list")).toContainText("Inga mynt valda");
      expect(await overflow(page)).toBe(0);
      if (size.touch) expect(await page.evaluate(smallTargets, 44)).toEqual([]);
      expect(calls.other).toEqual([]);
      expect(problems.filter((p) => !/Failed to load resource/.test(p))).toEqual([]);
    });
  });
}

test.describe("colour schemes and motion", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("dark scheme uses dark surfaces", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await mockApis(page);
    await open(page);
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).toBe("rgb(14, 16, 20)");
    await page.emulateMedia({ colorScheme: "light" });
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(243, 245, 248)");
  });

  test("the loading spinner only turns when motion is welcome", async ({ page }) => {
    await mockApis(page, { rates: FAIL.hang() });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, { local: LIVE });
    await waitFor(page, "rates", "loading");
    const spinner = () => page.locator("#w-rates .loading").evaluate((el) => getComputedStyle(el, "::before").animationName);
    expect(await spinner()).toBe("none");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    expect(await spinner()).toBe("spin");
  });
});
