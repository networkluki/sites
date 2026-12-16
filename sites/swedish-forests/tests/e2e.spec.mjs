// Browser tests for "Sweden's forests": language switch and persistence, the county map by
// mouse, touch and keyboard with its table alternative, the species explorer, the bark beetle
// chart, deep links, the news list and failure paths. The page loads nothing from other
// websites; `watch` aborts any such request and fails the test.
import { expect, test } from "@playwright/test";
import { FACTS, SOURCES } from "../facts.js";
import { NEWS } from "../news.js";
import { KEY_LANG, URL_PATH, pointIn, ready, watch } from "./helpers.mjs";

test.describe("in English", () => {
  test.use({ locale: "en-GB" });

  test("loads without console errors and shows key figures, map and sources", async ({ page }) => {
    const problems = await watch(page);
    await ready(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page).toHaveTitle("Sweden's forests – figures, map, species and news");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sweden's forests");
    await expect(page.getByRole("link", { name: "← Dashboard" })).toHaveAttribute("href", "../../");
    await expect(page.locator("#headline .fact")).toHaveCount(8);
    await expect(page.locator('#headline [data-fact="forestShare"] .fact-value')).toHaveText("69% of the land area");
    await expect(page.locator('#headline [data-fact="standingVolume"] .fact-value')).toHaveText("more than 3.6 billion m³sk");
    await expect(page.locator("#map-svg path[data-code]")).toHaveCount(21);
    await expect(page.locator("#county-table tbody tr")).toHaveCount(21);
    await expect(page.locator("#facts-table tbody tr")).toHaveCount(FACTS.length);
    await expect(page.locator("#source-list li")).toHaveCount(SOURCES.length);
    // Every rendered external link is https.
    const hrefs = await page.locator("main a[href^='http']").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    expect(hrefs.length).toBeGreaterThan(50);
    for (const href of hrefs) expect(href).toMatch(/^https:\/\//);
    expect(problems).toEqual([]);
  });

  test("clicking a county shows its figures and updates the table and link", async ({ page }) => {
    const problems = await watch(page);
    await ready(page);
    await expect(page.locator("#county-detail h3")).toHaveText("Sweden");
    const { x, y } = await pointIn(page, "21");
    await page.mouse.click(x, y);
    await expect(page.locator("#county-detail h3")).toHaveText("Gävleborg County");
    await expect(page.locator("#county-detail .big-share strong")).toHaveText("88.6%");
    await expect(page.locator("#county-detail")).toContainText("1,613,000 ha");
    await expect(page.locator("#county-detail .rank")).toHaveText("Rank 1 of 21 by forest land as a share of the land area");
    await expect(page.locator('#map-svg path[data-code="21"]')).toHaveClass(/is-selected/);
    await expect(page.locator("#county-select")).toHaveValue("21");
    await expect(page.locator('#county-table button[data-code="21"]')).toHaveAttribute("aria-pressed", "true");
    expect(new URL(page.url()).hash).toBe("#county=21");
    // A second county replaces the first.
    const p2 = await pointIn(page, "23");
    await page.mouse.click(p2.x, p2.y);
    await expect(page.locator("#county-detail h3")).toHaveText("Jämtland County");
    await expect(page.locator('#map-svg path[data-code="21"]')).not.toHaveClass(/is-selected/);
    await expect(page.locator("#map-svg path.is-selected")).toHaveCount(1);
    expect(problems).toEqual([]);
  });

  test("the map works with the keyboard, north to south", async ({ page }) => {
    const problems = await watch(page);
    await ready(page);
    const map = page.locator("#map-svg");
    await map.focus();
    await expect(map).toBeFocused();
    await expect(map).toHaveAttribute("aria-label", /21 counties/);
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#county-detail h3")).toHaveText("Norrbotten County");
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#county-detail h3")).toHaveText("Västerbotten County");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp"); // stays at the northernmost county
    await expect(page.locator("#county-detail h3")).toHaveText("Norrbotten County");
    await page.keyboard.press("End");
    await expect(page.locator("#county-detail h3")).toHaveText("Skåne County");
    await expect(page.locator('#map-svg path[data-code="12"]')).toHaveClass(/is-selected/);
    await page.keyboard.press("Home");
    await expect(page.locator("#county-select")).toHaveValue("25");
    await expect(map).toBeFocused();
    // Fast key presses are not lost: each one is handled before the next.
    for (let i = 0; i < 5; i += 1) await page.keyboard.press("ArrowRight");
    await expect(page.locator("#map-svg")).toHaveAttribute("data-selected", /^\d\d$/);
    const order = ["25", "24", "23", "22", "21", "20"];
    await expect(page.locator("#county-select")).toHaveValue(order[5]);
    expect(problems).toEqual([]);
  });

  test("the table and the list are a full alternative to the map", async ({ page }) => {
    const problems = await watch(page);
    await ready(page);
    await page.locator('#county-table button[data-code="08"]').click();
    await expect(page.locator("#county-detail h3")).toHaveText("Kalmar County");
    await expect(page.locator('#map-svg path[data-code="08"]')).toHaveClass(/is-selected/);
    await expect(page.locator('#county-table tr[data-code="08"]')).toHaveClass(/is-selected/);
    await page.locator("#county-select").selectOption("09");
    await expect(page.locator("#county-detail h3")).toHaveText("Gotland County");
    await expect(page.locator('#county-table button[data-code="09"]')).toHaveAttribute("aria-pressed", "true");
    await page.locator("#county-sort").selectOption("share");
    await expect(page.locator("#county-table tbody tr").first()).toHaveAttribute("data-code", "21");
    await expect(page.locator("#county-table tbody tr").last()).toHaveAttribute("data-code", "12");
    await page.locator("#county-sort").selectOption("forest");
    await expect(page.locator("#county-table tbody tr").first()).toHaveAttribute("data-code", "25");
    await expect(page.locator("#county-table tfoot")).toContainText("27,873,000 ha");
    await expect(page.locator("#county-table tfoot")).toContainText("68.0%");
    expect(problems).toEqual([]);
  });

  test("the colour measure and the vegetation zones can be switched", async ({ page }) => {
    const problems = await watch(page);
    await ready(page);
    await expect(page.locator('#map-svg path[data-code="25"]')).toHaveClass(/\bc1\b/);
    await expect(page.locator("#legend li")).toHaveCount(5);
    await expect(page.locator("#legend li").first()).toHaveText("under 50%");
    await page.locator("#metric-group").getByText("Forest area", { exact: true }).click();
    await expect(page.locator("#map-svg")).toHaveAttribute("data-metric", "forest");
    await expect(page.locator('#map-svg path[data-code="25"]')).toHaveClass(/\bc4\b/);
    await expect(page.locator("#legend li").first()).toHaveText("under 500,000 ha");
    await page.locator("#metric-group").getByText("Productive share", { exact: true }).click();
    await expect(page.locator('#map-svg path[data-code="25"]')).toHaveClass(/\bc0\b/);

    const zones = page.locator("#map-svg g.zones");
    await expect(zones).toHaveAttribute("display", "none");
    await page.getByLabel("Show vegetation zones (approximate)").check();
    await expect(zones).toHaveAttribute("display", "inline");
    await expect(page.locator("#zones-note")).toBeVisible();
    await expect(page.locator("#map-svg .zone-label")).toHaveText(["Nemoral", "Hemiboreal", "Southern boreal", "Northern boreal", "Mountain birch"]);
    await page.getByLabel("Show vegetation zones (approximate)").uncheck();
    await expect(zones).toHaveAttribute("display", "none");
    // The button in the zones section turns the overlay on and brings the map into view.
    await page.getByRole("button", { name: "Show the zones on the map" }).click();
    await expect(zones).toHaveAttribute("display", "inline");
    await expect(page.locator("#map-title")).toBeInViewport();
    expect(problems).toEqual([]);
  });

  test("species explorer: buttons, arrow keys and deep link", async ({ page }) => {
    const problems = await watch(page);
    await ready(page);
    const detail = page.locator("#species-detail");
    await expect(detail.locator("h3")).toHaveText("Scots pine");
    await expect(page.locator("#share-chart li")).toHaveCount(8);
    await page.getByRole("button", { name: "Norway spruce" }).click();
    await expect(detail.locator("h3")).toHaveText("Norway spruce");
    await expect(detail).toContainText("38.5% of the standing volume");
    await expect(detail).toContainText("spruce bark beetle");
    await expect(detail.locator('i[lang="la"]')).toHaveText("Picea abies");
    expect(new URL(page.url()).hash).toBe("#species=spruce");
    await page.keyboard.press("ArrowRight");
    await expect(detail.locator("h3")).toHaveText("Silver birch and downy birch");
    await expect(page.getByRole("button", { name: "Silver birch and downy birch" })).toBeFocused();
    await expect(page.getByRole("button", { name: "Silver birch and downy birch" })).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(detail.locator("h3")).toHaveText("Scots pine");
    await page.keyboard.press("ArrowLeft"); // wraps around to the last species
    await expect(detail.locator("h3")).toHaveText("Rowan");
    await page.getByRole("button", { name: "Small-leaved lime" }).click();
    await expect(detail).toContainText("No separate figure published");
    await expect(page.locator("#species-picker [aria-pressed=true]")).toHaveCount(1);
    expect(problems).toEqual([]);
  });

  test("bark beetle chart: year buttons, bars, arrow keys and the 2025 gap", async ({ page }) => {
    const problems = await watch(page);
    await ready(page);
    const readout = page.locator("#beetle-readout");
    await expect(readout).toHaveText("2021: more than 8 million m³sk of spruce killed (Götaland and Svealand).");
    await expect(page.locator(".beetle-bar")).toHaveCount(8);
    await page.locator("#beetle-years").getByRole("button", { name: "2024" }).click();
    await expect(readout).toHaveText("2024: about 0.3 million m³sk of spruce killed (Götaland and Svealand).");
    await expect(page.locator('.beetle-bar[data-year="2024"]')).toHaveClass(/is-selected/);
    await page.locator("#beetle-years").getByRole("button", { name: "2025" }).click();
    await expect(readout).toContainText("2025: no inventory was made");
    await expect(readout).toContainText("a gap, not a zero");
    await expect(page.locator('.beetle-bar[data-year="2025"]')).toHaveClass(/is-gap/);
    // Clicking a bar in the chart selects its year.
    await page.locator('.beetle-bar[data-year="2019"] .hit').click();
    await expect(readout).toHaveText("2019: nearly 7 million m³sk of spruce killed (Götaland and Svealand).");
    await expect(page.locator("#beetle-years").getByRole("button", { name: "2019" })).toHaveAttribute("aria-pressed", "true");
    // Arrow keys move along the years and keep the focus.
    await page.locator("#beetle-years").getByRole("button", { name: "2019" }).focus();
    await page.keyboard.press("ArrowLeft");
    await expect(readout).toHaveText("2018: 3–4 million m³sk of spruce killed (Götaland and Svealand).");
    await page.keyboard.press("ArrowLeft"); // stays at the first year
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#beetle-years").getByRole("button", { name: "2020" })).toBeFocused();
    await expect(readout).toContainText("2020: about 8 million");
    // The table alternative has every year, the gap included.
    await page.getByText("The same figures as a table").click();
    await expect(page.locator("#beetle-table tbody tr")).toHaveCount(8);
    await expect(page.locator("#beetle-table tbody tr").last()).toContainText("No inventory");
    expect(problems).toEqual([]);
  });

  test("news list renders dated items with safe links", async ({ page }) => {
    const problems = await watch(page);
    await ready(page);
    await expect(page.locator("#news-updated")).toHaveText("Updated 16 December 2026");
    const items = page.locator("#news-list .news-item");
    await expect(items).toHaveCount(NEWS.length);
    await expect(items.first().locator("time")).toHaveAttribute("datetime", NEWS[0].date);
    await expect(items.first().locator("time")).toHaveText("10 December 2026");
    for (let i = 0; i < NEWS.length; i += 1) {
      const link = items.nth(i).locator("h3 a");
      await expect(link).toHaveAttribute("href", NEWS[i].url);
      await expect(link).toHaveAttribute("rel", "noreferrer");
      await expect(link).toHaveText(NEWS[i].title.en);
      await expect(items.nth(i)).toContainText(NEWS[i].summary.en);
    }
    await expect(page.locator("#newsrooms a")).toHaveCount(4);
    expect(problems).toEqual([]);
  });

  test("deep links open a county, a species or a section; bad links are ignored", async ({ page }) => {
    const problems = await watch(page);
    await ready(page, "#county=09");
    await expect(page.locator("#county-detail h3")).toHaveText("Gotland County");
    await expect(page.locator('#map-svg path[data-code="09"]')).toHaveClass(/is-selected/);
    await expect(page.locator("#map-title")).toBeInViewport();
    await page.goto(URL_PATH + "#species=ash");
    await expect(page.locator("#species-detail h3")).toHaveText("Ash");
    await expect(page.locator("#species-detail")).toContainText("Ash dieback");
    await expect(page.locator("#species-title")).toBeInViewport();
    // Changing the hash on an open page works too.
    await page.evaluate(() => (window.location.hash = "#county=12"));
    await expect(page.locator("#county-detail h3")).toHaveText("Skåne County");
    await page.evaluate(() => (window.location.hash = "#news"));
    await expect(page.locator("#news-title")).toBeInViewport();
    for (const bad of ["#county=99", "#species=%3Cimg%20src%3Dx%3E", "#county=12=3", "#constructor"]) {
      await page.goto(URL_PATH + "?bad=" + encodeURIComponent(bad) + bad);
      await expect(page.locator("#map-frame")).toHaveAttribute("data-state", "ready");
      await expect(page.locator("#county-detail h3")).toHaveText("Sweden");
      await expect(page.locator("#species-detail h3")).toHaveText("Scots pine");
    }
    expect(problems).toEqual([]);
  });

  test("invalid map data shows a message and the table still works", async ({ page }) => {
    const problems = await watch(page);
    await page.route("**/sweden-counties.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ counties: [{ code: "<b>01</b>", rings: [] }] }) }));
    await ready(page, "", { map: "error" });
    await expect(page.locator("#map-status")).toHaveText("The map could not be loaded. The table below has every figure.");
    await expect(page.locator("#map-svg")).toHaveCount(0);
    await page.locator('#county-table button[data-code="20"]').click();
    await expect(page.locator("#county-detail h3")).toHaveText("Dalarna County");
    // The message follows the language.
    await page.getByRole("button", { name: "Svenska" }).click();
    await expect(page.locator("#map-status")).toHaveText("Kartan kunde inte laddas. Tabellen nedan har alla siffror.");
    expect(problems).toEqual([]);
  });

  test("broken JSON and a failed request fail closed", async ({ page }) => {
    const problems = await watch(page, { allow: [/Failed to load resource/] });
    await page.route("**/sweden-counties.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "{not json" }));
    await ready(page, "", { map: "error" });
    await page.unroute("**/sweden-counties.json");
    await page.route("**/sweden-counties.json", (route) => route.abort());
    await ready(page, "", { map: "error" });
    await expect(page.locator("#county-table tbody tr")).toHaveCount(21);
    expect(problems).toEqual([]);
  });
});

test.describe("language", () => {
  test.use({ locale: "sv-SE" });

  test("follows the browser language, switches and remembers the choice", async ({ page }) => {
    const problems = await watch(page);
    await ready(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sveriges skogar");
    await expect(page.getByRole("button", { name: "Svenska" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('#headline [data-fact="forestShare"] .fact-value')).toHaveText("69 % av landarealen");
    await expect(page.locator("#news-updated")).toHaveText("Uppdaterad 16 december 2026");
    await expect(page.locator("#news-list .news-item").first()).toContainText(NEWS[0].summary.sv);
    await expect(page.locator("#news-list .news-item time").first()).toHaveText("10 december 2026");

    await page.getByRole("button", { name: "English" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sweden's forests");
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY_LANG)).toBe("en");
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sweden's forests");
    await expect(page.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Svenska" }).click();
    await expect(page.locator("#map-title")).toHaveText("Skog per län");
    expect(problems).toEqual([]);
  });

  test("Swedish numbers, county names and state survive a language switch", async ({ page }) => {
    const problems = await watch(page);
    await ready(page, "#county=21");
    await expect(page.locator("#county-detail h3")).toHaveText("Gävleborgs län");
    await expect(page.locator("#county-detail .big-share strong")).toHaveText("88,6 %");
    await expect(page.locator("#county-detail")).toContainText("1 613 000 ha");
    await page.getByRole("button", { name: "Gran", exact: true }).click();
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.locator("#county-detail h3")).toHaveText("Gävleborg County");
    await expect(page.locator("#species-detail h3")).toHaveText("Norway spruce");
    await expect(page.locator("#county-select")).toHaveValue("21");
    expect(problems).toEqual([]);
  });

  test("an invalid stored language falls back to the browser language", async ({ page }) => {
    const problems = await watch(page);
    await page.addInitScript((k) => localStorage.setItem(k, "<script>alert(1)</script>"), KEY_LANG);
    await ready(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    expect(problems).toEqual([]);
  });
});

test.describe("without storage and on touch screens", () => {
  test.use({ locale: "en-US" });

  test("blocked localStorage never breaks the page", async ({ page }) => {
    const problems = await watch(page);
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("blocked", "SecurityError");
        },
      });
    });
    await ready(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.getByRole("button", { name: "Svenska" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sveriges skogar");
    expect(problems).toEqual([]);
  });

  test.describe("touch", () => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

    test("tapping a county, a species and a year", async ({ page }) => {
      const problems = await watch(page);
      await ready(page);
      const { x, y } = await pointIn(page, "20");
      await page.touchscreen.tap(x, y);
      await expect(page.locator("#county-detail h3")).toHaveText("Dalarna County");
      await expect(page.locator('#map-svg path[data-code="20"]')).toHaveClass(/is-selected/);
      await page.getByRole("button", { name: "Aspen" }).tap();
      await expect(page.locator("#species-detail h3")).toHaveText("Aspen");
      await page.locator('.beetle-bar[data-year="2022"] .hit').tap();
      await expect(page.locator("#beetle-readout")).toContainText("2022: more than 5 million");
      expect(problems).toEqual([]);
    });
  });
});
