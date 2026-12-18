// A small seeded random number generator (mulberry32), so every demo is reproducible: the same
// seed always gives the same data set, the same initial weights and the same samples.
import { InputError } from "./check.js?v=3b202b7b35";

export const MIN_SEED = 1;
export const MAX_SEED = 999_999;

/** Reads a seed from untrusted input: an integer in [MIN_SEED, MAX_SEED], otherwise null. */
export function parseSeed(raw) {
  const text = typeof raw === "number" ? String(raw) : raw;
  if (typeof text !== "string" || !/^[0-9]{1,6}$/.test(text)) return null;
  const n = Number(text);
  return n >= MIN_SEED && n <= MAX_SEED ? n : null;
}

/** Returns { next, normal, int }: next() is uniform in [0, 1). */
export function makeRng(seed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new InputError("bad-seed", String(seed));
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // Standard normal by the Box–Muller transform (1 - u keeps the logarithm finite).
  const normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
  const int = (n) => Math.floor(next() * n);
  return { next, normal, int };
}
