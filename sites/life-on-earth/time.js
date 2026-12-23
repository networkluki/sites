// Pure time maths: the two scales of the timeline, the zoom window, ticks, the 24-hour day and the
// football pitch. Times are in millions of years before today (Ma). No DOM, no clock, no chance.
export const OLDEST = 4600;
export const SCALES = Object.freeze(["readable", "true"]);
/** The readable scale is logarithmic. The constant decides where it turns linear near today. */
const NEAR = 0.3;
const FULL = Math.log1p(OLDEST / NEAR);
/** The smallest window, in Ma: 500 years. */
export const MIN_SPAN = 0.0005;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** Position from 0 (oldest) to 1 (today). */
export function position(ma, scale) {
  const t = clamp(ma, 0, OLDEST);
  return scale === "true" ? 1 - t / OLDEST : 1 - Math.log1p(t / NEAR) / FULL;
}
/** The time at a position; the inverse of position(). */
export function timeAt(p, scale) {
  const u = clamp(p, 0, 1);
  return scale === "true" ? (1 - u) * OLDEST : clamp(NEAR * Math.expm1((1 - u) * FULL), 0, OLDEST);
}

/** A valid window { from, to } with from > to, inside the timeline and not narrower than MIN_SPAN. */
export function cleanWindow(from, to) {
  let a = clamp(Number.isFinite(from) ? from : OLDEST, 0, OLDEST);
  let b = clamp(Number.isFinite(to) ? to : 0, 0, OLDEST);
  if (a < b) [a, b] = [b, a];
  if (a - b < MIN_SPAN) {
    const middle = (a + b) / 2;
    b = clamp(middle - MIN_SPAN / 2, 0, OLDEST - MIN_SPAN);
    a = b + MIN_SPAN;
  }
  return { from: a, to: b };
}
export const isWhole = (view) => view.from >= OLDEST && view.to <= 0;

/** Where a time falls in the window, from 0 (left) to 1 (right). Can be outside. */
export function place(ma, view, scale) {
  const a = position(view.from, scale);
  return (position(ma, scale) - a) / (position(view.to, scale) - a);
}
export function timeAtPlace(x, view, scale) {
  const a = position(view.from, scale);
  return timeAt(a + x * (position(view.to, scale) - a), scale);
}

/** Zoom by a factor (above 1 is closer) and keep the time at `anchor` (0–1) in the same place. */
export function zoom(view, factor, scale, anchor = 0.5) {
  const a = position(view.from, scale);
  const b = position(view.to, scale);
  const width = clamp((b - a) / factor, 0, 1);
  const start = clamp(a + (b - a) * anchor - width * anchor, 0, 1 - width);
  return cleanWindow(timeAt(start, scale), timeAt(start + width, scale));
}
/** Move the window by a share of its own width. Positive is towards today. */
export function pan(view, share, scale) {
  const a = position(view.from, scale);
  const b = position(view.to, scale);
  const start = clamp(a + (b - a) * share, 0, 1 - (b - a));
  return cleanWindow(timeAt(start, scale), timeAt(start + (b - a), scale));
}
/** A window around a range of time with some air on both sides. */
export function around(older, younger, scale, air = 0.15) {
  const a = position(older, scale);
  const b = position(younger, scale);
  const extra = Math.max((b - a) * air, 0.0005);
  return cleanWindow(timeAt(a - extra, scale), timeAt(b + extra, scale));
}

/** Round times to mark on the axis, at least `gap` apart (a share of the window). */
export function ticks(view, scale, gap) {
  const found = new Map(); // time → how round it is, lower is rounder
  const add = (ma, rank) => { if (ma <= view.from && ma >= view.to && !(found.get(ma) <= rank)) found.set(ma, rank); };
  for (let power = -4; power <= 3; power += 1) for (const digit of [1, 5, 2, 3, 4]) add(Number((digit * 10 ** power).toPrecision(3)), digit === 1 ? 0 : digit === 5 ? 1 : 3);
  add(0, -1);
  const span = view.from - view.to;
  for (const [parts, rank] of [[3, 2], [8, 4]]) {
    const rough = span / parts;
    const base = 10 ** Math.floor(Math.log10(rough));
    const step = [1, 2, 5, 10].map((m) => m * base).find((s) => s >= rough);
    for (let i = Math.ceil(view.to / step); i * step <= view.from && i < view.to / step + 40; i += 1) add(Number((i * step).toPrecision(8)), rank);
  }
  const chosen = [];
  for (const [ma] of [...found].sort((a, b) => a[1] - b[1] || b[0] - a[0])) {
    const x = place(ma, view, scale);
    if (chosen.every((c) => Math.abs(c.x - x) >= gap)) chosen.push({ ma, x });
  }
  return chosen.sort((a, b) => a.x - b.x);
}

// ---- The whole history as one day, and as a football pitch ------------------------------------
export const DAY_SECONDS = 86400;
export const PITCH_METRES = 105;

/** Seconds after midnight when the whole history of the Earth (`age` Ma) is squeezed into one day. */
export const secondOfDay = (ma, age) => (1 - clamp(ma, 0, age) / age) * DAY_SECONDS;
export const timeOfSecond = (second, age) => (1 - clamp(second, 0, DAY_SECONDS) / DAY_SECONDS) * age;
/** Hours, minutes and seconds, rounded down so that nothing but today reaches 24:00:00. */
export function clockParts(second) {
  const s = Math.floor(clamp(second, 0, DAY_SECONDS) + 1e-6);
  return { h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}
export const secondsLeft = (ma, age) => (clamp(ma, 0, age) / age) * DAY_SECONDS;
/** Metres left to the goal line of today. */
export const metresLeft = (ma, age, length = PITCH_METRES) => (clamp(ma, 0, age) / age) * length;
