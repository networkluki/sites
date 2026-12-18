// The normal distribution: density, cumulative probability and the error function. Pure.
import { DataError } from "./stats.js?v=ccb688fcc4";

const finite = (...xs) => {
  for (const x of xs) if (typeof x !== "number" || !Number.isFinite(x)) throw new DataError("not-finite");
};

/**
 * The error function. Uses the series erf(x) = 2/√π · e^(−x²) · Σ 2ⁿ x^(2n+1) / (1·3·5···(2n+1)),
 * whose terms are all positive, so nothing cancels. Beyond |x| = 6 the result is ±1 to within
 * 2·10⁻¹⁷. Absolute error below 1e-14 (checked against SciPy by the unit tests).
 */
export function erf(x) {
  finite(x);
  const a = Math.abs(x);
  if (a >= 6) return Math.sign(x);
  let term = a;
  let total = a;
  for (let n = 1; n < 200; n += 1) {
    term *= (2 * a * a) / (2 * n + 1);
    total += term;
    if (term < total * 1e-17) break;
  }
  const value = (2 / Math.sqrt(Math.PI)) * Math.exp(-a * a) * total;
  return Math.sign(x) * Math.min(1, value);
}

/** Density of the normal distribution with mean mu and standard deviation sigma (> 0). */
export function normalPdf(x, mu = 0, sigma = 1) {
  finite(x, mu, sigma);
  if (sigma <= 0) throw new DataError("bad-sigma");
  const z = (x - mu) / sigma;
  return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI));
}

/** P(X ≤ x) for the normal distribution with mean mu and standard deviation sigma (> 0). */
export function normalCdf(x, mu = 0, sigma = 1) {
  finite(x, mu, sigma);
  if (sigma <= 0) throw new DataError("bad-sigma");
  return 0.5 * (1 + erf((x - mu) / (sigma * Math.SQRT2)));
}

/** The share of a normal distribution within k standard deviations of the mean (k ≥ 0). */
export function withinSd(k) {
  finite(k);
  if (k < 0) throw new DataError("bad-range");
  return erf(k / Math.SQRT2);
}
