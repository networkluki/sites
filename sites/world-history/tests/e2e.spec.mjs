// Browser tests: year navigation (buttons, keys, decades, hash), views, filters, search, tables,
// placeholder years under a fake 2027/2031 clock, "so far", "on this day", language, storage and
// sources. The clock is always mocked, so these keep passing in later years.
import { EVENTS } from "../data/index.js";
import { filterEvents } from "../logic.js";
import { NS, expect, expectNoBrokenNumbers, open, stored, test } from "./helpers.mjs";

const cards = (page) => page.locator("#year-events > li.event");
const ids = (loc) => loc.evaluateAll((nodes) => nodes.map((n) => n.dataset.id));
const ofYear = (y) => EVENTS.filter((e) => e.year === y);

test.describe("year view", () => {
  test("opens on the latest year with data, marked 'so far', headline first", async ({ page }) => {
    await open(page);
    await expect(page.locator("#year-title")).toHaveText("2026");
    await expect(page.locator("#year-badge")).toHaveText("so far");
    await expect(cards(page)).toHaveCount(ofYear(2026).length);
    await expect(cards(page).first()).toHaveClass(/headline/);
    await expect(cards(page).first()).toHaveAttribute("data-id", "2026a");
    await expect(page.locator("#count")).toHaveText(`${ofYear(2026).length} of ${ofYear(2026).length} events in 2026 shown.`);
    await expect(page.locator("#updated")).toContainText("21 December 2026");
    await expect(page.locator("#decades .this-decade")).toHaveText("2020s");
    await expectNoBrokenNumbers(page);
  });

  test("buttons, decade jump, previous/next and this year", async ({ page }) => {
    await open(page);
    await page.click('#decades [data-decade="1960"]');
    await expect(page.locator("#year-title")).toHaveText("1960");
    await page.click("#yb-1969");
    await expect(page.locator("#year-title")).toHaveText("1969");
    await expect(page.locator("#yb-1969")).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(/#y=1969$/);
    await expect(cards(page).first()).toHaveAttribute("data-id", "1969a");
    await page.click("#next");
    await expect(page.locator("#year-title")).toHaveText("1970");
    await page.click("#prev");
    await page.click("#prev");
    await expect(page.locator("#year-title")).toHaveText("1968");
    await page.click("#today");
    await expect(page.locator("#year-title")).toHaveText("2026");
    await expect(page.locator("#next")).toBeDisabled();
    await page.click('#decades [data-decade="1900"]');
    await page.click("#yb-1900");
    await expect(page.locator("#prev")).toBeDisabled();
  });

  test("keyboard: arrows, page keys, home and end", async ({ page }) => {
    await open(page, { hash: "#y=1949" });
    await page.locator("#yb-1949").focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#yb-1950")).toBeFocused();
    await expect(page.locator("#year-title")).toHaveText("1950");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("#year-title")).toHaveText("1948");
    await page.keyboard.press("PageDown");
    await expect(page.locator("#year-title")).toHaveText("1958");
    await page.keyboard.press("End");
    await expect(page.locator("#yb-1959")).toBeFocused();
    await page.keyboard.press("Home");
    await expect(page.locator("#year-title")).toHaveText("1950");
    await page.keyboard.press("PageUp");
    await expect(page.locator("#year-title")).toHaveText("1940");
    // Only the selected year is in the tab order.
    await expect(page.locator('#year-buttons [tabindex="0"]')).toHaveCount(1);
  });

  test("hash deep link and a bad hash are handled", async ({ page }) => {
    await open(page, { hash: "#y=1914&c=war&hl=1" });
    await expect(page.locator("#year-title")).toHaveText("1914");
    await expect(page.locator("#f-c-war")).toBeChecked();
    await expect(page.locator("#f-hl")).toBeChecked();
    await expect.poll(() => ids(cards(page))).toEqual(["1914a"]);
    await page.evaluate(() => {
      window.location.hash = "#y=1931";
    });
    await expect(page.locator("#year-title")).toHaveText("1931");
    await expect(page.locator("#f-c-war")).not.toBeChecked();
  });

  test("an invalid hash is ignored and reported", async ({ page }) => {
    await open(page, { hash: "#y=2099&v=<b>&evil=1" });
    await expect(page.locator("#year-title")).toHaveText("2026");
    await expect(page.locator("#notice")).toBeVisible();
    await expect(page.locator("#notice-text")).toContainText("y, v, evil");
    await expect(page.locator("b")).toHaveCount(0);
    await page.click("#notice-close");
    await expect(page.locator("#notice")).toBeHidden();
  });
});

test.describe("placeholder years with a fake clock", () => {
  test("in 2027 the new year appears as 'not yet added' and 2026 is complete", async ({ page }) => {
    await open(page, { now: "2027-01-05T09:00:00" });
    await expect(page.locator("#year-title")).toHaveText("2026");
    await expect(page.locator("#year-badge")).toBeHidden();
    await expect(page.locator("#today")).toHaveText("This year (2027)");
    await expect(page.locator("#yb-2027")).toHaveClass(/missing/);
    await expect(page.locator("#yb-2027")).toHaveAttribute("aria-label", "2027, not yet added");
    await page.click("#today");
    await expect(page.locator("#year-title")).toHaveText("2027");
    await expect(page.locator("#year-badge")).toHaveText("not yet added");
    await expect(page.locator("#missing-text")).toContainText("No events have been added for 2027 yet");
    await expect(cards(page)).toHaveCount(0);
    await expectNoBrokenNumbers(page);
    await page.click("#go-latest");
    await expect(page.locator("#year-title")).toHaveText("2026");
  });

  test("in 2031 a whole new decade appears, with no errors", async ({ page }) => {
    await open(page, { now: "2031-06-01T09:00:00", hash: "#y=2030" });
    await expect(page.locator('#decades [data-decade="2030"]')).toHaveClass(/this-decade/);
    await expect(page.locator("#year-title")).toHaveText("2030");
    await expect(page.locator("#year-buttons button")).toHaveCount(2);
    await expect(page.locator("#year-buttons .missing")).toHaveCount(2);
    await page.click('[data-view="timeline"]');
    await expect(page.locator('#decade-list section[data-decade="2030"] .decade-count')).toHaveText("0 events");
    await expect(page.locator("#ty-2031")).toContainText("not yet added");
    await expectNoBrokenNumbers(page);
  });

  test("a hash for a year that only exists later is rejected now", async ({ page }) => {
    await open(page, { hash: "#y=2027" });
    await expect(page.locator("#year-title")).toHaveText("2026");
    await expect(page.locator("#notice-text")).toContainText("y");
  });
});

test.describe("filters and views", () => {
  test("categories, region, highlights and search in the timeline view", async ({ page }) => {
    await open(page);
    await page.click('[data-view="timeline"]');
    await expect(page.locator("#count")).toHaveText(`${EVENTS.length} of ${EVENTS.length} events shown.`);
    await page.check("#f-c-space");
    await expect(page.locator("#count")).toHaveText(`${filterEvents(EVENTS, { cats: ["space"] }).length} of ${EVENTS.length} events shown.`);
    await page.selectOption("#f-r", "world");
    await page.check("#f-hl");
    const expected = filterEvents(EVENTS, { cats: ["space"], region: "world", hl: 1 }).map((e) => e.id);
    await page.click("#open-all");
    await expect.poll(() => ids(page.locator("#decade-list li.event"))).toEqual(expected);
    await expect(page).toHaveURL(/c=space/);
    await page.click("#reset");
    await page.fill("#f-q", "ÅDALEN");
    await expect.poll(() => ids(page.locator("#decade-list li.event"))).toEqual(["1931a"]);
    await page.fill("#f-q", "xyzzy");
    await expect(page.locator("#count")).toHaveText("No events match these filters.");
  });

  test("typing fast is never lost", async ({ page }) => {
    await open(page, { hash: "#y=1986" });
    await page.locator("#f-q").pressSequentially("chernobyl", { delay: 0 });
    await expect.poll(() => ids(cards(page))).toEqual(["1986b"]);
    await expect(page.locator("#count")).toHaveText("1 of 3 events in 1986 shown.");
  });

  test("timeline decades open lazily and keep the DOM light", async ({ page }) => {
    await open(page, { hash: "#y=1955&v=timeline" });
    await expect(page.locator("#decade-list section")).toHaveCount(13);
    await expect(page.locator("#decade-list li.event")).toHaveCount(EVENTS.filter((e) => e.decade === 1950).length);
    const toggle = page.locator('button.decade-toggle[data-decade="1900"]');
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(toggle).toBeFocused();
    await expect(page.locator("#td-1900 li.event")).toHaveCount(EVENTS.filter((e) => e.decade === 1900).length);
    await page.click("#close-all");
    await expect(page.locator("#decade-list li.event")).toHaveCount(0);
  });

  test("show as table for a year and for the overview chart", async ({ page }) => {
    await open(page, { hash: "#y=1945" });
    await page.click("#table-toggle");
    await expect(page.locator("#table-toggle")).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#table-wrap tbody tr")).toHaveCount(ofYear(1945).length);
    await expect(page.locator("#table-wrap tbody tr").first()).toContainText("8 May 1945");
    await page.click("#chart-toggle");
    await expect(page.locator("#chart-table tbody tr")).toHaveCount(13);
    await expect(page.locator("#chart .chart-row")).toHaveCount(13);
    await expect(page.locator("#chart rect").first()).toBeAttached();
    const total = await page.locator("#chart .chart-total").evaluateAll((n) => n.reduce((s, x) => s + Number(x.textContent), 0));
    expect(total).toBe(EVENTS.length);
  });
});

test.describe("on this day", () => {
  test("shows events with today's month and day and jumps to them", async ({ page }) => {
    await open(page, { now: "2026-07-20T10:00:00" });
    await expect(page.locator("#otd")).toBeVisible();
    await expect(page.locator("#otd-title")).toHaveText("On this day, 20 July");
    await page.locator("#otd-list button", { hasText: "1969" }).click();
    await expect(page.locator("#year-title")).toHaveText("1969");
  });

  test("is hidden on a day without events", async ({ page }) => {
    await open(page, { now: "2026-01-02T10:00:00" });
    await expect(page.locator("#otd")).toBeHidden();
  });
});

test.describe("language and storage", () => {
  test("switching language translates everything and is remembered", async ({ page }) => {
    await open(page, { hash: "#y=1967" });
    await page.click('[data-ui-lang="sv"]');
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("h1")).toHaveText("Världshistoria år för år");
    await expect(page.locator("#e-1967a h4")).toHaveText("Dagen H – högertrafik");
    await expect(page.locator("#e-1967a .date")).toHaveText("3 september 1967");
    expect(await stored(page, "lang")).toBe("sv");
    await page.reload();
    await expect(page.locator("h1")).toHaveText("Världshistoria år för år");
    await expectNoBrokenNumbers(page);
  });

  test("the browser language is used when nothing is stored", async ({ browser }) => {
    const context = await browser.newContext({ locale: "sv-SE" });
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date("2026-12-21T12:00:00"));
    await page.goto("/sites/world-history/");
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await context.close();
  });

  test("view and filters persist without a hash", async ({ page }) => {
    await open(page);
    await page.click('[data-view="timeline"]');
    await page.check("#f-c-sweden");
    expect(JSON.parse(await stored(page, "filters")).cats).toEqual(["sweden"]);
    await page.goto("/sites/world-history/");
    await expect(page.locator("#f-c-sweden")).toBeChecked();
    await expect(page.locator("#timeline-view")).toBeVisible();
  });

  test("corrupt storage is backed up, reset and reported", async ({ page }) => {
    await open(page, { local: { [`${NS}.filters`]: "{not json", [`${NS}.view`]: "<img>" } });
    await expect(page.locator("#notice-text")).toContainText("could not be read");
    expect(await stored(page, "filters.backup")).toBe("{not json");
    expect(JSON.parse(await stored(page, "filters")).v).toBe(1);
    await expect(page.locator("#year-view")).toBeVisible();
  });

  test("blocked storage falls back to this visit", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });
    });
    await open(page, { lang: null });
    await page.click('[data-ui-lang="sv"]');
    await expect(page.locator("h1")).toHaveText("Världshistoria år för år");
  });
});

test.describe("sources", () => {
  test("every event links to a listed https source; a link moves focus", async ({ page }) => {
    await open(page, { hash: "#y=1969&v=timeline" });
    await page.click("#open-all");
    const hrefs = await page.locator("#decade-list a[data-src]").evaluateAll((n) => n.map((a) => a.getAttribute("href")));
    expect(hrefs.length).toBe(EVENTS.length);
    for (const h of new Set(hrefs)) await expect(page.locator(h)).toHaveCount(1);
    const external = await page.locator("#source-list a").evaluateAll((n) => n.map((a) => a.href));
    expect(external.every((h) => h.startsWith("https://"))).toBe(true);
    await page.locator('#e-1969a a[data-src]').click();
    await expect(page.locator("#src-apollo11")).toBeFocused();
  });
});
