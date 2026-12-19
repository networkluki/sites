// Browser tests: filters, search, sort, decade jump, highlights, hash, overview, tables, quiz and
// storage, language switch, sources. Every test fails on console problems or outside requests.
import { readFileSync } from "node:fs";
import { ENTRIES } from "../entries.js";
import { filterEntries } from "../logic.js";
import { QUESTIONS } from "../quiz.js";
import { defaultState } from "../urlstate.js";
import { SOURCES } from "../sources.js";
import { NS, expect, expectNoBrokenNumbers, open, stored, test } from "./helpers.mjs";

const fixtures = JSON.parse(readFileSync(new URL("./fixtures.json", import.meta.url), "utf8"));
const entries = (page) => page.locator("#entries > li.entry");
const entryIds = (page) => entries(page).evaluateAll((nodes) => nodes.map((n) => n.dataset.id));

test.describe("timeline", () => {
  test("shows every entry, oldest first, with sources and no broken text", async ({ page }) => {
    await open(page);
    await expect(entries(page)).toHaveCount(ENTRIES.length);
    const list = await entryIds(page);
    expect(list[0]).toBe("psr1257");
    await expect(page.locator("#shown")).toHaveText(`${ENTRIES.length} of ${ENTRIES.length} entries shown.`);
    await expect(page.locator("#updated")).toContainText("19 December 2026");
    await expect(page.locator(".explore")).toHaveAttribute("href", "../exoplanet-explorer/");
    await expectNoBrokenNumbers(page);
  });

  test("every entry links to an existing source in the list", async ({ page }) => {
    await open(page);
    const links = await page.locator("#entries a[data-src]").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("href")));
    expect(links.length).toBeGreaterThanOrEqual(ENTRIES.length);
    for (const href of new Set(links)) await expect(page.locator(href), href).toHaveCount(1);
    for (const li of await entries(page).all()) await expect(li.locator("a[data-src]").first()).toBeAttached();
    await expect(page.locator("#source-list > li")).toHaveCount(SOURCES.length);
    // Sources open as plain https links.
    const hrefs = await page.locator("#source-list a").evaluateAll((nodes) => nodes.map((n) => n.href));
    expect(hrefs.every((h) => h.startsWith("https://"))).toBe(true);
  });

  test("a source link in an entry moves focus to the source", async ({ page }) => {
    await open(page);
    const entry = page.locator("#e-51peg");
    await entry.locator("summary").click();
    await entry.locator('a[data-src="mayor1995"]').click();
    await expect(page.locator("#src-mayor1995")).toBeFocused();
  });

  test("category, method and decade filters", async ({ page }) => {
    await open(page);
    await page.selectOption("#f-cat", "habitable");
    await expect(entries(page)).toHaveCount(ENTRIES.filter((e) => e.cats.includes("habitable")).length);
    await page.selectOption("#f-m", "rv");
    const expected = ENTRIES.filter((e) => e.cats.includes("habitable") && e.method === "rv").map((e) => e.id);
    await expect.poll(() => entryIds(page)).toEqual(expected);
    await page.selectOption("#f-d", "2010");
    await expect.poll(() => entryIds(page)).toEqual(expected.filter((id) => ENTRIES.find((e) => e.id === id).date.startsWith("201")));
    await page.selectOption("#f-cat", "imaging");
    await expect(page.locator("#shown")).toHaveText("No entries match these filters.");
    await page.click("#reset");
    await expect(entries(page)).toHaveCount(ENTRIES.length);
    await expect(page.locator("#f-cat")).toHaveValue("all");
  });

  test("search ignores diacritics and matches both languages", async ({ page }) => {
    await open(page);
    await page.fill("#f-q", "gaspar");
    await expect.poll(() => entryIds(page)).toContain("fomalhaut2020");
    await page.fill("#f-q", "Gáspár");
    await expect.poll(() => entryIds(page)).toContain("fomalhaut2020");
    await page.fill("#f-q", "beboelig zon");
    await expect.poll(() => entryIds(page)).toContain("kepler186f");
    await page.fill("#f-q", "<b>bold</b>");
    await expect(entries(page)).toHaveCount(0);
    await expect(page.locator("#entries b")).toHaveCount(0);
    // An unsafe query is not written to the hash.
    expect(await page.evaluate(() => window.location.hash)).not.toContain("%3C");
  });

  test("typing fast is not lost", async ({ page }) => {
    await open(page);
    await page.locator("#f-q").pressSequentially("trappist", { delay: 0 });
    const expected = filterEntries({ ...defaultState(), q: "trappist" }).map((e) => e.id);
    expect(expected.length).toBeGreaterThan(3);
    await expect.poll(() => entryIds(page)).toEqual(expected);
  });

  test("sort newest first and highlights toggle", async ({ page }) => {
    await open(page);
    await page.selectOption("#f-sort", "desc");
    await expect.poll(async () => (await entryIds(page))[0]).toBe([...ENTRIES].sort((a, b) => (a.date < b.date ? 1 : -1))[0].id);
    await page.check("#f-hl");
    await expect(entries(page)).toHaveCount(ENTRIES.filter((e) => e.highlight).length);
    await expect(page).toHaveURL(/sort=desc/);
    await expect(page).toHaveURL(/hl=1/);
  });

  test("decade jump bar moves focus to the first entry of the decade", async ({ page }) => {
    await open(page);
    await expect(page.locator("#jump a")).toHaveCount(4);
    await page.locator('#jump a[data-decade="2010"]').click();
    const first = ENTRIES.filter((e) => e.date.startsWith("201")).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
    await expect(page.locator(`#e-${first.id}`)).toBeFocused();
    await expect(page.locator(`#e-${first.id}`)).toBeInViewport();
  });

  test("expand and collapse all", async ({ page }) => {
    await open(page);
    await page.click("#expand");
    await expect(page.locator("#entries details[open]")).toHaveCount(ENTRIES.length);
    await expect(page.locator("#e-proximab .meta")).toContainText("Minimum mass");
    await expect(page.locator("#e-proximab .meta")).toContainText("about 4.2 light-years");
    await page.click("#collapse");
    await expect(page.locator("#entries details[open]")).toHaveCount(0);
  });

  test("status badges are shown for disputed and retracted entries", async ({ page }) => {
    await open(page);
    await expect(page.locator("#e-k218dms .badge.status-disputed")).toHaveText("Disputed");
    await expect(page.locator("#e-alfcenbb .badge.status-retracted")).toHaveText("Retracted / not a planet");
    await expect(page.locator("#e-kepler .badge[class*=status-]")).toHaveCount(0);
  });
});

test.describe("hash", () => {
  test("filter state round trip through the link", async ({ page }) => {
    await open(page, { hash: "#cat=habitable&m=transit&sort=desc&hl=1&q=kepler" });
    await expect(page.locator("#f-cat")).toHaveValue("habitable");
    await expect(page.locator("#f-m")).toHaveValue("transit");
    await expect(page.locator("#f-sort")).toHaveValue("desc");
    await expect(page.locator("#f-hl")).toBeChecked();
    await expect(page.locator("#f-q")).toHaveValue("kepler");
    const expected = filterEntries({ ...defaultState(), cat: "habitable", m: "transit", sort: "desc", hl: 1, q: "kepler" });
    expect(expected.length).toBeGreaterThan(0);
    await expect(entries(page)).toHaveCount(expected.length);
    await page.selectOption("#f-d", "2010");
    await expect(page).toHaveURL(/#cat=habitable&m=transit&d=2010&q=kepler&sort=desc&hl=1$/);
    await page.reload();
    await expect(page.locator("#f-d")).toHaveValue("2010");
  });

  test("bad hashes are ignored with a notice and never crash", async ({ page }) => {
    for (const hash of fixtures.hostileHashes) {
      await open(page, { hash });
      await expect(entries(page).first()).toBeVisible();
      if (hash !== "#cat=habitable&cat=disputed") await expect(page.locator("#notice")).toBeVisible();
      await expect(page.locator("#entries img")).toHaveCount(0);
    }
  });

  test("changing the hash while open updates the view; a plain hash is left alone", async ({ page }) => {
    await open(page, { hash: "#sources" });
    await expect(page).toHaveURL(/#sources$/);
    await page.evaluate(() => (window.location.hash = "#cat=disputed"));
    await expect(page.locator("#f-cat")).toHaveValue("disputed");
    await expect(entries(page)).toHaveCount(ENTRIES.filter((e) => e.cats.includes("disputed")).length);
  });
});

test.describe("overview, count chart and methods", () => {
  test("year buttons jump to that year", async ({ page }) => {
    await open(page, { hash: "#cat=mission" });
    const button = page.locator('#strip button[data-year="2016"]');
    await expect(button).toHaveAttribute("aria-label", /2016: \d+ entries/);
    await button.click();
    // 2016 has no mission entries, so other filters are cleared and the decade is set.
    await expect(page.locator("#f-d")).toHaveValue("2010");
    await expect(page.locator("#f-cat")).toHaveValue("all");
    const first = await entries(page).evaluateAll((nodes) => nodes.find((n) => n.dataset.year === "2016").id);
    await expect(page.locator(`#${first}`)).toBeFocused();
  });

  test("overview and count tables", async ({ page }) => {
    await open(page);
    await expect(page.locator("#overview-table")).toBeHidden();
    await page.click("#overview-toggle");
    await expect(page.locator("#overview-toggle")).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#overview-toggle")).toHaveText("Hide table");
    const totals = await page.locator("#overview-table tbody tr td:last-child").allTextContents();
    expect(totals.reduce((s, t) => s + Number(t), 0)).toBe(ENTRIES.length);
    await page.click("#counts-toggle");
    await expect(page.locator("#counts-table tbody tr")).toHaveCount(4);
    await expect(page.locator("#counts-table")).toContainText("6,000");
    await expect(page.locator("#counts-table")).toContainText("more than 5,000");
    await expect(page.locator("#count-chart svg")).toHaveAttribute("aria-label", /2019/);
    await expect(page.locator("#overview-summary")).toContainText(`${ENTRIES.length} entries from 1992 to 2026`);
  });

  test("methods list their entries and filter the timeline", async ({ page }) => {
    await open(page);
    await expect(page.locator("#method-list article")).toHaveCount(6);
    await expect(page.locator("#method-astrometry a[data-entry=gaia4b]")).toBeVisible();
    await page.locator('#method-timing button[data-method="timing"]').click();
    await expect(page.locator("#f-m")).toHaveValue("timing");
    await expect.poll(() => entryIds(page)).toEqual(["psr1257", "psr1257c"]);
    // An entry link works even when filters would hide it.
    await page.locator("#method-astrometry a[data-entry=gaia4b]").click();
    await expect(page.locator("#e-gaia4b")).toBeFocused();
    await expect(page.locator("#f-m")).toHaveValue("all");
  });
});

test.describe("quiz and storage", () => {
  test("answers give feedback and persist", async ({ page }) => {
    await open(page);
    await page.check("#q1-0");
    await expect(page.locator("#quiz-q1 .feedback")).toContainText("Not quite.");
    await expect(page.locator("#quiz-q1 .feedback")).toContainText("The answer is: A pulsar.");
    await page.check("#q2-0");
    await expect(page.locator("#quiz-q2 .feedback")).toContainText("Correct!");
    await expect(page.locator("#quiz-score")).toHaveText(`1 of ${QUESTIONS.length} correct (2 answered).`);
    expect(JSON.parse(await stored(page, "quiz"))).toEqual({ v: 1, answers: { q1: 0, q2: 0 } });
    await page.reload();
    await expect(page.locator("#q1-0")).toBeChecked();
    await expect(page.locator("#quiz-score")).toContainText("1 of");
    await page.locator("#quiz-q1 a[data-entry]").click();
    await expect(page.locator("#e-psr1257")).toBeFocused();
  });

  test("clearing asks in the page first", async ({ page }) => {
    await open(page, { local: { [`${NS}.quiz`]: fixtures.validProgress } });
    await expect(page.locator("#q1-1")).toBeChecked();
    await page.click("#quiz-clear");
    await expect(page.locator("#quiz-confirm")).toBeVisible();
    await page.click("#quiz-no");
    await expect(page.locator("#quiz-confirm")).toBeHidden();
    await expect(page.locator("#q1-1")).toBeChecked();
    await page.click("#quiz-clear");
    await page.click("#quiz-yes");
    await expect(page.locator("#q1-1")).not.toBeChecked();
    expect(await stored(page, "quiz")).toBeNull();
    await expect(page.locator("#quiz-score")).toHaveText(`0 of ${QUESTIONS.length} correct (0 answered).`);
  });

  test("corrupt storage is backed up and the page still works", async ({ page }) => {
    await open(page, { local: { [`${NS}.quiz`]: fixtures.corruptProgress } });
    await expect(page.locator("#notice")).toBeVisible();
    await expect(page.locator("#notice-text")).toContainText("backup");
    expect(await stored(page, "quiz.backup")).toBe(fixtures.corruptProgress);
    expect(await stored(page, "quiz")).toBeNull();
    await page.check("#q3-2");
    await expect(page.locator("#quiz-q3 .feedback")).toContainText("Correct!");
    await page.click("#notice-close");
    await expect(page.locator("#notice")).toBeHidden();
  });

  test("hostile stored values are dropped", async ({ page }) => {
    await open(page, { local: { [`${NS}.quiz`]: fixtures.hostileProgress, [`${NS}.lang`]: "<img>" }, lang: null });
    await expect(page.locator("#q2-0")).toBeChecked();
    await expect(page.locator("#quiz-list input:checked")).toHaveCount(1);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("works when storage throws", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });
    });
    await page.goto("/sites/exoplanet-timeline/");
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await page.check("#q1-1");
    await expect(page.locator("#notice-text")).toContainText("does not allow saving");
  });
});

test.describe("language", () => {
  test("switching language updates all text and is remembered", async ({ page }) => {
    await open(page);
    await page.click('button[data-ui-lang="sv"]');
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("h1")).toHaveText("Exoplaneternas tidslinje");
    await expect(page).toHaveTitle("Exoplaneternas tidslinje");
    await expect(page.locator("#e-51peg h3")).toContainText("solliknande");
    await expect(page.locator("#e-51peg time")).toHaveText("6 oktober 1995");
    await expect(page.locator("#f-cat option[value=habitable]")).toHaveText("Beboelig zon");
    await expect(page.locator("#f-m option[value=rv]")).toHaveText("Radialhastighetsmetoden");
    await expect(page.locator("#shown")).toContainText("händelser visas");
    await expect(page.locator("#updated")).toContainText("19 december 2026");
    await page.click("#counts-toggle");
    await expect(page.locator("#counts-table")).toContainText("6\u2009000");
    await expect(page.locator("#counts-table")).toContainText("fler än 5\u2009000");
    await page.click("#expand");
    await expect(page.locator("#e-proximab .meta")).toContainText("cirka 4,2 ljusår");
    await expect(page.locator("#e-proximab .meta")).toContainText("cirka 1,27 × jorden");
    await expect(page.locator("#glossary-list dt").first()).toContainText("Exoplanet");
    await expect(page.locator(".back")).toContainText("Översikt");
    // No English interface string is left in Swedish mode.
    const text = await page.locator("body").innerText();
    for (const english of ["Show as table", "Highlights only", "Reset filters", "entries shown", "Quiz progress", "Sources\n"]) expect(text, english).not.toContain(english);
    await expectNoBrokenNumbers(page);
    expect(await stored(page, "lang")).toBe("sv");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await page.click('button[data-ui-lang="en"]');
    await expect(page.locator("h1")).toHaveText("Exoplanet Timeline");
  });

  test("browser language is the default", async ({ browser }) => {
    const context = await browser.newContext({ locale: "sv-SE" });
    const page = await context.newPage();
    await page.goto("/sites/exoplanet-timeline/");
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await context.close();
  });

  test("filters keep working after a language switch, and the search matches both languages", async ({ page }) => {
    await open(page, { lang: "sv", hash: "#q=habitable" });
    await expect.poll(() => entryIds(page)).toContain("kepler186f");
    await page.click('button[data-ui-lang="en"]');
    await expect(page.locator("#f-q")).toHaveValue("habitable");
    await expect.poll(() => entryIds(page)).toContain("kepler186f");
  });
});

test.describe("glossary", () => {
  test("search in both languages", async ({ page }) => {
    await open(page);
    await expect(page.locator("#glossary-list dt")).toHaveCount(30);
    await page.fill("#g-q", "beboelig");
    await expect(page.locator("#glossary-list dt")).toHaveCount(1);
    await expect(page.locator("#glossary-list dt")).toContainText("Habitable zone");
    await page.fill("#g-q", "xyzzy");
    await expect(page.locator("#glossary-count")).toHaveText("No terms match.");
  });
});
