// Tests for the depth rail, lab panel (Boyle's law balloon, foam cup, dive clock,
// colour strip), quiz, optional sound and the link to the Titan explainer.
import { expect, test } from "@playwright/test";
import { MAX_DEPTH, pressureBar } from "../depth.js";
import {
  COLOURS,
  CUP_MIN_SCALE,
  DIVE_RATES,
  balloonLitres,
  balloonRadiusFactor,
  clampRate,
  colourVisibility,
  cupScale,
  diveMinutes,
  minutesToBottom,
  railFraction,
  splitDuration,
} from "../lab.js";
import { Quiz } from "../quiz.js";
import { MAX_GAIN, OceanSound, droneCutoff, inSonarZone } from "../sound.js";
import { CREATURES, LANGS, LAB_INFO, MARKERS, QUIZ, UI } from "../content.js";
import { CREATURE_ART } from "../art.js";

const URL = "/sites/ocean-deep/";
const rate = (id) => DIVE_RATES.find((r) => r.id === id).mPerMin;

// --- unit tests ------------------------------------------------------------------

test.describe("Boyle's law balloon and foam cup", () => {
  test("a 1 L balloon follows volume ∝ 1/absolute pressure", () => {
    expect(balloonLitres(0)).toBeCloseTo(1, 10);
    expect(balloonLitres(10)).toBeCloseTo(0.502, 3); // about half a litre at 10 m
    expect(balloonLitres(3800) * 1000).toBeCloseTo(2.65, 2); // about 2.6 ml at the Titanic
    for (const d of [0, 10, 100, 1000, 3350, MAX_DEPTH]) {
      expect(balloonLitres(d) * pressureBar(d)).toBeCloseTo(pressureBar(0), 10); // p·V is constant
    }
    expect(balloonLitres(10, 3)).toBeCloseTo(3 * balloonLitres(10), 10);
    expect(balloonLitres(-20)).toBe(1); // clamped to the surface
    expect(balloonLitres(10, -1)).toBe(0);
    expect(balloonLitres(10, Number.NaN)).toBe(0);
    expect(balloonRadiusFactor(10)).toBeCloseTo(Math.cbrt(balloonLitres(10)), 10);
  });

  test("the illustrative cup shrinks with depth but never vanishes", () => {
    expect(cupScale(0)).toBe(1);
    let previous = 1.01;
    for (const d of [0, 100, 500, 1000, 3800, MAX_DEPTH]) {
      const s = cupScale(d);
      expect(s).toBeLessThan(previous);
      expect(s).toBeGreaterThanOrEqual(CUP_MIN_SCALE);
      previous = s;
    }
  });
});

test.describe("dive clock", () => {
  test("time to a depth at a constant descent rate", () => {
    expect(diveMinutes(4000, 40)).toBe(100); // WHOI rule of thumb: 25 min per 1,000 m
    expect(splitDuration(diveMinutes(3350, rate("titan")))).toEqual({ hours: 1, minutes: 45, total: 105 });
    expect(minutesToBottom(3350, 32) + diveMinutes(3350, 32)).toBeCloseTo(MAX_DEPTH / 32, 10);
    expect(minutesToBottom(MAX_DEPTH, 40)).toBe(0);
    expect(diveMinutes(-5, 40)).toBe(0);
    expect(diveMinutes(100, 0)).toBe(Infinity);
    expect(diveMinutes(100, "fast")).toBe(Infinity);
    expect(splitDuration(Infinity)).toBeNull();
    expect(splitDuration(-1)).toBeNull();
    expect(splitDuration(59.6)).toEqual({ hours: 1, minutes: 0, total: 60 });
  });

  test("the Titan estimate matches ~3,340 m in about 1 h 45 min", () => {
    const titan = DIVE_RATES.find((r) => r.id === "titan");
    expect(titan.estimate).toBe(true);
    expect(Math.abs(titan.mPerMin * 105 - 3340) / 3340).toBeLessThan(0.02);
    expect(DIVE_RATES.find((r) => r.id === "trieste").estimate).toBe(true);
    expect(DIVE_RATES.find((r) => r.id === "alvin").estimate).toBe(false);
  });

  test("custom rates are validated", () => {
    expect(clampRate("abc")).toBe(40);
    expect(clampRate(500)).toBe(100);
    expect(clampRate(1)).toBe(5);
    expect(clampRate("37.4")).toBe(37);
  });
});

test.describe("colour absorption", () => {
  const byId = (depth) => Object.fromEntries(colourVisibility(depth).map((c) => [c.id, c]));

  test("all colours are visible at the surface, none below 1,000 m", () => {
    expect(colourVisibility(0).every((c) => c.visibility === 1 && c.state === "visible")).toBe(true);
    expect(colourVisibility(1000).every((c) => c.state === "gone")).toBe(true);
    expect(colourVisibility(MAX_DEPTH).every((c) => c.visibility === 0)).toBe(true);
  });

  test("red goes first and blue lasts longest (NOAA order)", () => {
    const order = ["red", "orange", "yellow", "green", "blue"];
    for (const depth of [1, 5, 10, 20, 40, 60, 90, 150, 250, 400, 700]) {
      const c = byId(depth);
      for (let i = 1; i < order.length; i += 1) {
        expect(c[order[i]].visibility, `${order[i]} at ${depth} m`).toBeGreaterThanOrEqual(c[order[i - 1]].visibility);
      }
      expect(c.blue.visibility).toBeGreaterThanOrEqual(c.violet.visibility);
    }
    expect(byId(100).red.state).toBe("gone"); // NOAA: red light does not reach 100 m
    expect(byId(200).blue.state).not.toBe("gone");
    expect(colourVisibility(500).filter((c) => c.state !== "gone").map((c) => c.id)).toEqual(["blue"]);
  });

  test("only violet is flagged as uncertain", () => {
    expect(COLOURS.filter((c) => c.uncertain).map((c) => c.id)).toEqual(["violet"]);
    expect(byId(50).violet.uncertain).toBe(true);
  });

  test("the depth rail maps the column at true scale", () => {
    expect(railFraction(0)).toBe(0);
    expect(railFraction(MAX_DEPTH)).toBe(1);
    expect(railFraction(3800)).toBeCloseTo(3800 / 10935, 10);
    expect(railFraction(99999)).toBe(1);
  });
});

test.describe("quiz logic", () => {
  const questions = [
    { options: { en: ["a", "b", "c"] }, answer: 1 },
    { options: { en: ["a", "b"] }, answer: 0 },
  ];

  test("scores answers once and moves on only after answering", () => {
    const quiz = new Quiz(questions);
    expect(quiz.phase).toBe("question");
    expect(quiz.next()).toBe(false);
    expect(quiz.answer(7)).toBeNull();
    expect(quiz.answer(1.5)).toBeNull();
    expect(quiz.answer(1)).toEqual({ choice: 1, correct: true, correctIndex: 1 });
    expect(quiz.answer(0)).toBeNull(); // no second answer to the same question
    expect(quiz.phase).toBe("answered");
    expect(quiz.next()).toBe(true);
    expect(quiz.answer(1)).toEqual({ choice: 1, correct: false, correctIndex: 0 });
    quiz.next();
    expect(quiz.finished).toBe(true);
    expect(quiz.phase).toBe("finished");
    expect(quiz.score).toBe(1);
    expect(quiz.answer(0)).toBeNull();
    quiz.restart();
    expect([quiz.index, quiz.score, quiz.phase]).toEqual([0, 0, "question"]);
    expect(() => new Quiz([])).toThrow();
  });

  test("about ten bilingual questions, each backed by a marker on the page", () => {
    expect(QUIZ.length).toBeGreaterThanOrEqual(10);
    const answers = new Set();
    for (const q of QUIZ) {
      const marker = MARKERS.find((m) => m.depth === q.ref);
      expect(marker, `marker for ${q.ref}`).toBeTruthy();
      for (const lang of LANGS) {
        expect(q.q[lang] && q.explain[lang]).toBeTruthy();
        expect(q.options[lang].length).toBe(q.options.en.length);
        const text = [marker.title[lang], ...marker.body[lang]].join(" ");
        expect(text, `${lang} fact for question at ${q.ref}`).toContain(q.fact[lang]);
      }
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(q.options.en.length);
      answers.add(q.answer);
    }
    expect(answers.size).toBeGreaterThan(1); // the right answer is not always in the same place
  });

  test("new texts exist in both languages", () => {
    for (const key of ["colours", "pressure"]) for (const lang of LANGS) expect(LAB_INFO[key][lang].title && LAB_INFO[key][lang].text).toBeTruthy();
    for (const lang of LANGS) {
      expect(Object.keys(UI[lang].colourNames).sort()).toEqual(COLOURS.map((c) => c.id).sort());
      expect(Object.keys(UI[lang].rates).sort()).toEqual([...DIVE_RATES.map((r) => r.id), "custom"].sort());
      expect(UI[lang].soundItems.length).toBe(UI.en.soundItems.length);
    }
    for (const id of ["vampire", "barreleye", "seapig", "vent", "whalefall"]) {
      const c = CREATURES.find((x) => x.id === id);
      expect(c, id).toBeTruthy();
      expect(CREATURE_ART[c.art], id).toBeTruthy();
    }
    expect(CREATURES.find((c) => c.id === "vampire").range).toEqual([600, 900]); // MBARI
    expect(MARKERS.filter((m) => m.rail).map((m) => m.depth)).toEqual(expect.arrayContaining([108, 730, 3350, 3800, 10935]));
  });
});

// A fake Web Audio API: just enough to record what the engine does.
function fakeAudio() {
  const log = { created: 0, suspended: 0, resumed: 0, oscillators: 0, masterTargets: [] };
  const param = (value = 0) => ({
    value,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    setTargetAtTime(v) {
      this.value = v;
    },
  });
  const node = (extra = {}) => ({ connect() {}, ...extra });
  class FakeContext {
    constructor() {
      log.created += 1;
      this.state = "suspended";
      this.currentTime = 0;
      this.sampleRate = 8000;
      this.destination = node();
      this.gains = [];
    }
    resume() {
      log.resumed += 1;
      this.state = "running";
      return Promise.resolve();
    }
    suspend() {
      log.suspended += 1;
      this.state = "suspended";
      return Promise.resolve();
    }
    createGain() {
      const g = node({ gain: param(1) });
      if (this.gains.length === 0) {
        const p = g.gain;
        const set = p.setTargetAtTime.bind(p);
        p.setTargetAtTime = (v, t, c) => {
          log.masterTargets.push(v);
          set(v, t, c);
        };
      }
      this.gains.push(g);
      return g;
    }
    createBiquadFilter() {
      return node({ type: "", frequency: param(350), Q: param(1) });
    }
    createOscillator() {
      log.oscillators += 1;
      return node({ type: "", frequency: param(440), start() {}, stop() {} });
    }
    createBuffer(channels, length) {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    }
    createBufferSource() {
      return node({ buffer: null, playbackRate: param(1), start() {}, stop() {} });
    }
  }
  const timers = [];
  return {
    log,
    timers,
    options: {
      AudioContext: FakeContext,
      setTimeout: (fn, ms) => {
        timers.push({ fn, ms, live: true });
        return timers.length;
      },
      clearTimeout: (id) => {
        if (timers[id - 1]) timers[id - 1].live = false;
      },
      random: () => 0.5,
    },
  };
}

test.describe("sound engine", () => {
  test("no AudioContext until enabled, and only one after", () => {
    const { log, options } = fakeAudio();
    const sound = new OceanSound(options);
    sound.setDepth(2000);
    sound.setStatus("strain");
    sound.setVolume(0.8);
    sound.setHidden(false);
    expect(log.created).toBe(0);
    expect(sound.created).toBe(false);
    expect(sound.enable()).toBe(true);
    expect(sound.enable()).toBe(true);
    expect(log.created).toBe(1);
    expect(log.masterTargets.at(-1)).toBeCloseTo(0.8 * MAX_GAIN, 10);
    sound.setVolume(7); // clamped to 1
    expect(log.masterTargets.at(-1)).toBeCloseTo(MAX_GAIN, 10);
  });

  test("goes quiet when the tab is hidden or sound is turned off", () => {
    const { log, options } = fakeAudio();
    const sound = new OceanSound(options);
    sound.enable();
    expect(log.resumed).toBe(1);
    sound.setHidden(true);
    expect(log.suspended).toBe(1);
    expect(log.masterTargets.at(-1)).toBe(0);
    sound.setHidden(false);
    expect(log.resumed).toBe(2);
    sound.disable();
    expect(log.suspended).toBe(2);
    expect(log.masterTargets.at(-1)).toBe(0);
  });

  test("sonar pings only in the midnight zone, creaks only under strain, one thump per loss", () => {
    const { log, timers, options } = fakeAudio();
    const sound = new OceanSound(options);
    sound.enable();
    const live = () => timers.filter((t) => t.live).length;
    sound.setDepth(500);
    expect(live()).toBe(0);
    sound.setDepth(1500);
    expect(live()).toBe(1); // sonar loop
    sound.setStatus("strain");
    expect(live()).toBe(2); // plus creaks
    sound.setDepth(4500);
    sound.setStatus("ok");
    expect(live()).toBe(0);
    const before = log.oscillators;
    sound.setStatus("lost");
    expect(log.oscillators).toBe(before + 1); // the thump
    sound.setStatus("lost");
    expect(log.oscillators).toBe(before + 1); // not repeated while lost
    sound.setHidden(true);
    sound.setStatus("ok");
    sound.setStatus("lost");
    expect(log.oscillators).toBe(before + 1); // silent while the tab is hidden
  });

  test("the drone darkens with depth; unsupported browsers stay silent", () => {
    expect(droneCutoff(0)).toBeGreaterThan(droneCutoff(500));
    expect(droneCutoff(500)).toBeGreaterThan(droneCutoff(MAX_DEPTH));
    expect([inSonarZone(999), inSonarZone(1000), inSonarZone(3999), inSonarZone(4000)]).toEqual([false, true, true, false]);
    const sound = new OceanSound({ AudioContext: undefined });
    expect(sound.supported).toBe(false);
    expect(sound.enable()).toBe(false);
    expect(sound.enabled).toBe(false);
  });
});

// --- page tests ------------------------------------------------------------------

test.describe("depth rail", () => {
  test.use({ locale: "en-GB" });

  test("markers jump to their depth by click and keyboard", async ({ page }) => {
    await page.goto(`${URL}#depth=200`);
    const marks = page.locator(".rail-mark");
    await expect(marks).toHaveCount(MARKERS.filter((m) => m.rail).length);
    for (const name of ["Kursk · 108 m", "Thresher · 730 m", "Titan · 3,350 m", "Titanic · 3,800 m", "Challenger Deep · 10,935 m"]) {
      await expect(page.getByRole("button", { name })).toHaveCount(1);
    }

    await page.getByRole("button", { name: "Titanic · 3,800 m" }).click();
    await expect(page).toHaveURL(/#depth=3800$/);
    await expect(page.locator("#hud-depth")).toContainText("3,800 m");
    const pos = await page.locator("#rail").evaluate((n) => Number(n.style.getPropertyValue("--rail-pos")));
    expect(pos).toBeCloseTo(3800 / 10935, 2);
    await expect(page.locator(".rail-item.passed")).toHaveCount(5); // Kursk, Thresher, vents, Titan, Titanic

    await page.getByRole("button", { name: "Challenger Deep · 10,935 m" }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#depth=10935$/);
    await expect(page.locator("#hud-zone")).toHaveText("Hadal zone");
  });

  test("the toggle shows labels and links, Escape closes it", async ({ page }) => {
    await page.goto(`${URL}#depth=1000`);
    const toggle = page.locator("#rail-toggle");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#rail .titan-link")).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#rail .titan-link")).toBeVisible();
    await expect(page.locator("#rail-you-label")).toHaveText(/^You are at 1,00[01] m$/);
    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();
  });
});

test.describe("depth rail on phones", () => {
  test.use({ locale: "en-GB", viewport: { width: 390, height: 844 } });

  test("hidden behind a toggle, closes after a jump, no sideways scrolling", async ({ page }) => {
    await page.goto(`${URL}#depth=500`);
    const titanic = page.getByRole("button", { name: "Titanic · 3,800 m" });
    await expect(titanic).toBeHidden();
    await page.locator("#rail-toggle").click();
    await expect(titanic).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await titanic.click();
    await expect(page).toHaveURL(/#depth=3800$/);
    await expect(page.locator("#rail-toggle")).toHaveAttribute("aria-expanded", "false");
    await expect(titanic).toBeHidden();
  });
});

test.describe("lab panel", () => {
  test.use({ locale: "en-GB" });

  test("the balloon shows Boyle's law volumes at known depths", async ({ page }) => {
    await page.goto(`${URL}#depth=10`);
    await expect(page.locator("#balloon-volume")).toHaveText("0.50 L");
    const r10 = Number(await page.locator("#balloon-art circle").getAttribute("r"));
    const cup10 = await page.locator("#cup-art g.cup").getAttribute("transform");

    await page.evaluate(() => {
      window.location.hash = "#depth=3800";
    });
    await expect(page.locator("#balloon-volume")).toHaveText("2.6 ml");
    const r3800 = Number(await page.locator("#balloon-art circle").getAttribute("r"));
    expect(r3800).toBeLessThan(r10 * 0.2);
    const cup3800 = await page.locator("#cup-art g.cup").getAttribute("transform");
    const scale = (t) => Number(/scale\(([\d.]+)\)/.exec(t)[1]);
    expect(scale(cup3800)).toBeLessThan(scale(cup10));
    await expect(page.locator("#demo-cup")).toContainText("Illustrative");

    await page.getByRole("button", { name: "SV" }).click();
    await expect(page.locator("#balloon-volume")).toHaveText("2,6 ml");
  });

  test("the dive clock shows time to here and to the bottom", async ({ page }) => {
    await page.goto(`${URL}#depth=4000`);
    await page.getByRole("tab", { name: "Dive clock" }).click();
    await expect(page.locator("#dive-rate")).toHaveValue("alvin");
    await expect(page.locator("#clock-here")).toHaveText("1 h 40 min");

    await page.locator("#dive-rate").selectOption("titan");
    await page.evaluate(() => {
      window.location.hash = "#depth=3350";
    });
    await expect(page.locator("#clock-here")).toHaveText("1 h 45 min");
    await expect(page.locator("#clock-left")).toHaveText("3 h 57 min");
    await expect(page.locator("#clock-total")).toHaveText("5 h 42 min");
    await expect(page.locator("#rate-note")).toContainText("Estimate");

    await page.locator("#dive-rate").selectOption("custom");
    await expect(page.locator("#custom-rate-field")).toBeVisible();
    await page.locator("#custom-rate").fill("50");
    await expect(page.locator("#custom-rate-value")).toHaveText("50 m/min");
    await expect(page.locator("#clock-here")).toHaveText("1 h 7 min");

    await page.reload();
    await page.getByRole("tab", { name: "Dive clock" }).click();
    await expect(page.locator("#dive-rate")).toHaveValue("custom");
    await expect(page.locator("#custom-rate")).toHaveValue("50");
  });

  test("invalid saved rates fall back to the default", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("sites.ocean-deep.rate", "<img src=x onerror=alert(1)>");
      localStorage.setItem("sites.ocean-deep.customRate", "-40");
      localStorage.setItem("sites.ocean-deep.volume", "9999");
    });
    await page.goto(`${URL}#depth=4000`);
    await page.getByRole("tab", { name: "Dive clock" }).click();
    await expect(page.locator("#dive-rate")).toHaveValue("alvin");
    await expect(page.locator("#custom-rate")).toHaveValue("40");
    await expect(page.locator("#volume")).toHaveValue("50");
  });

  test("tabs work from the keyboard", async ({ page }) => {
    await page.goto(`${URL}#depth=300`);
    await page.getByRole("tab", { name: "Pressure" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Dive clock" })).toBeFocused();
    await expect(page.getByRole("tab", { name: "Dive clock" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#panel-clock")).toBeVisible();
    await expect(page.locator("#panel-pressure")).toBeHidden();
    await page.keyboard.press("End");
    await expect(page.getByRole("tab", { name: "Sound" })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Pressure" })).toBeFocused();
  });

  test("colour swatches fade in NOAA's order", async ({ page }) => {
    await page.goto(`${URL}#depth=5`);
    const state = (colour) => page.locator(`.swatch[data-colour="${colour}"]`);
    await expect(state("red")).toHaveAttribute("data-state", "visible");
    await page.evaluate(() => {
      window.location.hash = "#depth=150";
    });
    await expect(state("red")).toHaveAttribute("data-state", "gone");
    await expect(state("blue")).toHaveAttribute("data-state", "visible");
    await expect(state("red")).toContainText("Red: gone");
    await page.evaluate(() => {
      window.location.hash = "#depth=1200";
    });
    await expect(page.locator('.swatch[data-state="gone"]')).toHaveCount(COLOURS.length);
    await page.locator("#colours-info").click();
    await expect(page.locator("#info-name")).toHaveText("Why the colours disappear");
    await expect(page.locator("#info-fact")).toContainText("illustration, not a measurement");
  });
});

test.describe("quiz", () => {
  test.use({ locale: "en-GB" });

  test("ten questions by keyboard, with explanations and a score", async ({ page }) => {
    await page.goto(`${URL}#quiz`);
    const quiz = page.locator("#quiz");
    await quiz.getByRole("button", { name: "Answer" }).click();
    await expect(quiz.locator(".quiz-feedback")).toHaveText("Pick an answer first.");

    for (let i = 0; i < QUIZ.length; i += 1) {
      await expect(quiz.locator(".quiz-progress")).toHaveText(`Question ${i + 1} of ${QUIZ.length}`);
      await quiz.getByRole("radio").first().focus();
      await page.keyboard.press("Space");
      for (let k = 0; k < QUIZ[i].answer; k += 1) await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await expect(quiz.locator(".quiz-verdict")).toHaveText("Correct!");
      await expect(quiz.locator(".quiz-feedback")).toContainText(QUIZ[i].explain.en);
      await expect(quiz.locator(".quiz-next")).toBeFocused();
      await page.keyboard.press("Enter");
    }
    await expect(quiz.locator(".quiz-score")).toHaveText(`You got ${QUIZ.length} out of ${QUIZ.length} right.`);
    await expect(quiz.locator(".quiz-score")).toBeFocused();
    // Past the seabed the instruments and the vessel message step aside for the text.
    await expect(page.locator("#hud")).toBeHidden();
    await expect(page.locator("#vessel-msg")).toBeHidden();
  });

  test("wrong answers show the right one and lower the score", async ({ page }) => {
    await page.goto(`${URL}#quiz`);
    const quiz = page.locator("#quiz");
    for (let i = 0; i < QUIZ.length; i += 1) {
      const wrong = (QUIZ[i].answer + 1) % QUIZ[i].options.en.length;
      await quiz.getByRole("radio").nth(wrong).check();
      await quiz.getByRole("button", { name: "Answer" }).click();
      if (i === 0) {
        await expect(quiz.locator(".quiz-verdict")).toHaveText(`Not quite. The answer is: ${QUIZ[0].options.en[QUIZ[0].answer]}.`);
        await expect(quiz.locator(".quiz-option.correct")).toHaveCount(1);
        await expect(quiz.locator(".quiz-option.wrong")).toHaveCount(1);
        await expect(quiz.getByRole("radio").first()).toBeDisabled();
        // Switching language keeps the progress.
        await page.getByRole("button", { name: "SV" }).click();
        await expect(quiz.locator(".quiz-progress")).toHaveText(`Fråga 1 av ${QUIZ.length}`);
        await expect(quiz.locator(".quiz-verdict")).toHaveText(`Fel. Rätt svar: ${QUIZ[0].options.sv[QUIZ[0].answer]}.`);
        await page.getByRole("button", { name: "EN", exact: true }).click();
      }
      await quiz.locator(".quiz-next").click();
    }
    await expect(quiz.locator(".quiz-score")).toHaveText(`You got 0 out of ${QUIZ.length} right.`);
    await quiz.getByRole("button", { name: "Try again" }).click();
    await expect(quiz.locator(".quiz-progress")).toHaveText(`Question 1 of ${QUIZ.length}`);
  });

  test("an explanation links back to its depth", async ({ page }) => {
    await page.goto(`${URL}#quiz`);
    const quiz = page.locator("#quiz");
    await quiz.getByRole("radio").nth(QUIZ[0].answer).check();
    await quiz.getByRole("button", { name: "Answer" }).click();
    await quiz.getByRole("button", { name: `Show on the page (${QUIZ[0].ref} m)` }).click();
    await expect(page).toHaveURL(new RegExp(`#depth=${QUIZ[0].ref}$`));
  });
});

test.describe("sound", () => {
  test.use({ locale: "en-GB" });

  test.beforeEach(async ({ page }) => {
    // Count AudioContexts and suspensions without changing how they work.
    await page.addInitScript(() => {
      window.__audio = { created: 0, suspended: 0 };
      const Real = window.AudioContext;
      if (!Real) return;
      window.AudioContext = class extends Real {
        constructor(...args) {
          super(...args);
          window.__audio.created += 1;
        }
        suspend() {
          window.__audio.suspended += 1;
          return super.suspend();
        }
      };
    });
  });

  test("off by default, and no AudioContext until the reader turns it on", async ({ page }) => {
    await page.goto(`${URL}#depth=1500`);
    const toggle = page.getByRole("button", { name: "Sound" });
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await page.mouse.wheel(0, 600);
    await page.getByRole("tab", { name: "Sound" }).click();
    await page.locator("#volume").fill("30");
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => window.__audio.created)).toBe(0);
    await expect(page.locator("#sound-status")).toHaveText("Turn sound on with the Sound button in the top bar.");

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => window.__audio.created)).toBe(1);
    await expect(page.locator("#sound-status")).toHaveText("");

    // Hiding the tab suspends the audio.
    const before = await page.evaluate(() => window.__audio.suspended);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect.poll(() => page.evaluate(() => window.__audio.suspended)).toBeGreaterThan(before);

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();
    expect(await page.evaluate(() => window.__audio.created)).toBe(1); // reused, not recreated

    await page.reload();
    await expect(page.getByRole("button", { name: "Sound" })).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("#volume")).toHaveValue("30");
    expect(await page.evaluate(() => window.__audio.created)).toBe(0);
  });
});

test.describe("new life, places and the Titan explainer link", () => {
  test.use({ locale: "en-GB" });

  test("the Titan card and the rail link to ../titan-explained/", async ({ page }) => {
    await page.goto(`${URL}#depth=3350`);
    const link = page.locator("#marker-titan a");
    await expect(link).toHaveAttribute("href", "../titan-explained/");
    await expect(link).toHaveText("Titan explained: 3D, pressure and the implosion");
    await expect(page.locator("#rail .titan-link")).toHaveAttribute("href", "../titan-explained/");
    await page.getByRole("button", { name: "SV" }).click();
    await expect(page.locator("#marker-titan a")).toHaveText("Titan förklarad: 3D, tryck och implosion");
    await expect(page.locator("#rail .titan-link")).toHaveText("Titan förklarad: 3D, tryck och implosion");
    const resolved = await page.locator("#marker-titan a").evaluate((a) => new URL(a.href).pathname);
    expect(resolved).toBe("/sites/titan-explained/");
  });

  test("vampire squid, vents and the whale fall have info cards", async ({ page }) => {
    await page.goto(`${URL}#depth=700`);
    await page.locator('[data-creature="vampire"] .swimmer').first().dispatchEvent("click");
    await expect(page.locator("#info-name")).toHaveText("Vampire squid");
    await expect(page.locator("#info-depth")).toHaveText("Lives at about 600–900 m");
    await expect(page.locator("#info-fact")).toContainText("marine snow");

    await page.locator('[data-creature="vent"] .swimmer').dispatchEvent("click");
    await expect(page.locator("#info-name")).toHaveText("Hot vent with giant tube worms");
    await expect(page.locator("#info-depth")).toHaveText("Hydrothermal vents: about 2,100 m on average");

    await page.getByLabel("Jump to").selectOption({ label: "3,238 m: a whale fall" });
    await expect(page).toHaveURL(/#depth=3238$/);
    await expect(page.locator(".marker", { hasText: "Osedax" })).toBeVisible();
  });
});

test.describe("reduced motion (new features)", () => {
  test.use({ locale: "en-GB", reducedMotion: "reduce" });

  test("the vent smoke and swatch fades do not animate", async ({ page }) => {
    await page.goto(`${URL}#depth=2150`);
    const smoke = await page.locator(".c-vent .smoke").evaluate((n) => getComputedStyle(n).animationName);
    expect(smoke).toBe("none");
    const chip = await page.locator(".chip").first().evaluate((n) => getComputedStyle(n).transitionDuration);
    expect(chip).toBe("0s");
  });
});
