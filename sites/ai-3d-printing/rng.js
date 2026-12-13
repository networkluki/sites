// Small deterministic random helpers shared by the toy simulations, so tests can replay a run.

/** mulberry32: a tiny seeded PRNG returning floats in [0, 1). */
export function makeRng(seed = 1) {
  let a = (Number(seed) >>> 0) || 1;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal sample (Box–Muller) from a uniform generator. */
export function gaussian(rng) {
  let u = 0;
  while (u <= Number.EPSILON) u = rng();
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Stateless hash of a few integers to a float in [0, 1): stable per-pixel randomness. */
export function hash01(...ints) {
  let h = 2166136261 >>> 0;
  for (const n of ints) {
    h ^= (n | 0) >>> 0;
    h = Math.imul(h, 16777619) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995) >>> 0;
    h ^= h >>> 15;
  }
  return (h >>> 0) / 4294967296;
}

export function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

/** Clamp to [min, max] and snap to the step grid that starts at min. Non-numbers give `fallback`. */
export function clampStep(value, min, max, step, fallback = min) {
  const n = typeof value === "string" && value.trim() === "" ? Number.NaN : Number(value);
  if (!Number.isFinite(n)) return fallback;
  const snapped = min + Math.round((Math.min(max, Math.max(min, n)) - min) / step) * step;
  // Remove floating-point dust such as 0.30000000000000004.
  return Math.min(max, Number(snapped.toFixed(6)));
}
