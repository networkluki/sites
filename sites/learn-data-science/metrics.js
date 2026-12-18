// Classification metrics from scores and a threshold. Pure.
//
// A case is predicted positive when its score is at least the threshold. Precision, recall and F1
// are null when they are not defined (a division by zero), never NaN.
import { DataError } from "./stats.js?v=ccb688fcc4";

/** Counts true/false positives/negatives. labels are 1 (positive) or 0 (negative). */
export function confusion(scores, labels, threshold) {
  if (!Array.isArray(scores) || !Array.isArray(labels) || scores.length === 0) throw new DataError("empty");
  if (scores.length !== labels.length) throw new DataError("length-mismatch");
  if (typeof threshold !== "number" || !Number.isFinite(threshold)) throw new DataError("not-finite");
  const m = { tp: 0, fp: 0, tn: 0, fn: 0 };
  scores.forEach((score, i) => {
    if (typeof score !== "number" || !Number.isFinite(score)) throw new DataError("not-finite");
    if (labels[i] !== 0 && labels[i] !== 1) throw new DataError("bad-label");
    const predicted = score >= threshold;
    if (predicted && labels[i] === 1) m.tp += 1;
    else if (predicted) m.fp += 1;
    else if (labels[i] === 1) m.fn += 1;
    else m.tn += 1;
  });
  return m;
}

const ratio = (a, b) => (b === 0 ? null : a / b);

/** accuracy, precision, recall and F1 from a confusion matrix of non-negative whole numbers. */
export function metrics({ tp, fp, tn, fn }) {
  for (const v of [tp, fp, tn, fn]) if (!Number.isInteger(v) || v < 0) throw new DataError("bad-count");
  const total = tp + fp + tn + fn;
  if (total === 0) throw new DataError("empty");
  return {
    total,
    accuracy: (tp + tn) / total,
    precision: ratio(tp, tp + fp),
    recall: ratio(tp, tp + fn),
    f1: ratio(2 * tp, 2 * tp + fp + fn),
  };
}
