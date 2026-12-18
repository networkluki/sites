// The data behind the demos: fixed presets and seeded generators. Pure. The reference values the
// unit tests compare against were computed from exactly these inputs with NumPy, SciPy, pandas and
// scikit-learn (tests/verify-math.py).
import { makeRng } from "./rng.js?v=ccb688fcc4";
import { DataError } from "./stats.js?v=ccb688fcc4";

// --- Descriptive statistics ----------------------------------------------------------------------

export const STATS_PRESETS = Object.freeze({
  salaries: Object.freeze([28, 30, 31, 32, 33, 35, 36, 38, 120]), // monthly pay, thousand kronor; one very high
  ages: Object.freeze([19, 21, 21, 22, 23, 24, 26, 29, 35]),
  scores: Object.freeze([42, 55, 58, 61, 63, 64, 66, 67, 68, 70, 71, 71, 73, 75, 76, 78, 81, 84, 88, 95]),
  commute: Object.freeze([5, 8, 10, 10, 12, 15, 15, 15, 20, 25, 30, 45, 60]), // minutes
});
export const STATS_PRESET_IDS = Object.freeze(Object.keys(STATS_PRESETS));

// --- Charts: the same data with an honest and a truncated axis -----------------------------------

// Made-up satisfaction scores for four products (per cent).
export const AXIS_DATA = Object.freeze([
  Object.freeze({ id: "A", value: 82 }),
  Object.freeze({ id: "B", value: 84 }),
  Object.freeze({ id: "C", value: 85 }),
  Object.freeze({ id: "D", value: 87 }),
]);
export const AXIS_TRUNCATED_FROM = 80;

// --- Correlation and regression ------------------------------------------------------------------

const X123 = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5];
const pairs = (xs, ys) => Object.freeze(xs.map((x, i) => Object.freeze([x, ys[i]])));

/** Anscombe's quartet (F. J. Anscombe, "Graphs in Statistical Analysis", 1973). */
export const ANSCOMBE = Object.freeze({
  anscombe1: pairs(X123, [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68]),
  anscombe2: pairs(X123, [9.14, 8.14, 8.74, 8.77, 9.26, 8.1, 6.13, 3.1, 9.13, 7.26, 4.74]),
  anscombe3: pairs(X123, [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73]),
  anscombe4: pairs([8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8], [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.5, 5.56, 7.91, 6.89]),
});

export const REGRESSION_PRESETS = Object.freeze({
  // Made-up: hours of study in a week and points on a 14-point test.
  study: pairs([1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 14, 16], [2.5, 3, 4.5, 4, 6, 5.5, 7.5, 8, 8.5, 10.5, 11, 12.5]),
  ...ANSCOMBE,
  // Made-up: no relationship to speak of.
  none: pairs([2, 3, 5, 6, 8, 9, 11, 12, 14, 15, 17, 18], [6, 10, 3.5, 8, 11, 5, 7.5, 2.5, 9.5, 5, 10, 6.5]),
});
export const REGRESSION_PRESET_IDS = Object.freeze(Object.keys(REGRESSION_PRESETS));
export const REGRESSION_DOMAIN = Object.freeze({ xMin: 0, xMax: 20, yMin: 0, yMax: 14 });
export const MAX_REGRESSION_POINTS = 60;

// --- Overfitting ---------------------------------------------------------------------------------

export const OVERFIT_TRAIN = 12;
export const OVERFIT_TEST = 12;
export const OVERFIT_NOISE = 0.3;
export const OVERFIT_MAX_DEGREE = 9;
export const OVERFIT_DEFAULT_SEED = 12;
export const overfitTruth = (x) => Math.sin(2 * Math.PI * x);

/**
 * Noisy points around one period of a sine curve, x in [0, 1]: OVERFIT_TRAIN training points and
 * OVERFIT_TEST test points from the same seeded generator. Rounded to 4 decimals so that the
 * numbers can be stored and checked elsewhere without loss.
 */
export function makeOverfitData(seed) {
  const rng = makeRng(seed);
  const round = (v) => Math.round(v * 1e4) / 1e4;
  const draw = (count) => {
    const points = [];
    for (let i = 0; i < count; i += 1) {
      const x = round(rng.uniform(0, 1));
      points.push([x, round(overfitTruth(x) + rng.normal(0, OVERFIT_NOISE))]);
    }
    return points.sort((a, b) => a[0] - b[0]);
  };
  const train = draw(OVERFIT_TRAIN);
  const test = draw(OVERFIT_TEST);
  if (new Set(train.map((p) => p[0])).size < OVERFIT_MAX_DEGREE + 1) throw new DataError("too-few");
  return { train, test };
}

// --- Classification ------------------------------------------------------------------------------

// A made-up spam filter: for 40 e-mails, the score the model gave (0–100, higher = more likely
// spam) and whether the e-mail really was spam (1) or not (0). Only 8 of the 40 are spam.
const SPAM_SCORES = [61, 75, 62, 60, 49, 38, 86, 74];
const HAM_SCORES = [48, 34, 37, 33, 2, 45, 39, 38, 1, 1, 15, 22, 35, 29, 39, 19, 35, 37, 19, 59, 39, 50, 19, 17, 24, 28, 41, 34, 22, 14, 21, 68];
export const CLASSIFIED = Object.freeze({
  scores: Object.freeze([...SPAM_SCORES, ...HAM_SCORES]),
  labels: Object.freeze([...SPAM_SCORES.map(() => 1), ...HAM_SCORES.map(() => 0)]),
});
export const THRESHOLD_MIN = 0;
export const THRESHOLD_MAX = 100;
export const THRESHOLD_STEP = 5;
export const THRESHOLD_DEFAULT = 50;

// --- Clustering ----------------------------------------------------------------------------------

export const KMEANS_DATA_SEED = 11;
export const KMEANS_DOMAIN = Object.freeze({ min: 0, max: 10 });

/** Three loose groups of 20 points each in the square 0–10, rounded to 2 decimals. */
export function makeClusterData(seed = KMEANS_DATA_SEED) {
  const rng = makeRng(seed);
  const centres = [[2.5, 2.8], [7.2, 3.4], [4.8, 7.6]];
  const clamp = (v) => Math.min(9.8, Math.max(0.2, v));
  const points = [];
  for (const [cx, cy] of centres) {
    for (let i = 0; i < 20; i += 1) {
      points.push([Math.round(clamp(rng.normal(cx, 1.05)) * 100) / 100, Math.round(clamp(rng.normal(cy, 1.05)) * 100) / 100]);
    }
  }
  return points;
}
