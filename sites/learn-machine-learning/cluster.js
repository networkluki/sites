// Unsupervised learning: k-means (Lloyd's algorithm, one visible step at a time) and PCA in 2D.
import { checkInt, checkPoints, fail } from "./check.js?v=e2ef7af342";
import { makeRng } from "./rng.js?v=e2ef7af342";

export const MAX_CLUSTERS = 8;
export const MAX_KMEANS_ITERATIONS = 100;

const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

/** k different data points picked with the seeded generator: the starting centroids. */
export function initCentroids(X, k, seed) {
  checkPoints(X, 2);
  checkInt(k, 1, Math.min(MAX_CLUSTERS, X.length), "bad-k");
  const rng = makeRng(seed);
  const picked = [];
  let guard = 0;
  while (picked.length < k && guard < 10000) {
    const i = rng.int(X.length);
    guard += 1;
    if (!picked.includes(i) && !picked.some((j) => X[j][0] === X[i][0] && X[j][1] === X[i][1])) picked.push(i);
  }
  if (picked.length < k) fail("bad-k");
  return picked.map((i) => [...X[i]]);
}

/** Assignment step: every point gets the index of its nearest centroid (the lowest on ties). */
export function assignClusters(X, centroids) {
  checkPoints(X, 2);
  checkPoints(centroids, 2);
  return X.map((p) => {
    let best = 0;
    for (let c = 1; c < centroids.length; c += 1) if (dist2(p, centroids[c]) < dist2(p, centroids[best])) best = c;
    return best;
  });
}

/** Update step: every centroid moves to the mean of its points; an empty cluster stays put. */
export function updateCentroids(X, labels, centroids) {
  const sums = centroids.map(() => [0, 0, 0]);
  X.forEach((p, i) => {
    const s = sums[labels[i]];
    if (!s) fail("bad-labels");
    s[0] += p[0];
    s[1] += p[1];
    s[2] += 1;
  });
  return sums.map((s, c) => (s[2] === 0 ? [...centroids[c]] : [s[0] / s[2], s[1] / s[2]]));
}

/** Inertia: the sum of squared distances from every point to its centroid. */
export function inertia(X, labels, centroids) {
  return X.reduce((sum, p, i) => sum + dist2(p, centroids[labels[i]]), 0);
}

/** Runs assign/update until no label changes or the iteration cap is reached. */
export function kmeansRun(X, start, maxIterations = MAX_KMEANS_ITERATIONS) {
  checkInt(maxIterations, 1, MAX_KMEANS_ITERATIONS, "bad-steps");
  let centroids = start.map((c) => [...c]);
  let labels = assignClusters(X, centroids);
  let iterations = 0;
  let converged = false;
  while (iterations < maxIterations) {
    iterations += 1;
    centroids = updateCentroids(X, labels, centroids);
    const next = assignClusters(X, centroids);
    const same = next.every((v, i) => v === labels[i]);
    labels = next;
    if (same) {
      converged = true;
      break;
    }
  }
  return { centroids, labels, iterations, converged, inertia: inertia(X, labels, centroids) };
}

/** Final inertia for k = 1…maxK from seeded starts: the numbers behind the elbow plot. */
export function elbow(X, maxK, seed) {
  checkInt(maxK, 1, MAX_CLUSTERS, "bad-k");
  const out = [];
  for (let k = 1; k <= maxK; k += 1) out.push({ k, inertia: kmeansRun(X, initCentroids(X, k, seed)).inertia });
  return out;
}

/**
 * PCA of 2D points in closed form: the sample covariance matrix (divide by n − 1), its two
 * eigenvalues and the unit eigenvector of the larger one (the principal axis, pointing right, or
 * up when vertical). ratio = share of the total variance along that axis.
 */
export function pca2(X) {
  checkPoints(X, 2);
  const n = X.length;
  if (n < 2) fail("too-few");
  const mean = [0, 0];
  for (const p of X) {
    mean[0] += p[0] / n;
    mean[1] += p[1] / n;
  }
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const p of X) {
    sxx += (p[0] - mean[0]) ** 2 / (n - 1);
    sxy += ((p[0] - mean[0]) * (p[1] - mean[1])) / (n - 1);
    syy += (p[1] - mean[1]) ** 2 / (n - 1);
  }
  if (!(sxx + syy > 0)) fail("zero-variance");
  const half = (sxx + syy) / 2;
  const root = Math.sqrt(((sxx - syy) / 2) ** 2 + sxy * sxy);
  const values = [half + root, half - root];
  let axis;
  if (sxy !== 0) axis = [values[0] - syy, sxy];
  else axis = sxx >= syy ? [1, 0] : [0, 1];
  const length = Math.hypot(axis[0], axis[1]);
  axis = [axis[0] / length, axis[1] / length];
  if (axis[0] < 0 || (axis[0] === 0 && axis[1] < 0)) axis = [-axis[0], -axis[1]];
  return {
    mean,
    covariance: [sxx, sxy, syy],
    values,
    axis,
    angle: (Math.atan2(axis[1], axis[0]) * 180) / Math.PI,
    ratio: values[0] / (values[0] + values[1]),
  };
}

/** Rotates points by `degrees` around a centre (used by the PCA demo). */
export function rotatePoints(X, degrees, centre = [0, 0]) {
  checkPoints(X, 2);
  if (typeof degrees !== "number" || !Number.isFinite(degrees)) fail("not-finite");
  const a = (degrees * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return X.map(([x, y]) => [
    centre[0] + (x - centre[0]) * c - (y - centre[1]) * s,
    centre[1] + (x - centre[0]) * s + (y - centre[1]) * c,
  ]);
}
