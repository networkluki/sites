// The page in a browser: a few broad journeys through every part.
import { CHALLENGES } from "../challenges.js";
import { bestSpeed } from "../hotspot.js";
import { makeView, project } from "../geo.js";
import { quakeView } from "../draw-small.js";
import { QUESTIONS } from "../quiz.js";
import { SOURCES } from "../sources.js";
import { STATIONS, arrivals, dist, makeQuake } from "../waves.js";
import { expect, expectNoBrokenNumbers, frames, open, out, picture, playing, slide, step, stored, test, time } from "./helpers.mjs";

const hash = (page) => page.evaluate(() => window.location.hash);
const still = { reducedMotion: "reduce" };

test.describe("with less motion", () => {
  test.use(still);

  test("the lab: starts, motions, steps, readings, the log and starting over", async ({ page }) => {
    await open(page);
    await expect(page.locator("#reduced-note")).toBeVisible();
    expect(await playing(page)).toBe("false");
    await expect(page.locator('[data-start="rift"]')).toHaveAttribute("aria-pressed", "true");
    const first = await picture(page);
    expect(first.colours).toBeGreaterThan(8);
    await step(page, 10);
    expect(await time(page)).toBeCloseTo(10, 5);
    expect(await out(page, "moved")).toBe("500 km");
    expect(await out(page, "width")).toBe("367 km");
    await expect(page.locator("#look")).toContainText("A young sea");
    await expect(page.locator('#log [data-log="ocean"]')).toContainText("Red Sea");
    expect((await picture(page)).sum).not.toBe(first.sum);
    // Ten times 5 cm a year: the oldest new floor was made when the continent broke.
    expect(await out(page, "oldest")).toBe("7 million years");

    await page.locator('[data-start="margin"]').click();
    await expect(page.locator('[data-motion="together"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#age-left-row")).toBeVisible();
    await expect(page.locator("#age-right-row")).toBeHidden();
    expect(await time(page)).toBe(0);
    await slide(page, "speed", 8);
    await expect(page.locator("#speed-label")).toHaveText("Plate speed: 8 cm/year");
    await step(page, 15);
    await expect(page.locator("#look")).toContainText("Sea floor meets continent");
    await expect(page.locator('#log [data-log="arc"]')).toBeVisible();
    await expect(page.locator('[data-challenge="volcano"]')).toHaveClass(/done/);
    await expect(page.locator("#toast")).toBeVisible();
    const shallow = await picture(page);
    await page.locator("#deep").check();
    expect((await picture(page)).sum).not.toBe(shallow.sum);
    await expectNoBrokenNumbers(page);

    await page.locator('[data-start="sea"]').click();
    await step(page, 25);
    await expect(page.locator("#look")).toContainText("Continents collide");
    expect(await out(page, "crust")).toBe("70 km");
    expect(await out(page, "height")).toBe("5.8 km above the sea");
    await page.locator('[data-motion="past"]').click();
    await expect(page.locator("#look")).toContainText("Sliding past");
    await page.locator("#reset").click();
    expect(await time(page)).toBe(0);
    expect(await out(page, "moved")).toBe("0 km");
    await slide(page, "speed", 18);
    await step(page, 60);
    await expect(page.locator("#look")).toContainText("the model stops here");
    expect(await out(page, "moved")).toBe("8,000 km");
  });

  test("dragging and arrow keys move the plates, and Space plays", async ({ page }) => {
    await open(page);
    const box = await page.locator("#view").boundingBox();
    const y = box.y + box.height * 0.6;
    const drag = async (x1, y1, x2, y2) => {
      await page.mouse.move(box.x + box.width * x1, y1);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * x2, y2, { steps: 12 });
      await page.mouse.up();
    };
    await drag(0.8, y, 0.97, y);
    await expect(page.locator('[data-motion="apart"]')).toHaveAttribute("aria-pressed", "true");
    const opened = await time(page);
    expect(opened).toBeGreaterThan(1);
    await drag(0.95, y, 0.7, y);
    await expect(page.locator('[data-motion="together"]')).toHaveAttribute("aria-pressed", "true");
    await drag(0.8, y, 0.8, y - 120);
    await expect(page.locator('[data-motion="past"]')).toHaveAttribute("aria-pressed", "true");
    const before = await time(page);
    expect(before).toBeGreaterThan(opened);
    await page.locator("#view").focus();
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator('[data-motion="apart"]')).toHaveAttribute("aria-pressed", "true");
    expect(await time(page)).toBeCloseTo(before + 1, 5);
    await page.keyboard.press("ArrowRight");
    await expect(page.locator('[data-motion="together"]')).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Space");
    expect(await playing(page)).toBe("true");
    await expect.poll(() => time(page)).toBeGreaterThan(before + 2.2);
    await page.keyboard.press("Space");
    expect(await playing(page)).toBe("false");
    const paused = await time(page);
    await frames(page, 4);
    expect(await time(page)).toBe(paused);
  });

  test("continents: slider, steps, futures, globe and Sweden", async ({ page }) => {
    await open(page);
    await expect(page.locator("#when")).toHaveText("Today");
    const now = await picture(page, "paleo");
    await page.locator('[data-time="-250"]').click();
    await expect(page.locator("#when")).toHaveText("250 million years ago");
    await expect(page.locator("#paleo-sweden")).toHaveText("250 million years ago. Sweden lies at 27°\u00a0N.");
    await expect(page.locator("#hypothesis")).toBeHidden();
    const pangaea = await picture(page, "paleo");
    expect(pangaea.sum).not.toBe(now.sum);
    await page.locator("#names").uncheck();
    expect((await picture(page, "paleo")).sum).not.toBe(pangaea.sum);
    await page.locator('#paleo-kind [data-kind="globe"]').click();
    const globe = await picture(page, "paleo");
    await page.locator("#paleo").focus();
    await page.keyboard.press("ArrowRight");
    expect((await picture(page, "paleo")).sum).not.toBe(globe.sum);
    const seen = new Set();
    for (const [future, reach] of [["novo", 200], ["aurica", 250], ["amasia", 200], ["steady", 50], ["proxima", 250]]) {
      await page.locator("#future").selectOption(future);
      await expect(page.locator("#when")).toHaveText(`${reach} million years from now`);
      await expect(page.locator("#hypothesis")).toBeVisible();
      seen.add((await picture(page, "paleo")).sum);
      seen.add(await page.locator("#era").textContent());
    }
    expect(seen.size).toBe(10);
    await expect(page.locator('[data-challenge="times"]')).toHaveClass(/done/);
    await slide(page, "time", -335);
    await expect(page.locator("#time")).toHaveAttribute("aria-valuetext", "335 million years ago");
    await page.locator("#time-play").click();
    await expect.poll(async () => Number(await page.locator("#time").inputValue())).toBeGreaterThan(-333);
    await page.locator("#time-play").click();
    expect(await page.locator("#latitude-rows tr").count()).toBe(24);
    await expectNoBrokenNumbers(page);
  });

  test("today: click a plate and an event in the map, or choose them in the lists", async ({ page }) => {
    await open(page);
    await page.locator("#now").scrollIntoViewIfNeeded();
    const box = await page.locator("#now").boundingBox();
    const view = makeView({ width: Math.round(box.width), height: Math.round(box.height), lon: 0, lat: 0 });
    const click = async (at) => {
      const p = project(view, at);
      await page.mouse.click(box.x + p.x, box.y + p.y);
    };
    await click([-10, -32]);
    await expect(page.locator("#now-info h3")).toHaveText("African (Nubian) Plate");
    await click([142.4, 38.3]);
    await expect(page.locator("#now-info h3")).toHaveText("Tōhoku, Japan");
    await expect(page.locator("#now-info")).toContainText("11 March 2011 · Magnitude 9.1");
    await expect(page.locator("#plate")).toHaveValue("");
    await expect.poll(() => hash(page)).toBe("#e=tohoku");
    await page.locator("#plate").selectOption("PA");
    await expect(page.locator("#now-info")).toContainText("105 million km², 21% of the globe");
    await expect(page.locator("#event")).toHaveValue("");
    await page.locator("#event").selectOption("vesuvius");
    await expect(page.locator("#now-info")).toContainText("Year 79");
    await page.locator("#event").selectOption("eyjafjalla");
    await expect(page.locator("#now-info")).toContainText("April 2010");
    let last = (await picture(page, "now")).sum;
    for (const key of ["arrows", "volcanoes", "events"]) {
      await page.locator(`#show-${key}`).uncheck();
      const next = (await picture(page, "now")).sum;
      expect(next, key).not.toBe(last);
      last = next;
    }
    // Every plate and event can be shown without broken numbers.
    for (const id of ["plate", "event"]) {
      for (const value of await page.locator(`#${id} option`).evaluateAll((list) => list.map((o) => o.value).filter(Boolean))) {
        await page.locator(`#${id}`).selectOption(value);
        await expect(page.locator("#now-info h3")).not.toBeEmpty();
      }
    }
    await expectNoBrokenNumbers(page);
  });

  test("waves: three right distances, a guess where the circles meet, and the answer", async ({ page }) => {
    await open(page, { hash: "#q=12" });
    const quake = makeQuake(12);
    await page.locator("#quake-map").scrollIntoViewIfNeeded();
    const box = await page.locator("#quake-map").boundingBox();
    const view = quakeView(Math.round(box.width), Math.round(box.height));
    const tap = (q) => page.mouse.click(box.x + view.x(q.x), box.y + view.y(q.y));
    await tap({ x: quake.x > 210 ? quake.x - 100 : quake.x + 100, y: quake.y });
    await expect(page.locator("#quake-text")).toContainText("Your guess is 100 km from the epicentre");
    await expect(page.locator('[data-challenge="epicentre"]')).not.toHaveClass(/done/);
    for (const s of STATIONS) await slide(page, `gap-${s.id}`, Math.round(arrivals(dist(s, quake)).gap * 2) / 2);
    await page.locator("#solve").click();
    const miss = Number(/on average/.test(await page.locator("#quake-text").textContent()) ? (await page.locator("#quake-text").textContent()).match(/miss it by (\d+)/)[1] : 999);
    expect(miss).toBeLessThan(4);
    await tap(quake);
    await expect(page.locator("#quake-text")).toContainText("Well done");
    await expect(page.locator('[data-challenge="epicentre"]')).toHaveClass(/done/);
    await page.locator("#quake-map").focus();
    const before = await picture(page, "quake-map");
    await page.keyboard.press("ArrowDown");
    expect((await picture(page, "quake-map")).sum).not.toBe(before.sum);
    await page.locator("#send").click();
    await expect(page.locator("#quake-text")).toContainText("s after the earthquake");
    await page.locator("#new-quake").click();
    await expect(page.locator("#quake-text")).toContainText("Set the three sliders");
    await expect.poll(() => hash(page)).toBe("#q=13");
    await slide(page, "mag-a", 6);
    await slide(page, "mag-b", 9);
    await expect(page.locator("#mag-text")).toHaveText("The larger one makes 1,000 times bigger swings on a seismogram and releases 31,600 times more energy.");
    await slide(page, "mag-b", 6);
    await expect(page.locator("#mag-text")).toHaveText("The two are equally large.");
  });

  test("the island chain and the rising land", async ({ page }) => {
    await open(page);
    await expect(page.locator("#hot-text")).toContainText("must be faster");
    await slide(page, "hot", 15);
    await expect(page.locator("#hot-text")).toContainText("must be slower");
    await page.locator("#hot-fit").click();
    await expect(page.locator("#hot-text")).toContainText(`${bestSpeed().toFixed(1)} cm a year`);
    await expect(page.locator('[data-challenge="hawaii"]'), "the button does not solve it for you").not.toHaveClass(/done/);
    await slide(page, "hot", 8.8);
    await expect(page.locator('[data-challenge="hawaii"]')).toHaveClass(/done/);
    await page.locator("#chain").scrollIntoViewIfNeeded();
    const full = await picture(page, "chain");
    await page.locator("#hot-run").click();
    await expect.poll(async () => (await picture(page, "chain")).sum).not.toBe(full.sum);
    await slide(page, "years", 500);
    await expect(page.locator("#rise-text")).toContainText("has risen 4.0 m");
    await expect(page.locator("#rise-text")).toContainText("5.0 m");
    await expect(page.locator("#sweden-text")).toContainText("about 2 cm a year towards the north-east");
  });

  test("the link holds the state, follows changes, and says when a part is wrong", async ({ page }) => {
    await open(page, { hash: "#s=ocean&m=together&v=8&d=1&l=20&r=150&y=-200&p=IN&q=9&h=7" });
    await expect(page.locator("#notice")).toBeHidden();
    await expect(page.locator('[data-start="ocean"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#deep")).toBeChecked();
    await expect(page.locator("#age-right")).toHaveValue("150");
    await expect(page.locator("#when")).toHaveText("200 million years ago");
    await expect(page.locator("#now-info h3")).toHaveText("Indian Plate");
    await expect(page.locator("#hot")).toHaveValue("7");
    await slide(page, "speed", 3);
    await expect.poll(() => hash(page)).toBe("#s=ocean&m=together&v=3&d=1&l=20&r=150&y=-200&p=IN&q=9&h=7");
    await page.evaluate(() => {
      window.location.hash = "#s=margin&v=77&<x>=1";
    });
    await expect(page.locator("#notice")).toContainText("v, ?x?");
    await expect(page.locator('[data-start="margin"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#when")).toHaveText("Today");
    await expect(page.locator("#speed")).toHaveValue("5");
    await page.locator("#notice-close").click();
    await expect(page.locator("#notice")).toBeHidden();
    await expect(page.locator("#sim")).toBeFocused();
    // A plain link goes to a place and leaves the state alone.
    await page.locator('.page-nav a[href="#quiz"]').click();
    await expect(page.locator("#quiz-title")).toBeInViewport();
    await expect(page.locator('[data-start="margin"]')).toHaveAttribute("aria-pressed", "true");
  });

  test("quiz, challenges and glossary; answers are kept, also when the language changes", async ({ page }) => {
    await open(page);
    for (const q of QUESTIONS) await page.locator(`#${q.id}-${q.id === "q1" ? 0 : q.answer}`).check();
    await expect(page.locator("#quiz-score")).toHaveText("9 right of 10 answered. 10 questions.");
    await expect(page.locator("#quiz-q1 .feedback")).toContainText("Not quite. The answer: The crust and the stiff top of the mantle.");
    await expect(page.locator("#q10-1")).toBeFocused();
    await page.locator('[data-go="wilson"]').click();
    await expect(page.locator("#sim")).toBeFocused();
    await step(page, 12);
    await page.locator('[data-motion="together"]').click();
    await step(page, 14);
    await expect(page.locator('[data-challenge="wilson"]')).toHaveClass(/done/);
    await expect(page.locator("#challenges-score")).toContainText(`of ${CHALLENGES.length} solved`);
    await page.locator('[data-go="hawaii"]').click();
    await expect(page.locator("#hotspot")).toBeFocused();
    await page.locator("#glossary-q").fill("ridge");
    await expect(page.locator("#glossary-list dt").first()).toBeVisible();
    expect(await page.locator("#glossary-list dt").count()).toBeLessThan(8);
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page).toHaveTitle("Plattektonik");
    await expect(page.locator("#quiz-score")).toHaveText("9 rätt av 10 besvarade. 10 frågor.");
    await expect(page.locator('[data-motion="together"]')).toContainText("Ihop");
    await expect(page.locator("#out-moved")).toHaveText("1\u00a0300 km");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("#quiz-score")).toContainText("9 rätt");
    await expect(page.locator('[data-challenge="wilson"]')).toHaveClass(/done/);
    await page.locator("#quiz-reset").click();
    await expect(page.locator("#quiz-score")).toContainText("0 rätt av 0");
    expect(JSON.parse(await stored(page, "progress")).answers).toEqual({});
    expect(await page.locator("#source-list li").count()).toBe(SOURCES.length);
    await expectNoBrokenNumbers(page);
  });

  test("names and descriptions: every control and picture has one", async ({ page }) => {
    await open(page, { lang: "sv" });
    const nameless = await page.evaluate(() => {
      const name = (el) => (el.getAttribute("aria-label") || (el.getAttribute("aria-labelledby") && document.getElementById(el.getAttribute("aria-labelledby"))?.textContent) || el.labels?.[0]?.textContent || el.textContent || "").trim();
      return [...document.querySelectorAll("button, a[href], input, select, canvas, summary, [role=group], [tabindex='0']")].filter((el) => !name(el)).map((el) => el.outerHTML.slice(0, 80));
    });
    expect(nameless).toEqual([]);
    await expect(page.locator("#view")).toHaveAttribute("aria-label", /piltangenterna/i);
    await step(page, 5);
    await expect(page.locator("#view-summary")).toContainText("miljoner år");
    await expect(page.locator("#live")).not.toBeEmpty();
    // Links from the numbers to the list of sources.
    await page.locator("#refs-now a").first().click();
    await expect(page.locator("#src-morvel")).toBeFocused();
  });
});

test("the lab plays by itself, stops off screen and in a hidden tab, and never gets ahead of itself", async ({ page }) => {
  await open(page);
  expect(await playing(page)).toBe("true");
  await expect.poll(() => time(page)).toBeGreaterThan(0.5);
  await page.locator("#sources").scrollIntoViewIfNeeded();
  await expect.poll(async () => {
    const a = await time(page);
    await frames(page, 4);
    return (await time(page)) === a;
  }).toBe(true);
  await page.evaluate(() => document.getElementById("sim").scrollIntoView());
  const back = await time(page);
  await expect.poll(() => time(page)).toBeGreaterThan(back);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await frames(page, 3);
  const hidden = await time(page);
  await frames(page, 4);
  expect(await time(page)).toBe(hidden);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => time(page)).toBeGreaterThan(hidden);
  await page.locator("#play").click();
  expect(await playing(page)).toBe("false");
  await page.locator("#tempo").selectOption("4");
  expect(await stored(page, "speed")).toBe("4");
});

test.describe("trouble", () => {
  test.use(still);
  test("saved data that is broken is put aside, and the page says so", async ({ page }) => {
    await open(page, { local: { "sites.plate-tectonics.progress": "{broken", "sites.plate-tectonics.speed": "9" } });
    await expect(page.locator("#notice")).toContainText("could not be read");
    expect(await stored(page, "progress.backup")).toBe("{broken");
    expect(JSON.parse(await stored(page, "progress"))).toEqual({ v: 1, answers: {}, solved: [] });
    await expect(page.locator("#tempo")).toHaveValue("1");
  });
  test("without storage everything still works", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", { get: () => { throw new Error("blocked"); } });
    });
    await page.goto("/sites/plate-tectonics/");
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#notice")).toContainText("does not let the page save");
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("#notice")).toContainText("inte sidan spara");
    await page.locator("#q1-1").check();
    await expect(page.locator("#quiz-score")).toContainText("1 rätt");
  });
});
