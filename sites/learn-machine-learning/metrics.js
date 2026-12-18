// Evaluation: confusion matrix, precision/recall/F1, ROC and AUC, regression metrics, k-fold.
import { checkFinite, checkInt, checkLabels, checkVector, fail } from "./check.js?v=e2ef7af342";

/** Counts at a threshold: a score ≥ threshold is predicted positive (class 1). */
export function confusion(scores, labels, threshold) {
  checkVector(scores);
  checkLabels(labels, scores.length);
  checkFinite(threshold, "bad-threshold");
  const m = { tp: 0, fp: 0, tn: 0, fn: 0 };
  for (let i = 0; i < scores.length; i += 1) {
    const predicted = scores[i] >= threshold ? 1 : 0;
    if (predicted === 1) m[labels[i] === 1 ? "tp" : "fp"] += 1;
    else m[labels[i] === 1 ? "fn" : "tn"] += 1;
  }
  return m;
}

const ratio = (a, b) => (b === 0 ? null : a / b);

/**
 * Metrics from a confusion matrix. A ratio whose denominator is 0 is null ("undefined"), never
 * NaN: precision with no positive predictions, recall with no actual positives, and so on.
 */
export function classMetrics({ tp, fp, tn, fn }) {
  for (const v of [tp, fp, tn, fn]) if (!Number.isInteger(v) || v < 0) fail("bad-counts");
  const total = tp + fp + tn + fn;
  if (total === 0) fail("empty");
  const precision = ratio(tp, tp + fp);
  const recall = ratio(tp, tp + fn);
  const f1 = 2 * tp + fp + fn === 0 ? null : (2 * tp) / (2 * tp + fp + fn);
  return {
    accuracy: (tp + tn) / total,
    precision,
    recall,
    f1,
    fpr: ratio(fp, fp + tn),
    specificity: ratio(tn, fp + tn),
  };
}

/**
 * ROC curve: one point per distinct score (highest first), starting at (0, 0) with threshold
 * +Infinity and ending at (1, 1). Needs both classes.
 */
export function rocCurve(scores, labels) {
  checkVector(scores);
  checkLabels(labels, scores.length);
  const positives = labels.reduce((s, v) => s + v, 0);
  const negatives = labels.length - positives;
  if (positives === 0 || negatives === 0) fail("one-class");
  const thresholds = [...new Set(scores)].sort((a, b) => b - a);
  const points = [{ threshold: Infinity, fpr: 0, tpr: 0 }];
  for (const t of thresholds) {
    const m = confusion(scores, labels, t);
    points.push({ threshold: t, fpr: m.fp / negatives, tpr: m.tp / positives });
  }
  return points;
}

/** Area under the ROC curve by the trapezoid rule. */
export function auc(points) {
  if (!Array.isArray(points) || points.length < 2) fail("empty");
  let area = 0;
  for (let i = 1; i < points.length; i += 1) {
    area += ((points[i].fpr - points[i - 1].fpr) * (points[i].tpr + points[i - 1].tpr)) / 2;
  }
  return area;
}

/** Share of predictions that equal the true label. */
export function accuracy(truth, predicted) {
  if (!Array.isArray(truth) || !Array.isArray(predicted) || truth.length === 0) fail("empty");
  if (truth.length !== predicted.length) fail("bad-shape");
  let hits = 0;
  for (let i = 0; i < truth.length; i += 1) if (truth[i] === predicted[i]) hits += 1;
  return hits / truth.length;
}

/** MAE, MSE, RMSE and R² for predicted against true values. R² needs y that is not constant. */
export function regressionMetrics(truth, predicted) {
  checkVector(truth);
  checkVector(predicted);
  if (truth.length !== predicted.length) fail("bad-shape");
  const n = truth.length;
  const mean = truth.reduce((a, b) => a + b, 0) / n;
  let abs = 0;
  let sq = 0;
  let total = 0;
  for (let i = 0; i < n; i += 1) {
    abs += Math.abs(truth[i] - predicted[i]);
    sq += (truth[i] - predicted[i]) ** 2;
    total += (truth[i] - mean) ** 2;
  }
  if (!(total > 0)) fail("zero-variance");
  return { mae: abs / n, mse: sq / n, rmse: Math.sqrt(sq / n), r2: 1 - sq / total };
}

/**
 * k-fold split without shuffling: n indices in k contiguous folds; the first n mod k folds get
 * one extra (the same rule as scikit-learn's KFold). Returns [{ test, train }, …].
 */
export function kFold(n, k) {
  checkInt(n, 2, 100000, "bad-n");
  checkInt(k, 2, n, "bad-k");
  const folds = [];
  const base = Math.floor(n / k);
  const extra = n % k;
  let start = 0;
  for (let f = 0; f < k; f += 1) {
    const size = base + (f < extra ? 1 : 0);
    const test = [];
    const train = [];
    for (let i = 0; i < n; i += 1) (i >= start && i < start + size ? test : train).push(i);
    folds.push({ test, train });
    start += size;
  }
  return folds;
}
