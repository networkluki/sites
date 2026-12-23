// The page in a browser: every kind of control once, in a few broad tests. The model itself is
// tested in unit.spec.mjs; here the page must show what the model says.
import { CHALLENGES } from "../challenges.js";
import { CONCEPTS } from "../concepts.js";
import { DISEASES } from "../diseases.js";
import { TERMS } from "../glossary.js";
import { HISTORY } from "../history.js";
import { QUESTIONS } from "../quiz.js";
import { RANGE_KEYS, defaults, withoutMeasures } from "../settings.js";
import { SOURCES } from "../sources.js";
import { infectedSoFar, tally } from "../town.js";
import { formatHash } from "../urlstate.js";
import { makeWorld, runOnce, stepWorld, summarize } from "../world.js";
import { NS, PAGE, day, expect, expectNoBrokenNumbers, frames, open, out, picture, playing, slide, step, stored, test } from "./helpers.mjs";

/** What the model says after some days with these settings. */
function model(more = {}, days = 0) {
  const s = { ...defaults(), ...more };
  const world = makeWorld(s);
  stepWorld(world, s, 0);
  for (let h = 0; h < days * 24 && !world.over; h += 1) stepWorld(world, s, 1);
  return { world, counts: tally(world.town, s), total: infectedSoFar(world.town) };
}
const counts = async (page) => Object.fromEntries(await Promise.all([..."seirvd"].map(async (k) => [k, Number(await page.locator(`#count-${k}`).textContent())])));

test.describe("paused start (reduced motion)", () => {
  test.use({ reducedMotion: "reduce", viewport: { width: 1280, height: 800 } });

  test("starts paused with a note; +1 day shows what the model says; Restart and the seed bring it back", async ({ page }) => {
    await open(page);
    await expect(page.locator("#reduced-note")).toBeVisible();
    await expect(page.locator("#disclaimer")).toContainText("not a forecast and not medical advice");
    await expect(page.locator('#disclaimer a[href="https://www.1177.se/"]')).toBeVisible();
    await expect(page.locator('#disclaimer a[href="https://www.folkhalsomyndigheten.se/"]')).toBeVisible();
    expect(await playing(page)).toBe("false");
    expect(await counts(page)).toEqual(model().counts);
    const before = await picture(page);
    expect(before.colours).toBeGreaterThan(5);
    await page.locator("#step").click();
    expect(await day(page)).toBe(1);
    await step(page, 24);
    expect(await day(page)).toBe(25);
    expect(await counts(page)).toEqual(model({}, 25).counts);
    await expect(page.locator("#day")).toHaveText("Day 25");
    await expect(page.locator("#live")).toContainText(`${model({}, 25).total} of 300 infected so far`);
    expect((await picture(page)).sum).not.toBe(before.sum);
    await page.locator("#restart").click();
    expect(await day(page)).toBe(0);
    await frames(page);
    expect((await picture(page)).sum).toBe(before.sum);
    await page.locator("#new-seed").click();
    await expect(page.locator("#seed")).not.toHaveValue("2");
    await frames(page);
    expect((await picture(page)).sum).not.toBe(before.sum);
    await page.locator("#seed").fill("2");
    await page.locator("#seed").press("Enter");
    await frames(page);
    expect((await picture(page)).sum).toBe(before.sum);
    await page.locator("#seed").fill("-5");
    await page.locator("#seed").press("Enter");
    await expect(page.locator("#seed")).toHaveValue("2");
  });

  test("the outbreak ends: it says so, stops, and Play begins again", async ({ page }) => {
    await open(page);
    await step(page, 200);
    const end = model({}, 200);
    expect(end.world.over).toBe(true);
    await expect(page.locator("#day-note")).toHaveText("The outbreak is over");
    await expect(page.locator("#live")).toContainText(`${end.total} of 300 people were infected`);
    await expect(page.locator("#play")).toHaveText(/Play again/);
    const last = await day(page);
    await step(page);
    expect(await day(page)).toBe(last);
    await expectNoBrokenNumbers(page);
    await page.locator("#play").click();
    expect(await playing(page)).toBe("true");
    await page.locator("#play").click();
    expect(await day(page)).toBeLessThan(last);
  });

  test("every slider and switch changes the settings, the address and the readings", async ({ page }) => {
    await open(page, { hash: "#s=two" });
    const wanted = { coverage: 40, isolation: 30, masks: 25, efficacy: 80, chance: 8, incubation: 5, infectious: 9, fatality: 3, contacts: 12, travel: 7 };
    expect(Object.keys(wanted).sort()).toEqual([...RANGE_KEYS].sort());
    for (const [key, value] of Object.entries(wanted)) {
      await slide(page, key, value);
      await expect(page.locator(`label[for="set-${key}"]`), key).toContainText(String(value));
      await expect(page.locator(`#set-${key}`)).toHaveAttribute("aria-valuetext", new RegExp(`${value}`));
    }
    for (const id of ["school", "work", "shops"]) await page.locator(`#close-${id}`).check();
    await page.locator("#deaths").uncheck();
    await expect(page.locator("#set-fatality")).toBeDisabled();
    await page.locator("#people").selectOption("200");
    await page.locator("#first").selectOption("5");
    const s = { ...defaults(), setup: "two", ...wanted, school: true, work: true, shops: true, deaths: false, people: 200, first: 5 };
    expect(new URL(page.url()).hash).toBe(formatHash({ settings: s, compare: false }));
    expect(await out(page, "r0")).toBe("8.64");
    await step(page, 12);
    expect(await counts(page)).toEqual(model(s, 12).counts);
    await page.locator("#clear").click();
    await expect(page.locator("#set-coverage")).toBeFocused();
    await expect(page.locator("#clear")).toBeDisabled();
    expect(await out(page, "rc")).toBe("8.64");
    expect(await day(page)).toBe(12); // measures can be changed without starting again
    await page.locator('[data-pathogen="c"]').click();
    expect(await out(page, "r0")).toBe("12.00");
    await page.locator('[data-setup="mixed"]').click();
    expect(await day(page)).toBe(0);
    await expect(page.locator("#set-travel")).toBeHidden();
    await expect(page.locator("#view")).toHaveAccessibleName(/everyone can meet everyone/);
  });

  test("compare mode: the same town without measures beside it, also in the chart's table", async ({ page }) => {
    await open(page, { hash: "#v=masks:60" });
    await page.locator("#compare").check();
    await step(page, 30);
    const [mine, other] = [model({ masks: 60 }, 30), model({}, 30)];
    expect(mine.total).toBeLessThan(other.total);
    await expect(page.locator("#own-label")).toHaveText(`Yours: ${mine.total} infected`);
    await expect(page.locator("#ref-label")).toHaveText(`No measures: ${other.total} infected`);
    expect((await picture(page)).sum).not.toBe((await picture(page, "view-ref")).sum);
    await page.locator("#table-details summary").click();
    const row = page.locator("#table tbody tr").last();
    await expect(row.locator("th")).toHaveText("30");
    await expect(row.locator("td").last()).toHaveText(String(other.counts.i));
    await expect(row.locator("td").nth(2)).toHaveText(String(mine.counts.i));
    expect(await page.locator("#table tbody tr").count()).toBeLessThan(20);
    for (const id of ["chart-ill", "chart-all"]) expect((await picture(page, id)).colours).toBeGreaterThan(3);
    const plain = (await picture(page, "chart-ill")).sum;
    await page.locator("#chart-ill").hover();
    expect((await picture(page, "chart-ill")).sum).not.toBe(plain);
    await page.locator("#compare").uncheck();
    await expect(page.locator("#stage-ref")).toBeHidden();
  });

  test("50 runs with and without measures: the numbers are the model's, and Stop stops", async ({ page }) => {
    await open(page, { hash: "#n=200&v=masks:50" });
    await expect(page.locator("#runs-status")).toHaveText("Nothing has been run yet.");
    await page.locator("#runs-go").click();
    await expect(page.locator("#runs-stop")).toBeFocused();
    await expect(page.locator("#runs-status")).toHaveText("100 of 100 done", { timeout: 25000 });
    const s = { ...defaults(), people: 200, masks: 50 };
    for (const [id, settings] of [["yours", s], ["without", withoutMeasures(s)]]) {
      const sum = summarize(Array.from({ length: 50 }, (_, i) => runOnce(settings, i)));
      await expect(page.locator(`#runs-text-${id}`)).toContainText(`${Math.round(sum.median * 100)}% of the people were infected`);
      await expect(page.locator(`#runs-text-${id}`)).toContainText(`${sum.small} of 50 stayed small`);
      const cells = await page.locator(`.histogram tbody tr td:nth-child(${id === "yours" ? 2 : 3})`).allTextContents();
      expect(cells.map(Number)).toEqual(sum.bins);
    }
    await expect(page.locator("#runs-go")).toBeFocused();
    await slide(page, "masks", 40);
    await expect(page.locator("#runs-status")).toContainText("have changed");
    await page.evaluate(() => {
      document.getElementById("runs-go").click();
      document.getElementById("runs-stop").click();
    });
    await expect(page.locator("#runs-status")).toContainText("Stopped after 0 of 100");
    await expect(page.locator("#runs-go")).toBeEnabled();
  });

  test("the calculators count, and say what is wrong with a bad number", async ({ page }) => {
    await open(page);
    await expect(page.locator("#growth-out")).toContainText("1,280 cases");
    await expect(page.locator("#test-out")).toContainText("Positive test: 16%");
    await page.locator("#test-prevalence").fill("20");
    await expect(page.locator("#test-out")).toContainText("Positive test: 83%");
    await expect(page.locator("#test-table tbody tr").first()).toHaveText("Positive1,900400");
    await expect(page.locator("#r-out-limit")).toHaveText("67%");
    await expect(page.locator("#r-out-need")).toHaveText("74%");
    await expect(page.locator("#r-out-final")).toHaveText("94%");
    await page.locator("#r-r0").fill("12");
    await expect(page.locator("#r-out-need")).toHaveText("not enough with this vaccine");
    await page.locator("#r-r0").fill("500");
    await expect(page.locator("#r-bad")).toHaveText("Enter numbers from 0.1 to 20.");
    await expect(page.locator("#r-r0")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#r-out")).toBeHidden();
    await page.locator("#r-r0").fill("0.8");
    await expect(page.locator("#r-out dt").last()).toHaveText("Halves in");
    await page.locator("#growth-days").fill("");
    await expect(page.locator("#growth-out")).toHaveText("Enter numbers from 0 to 365.");
    expect((await picture(page, "chart-flat")).colours).toBeGreaterThan(3);
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("#test-prevalence")).toHaveValue("20");
    await expectNoBrokenNumbers(page);
  });

  test("challenges and concepts open their settings; solved ones are kept", async ({ page }) => {
    await open(page);
    for (const c of CHALLENGES) {
      await page.locator(`[data-go="${c.id}"]`).click();
      expect(new URL(page.url()).hash, c.id).toBe(formatHash({ settings: c.start, compare: c.compare }));
    }
    for (const c of CONCEPTS) {
      await page.locator(`[data-concept="${c.id}"]`).click();
      expect(new URL(page.url()).hash, c.id).toBe(formatHash({ settings: c.start, compare: c.compare }));
      await expect(page.locator("#sim")).toBeFocused();
    }
    await page.locator('[data-go="limit"]').click();
    await slide(page, "coverage", 75);
    await expect(page.locator("#toast")).toContainText("On the threshold");
    await expect(page.locator('[data-challenge="limit"]')).toContainText("Solved");
    await expect(page.locator("#challenges-score")).toHaveText("1 of 10 solved.");
    await page.reload();
    await expect(page.locator("#challenges-score")).toHaveText("1 of 10 solved.");
  });

  test("the quiz and the glossary; everything has sources", async ({ page }) => {
    await open(page);
    const [q] = QUESTIONS;
    await page.locator(`#${q.id}-0`).check();
    await expect(page.locator(`#quiz-${q.id} .feedback`)).toContainText("Not quite.");
    await expect(page.locator(`#${q.id}-0`)).toBeFocused();
    await page.locator(`#${q.id}-${q.answer}`).check();
    await expect(page.locator(`#quiz-${q.id} .feedback`)).toContainText("Right.");
    await expect(page.locator("#quiz-score")).toHaveText("1 right of 1 answered. There are 10 questions.");
    await page.reload();
    await expect(page.locator(`#${q.id}-${q.answer}`)).toBeChecked();
    await page.locator("#quiz-reset").click();
    await expect(page.locator("#quiz-score")).toContainText("0 right of 0");
    await expect(page.locator("#glossary-list dt")).toHaveCount(TERMS.length);
    await page.locator("#glossary-q").fill("herd");
    await expect(page.locator("#glossary-list dt").first()).toContainText("herd immunity");
    await page.locator("#glossary-q").fill("<b>zzz");
    await expect(page.locator("#glossary-count")).toHaveText("No words match.");
    await expect(page.locator("#source-list li")).toHaveCount(SOURCES.length);
    await expect(page.locator("#disease-table tbody tr")).toHaveCount(DISEASES.length);
    await expect(page.locator('[data-disease="measles"]')).toContainText("12–18");
    await expect(page.locator('[data-disease="measles"]')).toContainText("92–94%");
    await expect(page.locator("#history-list > li")).toHaveCount(HISTORY.length);
    const broken = await page.evaluate(() => [...document.querySelectorAll('a[href^="#"]')].filter((a) => !document.getElementById(a.getAttribute("href").slice(1))).map((a) => a.outerHTML));
    expect(broken).toEqual([]);
  });

  test("links: settings are opened, bad parts reported, places scrolled to", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, { hash: "#s=two&n=400&seed=17&v=masks:30,nope:3&cmp=1" });
    await expect(page.locator("#notice")).toContainText("were ignored: v.");
    await expect(page.locator('[data-setup="two"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#compare")).toBeChecked();
    await page.locator("#share").click();
    await expect(page.locator("#notice")).toContainText("copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("#s=two&n=400&seed=17&v=masks:30&cmp=1");
    await page.locator("#notice-close").click();
    await page.evaluate(() => (window.location.hash = "#f=10"));
    await expect(page.locator("#first")).toHaveValue("10");
    await expect(page.locator('[data-setup="one"]')).toHaveAttribute("aria-pressed", "true");
    await page.evaluate(() => (window.location.hash = "#quiz"));
    await expect(page.locator("#quiz-title")).toBeInViewport();
    await expect(page.locator("#first")).toHaveValue("10");
  });

  test("corrupt progress is backed up; blocked storage does not matter", async ({ page, context }) => {
    await open(page, { local: { [`${NS}.progress`]: '{"v":1,"answers":[' } });
    await expect(page.locator("#notice")).toBeVisible();
    expect(await stored(page, "progress.backup")).toBe('{"v":1,"answers":[');
    expect(JSON.parse(await stored(page, "progress"))).toEqual({ v: 1, answers: {}, solved: [] });
    const other = await context.newPage();
    await other.addInitScript(() => {
      for (const name of ["getItem", "setItem"]) Storage.prototype[name] = function blocked() { throw new DOMException("blocked", "SecurityError"); };
    });
    await other.goto(PAGE);
    await expect(other.locator("html")).toHaveAttribute("data-ready", "true");
    await other.locator(`#${QUESTIONS[0].id}-0`).check();
    await expect(other.locator("#quiz-score")).toContainText("of 1 answered");
    await other.locator('[data-ui-lang="sv"]').click();
    await expect(other.locator("h1")).toHaveText("Epidemisimulatorn");
    await other.close();
  });

  test("Swedish: every part changes, the outbreak goes on, and it is remembered", async ({ page }) => {
    await open(page);
    await step(page, 10);
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page).toHaveTitle("Epidemisimulatorn");
    expect(await day(page)).toBe(10);
    await expect(page.locator("#day")).toHaveText("Dag 10");
    expect(await out(page, "r0")).toBe("3,00");
    await expect(page.locator('[data-challenge="luck"] h3')).toContainText("Tur i oturen");
    await expect(page.locator('[data-disease="measles"]')).toContainText("Mässling");
    await expect(page.locator("#concept-herd h3")).toHaveText("Flockimmunitet");
    await expect(page.locator("#view-summary")).toContainText("Dag 10");
    await expectNoBrokenNumbers(page);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  });

  test("the keyboard: shortcuts work, not while typing, and can be switched off", async ({ page }) => {
    await open(page);
    await page.locator("#sim").focus();
    await page.keyboard.press(".");
    expect(await day(page)).toBe(1);
    await page.keyboard.press("r");
    expect(await day(page)).toBe(0);
    await page.keyboard.press("Space");
    expect(await playing(page)).toBe("true");
    await page.keyboard.press("Space");
    expect(await playing(page)).toBe("false");
    await page.keyboard.press("r");
    await page.locator("#glossary-q").focus();
    await page.keyboard.type("r. ");
    await expect(page.locator("#glossary-q")).toHaveValue("r. ");
    expect(await day(page)).toBe(0);
    await page.locator("#help summary").click();
    await page.locator("#shortcuts").uncheck();
    await page.locator("#sim").focus();
    await page.keyboard.press(".");
    expect(await day(page)).toBe(0);
    expect(await stored(page, "shortcuts")).toBe("0");
  });

  test("one h1, headings in order, unique ids, and every control has a name", async ({ page }) => {
    await open(page);
    await page.locator("#table-details summary").click();
    await expect(page.locator("#table-caption")).toBeVisible();
    const result = await page.evaluate(() => {
      const levels = [...document.querySelectorAll("h1, h2, h3, h4")].map((el) => Number(el.tagName[1]));
      const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
      const dangling = [...document.querySelectorAll("[aria-labelledby], [aria-describedby]")].flatMap((el) => `${el.getAttribute("aria-labelledby") ?? ""} ${el.getAttribute("aria-describedby") ?? ""}`.trim().split(/\s+/)).filter((id) => !document.getElementById(id));
      return { h1: levels.filter((l) => l === 1).length, jumps: levels.filter((l, i) => i && l > levels[i - 1] + 1).length, twice: ids.filter((id, i) => ids.indexOf(id) !== i), dangling };
    });
    expect(result).toEqual({ h1: 1, jumps: 0, twice: [], dangling: [] });
    for (const el of await page.locator("button:visible, select:visible, input:visible, canvas:visible, progress:visible").all()) await expect(el).toHaveAccessibleName(/\S/);
  });
});

test.describe("playing", () => {
  test.use({ reducedMotion: "no-preference", viewport: { width: 1280, height: 900 } });

  test("starts by itself, people walk, pause freezes; the speed is used and remembered", async ({ page }) => {
    await open(page);
    expect(await playing(page)).toBe("true");
    await expect.poll(() => day(page), { timeout: 15000 }).toBeGreaterThan(0.2);
    const a = (await picture(page)).sum;
    await expect.poll(async () => (await picture(page)).sum !== a).toBe(true);
    await page.locator("#play").click();
    const stopped = await day(page);
    await page.locator("#speed").selectOption("10");
    expect(await stored(page, "speed")).toBe("10");
    await frames(page, 10);
    expect(await day(page)).toBe(stopped);
    await page.locator("#play").click();
    await expect.poll(() => day(page), { timeout: 20000 }).toBeGreaterThan(stopped + 5);
    await page.reload();
    await expect(page.locator("#speed")).toHaveValue("10");
  });

  test("it rests while the simulator is off the screen, and goes on when it is back", async ({ page }) => {
    await open(page);
    await expect.poll(() => day(page), { timeout: 15000 }).toBeGreaterThan(0.1);
    await page.locator("#sources").scrollIntoViewIfNeeded();
    await frames(page, 6);
    const rest = await day(page);
    await frames(page, 12);
    expect(await day(page)).toBe(rest);
    expect(await playing(page)).toBe("true");
    await page.locator("#sim").scrollIntoViewIfNeeded();
    await expect.poll(() => day(page), { timeout: 15000 }).toBeGreaterThan(rest);
  });
});
