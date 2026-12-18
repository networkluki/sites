// k-means clustering (Lloyd's algorithm) in two dimensions, one step at a time. Pure.
//
// A full iteration is: assign every point to its nearest centroid, then move every centroid to the
// mean of its points. A centroid that gets no points stays where it is. Ties go to the centroid
// with the lowest number. The algorithm has converged when an assignment step changes no label.
import { DataError } from "./stats.js?v=ccb688fcc4";

export const MAX_K = 6;
export const MAX_ITERATIONS = 50;

function checkPoints(points, min = 1) {
  if (!Array.isArray(points) || points.length === 0) throw new DataError("empty");
  for (const p of points) {
    if (!Array.isArray(p) || p.length !== 2 || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) throw new DataError("not-finite");
  }
  if (points.length < min) throw new DataError("too-few", String(min));
  return points;
}

const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

/** k different points picked with the seeded generator as starting centroids. */
export function initCentroids(points, k, rng) {
  if (!Number.isInteger(k) || k < 1 || k > MAX_K) throw new DataError("bad-k");
  checkPoints(points, k);
  const pool = points.map((_, i) => i);
  const picked = [];
  const seen = new Set();
  while (picked.length < k && pool.length > 0) {
    const [index] = pool.splice(rng.int(pool.length), 1);
    const key = `${points[index][0]},${points[index][1]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push([...points[index]]);
  }
  if (picked.length < k) throw new DataError("too-few", String(k));
  return picked;
}

/** The index of the nearest centroid for every point. */
export function assign(points, centroids) {
  checkPoints(points);
  checkPoints(centroids);
  return points.map((p) => {
    let best = 0;
    let bestDistance = Infinity;
    centroids.forEach((c, i) => {
      const d = dist2(p, c);
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    });
    return best;
  });
}

/** Moves every centroid to the mean of its points; a centroid without points is kept. */
export function update(points, labels, centroids) {
  checkPoints(points);
  checkPoints(centroids);
  if (!Array.isArray(labels) || labels.length !== points.length) throw new DataError("length-mismatch");
  const sums = centroids.map(() => [0, 0, 0]);
  points.forEach((p, i) => {
    const s = sums[labels[i]];
    if (!s) throw new DataError("bad-label");
    s[0] += p[0];
    s[1] += p[1];
    s[2] += 1;
  });
  return centroids.map((c, i) => (sums[i][2] === 0 ? [...c] : [sums[i][0] / sums[i][2], sums[i][1] / sums[i][2]]));
}

/** Sum of squared distances from every point to its centroid (the quantity k-means reduces). */
export function inertia(points, labels, centroids) {
  checkPoints(points);
  let total = 0;
  points.forEach((p, i) => {
    const c = centroids[labels[i]];
    if (!c) throw new DataError("bad-label");
    total += dist2(p, c);
  });
  return total;
}

/**
 * Runs whole iterations until no label changes or maxIterations is reached. Returns the final
 * centroids and labels, the number of iterations used and whether it converged.
 */
export function run(points, startCentroids, maxIterations = MAX_ITERATIONS) {
  if (!Number.isInteger(maxIterations) || maxIterations < 1 || maxIterations > 1000) throw new DataError("bad-range");
  let centroids = checkPoints(startCentroids).map((c) => [...c]);
  let labels = null;
  let iterations = 0;
  let converged = false;
  while (iterations < maxIterations) {
    const next = assign(points, centroids);
    if (labels && next.every((label, i) => label === labels[i])) {
      converged = true;
      break;
    }
    labels = next;
    centroids = update(points, labels, centroids);
    iterations += 1;
  }
  return { centroids, labels, iterations, converged, inertia: inertia(points, labels, centroids) };
}
