// Small dense linear algebra for rotations in up to five dimensions. No DOM access.
//
// A rotation in n dimensions turns one plane spanned by two axes and leaves every other
// direction alone (in 4D and up, a whole plane stays fixed, not just an axis).

import { AXES, MAX_DIM } from "./ncube.js";

/** Every coordinate plane (i < j) of 5D space, in a fixed order: XY, XZ, XW, XV, YZ, … */
export const PLANES = (() => {
  const planes = [];
  for (let i = 0; i < MAX_DIM; i += 1) {
    for (let j = i + 1; j < MAX_DIM; j += 1) planes.push({ i, j, key: AXES[i] + AXES[j] });
  }
  return planes;
})();

/** Planes of rotation that exist in n dimensions: n·(n−1)/2 of them. */
export function planesFor(n) {
  return PLANES.filter((p) => p.j < n);
}

export function planeByKey(key) {
  return PLANES.find((p) => p.key === key) ?? null;
}

export function identity(n) {
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => (r === c ? 1 : 0)));
}

/**
 * Rotation by `angle` radians in the plane of axes i and j: e_i turns towards e_j,
 * so R·e_i = cos(angle)·e_i + sin(angle)·e_j.
 */
export function planeRotation(n, i, j, angle) {
  if (!Number.isInteger(i) || !Number.isInteger(j) || i < 0 || j < 0 || i >= n || j >= n || i === j) {
    throw new RangeError("plane axes must be two different axes inside the space");
  }
  const m = identity(n);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  m[i][i] = c;
  m[j][j] = c;
  m[j][i] = s;
  m[i][j] = -s;
  return m;
}

export function multiply(a, b) {
  const rows = a.length;
  const inner = b.length;
  const cols = b[0]?.length ?? 0;
  const out = Array.from({ length: rows }, () => new Array(cols).fill(0));
  for (let r = 0; r < rows; r += 1) {
    for (let k = 0; k < inner; k += 1) {
      const v = a[r][k];
      if (v === 0) continue;
      for (let c = 0; c < cols; c += 1) out[r][c] += v * b[k][c];
    }
  }
  return out;
}

export function transpose(m) {
  return m[0] ? m[0].map((_, c) => m.map((row) => row[c])) : [];
}

export function apply(m, v) {
  return m.map((row) => row.reduce((sum, x, k) => sum + x * v[k], 0));
}

/** Determinant by Gaussian elimination with partial pivoting. */
export function determinant(m) {
  const n = m.length;
  if (n === 0) return 1;
  const a = m.map((row) => row.slice());
  let det = 1;
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < n; r += 1) if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) pivot = r;
    if (Math.abs(a[pivot][col]) < 1e-12) return 0;
    if (pivot !== col) {
      [a[pivot], a[col]] = [a[col], a[pivot]];
      det = -det;
    }
    det *= a[col][col];
    for (let r = col + 1; r < n; r += 1) {
      const f = a[r][col] / a[col][col];
      for (let c = col; c < n; c += 1) a[r][c] -= f * a[col][c];
    }
  }
  return det;
}

/** True when MᵀM = I within `eps` (columns are orthonormal). */
export function isOrthogonal(m, eps = 1e-9) {
  const p = multiply(transpose(m), m);
  return p.every((row, r) => row.every((x, c) => Math.abs(x - (r === c ? 1 : 0)) <= eps));
}

/**
 * Combined rotation for an n-dimensional shape from per-plane angles in radians,
 * e.g. { XY: 0.3, XW: 1.1 }. Planes that do not exist in n dimensions are ignored.
 */
export function rotationMatrix(n, angles = {}) {
  let m = identity(n);
  for (const { i, j, key } of planesFor(n)) {
    const angle = Number(angles[key]);
    if (!Number.isFinite(angle) || angle === 0) continue;
    m = multiply(planeRotation(n, i, j, angle), m);
  }
  return m;
}
