// Correlation, the least-squares line and polynomial fits. Pure; invalid input throws a DataError.
import { DataError, checkNumbers, mean } from "./stats.js?v=ccb688fcc4";

export const MAX_DEGREE = 12;

function checkPairs(xs, ys, min) {
  checkNumbers(xs, min);
  checkNumbers(ys, min);
  if (xs.length !== ys.length) throw new DataError("length-mismatch");
}

/**
 * Pearson's correlation coefficient r. Needs at least two points and variation in both x and y:
 * with all x equal or all y equal, r is not defined ("zero-variance").
 */
export function pearson(xs, ys) {
  checkPairs(xs, ys, 2);
  const mx = mean(xs);
  const my = mean(ys);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < xs.length; i += 1) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  if (sxx === 0 || syy === 0) throw new DataError("zero-variance");
  return Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
}

/**
 * The least-squares line y = intercept + slope·x. Needs two points and variation in x. When all y
 * are equal the line is flat and fits exactly, but r and R² are not defined: they are null.
 */
export function linearFit(xs, ys) {
  checkPairs(xs, ys, 2);
  const mx = mean(xs);
  const my = mean(ys);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < xs.length; i += 1) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  if (sxx === 0) throw new DataError("zero-variance", "x");
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const residuals = xs.map((x, i) => ys[i] - (intercept + slope * x));
  const ssRes = residuals.reduce((total, e) => total + e * e, 0);
  const r = syy === 0 ? null : Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
  const r2 = syy === 0 ? null : 1 - ssRes / syy;
  return { n: xs.length, slope, intercept, r, r2, residuals, ssRes, predict: (x) => intercept + slope * x };
}

/**
 * Least-squares polynomial of the given degree (0 … MAX_DEGREE). Needs at least degree + 1 points
 * and at least degree + 1 different x values. x is first mapped to [−1, 1] and the system is
 * solved by Householder QR, which stays accurate where the textbook normal equations do not.
 * Returns { degree, predict(x) }.
 */
export function polyFit(xs, ys, degree) {
  if (!Number.isInteger(degree) || degree < 0 || degree > MAX_DEGREE) throw new DataError("bad-degree");
  checkPairs(xs, ys, degree + 1);
  if (new Set(xs).size < degree + 1) throw new DataError("too-few", String(degree + 1));
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  const half = (hi - lo) / 2 || 1;
  const mid = (hi + lo) / 2;
  const scale = (x) => (x - mid) / half;
  const n = xs.length;
  const m = degree + 1;
  // Vandermonde matrix in the scaled variable, with y as an extra column.
  const a = xs.map((x, i) => {
    const t = scale(x);
    const row = new Array(m + 1);
    let power = 1;
    for (let j = 0; j < m; j += 1) {
      row[j] = power;
      power *= t;
    }
    row[m] = ys[i];
    return row;
  });
  for (let k = 0; k < m; k += 1) {
    let norm = 0;
    for (let i = k; i < n; i += 1) norm += a[i][k] * a[i][k];
    norm = Math.sqrt(norm);
    if (norm < 1e-12) throw new DataError("singular");
    const alpha = a[k][k] > 0 ? -norm : norm;
    const v = new Array(n).fill(0);
    v[k] = a[k][k] - alpha;
    for (let i = k + 1; i < n; i += 1) v[i] = a[i][k];
    let vv = 0;
    for (let i = k; i < n; i += 1) vv += v[i] * v[i];
    if (vv === 0) continue;
    for (let j = k; j <= m; j += 1) {
      let dot = 0;
      for (let i = k; i < n; i += 1) dot += v[i] * a[i][j];
      const f = (2 * dot) / vv;
      for (let i = k; i < n; i += 1) a[i][j] -= f * v[i];
    }
  }
  const coef = new Array(m).fill(0);
  for (let k = m - 1; k >= 0; k -= 1) {
    let value = a[k][m];
    for (let j = k + 1; j < m; j += 1) value -= a[k][j] * coef[j];
    if (Math.abs(a[k][k]) < 1e-12) throw new DataError("singular");
    coef[k] = value / a[k][k];
  }
  if (coef.some((c) => !Number.isFinite(c))) throw new DataError("singular");
  const predict = (x) => {
    const t = scale(x);
    let value = 0;
    for (let j = m - 1; j >= 0; j -= 1) value = value * t + coef[j];
    return value;
  };
  return { degree, predict };
}

/** Mean squared error of predict(x) against y. */
export function meanSquaredError(predict, xs, ys) {
  checkPairs(xs, ys, 1);
  let total = 0;
  for (let i = 0; i < xs.length; i += 1) total += (ys[i] - predict(xs[i])) ** 2;
  const value = total / xs.length;
  if (!Number.isFinite(value)) throw new DataError("not-finite");
  return value;
}
