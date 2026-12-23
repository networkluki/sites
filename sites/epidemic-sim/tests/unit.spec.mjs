// Node-only tests of the pure modules: the equations against SciPy, the crowd against exact and
// independent results, what every setting does on average, the challenges, the address and the
// storage with hostile input, the texts, the version tokens and a few static rules for the code.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { grow, outbreak, testResult } from "../calc.js";
import { CHALLENGES, CHALLENGE_IDS, solvedBy } from "../challenges.js";
import { ticks } from "../chart.js";
import { DEFAULT_SPEED, HOURS, MAX_DAYS, SPEEDS, advance, parseSpeed } from "../clock.js";
import { CONCEPTS } from "../concepts.js";
import { DISEASES } from "../diseases.js";
import { big, fill, fixed, percent, short } from "../format.js";
import { TERMS, searchTerms } from "../glossary.js";
import { HISTORY } from "../history.js";
import { UI, UI_LANGS, pickUiLang } from "../i18n.js";
import { layout, positions } from "../map.js";
import { chance, poisson, seriesSeed } from "../prng.js";
import { QUESTIONS } from "../quiz.js";
import { PARTS, curve, doublingTime, finalSize, growthRate, rk4, threshold } from "../seir.js";
import { CLOSABLE, FIRST, MAX_SEED, PATHOGENS, PEOPLE, RANGES, RANGE_KEYS, SETUPS, STRUCTURE, change, clampValue, defaults, hasMeasures, pathogenOf, withoutMeasures } from "../settings.js";
import { PART_SOURCES, SOURCES, SOURCE_IDS, getSource, isSafeUrl } from "../sources.js";
import { KEYS, MAX_STORED, NS, emptyProgress, formatFlag, formatProgress, parseFlag, parseProgress, score } from "../storage.js";
import * as T from "../town.js";
import { MAX_HASH, formatHash, parseHash, plainTarget } from "../urlstate.js";
import { RUNS, basicR, controlledR, effectiveR, eqInfected, eqTally, expectedFinal, makeWorld, noteChange, protectedShare, runOnce, stepWorld, summarize } from "../world.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, SITE), "utf8");
const fixtures = JSON.parse(read("tests/fixtures.json"));
const HOSTILE = [NaN, Infinity, -Infinity, "12", null, undefined, {}, [], true];
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const settings = (more = {}) => ({ ...defaults(), ...more });
/** `count` whole outbreaks with different seeds. */
const many = (more, count = 40) => Array.from({ length: count }, (_, i) => runOnce(settings(more), i));
const average = (more, key = "share", count = 40) => mean(many(more, count).map((r) => r[key]));
/** A crowd that has run for some days, or to its end. */
function town(more = {}, days = MAX_DAYS, each = null) {
  const s = settings(more);
  const w = T.makeTown(s);
  while (w.hour < days * HOURS && (days < MAX_DAYS || !T.isOver(w))) {
    T.hourPasses(w, s);
    each?.(w, s);
  }
  return w;
}
/** The simulator as the page runs it: change(world, day) may give new settings each morning. */
function play(more = {}, { compare = false, change: step = null, until = null } = {}) {
  let s = settings(more);
  const world = makeWorld(s);
  const reference = compare ? makeWorld(withoutMeasures(s)) : null;
  const solved = new Set();
  for (let d = 0; d < MAX_DAYS; d += 1) {
    for (let h = 0; h < HOURS; h += 1) {
      if (!world.over) stepWorld(world, s, 1);
      if (reference && !reference.over) stepWorld(reference, withoutMeasures(s), 1);
    }
    const next = step?.(world, s);
    if (next) {
      s = next;
      noteChange(world, s);
      stepWorld(world, s, 0);
      T.settle(world.town, s);
    }
    for (const id of solvedBy({ world, settings: s, reference, series: null })) solved.add(id);
    if ((world.over && (!reference || reference.over)) || (until !== null && d + 1 >= until)) break;
  }
  return { world, reference, settings: s, solved };
}

test.describe("chance", () => {
  test("numbers are even, and independent along every part of the key", () => {
    const keys = {
      seed: [(k) => chance(k, 5, 3, 11), (k) => chance(k + 1, 5, 3, 11)],
      hour: [(k) => chance(3, k, 3, 11), (k) => chance(3, k + 1, 3, 11)],
      person: [(k) => chance(3, k >> 10, k & 1023, 11), (k) => chance(3, k >> 10, (k & 1023) + 1, 11)],
      use: [(k) => chance(3, k >> 8, k & 255, 20), (k) => chance(3, k >> 8, k & 255, 21)],
    };
    const count = 200000;
    for (const [name, [a, b]] of Object.entries(keys)) {
      const cells = new Float64Array(256);
      for (let k = 0; k < count; k += 1) cells[Math.floor(a(k) * 16) * 16 + Math.floor(b(k) * 16)] += 1;
      const chi = cells.reduce((sum, v) => sum + (v - count / 256) ** 2 / (count / 256), 0);
      expect(chi, name).toBeGreaterThan(170); // 255 degrees of freedom: 99.99 % lie in 178–346
      expect(chi, name).toBeLessThan(350);
    }
  });
  test("Poisson numbers have the right mean and spread, and a cap", () => {
    for (const m of [0.1, 0.9, 4]) {
      const list = Array.from({ length: 40000 }, (_, k) => poisson(m, chance(1, k, 0, 0)));
      expect(Math.abs(mean(list) - m)).toBeLessThan(4 * Math.sqrt(m / list.length));
      expect(Math.abs(mean(list.map((v) => (v - m) ** 2)) / m - 1)).toBeLessThan(0.05);
    }
    expect(poisson(4, 1 - 1e-16)).toBeLessThanOrEqual(30);
    expect(poisson(0, 0.99)).toBe(0);
  });
  test("a series has its own seed for every run, all valid", () => {
    const seeds = Array.from({ length: 50 }, (_, i) => seriesSeed(2, i));
    expect(new Set(seeds).size).toBe(50);
    for (const s of seeds) expect(change(defaults(), "seed", s).seed).toBe(s);
  });
});

test.describe("clock", () => {
  test("the same time gives the same number of hours at any frame rate", () => {
    for (const speed of SPEEDS) {
      for (const dt of [4, 1000 / 144, 1000 / 60, 40, 100]) {
        let rest = 0;
        let n = 0;
        for (let time = 0; time < 5000 - 1e-6; time += dt) {
          const result = advance(rest, Math.min(dt, 5000 - time), speed);
          rest = result.rest;
          n += result.steps;
        }
        expect(Math.abs(n - 5 * speed * HOURS), `${speed} at ${dt}`).toBeLessThanOrEqual(1);
      }
    }
  });
  test("speeds are read as text only when they are one of the choices", () => {
    for (const v of SPEEDS) expect(parseSpeed(String(v))).toBe(v);
    for (const v of [...HOSTILE.filter((x) => x !== true), "3", "1e9", ""]) expect(SPEEDS.includes(parseSpeed(v)) ? v : null).toBe(null);
    expect(SPEEDS).toContain(DEFAULT_SPEED);
  });
});

test.describe("the equations", () => {
  const solve = (start, p) => {
    let y = Float64Array.from(start);
    const out = [];
    for (let h = 1; h <= 160 * HOURS; h += 1) {
      y = rk4(y, p, 1 / HOURS);
      if (fixtures.days.includes(h / HOURS)) out.push([...y]);
    }
    return out;
  };
  test("one town: every number within a millionth of a person of SciPy's DOP853", () => {
    let worst = 0;
    for (const { args, y } of fixtures.ode) {
      const [n, i0, beta, incubation, infectious, fatality, immune = 0] = args;
      const v = (n - i0) * immune;
      // In the fixtures the vaccinated count among the living, as here.
      const mine = solve([n - i0 - v, 0, i0, 0, 0, v], { beta, sigma: 1 / incubation, gamma: 1 / infectious, fatality, travel: 0 });
      y.forEach((row, d) => row.forEach((value, k) => (worst = Math.max(worst, Math.abs(value - mine[d][k])))));
    }
    expect(worst).toBeLessThan(1e-6);
  });
  test("two towns with travel: the same", () => {
    let worst = 0;
    for (const { args, y } of fixtures.two) {
      const [n, i0, beta, incubation, infectious, travel] = args;
      const mine = solve([n / 2 - i0, 0, i0, 0, 0, 0, n / 2, 0, 0, 0, 0, 0], { beta, sigma: 1 / incubation, gamma: 1 / infectious, fatality: 0, travel });
      y.forEach((row, d) => row.forEach((value, k) => (worst = Math.max(worst, Math.abs(value - mine[d][(k < 4 ? 0 : PARTS) + (k % 4)])))));
    }
    expect(worst).toBeLessThan(1e-6);
  });
  test("the final size agrees with Lambert's W, and with where the curve ends", () => {
    for (const [r0, s0, i0, z] of fixtures.sizes) expect(finalSize(r0, s0, i0), `${r0} ${s0} ${i0}`).toBeCloseTo(z, 9);
    const end = curve({ r0: 2, incubation: 3, infectious: 6, days: 365 }).at(-1);
    expect(1 - end[1]).toBeCloseTo(finalSize(2, 0.999, 0.001), 6);
    expect(finalSize(1)).toBe(0);
    expect(finalSize(0.5)).toBe(0);
    expect(finalSize(0)).toBe(0);
  });
  test("the growth rate is the eigenvalue, the threshold 1 − 1/R0, and doubling follows", () => {
    for (const [r, inc, inf, rate] of fixtures.rates) expect(growthRate(r, inc, inf), `${r}`).toBeCloseTo(rate, 10);
    expect(threshold(3)).toBeCloseTo(2 / 3, 12);
    expect(threshold(0.7)).toBe(0);
    expect(doublingTime(Math.LN2 / 4)).toBeCloseTo(4, 12);
    expect(doublingTime(0)).toBe(null);
    // The curve itself doubles in that time while nearly everyone is susceptible.
    const c = curve({ r0: 3, incubation: 3, infectious: 6, s0: 1 - 1e-7, i0: 1e-7, days: 40 });
    expect(Math.log(c[40][3] / c[30][3]) / 10).toBeCloseTo(growthRate(3, 3, 6), 3);
  });
  test("nobody appears or disappears, and halving the step changes nothing that shows", () => {
    const p = { beta: 1.5, sigma: 1 / 6, gamma: 1 / 8, fatality: 0.1, travel: 0.2 };
    let a = Float64Array.from([145, 0, 5, 0, 0, 0, 100, 0, 0, 0, 0, 50]);
    let b = a;
    for (let h = 0; h < 60 * HOURS; h += 1) {
      a = rk4(a, p, 1 / HOURS);
      b = rk4(rk4(b, p, 0.5 / HOURS), p, 0.5 / HOURS);
      expect(a.every((v) => v >= 0 && Number.isFinite(v))).toBe(true);
    }
    expect(a.reduce((x, y) => x + y)).toBeCloseTo(300, 8);
    expect(Math.max(...a.map((v, i) => Math.abs(v - b[i])))).toBeLessThan(1e-6);
  });
});

test.describe("the crowd", () => {
  test("nobody appears or disappears, and people only move forward, in every kind of town", () => {
    for (const setup of SETUPS) {
      let before = null;
      town({ setup, people: 200, fatality: 10, coverage: 30, masks: 20, isolation: 50, travel: 10 }, 60, (w, s) => {
        const c = T.tally(w, s);
        expect(c.s + c.e + c.i + c.r + c.d + c.v).toBe(200);
        expect(c.e + c.i + c.r + c.d).toBe(T.infectedSoFar(w));
        expect(new Set(w.order).size).toBe(w.order.length);
        if (before) for (let i = 0; i < w.n; i += 1) if (w.state[i] < before[i] || (before[i] >= T.R && w.state[i] !== before[i])) throw new Error(`person ${i}: ${before[i]} → ${w.state[i]}`);
        before = w.state.slice();
      });
    }
  });
  test("the same seed gives the same outbreak, and another seed another one", () => {
    expect(town({ seed: 9 }).order).toEqual(town({ seed: 9 }).order);
    expect(town({ seed: 9 }).order).not.toEqual(town({ seed: 10 }).order);
  });
  test("everyone mixing: the spread of outcomes is the exact one (Kolmogorov–Smirnov)", () => {
    // Two of the four cases; tests/verify-model.py takes all four, with 3,000 runs each.
    for (const ref of [fixtures.chain[0], fixtures.chain[3]]) {
      const runs = 300;
      // R0 = 10 contacts × risk × 10 days.
      const sizes = Array.from({ length: runs }, (_, i) => runOnce(settings({ setup: "mixed", people: ref.n, first: ref.i0, chance: ref.r0, contacts: 10, infectious: 10, incubation: 2, deaths: false, seed: 31 }), i).total);
      let gap = 0;
      ref.cdf.forEach((p, k) => (gap = Math.max(gap, Math.abs(p - sizes.filter((v) => v <= k).length / runs))));
      expect(gap, `R0 ${ref.r0}, N ${ref.n}`).toBeLessThan(1.95 / Math.sqrt(runs)); // the 0.1 % level
    }
  });
  test("everyone mixing: the course over time is that of an independent Gillespie simulation", () => {
    const { n, i0, days, mean: expected, se } = fixtures.course;
    const runs = 200;
    const ill = days.map(() => []);
    for (let i = 0; i < runs; i += 1) {
      const s = settings({ setup: "mixed", people: n, first: i0, deaths: false, seed: seriesSeed(5, i) });
      const w = T.makeTown(s);
      days.forEach((d, k) => {
        while (w.hour < d * HOURS) T.hourPasses(w, s);
        ill[k].push(T.tally(w, s).i);
      });
    }
    ill.forEach((list, k) => {
      const spread = Math.sqrt(mean(list.map((v) => (v - mean(list)) ** 2)) / runs);
      expect(Math.abs(mean(list) - expected[k]), `day ${days[k]}: ${mean(list)} and ${expected[k]}`).toBeLessThan(4 * Math.hypot(spread, se[k]) + 0.02 * expected[k]);
    });
  });
  test("everyone mixing, 600 people and 10 ill: close to the equations; the town stays below them", () => {
    const share = average({ setup: "mixed", people: 600, first: 10 }, "share", 20);
    const eq = expectedFinal(T.makeTown(settings({ setup: "mixed", people: 600, first: 10 })), settings({ people: 600, first: 10 }));
    expect(Math.abs(share - eq)).toBeLessThan(0.015);
    const big = many({ people: 600, first: 10 }, 20).map((r) => r.share).filter((v) => v > 0.1);
    expect(mean(big)).toBeLessThan(eq - 0.03);
    expect(mean(big)).toBeGreaterThan(eq - 0.25);
  });
  test("contacts per person and day are the number on the slider, in every kind of town", () => {
    for (const setup of SETUPS) {
      // Nobody can be infected: 40 people stay ill for a long time and only their meetings are counted.
      let met = 0;
      const days = 14;
      for (let seed = 1; seed <= 20; seed += 1) {
        const s = settings({ setup, first: 10, chance: 0, infectious: 1e9, seed });
        const w = T.makeTown(s);
        for (let h = 0; h < days * HOURS; h += 1) T.hourPasses(w, s);
        met += w.meetings;
      }
      expect(Math.abs(met / (20 * 10 * days) / 10 - 1), setup).toBeLessThan(0.12);
    }
  });
  test("times until infectious and until recovered have the means on the sliders", () => {
    const ripe = [];
    const done = [];
    for (let seed = 1; seed <= 12; seed += 1) {
      const s = settings({ setup: "mixed", people: 600, first: 10, incubation: 4, infectious: 7, seed });
      const w = T.makeTown(s);
      const since = new Map(w.order.map((i) => [i, { i: 0 }]));
      while (!T.isOver(w)) {
        const before = w.state.slice();
        T.hourPasses(w, s);
        for (let i = 0; i < w.n; i += 1) {
          if (w.state[i] === before[i]) continue;
          if (w.state[i] === T.E) since.set(i, { e: w.hour });
          else if (w.state[i] === T.I) {
            ripe.push((w.hour - since.get(i).e) / HOURS);
            since.get(i).i = w.hour;
          } else done.push((w.hour - since.get(i).i) / HOURS);
        }
      }
    }
    expect(ripe.length).toBeGreaterThan(3000);
    expect(Math.abs(mean(ripe) / 4 - 1)).toBeLessThan(0.06);
    expect(Math.abs(mean(done) / 7 - 1)).toBeLessThan(0.06);
  });
  test("deaths: the share on the slider, none when they are not counted, and the dead infect nobody", () => {
    const runs = Array.from({ length: 20 }, (_, i) => town({ setup: "mixed", people: 600, first: 10, fatality: 10, seed: i + 1 }));
    const dead = runs.reduce((sum, w) => sum + T.tally(w, settings()).d, 0);
    const total = runs.reduce((sum, w) => sum + T.infectedSoFar(w), 0);
    expect(Math.abs(dead / total - 0.1)).toBeLessThan(0.012);
    expect(T.tally(town({ fatality: 10, deaths: false }), settings()).d).toBe(0);
    const w = runs[0];
    for (let i = 0; i < w.n; i += 1) if (w.state[i] === T.D) expect(w.place[i]).toBe(-1);
  });
});

test.describe("what the settings do, on average over 40 outbreaks", () => {
  const base = { first: 5 };
  test("every measure lowers the total and the peak, and more of it lowers them more", () => {
    const none = { share: average(base), peak: average(base, "peak") };
    for (const [key, some, much] of [["coverage", 40, 80], ["isolation", 40, 90], ["masks", 40, 75]]) {
      const [a, b] = [many({ ...base, [key]: some }), many({ ...base, [key]: much })].map((runs) => ({ share: mean(runs.map((r) => r.share)), peak: mean(runs.map((r) => r.peak)) }));
      expect(a.share, key).toBeLessThan(none.share - 0.03);
      expect(b.share, key).toBeLessThan(a.share - 0.03);
      expect(a.peak, key).toBeLessThan(none.peak * 0.9);
      expect(b.peak, key).toBeLessThan(a.peak * 0.9);
    }
    for (const id of CLOSABLE) expect(average({ ...base, [id]: true }, "peak"), id).toBeLessThan(none.peak);
    expect(average({ ...base, school: true, work: true, shops: true })).toBeLessThan(0.2);
  });
  test("a more contagious infection, more contacts and longer illness infect more; incubation delays", () => {
    const mild = { ...base, chance: 3 };
    const share = average(mild);
    expect(average({ ...mild, chance: 5 })).toBeGreaterThan(share + 0.1);
    expect(average({ ...mild, contacts: 16 })).toBeGreaterThan(share + 0.1);
    expect(average({ ...mild, infectious: 10 })).toBeGreaterThan(share + 0.1);
    expect(average({ ...base, incubation: 9 }, "peakDay")).toBeGreaterThan(average({ ...base, incubation: 1 }, "peakDay") + 10);
  });
  test("vaccine efficacy counts, and with enough immune almost nobody is infected", () => {
    expect(average({ ...base, coverage: 80, efficacy: 30 })).toBeGreaterThan(average({ ...base, coverage: 80, efficacy: 90 }) + 0.2);
    expect(average({ ...base, coverage: 90, efficacy: 100 })).toBeLessThan(0.05);
  });
  test("travel: without it the second town stays free, with it the infection arrives", () => {
    const reached = (travel) => Array.from({ length: 20 }, (_, i) => town({ setup: "two", first: 5, travel, seed: i + 1 })).filter((w) => T.tally(w, settings(), 1).s < 150).length;
    expect(reached(0)).toBe(0);
    expect(reached(1)).toBeGreaterThan(10);
  });
  test("zero risk or zero contacts: nobody but the first is infected", () => {
    for (const more of [{ chance: 0 }, { contacts: 0 }]) for (const setup of SETUPS) expect(T.infectedSoFar(town({ setup, ...more }))).toBe(3);
  });
  test("the first ten cases infect as many as R0 and the falling share of susceptible people say", () => {
    const list = Array.from({ length: 100 }, (_, i) => T.earlyR(town({ setup: "mixed", people: 600, first: 10, seed: i + 1 }), 10));
    // ∫ β·S(t)/N·e^(−γt) dt with β = 0.5 and γ = 1/6: a little below R0 = 3.
    const expected = curve({ r0: 3, incubation: 3, infectious: 6, s0: 590 / 600, i0: 10 / 600, days: 100 }).reduce((sum, p) => sum + 0.5 * p[1] * Math.exp(-p[0] / 6) * (p[0] === 0 ? 0.5 : 1), 0);
    expect(expected).toBeGreaterThan(2.5);
    expect(Math.abs(mean(list) - expected)).toBeLessThan(0.3); // each case varies as much as R0 itself: standard error 0.11
  });
});

test.describe("crowd and equations together", () => {
  test("both keep count of everyone, also when the settings change on the way", () => {
    const { world, settings: s } = play({}, {
      until: 60,
      change: (w, now) => {
        const c = eqTally(w);
        expect(c.s + c.e + c.i + c.r + c.d + c.v).toBeCloseTo(300, 6);
        for (const v of Object.values(c)) expect(v).toBeGreaterThanOrEqual(0);
        const day = w.town.hour / HOURS;
        return day === 10 ? change(now, "coverage", 60) : day === 20 ? change(now, "coverage", 0) : day === 30 ? change(now, "masks", 50) : null;
      },
    });
    expect(world.marks).toEqual([10, 20, 30]);
    expect(eqTally(world).v).toBe(0);
    expect(world.measuresAt).toBeGreaterThan(0);
    expect(world.samples.length).toBe(1 + world.town.hour / 12);
    for (const p of world.samples) expect(p.s + p.e + p.i + p.r + p.d + p.v).toBe(300);
    expect(basicR(s)).toBeCloseTo(3, 12);
    expect(controlledR(world.town, s)).toBeCloseTo(1.5, 12);
  });
  test("vaccinating later gives the same split as the shares of susceptible people say", () => {
    const w = makeWorld(settings());
    stepWorld(w, settings({ coverage: 50, efficacy: 100 }), 0);
    expect(eqTally(w).v).toBeCloseTo(148.5, 9);
    stepWorld(w, settings({ coverage: 80, efficacy: 100 }), 0);
    expect(eqTally(w).v).toBeCloseTo(237.6, 9);
    stepWorld(w, settings({ coverage: 20, efficacy: 100 }), 0);
    expect(eqTally(w).v).toBeCloseTo(59.4, 9);
    expect(protectedShare(settings({ coverage: 50, efficacy: 90 }))).toBeCloseTo(0.45, 12);
  });
  test("the equations end where the final size says", () => {
    const s = settings({ masks: 30, coverage: 40, deaths: false });
    const w = makeWorld(s);
    const said = expectedFinal(w.town, s);
    for (let h = 0; h < 360 * HOURS; h += 1) w.eq = rk4(w.eq, { beta: controlledR(w.town, s) / 6, sigma: 1 / 3, gamma: 1 / 6, fatality: 0, travel: 0 }, 1 / HOURS);
    expect(eqInfected(w) / 300).toBeCloseTo(said, 4);
  });
  test("measures do the same to both sides of the comparison until they begin", () => {
    const a = makeWorld(settings());
    const b = makeWorld(settings());
    for (let d = 0; d < 15; d += 1) for (const w of [a, b]) stepWorld(w, settings(), HOURS);
    expect(a.town.order).toEqual(b.town.order);
    for (let d = 0; d < 30; d += 1) {
      stepWorld(a, settings({ masks: 80, isolation: 80 }), HOURS);
      stepWorld(b, settings(), HOURS);
    }
    expect(T.infectedSoFar(a.town)).toBeLessThan(T.infectedSoFar(b.town));
  });
  test("Re falls as people become immune, and it all stops after a year", () => {
    const { world, settings: s } = play({ seed: 2 });
    expect(world.over).toBe(true);
    expect(effectiveR(world, s)).toBeLessThan(1);
    const slow = play({ infectious: 14, incubation: 14, chance: 0.5, contacts: 20, first: 10, people: 600 }).world;
    expect(slow.town.hour).toBeLessThanOrEqual(MAX_DAYS * HOURS);
    const w = makeWorld(settings());
    w.town.hour = MAX_DAYS * HOURS;
    stepWorld(w, settings(), 5);
    expect(w.over).toBe(true);
    expect(w.town.hour).toBe(MAX_DAYS * HOURS);
  });
  test("a series is summed up right", () => {
    const runs = Array.from({ length: 10 }, (_, i) => ({ share: i / 10, peak: i / 100 }));
    expect(summarize(runs)).toEqual({ n: 10, min: 0, low: 0.1, median: 0.5, high: 0.8, max: 0.9, small: 2, peak: 0.05, bins: Array(10).fill(1) });
    expect(summarize([])).toBe(null);
    const real = summarize(many({ first: 1 }, RUNS));
    expect(real.bins.reduce((a, b) => a + b)).toBe(RUNS);
    // With one ill person the outcomes fall into two groups: small, or most of the town.
    expect(real.small).toBeGreaterThan(8);
    expect(real.small).toBeLessThan(32);
    expect(real.bins.slice(1, 6).reduce((a, b) => a + b)).toBeLessThan(6);
  });
});

test.describe("settings", () => {
  test("a value keeps to its range and its steps, and nonsense changes nothing", () => {
    for (const key of RANGE_KEYS) {
      const r = RANGES[key];
      expect(clampValue(key, 1e9)).toBe(r.max);
      expect(clampValue(key, -1e9)).toBe(r.min);
      expect(clampValue(key, r.def)).toBe(r.def);
      for (const v of HOSTILE) expect(clampValue(key, v)).toBe(null);
      for (const v of HOSTILE) expect(change(defaults(), key, v)).toEqual(defaults());
    }
    for (const key of [...STRUCTURE, "school", "deaths", "constructor", "__proto__"]) for (const v of [NaN, "x", null, undefined, {}, -1, 1e9]) expect(change(defaults(), key, v)).toEqual(defaults());
    expect(change(defaults(), "chance", 5.3).chance).toBe(5.5);
  });
  test("three infections, and measures are told from the rest", () => {
    expect(pathogenOf(defaults())).toBe("b");
    expect(Object.values(PATHOGENS).map((p) => basicR({ ...defaults(), ...p }))).toEqual([1.6, 3, 12]);
    expect(pathogenOf(settings({ chance: 6 }))).toBe(null);
    expect(hasMeasures(defaults())).toBe(false);
    expect(hasMeasures(settings({ coverage: 50, efficacy: 0 }))).toBe(false);
    for (const more of [{ coverage: 5 }, { isolation: 5 }, { masks: 5 }, { school: true }, { work: true }, { shops: true }]) {
      expect(hasMeasures(settings(more))).toBe(true);
      expect(withoutMeasures(settings(more))).toEqual(defaults());
    }
  });
});

test.describe("the calculators", () => {
  test("growth, and what a test result means", () => {
    expect(grow({ start: 10, doubling: 3, days: 30 }).end).toBeCloseTo(10240, 6);
    expect(grow({ start: 1, doubling: 4, days: 0 }).daily).toBeCloseTo(0.189207, 6);
    for (const [prevalence, sensitivity, specificity, ref] of fixtures.tests) {
      const r = testResult({ prevalence, sensitivity, specificity });
      expect(r.ppv).toBeCloseTo(ref.ppv, 10);
      expect(r.npv).toBeCloseTo(ref.npv, 10);
      expect(r.tp + r.fp + r.tn + r.fn).toBeCloseTo(10000, 8);
    }
    expect(testResult({ prevalence: 0, sensitivity: 1, specificity: 1 }).ppv).toBe(null);
    expect(testResult({ prevalence: 1, sensitivity: 1, specificity: 1 }).npv).toBe(null);
  });
  test("from R0 to outcome", () => {
    const r = outbreak({ r0: 4, coverage: 0.5, efficacy: 0.9, incubation: 3, infectious: 6 });
    expect(r.re).toBeCloseTo(2.2, 12);
    expect(r.limit).toBeCloseTo(0.75, 12);
    expect(r.need).toBeCloseTo(0.75 / 0.9, 12);
    expect(outbreak({ r0: 12, coverage: 1, efficacy: 0.9, incubation: 3, infectious: 6 }).need).toBe(null);
    const quiet = outbreak({ r0: 0.8, coverage: 0, efficacy: 0.9, incubation: 3, infectious: 6 });
    expect(quiet.final).toBe(0);
    expect(quiet.rate).toBeLessThan(0);
  });
  test("impossible input gives null, never NaN", () => {
    for (const v of [...HOSTILE, -1, 1e12]) {
      expect(grow({ start: v, doubling: 3, days: 3 })).toBe(null);
      expect(grow({ start: 1, doubling: v, days: 3 })).toBe(null);
      expect(testResult({ prevalence: v, sensitivity: 0.5, specificity: 0.5 })).toBe(null);
      expect(outbreak({ r0: v, coverage: 0, efficacy: 0, incubation: 3, infectious: 6 })).toBe(null);
    }
  });
});

test.describe("challenges", () => {
  const seeds = (more, options, id) => Array.from({ length: 30 }, (_, i) => i + 1).find((seed) => play({ ...more, seed }, options).solved.has(id));
  const start = Object.fromEntries(CHALLENGES.map((c) => [c.id, c.start]));
  test("there are ten, and none is solved at the start", () => {
    expect(CHALLENGE_IDS.length).toBe(10);
    for (const c of CHALLENGES) expect(solvedBy({ world: makeWorld(c.start), settings: c.start, reference: c.compare ? makeWorld(c.start) : null, series: null }), c.id).toEqual([]);
  });
  test("each has a solution along the lines of its hint", () => {
    const late = (w, s) => (T.infectedSoFar(w.town) >= 16 && !s.masks ? { ...s, masks: 70, isolation: 80, school: true } : null);
    expect(play({ ...start.limit, coverage: 75 }, { until: 1 }).solved.has("limit")).toBe(true);
    expect(seeds({ ...start.shield, coverage: 80 }, {}, "shield")).toBeLessThan(4);
    expect(seeds({ ...start.flat, masks: 45 }, { compare: true }, "flat")).toBeLessThan(20);
    expect(seeds(start.luck, {}, "luck")).toBeLessThan(10);
    expect(seeds(start.match, {}, "match")).toBeLessThan(4);
    expect(seeds({ ...start.border, travel: 1, masks: 60 }, {}, "border")).toBeLessThan(20);
    expect(seeds(start.late, { change: late }, "late")).toBeLessThan(6);
    expect(seeds({ ...start.almost, ...PATHOGENS.c }, {}, "almost")).toBeLessThan(4);
    expect(seeds(start.turn, {}, "turn")).toBeLessThan(4);
    const s = start.range;
    expect(solvedBy({ world: makeWorld(s), settings: s, reference: null, series: summarize(many({ first: 1 }, RUNS)) })).toEqual(["range"]);
  });
  test("near misses do not count", () => {
    expect(play({ coverage: 90 }, { until: 1 }).solved.has("limit")).toBe(false);
    expect(play({ coverage: 75, masks: 10 }, { until: 1 }).solved.has("limit")).toBe(false);
    expect([...play({ coverage: 80, masks: 5 }).solved]).not.toContain("shield");
    // Measures from the start are not "late", and a luck helped by measures is not luck.
    expect([...play({ masks: 80, isolation: 100, school: true }).solved]).toEqual([]);
  });
});

test.describe("the address", () => {
  test("settings are written and read back", () => {
    expect(formatHash({ settings: defaults(), compare: false })).toBe("");
    const s = settings({ setup: "two", people: 400, first: 1, seed: MAX_SEED, coverage: 60, chance: 5.5, travel: 0, school: true, shops: true, deaths: false });
    const hash = formatHash({ settings: s, compare: true });
    expect(hash).toBe("#s=two&n=400&f=1&seed=999999&v=coverage:60,chance:5.5,travel:0&close=school,shops&deaths=0&cmp=1");
    expect(parseHash(hash)).toEqual({ state: { settings: s, compare: true }, invalid: [], plain: false });
    const all = settings({ setup: "mixed", people: 600, first: 10, seed: 123456, ...Object.fromEntries(RANGE_KEYS.map((k) => [k, RANGES[k].min + RANGES[k].step])), school: true, work: true, shops: true, deaths: false });
    expect(formatHash({ settings: all, compare: true }).length).toBeLessThan(MAX_HASH);
    expect(parseHash(formatHash({ settings: all, compare: true })).state.settings).toEqual(all);
  });
  test("hostile values are rejected one by one and reported, and the rest is used", () => {
    const { state, invalid } = parseHash("#s=three&n=1e9&f=2&seed=-4&v=coverage:60,masks:999,constructor:5,chance:abc&close=school,parliament&deaths=yes&cmp=2&<script>=1");
    expect(state.settings).toEqual(settings({ coverage: 60, school: true }));
    expect(state.compare).toBe(false);
    expect(invalid).toEqual(expect.arrayContaining(["s", "n", "f", "seed", "v", "close", "deaths", "cmp"]));
    for (const key of invalid) expect(key).toMatch(/^[\w?()-]+$/);
    expect(parseHash(`#s=${"x".repeat(MAX_HASH)}`).state).toBe(null);
    for (const v of [null, undefined, 5, {}]) expect(parseHash(v).plain).toBe(true);
  });
  test("a hash without = is a place on the page", () => {
    expect(parseHash("#quiz").plain).toBe(true);
    expect(plainTarget("#quiz")).toBe("quiz");
    for (const v of ["#", "#<b>", "#a b", null]) expect(plainTarget(v)).toBe(null);
  });
});

test.describe("storage", () => {
  test("keys are namespaced; progress is written and read back", () => {
    for (const key of Object.values(KEYS)) expect(key.startsWith(`${NS}.`)).toBe(true);
    const progress = { answers: { q1: 1, q5: 0 }, solved: ["limit", "turn"] };
    expect(parseProgress(formatProgress(progress))).toEqual({ status: "ok", progress });
    expect(formatProgress({ answers: Object.fromEntries(QUESTIONS.map((q) => [q.id, 2])), solved: [...CHALLENGE_IDS] }).length).toBeLessThan(MAX_STORED);
    expect(parseProgress(null)).toEqual({ status: "none", progress: emptyProgress() });
  });
  test("another shape is corrupt; unknown ids and impossible answers are dropped", () => {
    for (const raw of ["", "{", "[]", "null", "5", '{"v":2,"answers":{},"solved":[]}', '{"v":1,"answers":[],"solved":[]}', '{"v":1,"answers":{},"solved":{}}', "x".repeat(MAX_STORED + 1), 7]) expect(parseProgress(raw), String(raw).slice(0, 30)).toEqual({ status: "corrupt", progress: emptyProgress() });
    expect(parseProgress('{"v":1,"answers":{"q1":9,"q2":"0","q3":1,"zz":1,"__proto__":{"q4":1}},"solved":["luck","nope",5]}').progress).toEqual({ answers: { q3: 1 }, solved: ["luck"] });
  });
  test("flags fall back, and the score counts right answers", () => {
    expect([parseFlag("1", false), parseFlag("0", true), parseFlag("x", true), parseFlag(null, false)]).toEqual([true, false, true, false]);
    expect(parseFlag(formatFlag(false), true)).toBe(false);
    expect(score({ q1: 1, q2: 1 })).toEqual({ answered: 2, correct: 1, total: 10 });
  });
});

test.describe("numbers and picture", () => {
  test("numbers as text in both languages, never NaN", () => {
    expect(fixed(1234.56, "sv", 1)).toBe("1\u00a0234,6");
    expect(fixed(1234.56, "en", 1)).toBe("1,234.6");
    expect(percent(0.667, "sv")).toBe("67\u00a0%");
    expect(percent(0.667, "en")).toBe("67%");
    expect(short(2.5, "sv")).toBe("2,5");
    expect(short(-0.001, "en")).toBe("0");
    expect(big(2.5e6, "sv")).toBe("2,5\u00a0miljoner");
    expect(big(1e30, "en")).not.toMatch(/\d{5}|e\+/);
    for (const v of [NaN, Infinity, -Infinity, undefined, null, "5"]) for (const text of [fixed(v, "sv"), short(v, "en"), percent(v, "en"), big(v, "sv")]) expect(text).not.toMatch(/NaN|∞|undefined/);
    expect(fill("{a} {b} {a}", { a: 1 })).toBe("1 {b} 1");
  });
  test("the axis has round marks and includes zero", () => {
    for (const max of [0, 1, 7, 42, 300, 1234, NaN]) {
      const list = ticks(max);
      expect(list[0]).toBe(0);
      expect(list.length).toBeGreaterThan(1);
      expect(list.length).toBeLessThan(8);
    }
  });
  test("everyone has a place inside the picture, places do not overlap, at every size", () => {
    for (const setup of SETUPS) for (const people of [200, 600]) for (const [w, h] of [[290, 180], [360, 150], [200, 240], [900, 560]]) {
      const s = settings({ setup, people });
      const world = T.makeTown(s);
      const plan = layout(world, w, h);
      const [x, y] = [new Float32Array(people), new Float32Array(people)];
      for (let k = 0; k < 24; k += 6) {
        for (const commute of [true, false]) {
          positions(world, s, plan, commute, x, y);
          for (let i = 0; i < people; i += 1) if (!(x[i] >= 0 && x[i] <= w && y[i] >= 0 && y[i] <= h)) throw new Error(`${setup} ${people} ${w}×${h}: person ${i} at ${x[i]}, ${y[i]}`);
        }
        for (let q = 0; q < 6; q += 1) T.hourPasses(world, s);
      }
      const b = plan.boxes;
      for (let i = 0; i < b.length; i += 1) for (let j = 0; j < i; j += 1) {
        const apart = b[i].x + b[i].w <= b[j].x + 0.5 || b[j].x + b[j].w <= b[i].x + 0.5 || b[i].y + b[i].h <= b[j].y + 0.5 || b[j].y + b[j].h <= b[i].y + 0.5;
        if (!apart) throw new Error(`${setup} ${people} ${w}×${h}: ${world.places[i].kind} ${i} on ${world.places[j].kind} ${j}`);
      }
    }
  });
});

test.describe("content", () => {
  const strings = (v, path = "") => (typeof v === "string" ? [[path, v]] : Object.entries(v).flatMap(([k, x]) => strings(x, `${path}.${k}`)));
  test("both languages have the same keys, no text is empty, and the same places to fill in", () => {
    const [en, sv] = [strings(UI.en), strings(UI.sv)];
    expect(sv.map(([k]) => k)).toEqual(en.map(([k]) => k));
    en.forEach(([key, text], i) => {
      expect(text.trim().length, key).toBeGreaterThan(0);
      const holes = (s) => (s.match(/\{\w+\}/g) ?? []).sort();
      expect(holes(sv[i][1]), key).toEqual(holes(text));
    });
  });
  test("Swedish texts have no decimal points and no space missing before %", () => {
    const all = [...strings(UI.sv), ...[...QUESTIONS, ...TERMS, ...CONCEPTS, ...HISTORY, ...DISEASES].flatMap((x) => strings(x.sv, x.id))];
    for (const [key, text] of all) {
      expect(text, key).not.toMatch(/\d\.\d/);
      expect(text, key).not.toMatch(/\d%/);
    }
  });
  test("every text that the page asks for exists", () => {
    const html = read("index.html");
    const keys = [...html.matchAll(/data-i18n(?:-label)?="(\w+)"/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(50);
    for (const key of keys) expect(typeof UI.sv[key], key).toBe("string");
    for (const id of CHALLENGE_IDS) for (const lang of UI_LANGS) for (const part of ["name", "task", "hint"]) expect(UI[lang].challenges[id][part].length, id).toBeGreaterThan(3);
    for (const key of RANGE_KEYS) expect(UI.sv.sliders[key]).toContain("{v}");
    for (const s of SOURCES) expect(UI.en.how[s.how]).toBeTruthy();
  });
  test("ten questions with three options each, and the right answers are not all in one place", () => {
    expect(QUESTIONS.length).toBe(10);
    expect(new Set(QUESTIONS.map((q) => q.answer)).size).toBe(3);
    for (const q of QUESTIONS) for (const lang of UI_LANGS) {
      expect(q[lang].options.length).toBe(3);
      expect(new Set(q[lang].options).size).toBe(3);
      expect(q[lang].explain.length).toBeGreaterThan(20);
    }
  });
  test("the numbers in the quiz and the texts are the computed ones", () => {
    expect(threshold(4)).toBe(0.75);
    expect(grow({ start: 10, doubling: 3, days: 30 }).end).toBeCloseTo(10240, 6);
    const r = testResult({ prevalence: 0.01, sensitivity: 0.95, specificity: 0.95 });
    expect([r.tp, r.fp].map(Math.round)).toEqual([95, 495]);
    expect(percent(r.ppv, "en")).toBe("16%");
    expect(basicR({ ...defaults(), ...PATHOGENS.c })).toBe(12);
  });
  test("the glossary has at least 25 words, sorted in each language, and can be searched", () => {
    expect(TERMS.length).toBeGreaterThanOrEqual(25);
    expect(new Set(TERMS.map((t) => t.id)).size).toBe(TERMS.length);
    for (const lang of UI_LANGS) expect(searchTerms("", lang).length).toBe(TERMS.length);
    expect(searchTerms("flock", "sv").map((t) => t.id)).toContain("herd");
    expect(searchTerms("<zzz>", "en")).toEqual([]);
    expect(searchTerms(null, "en").length).toBe(TERMS.length);
  });
  test("diseases: a range with a source and how it was checked", () => {
    expect(DISEASES.length).toBeGreaterThan(8);
    for (const d of DISEASES) {
      expect(d.low).toBeLessThanOrEqual(d.high);
      expect(d.high).toBeLessThan(25); // the end of the bar in the table
      expect(getSource(d.src), d.id).not.toBe(null);
      expect(UI.en.how[d.how]).toBeTruthy();
    }
  });
  test("sources: unique, https, and every one is used", () => {
    expect(new Set(SOURCE_IDS).size).toBe(SOURCES.length);
    for (const s of SOURCES) expect(isSafeUrl(s.url), s.id).toBe(true);
    const used = new Set([...Object.values(PART_SOURCES).flat(), ...DISEASES.map((d) => d.src), ...QUESTIONS.map((q) => q.src), ...[...CONCEPTS, ...HISTORY].flatMap((c) => c.src)]);
    expect([...used].sort()).toEqual([...SOURCE_IDS].sort());
    for (const bad of ["http://a.b", "javascript:alert(1)", "https://u:p@a.b", "", null]) expect(isSafeUrl(bad)).toBe(false);
  });
  test("the concept cards open settings that the simulator accepts", () => {
    for (const c of CONCEPTS) expect(parseHash(formatHash({ settings: c.start, compare: c.compare }) || "#deaths=1").state.settings, c.id).toEqual(c.start);
  });
  test("the language: a valid stored choice, then the browser, then English", () => {
    expect(pickUiLang("sv", ["en"])).toBe("sv");
    expect(pickUiLang("xx", ["sv-SE", "en"])).toBe("sv");
    expect(pickUiLang(null, ["fr"])).toBe("en");
    expect(pickUiLang(null, undefined)).toBe("en");
  });
});

test.describe("version tokens", () => {
  test("every own script and style URL carries the current token", () => {
    const token = computeToken();
    const all = references();
    expect(all.length).toBeGreaterThan(30);
    for (const r of all) expect(r.token, `${r.file} → ${r.target}: run node sites/epidemic-sim/tests/version.mjs --write`).toBe(token);
  });
  test("every script is reachable from index.html", () => {
    const seen = new Set(["app.js"]);
    const all = references();
    for (const file of seen) for (const r of all) if (r.file === file) seen.add(r.target.replace("./", ""));
    expect([...seen].sort()).toEqual(assetFiles().filter((n) => n.endsWith(".js")));
  });
});

test.describe("static rules", () => {
  const scripts = assetFiles().filter((n) => n.endsWith(".js"));
  test("no innerHTML, eval, network calls or inline styles in the page's code", () => {
    for (const name of scripts) expect(read(name), name).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|\beval\(|new Function|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|document\.write|\.style\.(?!setProperty)|setAttribute\("style"|\.cssText/);
    const html = read("index.html");
    expect(html).not.toMatch(/\sstyle="|\son\w+="|<style|<script(?![^>]*src=)/);
    expect(html).toContain(`content="default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'"`);
    expect(read("style.css")).not.toMatch(/@import|https?:|scroll-behavior/);
  });
  test("chance comes from the seed only: Math.random is used once, for a new seed", () => {
    expect(scripts.filter((n) => /Math\.random|Date\.now|new Date/.test(read(n)))).toEqual(["app.js"]);
    expect(read("app.js").match(/Math\.random/g).length).toBe(1);
  });
  test("storage is only touched in app.js, inside try/catch", () => {
    for (const name of scripts) if (name !== "app.js") expect(read(name).replace(/\/\/.*/g, ""), name).not.toMatch(/localStorage|sessionStorage/);
    expect(read("app.js").match(/localStorage/g).length).toBe(2);
  });
  test("site.json describes the site", () => {
    const site = JSON.parse(read("site.json"));
    expect(site.title).toBe("Epidemic Simulator");
    expect(site.status).toBe("done");
    expect(site.tags).toContain("bilingual");
  });
});
