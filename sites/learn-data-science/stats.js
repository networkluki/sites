// Descriptive statistics. Pure functions: no DOM, no globals. Invalid input (not an array, an
// empty list, NaN or Infinity, too few values) throws a DataError with a code that the page turns
// into a message; nothing here ever returns NaN.
//
// Definitions used (stated on the page too):
// - variance and standard deviation: both the sample version (divide by n − 1) and the population
//   version (divide by n) are available; the caller says which.
// - quartiles: linear interpolation between the two nearest ordered values at position
//   (n − 1)·p, counted from 0. This is "type 7" in Hyndman & Fan (1996) and the default in NumPy,
//   pandas, R and Excel's QUARTILE.INC.
// - box plot whiskers: the most extreme values within 1.5 × IQR of the quartiles (Tukey).

export const MAX_POINTS = 200;
export const MAX_ABS = 1e6;

export class DataError extends Error {
  constructor(code, detail = "") {
    super(detail ? `${code}: ${detail}` : code);
    this.name = "DataError";
    this.code = code;
    this.detail = detail;
  }
}

/** Checks that values is an array of at least `min` finite numbers and returns it. */
export function checkNumbers(values, min = 1) {
  if (!Array.isArray(values)) throw new DataError("not-a-list");
  if (values.length === 0) throw new DataError("empty");
  for (const v of values) {
    if (typeof v !== "number" || !Number.isFinite(v)) throw new DataError("not-finite");
  }
  if (values.length < min) throw new DataError("too-few", String(min));
  return values;
}

export const sorted = (values) => [...checkNumbers(values)].sort((a, b) => a - b);

export function sum(values) {
  let total = 0;
  for (const v of checkNumbers(values)) total += v;
  return total;
}

export function mean(values) {
  return sum(values) / values.length;
}

export function median(values) {
  const s = sorted(values);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Every most frequent value, ascending, and how often each occurs. */
export function modes(values) {
  const counts = new Map();
  for (const v of checkNumbers(values)) counts.set(v, (counts.get(v) ?? 0) + 1);
  const count = Math.max(...counts.values());
  const list = [...counts].filter(([, c]) => c === count).map(([v]) => v).sort((a, b) => a - b);
  return { values: list, count };
}

export function range(values) {
  const s = sorted(values);
  return s[s.length - 1] - s[0];
}

/** Sum of squared deviations from the mean. */
export function sumSquares(values) {
  const m = mean(values);
  let total = 0;
  for (const v of values) total += (v - m) * (v - m);
  return total;
}

/** sample: true divides by n − 1 (needs two values), false divides by n. */
export function variance(values, sample = true) {
  checkNumbers(values, sample ? 2 : 1);
  return sumSquares(values) / (sample ? values.length - 1 : values.length);
}

export function standardDeviation(values, sample = true) {
  return Math.sqrt(variance(values, sample));
}

/** The p-quantile (0 ≤ p ≤ 1) by linear interpolation at position (n − 1)·p. */
export function quantile(values, p) {
  if (typeof p !== "number" || !(p >= 0 && p <= 1)) throw new DataError("bad-quantile");
  const s = sorted(values);
  const position = (s.length - 1) * p;
  const low = Math.floor(position);
  const high = Math.ceil(position);
  return s[low] + (s[high] - s[low]) * (position - low);
}

export function quartiles(values) {
  return { q1: quantile(values, 0.25), q2: quantile(values, 0.5), q3: quantile(values, 0.75) };
}

export function iqr(values) {
  const q = quartiles(values);
  return q.q3 - q.q1;
}

/** What a box plot shows: quartiles, Tukey whiskers and the values outside them. */
export function boxStats(values) {
  const s = sorted(values);
  const { q1, q2, q3 } = quartiles(s);
  const spread = q3 - q1;
  const lowFence = q1 - 1.5 * spread;
  const highFence = q3 + 1.5 * spread;
  const inside = s.filter((v) => v >= lowFence && v <= highFence);
  return {
    min: s[0],
    max: s[s.length - 1],
    q1,
    median: q2,
    q3,
    iqr: spread,
    lowFence,
    highFence,
    whiskerLow: inside[0],
    whiskerHigh: inside[inside.length - 1],
    outliers: s.filter((v) => v < lowFence || v > highFence),
  };
}

/**
 * Counts values in `bins` equal-width bins from min to max. Every bin includes its left edge and
 * excludes its right edge, except the last one, which includes both (as numpy.histogram does).
 */
export function histogram(values, bins, min = Math.min(...checkNumbers(values)), max = Math.max(...values)) {
  checkNumbers(values);
  if (!Number.isInteger(bins) || bins < 1 || bins > 100) throw new DataError("bad-bins");
  if (!Number.isFinite(min) || !Number.isFinite(max) || max < min) throw new DataError("bad-range");
  if (max === min) {
    // All values equal: one unit-wide span around the value, as NumPy does.
    min -= 0.5;
    max += 0.5;
  }
  const width = (max - min) / bins;
  const edges = Array.from({ length: bins + 1 }, (_, i) => min + i * width);
  edges[bins] = max;
  const counts = new Array(bins).fill(0);
  for (const v of values) {
    if (v < min || v > max) continue;
    let index = Math.floor((v - min) / width);
    if (index >= bins) index = bins - 1;
    // Guard against rounding in the division: keep the value on the correct side of its edges.
    if (index > 0 && v < edges[index]) index -= 1;
    else if (index < bins - 1 && v >= edges[index + 1]) index += 1;
    counts[index] += 1;
  }
  return { edges, counts };
}

/** Every measure the statistics demo shows, or a DataError. Spread measures that need two values are null for one. */
export function describe(values) {
  checkNumbers(values);
  const n = values.length;
  const box = boxStats(values);
  return {
    n,
    mean: mean(values),
    median: box.median,
    modes: modes(values),
    min: box.min,
    max: box.max,
    range: box.max - box.min,
    q1: box.q1,
    q3: box.q3,
    iqr: box.iqr,
    variancePopulation: variance(values, false),
    sdPopulation: standardDeviation(values, false),
    varianceSample: n >= 2 ? variance(values, true) : null,
    sdSample: n >= 2 ? standardDeviation(values, true) : null,
    box,
  };
}

/**
 * Parses numbers typed by a visitor. Numbers are separated by spaces, line breaks, semicolons or a
 * comma followed by a space; a comma between digits is a decimal comma, so both "2.5" and "2,5"
 * work. Returns { values, errors } where errors is a list of { code, token }: "not-a-number",
 * "out-of-range" and "too-many". Never throws.
 */
export function parseNumberList(text, maxCount = MAX_POINTS, limit = MAX_ABS) {
  const values = [];
  const errors = [];
  if (typeof text !== "string") return { values, errors: [{ code: "not-a-number", token: "" }] };
  for (const raw of text.slice(0, 5000).split(/[\s;]+|,(?=\s|$)/)) {
    if (raw === "") continue;
    const token = raw.replace(",", ".").replace(/^\u2212/, "-");
    if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(token)) {
      errors.push({ code: "not-a-number", token: raw.slice(0, 20) });
      continue;
    }
    const value = Number(token);
    if (!Number.isFinite(value) || Math.abs(value) > limit) {
      errors.push({ code: "out-of-range", token: raw.slice(0, 20) });
      continue;
    }
    if (values.length >= maxCount) {
      errors.push({ code: "too-many", token: String(maxCount) });
      break;
    }
    values.push(value);
  }
  return { values, errors };
}
