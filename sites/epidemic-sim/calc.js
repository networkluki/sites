// The sums behind the calculators. Pure; every input is checked, and an impossible one gives null.
import { doublingTime, finalSize, growthRate, threshold } from "./seir.js?v=337c859c29";

const between = (v, min, max) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

/** Growth: start × 2^(days / doubling). */
export function grow({ start, doubling, days }) {
  if (!between(start, 1, 1e6) || !between(doubling, 0.5, 100) || !between(days, 0, 365)) return null;
  return { end: start * 2 ** (days / doubling), doublings: days / doubling, daily: 2 ** (1 / doubling) - 1 };
}
/** Bayes: what a test result means. All inputs are shares (0–1). */
export function testResult({ prevalence, sensitivity, specificity }, people = 10000) {
  if (![prevalence, sensitivity, specificity].every((v) => between(v, 0, 1))) return null;
  const ill = people * prevalence;
  const well = people - ill;
  const tp = ill * sensitivity;
  const fn = ill - tp;
  const tn = well * specificity;
  const fp = well - tn;
  return { people, ill, well, tp, fn, tn, fp, ppv: tp + fp > 0 ? tp / (tp + fp) : null, npv: tn + fn > 0 ? tn / (tn + fn) : null };
}
/** From R0, vaccination and durations: threshold, coverage needed, Re, final size, growth and doubling. */
export function outbreak({ r0, coverage, efficacy, incubation, infectious }) {
  if (!between(r0, 0.1, 20) || !between(coverage, 0, 1) || !between(efficacy, 0, 1) || !between(incubation, 0.5, 30) || !between(infectious, 0.5, 30)) return null;
  const immune = coverage * efficacy;
  const re = r0 * (1 - immune);
  const limit = threshold(r0);
  const rate = growthRate(re, incubation, infectious);
  return { re, limit, need: limit === 0 ? 0 : efficacy >= limit ? limit / efficacy : null, final: finalSize(r0, 1 - immune, 0), rate, doubling: doublingTime(rate) };
}
