// Feature scaling, logistic regression (trained by gradient descent) and k-nearest neighbours.
import { checkFinite, checkInt, checkLabels, checkPoints, fail } from "./check.js?v=e2ef7af342";

export const MAX_LOGISTIC_STEPS = 2000; // per call
export const MAX_K = 25;

/** Column means and population standard deviations (divide by n, as StandardScaler does). */
export function columnStats(X, dim = 2) {
  checkPoints(X, dim);
  const n = X.length;
  const mean = new Array(dim).fill(0);
  const std = new Array(dim).fill(0);
  const min = new Array(dim).fill(Infinity);
  const max = new Array(dim).fill(-Infinity);
  for (const row of X) {
    for (let j = 0; j < dim; j += 1) {
      mean[j] += row[j] / n;
      min[j] = Math.min(min[j], row[j]);
      max[j] = Math.max(max[j], row[j]);
    }
  }
  for (const row of X) for (let j = 0; j < dim; j += 1) std[j] += (row[j] - mean[j]) ** 2 / n;
  return { mean, std: std.map(Math.sqrt), min, max };
}

/**
 * Returns a function that scales one row. "standard": (x − mean) / std; "minmax":
 * (x − min) / (max − min); "none": unchanged. A constant column cannot be scaled (fails closed).
 */
export function makeScaler(X, method, dim = 2) {
  const stats = columnStats(X, dim);
  if (method === "none") return (row) => [...row];
  if (method === "standard") {
    if (stats.std.some((s) => !(s > 0))) fail("zero-variance");
    return (row) => row.map((v, j) => (v - stats.mean[j]) / stats.std[j]);
  }
  if (method === "minmax") {
    if (stats.max.some((m, j) => !(m > stats.min[j]))) fail("zero-variance");
    return (row) => row.map((v, j) => (v - stats.min[j]) / (stats.max[j] - stats.min[j]));
  }
  return fail("bad-method");
}

/**
 * k-nearest neighbours for one query point, Euclidean distance. Equal distances keep the order
 * of the data. A tied vote goes to class 0 (the lowest label, as in scikit-learn).
 */
export function knnPredict(X, y, query, k) {
  const dim = Array.isArray(query) ? query.length : 0;
  if (dim < 1) fail("bad-shape");
  checkPoints(X, dim);
  checkLabels(y, X.length);
  checkPoints([query], dim);
  checkInt(k, 1, Math.min(MAX_K, X.length), "bad-k");
  const order = X.map((row, index) => {
    let d = 0;
    for (let j = 0; j < dim; j += 1) d += (row[j] - query[j]) ** 2;
    return { index, distance: Math.sqrt(d) };
  }).sort((a, b) => a.distance - b.distance || a.index - b.index);
  const neighbours = order.slice(0, k);
  const votes = [0, 0];
  for (const nb of neighbours) votes[y[nb.index]] += 1;
  return { label: votes[1] > votes[0] ? 1 : 0, votes, neighbours, tie: votes[0] === votes[1] };
}

/** The logistic function 1 / (1 + e^−z), written so that large |z| cannot overflow. */
export function sigmoid(z) {
  if (z >= 0) return 1 / (1 + Math.exp(-z));
  const e = Math.exp(z);
  return e / (1 + e);
}

const CLIP = 1e-15;

/** Log loss (binary cross-entropy) of probabilities p against labels y, mean over the points. */
export function logLoss(labels, probabilities) {
  if (!Array.isArray(probabilities)) fail("empty");
  checkLabels(labels, probabilities.length);
  let sum = 0;
  for (let i = 0; i < labels.length; i += 1) {
    const p = Math.min(1 - CLIP, Math.max(CLIP, checkFinite(probabilities[i])));
    sum -= labels[i] === 1 ? Math.log(p) : Math.log(1 - p);
  }
  return sum / labels.length;
}

/** P(class 1) = sigmoid(w1·x1 + w2·x2 + b) for every row. */
export function logisticProba(X, model) {
  return X.map((row) => sigmoid(model.w[0] * row[0] + model.w[1] * row[1] + model.b));
}

/** Gradient of the mean log loss: (1/n)·Σ(p − y)·x for the weights and (1/n)·Σ(p − y) for b. */
export function logisticGradient(X, y, model) {
  checkPoints(X, 2);
  checkLabels(y, X.length);
  const p = logisticProba(X, model);
  const g = { w: [0, 0], b: 0 };
  for (let i = 0; i < X.length; i += 1) {
    const d = (p[i] - y[i]) / X.length;
    g.w[0] += d * X[i][0];
    g.w[1] += d * X[i][1];
    g.b += d;
  }
  return g;
}

/** Runs `steps` gradient descent steps (capped) and returns the new model. */
export function logisticTrain(X, y, model, rate, steps) {
  checkFinite(rate, "bad-rate");
  if (rate <= 0 || rate > 100) fail("bad-rate");
  checkInt(steps, 1, MAX_LOGISTIC_STEPS, "bad-steps");
  for (const v of [model?.w?.[0], model?.w?.[1], model?.b]) checkFinite(v);
  let current = { w: [model.w[0], model.w[1]], b: model.b };
  for (let s = 0; s < steps; s += 1) {
    const g = logisticGradient(X, y, current);
    current = { w: [current.w[0] - rate * g.w[0], current.w[1] - rate * g.w[1]], b: current.b - rate * g.b };
  }
  return current;
}

/** Loss and accuracy (threshold 0.5) of a logistic model. */
export function logisticScore(X, y, model) {
  const p = logisticProba(X, model);
  let hits = 0;
  for (let i = 0; i < y.length; i += 1) if ((p[i] >= 0.5 ? 1 : 0) === y[i]) hits += 1;
  return { loss: logLoss(y, p), accuracy: hits / y.length };
}

/**
 * The decision boundary w1·x1 + w2·x2 + b = 0 clipped to a box, as two points, or null when the
 * weights are zero or the line misses the box.
 */
export function boundarySegment(model, [x0, x1], [y0, y1]) {
  const [a, c] = model.w;
  const b = model.b;
  const hits = [];
  const push = (x, y) => {
    if (x >= x0 - 1e-9 && x <= x1 + 1e-9 && y >= y0 - 1e-9 && y <= y1 + 1e-9) hits.push([x + 0, y + 0]); // + 0 turns -0 into 0
  };
  if (c !== 0) {
    push(x0, -(a * x0 + b) / c);
    push(x1, -(a * x1 + b) / c);
  }
  if (a !== 0) {
    push(-(c * y0 + b) / a, y0);
    push(-(c * y1 + b) / a, y1);
  }
  if (hits.length < 2) return null;
  let best = [hits[0], hits[1]];
  let far = -1;
  for (const p of hits) {
    for (const q of hits) {
      const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
      if (d > far) {
        far = d;
        best = [p, q];
      }
    }
  }
  return far > 0 ? best : null;
}

/**
 * The best single threshold for one feature: predict class 1 when x > threshold. Tries every
 * midpoint between neighbouring different values; the highest accuracy wins (the lowest
 * threshold on ties).
 */
export function bestThreshold(x, y) {
  if (!Array.isArray(x) || x.length < 2) fail("too-few");
  checkPoints(x.map((v) => [v]), 1);
  checkLabels(y, x.length);
  const sorted = [...new Set(x)].sort((a, b) => a - b);
  if (sorted.length < 2) fail("zero-variance");
  let best = null;
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const threshold = (sorted[i] + sorted[i + 1]) / 2;
    const acc = thresholdAccuracy(x, y, threshold);
    if (best === null || acc > best.accuracy) best = { threshold, accuracy: acc };
  }
  return best;
}

/** Accuracy of the rule "class 1 when x > threshold". */
export function thresholdAccuracy(x, y, threshold) {
  checkFinite(threshold, "bad-threshold");
  let hits = 0;
  for (let i = 0; i < x.length; i += 1) if ((x[i] > threshold ? 1 : 0) === y[i]) hits += 1;
  return hits / x.length;
}
