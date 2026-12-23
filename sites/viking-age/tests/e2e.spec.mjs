// The page in a browser: the evidence filter, the voyage, ships, runes, stones, silver, timeline,
// missions, quiz, links, saved data and both languages. Moving things are polled, never read once.
import { CLAIMS, claimsAt } from "../claims.js";
import { EVENTS } from "../timeline.js";
import { MISSIONS } from "../missions.js";
import { MYTHS } from "../myths.js";
import { QUESTIONS_ASKED, QUESTION_IDS } from "../questions.js";
import { QUESTIONS } from "../quiz.js";
import { SOURCES } from "../sources.js";
import { STONES } from "../stones.js";
import { ROUTE_IDS } from "../urlstate.js";
import { LEGS } from "../geo-routes.js";
import { UI } from "../i18n.js";
import { NS, expect, expectNoBrokenNumbers, open, playing, share, stored, test } from "./helpers.mjs";

const stop = (page) => page.locator("#map").getAttribute("data-stop");
const missionDone = (page, id) => expect(page.locator(`[data-mission="${id}"]`)).toHaveClass("done");
const missionOpen = (page, id) => expect(page.locator(`[data-mission="${id}"]`)).not.toHaveClass("done");

test.describe("evidence", () => {
  test("the filter changes the picture and says what disappears", async ({ page }) => {
    await open(page);
    for (const q of QUESTIONS_ASKED) {
      await page.locator(`[data-question="${q.id}"]`).click();
      await expect(page.locator(`[data-question="${q.id}"]`)).toHaveAttribute("aria-pressed", "true");
      const claims = claimsAt(q.id);
      const gone = claims.filter((c) => !c.near);
      await expect(page.locator("#picture-text")).toHaveText(q.en.all);
      await expect(page.locator("#board-claims > li")).toHaveCount(claims.length);
      await page.locator("#only").check();
      await expect(page.locator("#picture-text")).toHaveText(q.en.near);
      await expect(page.locator("#board-claims > li")).toHaveCount(claims.length - gone.length);
      await expect(page.locator("#board-gone h3")).toHaveText(`Disappears (${gone.length})`);
      await expect(page.locator("#board-gone li")).toHaveCount(gone.length);
      for (const c of gone) await expect(page.locator(`#board-gone [data-claim="${c.id}"]`)).toBeVisible();
      await page.locator("#only").uncheck();
      await expect(page.locator("#board-gone li")).toHaveCount(0);
    }
    await missionDone(page, "filter");
  });

  test("the filter works on the whole page, and every section can turn it off", async ({ page }) => {
    await open(page);
    const all = await page.locator("#events > li").count();
    expect(all).toBe(EVENTS.length);
    await page.locator("#only").check();
    await expect(page.locator("#events > li")).toHaveCount(EVENTS.filter((e) => e.near).length);
    // Nothing with a label from another time is left in the lists that the filter covers.
    const left = page.locator("#board-claims, #route-claims, #ship-list, #ship-claims, #rune-claims, #topics, #silver-claims, #events").locator('[data-ev="later"], [data-ev="research"], [data-ev="myth"]');
    await expect(left).toHaveCount(0);
    for (const id of ["map", "life", "timeline"]) await expect(page.locator(`.filter-note[data-section="${id}"]`)).toContainText("The filter hides");
    await page.locator('.filter-note[data-section="timeline"] button').click();
    await expect(page.locator("#only")).not.toBeChecked();
    await expect(page.locator("#events > li")).toHaveCount(EVENTS.length);
    await expect(page.locator("#timeline")).toBeFocused();
    await expect(page.locator(".filter-note button")).toHaveCount(0);
  });

  test("every statement on the page has a label with a word and a shape, and a link to its source", async ({ page }) => {
    await open(page);
    const bad = await page.evaluate(() => {
      for (const d of document.querySelectorAll("details")) d.open = true;
      const out = [];
      const items = document.querySelectorAll(".claim, .event, .myth, .stop-card");
      for (const el of items) {
        const tag = el.querySelector(".tag");
        if (!tag || !tag.querySelector("svg path") || !tag.textContent.trim()) out.push(`no label: ${el.textContent.slice(0, 50)}`);
        const refs = [...el.querySelectorAll("a.ref")];
        if (!refs.length) out.push(`no source: ${el.textContent.slice(0, 50)}`);
        for (const a of refs) if (!document.getElementById(a.getAttribute("href").slice(1))) out.push(`dead: ${a.getAttribute("href")}`);
      }
      return { out, n: items.length };
    });
    expect(bad.out).toEqual([]);
    // One question, one route and one building step are shown at a time; everything else is there at once.
    const oneAtATime = [...QUESTION_IDS, ...ROUTE_IDS, "build"];
    const shown = CLAIMS.filter((c) => !oneAtATime.includes(c.place)).length + claimsAt(QUESTION_IDS[0]).length + claimsAt("dnieper").length + 1;
    expect(bad.n).toBe(shown + EVENTS.length + MYTHS.length + 1);
    await expect(page.locator("#source-list > li")).toHaveCount(SOURCES.length);
    for (const x of SOURCES) await expect(page.locator(`#src-${x.id} .how`)).toHaveText(`${UI.en.how[x.how]}.`);
  });
});

test.describe("voyages", () => {
  test("starts paused, plays, pauses, and moves the ship", async ({ page }) => {
    await open(page);
    expect(await playing(page)).toBe("false");
    await page.waitForTimeout(300);
    expect(await share(page)).toBe(0);
    const ship = page.locator(".m-ship");
    const before = await ship.getAttribute("transform");
    await page.locator("#play").click();
    await expect(page.locator("#play-label")).toHaveText("Pause");
    await expect.poll(() => share(page)).toBeGreaterThan(0.01);
    await expect.poll(() => ship.getAttribute("transform")).not.toBe(before);
    await page.locator("#play").click();
    await expect.poll(() => playing(page)).toBe("false");
    const held = await share(page);
    await page.waitForTimeout(250);
    expect(await share(page)).toBe(held);
    await expect(page.locator("#map-now")).toContainText("Day");
    await page.locator("#restart").click();
    expect(await share(page)).toBe(0);
    await expect(page.locator("#map-now")).toContainText("Departure");
  });

  test("steps from stop to stop on every route, with its own text", async ({ page }) => {
    await open(page);
    for (const route of ROUTE_IDS) {
      await page.locator("#route").selectOption(route);
      const legs = LEGS[route];
      await expect(page.locator("#stops button")).toHaveCount(legs.length + 1);
      for (let i = 1; i <= legs.length; i += 1) {
        await page.locator("#next").click();
        await expect(page.locator("#map")).toHaveAttribute("data-stop", String(i));
        await expect(page.locator("#stop-card h3")).toHaveText(UI.en.places[legs[i - 1].to][0]);
        await expect(page.locator("#map-now")).toContainText(`At ${UI.en.places[legs[i - 1].to][0]}`);
        await expect(page.locator('#stops [aria-current="step"]')).toHaveText(UI.en.places[legs[i - 1].to][0]);
      }
      await page.locator("#previous").click();
      await expect(page.locator("#map")).toHaveAttribute("data-stop", String(legs.length - 1));
      await expect(page.locator("#legs-table tbody tr")).toHaveCount(legs.length);
      // Every time is a range, never one exact number.
      await expect(page.locator("#map-total strong")).toHaveText(/\d+–\u2060\d+|more than a year/);
    }
    await expectNoBrokenNumbers(page);
    await missionDone(page, "newfoundland");
  });

  test("the keyboard and a finger can do everything on the map", async ({ page }) => {
    await open(page);
    const map = page.locator("#map-stage");
    await map.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    expect(await stop(page)).toBe("2");
    await page.keyboard.press("ArrowLeft");
    expect(await stop(page)).toBe("1");
    await page.keyboard.press("End");
    expect(await share(page)).toBe(1);
    await expect(page.locator("#play-label")).toHaveText("Play again");
    await page.keyboard.press("Home");
    await page.keyboard.press(" ");
    await expect.poll(() => share(page)).toBeGreaterThan(0);
    await page.keyboard.press(" ");
    await expect.poll(() => playing(page)).toBe("false");
    // A click on a stop goes there.
    const last = LEGS.dnieper.length;
    const box = await page.locator(`.m-stop[data-stop="${last}"] circle`).boundingBox();
    await page.mouse.click(box.x + box.width / 2 + 8, box.y + box.height / 2 + 6);
    await expect(page.locator("#map")).toHaveAttribute("data-stop", String(last));
  });

  test("ship, wind, nights and portage change the time, and the ship stays where it was", async ({ page }) => {
    await open(page);
    await page.locator("#next").click();
    await page.locator("#next").click();
    const total = page.locator("#map-total strong");
    const seen = new Set([await total.textContent()]);
    for (const [key, value] of [["wind", "fair"], ["ship", "long"], ["night", "through"], ["portage", "change"], ["wind", "against"]]) {
      await page.locator(`#o-${key}`).selectOption(value);
      seen.add(await page.locator("#legs-table").textContent());
      expect(await stop(page), key).toBe("2");
      await expect(page.locator("#map")).toHaveAttribute("data-on", "1");
    }
    expect(seen.size).toBeGreaterThanOrEqual(6);
    await expect(page.locator("#map-warning")).toContainText("waited in harbour");
    await missionDone(page, "winds");
    await page.locator("#route").selectOption("irish");
    await expect(page.locator("#o-portage")).toBeDisabled();
    await page.locator("#route").selectOption("wulfstan");
    await page.locator("#o-wind").selectOption("mixed");
    await page.locator("#o-ship").selectOption("cargo");
    await missionDone(page, "seven");
    await page.locator("#checks summary").click();
    await expect(page.locator("#checks-table tbody tr")).toHaveCount(4);
    await expect(page.locator("#checks-table strong", { hasText: /^Fits$/ })).toHaveCount(4);
    await expect(page.locator("#assumptions-list li")).toHaveCount(9);
  });

  test("with reduced motion Play takes one step and nothing moves by itself", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    await page.locator("#play").click();
    expect(await playing(page)).toBe("false");
    expect(await stop(page)).toBe("1");
    const held = await share(page);
    await page.waitForTimeout(250);
    expect(await share(page)).toBe(held);
  });

  test("it plays to the end and stops there", async ({ page }) => {
    await open(page);
    await page.locator("#stops button").nth(LEGS.dnieper.length - 1).click();
    await page.locator("#play").click();
    await expect.poll(() => share(page), { timeout: 25000 }).toBe(1);
    await expect.poll(() => playing(page)).toBe("false");
    await expect(page.locator("#map-now")).toContainText("At Constantinople");
    await expect(page.locator("#play-label")).toHaveText("Play again");
  });

  test("the whole map shows every coast, and the way back", async ({ page }) => {
    await open(page, { hash: "#r=wulfstan" });
    const view = () => page.locator(".map-svg").getAttribute("viewBox");
    const close = await view();
    await page.locator("#whole").check();
    await expect.poll(view).toContain("-610.0 -320.0");
    await page.locator("#whole").uncheck();
    await expect.poll(view).toBe(close);
  });
});

test.describe("ships", () => {
  test("four ships in one scale, and what is not known is said to be unknown", async ({ page }) => {
    await open(page);
    await expect(page.locator("[data-ship]")).toHaveCount(4);
    const boxes = await page.locator(".ship-svg").evaluateAll((all) => all.map((x) => x.getAttribute("viewBox")));
    expect(new Set(boxes).size, "one scale").toBe(1);
    // The drawn length in metres is the length in the table.
    const drawn = await page.locator(".ship").evaluateAll((all) => all.map((x) => [x.querySelector(".g-hull").getBBox().width, parseFloat(x.querySelector(".facts dd").textContent)]));
    for (const [picture, table] of drawn) expect(Math.abs(picture - table)).toBeLessThan(0.3);
    for (const id of ["oseberg", "gokstad"]) {
      await expect(page.locator(`[data-ship="${id}"] .facts`)).toContainText("not known");
      await expect(page.locator(`[data-ship="${id}"] .g-sail.unknown`)).toHaveCount(1);
    }
    await expect(page.locator('[data-ship="skuldelev2"] .g-sail.unknown')).toHaveCount(0);
  });

  test("the hull is built in seven steps, forwards and back", async ({ page }) => {
    await open(page);
    await expect(page.locator("#build-back")).toBeDisabled();
    const pictures = new Set();
    for (let step = 1; step <= 7; step += 1) {
      await expect(page.locator("#build")).toHaveAttribute("data-step", String(step));
      await expect(page.locator("#build-text .claim-text")).toHaveText(claimsAt("build")[step - 1].en);
      pictures.add(await page.locator("#build-picture").innerHTML());
      if (step < 7) await page.locator("#build-next").click();
    }
    expect(pictures.size).toBe(7);
    await expect(page.locator("#build-next")).toBeDisabled();
    await expect(page.locator("#build-back")).toBeFocused();
    await missionDone(page, "build");
    await page.locator("#build-back").click();
    await expect(page.locator("#build")).toHaveAttribute("data-step", "6");
  });
});

test.describe("runes", () => {
  test("letters to runes: the steps, the alternatives and how many ways there are", async ({ page }) => {
    await open(page);
    const tool = page.locator("#rune-tool");
    await expect(tool).toHaveAttribute("data-line", "sikrit");
    await page.locator("#rune-text").fill("Gudrun Åsa");
    await expect(tool).toHaveAttribute("data-line", "kutrun asa");
    await expect(page.locator("#rune-out .word")).toHaveCount(2);
    await expect(page.locator(".ways")).toHaveText(/could be spelled in [\d,]+ ways/);
    await expect(page.locator("#rune-out .rune-big svg")).toHaveCount(9);
    await expect(page.locator("#rune-out table tbody tr").first()).toContainText("one rune for both");
    await page.locator("#rune-text").fill("Tor 7 &");
    await expect(page.locator("#rune-out")).toContainText("Left out, because there is no rune for it: ”7” ”&”");
    await page.locator("#rune-text").fill("");
    await expect(page.locator("#rune-out")).toHaveText("Write something to begin.");
    await page.locator("#rune-text").fill("<img src=x onerror=alert(1)>");
    expect(await page.locator("#rune-out img").count()).toBe(0);
    await page.locator("#rune-text").fill("konung Harald");
    await missionDone(page, "ways");
    await expectNoBrokenNumbers(page);
  });

  test("runes to sounds: every rune shows all it can stand for, and real words that fit", async ({ page }) => {
    await open(page);
    await page.locator('[data-direction="from"]').click();
    await expect(page.locator('[data-direction="from"]')).toBeFocused();
    await expect(page.locator("#rune-tool")).toHaveAttribute("data-line", "kunukR");
    await expect(page.locator("#rune-out .found")).toContainText("kunungR");
    await expect(page.locator("#rune-out table tbody tr")).toHaveCount(6);
    await expect(page.locator("#rune-out table tbody tr").first()).toContainText("k, g, nk, ng");
    await page.locator("#rune-text").fill("");
    for (const id of ["s", "t", "i", "n"]) await page.locator(`.rune-key[data-rune="${id}"]`).click();
    await expect(page.locator("#rune-tool")).toHaveAttribute("data-line", "stin");
    await expect(page.locator("#rune-out .found")).toContainText("stæin");
    await page.locator('.rune-key[data-rune="erase"]').click();
    await expect(page.locator("#rune-tool")).toHaveAttribute("data-line", "sti");
    await page.locator("#rune-text").fill("ᛅᚢᚴ mmm");
    await expect(page.locator("#rune-tool")).toHaveAttribute("data-line", "auk mmm");
    await expect(page.locator("#rune-out")).toContainText("That does not mean that it is wrong");
  });

  test("two sets of shapes", async ({ page }) => {
    await open(page);
    await page.locator("#rune-text").fill("tan");
    const paths = () => page.locator("#rune-out .rune-big path").evaluateAll((all) => all.map((x) => x.getAttribute("d")).join("|"));
    const long = await paths();
    await page.locator('[data-style="short"]').click();
    expect(await paths()).not.toBe(long);
    await page.locator("#rows summary").click();
    await expect(page.locator("#younger-table tbody tr")).toHaveCount(16);
    await expect(page.locator("#elder-list li")).toHaveCount(24);
    await expect(page.locator("#younger-table svg path")).toHaveCount(32);
  });

  test("the stones: runes, letters, spelling and meaning, word by word", async ({ page }) => {
    await open(page);
    await expect(page.locator("#stone option")).toHaveCount(STONES.length);
    for (const x of STONES) {
      await page.locator("#stone").selectOption(x.id);
      await expect(page.locator("#stone-card")).toHaveAttribute("data-stone", x.id);
      await expect(page.locator("#stone-card h3")).toContainText(x.signum);
      await expect(page.locator("#stone-card .meaning")).toHaveText(x.en);
      await expect(page.locator("#stone-card tbody tr")).toHaveCount(x.words.length);
      expect(await page.locator("#stone-card tbody .rune path").count(), x.id).toBeGreaterThan(8);
    }
    await missionDone(page, "greece");
    await expect(page).toHaveURL(new RegExp(`stone=${STONES.at(-1).id}`));
  });
});

test.describe("silver", () => {
  test("the scales tilt with the weight, and a cut keeps the weight", async ({ page }) => {
    await open(page);
    const state = page.locator("#scales");
    await expect(state).toHaveAttribute("data-state", "light");
    const pieces = page.locator("#heap .put");
    const count = await pieces.count();
    for (let i = 0; i < count; i += 1) await pieces.nth(i).click();
    await expect(state).toHaveAttribute("data-state", "heavy");
    const weight = await page.locator("#scale-state").textContent();
    await page.locator("#heap .cut:enabled").first().click();
    await expect(pieces).toHaveCount(count + 1);
    expect(await page.locator("#scale-state").textContent()).toBe(weight);
    await page.locator("#pan-clear").click();
    await expect(page.locator("#scale-state")).toContainText("Too light. On the pan: 0.0");
    // Find a choice that balances, from the weights on the page, and put it on the pan.
    await page.locator("#task").selectOption("half");
    let done = false;
    for (let round = 0; round < 4 && !done; round += 1) {
      const grams = await page.locator("#heap .put small").evaluateAll((all) => all.map((x) => parseFloat(x.textContent)));
      for (let mask = 1; mask < 2 ** grams.length && !done; mask += 1) {
        const sum = grams.reduce((n, g, i) => (mask & (1 << i) ? n + g : n), 0);
        if (Math.abs(sum - 105) > 2.5) continue;
        for (let i = 0; i < grams.length; i += 1) if (mask & (1 << i)) await pieces.nth(i).click();
        done = true;
      }
      if (!done) await page.locator("#heap-new").click();
    }
    await expect(state).toHaveAttribute("data-state", "even");
    await missionDone(page, "scales");
  });
});

test.describe("everyday life, time and myths", () => {
  test("eleven topics open and stay open when the language changes", async ({ page }) => {
    await open(page);
    await expect(page.locator("#topics details")).toHaveCount(11);
    await page.locator('[data-topic="slavery"] summary').click();
    await expect(page.locator('[data-topic="slavery"] .claim').first()).toBeVisible();
    await page.locator('[data-topic="farm"] summary').click();
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator('[data-topic="slavery"]')).toHaveAttribute("open", "");
    await expect(page.locator('[data-topic="slavery"] summary')).toContainText("Slaveri");
    await expect(page.locator('[data-topic="farm"]')).not.toHaveAttribute("open", "");
    await page.locator('[data-season="winter"]').click();
    await expect(page.locator("#season-text")).toHaveText(UI.sv.seasons.winter[1]);
  });

  test("the timeline: around a year, one side or both", async ({ page }) => {
    await open(page);
    await page.locator("#year").fill("1020");
    await expect(page.locator("#year-out")).toHaveText("1020");
    await expect(page.locator("#look-list li")).toHaveCount(EVENTS.filter((e) => Math.abs(e.year - 1020) <= 25).length);
    await expect(page.locator("#look-list")).toContainText("1021");
    await page.locator('[data-side="world"]').click();
    await expect(page.locator("#events > li")).toHaveCount(EVENTS.filter((e) => e.side === "world").length);
    await page.locator('[data-side="all"]').click();
    await expect(page.locator(".border-bar")).toHaveCount(4);
  });

  test("the myths hide their answers until they are opened", async ({ page }) => {
    await open(page);
    await expect(page.locator("#myth-cards details")).toHaveCount(MYTHS.length);
    const first = page.locator(`[data-myth="${MYTHS[0].id}"]`);
    await expect(first.locator(".verdict")).toBeHidden();
    await first.locator("summary").click();
    await expect(first.locator(".verdict")).toHaveText(UI.en.verdicts[MYTHS[0].verdict]);
  });

  test("the glossary can be searched", async ({ page }) => {
    await open(page, { lang: "sv" });
    await page.locator("#glossary-q").fill("träl");
    await expect(page.locator("#glossary-list > div").first()).toBeVisible();
    expect(await page.locator("#glossary-list > div").count()).toBeLessThan(6);
    await page.locator("#glossary-q").fill("qqq");
    await expect(page.locator("#glossary-count")).toHaveText("Inget ord passar.");
  });
});

test.describe("quiz, missions and what is saved", () => {
  test("answers get a reason with its evidence, and are kept", async ({ page }) => {
    await open(page);
    for (const [i, q] of QUESTIONS.entries()) {
      const choice = i % 3 === 0 ? (q.answer + 1) % q.en.options.length : q.answer;
      await page.locator(`[data-question-id="${q.id}"] input`).nth(choice).check();
      await expect(page.locator(`#why-${q.id}`)).toContainText(q.en.why);
      await expect(page.locator(`#why-${q.id}`)).toHaveClass(choice === q.answer ? "feedback ok" : "feedback bad");
      expect(await page.locator(`#why-${q.id} .tag`).count()).toBeGreaterThan(0);
    }
    await expect(page.locator("#quiz-score")).toHaveText("8 right of 12 answered. 12 questions in all.");
    await page.reload();
    await expect(page.locator("#quiz-score")).toHaveText("8 right of 12 answered. 12 questions in all.");
    await page.locator("#quiz-reset").click();
    await expect(page.locator("#quiz-score")).toContainText("0 right of 0");
    await expect(page.locator("#quiz-list .feedback:not(:empty)")).toHaveCount(0);
    expect(JSON.parse(await stored(page, "progress")).answers).toEqual({});
  });

  test("a link never overwrites what the reader has saved", async ({ page }) => {
    const runes = JSON.stringify({ v: 1, direction: "to", style: "short", to: "Ylva", from: "ulfr" });
    const progress = JSON.stringify({ v: 1, answers: { saga: 1 }, missions: ["filter"] });
    await open(page, { hash: "#r=volga&only=1&stone=u112&q=gods", local: { [`${NS}.runes`]: runes, [`${NS}.progress`]: progress } });
    await expect(page.locator("#rune-text")).toHaveValue("Ylva");
    await expect(page.locator("#route")).toHaveValue("volga");
    await expect(page.locator("#only")).toBeChecked();
    await expect(page.locator("#stone")).toHaveValue("u112");
    await expect(page.locator('[data-question="gods"]')).toHaveAttribute("aria-pressed", "true");
    expect(await stored(page, "runes")).toBe(runes);
    expect(await stored(page, "progress")).toBe(progress);
    await page.evaluate(() => { window.location.hash = "#r=irish"; });
    await expect(page.locator("#route")).toHaveValue("irish");
    await expect(page.locator("#only")).not.toBeChecked();
    expect(await stored(page, "runes")).toBe(runes);
    await missionOpen(page, "greece");
  });

  test("what the reader writes is saved, never put in the address", async ({ page }) => {
    await open(page);
    await page.locator("#rune-text").fill("Hemligt");
    expect(page.url()).not.toContain("emligt");
    await page.reload();
    await expect(page.locator("#rune-text")).toHaveValue("Hemligt");
  });

  test("broken data is put aside and reported, broken links are ignored", async ({ page }) => {
    await open(page, { hash: "#r=moon&w=fair&<b>=1", local: { [`${NS}.progress`]: "{broken", [`${NS}.runes`]: "[]" } });
    await expect(page.locator("#notice")).toContainText("could not be read");
    await expect(page.locator("#notice")).toContainText("ignored: ?b?, r");
    await expect(page.locator("#o-wind")).toHaveValue("fair");
    expect(await stored(page, "progress.backup")).toBe("{broken");
    expect(await stored(page, "runes.backup")).toBe("[]");
    await page.locator("#notice-close").click();
    await expect(page.locator("#notice")).toBeHidden();
  });

  test("works without storage", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });
    });
    await page.goto("/sites/viking-age/");
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await page.locator("#rune-text").fill("Olof");
    await expect(page.locator("#rune-tool")).toHaveAttribute("data-line", /./);
    await page.locator("#quiz-list input").first().check();
    await expect(page.locator("#quiz-score")).toContainText("1 answered");
  });

  test("missions are counted, saved and can be started over", async ({ page }) => {
    await open(page);
    await expect(page.locator("#missions-count")).toHaveText("0 of 8 done");
    await page.locator("#only").check();
    await expect(page.locator("#missions-count")).toHaveText("1 of 8 done");
    await expect(page.locator("#live")).toContainText("Mission done");
    expect(JSON.parse(await stored(page, "progress")).missions).toEqual(["filter"]);
    await page.locator("#missions-reset").click();
    await expect(page.locator("#missions-count")).toHaveText("0 of 8 done");
    for (const m of MISSIONS) await expect(page.locator(`[data-mission="${m.id}"] a`)).toHaveAttribute("href", `#${m.target}`);
  });
});

test.describe("language and links", () => {
  test("no English is left in the Swedish view", async ({ page }) => {
    await open(page, { lang: "sv", hash: "#only=1" });
    await page.locator("#only").uncheck();
    await page.evaluate(() => { for (const d of document.querySelectorAll("details")) d.open = true; });
    await page.locator("#quiz-list input").first().check();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page).toHaveTitle("Vikingatiden");
    const found = await page.evaluate(() => {
      const out = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const el = walker.currentNode.parentElement;
        // Titles of sources are in their own language; runes in letters are not Swedish.
        if (el.closest("#source-list a, #source-list li > span, .translit, [lang=en], noscript, script")) continue;
        const text = walker.currentNode.nodeValue;
        if (/\b(the|and|with|they|were|was|which|because|ship|stone|of)\b(?!”)/i.test(text)) out.push(text.trim().slice(0, 80));
      }
      for (const el of document.querySelectorAll("[aria-label]")) if (/\b(the|and|of|step|source|route|with)\b/i.test(el.getAttribute("aria-label"))) out.push(el.getAttribute("aria-label"));
      return out;
    });
    expect(found).toEqual([]);
    await expectNoBrokenNumbers(page);
  });

  test("the choice of language is kept, and the browser's language is used the first time", async ({ browser }) => {
    const context = await browser.newContext({ locale: "sv-SE" });
    const page = await context.newPage();
    await page.goto("http://127.0.0.1:" + (process.env.E2E_PORT || 8424) + "/sites/viking-age/");
    await expect(page.locator("h1")).toHaveText("Vikingatiden");
    await page.locator('[data-ui-lang="en"]').click();
    await page.reload();
    await expect(page.locator("h1")).toHaveText("The Viking Age");
    await context.close();
  });

  test("the address follows the state, and can be copied", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page);
    await page.locator("#route").selectOption("channel");
    await page.locator("#only").check();
    await page.locator(`[data-question="${QUESTION_IDS[2]}"]`).click();
    await expect(page).toHaveURL(new RegExp(`#r=channel&only=1&q=${QUESTION_IDS[2]}$`));
    await page.locator("#share").click();
    await expect(page.locator("#share")).toHaveText("The link has been copied.");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
  });

  test("a plain link goes to its section, and the links to other pages exist", async ({ page, request }) => {
    await open(page, { hash: "#silver" });
    await expect(page.locator("#silver-title")).toBeInViewport();
    await expect(page.locator("#notice")).toBeHidden();
    for (const link of await page.locator("#more-list a").all()) {
      const response = await request.get(new URL(await link.getAttribute("href"), page.url()).href);
      expect(response.status()).toBe(200);
    }
    for (const link of await page.locator("#page-nav a").all()) await expect(page.locator(await link.getAttribute("href"))).toHaveCount(1);
  });

  test("the count of statements on the page is the count in the data", async ({ page }) => {
    await open(page);
    const all = [...CLAIMS.filter((c) => c.place !== "misuse"), ...EVENTS];
    await expect(page.locator("#counts")).toContainText(`${all.filter((c) => c.near).length} of the ${all.length} statements`);
  });
});
