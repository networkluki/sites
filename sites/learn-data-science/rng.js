// A small seeded random number generator, so that every demo is reproducible: the same seed gives
// the same numbers in every browser. Pure. Not for cryptography.
import { DataError } from "./stats.js?v=ccb688fcc4";

export const MIN_SEED = 1;
export const MAX_SEED = 9999;

export const isSeed = (seed) => Number.isInteger(seed) && seed >= MIN_SEED && seed <= MAX_SEED;

/** mulberry32: returns a function that gives the next number in [0, 1) with 32 bits of resolution. */
export function mulberry32(seed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new DataError("bad-seed");
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A generator with uniform, integer, exponential and normal draws. */
export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    /** Uniform in [low, high). */
    uniform: (low = 0, high = 1) => low + (high - low) * next(),
    /** An integer in 0 … n − 1. */
    int(n) {
      if (!Number.isInteger(n) || n < 1) throw new DataError("bad-range");
      return Math.floor(next() * n);
    },
    /** Exponential with the given mean: skewed to the right, mean = standard deviation. */
    exponential: (mean = 1) => -mean * Math.log(1 - next()),
    /** Normal by the Box–Muller transform (two uniform draws per value). */
    normal(mu = 0, sigma = 1) {
      const u = 1 - next(); // (0, 1], so the logarithm is finite
      const v = next();
      return mu + sigma * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
  };
}

/** `count` means of samples of size `size` from an exponential distribution with mean 1. */
export function sampleMeans(seed, size, count) {
  if (!Number.isInteger(size) || size < 1 || size > 1000) throw new DataError("bad-range");
  if (!Number.isInteger(count) || count < 1 || count > 5000) throw new DataError("bad-range");
  const rng = makeRng(seed);
  const means = [];
  for (let i = 0; i < count; i += 1) {
    let total = 0;
    for (let j = 0; j < size; j += 1) total += rng.exponential(1);
    means.push(total / size);
  }
  return means;
}
