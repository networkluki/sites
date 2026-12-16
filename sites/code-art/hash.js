// Hashing and seeded randomness. Pure and synchronous, so the same input gives the same
// numbers in every browser and in Node (the unit tests run there).

/** FNV-1a, 32 bits, over both bytes of every UTF-16 code unit of a string. */
export function fnv1a32(text, basis = 0x811c9dc5) {
  let h = basis >>> 0;
  const s = typeof text === "string" ? text : "";
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h ^= c & 0xff;
    h = Math.imul(h, 0x01000193);
    h ^= c >>> 8;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Mixes two 32-bit integers into a well-spread 32-bit integer (murmur3 finaliser). */
export function mix32(a, b) {
  let h = ((a >>> 0) ^ Math.imul(b >>> 0, 0x9e3779b1)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Eight lower-case hex digits. */
export const hex8 = (n) => (n >>> 0).toString(16).padStart(8, "0");

/** mulberry32: a small, fast PRNG; returns numbers in [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A seeded random source with the helpers the art needs. */
export function createRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    /** A number in [min, max). */
    range: (min, max) => min + (max - min) * next(),
    /** An integer in [min, max], both included. */
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    /** -1 or 1. */
    sign: () => (next() < 0.5 ? -1 : 1),
    /** Roughly normal, mean 0, standard deviation about 1 (sum of three uniforms). */
    gauss: () => (next() + next() + next() - 1.5) * 2,
  };
}

/** Value noise in [0, 1) on an integer lattice, smoothly interpolated. Pure. */
export function valueNoise(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const corner = (cx, cy) => mix32(mix32(cx | 0, cy | 0), seed) / 4294967296;
  const a = corner(ix, iy);
  const b = corner(ix + 1, iy);
  const c = corner(ix, iy + 1);
  const d = corner(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
