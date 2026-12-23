// The crowd and the equations side by side, hour by hour, with the numbers behind the charts; and
// whole outbreaks from start to end, for the series of repeats. Pure.
import { HOURS, MAX_DAYS } from "./clock.js?v=337c859c29";
import { seriesSeed } from "./prng.js?v=337c859c29";
import { ISOLATED_CONTACTS, PARTS, finalSize, rk4 } from "./seir.js?v=337c859c29";
import { hasMeasures } from "./settings.js?v=337c859c29";
import { hourPasses, infectedSoFar, isOver, makeTown, openShare, tally } from "./town.js?v=337c859c29";

export const SAMPLE_EVERY = 12; // hours between the points of the charts

/** The rates of the equations for the settings. */
export function parameters(town, s) {
  const isolation = 1 - (s.isolation / 100) * (1 - ISOLATED_CONTACTS);
  return {
    beta: s.contacts * (s.chance / 100) * (1 - s.masks / 100) * openShare(town, s) * isolation,
    sigma: 1 / s.incubation,
    gamma: 1 / s.infectious,
    fatality: s.deaths ? s.fatality / 100 : 0,
    travel: s.travel / 100,
  };
}
/** R0 = contacts a day × risk per contact × days infectious, for the infection itself. */
export const basicR = (s) => s.contacts * (s.chance / 100) * s.infectious;
/** The same with every measure except the vaccine. */
export const controlledR = (town, s) => {
  const p = parameters(town, s);
  return p.beta / p.gamma;
};
/** The share of people whom the vaccine protects. */
export const protectedShare = (s) => (s.coverage / 100) * (s.efficacy / 100);

export function makeWorld(settings) {
  const town = makeTown(settings);
  const eq = new Float64Array(PARTS * town.towns);
  for (let k = 0; k < town.towns; k += 1) {
    const size = town.town.reduce((sum, t) => sum + (t === k ? 1 : 0), 0);
    const ill = k === 0 ? settings.first : 0;
    eq[k * PARTS] = size - ill;
    eq[k * PARTS + 2] = ill;
  }
  const w = { town, eq, eqProtected: 0, // measuresAt: the share infected when the first measure began (0: from the start)
    samples: [], over: false, peak: settings.first, peakDay: 0, marks: [], measuresAt: null };
  if (hasMeasures(settings)) w.measuresAt = 0;
  protect(w, settings);
  sample(w, settings);
  return w;
}

/**
 * Moves people between S and V in the equations when the vaccination settings change. Who gets the
 * vaccine does not depend on who has been infected, so the share of S that moves follows from the
 * shares of everyone before and after.
 */
function protect(w, s) {
  const share = protectedShare(s);
  if (share === w.eqProtected) return;
  for (let k = 0; k < w.town.towns; k += 1) {
    const o = k * PARTS;
    if (share > w.eqProtected) {
      const moved = w.eqProtected < 1 ? w.eq[o] * ((share - w.eqProtected) / (1 - w.eqProtected)) : 0;
      w.eq[o] -= moved;
      w.eq[o + 5] += moved;
    } else {
      const moved = w.eq[o + 5] * (1 - share / w.eqProtected);
      w.eq[o] += moved;
      w.eq[o + 5] -= moved;
    }
  }
  w.eqProtected = share;
}

/** Notes that the settings were changed while it ran: a mark in the charts, and when measures began. */
export function noteChange(w, s) {
  if (!w.town.hour) return;
  const t = w.town.hour / HOURS;
  if (w.marks[w.marks.length - 1] !== t && w.marks.length < 200) w.marks.push(t);
  if (hasMeasures(s) && w.measuresAt === null) w.measuresAt = infectedSoFar(w.town) / w.town.n;
}

/** The equations' numbers, all towns together. */
export function eqTally(w) {
  const c = { s: 0, e: 0, i: 0, r: 0, d: 0, v: 0 };
  for (let k = 0; k < w.town.towns; k += 1) ["s", "e", "i", "r", "d", "v"].forEach((key, j) => (c[key] += w.eq[k * PARTS + j]));
  return c;
}
export const eqInfected = (w) => {
  const c = eqTally(w);
  return c.e + c.i + c.r + c.d;
};

function sample(w, s) {
  const c = tally(w.town, s);
  const q = eqTally(w);
  w.samples.push({ t: w.town.hour / HOURS, ...c, qs: q.s, qe: q.e, qi: q.i, qr: q.r, qd: q.d, total: infectedSoFar(w.town), qtotal: q.e + q.i + q.r + q.d });
}

/** Lets some hours pass. Nothing happens any more after MAX_DAYS. */
export function stepWorld(w, s, hours) {
  protect(w, s);
  const p = parameters(w.town, s);
  for (let k = 0; k < hours; k += 1) {
    if (w.town.hour >= MAX_DAYS * HOURS) {
      w.over = true;
      return;
    }
    hourPasses(w.town, s);
    w.eq = rk4(w.eq, p, 1 / HOURS);
    if (w.town.hour % SAMPLE_EVERY === 0) sample(w, s);
    const ill = countIll(w.town);
    if (ill > w.peak) {
      w.peak = ill;
      w.peakDay = w.town.hour / HOURS;
    }
    w.over = isOver(w.town) || w.town.hour >= MAX_DAYS * HOURS;
  }
}
const countIll = (town) => {
  let n = 0;
  for (let i = 0; i < town.n; i += 1) if (town.state[i] === 2) n += 1;
  return n;
};

/** Where the equations say this ends if nothing is changed from the start: a share of everyone. */
export function expectedFinal(town, s) {
  const i0 = s.first / s.people;
  return finalSize(controlledR(town, s), (1 - i0) * (1 - protectedShare(s)), i0);
}
/** Re in the equations: how many one infectious person infects now, given who is left to infect. */
export function effectiveR(w, s) {
  const c = tally(w.town, s);
  const alive = w.town.n - c.d;
  return alive > 0 ? (controlledR(w.town, s) * c.s) / alive : 0;
}
/** One whole outbreak, crowd only: { total, share, peak, peakDay, days }. */
export function runOnce(settings, i = 0) {
  const s = { ...settings, seed: seriesSeed(settings.seed, i) };
  const town = makeTown(s);
  let peak = countIll(town);
  let peakDay = 0;
  while (town.hour < MAX_DAYS * HOURS && !isOver(town)) {
    hourPasses(town, s);
    const ill = countIll(town);
    if (ill > peak) {
      peak = ill;
      peakDay = town.hour / HOURS;
    }
  }
  return { total: infectedSoFar(town), share: infectedSoFar(town) / town.n, peak: peak / town.n, peakDay, days: town.hour / HOURS };
}
export const RUNS = 50;
export const SMALL = 0.1; // an outbreak that reaches at most a tenth of the people counts as small

/** What a series of outbreaks says: the middle, the range that holds eight in ten, and how many stay small. */
export function summarize(runs) {
  if (!runs.length) return null;
  const sorted = runs.map((r) => r.share).sort((a, b) => a - b);
  const at = (q) => sorted[Math.round(q * (sorted.length - 1))];
  const peaks = runs.map((r) => r.peak).sort((a, b) => a - b);
  const bins = Array(10).fill(0);
  for (const v of sorted) bins[Math.min(9, Math.floor(v * 10 + 1e-9))] += 1;
  return { n: runs.length, min: sorted[0], low: at(0.1), median: at(0.5), high: at(0.9), max: sorted[sorted.length - 1], small: sorted.filter((v) => v <= SMALL).length, peak: peaks[Math.round(0.5 * (peaks.length - 1))], bins };
}
