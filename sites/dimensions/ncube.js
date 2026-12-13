// Pure geometry of n-cubes (hypercubes) for n = 0..5. No DOM access.
//
// Vertices sit at (±1, …, ±1). Vertex i has coordinate j = +1 when bit j of i is set
// and −1 otherwise, so the vertices of the (n−1)-cube are exactly the first half of the
// n-cube's vertices: the "original" copy before the jump along the new axis n−1.

export const MAX_DIM = 5;
export const AXES = ["X", "Y", "Z", "W", "V"];
export const SHAPE_NAMES = ["Point", "Line segment", "Square", "Cube", "Tesseract", "Penteract"];
// Names of k-dimensional faces, used as column headings: a 2-face is a square, and so on.
export const FACE_NAMES = ["Vertices", "Edges", "Squares", "Cubes", "Tesseracts", "Penteracts"];

export function isDim(n) {
  return Number.isInteger(n) && n >= 0 && n <= MAX_DIM;
}

function assertDim(n) {
  if (!isDim(n)) throw new RangeError(`dimension must be an integer from 0 to ${MAX_DIM}`);
}

/** Binomial coefficient C(n, k) for small non-negative integers; 0 outside 0 ≤ k ≤ n. */
export function binomial(n, k) {
  if (!Number.isInteger(n) || !Number.isInteger(k) || n < 0 || k < 0 || k > n) return 0;
  let result = 1;
  for (let i = 1; i <= k; i += 1) result = (result * (n - k + i)) / i;
  return Math.round(result);
}

/** Number of k-dimensional faces of the n-cube: 2^(n−k) · C(n, k). */
export function faceCount(n, k) {
  if (!Number.isInteger(n) || n < 0 || !Number.isInteger(k) || k < 0 || k > n) return 0;
  return 2 ** (n - k) * binomial(n, k);
}

/** [f0, f1, …, fn]: vertices, edges, squares, … and finally the n-cube itself (fn = 1). */
export function elementCounts(n) {
  assertDim(n);
  return Array.from({ length: n + 1 }, (_, k) => faceCount(n, k));
}

/** Alternating sum f0 − f1 + f2 − … ± fn, which equals (2 − 1)^n = 1 for every n. */
export function alternatingSum(n) {
  return elementCounts(n).reduce((sum, f, k) => sum + (k % 2 === 0 ? f : -f), 0);
}

/** Sum of all face counts, which equals (2 + 1)^n = 3^n. */
export function totalElements(n) {
  return elementCounts(n).reduce((sum, f) => sum + f, 0);
}

export function cubeVertices(n) {
  assertDim(n);
  const vertices = [];
  for (let i = 0; i < 2 ** n; i += 1) {
    const v = [];
    for (let j = 0; j < n; j += 1) v.push((i >> j) & 1 ? 1 : -1);
    vertices.push(v);
  }
  return vertices;
}

/** Edges join vertices that differ in exactly one coordinate; `axis` is that coordinate. */
export function cubeEdges(n) {
  assertDim(n);
  const edges = [];
  for (let i = 0; i < 2 ** n; i += 1) {
    for (let axis = 0; axis < n; axis += 1) {
      if (!((i >> axis) & 1)) edges.push({ a: i, b: i | (1 << axis), axis });
    }
  }
  return edges;
}

function subsets(n, k) {
  const out = [];
  const pick = (start, chosen) => {
    if (chosen.length === k) {
      out.push(chosen.slice());
      return;
    }
    for (let i = start; i < n; i += 1) {
      chosen.push(i);
      pick(i + 1, chosen);
      chosen.pop();
    }
  };
  pick(0, []);
  return out;
}

/**
 * All k-faces of the n-cube. A k-face lets k chosen axes vary freely and fixes every other
 * coordinate to −1 or +1. Each face lists its 2^k vertex indices and its free axes.
 */
export function cubeFaces(n, k) {
  assertDim(n);
  if (!Number.isInteger(k) || k < 0 || k > n) return [];
  const faces = [];
  for (const free of subsets(n, k)) {
    const fixed = [];
    for (let j = 0; j < n; j += 1) if (!free.includes(j)) fixed.push(j);
    for (let signs = 0; signs < 2 ** fixed.length; signs += 1) {
      let base = 0;
      fixed.forEach((axis, idx) => {
        if ((signs >> idx) & 1) base |= 1 << axis;
      });
      const vertices = [];
      for (let m = 0; m < 2 ** k; m += 1) {
        let v = base;
        free.forEach((axis, idx) => {
          if ((m >> idx) & 1) v |= 1 << axis;
        });
        vertices.push(v);
      }
      faces.push({ axes: free, vertices });
    }
  }
  return faces;
}

/** Square faces with their four vertices in cyclic order, ready to fill as polygons. */
export function squareFaces(n) {
  return cubeFaces(n, 2).map(({ axes: [i, j], vertices: [v0] }) => ({
    axes: [i, j],
    cycle: [v0, v0 | (1 << i), v0 | (1 << i) | (1 << j), v0 | (1 << j)],
  }));
}

/**
 * What one jump from (n−1) to n does to the counts: every k-face is copied, and every
 * (k−1)-face of the original sweeps out one new k-face: f_k(n) = 2·f_k(n−1) + f_(k−1)(n−1).
 */
export function jumpCounts(n) {
  assertDim(n);
  if (n === 0) return null;
  const before = elementCounts(n - 1);
  return elementCounts(n).map((total, k) => {
    const copied = k <= n - 1 ? 2 * before[k] : 0;
    const swept = k >= 1 ? before[k - 1] : 0;
    return { k, copied, swept, total };
  });
}

/**
 * Cross-section of the unit cube [0, 1]^n by the hyperplane x1 + … + xn = s ("corner
 * first"): the distinct corner points of the slice, as coordinate arrays.
 */
export function diagonalSlice(n, s) {
  assertDim(n);
  if (n === 0 || !Number.isFinite(s)) return [];
  const seen = new Map();
  for (const { a, axis } of cubeEdges(n)) {
    const start = [];
    let sum = 0;
    for (let j = 0; j < n; j += 1) {
      const c = (a >> j) & 1;
      start.push(c);
      sum += c;
    }
    const t = s - sum;
    if (t < -1e-9 || t > 1 + 1e-9) continue;
    const point = start.slice();
    point[axis] += Math.min(1, Math.max(0, t));
    const key = point.map((x) => x.toFixed(6)).join(",");
    if (!seen.has(key)) seen.set(key, point);
  }
  return [...seen.values()];
}
