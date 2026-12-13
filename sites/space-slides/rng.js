// Seeded pseudo-random numbers. Pure module: no DOM, usable in workers and Node.
//
// Seeds are unsigned 32-bit integers, written as exactly 8 lowercase hex digits
// (for example "1a2b3c4d") wherever a person can see or type them.

export const SEED_PATTERN = /^[0-9a-f]{8}$/;

/** Murmur3 finaliser: a cheap, well-mixed 32-bit hash step. */
function fmix32(h) {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * Hash a list of integers and strings into one unsigned 32-bit integer.
 * Used to derive independent seeds (per slide, per image layer).
 */
export function hash32(...parts) {
  let h = 0x9e3779b9;
  for (const part of parts) {
    if (typeof part === "number") {
      h = fmix32((h ^ (part >>> 0)) + 0x7f4a7c15);
    } else {
      const text = String(part);
      for (let i = 0; i < text.length; i += 1) h = fmix32((h ^ text.charCodeAt(i)) + 0x165667b1);
      h = fmix32(h ^ text.length);
    }
  }
  return h >>> 0;
}

export function deriveSeed(seed, ...salt) {
  return hash32(seed >>> 0, ...salt);
}

/** mulberry32: small, fast and good enough for graphics. Returns floats in [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A seeded generator with convenience helpers. */
export function createRng(seed) {
  const next = mulberry32(seed);
  let spare = null;
  const rng = {
    next,
    /** Float in [min, max). */
    range(min, max) {
      return min + (max - min) * next();
    },
    /** Integer in [min, max], both inclusive. */
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    chance(p) {
      return next() < p;
    },
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
    /** Pick by weight: entries are [value, weight]. */
    weighted(entries) {
      let total = 0;
      for (const [, w] of entries) total += w;
      let r = next() * total;
      for (const [value, w] of entries) {
        r -= w;
        if (r < 0) return value;
      }
      return entries[entries.length - 1][0];
    },
    /** Standard normal deviate (Box-Muller, with the spare value cached). */
    gauss() {
      if (spare !== null) {
        const value = spare;
        spare = null;
        return value;
      }
      let u = 0;
      while (u === 0) u = next();
      const v = next();
      const mag = Math.sqrt(-2 * Math.log(u));
      spare = mag * Math.sin(2 * Math.PI * v);
      return mag * Math.cos(2 * Math.PI * v);
    },
    /** Fisher-Yates shuffle into a new array. */
    shuffle(list) {
      const out = list.slice();
      for (let i = out.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
  return rng;
}

export function formatSeed(seed) {
  return (seed >>> 0).toString(16).padStart(8, "0");
}

/** Parse a seed typed by a person or read from the URL. Returns null when invalid. */
export function parseSeed(text) {
  if (typeof text !== "string") return null;
  const value = text.trim().toLowerCase();
  if (!SEED_PATTERN.test(value)) return null;
  return Number.parseInt(value, 16) >>> 0;
}

/** A fresh random seed from the platform's cryptographic RNG. */
export function randomSeed(source = globalThis.crypto) {
  const buffer = new Uint32Array(1);
  source.getRandomValues(buffer);
  return buffer[0] >>> 0;
}
