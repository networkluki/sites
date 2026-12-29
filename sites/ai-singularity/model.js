// The numbers behind the experiments. No drawing and no text here, so everything can be tested by itself.
//
// Ability is measured in "human research teams": 1 means that the AI does as much research as all its
// human developers together. The time is years in the model, not a forecast.

export const START = 0.1; // the ability in year 0
export const PACE = 0.25; // what the humans add by themselves every year
export const YEARS = 40;
export const TOP = 1e9; // where the picture ends
export const CEILING = 1000; // the ceiling in the first experiment
const { exp, log, log2, max, min } = Math;

/** Growth per year: the humans' part plus the AI's own part, slowed down near a ceiling. */
export const rate = (ability, { returns, help = 1, ceiling = null }) => PACE * (1 + help * ability ** returns) * (ceiling ? max(0, 1 - ability / ceiling) : 1);
/** The AI's part of all the research, 0–1. */
export const aiShare = (ability, { returns, help = 1 }) => {
  const part = help * ability ** returns;
  return part / (1 + part);
};
export const doublingTime = (ability, o) => {
  const r = rate(ability, o);
  return r > 0 ? (Math.LN2 * ability) / r : Infinity;
};

/**
 * Follows the ability from year 0 (Runge–Kutta on its logarithm, with steps that shrink when it hurries).
 * `wall` is the year when the ability would be infinite, or null if it stays finite as long as we look.
 */
export function grow(o, { years = YEARS, step = 0.1, change = 0.05 } = {}) {
  const f = (y) => rate(exp(y), o) / exp(y);
  let t = 0;
  let y = log(START);
  const points = [[t, START]];
  while (t < years && y < log(TOP)) {
    const k1 = f(y);
    const d = min(step, change / max(k1, 1e-9), years - t);
    const k2 = f(y + (d * k1) / 2);
    const k3 = f(y + (d * k2) / 2);
    const k4 = f(y + d * k3);
    y += (d * (k1 + 2 * k2 + 2 * k3 + k4)) / 6;
    t = years - t - d < 1e-9 ? years : t + d;
    points.push([t, exp(y)]);
  }
  // What is left after the last point can be written down exactly when the ability is this large.
  const { returns, help = 1, ceiling = null } = o;
  const wall = y >= log(TOP) && returns > 1 && !ceiling ? t + exp(y * (1 - returns)) / ((returns - 1) * PACE * help) : null;
  return { points, wall };
}
/** The ability at a certain time; between two points the logarithm is followed. */
export function at({ points }, t) {
  if (t >= points.at(-1)[0]) return points.at(-1)[1];
  let [a, b] = [0, points.length - 1];
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (points[m][0] <= t) a = m;
    else b = m;
  }
  const [[t0, v0], [t1, v1]] = [points[a], points[b]];
  return exp(log(v0) + ((log(v1) - log(v0)) * (t - t0)) / (t1 - t0));
}

// ---- The pond: a plant that doubles every day and fills one pond on day 30 ------------------------

export const FULL = 30;
export const fullDay = (ponds) => FULL + log2(ponds);
export const covered = (day, ponds) => min(1, 2 ** (day - fullDay(ponds)));

// ---- The chain of work ----------------------------------------------------------------------------

/** The part of the working time that every step takes when humans do it all. Made-up numbers. */
export const STEPS = Object.freeze([["ideas", 0.15], ["code", 0.25], ["analysis", 0.15], ["experiments", 0.25], ["machines", 0.15], ["review", 0.05]]);
/** Amdahl's law: how much faster everything gets when some of the steps go `speed` times as fast. */
export function chain(on, speed) {
  const times = STEPS.map(([id, part]) => (on[id] ? part / speed : part));
  const total = times.reduce((a, b) => a + b);
  const left = STEPS.reduce((sum, [id, part]) => sum + (on[id] ? 0 : part), 0);
  return { times, total, gain: 1 / total, limit: left > 0 ? 1 / left : Infinity, slowest: STEPS[times.indexOf(max(...times))][0] };
}

// ---- Many futures ---------------------------------------------------------------------------------

/** Repeatable "random" numbers, so that the same picture comes back every time. */
export function dice(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
export const FUTURES = 200;
export const MOMENTS = 80; // points in time that are compared
const random = dice(2045);
const normal = () => Math.sqrt(-2 * log(1 - random())) * Math.cos(2 * Math.PI * random());
const DRAWS = Array.from({ length: FUTURES }, () => ({ a: normal(), b: normal(), c: random(), d: random() }));

/** Every future has its own returns, its own help from AI and perhaps a ceiling somewhere. */
export function futures({ returns, spread, roof }) {
  const list = DRAWS.map(({ a, b, c, d }) => {
    const o = { returns: max(0, returns + 0.5 * spread * a), help: 10 ** (0.6 * spread * b), ceiling: c < roof ? 10 ** (1 + 5 * d) : null };
    const curve = grow(o, { step: 0.25, change: 0.1 });
    const end = curve.points.at(-1)[1];
    const kind = curve.wall !== null ? "wall" : o.ceiling && end > o.ceiling / 2 ? "roof" : "steady";
    return { kind, line: Array.from({ length: MOMENTS + 1 }, (_, i) => at(curve, (i * YEARS) / MOMENTS)) };
  });
  const count = { wall: 0, roof: 0, steady: 0 };
  for (const x of list) count[x.kind] += 1;
  // The view ends when the middle 80 % of the futures differ by more than a hundred times.
  let horizon = null;
  for (let i = 0; i <= MOMENTS && horizon === null; i += 1) {
    const row = list.map((x) => x.line[i]).sort((a, b) => a - b);
    if (row[FUTURES * 0.9] / row[FUTURES * 0.1] > 100) horizon = (i * YEARS) / MOMENTS;
  }
  return { list, count, horizon };
}
