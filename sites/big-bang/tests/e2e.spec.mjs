// Browser tests of the page: every chapter, every demo with pointer and keyboard, the numbers
// against the independent fixtures, language, links, stored answers, invalid input, reduced
// motion and print. Expected texts are built with the page's own formatter from fixture values.
import { readFileSync } from "node:fs";
import { relativeRadiance } from "../blackbody.js";
import { hubbleAt, REFERENCE } from "../cosmology.js";
import * as f from "../format.js";
import { GALAXIES } from "../galaxies.js";
import { GLOSSARY } from "../glossary.js";
import { SOURCES } from "../sources.js";
import { EPOCHS, MILESTONES, MYTH_IDS, NAV_IDS, QUESTIONS, SECTIONS } from "../story.js";
import { NS, PAGE, expect, expectNoBrokenNumbers, open, out, setSlider, stored, test } from "./helpers.mjs";

const fx = JSON.parse(readFileSync(new URL("./fixtures.json", import.meta.url), "utf8"));
const NB = "\u00a0";
const gyr = (value, lang = "en") => `${f.formatNumber(value, lang, 3)} ${lang === "sv" ? "miljarder år" : "billion years"}`;
const planck = fx.presets.planck2018;
const pointAt = (preset, z) => preset.points.find((p) => p.z === z);

test.describe("the story", () => {
  test("the page loads with every chapter, in English by default", async ({ page }) => {
    await open(page, { lang: null });
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page).toHaveTitle("The Big Bang");
    await expect(page.locator("h1")).toHaveText("The Big Bang");
    await expect(page.locator("section.story")).toHaveCount(NAV_IDS.length);
    for (const section of SECTIONS) {
      const node = page.locator(`section#${section.id}`);
      await expect(node.locator("h2")).not.toBeEmpty();
      await expect(node.locator(".how h3")).toHaveText("How do we know?");
      await expect(node.locator(".question")).toHaveCount(section.answers.length);
    }
    await expect(page.locator(".question")).toHaveCount(QUESTIONS.length);
    await expect(page.locator("a.back")).toHaveAttribute("href", "../../");
    expect(new URL(page.url()).hash).toBe("");
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expectNoBrokenNumbers(page);
  });

  test("every figure with numbers links to sources that are in the source list", async ({ page }) => {
    await open(page);
    const report = await page.evaluate(() => {
      const problems = [];
      const listed = new Set([...document.querySelectorAll("#source-list li")].map((li) => li.id));
      const holders = [...document.querySelectorAll(".demo, .epoch-card, .how, .milestones li")];
      for (const holder of holders) {
        const links = [...holder.querySelectorAll(".sources-line a")];
        if (!links.length) problems.push(`no source: ${holder.id || holder.className || holder.dataset.milestone}`);
        for (const link of links) {
          const href = link.getAttribute("href");
          if (!/^#src-\w+$/.test(href)) problems.push(`not a source link: ${href}`);
          else if (!listed.has(href.slice(1))) problems.push(`missing in the list: ${href}`);
          if (!link.textContent.trim()) problems.push(`empty link: ${href}`);
        }
      }
      return { problems, holders: holders.length, links: document.querySelectorAll(".sources-line a").length };
    });
    expect(report.problems).toEqual([]);
    expect(report.holders).toBeGreaterThanOrEqual(8 + SECTIONS.length + MILESTONES.length);
    expect(report.links).toBeGreaterThan(60);
  });

  test("the source list: every entry with title, publisher, year and a plain https link in the same tab", async ({ page }) => {
    await open(page);
    await expect(page.locator("#source-list li")).toHaveCount(SOURCES.length);
    const rows = await page.locator("#source-list li").evaluateAll((items) => items.map((li) => ({ id: li.id, text: li.textContent, href: li.querySelector("a")?.getAttribute("href"), rel: li.querySelector("a")?.getAttribute("rel"), target: li.querySelector("a")?.getAttribute("target") })));
    for (const [i, source] of SOURCES.entries()) {
      expect(rows[i].id).toBe(`src-${source.id}`);
      expect(rows[i].href).toBe(source.url);
      expect(rows[i].href.startsWith("https://")).toBe(true);
      expect(rows[i].rel).toBe("noopener");
      expect(rows[i].target).toBeNull();
      expect(rows[i].text).toContain(source.title);
      expect(rows[i].text).toContain(source.publisher);
      expect(rows[i].text).toContain(String(source.year));
    }
  });

  test("a source link under a figure goes to its entry in the list", async ({ page }) => {
    await open(page);
    await page.locator('#demo-composition .sources-line a[data-source="planck2018"]').click();
    await expect(page).toHaveURL(/#src-planck2018$/);
    await expect(page.locator("#src-planck2018")).toBeInViewport();
    expect(await page.locator("#src-planck2018").evaluate((li) => li.matches(":target"))).toBe(true);
    // The same address opened directly also ends up at the entry.
    await page.goto(`${PAGE}#src-fixsen2009`);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#src-fixsen2009")).toBeInViewport();
  });

  test("the misconceptions open one by one", async ({ page }) => {
    await open(page, { hash: "#s=myths" });
    const items = page.locator("#myth-list details");
    await expect(items).toHaveCount(MYTH_IDS.length);
    for (const id of MYTH_IDS) await expect(page.locator(`details[data-myth="${id}"] p`)).toBeHidden();
    await page.locator('details[data-myth="explosion"] summary').click();
    await expect(page.locator('details[data-myth="explosion"] p')).toContainText("space itself that expanded");
    await expect(page.locator('details[data-myth="explosion"] p')).toContainText("1949");
    await page.locator('details[data-myth="faster"] summary').focus();
    await page.keyboard.press("Enter");
    await expect(page.locator('details[data-myth="faster"] p')).toContainText(`14${NB}billion light-years`.replace(NB, " "));
    // The open ones stay open when the language changes.
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator('details[data-myth="explosion"] p')).toContainText("rymden själv som utvidgades");
    await expect(page.locator('details[data-myth="faster"]')).toHaveAttribute("open", "");
    await expect(page.locator('details[data-myth="into"] p')).toBeHidden();
  });

  test("milestones in order, the evidence with prediction and measurement, and the static figures", async ({ page }) => {
    await open(page, { hash: "#s=people" });
    await expect(page.locator("#milestone-list li .year")).toHaveText(MILESTONES.map((m) => m.year));
    await expect(page.locator('li[data-milestone="hoyle"]')).toContainText("Fred Hoyle");
    await expect(page.locator('li[data-milestone="penzias"]')).toContainText("1978");
    await expect(page.locator(".evidence-part")).toHaveCount(4);
    await expect(page.locator(".evidence-part .predicted dt")).toHaveText(["Predicted", "Predicted", "Predicted", "Predicted"]);
    await expect(page.locator(".evidence-part .measured dt")).toHaveText(["Measured", "Measured", "Measured", "Measured"]);
    await expect(page.locator("#evidence-elements")).toContainText("lithium problem");
    await expect(page.locator('#fig-elements tr[data-element="lithium7"]')).toHaveAttribute("data-agrees", "false");
    await expect(page.locator('#fig-elements tr[data-element="lithium7"]')).toContainText("✗");
    await expect(page.locator('#fig-elements tr[data-element="deuterium"]')).toContainText(`about 2.5${NB}×${NB}10⁻⁵`);
    await expect(page.locator("#el-chart svg")).toContainText("Hydrogen 75%");
    await expect(page.locator("#el-chart svg")).toContainText("Helium-4 25%");
    await expect(out(page, "cmb-mean")).toHaveText(`2.725${NB}K`);
    await expect(out(page, "cmb-variation")).toHaveText(`about ±0.00003${NB}K (1 part in 100,000)`);
    await expect(page.locator("#fig-knowledge tbody tr")).toHaveCount(4);
    await expect(page.locator('#fig-knowledge tr[data-level="hypothesis"]')).toContainText("multiverse");
    await expect(page.locator("#fig-what svg")).toHaveCount(2);
    for (const svg of await page.locator("#fig-what svg").all()) expect((await svg.getAttribute("aria-label")).length).toBeGreaterThan(20);
  });

  test("the composition chart: about 5, 26 and 69 percent, as text and as a table", async ({ page }) => {
    await open(page, { hash: "#s=composition" });
    await expect(out(page, "comp-ordinary")).toHaveText("4.9%");
    await expect(out(page, "comp-darkMatter")).toHaveText("26.1%");
    await expect(out(page, "comp-darkEnergy")).toHaveText("68.9%");
    await expect(out(page, "comp-other")).toHaveText("0.1%");
    await expect(page.locator("#comp-legend li")).toHaveText(["4.9% ordinary matter (atoms)", "26.1% dark matter", "68.9% dark energy", "0.1% neutrinos and light"]);
    const svg = page.locator("#comp-chart svg");
    await expect(svg).toHaveAttribute("role", "img");
    await expect(svg).toHaveAttribute("aria-describedby", "comp-summary");
    await expect(page.locator("#comp-summary")).toContainText("Dark energy 68.9%, dark matter 26.1%, ordinary matter 4.9%");
    // The three large parts differ by pattern as well as by colour.
    expect(await svg.locator("rect.part").count()).toBe(4);
    expect(await svg.locator("rect.part-pattern").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("fill").replace(/-\d+\)$/, ")")))).toEqual(["url(#hatch)", "url(#dots)", "url(#cross)"]);
    const widths = await svg.locator("rect.part").evaluateAll((nodes) => nodes.map((n) => Number(n.getAttribute("width"))));
    expect(widths[2] / widths[0]).toBeCloseTo(68.9 / 4.9, 0);
    await page.locator("#demo-composition summary").click();
    await expect(page.locator("#demo-composition tbody tr")).toHaveCount(4);
    const shares = await page.locator("#demo-composition tbody tr").evaluateAll((rows) => rows.map((r) => Number(r.dataset.share)));
    expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 9);
    for (const [i, id] of ["ordinary", "darkMatter", "darkEnergy", "other"].entries()) expect(Math.abs(shares[i] - fx.composition[id])).toBeLessThan(0.06);
  });
});

test.describe("navigation, links and language", () => {
  test("the chapter list goes to a chapter, moves the focus there and marks where you are", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page);
    await expect(page.locator("#nav-list a")).toHaveCount(NAV_IDS.length);
    await expect(page.locator('#nav-list a[aria-current="location"]')).toHaveText("1. What it is");
    await page.locator('#nav-list a[data-nav="expansion"]').click();
    await expect(page).toHaveURL(/#s=expansion$/);
    await expect(page.locator("#expansion-title")).toBeFocused();
    await expect(page.locator("#expansion-title")).toBeInViewport();
    await expect(page.locator('#nav-list a[aria-current="location"]')).toHaveText("3. Expansion");
    // A second click on the same link, after scrolling away, goes back there too.
    await page.locator("#sources").scrollIntoViewIfNeeded();
    await expect(page.locator('#nav-list a[aria-current="location"]')).toHaveText("Sources");
    await page.locator('#nav-list a[data-nav="expansion"]').click();
    await expect(page.locator("#expansion-title")).toBeInViewport();
    // Scrolling by hand also moves the mark.
    await page.locator("#glossary-title").scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 300);
    await expect(page.locator('#nav-list a[aria-current="location"]')).toHaveText("Glossary");
    // Back and forward in the history work.
    await page.goBack();
    await expect(page.locator("#what-title")).toBeInViewport();
  });

  test("every chapter ends with links to the one before and the one after", async ({ page }) => {
    await open(page);
    await expect(page.locator("nav.pagers")).toHaveCount(NAV_IDS.length);
    await expect(page.locator("#what nav.pagers a")).toHaveText(["Next" + "Timeline"]);
    await expect(page.locator("#progress nav.pagers a")).toHaveText(["Previous" + "Sources"]);
    await expect(page.locator("#people nav.pagers a")).toHaveText(["Previous" + "Misconceptions", "Next" + "Glossary"]);
    await expect(page.locator("#what nav.pagers")).toHaveAttribute("aria-label", "Before and after “What it is”");
    await page.locator("#what nav.pagers a.next").click();
    await expect(page).toHaveURL(/#s=timeline$/);
    await expect(page.locator("#timeline-title")).toBeFocused();
    await expect(page.locator("#timeline-title")).toBeInViewport();
    await page.locator("#timeline nav.pagers a.prev").click();
    await expect(page.locator("#what-title")).toBeFocused();
    // The same link again, after scrolling away, still goes there.
    await page.locator("#what nav.pagers a.next").click();
    await page.locator("#what-title").scrollIntoViewIfNeeded();
    await page.locator("#what nav.pagers a.next").click();
    await expect(page.locator("#timeline-title")).toBeInViewport();
  });

  test("on a phone the list is a select that stays reachable and never covers the heading", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await expect(page.locator("#nav-list")).toBeHidden();
    await page.locator("#nav-select").selectOption("age");
    await expect(page).toHaveURL(/#s=age$/);
    await expect(page.locator("#age-title")).toBeFocused();
    await expect(page.locator("#nav-select")).toBeInViewport();
    const gap = await page.evaluate(() => document.getElementById("age-title").getBoundingClientRect().top - document.querySelector(".story-nav").getBoundingClientRect().bottom);
    expect(gap).toBeGreaterThanOrEqual(0);
    await page.locator("#people-title").scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 200);
    await expect(page.locator("#nav-select")).toHaveValue("people");
  });

  test("a link with settings opens that chapter with those settings", async ({ page }) => {
    await open(page, { hash: "#s=age&h0=70&om=0.3&z=2&rad=0" });
    await expect(page.locator("#age-title")).toBeInViewport();
    await expect(page.locator("#lc-h0")).toHaveValue("70");
    await expect(page.locator("#lc-omegaM")).toHaveValue("0.3");
    await expect(page.locator("#lc-z")).toHaveValue("2");
    await expect(page.locator("#lc-radiation")).not.toBeChecked();
    const row = fx.cases.find((c) => c.h0 === 70 && c.omega_m === 0.3 && !c.radiation);
    await expect(out(page, "age", "#demo-lcdm")).toHaveText(gyr(row.age_gyr));
    await expect(page.locator("#notice")).toBeHidden();
    // Another link in the same tab changes only what it names.
    await page.evaluate(() => {
      window.location.hash = "#s=timeline&e=bbn";
    });
    await expect(page.locator("#tl-epoch")).toHaveAttribute("data-epoch", "bbn");
    await expect(page.locator("#timeline-title")).toBeFocused();
    await expect(page.locator("#lc-h0")).toHaveValue("70");
    await page.evaluate(() => {
      window.location.hash = "#s=evidence&temp=5772";
    });
    await expect(out(page, "peak", "#demo-blackbody")).toHaveText(`502${NB}nm`);
    await expect(page.locator("#tl-epoch")).toHaveAttribute("data-epoch", "bbn");
  });

  test("invalid parts of a link are ignored and reported; nothing from the link becomes markup", async ({ page }) => {
    await open(page, { hash: "#s=age&h0=999&om=abc&z=2&evil=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E&%3Cb%3E=1" });
    await expect(page.locator("#notice")).toBeVisible();
    await expect(page.locator("#notice-text")).toHaveText("Part of the link was not valid and has been ignored: h0, om, evil and ?b?.");
    await expect(page.locator("#lc-h0")).toHaveValue("67.66");
    await expect(page.locator("#lc-omegaM")).toHaveValue("0.3111");
    await expect(page.locator("#lc-z")).toHaveValue("2");
    expect(await page.locator("main img, main b, main script").count()).toBe(0);
    await page.locator("#notice-close").click();
    await expect(page.locator("#notice")).toBeHidden();
    await page.evaluate((long) => {
      window.location.hash = long;
    }, `#s=age&x=${"y".repeat(300)}`);
    await expect(page.locator("#notice-text")).toContainText("(too long)");
    await page.evaluate(() => {
      window.location.hash = "#s=nope";
    });
    await expect(page.locator("#notice-text")).toHaveText("Part of the link was not valid and has been ignored: s.");
    await expectNoBrokenNumbers(page);
  });

  test("changing a demo writes its settings to the address, without adding history entries", async ({ page }) => {
    await open(page);
    const before = await page.evaluate(() => window.history.length);
    await page.locator('#demo-blackbody [data-preset="recombination"]').click();
    await expect(page).toHaveURL(/#s=evidence&temp=3000$/);
    await page.locator("#tl-jump").selectOption("recombination");
    await expect(page).toHaveURL(/#s=timeline&e=recombination$/);
    await page.locator("#ex-home").selectOption("5");
    await expect(page).toHaveURL(/#s=expansion&home=5$/);
    await page.locator("#lc-preset").selectOption("local");
    await expect(page).toHaveURL(/#s=age&h0=73\.04$/);
    expect(await page.evaluate(() => window.history.length)).toBe(before);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#lc-h0")).toHaveValue("73.04");
    await expect(page.locator("#lc-preset")).toHaveValue("local");
  });

  test("Swedish: switch, remembered, with Swedish numbers everywhere", async ({ page }) => {
    await open(page);
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("h1")).toHaveText("Big bang");
    await expect(page).toHaveTitle("Big bang");
    await expect(page.locator('[data-ui-lang="sv"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#status")).toHaveText("Sidan är nu på svenska.");
    expect(await stored(page, "lang")).toBe("sv");
    await expect(page.locator("#what-title")).toHaveText("Vad big bang är – och inte är");
    await expect(page.locator("#nav-list a").first()).toHaveText("1. Vad det är");
    await expect(out(page, "age", "#demo-lcdm")).toHaveText(gyr(planck.age_gyr, "sv"));
    await expect(out(page, "age", "#demo-lcdm")).toHaveText(`13,786 miljarder år`);
    await expect(page.locator("#lc-h0")).toHaveValue("67,66");
    await expect(out(page, "comp-darkEnergy")).toHaveText(`68,9${NB}%`);
    await expect(out(page, "peak", "#demo-blackbody")).toHaveText(`1,06${NB}mm`);
    await expect(out(page, "time", "#demo-timeline")).toHaveText(`13,8${NB}miljarder${NB}år`);
    await expect(page.locator("#what")).toContainText("13,8 miljarder år");
    await expect(page.locator(".how h3").first()).toHaveText("Hur vet vi det?");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await page.locator('[data-ui-lang="en"]').click();
    await expect(page.locator("h1")).toHaveText("The Big Bang");
    expect(await stored(page, "lang")).toBe("en");
    await expectNoBrokenNumbers(page);
  });

  test.describe("a Swedish browser", () => {
    test.use({ locale: "sv-SE" });
    test("gets Swedish without asking", async ({ page }) => {
      await open(page, { lang: null });
      await expect(page.locator("html")).toHaveAttribute("lang", "sv");
      await expect(page.locator("h1")).toHaveText("Big bang");
      expect(await stored(page, "lang")).toBeNull();
    });
  });

  test("changing language keeps the place in the page and the state of the demos", async ({ page }) => {
    await open(page, { hash: "#s=age&h0=70&om=0.3&z=3" });
    await page.locator("#tl-jump").selectOption("bbn");
    await page.locator("#ex-home").selectOption("3");
    await page.locator("#age .question").first().scrollIntoViewIfNeeded();
    // Pressed without scrolling to it (as a keyboard shortcut or a screen reader would).
    await page.locator('[data-ui-lang="sv"]').evaluate((button) => button.click());
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    const top = await page.evaluate(() => [...document.querySelectorAll("section.story")].findLast((s) => s.getBoundingClientRect().top <= 1)?.id);
    expect(top).toBe("age");
    await expect(page.locator("#lc-h0")).toHaveValue("70");
    await expect(page.locator("#lc-omegaM")).toHaveValue("0,3");
    await expect(page.locator("#lc-z")).toHaveValue("3");
    await expect(page.locator("#tl-epoch")).toHaveAttribute("data-epoch", "bbn");
    await expect(page.locator("#ex-home")).toHaveValue("3");
    await expect(out(page, "home", "#demo-expansion")).toHaveText("Galax D");
  });
});

test.describe("the timeline", () => {
  test("starts today and shows the fixture values there", async ({ page }) => {
    await open(page, { hash: "#s=timeline" });
    const demo = "#demo-timeline";
    await expect(out(page, "time", demo)).toHaveText(f.formatDuration(fx.today.seconds, "en"));
    await expect(out(page, "time", demo)).toHaveText(`13.8${NB}billion${NB}years`);
    await expect(out(page, "temperature", demo)).toHaveText(f.formatTemperature(fx.today.temperature, "en", { digits: 3 }));
    await expect(out(page, "temperature", demo)).toHaveText(`2.73${NB}K`);
    await expect(out(page, "energy", demo)).toHaveText(f.formatEnergy(fx.today.energy_ev, "en"));
    await expect(out(page, "scale", demo)).toHaveText("100%");
    await expect(out(page, "radius", demo)).toHaveText(f.formatLength(fx.today.radius_m, "en"));
    await expect(out(page, "radius", demo)).toHaveText(`46${NB}billion${NB}light-years`);
    await expect(out(page, "epoch", demo)).toHaveText("18. Today");
    await expect(out(page, "status", demo)).toHaveText("Observed");
    await expect(page.locator("#tl-later")).toBeDisabled();
    await expect(page.locator("#tl-chart svg circle.marker-dot")).toHaveCount(1);
  });

  test("recombination shows the fixture values: about 2,900 K at 380,000 years", async ({ page }) => {
    await open(page, { hash: "#s=timeline" });
    const demo = "#demo-timeline";
    await page.locator("#tl-jump").selectOption("recombination");
    const rec = fx.recombination;
    await expect(out(page, "time", demo)).toHaveText(`380,000${NB}years`);
    await expect(out(page, "temperature", demo)).toHaveText(f.about(f.formatTemperature(rec.temperature, "en"), "en"));
    await expect(out(page, "temperature", demo)).toHaveText(`about 2,900${NB}K`);
    await expect(out(page, "energy", demo)).toHaveText(f.about(f.formatEnergy(rec.energy_ev, "en"), "en"));
    await expect(out(page, "energy", demo)).toHaveText(`about 0.25${NB}eV`);
    await expect(out(page, "scale", demo)).toHaveText(f.about(f.formatScale(rec.scale, "en"), "en"));
    await expect(out(page, "scale", demo)).toHaveText("about 1/1,100");
    await expect(out(page, "radius", demo)).toHaveText(f.about(f.formatLength(rec.radius_m, "en"), "en"));
    await expect(out(page, "status", demo)).toHaveText("Observed");
    await expect(page.locator("#tl-epoch")).toContainText("cosmic microwave background");
    await expect(page.locator("#tl-epoch")).toContainText("What exists: Neutral hydrogen and helium gas");
    await expect(page.locator("#tl-summary")).toContainText("At 380,000 years");
    await expect(page.locator("#tl-time")).toHaveAttribute("aria-valuetext", /380,000.years: The first atoms/);
    await expect(page.locator("#status")).toContainText("about 380,000 years");
  });

  test("early times are orders of magnitude, and the earliest are marked as not established", async ({ page }) => {
    await open(page, { hash: "#s=timeline&e=hadron" });
    const demo = "#demo-timeline";
    await expect(out(page, "temperature", demo)).toHaveText(`about 10¹²${NB}K`);
    await expect(out(page, "energy", demo)).toHaveText(`about 100${NB}MeV`);
    await expect(out(page, "status", demo)).toHaveText("Tested physics");
    await page.locator("#tl-jump").selectOption("neutrino");
    await expect(out(page, "temperature", demo)).toHaveText(`about 10¹⁰${NB}K`);
    await expect(out(page, "energy", demo)).toHaveText(`about 1${NB}MeV`);
    await page.locator("#tl-jump").selectOption("bbn");
    await expect(out(page, "time", demo)).toHaveText(`3.0${NB}minutes`);
    await expect(out(page, "temperature", demo)).toHaveText(`about 10⁹${NB}K`);
    await expect(out(page, "status", demo)).toHaveText("Observed");
    for (const id of ["planck", "gut", "inflation"]) {
      await page.locator("#tl-jump").selectOption(id);
      await expect(out(page, "status", demo)).toHaveText("Not established");
      for (const key of ["temperature", "energy", "scale", "radius"]) await expect(out(page, key, demo)).toHaveText("not established");
      await expect(page.locator("#tl-epoch")).toHaveAttribute("data-status", "open");
      await expect(page.locator("#tl-chart svg circle.marker-dot")).toHaveCount(0);
      await expect(page.locator("#tl-summary")).toContainText("nothing is established");
    }
    await page.locator("#tl-jump").selectOption("soup");
    await expect(out(page, "status", demo)).toHaveText("Not established");
    await expect(out(page, "temperature", demo)).toHaveText(`about 10²⁰${NB}K`);
    await expectNoBrokenNumbers(page);
  });

  test("the slider works with the keyboard, and the buttons step through the epochs", async ({ page }) => {
    await open(page, { hash: "#s=timeline" });
    const slider = page.locator("#tl-time");
    const time = () => page.locator("#tl-chart svg").getAttribute("data-time").then(Number);
    await slider.focus();
    const start = await time();
    await page.keyboard.press("ArrowLeft");
    await expect.poll(time).toBeLessThan(start);
    await expect(out(page, "scale", "#demo-timeline")).not.toHaveText("100%");
    await page.keyboard.press("Home");
    await expect.poll(time).toBe(-44);
    await expect(out(page, "epoch", "#demo-timeline")).toHaveText("1. The Planck epoch");
    await expect(page.locator("#tl-earlier")).toBeDisabled();
    await page.keyboard.press("End");
    await expect(out(page, "epoch", "#demo-timeline")).toHaveText("18. Today");
    await expect(out(page, "scale", "#demo-timeline")).toHaveText("100%");
    // Every epoch can be reached with the buttons, in order.
    const names = [];
    for (let i = EPOCHS.length - 1; i > 0; i -= 1) {
      await page.locator("#tl-earlier").click();
      await expect(page.locator("#tl-epoch")).toHaveAttribute("data-epoch", EPOCHS[i - 1].id);
      names.push(await page.locator("#tl-jump").inputValue());
    }
    expect(names).toEqual(EPOCHS.slice(0, -1).map((e) => e.id).reverse());
    await page.locator("#tl-later").click();
    await expect(page.locator("#tl-epoch")).toHaveAttribute("data-epoch", "gut");
    // From between two stops, "earlier" first goes to the stop of the epoch you are in.
    await setSlider(page, "#tl-time", 5);
    await expect(page.locator("#tl-epoch")).toHaveAttribute("data-epoch", "radiation");
    await page.locator("#tl-later").click();
    await expect(out(page, "time", "#demo-timeline")).toHaveText(`1,000${NB}years`);
    await page.locator("#tl-reset").click();
    await expect(out(page, "epoch", "#demo-timeline")).toHaveText("18. Today");
    await expect(page.locator("#status")).toHaveText("The demo has been reset.");
    await expect(page).toHaveURL(/#s=timeline$/);
  });

  test("the chart has a name, a summary and a table of all epochs", async ({ page }) => {
    await open(page, { hash: "#s=timeline&e=recombination" });
    const svg = page.locator("#tl-chart svg");
    await expect(svg).toHaveAttribute("role", "img");
    await expect(svg).toHaveAttribute("aria-label", /temperature of the universe against time/);
    await expect(svg).toHaveAttribute("aria-describedby", "tl-summary");
    await expect(svg.locator("polyline.curve")).toHaveCount(2);
    await expect(page.locator("#demo-timeline .legend li")).toHaveText(["Not established", "Tested physics", "Observed"]);
    await page.locator("#demo-timeline summary").click();
    const rows = page.locator("#demo-timeline tbody tr");
    await expect(rows).toHaveCount(EPOCHS.length);
    await expect(rows.nth(0)).toContainText("not established");
    await expect(page.locator('#demo-timeline tr[data-epoch="recombination"]')).toContainText(`about 2,900${NB}K`);
    await expect(page.locator('#demo-timeline tr[data-epoch="quark"]')).toContainText(`about 10¹⁵${NB}K`);
    await expect(page.locator('#demo-timeline tr[data-epoch="today"]')).toContainText(`2.73${NB}K`);
    await expect(page.locator('#demo-timeline tr[data-epoch="inflation"]')).toContainText("Not established");
  });
});

test.describe("the expansion", () => {
  const rows = (page) =>
    page.locator("#ex-table tbody tr").evaluateAll((list) => list.map((r) => ({ id: r.dataset.galaxy, distance: Number(r.dataset.distance), speed: Number(r.dataset.speed) })));
  const ratios = async (page) => (await rows(page)).map((r) => r.speed / r.distance);

  test("from the first home galaxy every other recedes with speed proportional to distance", async ({ page }) => {
    await open(page, { hash: "#s=expansion" });
    await expect(out(page, "home", "#demo-expansion")).toHaveText("Galaxy A");
    await expect(out(page, "hubble", "#demo-expansion")).toHaveText(`67.7${NB}km/s per Mpc`);
    await expect(out(page, "ratio", "#demo-expansion")).toHaveText(`67.7${NB}km/s per Mpc`);
    await expect(out(page, "limit", "#demo-expansion")).toHaveText(`${f.formatSig(fx.special.hubble_distance_gly, "en", 3)} billion light-years`);
    await expect(page.locator("#ex-table tbody tr")).toHaveCount(GALAXIES.length - 1);
    for (const ratio of await ratios(page)) expect(ratio).toBeCloseTo(67.66, 9);
    const list = await rows(page);
    expect(list.map((r) => r.distance)).toEqual([...list.map((r) => r.distance)].sort((a, b) => a - b));
    await expect(page.locator("#ex-summary")).toContainText("Seen from galaxy A, all 13 others move straight away.");
    await expect(page.locator("#ex-summary")).toContainText("13 of 13 are inside the picture.");
  });

  test("any other galaxy can be home, by list, pointer or keyboard: still proportional, no centre", async ({ page }) => {
    await open(page, { hash: "#s=expansion" });
    const fromA = await rows(page);
    await page.locator("#ex-home").selectOption("5");
    await expect(out(page, "home", "#demo-expansion")).toHaveText("Galaxy F");
    await expect(page.locator("#ex-table caption")).toHaveText("Distances and speeds seen from galaxy F");
    await expect(page.locator("#status")).toHaveText("Galaxy F is now home. All the others still recede from it.");
    let list = await rows(page);
    expect(list).toHaveLength(GALAXIES.length - 1);
    expect(list.map((r) => r.id)).not.toContain("F");
    for (const r of list) expect(r.speed / r.distance).toBeCloseTo(67.66, 9);
    // The distance from F to A is the distance from A to F.
    expect(list.find((r) => r.id === "A").distance).toBeCloseTo(fromA.find((r) => r.id === "F").distance, 9);

    // With the pointer: the clicked galaxy becomes home and does not move.
    const c = page.locator('#ex-chart g.galaxy[data-galaxy="C"]');
    const before = await c.evaluate((g) => [g.dataset.x, g.dataset.y]);
    await c.click();
    await expect(c).toHaveAttribute("aria-pressed", "true");
    await expect(out(page, "home", "#demo-expansion")).toHaveText("Galaxy C");
    expect(await c.evaluate((g) => [g.dataset.x, g.dataset.y])).toEqual(before);
    await expect(page.locator('#ex-chart g.galaxy[aria-pressed="true"]')).toHaveCount(1);
    for (const ratio of await ratios(page)) expect(ratio).toBeCloseTo(67.66, 9);

    // With the keyboard: Tab to a galaxy and press Enter or Space.
    const m = page.locator('#ex-chart g.galaxy[data-galaxy="M"]');
    await m.focus();
    await expect(m).toHaveAttribute("aria-label", /^Galaxy M: [\d,.]+ megaparsecs away, receding at [\d,.]+ km\/s\. Make it home\.$/);
    await page.keyboard.press("Enter");
    await expect(out(page, "home", "#demo-expansion")).toHaveText("Galaxy M");
    await expect(m).toBeFocused();
    await expect(m).toHaveAttribute("aria-label", "Galaxy M, home");
    const k = page.locator('#ex-chart g.galaxy[data-galaxy="K"]');
    await k.focus();
    await page.keyboard.press("Space");
    await expect(out(page, "home", "#demo-expansion")).toHaveText("Galaxy K");
    for (const ratio of await ratios(page)) expect(ratio).toBeCloseTo(67.66, 9);
    await expect(page.locator("#ex-home")).toHaveValue(String(GALAXIES.findIndex((g) => g.id === "K")));
  });

  test("a galaxy that is clicked stays under the pointer, also when space has been stretched", async ({ page }) => {
    await open(page, { hash: "#s=expansion" });
    await setSlider(page, "#ex-scale", 0.6);
    await expect(out(page, "scale", "#demo-expansion")).toHaveText("0.60");
    const positions = () => page.locator("#ex-chart g.galaxy").evaluateAll((list) => Object.fromEntries(list.map((g) => [g.dataset.galaxy, [Number(g.dataset.x), Number(g.dataset.y)]])));
    for (const id of ["J", "D", "A"]) {
      const before = await positions();
      await page.locator(`#ex-chart g.galaxy[data-galaxy="${id}"]`).click();
      await expect(out(page, "home", "#demo-expansion")).toHaveText(`Galaxy ${id}`);
      // Nothing moves at all when only the point of view changes.
      expect(await positions()).toEqual(before);
    }
    // Stretching now happens around the new home: it stays, the others move away from it.
    const before = await positions();
    await setSlider(page, "#ex-scale", 1.2);
    const after = await positions();
    expect(after.A).toEqual(before.A);
    for (const id of ["B", "C", "H"]) {
      const d0 = Math.hypot(before[id][0] - before.A[0], before[id][1] - before.A[1]);
      const d1 = Math.hypot(after[id][0] - after.A[0], after[id][1] - after.A[1]);
      expect(d1 / d0).toBeCloseTo(2, 1);
    }
  });

  test("the scale factor stretches every distance by the same factor, and the rate follows the model", async ({ page }) => {
    await open(page, { hash: "#s=expansion" });
    const today = await rows(page);
    await setSlider(page, "#ex-scale", 2);
    await expect(out(page, "scale", "#demo-expansion")).toHaveText("2.00");
    const later = await rows(page);
    for (const r of later) expect(r.distance).toBeCloseTo(2 * today.find((x) => x.id === r.id).distance, 9);
    const rate = hubbleAt(REFERENCE, 2);
    for (const r of later) expect(r.speed / r.distance).toBeCloseTo(rate, 9);
    await expect(out(page, "hubble", "#demo-expansion")).toHaveText(`${f.formatSig(rate, "en", 3)}${NB}km/s per Mpc`);
    await expect(page.locator("#ex-summary")).not.toContainText("13 of 13 are inside");
    // Keyboard on the slider.
    await page.locator("#ex-scale").focus();
    await page.keyboard.press("Home");
    await expect(out(page, "scale", "#demo-expansion")).toHaveText("0.25");
    const early = await rows(page);
    for (const r of early) expect(r.distance).toBeCloseTo(0.25 * today.find((x) => x.id === r.id).distance, 9);
    for (const r of early) expect(r.speed / r.distance).toBeCloseTo(hubbleAt(REFERENCE, 0.25), 8);
    await page.keyboard.press("ArrowRight");
    await expect(out(page, "scale", "#demo-expansion")).toHaveText("0.30");
    await expect(page).toHaveURL(/#s=expansion&a=30$/);
    // Reset.
    await page.locator("#ex-home").selectOption("7");
    await page.locator("#ex-reset").click();
    await expect(out(page, "scale", "#demo-expansion")).toHaveText("1.00 (today)");
    await expect(out(page, "home", "#demo-expansion")).toHaveText("Galaxy A");
    expect(await rows(page)).toEqual(today);
  });

  test("the animation plays only when asked, and can be paused", async ({ page }) => {
    await open(page, { hash: "#s=expansion" });
    const value = () => page.locator("#ex-scale").inputValue().then(Number);
    const play = page.locator("#ex-play");
    await expect(play).toHaveText("Play the expansion");
    // Nothing moves by itself.
    const still = await value();
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await value()).toBe(still);
    await play.click();
    await expect(play).toHaveText("Pause");
    await expect(play).toHaveAttribute("aria-pressed", "true");
    await expect.poll(value, { timeout: 10_000 }).toBeGreaterThan(still);
    await play.click();
    await expect(play).toHaveText("Play the expansion");
    const paused = await value();
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
    expect(await value()).toBe(paused);
    // Moving the slider by hand stops it too.
    await play.click();
    await expect(play).toHaveText("Pause");
    await setSlider(page, "#ex-scale", 0.5);
    await expect(play).toHaveText("Play the expansion");
    await expect(out(page, "scale", "#demo-expansion")).toHaveText("0.50");
  });

  test("the animation stops when the figure leaves the screen and when the tab is hidden", async ({ page }) => {
    await open(page, { hash: "#s=expansion" });
    const play = page.locator("#ex-play");
    await setSlider(page, "#ex-scale", 0.25);
    await play.click();
    await expect(play).toHaveText("Pause");
    await page.locator("#sources-title").scrollIntoViewIfNeeded();
    await expect(play).toHaveText("Play the expansion");
    await play.scrollIntoViewIfNeeded();
    await setSlider(page, "#ex-scale", 0.25);
    await play.click();
    await expect(play).toHaveText("Pause");
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(play).toHaveText("Play the expansion");
    // While the tab is hidden it cannot be started.
    await play.click();
    await expect(play).toHaveText("Play the expansion");
  });

  test.describe("with reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("there is no animation, and the slider shows the same thing", async ({ page }) => {
      await open(page, { hash: "#s=expansion" });
      await expect(page.locator("#ex-play")).toBeHidden();
      await expect(page.locator("#ex-motion")).toBeVisible();
      await expect(page.locator("#ex-motion")).toContainText("reduced motion");
      await expect(page.locator("#ex-chart")).toHaveAttribute("data-motion", "reduced");
      await setSlider(page, "#ex-scale", 1.5);
      await expect(out(page, "scale", "#demo-expansion")).toHaveText("1.50");
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe("auto");
    });
  });

  test("switching reduced motion on stops a running animation", async ({ page }) => {
    await open(page, { hash: "#s=expansion" });
    const play = page.locator("#ex-play");
    const value = () => page.locator("#ex-scale").inputValue().then(Number);
    await setSlider(page, "#ex-scale", 0.25);
    await play.click();
    await expect(play).toHaveText("Pause");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(play).toBeHidden();
    // The loop itself has ended (the button is hidden, but its state tells).
    await expect(play).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("#ex-motion")).toBeVisible();
    const stopped = await value();
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
    expect(await value()).toBe(stopped);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(play).toBeVisible();
    await expect(play).toHaveText("Play the expansion");
  });

  test("the redshift calculator: 1 + z, the stretched line and the temperature", async ({ page }) => {
    await open(page, { hash: "#s=expansion" });
    const demo = "#demo-redshift";
    await expect(page.locator("#rs-z")).toHaveValue("1");
    await expect(out(page, "stretch", demo)).toHaveText("2.000");
    await expect(out(page, "scale", demo)).toHaveText("0.5000");
    await expect(out(page, "emitted", demo)).toHaveText(`121.6${NB}nm (ultraviolet)`);
    await expect(out(page, "observed", demo)).toHaveText(`243.1${NB}nm (ultraviolet)`);
    await expect(out(page, "temperature", demo)).toHaveText(`5.451${NB}K`);
    await page.locator("#rs-z").fill("1100");
    await expect(out(page, "stretch", demo)).toHaveText("1,101");
    await expect(out(page, "scale", demo)).toHaveText("1/1,101");
    await expect(out(page, "temperature", demo)).toHaveText(`${f.formatSig(fx.redshift.find((r) => r.z === 1100).temperature, "en", 4)}${NB}K`);
    await expect(out(page, "temperature", demo)).toHaveText(`3,001${NB}K`);
    await expect(out(page, "observed", demo)).toHaveText(`133.8${NB}µm (infrared)`);
    await page.locator("#rs-line").selectOption("hAlpha");
    await page.locator("#rs-z").fill("2.5");
    await expect(out(page, "emitted", demo)).toHaveText(`656.3${NB}nm (visible light)`);
    await expect(out(page, "observed", demo)).toHaveText(`2.297${NB}µm (infrared)`);
    await expect(page.locator("#rs-summary")).toContainText("every distance has grown 3.500 times");
    await expect(page).toHaveURL(/#s=expansion&line=hAlpha&zr=2\.5$/);
    await page.locator("#rs-z").fill("oops");
    await page.locator("#rs-reset").click();
    await expect(page.locator("#rs-z")).toHaveValue("1");
    await expect(page.locator("#rs-line")).toHaveValue("lymanAlpha");
    await expect(page.locator("#rs-error")).toBeHidden();
    await expect(out(page, "observed", demo)).toHaveText(`243.1${NB}nm (ultraviolet)`);
    await expect(page).toHaveURL(/#s=expansion$/);
  });

  test("invalid redshift gives a message and dashes, never NaN", async ({ page }) => {
    await open(page, { hash: "#s=expansion" });
    const demo = "#demo-redshift";
    for (const bad of ["abc", "-1", "10001", "1e3", "1.2.3", "<img src=x onerror=alert(1)>", "  ", ""]) {
      await page.locator("#rs-z").fill(bad);
      await expect(page.locator("#rs-error")).toBeVisible();
      await expect(page.locator("#rs-z")).toHaveAttribute("aria-invalid", "true");
      for (const key of ["stretch", "scale", "observed", "temperature"]) await expect(out(page, key, demo)).toHaveText("–");
      await expect(page.locator("#rs-summary")).toHaveText("No result: the redshift is not valid.");
      await expectNoBrokenNumbers(page);
    }
    await expect(page.locator("#rs-error")).toHaveText("Type a number.");
    await page.locator("#rs-z").fill("abc");
    await expect(page.locator("#rs-error")).toHaveText("Type a redshift from 0 to 10,000, for example 1.5.");
    expect(await page.locator("#demo-redshift img").count()).toBe(0);
    await page.locator("#rs-z").fill("0");
    await expect(page.locator("#rs-error")).toBeHidden();
    await expect(page.locator("#rs-z")).toHaveAttribute("aria-invalid", "false");
    await expect(out(page, "stretch", demo)).toHaveText("1.000");
    await expect(out(page, "temperature", demo)).toHaveText(`2.726${NB}K`);
    // A decimal comma is accepted, as Swedish readers type it.
    await page.locator("#rs-z").fill("0,5");
    await expect(out(page, "stretch", demo)).toHaveText("1.500");
  });
});

test.describe("the black-body curve", () => {
  test("2.725 K peaks near 1.06 mm in microwaves, 3000 K near 0.97 µm in infrared", async ({ page }) => {
    await open(page, { hash: "#s=evidence" });
    const demo = "#demo-blackbody";
    await expect(out(page, "temperature", demo)).toHaveText(`2.73${NB}K`);
    await expect(out(page, "peak", demo)).toHaveText(`1.06${NB}mm`);
    await expect(out(page, "peak", demo)).toHaveText(f.formatWavelength(fx.blackbody.find((b) => b.temperature === 2.725).peak_wavelength, "en"));
    await expect(out(page, "band", demo)).toHaveText("microwaves");
    await expect(out(page, "frequency", demo)).toHaveText(`160${NB}GHz`);
    await expect(out(page, "photons", demo)).toHaveText(`4.11${NB}×${NB}10² per cm³`);
    await expect(page.locator('#demo-blackbody [data-preset="cmb"]')).toHaveAttribute("aria-pressed", "true");
    expect(Number(await page.locator("#bb-chart svg").getAttribute("data-peak"))).toBeCloseTo(1.0634e-3, 6);

    await page.locator('#demo-blackbody [data-preset="recombination"]').click();
    await expect(out(page, "temperature", demo)).toHaveText(`3,000${NB}K`);
    await expect(out(page, "peak", demo)).toHaveText(`0.966${NB}µm`);
    await expect(out(page, "peak", demo)).toHaveText(f.formatWavelength(fx.blackbody.find((b) => b.temperature === 3000).peak_wavelength, "en"));
    await expect(out(page, "band", demo)).toHaveText("infrared");
    await expect(page.locator("#bb-summary")).toHaveText(`At 3,000${NB}K the curve peaks at 0.966${NB}µm: infrared.`);
    await expect(page.locator("#status")).toHaveText("Temperature: When the light was released (3000 K).");
    // The reference curve of today's background is drawn next to it.
    await expect(page.locator("#bb-chart svg polyline.curve")).toHaveCount(2);
    expect(Number(await page.locator("#bb-chart svg").getAttribute("data-peak"))).toBeCloseTo(0.9659e-6, 9);

    await page.locator('#demo-blackbody [data-preset="sun"]').click();
    await expect(out(page, "peak", demo)).toHaveText(`502${NB}nm`);
    await expect(out(page, "band", demo)).toHaveText("visible light");
    await expect(out(page, "power", demo)).toHaveText(`${f.formatSci(fx.blackbody.find((b) => b.temperature === 5772).exitance, "en", 3)}${NB}W/m²`);
  });

  test("the slider moves the peak, with pointer and keyboard", async ({ page }) => {
    await open(page, { hash: "#s=evidence" });
    const demo = "#demo-blackbody";
    const peak = () => page.locator("#bb-chart svg").getAttribute("data-peak").then(Number);
    await setSlider(page, "#bb-temp", 2000);
    await expect(out(page, "temperature", demo)).toHaveText(`100${NB}K`);
    await expect(out(page, "peak", demo)).toHaveText(`29.0${NB}µm`);
    await expect.poll(peak).toBeCloseTo(2.897771955e-5, 9);
    await page.locator("#bb-temp").focus();
    const before = await peak();
    await page.keyboard.press("ArrowRight");
    await expect.poll(peak).toBeLessThan(before);
    await page.keyboard.press("End");
    await expect(out(page, "temperature", demo)).toHaveText(`10,000${NB}K`);
    await expect(out(page, "peak", demo)).toHaveText(`290${NB}nm`);
    await expect(out(page, "band", demo)).toHaveText("ultraviolet");
    await page.keyboard.press("Home");
    await expect(out(page, "temperature", demo)).toHaveText(`1.00${NB}K`);
    await expect(out(page, "peak", demo)).toHaveText(`2.90${NB}mm`);
    await expect(page).toHaveURL(/#s=evidence&temp=1$/);
    await expect(page.locator("#bb-temp")).toHaveAttribute("aria-valuetext", `1.00${NB}K`);
    await page.locator("#bb-reset").click();
    await expect(out(page, "peak", demo)).toHaveText(`1.06${NB}mm`);
    await expect(page.locator('#demo-blackbody [data-preset="cmb"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(/#s=evidence$/);
    await expectNoBrokenNumbers(page);
  });

  test("the chart has a name, a summary, a legend in words and a table", async ({ page }) => {
    await open(page, { hash: "#s=evidence&temp=3000" });
    const svg = page.locator("#bb-chart svg");
    await expect(svg).toHaveAttribute("role", "img");
    await expect(svg).toHaveAttribute("aria-label", /brightness of a black body against wavelength/);
    await expect(svg).toHaveAttribute("aria-describedby", "bb-summary");
    await expect(page.locator("#demo-blackbody .legend li")).toHaveText(["the chosen temperature", "the background radiation today (2.725 K)", "visible light (380–750 nm)"]);
    await page.locator("#demo-blackbody summary").click();
    await expect(page.locator("#bb-table caption")).toHaveText(`Brightness at 3,000${NB}K, relative to the peak`);
    const rows = page.locator("#bb-table tbody tr");
    await expect(rows).toHaveCount(12);
    await expect(rows.nth(3)).toHaveText(`1${NB}µminfrared${f.formatPercent(relativeRadiance(1e-6, 3000) * 100, "en", 1)}`);
    await expect(rows.nth(3)).toContainText("99.7%");
    await expect(rows.nth(11)).toContainText("less than 0.05%");
  });
});

test.describe("the age calculator", () => {
  const demo = "#demo-lcdm";

  test("the Planck 2018 values give about 13.8 billion years", async ({ page }) => {
    await open(page, { hash: "#s=age" });
    await expect(page.locator("#lc-preset")).toHaveValue("planck2018");
    await expect(page.locator("#lc-h0")).toHaveValue("67.66");
    await expect(page.locator("#lc-omegaM")).toHaveValue("0.3111");
    await expect(page.locator("#lc-radiation")).toBeChecked();
    await expect(out(page, "age", demo)).toHaveText(gyr(planck.age_gyr));
    await expect(out(page, "age", demo)).toHaveText("13.786 billion years");
    expect(Number(await page.locator("#lc-chart svg").getAttribute("data-age"))).toBeCloseTo(13.7859, 3);
    await expect(out(page, "omegaL", demo)).toHaveText(f.formatNumber(planck.omega_l, "en", 4));
    await expect(out(page, "omegaR", demo)).toHaveText(f.formatSci(planck.omega_r, "en", 3));
    await expect(out(page, "hubbleTime", demo)).toHaveText(gyr(fx.special.hubble_time_gyr));
    await expect(out(page, "horizon", demo)).toHaveText("46.2 billion light-years");
    const z1 = pointAt(planck, 1);
    await expect(out(page, "ageAtZ", demo)).toHaveText(gyr(z1.age_gyr));
    await expect(out(page, "lookback", demo)).toHaveText(gyr(z1.lookback_gyr));
    await expect(out(page, "scale", demo)).toHaveText("0.5000");
    await expect(out(page, "temperature", demo)).toHaveText(`5.451${NB}K`);
    await expect(out(page, "distanceNow", demo)).toHaveText(`${f.formatSig((z1.comoving_mpc * fx.constants.mpc_in_mly) / 1000, "en", 3)} billion light-years`);
    await expect(page.locator("#lc-summary")).toContainText("the universe is 13.786 billion years old");
    await expect(page.locator("#lc-preset-note")).toContainText("13.787 ± 0.020");
  });

  test("the other presets, and looking back to the microwave background", async ({ page }) => {
    await open(page, { hash: "#s=age" });
    for (const id of ["wmap9", "local", "matterOnly", "planck2018"]) {
      await page.locator("#lc-preset").selectOption(id);
      await expect(out(page, "age", demo)).toHaveText(gyr(fx.presets[id].age_gyr));
      await expect(page.locator("#lc-preset")).toHaveValue(id);
    }
    await page.locator("#lc-preset").selectOption("matterOnly");
    await expect(out(page, "age", demo)).toHaveText("9.312 billion years");
    await expect(page.locator("#lc-radiation")).not.toBeChecked();
    await expect(out(page, "omegaR", demo)).toHaveText("0 (neglected)");
    await expect(out(page, "omegaL", demo)).toHaveText("0.0000");
    await expect(page.locator("#status")).toHaveText("Loaded: Matter only.");
    await page.locator("#lc-preset").selectOption("local");
    await expect(out(page, "age", demo)).toHaveText("12.771 billion years");
    await page.locator("#lc-preset").selectOption("planck2018");
    await page.locator("#lc-z").fill("1100");
    const z1100 = pointAt(planck, 1100);
    await expect(out(page, "ageAtZ", demo)).toHaveText(`${f.formatSig(z1100.age_gyr * 1e9, "en", 3)} years`);
    await expect(out(page, "ageAtZ", demo)).toHaveText("366,000 years");
    await expect(out(page, "lookback", demo)).toHaveText(gyr(z1100.lookback_gyr));
    await expect(out(page, "temperature", demo)).toHaveText(`3,001${NB}K`);
    await expect(out(page, "scale", demo)).toHaveText("1/1,101");
    await page.locator("#lc-z").fill("0");
    await expect(out(page, "lookback", demo)).toHaveText("0.000 billion years");
    await expect(out(page, "distanceNow", demo)).toHaveText("0 billion light-years");
  });

  test("your own values: checked against the fixtures, with and without radiation", async ({ page }) => {
    await open(page, { hash: "#s=age" });
    const pick = (h0, om, radiation) => fx.cases.find((c) => c.h0 === h0 && c.omega_m === om && c.radiation === radiation);
    await page.locator("#lc-h0").fill("70");
    await page.locator("#lc-omegaM").fill("0.3");
    await expect(page.locator("#lc-preset")).toHaveValue("custom");
    await expect(out(page, "age", demo)).toHaveText(gyr(pick(70, 0.3, true).age_gyr));
    await page.locator("#lc-radiation").uncheck();
    await expect(out(page, "age", demo)).toHaveText(gyr(pick(70, 0.3, false).age_gyr));
    await page.locator("#lc-h0").fill("90");
    await page.locator("#lc-omegaM").fill("0.9");
    await expect(out(page, "age", demo)).toHaveText(gyr(pick(90, 0.9, false).age_gyr));
    await page.locator("#lc-z").fill("3");
    await expect(out(page, "lookback", demo)).toHaveText(gyr(pointAt(pick(90, 0.9, false), 3).lookback_gyr));
    await page.locator("#lc-radiation").check();
    await page.locator("#lc-h0").fill("50");
    await page.locator("#lc-omegaM").fill("0,05");
    await expect(out(page, "age", demo)).toHaveText(gyr(pick(50, 0.05, true).age_gyr));
    // Raising H0 lowers the age.
    const age = async () => Number((await out(page, "age", demo).textContent()).split(" ")[0]);
    const low = await age();
    await page.locator("#lc-h0").fill("51");
    await expect.poll(age).toBeLessThan(low);
    await expect(page).toHaveURL(/#s=age&h0=51&om=0\.05&z=3$/);
    await page.locator("#lc-omegaM").fill("nonsense");
    await page.locator("#lc-reset").click();
    await expect(page.locator("#lc-preset")).toHaveValue("planck2018");
    await expect(page.locator("#lc-z")).toHaveValue("1");
    await expect(page.locator("#lc-radiation")).toBeChecked();
    await expect(page.locator("#lc-omegaM-error")).toBeHidden();
    await expect(out(page, "age", demo)).toHaveText("13.786 billion years");
    await expect(page).toHaveURL(/#s=age$/);
  });

  test("invalid input shows a message and dashes, never NaN", async ({ page }) => {
    await open(page, { hash: "#s=age" });
    const outputs = ["age", "omegaL", "omegaR", "hubbleTime", "horizon", "ageAtZ", "lookback", "scale", "temperature", "distanceNow", "distanceThen"];
    const cases = [
      ["#lc-h0", "abc", "That is not a valid value. A number from 50 to 90."],
      ["#lc-h0", "49", "That is not a valid value. A number from 50 to 90."],
      ["#lc-h0", "200", "That is not a valid value. A number from 50 to 90."],
      ["#lc-h0", "", "Type a number."],
      ["#lc-h0", "7e1", "That is not a valid value. A number from 50 to 90."],
      ["#lc-h0", "<img src=x onerror=alert(1)>", "That is not a valid value. A number from 50 to 90."],
      ["#lc-omegaM", "0", "That is not a valid value. A number from 0.05 to 1."],
      ["#lc-omegaM", "1.5", "That is not a valid value. A number from 0.05 to 1."],
      ["#lc-omegaM", "-0.3", "That is not a valid value. A number from 0.05 to 1."],
      ["#lc-omegaM", "1", "With radiation included, Ωm must be a little below 1. Lower Ωm or untick radiation."],
      ["#lc-z", "-1", "That is not a valid value. A number from 0 to 10,000."],
      ["#lc-z", "10001", "That is not a valid value. A number from 0 to 10,000."],
      ["#lc-z", "NaN", "That is not a valid value. A number from 0 to 10,000."],
      ["#lc-z", "Infinity", "That is not a valid value. A number from 0 to 10,000."],
    ];
    for (const [field, value, message] of cases) {
      const good = await page.locator(field).inputValue();
      await page.locator(field).fill(value);
      await expect(page.locator(`${field}-error`), `${field} = ${value}`).toHaveText(message);
      await expect(page.locator(field)).toHaveAttribute("aria-invalid", "true");
      for (const key of outputs) await expect(out(page, key, demo), `${key} for ${field} = ${value}`).toHaveText("–");
      await expect(page.locator("#lc-summary")).toHaveText("No result: correct the marked fields.");
      await expect(page.locator("#lc-chart svg")).toContainText("No chart: the values are not valid.");
      await expect(page.locator("#lc-table table")).toHaveCount(0);
      await expectNoBrokenNumbers(page);
      await page.locator(field).fill(good);
      await expect(page.locator(`${field}-error`)).toBeHidden();
      await expect(page.locator(field)).toHaveAttribute("aria-invalid", "false");
      await expect(out(page, "age", demo)).toHaveText("13.786 billion years");
    }
    expect(await page.locator("#demo-lcdm img").count()).toBe(0);
    // Ωm = 1 is fine once radiation is left out.
    await page.locator("#lc-omegaM").fill("1");
    await page.locator("#lc-radiation").uncheck();
    await expect(page.locator("#lc-omegaM-error")).toBeHidden();
    await expect(out(page, "age", demo)).not.toHaveText("–");
    // The limits themselves are valid.
    await page.locator("#lc-h0").fill("90");
    await page.locator("#lc-omegaM").fill("0.05");
    await page.locator("#lc-z").fill("10000");
    await expect(out(page, "age", demo)).not.toHaveText("–");
    await expectNoBrokenNumbers(page);
  });

  test("the chart marks today and the chosen redshift, and has a table", async ({ page }) => {
    await open(page, { hash: "#s=age&z=2" });
    const svg = page.locator("#lc-chart svg");
    await expect(svg).toHaveAttribute("role", "img");
    await expect(svg).toHaveAttribute("aria-describedby", "lc-summary");
    await expect(svg.locator("circle.marker-dot")).toHaveCount(1);
    await expect(svg.locator("rect.marker-square")).toHaveCount(1);
    await expect(svg).toContainText("today");
    await expect(svg).toContainText("z = 2");
    await page.locator("#demo-lcdm summary").click();
    const rows = page.locator("#lc-table tbody tr");
    await expect(rows).toHaveCount(8);
    for (const z of [0, 0.5, 1, 2, 3, 6, 10, 1100]) {
      const row = page.locator(`#lc-table tr[data-z="${z}"]`);
      const point = pointAt(planck, z);
      if (point) {
        expect(Number(await row.getAttribute("data-age"))).toBeCloseTo(point.age_gyr, 7);
        expect(Number(await row.getAttribute("data-lookback"))).toBeCloseTo(point.lookback_gyr, 7);
      }
    }
    await page.locator("#lc-z").fill("4.5");
    await expect(rows).toHaveCount(9);
    await page.locator("#lc-z").fill("0");
    await expect(svg.locator("rect.marker-square")).toHaveCount(0);
  });
});

test.describe("quiz and stored answers", () => {
  test("right and wrong answers get an explanation, and nothing is checked without a choice", async ({ page }) => {
    await open(page, { hash: "#s=what" });
    const q = page.locator('.question[data-question="what.0"]');
    const feedback = q.locator(".feedback");
    await q.locator("button").click();
    await expect(feedback).toHaveText("Choose an answer first.");
    await expect(feedback).toHaveAttribute("role", "status");
    expect(await stored(page, "quiz")).toBeNull();
    await q.getByLabel("An explosion at the centre of the universe").check();
    await q.locator("button").click();
    await expect(feedback).toHaveClass(/wrong/);
    await expect(feedback).toContainText("Not quite. The right answer is: How a hot, dense universe expanded and cooled.");
    await expect(feedback).toContainText("It has no centre");
    expect(JSON.parse(await stored(page, "quiz"))).toEqual({ v: 1, quiz: { "what.0": 0 } });
    await q.getByLabel("How a hot, dense universe expanded and cooled").check();
    await q.locator("button").click();
    await expect(feedback).toHaveClass(/right/);
    await expect(feedback).toContainText("Right.");
    expect(JSON.parse(await stored(page, "quiz"))).toEqual({ v: 1, quiz: { "what.0": 1 } });
    // With the keyboard: arrow keys choose, Enter checks.
    const q2 = page.locator('.question[data-question="what.1"]');
    await q2.locator("input").first().focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(q2.locator(".feedback")).toHaveClass(/right/);
  });

  test("answers are kept, counted and can be cleared after a confirmation in the page", async ({ page }) => {
    await open(page, { hash: "#s=progress", local: { [`${NS}.quiz`]: JSON.stringify({ v: 1, quiz: { "what.0": 1, "what.1": 0, "age.2": 1 } }) } });
    await expect(out(page, "answered")).toHaveText(`3 of ${QUESTIONS.length}`);
    await expect(out(page, "correct")).toHaveText(`2 of ${QUESTIONS.length}`);
    await expect(page.locator('.progress-table tr[data-section="what"] td')).toHaveText("1 right of 2 answered (3 questions)");
    await expect(page.locator('.progress-table tr[data-section="timeline"] td')).toHaveText("0 of 3 answered");
    await expect(page.locator('.question[data-question="what.0"] input').nth(1)).toBeChecked();
    await expect(page.locator('.question[data-question="what.1"] .feedback')).toHaveClass(/wrong/);
    // A new answer is counted at once.
    await page.locator('.question[data-question="open.0"]').getByLabel("A hypothesis that has not been tested").check();
    await page.locator('.question[data-question="open.0"] button').click();
    await expect(out(page, "answered")).toHaveText(`4 of ${QUESTIONS.length}`);
    await expect(out(page, "correct")).toHaveText(`3 of ${QUESTIONS.length}`);
    // Clearing asks first; "no" keeps everything.
    const clear = page.locator("#clear-progress");
    await clear.click();
    await expect(page.locator("#clear-confirm")).toBeVisible();
    await expect(clear).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#clear-no")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#clear-confirm")).toBeHidden();
    await expect(clear).toBeFocused();
    await expect(out(page, "answered")).toHaveText(`4 of ${QUESTIONS.length}`);
    await clear.click();
    await page.locator("#clear-yes").click();
    await expect(out(page, "answered")).toHaveText(`0 of ${QUESTIONS.length}`);
    await expect(page.locator("#status")).toHaveText("Your answers have been removed.");
    await expect(page.locator("#clear-progress")).toBeFocused();
    await expect(page.locator("#clear-progress")).toBeInViewport();
    expect(await stored(page, "quiz")).toBeNull();
    await expect(page.locator(".question input:checked")).toHaveCount(0);
    await expect(page.locator(".feedback.right, .feedback.wrong")).toHaveCount(0);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(out(page, "answered")).toHaveText(`0 of ${QUESTIONS.length}`);
  });

  test("the progress links lead to the chapters", async ({ page }) => {
    await open(page, { hash: "#s=progress" });
    await page.locator('.progress-table tr[data-section="evidence"] a').click();
    await expect(page).toHaveURL(/#s=evidence$/);
    await expect(page.locator("#evidence-title")).toBeFocused();
  });

  for (const [name, raw] of [["not JSON", "{broken"], ["the wrong shape", '{"v":1,"quiz":[1,2]}'], ["an old version", '{"v":0,"answers":{}}'], ["markup", "<img src=x onerror=alert(1)>"]]) {
    test(`unreadable stored answers (${name}) are backed up once and the page starts empty`, async ({ page }) => {
      await open(page, { local: { [`${NS}.quiz`]: raw } });
      await expect(page.locator("#notice")).toBeVisible();
      await expect(page.locator("#notice-text")).toContainText("could not be read");
      expect(await stored(page, "quiz.backup")).toBe(raw);
      expect(JSON.parse(await stored(page, "quiz"))).toEqual({ v: 1, quiz: {} });
      await expect(out(page, "answered")).toHaveText(`0 of ${QUESTIONS.length}`);
      expect(await page.locator("main img").count()).toBe(0);
      // A second unreadable value does not overwrite the first backup.
      await page.evaluate((key) => window.localStorage.setItem(key, "second"), `${NS}.quiz`);
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
      expect(await stored(page, "quiz.backup")).toBe(raw);
      await page.locator("#notice-close").click();
      await expect(page.locator("#notice")).toBeHidden();
    });
  }

  test("answers that no longer fit a question are dropped, the rest are kept", async ({ page }) => {
    await open(page, { hash: "#s=progress", local: { [`${NS}.quiz`]: JSON.stringify({ v: 1, quiz: { "what.0": 1, "what.1": 7, "gone.0": 0, "age.0": "1" } }) } });
    await expect(page.locator("#notice")).toBeHidden();
    await expect(out(page, "answered")).toHaveText(`1 of ${QUESTIONS.length}`);
    expect(await stored(page, "quiz.backup")).toBeNull();
  });

  test("when storage is blocked the page still works for this visit", async ({ page }) => {
    await page.addInitScript(() => {
      const refuse = () => {
        throw new DOMException("blocked", "SecurityError");
      };
      Storage.prototype.getItem = refuse;
      Storage.prototype.setItem = refuse;
      Storage.prototype.removeItem = refuse;
    });
    await page.goto(PAGE);
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#notice-text")).toContainText("does not allow the page to store anything");
    const q = page.locator('.question[data-question="what.0"]');
    await q.getByLabel("How a hot, dense universe expanded and cooled").check();
    await q.locator("button").click();
    await expect(q.locator(".feedback")).toHaveClass(/right/);
    await expect(out(page, "answered")).toHaveText(`1 of ${QUESTIONS.length}`);
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(q.locator(".feedback")).toHaveClass(/right/);
    await page.locator("#clear-progress").click();
    await page.locator("#clear-yes").click();
    await expect(out(page, "answered")).toHaveText(`0 av ${QUESTIONS.length}`);
  });
});

test.describe("glossary", () => {
  test("search ignores case and accents, in both languages, and typed text stays text", async ({ page }) => {
    await open(page, { hash: "#s=glossary" });
    await expect(page.locator("#glossary-list .term")).toHaveCount(GLOSSARY.length);
    await expect(page.locator("#glossary-count")).toHaveText(`${GLOSSARY.length} terms.`);
    const search = page.locator("#glossary-search");
    await search.fill("ROdforskjutning");
    await expect(page.locator('.term[data-term="redshift"]')).toBeVisible();
    await expect(page.locator('.term[data-term="redshift"] dt')).toHaveText("Redshift (z) Rödförskjutning (z)");
    await expect(page.locator('.term[data-term="redshift"] .other')).toHaveAttribute("lang", "sv");
    await search.fill("lemaitre");
    await expect(page.locator("#glossary-list .term")).toHaveCount(1);
    await expect(page.locator("#glossary-count")).toHaveText("1 term matches “lemaitre”.");
    await search.fill("<img src=x onerror=alert(1)>");
    await expect(page.locator("#glossary-list .term")).toHaveCount(0);
    await expect(page.locator("#glossary-count")).toHaveText("No term matches “<img src=x onerror=alert(1)>”.");
    expect(await page.locator("#glossary img").count()).toBe(0);
    await search.fill("");
    await expect(page.locator("#glossary-list .term")).toHaveCount(GLOSSARY.length);
    // The query survives a change of language, and the list is then sorted the Swedish way.
    await search.fill("mork");
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("#glossary-search")).toHaveValue("mork");
    await expect(page.locator('.term[data-term="dark-matter"] dt')).toHaveText("Mörk materia Dark matter");
    await page.locator("#glossary-search").fill("");
    const terms = await page.locator("#glossary-list .term dt span:first-child").allTextContents();
    expect(terms.indexOf("Återjonisering")).toBeGreaterThan(terms.indexOf("Wiens förskjutningslag"));
    expect(terms[0]).toBe("Absoluta nollpunkten");
  });
});

test.describe("print and resizing", () => {
  test("print shows everything unfolded, without controls", async ({ page }) => {
    await open(page);
    await page.emulateMedia({ media: "print" });
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    for (const selector of [".story-nav", ".site-header", "#demo-timeline .controls", "#ex-play", "#progress", ".question button", "nav.pagers", "#lc-reset"]) await expect(page.locator(selector).first()).toBeHidden();
    await expect(page.locator("#demo-timeline table")).toBeVisible();
    await expect(page.locator('details[data-myth="theory"] p')).toBeVisible();
    await expect(page.locator("#lc-chart svg")).toBeVisible();
    await expect(page.locator("#comp-chart svg")).toBeVisible();
    await expect(page.locator("#source-list")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await page.emulateMedia({ media: "screen" });
    await expect(page.locator('details[data-myth="theory"] p')).toBeHidden();
    await expect(page.locator("#demo-timeline table")).toBeHidden();
    // What was open before printing stays open.
    await page.locator('details[data-myth="place"] summary').click();
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await expect(page.locator('details[data-myth="place"] p')).toBeVisible();
    expect(new URL(page.url()).hash).toBe("");
  });

  test("charts are redrawn at the new width when the window changes", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, { hash: "#s=timeline" });
    const widths = () => page.locator("svg.chart-svg").evaluateAll((list) => list.map((svg) => [svg.getBoundingClientRect().width, svg.parentElement.clientWidth]));
    const wide = await widths();
    await page.setViewportSize({ width: 400, height: 800 });
    await expect.poll(async () => (await widths()).every(([svg, host]) => svg <= host + 0.5 && svg < 400)).toBe(true);
    expect((await widths())[0][0]).toBeLessThan(wide[0][0]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    // Redrawing does not touch the address or the state.
    expect(new URL(page.url()).hash).toBe("#s=timeline");
    await expect(out(page, "home", "#demo-expansion")).toHaveText("Galaxy A");
  });
});
