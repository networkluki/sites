// The models, the data and the rules for the page's own code, in Node (no browser): the heart, the
// nerve signal, the calculator, the senses, the figure and its parts, links, storage and languages.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { FRAME_CAP_MS, SPEEDS, STEP, advance, frameTime, parseSpeed } from "../clock.js";
import { BOX, REGIONS, REGION_IDS, SHAPES, SHAPE_IDS, sides } from "../figure.js";
import { count, fill, fixed, range, sig, timeRange } from "../format.js";
import { MODES, NOT_FOUND, ROUND, isRight, makeRound } from "../game.js";
import { TERMS, searchTerms } from "../glossary.js";
import { PHASES, RATE, STROKE, TAPS, addTap, atrium, cardiacOutput, clampTo, ecg, phase, pressure, pumpingShare, rescale, tapRate, timing, turnoverTime, valves, volume } from "../heart.js";
import { PRESETS } from "../heartview.js";
import { UI, UI_LANGS, pickUiLang } from "../i18n.js";
import { FIBRE_IDS, HEIGHT, JOURNEYS, JOURNEY_IDS, STOP_TIME, arrival, getJourney, journeyLength, nerveStages, position, reflexStages, stopsOf, total, totalTime, viewOf, voluntaryKick } from "../journey.js";
import { MYTHS, VERDICTS } from "../myths.js";
import { BREATHS, FORMULAS, NADLER, PULSE, RESULT_IDS, bloodVolume, estimate, readNumber, skinArea, soFar } from "../numbers.js";
import { LAYERS, PARTS, PART_IDS, getPart, partsOf, searchParts } from "../parts.js";
import { makeRandom, shuffle } from "../prng.js";
import { QUESTIONS } from "../quiz.js";
import { ARROWS, EXPERIMENTS, TOO_FAST, TOO_SLOW, TRIALS, WAIT, angleOf, arrowError, arrowStart, median, newRun, pixelsPerCm, react, viewingDistance, waitTime } from "../senses.js";
import { HOW, SOURCES, SOURCE_IDS, VIEW_SOURCES, getSource, isSafeUrl } from "../sources.js";
import { KEYS, NS, formatFlag, formatNumbers, formatProgress, parseFlag, parseNumbers, parseProgress, score } from "../storage.js";
import { MAX_HASH, VIEWS, defaultState, formatHash, parseHash, plainTarget } from "../urlstate.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const fixtures = JSON.parse(read("tests/fixtures.json"));
const near = (a, b, share, label) => expect(Math.abs(a - b) / Math.max(1e-12, Math.abs(b)), `${label}: ${a} against ${b}`).toBeLessThan(share);
const nearRange = (a, b, share, label) => { near(a[0], b[0], share, `${label}, low`); near(a[1], b[1], share, `${label}, high`); };

test.describe("clock", () => {
  test("the same time gives the same number of steps at any frame rate, and a sleeping tab does not jump", () => {
    for (const speed of SPEEDS) {
      for (const fps of [24, 60, 144]) {
        let rest = 0;
        let steps = 0;
        for (let i = 0; i < fps * 10; i += 1) { const r = advance(rest, 1000 / fps, speed); rest = r.rest; steps += r.steps; }
        expect(Math.abs(steps * STEP - 10 * speed), `${fps} fps, ${speed}`).toBeLessThan(2 * STEP);
      }
    }
    expect(frameTime(60000)).toBe(FRAME_CAP_MS);
    for (const bad of [NaN, Infinity, -5, "7", null]) expect(frameTime(bad)).toBe(0);
    expect(() => advance(0, 16, 3)).toThrow(RangeError);
    expect(["0.25", "1", "4", "3", "", null, "1.0", 1].map(parseSpeed)).toEqual([0.25, 1, 4, null, null, null, null, null]);
  });
});

test.describe("heart", () => {
  const rates = [40, 55, 70, 100, 140, 170, 200];
  const everyMoment = (rate, visit) => { const T = 60 / rate; for (let i = 0; i < 2000; i += 1) visit((i / 2000) * T, T / 2000); };

  test("cardiac output is rate × stroke volume, as calculated apart from the page", () => {
    for (const [rate, stroke, output, turnover] of fixtures.output) {
      expect(cardiacOutput(rate, stroke)).toBeCloseTo(output, 12);
      expect(turnoverTime(5, output)).toBeCloseTo(turnover, 9);
    }
    expect(turnoverTime(5, 0)).toBe(0);
  });
  test("one beat pumps out exactly the stroke volume, and as much runs in", () => {
    for (const rate of rates) for (const stroke of [40, 70, 150]) {
      let out = 0;
      let into = 0;
      let last = volume(0, rate, stroke);
      everyMoment(rate, (t) => { const v = volume(t, rate, stroke); if (v < last) out += last - v; else into += v - last; last = v; });
      const v = volume(0, rate, stroke); // the step over to the next beat
      into += Math.max(0, v - last);
      expect(Math.abs(out - stroke), `${rate}/${stroke} out`).toBeLessThan(0.01);
      expect(Math.abs(into - stroke), `${rate}/${stroke} in`).toBeLessThan(0.01);
      near(stroke / volume(0, rate, stroke), 0.6, 1e-9, "ejection fraction");
    }
  });
  test("volume and pressures are continuous, also from one beat to the next, and keep to the textbook levels", () => {
    for (const rate of rates) {
      const [v, p, a] = [[], [], []];
      const T = 60 / rate;
      for (let t = 0; t <= 2 * T; t += 0.001) { v.push(volume(t, rate, 70)); const q = pressure(t, rate); p.push(q.ventricle); a.push(q.aorta); }
      const jump = (list) => Math.max(...list.slice(1).map((x, i) => Math.abs(x - list[i])));
      expect(jump(v), `volume at ${rate}`).toBeLessThan(2.5);
      expect(jump(p), `ventricle at ${rate}`).toBeLessThan(8);
      expect(jump(a), `aorta at ${rate}`).toBeLessThan(2);
      expect(Math.max(...a)).toBeCloseTo(120, 0);
      expect(Math.min(...a)).toBeCloseTo(80, 0);
      expect(Math.min(...p)).toBeGreaterThanOrEqual(3);
      expect(Math.max(...p)).toBeCloseTo(120, 0);
      expect([...v, ...p, ...a].every(Number.isFinite)).toBe(true);
    }
  });
  test("the valves follow the pressures and the volume: never both kinds open, no flow when all are closed", () => {
    const wrong = []; // collected, because a matcher for each of 14,000 moments is slow
    const must = (ok, what) => { if (!ok) wrong.push(what); };
    for (const rate of rates) {
      const seen = [];
      everyMoment(rate, (t, dt) => {
        const { inlet, outlet } = valves(t, rate);
        const q = pressure(t, rate);
        const now = phase(t, rate);
        if (seen.at(-1) !== now) seen.push(now);
        const at = `${rate}/min at ${t.toFixed(3)} s: `;
        must(!(inlet && outlet), `${at}both open`);
        must(outlet ? Math.abs(q.ventricle - q.aorta) < 0.01 : q.ventricle <= q.aorta + 0.01, `${at}pressures and outlet valve`);
        must(!inlet || q.ventricle < 12, `${at}pressure with an open inlet valve`);
        if (!inlet && !outlet && phase(t + dt, rate) === now) must(Math.abs(volume(t + dt, rate, 70) - volume(t, rate, 70)) < 1e-6, `${at}flow through closed valves`);
        const f = atrium(t, rate);
        must(f >= 0 && f <= 1, `${at}atrium`);
      });
      expect(new Set(seen).size, `all five phases at ${rate}`).toBe(PHASES.length);
      expect(seen.filter((p, i) => i === 0 || p !== seen[i - 1]).join()).toBe("atria,squeeze,eject,relax,filling,atria");
    }
    expect(wrong.slice(0, 5)).toEqual([]);
  });
  test("the ECG has its waves in order, one R spike a beat, and P before the atria squeeze", () => {
    for (const rate of rates) {
      const T = 60 / rate;
      const m = timing(rate);
      const peak = (from, to) => { let best = [from, -9]; for (let t = from; t < to; t += 0.001) if (ecg(t, rate) > best[1]) best = [t, ecg(t, rate)]; return best; };
      const [tR, r] = peak(0, 0.08);
      const [tT, tw] = peak(0.1, m.qt);
      const [tP, p] = peak(T - m.pr + 0.02, T - 0.03); // at a very fast pulse P rides on the end of T
      expect(r).toBeGreaterThan(1);
      expect(tR < tT && tT < tP, `R, T, P at ${rate}`).toBe(true);
      expect(tw > 0.15 && tw < 0.6 && p > 0.1 && p < 0.35, `${rate}: T ${tw}, P ${p}`).toBe(true);
      expect(tP).toBeLessThan(m.atrial + 0.03);
      expect(tR).toBeLessThan(m.open); // electricity first, then pumping
      let spikes = 0;
      let above = false;
      for (let t = 0; t < 6; t += 0.002) { const up = ecg(t, rate) > 0.7; if (up && !above) spikes += 1; above = up; }
      expect(Math.abs(spikes - rate / 10), `spikes in 6 s at ${rate}`).toBeLessThanOrEqual(1);
    }
  });
  test("QT and the pumping phase lie close to the lines measured by Boudoulas and others at resting rates", () => {
    for (const [hr, lines] of Object.entries(fixtures.boudoulas)) {
      const m = timing(Number(hr));
      for (const key of ["qt", "qs2"]) for (const ms of lines[key]) expect(Math.abs(m[key] * 1000 - ms), `${key} at ${hr}`).toBeLessThan(45);
    }
    expect(Math.abs(timing(70).qs2 * 1000 - fixtures.boudoulas[70].qs2[0])).toBeLessThan(15);
  });
  test("a faster pulse takes its time from the pause: the pumping share grows", () => {
    const shares = rates.map(pumpingShare);
    for (let i = 1; i < shares.length; i += 1) expect(shares[i]).toBeGreaterThan(shares[i - 1]);
    expect(pumpingShare(70)).toBeGreaterThan(0.3);
    expect(pumpingShare(70)).toBeLessThan(0.42);
    expect(pumpingShare(200)).toBeLessThan(0.75);
  });
  test("a new rate keeps the place in the beat, and values outside the limits are refused", () => {
    expect(rescale(0.3, 60, 120)).toBeCloseTo(0.15, 12);
    expect(clampTo(RATE, 500)).toBe(200);
    expect(clampTo(STROKE, 72)).toBe(70);
    for (const bad of [NaN, "70", null, Infinity]) expect(clampTo(RATE, bad)).toBeNull();
    expect(() => timing(39)).toThrow(RangeError);
    expect(() => volume(0, 70, 500)).toThrow(RangeError);
    for (const [bpm, stroke] of Object.values(PRESETS)) { expect(clampTo(RATE, bpm)).toBe(bpm); expect(clampTo(STROKE, stroke)).toBe(stroke); }
  });
  test("counting taps: the middle interval, bounces ignored, a long pause starts over", () => {
    const tap = (gaps) => { let t = 1000; let list = addTap([], t); for (const g of gaps) { t += g; list = addTap(list, t); } return list; };
    expect(tapRate(tap([800, 800, 800]))).toBeNull();
    expect(tapRate(tap([800, 800, 800, 800]))).toBe(75);
    expect(tapRate(tap([800, 800, 1600, 800, 800]))).toBe(75); // one missed beat
    expect(tapRate(tap([1000, 50, 950, 1000, 1000]))).toBe(60);
    expect(tap([800, 800, TAPS.longest + 1])).toHaveLength(1);
    expect(tap(Array(50).fill(500))).toHaveLength(TAPS.keep);
    expect(addTap([1], NaN)).toEqual([1]);
  });
});

test.describe("journeys", () => {
  test("nerve and reflex times are those calculated apart from the page", () => {
    for (const [height, fibre, expected] of fixtures.nerve) nearRange(total(nerveStages(height, fibre)), expected, 1e-9, `${height} ${fibre}`);
    for (const [height, expected] of fixtures.reflex) nearRange(total(reflexStages(height)), expected, 1e-9, `reflex ${height}`);
  });
  test("the model agrees with measurements: the knee reflex 18 ms, a simple reaction 231 ms", () => {
    // Latency to the muscle's signal: everything before the leg moves. Measured mean 18.11 ms (O'Sullivan 2016).
    const [low, high] = total(reflexStages(170).slice(0, 4));
    expect(low < 0.01811 && high > 0.01811, `${low}–${high}`).toBe(true);
    // Woods 2015: 231 ms with a computer, 213 ms without its delay.
    const [quick, slow] = total(nerveStages(170, "touch"));
    expect(quick < 0.213 && slow > 0.213, `${quick}–${slow}`).toBe(true);
    // The reflex is over before a decision would have got anywhere.
    expect(total(reflexStages(170))[1]).toBeLessThan(voluntaryKick(170)[0]);
  });
  test("a taller body and a slower fibre take longer", () => {
    for (const fibre of FIBRE_IDS) expect(total(nerveStages(200, fibre))[0]).toBeGreaterThan(total(nerveStages(120, fibre))[0]);
    const slowest = FIBRE_IDS.map((f) => total(nerveStages(170, f))[1]);
    expect(slowest[0] < slowest[1] && slowest[1] < slowest[2]).toBe(true);
    expect(() => nerveStages(20, "touch")).toThrow(RangeError);
    expect(() => nerveStages(170, "constructor")).toThrow(RangeError);
  });
  test("the totals are what the texts say: a minute for blood, one to three days for a sandwich", () => {
    const [b0, b1] = totalTime(stopsOf("blood"));
    expect(b0 < 60 && b1 > 60 && b1 < 90).toBe(true);
    const [s0, s1] = totalTime(stopsOf("sandwich")).map((v) => v / 86400);
    expect(s0 > 0.5 && s0 < 1 && s1 > 2.5 && s1 < 3.2, `${s0}–${s1} days`).toBe(true);
    for (const id of JOURNEY_IDS) for (const stop of stopsOf(id)) if (stop.time) expect(stop.time[0] > 0 && stop.time[1] >= stop.time[0], `${id} ${stop.id}`).toBe(true);
  });
  test("the marker moves without jumps through every stop, inside the picture, and stops at the end", () => {
    const wrong = [];
    expect(JOURNEYS).toHaveLength(5);
    for (const id of JOURNEY_IDS) {
      const { stops, layers } = getJourney(id);
      const [x0, y0, w, height] = viewOf(id);
      for (const part of layers) expect(getPart(part), part).toBeTruthy();
      let last = position(id, 0).point;
      const seen = new Set();
      for (let t = 0; t <= journeyLength(id); t += STEP * 4) {
        const { index, point } = position(id, t);
        seen.add(index);
        if (Math.hypot(point[0] - last[0], point[1] - last[1]) > 25) wrong.push(`${id} jumps at ${t}`);
        if (!(point[0] >= x0 && point[0] <= x0 + w && point[1] >= y0 && point[1] <= y0 + height)) wrong.push(`${id} outside at ${t}`);
        last = point;
      }
      expect(seen.size).toBe(stops.length);
      expect(position(id, 1e9).done).toBe(true);
      expect(position(id, NaN).index).toBe(0);
      stops.forEach((stop, i) => {
        const at = position(id, arrival(i));
        expect([at.index, at.moving, at.done]).toEqual([i, false, false]);
        expect(at.point.map((v) => Math.round(v))).toEqual(stop.path.at(-1));
      });
      expect(journeyLength(id)).toBeCloseTo(stops.length * STOP_TIME, 9);
    }
    expect(wrong.slice(0, 5)).toEqual([]);
    // The heart is passed twice; the right hand is felt and moved by the left half of the brain (x > 200).
    expect(getJourney("blood").stops.filter((s) => s.id.endsWith("heart"))).toHaveLength(2);
    for (const [x] of getJourney("nerve").stops.find((s) => s.id === "decide").path) expect(x).toBeGreaterThan(200);
    expect(getJourney("nerve").stops[0].path[0][0]).toBeLessThan(200);
  });
});

test.describe("numbers", () => {
  test("Nadler and Mosteller are those calculated apart from the page", () => {
    for (const [sex, h, w, litres] of fixtures.nadler) {
      expect(NADLER[sex](h / 100, w)).toBeCloseTo(litres, 12);
      const [low, high] = bloodVolume({ age: 30, height: h, weight: w, formula: sex });
      nearRange([low, high], [litres * 0.9, litres * 1.1], 1e-9, `${sex} ${h}`);
    }
    for (const [h, w, area] of fixtures.skin) expect(skinArea(h, w)).toBeCloseTo(area, 12);
    // 70 kg and 1.70 m: close to the 5 litres of the textbook.
    const [low, high] = bloodVolume({ age: 30, height: 170, weight: 70, formula: "both" });
    expect(low < 5 && high > 5 && low > 3.5 && high < 5.5).toBe(true);
  });
  test("heartbeats and breaths so far are those of a sum hour by hour", () => {
    for (const [age, expected] of fixtures.beats) nearRange(soFar(PULSE, age), expected, 0.002, `beats at ${age}`);
    for (const [age, expected] of fixtures.breaths) nearRange(soFar(BREATHS, age), expected, 0.002, `breaths at ${age}`);
    expect(soFar(PULSE, 0)).toEqual([0, 0]);
    expect(soFar(PULSE, NaN)).toEqual([0, 0]);
  });
  test("every answer is a finite range, and only what can be said is said", () => {
    const ids = (input) => estimate(input).map(([id]) => id);
    for (const age of [0, 0.5, 3, 17, 18, 60, 120]) for (const height of [null, 40, 120, 170, 250]) for (const weight of [null, 2, 70, 350]) for (const formula of FORMULAS) {
      for (const [id, [low, high]] of estimate({ age, height, weight, formula })) {
        expect(RESULT_IDS).toContain(id);
        expect(Number.isFinite(low) && Number.isFinite(high) && low >= 0 && high >= low, `${id} ${age} ${height} ${weight}`).toBe(true);
        if (id !== "beatsTotal" && id !== "breathsTotal") expect(high).toBeGreaterThan(low);
      }
    }
    expect(ids({})).toEqual([]);
    expect(ids({ age: 10, height: 140, weight: 35 })).not.toContain("blood"); // the formula was made from adults
    expect(ids({ age: 10 })).not.toContain("airDay");
    expect(ids({ age: 30, height: 170, weight: 70 })).toEqual([...RESULT_IDS]);
    expect(ids({ age: 30, height: 100, weight: 70 })).not.toContain("blood");
  });
  test("numbers are read as people write them, and nonsense is refused with a reason", () => {
    expect(readNumber(" 68,5 ", "weight")).toEqual({ value: 68.5, error: "" });
    expect(readNumber("", "age")).toEqual({ value: null, error: "" });
    const errors = [["abc", "bad"], ["-5", "bad"], ["1e3", "bad"], ["12 3", "bad"], ["٣", "bad"], ["121", "high"], ["9999", "high"]];
    for (const [text, error] of errors) expect(readNumber(text, "age"), text).toEqual({ value: null, error });
    expect(readNumber("1", "weight").error).toBe("low");
    expect(readNumber(undefined, "age").value).toBeNull();
  });
});

test.describe("senses", () => {
  test("the distance to the blind spot is found the same way with small steps", () => {
    for (const [gap, angle, distance] of fixtures.blind) {
      expect(Math.abs(viewingDistance(gap, angle) - distance)).toBeLessThan(0.002);
      expect(angleOf(gap, viewingDistance(gap, angle))).toBeCloseTo(angle, 9);
    }
    expect([viewingDistance(0), viewingDistance(5, 90), angleOf(5, 0)]).toEqual([0, 0, 0]);
    expect(pixelsPerCm(856)).toBeCloseTo(100, 9);
  });
  test("reaction time: five tries, guesses do not count, the middle value", () => {
    let run = newRun();
    const once = (ms) => { run = react(run, "start"); run = react(run, "signal"); run = react(run, "press", ms); };
    run = react(react(run, "start"), "press");
    expect([run.phase, run.falseStarts, run.results.length]).toEqual(["early", 1, 0]);
    once(TOO_FAST - 1);
    expect([run.phase, run.falseStarts]).toEqual(["early", 2]);
    for (const ms of [300, 250, 9999, 260]) once(ms);
    expect(run.phase).toBe("result");
    once(240);
    expect([run.phase, run.results]).toEqual(["done", [300, 250, TOO_SLOW, 260, 240]]);
    expect(median(run.results)).toBe(260);
    expect(react(run, "press", 200)).toBe(run);
    expect(react(run, "start").results).toEqual([]);
    expect(TRIALS).toBe(5);
    expect([median([]), median([1, 4])]).toEqual([null, 2.5]);
    const random = makeRandom(3);
    for (let i = 0; i < 200; i += 1) { const w = waitTime(random); expect(w >= WAIT.min && w <= WAIT.max).toBe(true); }
  });
  test("the arrow line never starts right, and the error has a sign", () => {
    const random = makeRandom(1);
    for (let i = 0; i < 200; i += 1) { const v = arrowStart(random); expect(v >= ARROWS.min && v <= ARROWS.max && Math.abs(arrowError(v)) >= 16, `${v}`).toBe(true); }
    expect(arrowError(90)).toBeCloseTo(-10, 9);
  });
});

test.describe("figure and parts", () => {
  test("98 parts in ten layers, each with both languages, Latin, sources and a shape", () => {
    expect(PARTS).toHaveLength(98);
    expect(new Set(PART_IDS).size).toBe(98);
    expect([...SHAPE_IDS].sort()).toEqual([...PART_IDS].sort());
    expect(LAYERS).toHaveLength(10);
    for (const layer of LAYERS) expect(partsOf(layer).length, layer).toBeGreaterThanOrEqual(4);
    for (const part of PARTS) {
      expect(part.la, part.id).toMatch(/^[A-Za-z ().,-]{3,}$/);
      expect(part.src.length, part.id).toBeGreaterThan(0);
      for (const id of part.src) expect(getSource(id), `${part.id}: ${id}`).toBeTruthy();
      for (const lang of UI_LANGS) for (const key of ["name", "does", "size", "fact"]) expect(part[lang][key]?.trim().length, `${part.id} ${lang} ${key}`).toBeGreaterThan(2);
      for (const key of ["does", "size", "fact"]) { expect(part.sv[key], part.id).not.toMatch(/\d\.\d/); expect(part.en[key], part.id).not.toMatch(/\d,\d(?!\d\d)/); }
    }
    for (const lang of UI_LANGS) expect(new Set(PARTS.map((p) => p[lang].name)).size, `names in ${lang}`).toBe(98);
    expect(read("text-en.js").match(/\b98\b/g).length).toBeGreaterThan(1);
  });
  test("shapes keep to the picture and can be seen from at least one side", () => {
    for (const id of SHAPE_IDS) {
      const seen = sides(id);
      expect(seen.front || seen.back, id).toBe(true);
      for (const [d] of SHAPES[id]) {
        expect(d, id).toMatch(/^M[\d\s.,MLCSQTAHVZmlcsqtahvz-]+$/);
        expect(d).not.toMatch(/NaN|undefined/);
      }
    }
    for (const id of REGION_IDS) { const [x, y, w, height] = REGIONS[id]; expect(x >= 0 && y >= 0 && x + w <= BOX[2] && y + height <= BOX[3], id).toBe(true); }
  });
  test("search finds names in Swedish, English and Latin, without regard to accents and order", () => {
    const ids = (q, lang = "en") => searchParts(q, lang).map((p) => p.id);
    for (const q of ["femur", "lårben", "larben", "THIGH BONE"]) expect(ids(q), q).toContain("femur");
    expect(ids("zzzz")).toEqual([]);
    expect(ids("(.*")).toEqual([]);
    expect(ids("").length).toBe(98);
  });
});

test.describe("game", () => {
  test("rounds are repeatable, fair and have four different choices", () => {
    for (const mode of MODES) for (const layer of ["all", ...LAYERS]) for (const seed of [1, 2, 99]) {
      const round = makeRound(seed, mode, layer);
      expect(makeRound(seed, mode, layer)).toEqual(round);
      expect(round.length).toBe(Math.min(ROUND, partsOf(layer).filter((p) => mode === "name" || !NOT_FOUND.includes(p.id)).length || ROUND));
      expect(new Set(round.map((q) => q.part)).size).toBe(round.length);
      for (const q of round) {
        expect(new Set(q.options).size).toBe(4);
        expect(q.options.filter((id) => isRight(q, id))).toEqual([q.part]);
        if (layer !== "all") expect(getPart(q.part).layer).toBe(layer);
        if (mode === "find") {
          expect(NOT_FOUND).not.toContain(q.part);
          const side = sides(q.part).front ? "front" : "back";
          for (const id of q.options) expect(sides(id)[side], `${q.part}: ${id}`).toBe(true);
        }
      }
    }
    expect(makeRound(1, "name")).not.toEqual(makeRound(2, "name"));
    expect(() => makeRound(1, "x")).toThrow(RangeError);
    // The right answer is not always in the same place.
    const places = [0, 0, 0, 0];
    for (let seed = 0; seed < 40; seed += 1) for (const q of makeRound(seed, "name")) places[q.options.indexOf(q.part)] += 1;
    for (const n of places) expect(n).toBeGreaterThan(60);
    expect(shuffle([1, 2, 3], makeRandom(5)).sort()).toEqual([1, 2, 3]);
  });
});

test.describe("links and storage", () => {
  test("every state is written and read back, and nothing personal is ever in a link", () => {
    const states = [
      defaultState(),
      { ...defaultState(), layers: ["skeleton", "nerves"], part: "femur", region: "legs", back: true },
      ...JOURNEY_IDS.map((journey) => ({ ...defaultState(), view: "journey", journey, stop: 3 })),
      { ...defaultState(), view: "heart", bpm: 123, stroke: 95 },
      { ...defaultState(), view: "numbers" },
      ...EXPERIMENTS.map((experiment) => ({ ...defaultState(), view: "senses", experiment })),
      { ...defaultState(), view: "game" },
    ];
    for (const state of states) {
      const hash = formatHash(state);
      expect(hash.length).toBeLessThan(MAX_HASH);
      if (!hash) continue;
      expect(parseHash(hash)).toEqual({ state, invalid: [], plain: false });
      expect(formatHash({ ...state, age: 41, height: 172, weight: 68, taps: [1] })).toBe(hash);
    }
    expect(formatHash(defaultState())).toBe("");
    expect(new Set(states.map((s) => s.view))).toEqual(new Set(VIEWS));
  });
  test("hostile values are left out one by one, and the rest is used", () => {
    const bad = parseHash("#v=heart&bpm=999&sv=7&x=1&j=__proto__&n=99&p=constructor&l=toString,nerves&z=<img>");
    expect(bad.state).toMatchObject({ view: "heart", bpm: 70, stroke: 70, part: null, journey: "blood", stop: 0, layers: ["nerves"], region: "whole" });
    expect([...bad.invalid].sort()).toEqual(["bpm", "j", "l", "n", "p", "sv", "x", "z"]);
    expect(parseHash("#v=hasOwnProperty").state).toBeNull();
    expect(parseHash(`#v=heart&${"a".repeat(MAX_HASH)}`).state).toBeNull();
    expect(parseHash("#v=explore&p=femur&l=nerves").state.layers).toEqual(["skeleton", "nerves"]);
    expect(parseHash("#quiz")).toEqual({ state: null, invalid: [], plain: true });
    expect([plainTarget("#quiz"), plainTarget("#a b"), plainTarget("#<x>"), plainTarget(null)]).toEqual(["quiz", null, null, null]);
  });
  test("stored data is checked: keys, quiz answers, flags and remembered numbers", () => {
    for (const key of Object.values(KEYS)) expect(key.startsWith(`${NS}.`)).toBe(true);
    const answers = Object.fromEntries(QUESTIONS.map((q) => [q.id, q.answer]));
    expect(parseProgress(formatProgress(answers))).toEqual({ status: "ok", answers });
    expect(score(answers)).toEqual({ answered: 12, correct: 12, total: 12 });
    expect(parseProgress(null).status).toBe("none");
    for (const raw of ["{", "[]", "null", '{"v":2}', '{"v":1,"answers":[]}', "x".repeat(5000)]) expect(parseProgress(raw).status, raw.slice(0, 20)).toBe("corrupt");
    expect(parseProgress(`{"v":1,"answers":{"${QUESTIONS[0].id}":99,"nope":1,"${QUESTIONS[1].id}":0}}`).answers).toEqual({ [QUESTIONS[1].id]: 0 });
    expect([parseFlag("1", false), parseFlag("x", true), parseFlag(formatFlag(false), true)]).toEqual([true, true, false]);
    const numbers = { age: "35", height: "172", weight: "68,5", formula: "female" };
    expect(parseNumbers(formatNumbers(numbers))).toEqual(numbers);
    expect(parseNumbers('{"v":1,"age":"<b>","height":7,"weight":"999","formula":"x"}')).toEqual({ age: "", height: "", weight: "", formula: "both" });
    expect(parseNumbers("nonsense")).toBeNull();
  });
});

test.describe("content", () => {
  const shape = (value) => (Array.isArray(value) ? value.map(shape) : value !== null && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)])) : typeof value);
  const texts = (value, path = "") => (typeof value === "string" ? [[path, value]] : Object.entries(value).flatMap(([k, v]) => texts(v, `${path}.${k}`)));

  test("both languages have the same keys, no text is empty, and the same places to fill in", () => {
    expect(shape(UI.sv)).toEqual(shape(UI.en));
    const en = Object.fromEntries(texts(UI.en));
    for (const [path, text] of texts(UI.sv)) {
      expect(text.trim(), path).not.toBe("");
      expect(en[path].trim(), path).not.toBe("");
      expect((text.match(/\{\w+\}/g) ?? []).sort(), path).toEqual((en[path].match(/\{\w+\}/g) ?? []).sort());
      expect(`${text}${en[path]}`, path).not.toMatch(/undefined|TODO|lorem/i);
      expect(text, path).not.toMatch(/\d\.\d/);
    }
    expect(texts(UI.sv).filter(([path, text]) => en[path] === text).length).toBeLessThan(50);
  });
  test("every view, layer, stop, phase, result and experiment has words, and so has the page itself", () => {
    const html = read("index.html");
    for (const t of Object.values(UI)) {
      for (const id of VIEWS) expect(t.views[id], id).toBeTruthy();
      for (const id of LAYERS) expect(t.layers[id], id).toBeTruthy();
      for (const id of REGION_IDS) expect(t.regions[id], id).toBeTruthy();
      for (const j of JOURNEYS) { expect(t.journeyNames[j.id]).toBeTruthy(); expect(Object.keys(t.journeys[j.id].stops)).toEqual(j.stops.map((s) => s.id)); }
      for (const id of FIBRE_IDS) expect(t.fibres[id], id).toBeTruthy();
      for (const id of PHASES) expect(t.phases[id] && t.phaseShort[id] && t.phaseNotes[id], id).toBeTruthy();
      for (const id of Object.keys(PRESETS)) expect(t.presets[id], id).toBeTruthy();
      for (const id of RESULT_IDS) expect(t.results[id], id).toHaveLength(2);
      expect([t.ages.pulse.length, t.ages.breaths.length]).toEqual([PULSE.length, BREATHS.length]);
      for (const id of EXPERIMENTS) expect(t.experiments[id], id).toBeTruthy();
      for (const id of MODES) expect(t.modes[id], id).toBeTruthy();
      for (const id of VERDICTS) expect(t.verdicts[id], id).toBeTruthy();
      expect(t.medical).toContain("112");
      expect(t.medical).toContain("1177");
      for (const [, key] of html.matchAll(/data-i18n(?:-label)?="([\w.]+)"/g)) expect(typeof key.split(".").reduce((o, k) => o?.[k], t), key).toBe("string");
    }
  });
  test("no advice, judgement or labels about weight", () => {
    const all = JSON.stringify([UI, PARTS, MYTHS, QUESTIONS, TERMS]);
    expect(all).not.toMatch(/\bBMI\b|overweight|underweight|\bobes|övervikt|undervikt|fetma|you should (?:lose|eat)|du bör\b/i);
  });
  test("the myths, the quiz and the glossary are complete, and the quiz agrees with the models", () => {
    expect(MYTHS.length).toBeGreaterThanOrEqual(8);
    for (const m of MYTHS) { for (const id of m.src) expect(getSource(id), id).toBeTruthy(); for (const lang of UI_LANGS) expect(m[lang].claim && m[lang].answer, m.id).toBeTruthy(); }
    expect(QUESTIONS).toHaveLength(12);
    for (const q of QUESTIONS) {
      expect(q.src.length, q.id).toBeGreaterThan(0);
      for (const id of q.src) expect(getSource(id), id).toBeTruthy();
      expect(q.sv.options).toHaveLength(q.en.options.length);
      expect(q.answer).toBeLessThan(q.en.options.length);
      for (const lang of UI_LANGS) expect(new Set(q[lang].options).size).toBe(q[lang].options.length);
    }
    expect(new Set(QUESTIONS.map((q) => q.answer)).size).toBeGreaterThan(2);
    const output = QUESTIONS.find((q) => q.en.q.includes("70 times a minute"));
    expect(output.en.options[output.answer]).toContain(String(Math.round(cardiacOutput(70, 70))));
    expect(TERMS.length).toBeGreaterThanOrEqual(30);
    for (const lang of UI_LANGS) {
      expect(searchTerms("", lang)).toHaveLength(TERMS.length);
      expect(searchTerms("AORTA", lang).length).toBeGreaterThan(0);
      expect(searchTerms("(.*", lang)).toEqual([]);
    }
  });
  test("sources: unique, https, marked with how they were read, and every one is used", () => {
    expect(new Set(SOURCE_IDS).size).toBe(SOURCES.length);
    const used = new Set([...PARTS, ...MYTHS, ...QUESTIONS].flatMap((x) => x.src).concat(Object.values(VIEW_SOURCES).flat()));
    for (const id of used) expect(getSource(id), id).toBeTruthy();
    for (const s of SOURCES) {
      expect(used.has(s.id), `${s.id} is used`).toBe(true);
      expect(isSafeUrl(s.url), s.id).toBe(true);
      expect(HOW).toContain(s.how);
      for (const lang of UI_LANGS) expect(UI[lang].howRead[s.how]).toBeTruthy();
    }
    for (const bad of ["http://a.b", "javascript:alert(1)", "https://u:p@a.b", "x"]) expect(isSafeUrl(bad)).toBe(false);
  });
  test("numbers as text in both languages, never NaN", () => {
    expect([fixed(1234.5, "en", 1), fixed(0.25, "sv", 2), fixed(-0.001, "en", 1), fixed(-3, "sv")]).toEqual(["1,234.5", "0,25", "0.0", "−3"]);
    expect([count(2.94e9, "en"), count(4.1e7, "sv"), count(100800, "en")]).toEqual(["2.9\u00a0billion", "41\u00a0miljoner", "100,000"]);
    expect(range(1, 1.01, (v) => sig(v, "en", 2))).toBe("1");
    expect([range(1.2e9, 2e9, (v) => count(v, "en")), range(9e8, 2e9, (v) => count(v, "sv"))]).toEqual(["1.2–2\u00a0billion", "900\u00a0miljoner–2\u00a0miljarder"]);
    expect([timeRange([0.0157, 0.0273], "en"), timeRange([7200, 25200], "sv"), timeRange([10, 60], "en"), timeRange([60, 600], "en")]).toEqual(["16–27\u00a0ms", "2–7\u00a0h", "10–60\u00a0s", "1–10\u00a0min"]);
    for (const f of [fixed, count, sig]) for (const v of [NaN, Infinity]) expect(f(v, "sv")).toBe("–");
    expect(timeRange([NaN, 1], "en")).toBe("–");
    expect(fill("{a} {b} {toString}", { a: 1 })).toBe("1 {b} {toString}");
  });
  test("the language: a valid stored choice, then the browser, then English", () => {
    expect(pickUiLang("sv", ["en"])).toBe("sv");
    expect(pickUiLang("xx", ["fr", "sv-FI", "en"])).toBe("sv");
    expect(pickUiLang(null, [])).toBe("en");
    expect(pickUiLang({}, null)).toBe("en");
  });
});

test.describe("version tokens", () => {
  test("every own script and style URL carries the current token", () => {
    const token = computeToken();
    const all = references();
    expect(all.length).toBeGreaterThan(20);
    const stale = all.filter((ref) => ref.token !== token).map((ref) => `${ref.file} → ${ref.target} (${ref.token})`);
    expect(stale, "stale tokens: run node sites/human-body/tests/version.mjs --write").toEqual([]);
  });

  test("every script is reachable from index.html", () => {
    const scripts = assetFiles().filter((name) => name.endsWith(".js"));
    const seen = new Set(["app.js"]);
    const queue = ["app.js"];
    const all = references();
    while (queue.length) {
      const file = queue.pop();
      for (const ref of all.filter((r) => r.file === file)) {
        const target = ref.target.replace("./", "");
        if (!seen.has(target)) {
          seen.add(target);
          queue.push(target);
        }
      }
    }
    expect([...seen].sort()).toEqual(scripts);
    expect(all.filter((r) => r.file === "index.html").map((r) => r.target).sort()).toEqual(["app.js", "style.css"]);
  });
});

test.describe("static rules", () => {
  const scripts = assetFiles().filter((name) => name.endsWith(".js"));

  test("no innerHTML, eval, network calls or inline styles in the page's code", () => {
    for (const name of scripts) {
      const text = read(name);
      expect(text.match(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|importScripts|\.cssText|setAttribute\(\s*["']style/g) ?? [], name).toEqual([]);
    }
    const html = read("index.html");
    expect(html).toContain(`content="default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'"`);
    expect(html).not.toMatch(/\sstyle=|<style|\son\w+=|https?:\/\//);
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('href="../../"');
    for (const site of ["life-on-earth", "physics-playground"]) for (const lang of UI_LANGS) expect(UI[lang].more.map((m) => m[0])).toContain(`../${site}/`);
    expect(read("style.css")).not.toMatch(/url\(|@import|scroll-behavior/);
  });

  test("storage is only touched in app.js, inside try/catch, with namespaced keys", () => {
    for (const name of scripts.filter((n) => n !== "app.js")) expect(/[^.\w]localStorage\.|sessionStorage|document\.cookie/.test(read(name)), name).toBe(false);
    const app = read("app.js");
    expect(app.match(/localStorage/g)).toHaveLength(3);
    // As booleans: a failed match on a whole file would print the file.
    expect(/try \{\s*return window\.localStorage\.getItem\(KEYS\[key\]\);\s*\} catch/.test(app)).toBe(true);
    expect(/try \{\s*window\.localStorage\.setItem\(KEYS\[key\], value\);\s*\} catch/.test(app)).toBe(true);
    expect(/try \{\s*window\.localStorage\.removeItem\(KEYS\[key\]\);\s*\} catch/.test(app)).toBe(true);
    expect(/sessionStorage|document\.cookie/.test(app)).toBe(false);
  });

  test("site.json describes the site", () => {
    const meta = JSON.parse(read("site.json"));
    expect(meta.title).toBe("The Human Body");
    expect(meta.status).toBe("done");
    expect(meta.tags).toEqual(["biology", "health", "interactive", "anatomy", "bilingual"]);
  });
});
