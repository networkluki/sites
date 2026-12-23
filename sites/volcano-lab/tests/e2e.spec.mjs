// The page in a browser. Under reduced motion nothing moves by itself, so every test but those at the
// end works with a still eruption that is moved on with Step.
import { CASES } from "../compare.js";
import { PRESETS, PRESET_IDS } from "../presets.js";
import { makeCase, forecast, judge } from "../monitor.js";
import { QUESTIONS } from "../quiz.js";
import { TERMS } from "../glossary.js";
import { PLACES } from "../terrain.js";
import { NS, clickLand, expect, expectNoBrokenNumbers, frames, open, openMap, out, picture, playing, step, stored, style, test, time } from "./helpers.mjs";

const EXPECTED = { hawaiian: "hawaiian", strombolian: "strombolian", vulcanian: "vulcanian", plinian: "plinian", phreatomagmatic: "phreatomagmatic", icelandic: "fissure" };
const slider = (page, id) => page.locator(`#c-${id}`);

test.describe("the simulator, still", () => {
  test.use({ reducedMotion: "reduce", viewport: { width: 1280, height: 900 } });

  test("starts paused with a note and something to see; Step, Play and Start over work", async ({ page }) => {
    await open(page);
    await expect(page.locator("#reduced-note")).toBeVisible();
    expect(await playing(page)).toBe("false");
    expect(await time(page)).toBe(10);
    await frames(page, 4);
    expect(await time(page)).toBe(10);
    const before = await picture(page);
    expect(before.colours).toBeGreaterThan(20);
    await page.locator("#step").click();
    expect(await time(page)).toBe(10.5);
    await frames(page, 3);
    expect((await picture(page)).sum).not.toBe(before.sum);
    await page.locator("#reset").click();
    expect(await time(page)).toBe(0);
    await expect(page.locator("#out-sofar")).toHaveText("none");
    await expect(page.locator("#out-vei")).toHaveText("0");
    await page.locator("#play").click();
    expect(await playing(page)).toBe("true");
    await expect.poll(() => time(page)).toBeGreaterThan(0);
  });

  test("every preset shows its style, its reason and its own picture", async ({ page }) => {
    await open(page);
    const sums = new Set();
    for (const id of PRESET_IDS) {
      await page.locator(`[data-preset="${id}"]`).click();
      await expect(page.locator(`[data-preset="${id}"]`)).toHaveAttribute("aria-pressed", "true");
      expect(await page.locator('#presets [aria-pressed="true"]').count()).toBe(1);
      expect(await style(page)).toBe(EXPECTED[id]);
      const name = await page.locator("#style-name").textContent();
      await expect(page.locator("#look")).toContainText(name);
      await expect(page.locator("#view-summary")).toContainText(name);
      await frames(page, 3);
      const p = await picture(page);
      expect(p.colours, id).toBeGreaterThan(20);
      sums.add(p.sum);
      await expectNoBrokenNumbers(page);
    }
    expect(sums.size).toBe(PRESET_IDS.length);
  });

  test("the sliders change the physics, and the style follows", async ({ page }) => {
    await open(page);
    expect(await style(page)).toBe("plinian");
    // Moved with the keyboard, like a visitor would: the supply down until it is a dome.
    await slider(page, "supply").focus();
    await page.keyboard.press("Home");
    expect(await style(page)).toBe("dome");
    await expect(page.locator("#live")).toHaveText("Lava dome");
    await expect(page.locator("#out-plume")).toHaveText("none");
    expect(await page.locator('#presets [aria-pressed="true"]').count()).toBe(0);
    await page.keyboard.press("End");
    expect(await style(page)).toBe("plinian");
    await expect(page.locator("#look")).toContainText("lets through only");
    await slider(page, "water").fill("0.2");
    expect(await style(page)).toBe("phreatomagmatic");
    await expect(page.locator("#v-water")).toHaveText("0.20\u00a0kg/kg");
    await expect(slider(page, "water")).toHaveAttribute("aria-valuetext", /^0\.20\skg\/kg$/);
    await slider(page, "water").fill("3");
    expect(await style(page)).toBe("pillow");
    // Wind bends the plume.
    await page.locator('[data-preset="plinian"]').click();
    const height = async () => parseFloat((await out(page, "plume")).split("–")[1]);
    const calm = await height();
    await slider(page, "wind").fill("40");
    expect(await height()).toBeLessThan(calm);
  });

  test("the figures grow with time, and the rest stand still", async ({ page }) => {
    await open(page, { hash: "#p=icelandic" });
    await page.locator("#reset").click();
    const flow = await out(page, "flow");
    await step(page, 20);
    const early = await out(page, "lava");
    await step(page, 60);
    expect(await time(page)).toBe(40);
    expect(await out(page, "lava")).not.toBe(early);
    expect(await out(page, "flow")).toBe(flow);
    await expect(page.locator("#elapsed")).toHaveText("180\u00a0days of 180\u00a0days");
    await expect(page.locator("#step")).toBeDisabled();
    await expect(page.locator("#play-label")).toHaveText("Play again");
    await page.locator("#play").click();
    await expect.poll(() => time(page)).toBeLessThan(39);
  });

  test("the labels in the picture can be hidden, and stay hidden", async ({ page }) => {
    await open(page);
    await frames(page, 3);
    const before = await picture(page);
    await page.locator("#labels").uncheck();
    await frames(page, 3);
    expect((await picture(page)).sum).not.toBe(before.sum);
    expect(await stored(page, "labels")).toBe("0");
    await page.reload();
    await expect(page.locator("#labels")).not.toBeChecked();
  });

  test("the comparison: 14 eruptions, and Load opens one in the simulator", async ({ page }) => {
    await open(page);
    await expect(page.locator("[data-load]")).toHaveCount(CASES.length);
    await expect(page.locator("#check-score")).toHaveText("Plume height: wrong by 14\u00a0% on average over 11 eruptions, 34\u00a0% at most. VEI: right in 9 of 10, never more than one step off.");
    const rows = page.locator('[data-check="sthelens"]');
    await expect(rows).toHaveCount(3);
    await expect(rows.last()).toContainText("−1");
    await page.locator('[data-load="grimsvotn"]').click();
    expect(await style(page)).toBe("phreatomagmatic");
    await expect(page.locator("#sim")).toBeFocused();
    await expect(page.locator("#view")).toBeInViewport();
    await expect(page).toHaveURL(/#e=50,0\.8,1140,60,0,1560,0\.2,10,48$/);
  });

  test("a link carries the eruption, the wind and the mudflows", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, { hash: "#p=hawaiian&to=n&mud=large" });
    expect(await style(page)).toBe("hawaiian");
    await expect(page.locator("#wind-to")).toHaveValue("n");
    await expect(page.locator("#lahar")).toHaveValue("large");
    await slider(page, "silica").fill("48.5");
    await page.locator("#share").click();
    await expect(page.locator("#notice")).toBeVisible();
    const url = page.url();
    expect(url).toMatch(/#e=48\.5,.*&to=n&mud=large$/);
    if ((await page.locator("#notice-text").textContent()).includes("copied")) expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
    await page.locator("#notice-close").click();
    await expect(page.locator("#notice")).toBeHidden();
    await page.reload();
    await expect(page.locator("#v-silica")).toHaveText("48.5\u00a0%");
  });

  test("a bad link is reported and the good parts are used; a changed hash is followed", async ({ page }) => {
    await open(page, { hash: "#e=1,2,3&to=w&x=<b>" });
    await expect(page.locator("#notice-text")).toHaveText("Parts of the link could not be used: x, e.");
    await expect(page.locator("#wind-to")).toHaveValue("w");
    expect(await style(page)).toBe("plinian");
    await page.evaluate(() => { window.location.hash = "#p=strombolian"; });
    await expect(page.locator("#sim")).toHaveAttribute("data-style", "strombolian");
  });

  test("a plain link goes to its place on the page", async ({ page }) => {
    await open(page, { hash: "#quiz" });
    await expect(page.locator("#quiz-title")).toBeInViewport();
    await expect(page.locator("#notice")).toBeHidden();
    await page.locator('.page-nav a[href="#glossary"]').click();
    await expect(page.locator("#glossary-title")).toBeInViewport();
    await expect(page).toHaveURL(/#glossary$/);
  });
});

test.describe("the map", () => {
  test.use({ reducedMotion: "reduce", viewport: { width: 1280, height: 900 } });
  const ash = async (page, id) => page.locator(`[data-place="${id}"] td`).first().textContent();

  test("the ash falls where the wind blows, and the words and the marked step follow the place", async ({ page }) => {
    await open(page);
    await openMap(page);
    await page.locator("#places summary").click();
    await expect(page.locator("#places-table tbody tr")).toHaveCount(PLACES.length);
    await expect(page.locator("#map-here")).toContainText("Askby: ");
    await expect(page.locator("#ash-steps .chosen")).toHaveCount(1);
    await expect(page.locator("#ash-steps .chosen .here")).toBeVisible();
    await expect(page.locator("#ash-steps .chosen")).toHaveAttribute("data-step", "5");
    const [east, west] = [await ash(page, "askby"), await ash(page, "vastersjo")];
    const before = await picture(page, "map-view");
    await page.locator("#wind-to").selectOption("w");
    await expect.poll(() => ash(page, "vastersjo")).not.toBe(west);
    expect(await ash(page, "askby")).not.toBe(east);
    expect((await picture(page, "map-view")).sum).not.toBe(before.sum);
    await expect(page).toHaveURL(/#to=w$/);
    await expectNoBrokenNumbers(page);
  });

  test("places are chosen by click, list and arrow keys", async ({ page }) => {
    await open(page);
    await openMap(page);
    const hamnudd = PLACES.find((p) => p.id === "hamnudd");
    await clickLand(page, hamnudd.x + 0.4, hamnudd.y);
    await expect(page.locator("#place")).toHaveValue("hamnudd");
    await expect(page.locator("#map-here")).toContainText("Hamnudd");
    await clickLand(page, -30, 15);
    await expect(page.locator("#place")).toHaveValue("own");
    await expect(page.locator("#map-here")).toContainText("Chosen point: no measurable ash");
    await page.locator("#place").selectOption("granhed");
    await expect(page.locator("#map-here")).toContainText("Granhed");
    await page.locator("#map-view").focus();
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("#place")).toHaveValue("own");
  });

  test("layers can be hidden, mudflows grow, and a new eruption changes the map", async ({ page }) => {
    await open(page);
    await openMap(page);
    let last = (await picture(page, "map-view")).sum;
    for (const id of ["ash", "mud"]) {
      await page.locator(`[data-layer="${id}"]`).uncheck();
      const now = (await picture(page, "map-view")).sum;
      expect(now, id).not.toBe(last);
      last = now;
    }
    await page.locator('[data-layer="mud"]').check();
    await page.locator("#places summary").click();
    const wet = () => page.locator("#places-table tbody td:nth-child(4)", { hasText: "yes" }).count();
    await page.locator("#lahar").selectOption("none");
    await expect.poll(wet).toBe(0);
    await page.locator("#lahar").selectOption("huge");
    await expect.poll(wet).toBeGreaterThan(1);
    await page.locator('[data-preset="icelandic"]').click();
    await openMap(page);
    await expect(page.locator('[data-place="askby"] td').first()).not.toHaveText("860\u00a0mm");
  });
});

test.describe("the other parts", () => {
  test.use({ reducedMotion: "reduce", viewport: { width: 1280, height: 900 } });

  test("the eruption scale: a step tells its volume, plume and examples", async ({ page }) => {
    await open(page);
    await expect(page.locator("#vei-yours")).toHaveText("The eruption in the simulator ends at VEI 4.");
    await page.locator('[data-vei="7"]').click();
    await expect(page.locator('[data-vei="7"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#vei-text")).toContainText("100\u00a0km³");
    await expect(page.locator("#vei-text")).toContainText("Tambora");
    for (const id of ["#cubes svg", "#climate svg", "#world svg"]) await expect(page.locator(id)).toHaveAccessibleName(/\S/);
    await expect(page.locator("#cubes-list li")).toHaveCount(7);
    // Nothing is drawn outside the pictures.
    const spill = await page.evaluate(() => [...document.querySelectorAll("#cubes svg, #climate svg")].flatMap((svg) => {
      const box = svg.getBoundingClientRect();
      return [...svg.querySelectorAll("path, rect, text")].map((el) => el.getBoundingClientRect()).filter((b) => b.left < box.left - 1 || b.right > box.right + 1 || b.top < box.top - 1 || b.bottom > box.bottom + 1).map((b) => `${b.left - box.left} ${b.right - box.right}`);
    }));
    expect(spill).toEqual([]);
  });

  test("the world map: by list and by click", async ({ page }) => {
    await open(page);
    await page.locator("#volcano").selectOption("etna");
    await expect(page.locator("#world-text")).toContainText("Etna, Italy");
    const svg = page.locator("#world svg");
    await svg.scrollIntoViewIfNeeded();
    const box = await svg.boundingBox();
    const { project, getVolcano } = await import("../world.js");
    const v = getVolcano("erebus") ?? getVolcano("fuji");
    const [x, y] = project([v.lon, v.lat]);
    await svg.click({ position: { x: x * box.width, y: y * box.height } });
    await expect(page.locator("#volcano")).toHaveValue(v.id);
  });

  test("the game: levels, the computed probability, the outcome and the tally", async ({ page }) => {
    await open(page);
    const game = page.locator("#game");
    const seed = Number(await game.getAttribute("data-seed"));
    const c = makeCase(seed);
    await page.locator("#chance-on").check();
    const levels = [];
    for (let week = 1; week <= c.readings.length; week += 1) {
      await expect(game).toHaveAttribute("data-week", String(week));
      const { next } = forecast(c.readings.slice(0, week));
      await expect(page.locator("#chance")).toContainText(`${Math.round(next * 100)}\u00a0%`);
      await expect(page.locator("#instruments svg").first()).toHaveAccessibleName(/Normal is/);
      const level = week % 3 === 0 ? 3 : 1;
      await page.locator(`#levels input[value="${level}"]`).check();
      levels.push(level);
      await page.locator("#next-week").click();
    }
    const { result } = judge(c, levels);
    await expect(page.locator("#outcome")).toHaveAttribute("data-result", result);
    await expect(page.locator("#outcome")).toBeFocused();
    expect(JSON.parse(await stored(page, "progress")).tally[result]).toBe(1);
    await expect(page.locator("#tally")).toContainText("So far: 1 volcanoes.");
    await page.locator("#next-week").click();
    await expect(page.locator("#outcome")).toBeHidden();
    await expect(game).toHaveAttribute("data-week", "1");
    expect(Number(await game.getAttribute("data-seed"))).not.toBe(seed);
    await page.locator("#tally-reset").click();
    await expect(page.locator("#tally")).toContainText("So far: 0 volcanoes.");
    await expectNoBrokenNumbers(page);
  });

  test("the quiz: answers get an explanation, are counted, kept and cleared", async ({ page }) => {
    await open(page);
    await expect(page.locator(".question")).toHaveCount(12);
    const [a, b] = QUESTIONS;
    await page.locator(`#${a.id}-${a.answer}`).check();
    await expect(page.locator(`#quiz-${a.id} .feedback`)).toContainText("Right!");
    await expect(page.locator(`#${a.id}-${a.answer}`)).toBeFocused();
    const wrong = (b.answer + 1) % b.en.options.length;
    await page.locator(`#${b.id}-${wrong}`).check();
    await expect(page.locator(`#quiz-${b.id} .feedback`)).toContainText(b.en.options[b.answer]);
    await expect(page.locator("#quiz-score")).toHaveText("1 right of 2 answered. 12 questions.");
    await page.reload();
    await expect(page.locator("#quiz-score")).toHaveText("1 right of 2 answered. 12 questions.");
    await page.locator("#quiz-reset").click();
    await expect(page.locator(".feedback")).toHaveCount(0);
    expect(JSON.parse(await stored(page, "progress")).answers).toEqual({});
  });

  test("the glossary search shows matches, and says when there are none", async ({ page }) => {
    await open(page);
    await expect(page.locator("#glossary-list dt")).toHaveCount(TERMS.length);
    await page.locator("#glossary-q").fill("caldera");
    await expect(page.locator("#glossary-list")).toContainText("kaldera");
    await page.locator("#glossary-q").fill("<img src=x>");
    await expect(page.locator("#glossary-count")).toHaveText("No terms match.");
  });

  test("history, facts and sources are there, and every reference leads somewhere", async ({ page }) => {
    await open(page);
    expect(await page.locator(".history").count()).toBeGreaterThanOrEqual(15);
    await expect(page.locator(".history .deaths")).toHaveCount(await page.locator(".history").count());
    await expect(page.locator(".myth")).toHaveCount(10);
    await expect(page.locator(".type")).toHaveCount(7);
    await expect(page.locator("#iceland .notice")).toContainText("As of 1 December 2026");
    const lost = await page.evaluate(() => [...document.querySelectorAll('main a[href^="#"]')].map((a) => a.getAttribute("href").slice(1)).filter((id) => !document.getElementById(id)));
    expect(lost).toEqual([]);
    for (const a of await page.locator("#source-list a").all()) expect(await a.getAttribute("href")).toMatch(/^https:\/\//);
  });

  test("corrupt progress is backed up and the page starts afresh", async ({ page }) => {
    await open(page, { local: { [`${NS}.progress`]: '{"v":1,"answers":[' } });
    await expect(page.locator("#notice")).toBeVisible();
    expect(await stored(page, "progress.backup")).toBe('{"v":1,"answers":[');
    expect(JSON.parse(await stored(page, "progress")).answers).toEqual({});
  });

  test("with blocked storage everything works for the visit", async ({ page }) => {
    await page.addInitScript(() => {
      for (const name of ["getItem", "setItem"]) Storage.prototype[name] = function blocked() { throw new DOMException("blocked", "SecurityError"); };
    });
    await page.goto("/sites/volcano-lab/");
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await page.locator(`#${QUESTIONS[0].id}-0`).check();
    await expect(page.locator("#quiz-score")).toContainText("1 answered");
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("h1")).toHaveText("Vulkanlabbet");
    await expect(page.locator("#quiz-score")).toContainText("1 ");
  });

  test("the language changes every part, keeps the state, and is remembered", async ({ page }) => {
    await open(page, { hash: "#p=vulcanian" });
    await openMap(page);
    const english = await page.evaluate(() => [...document.querySelectorAll("main p, main h2, main h3:not(.history h3), main dt, main label, main button, main th")].map((el) => el.textContent.trim()).filter((s) => s.length > 24));
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page).toHaveTitle("Vulkanlabbet");
    expect(await style(page)).toBe("vulcanian");
    await expect(page.locator("#v-gas")).toHaveText("4,00\u00a0%");
    const left = await page.evaluate((old) => [...document.querySelectorAll("main p, main h2, main h3:not(.history h3), main dt, main label, main button, main th")].map((el) => el.textContent.trim()).filter((s) => old.includes(s) && !/^Sources|^Källor/.test(s)), english);
    expect(left).toEqual([]);
    await expect(page.locator("#map-here")).toContainText("Askby");
    await expectNoBrokenNumbers(page);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  });

  test("the browser's language is used when nothing is stored", async ({ browser }) => {
    const context = await browser.newContext({ locale: "sv-SE" });
    const page = await context.newPage();
    await page.goto("/sites/volcano-lab/");
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await context.close();
  });

  test("shortcuts can be switched off, and do not fire while typing", async ({ page }) => {
    await open(page);
    await page.locator("#glossary-q").focus();
    await page.keyboard.type("r .");
    await expect(page.locator("#glossary-q")).toHaveValue("r .");
    expect(await time(page)).toBe(10);
    await page.locator("#view").focus();
    await page.keyboard.press(".");
    expect(await time(page)).toBe(10.5);
    await page.keyboard.press("r");
    expect(await time(page)).toBe(0);
    await page.locator("#help summary").click();
    await page.locator("#shortcuts").uncheck();
    await page.locator("#view").focus();
    await page.keyboard.press(".");
    await page.keyboard.press("Space");
    expect(await time(page)).toBe(0);
    expect(await playing(page)).toBe("false");
    expect(await stored(page, "shortcuts")).toBe("0");
  });

  test("one h1, headings in order, unique ids, and every control has a name", async ({ page }) => {
    await open(page);
    await openMap(page);
    const result = await page.evaluate(() => {
      const levels = [...document.querySelectorAll("h1, h2, h3, h4")].map((el) => Number(el.tagName[1]));
      const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
      const dangling = [...document.querySelectorAll("[aria-labelledby], [aria-describedby]")].flatMap((el) => `${el.getAttribute("aria-labelledby") ?? ""} ${el.getAttribute("aria-describedby") ?? ""}`.trim().split(/\s+/)).filter((id) => !document.getElementById(id));
      return { h1: levels.filter((l) => l === 1).length, jumps: levels.filter((l, i) => i && l > levels[i - 1] + 1).length, twice: ids.filter((id, i) => ids.indexOf(id) !== i), dangling };
    });
    expect(result).toEqual({ h1: 1, jumps: 0, twice: [], dangling: [] });
    const names = await page.evaluate(() => [...document.querySelectorAll("button, select, input, canvas, svg:not([aria-hidden])")].filter((el) => el.tagName !== "svg" || el.closest("main")).length);
    expect(names).toBeGreaterThan(80);
    for (const el of await page.locator("#sim button:visible, #sim select:visible, #sim input:visible, #map select, #map input, canvas, #game input, #game button:visible, .site-header button, #glossary input, #types svg, #volcano").all()) await expect(el).toHaveAccessibleName(/\S/);
  });
});

test.describe("playing", () => {
  test.use({ reducedMotion: "no-preference", viewport: { width: 1280, height: 900 } });

  test("starts by itself; pause freezes the picture and Space starts it again", async ({ page }) => {
    await open(page);
    await expect(page.locator("#reduced-note")).toBeHidden();
    expect(await playing(page)).toBe("true");
    await expect.poll(() => time(page)).toBeGreaterThan(0.3);
    await page.locator("#play").click();
    expect(await playing(page)).toBe("false");
    const t = await time(page);
    const frozen = await picture(page);
    await frames(page, 8);
    expect(await time(page)).toBe(t);
    expect((await picture(page)).sum).toBe(frozen.sum);
    await page.locator("#view").focus();
    await page.keyboard.press("Space");
    await expect.poll(() => time(page)).toBeGreaterThan(t);
  });

  test("it plays to the end once and stops", async ({ page }) => {
    await open(page, { local: { [`${NS}.speed`]: "4" } });
    await expect(page.locator("#speed")).toHaveValue("4");
    await page.locator("#play").click();
    await step(page, 76);
    await page.locator("#play").click();
    await expect(page.locator("html")).toHaveAttribute("data-playing", "false", { timeout: 15000 });
    expect(await time(page)).toBe(40);
    await expect(page.locator("#play-label")).toHaveText("Play again");
    await expect(page.locator("#out-vei")).toHaveText("4");
  });

  test("the speed is remembered", async ({ page }) => {
    await open(page);
    await page.locator("#speed").selectOption("0.25");
    expect(await stored(page, "speed")).toBe("0.25");
    await page.reload();
    await expect(page.locator("#speed")).toHaveValue("0.25");
  });

  test("it rests while the picture is off the screen, and goes on when it is back", async ({ page }) => {
    await open(page);
    await expect.poll(() => time(page)).toBeGreaterThan(0.1);
    await page.locator("#sources").scrollIntoViewIfNeeded();
    await expect(page.locator("#view")).not.toBeInViewport();
    let last = -1;
    await expect.poll(async () => {
      const now = await time(page);
      const same = now === last;
      last = now;
      return same;
    }).toBe(true);
    await frames(page, 8);
    expect(await time(page)).toBe(last);
    expect(await playing(page)).toBe("true");
    await page.locator("#play").scrollIntoViewIfNeeded();
    await expect.poll(() => time(page)).toBeGreaterThan(last);
  });
});
