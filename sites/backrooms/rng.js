// Deterministic hashing, seeded random numbers and seed validation.
// Pure: no DOM, no globals, so it can be unit-tested in Node.

export const SEED_RE = /^[A-Za-z0-9_-]{1,32}$/;
const MAX_HASH_LENGTH = 256;
const SEED_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

export function isValidSeed(text) {
  return typeof text === "string" && SEED_RE.test(text);
}

// Reads `seed` from a location hash such as "#seed=abc". Returns the seed or null.
export function parseSeedFromHash(hash) {
  if (typeof hash !== "string" || hash.length > MAX_HASH_LENGTH) return null;
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  let params;
  try {
    params = new URLSearchParams(raw);
  } catch {
    return null;
  }
  const values = params.getAll("seed");
  if (values.length !== 1) return null;
  return isValidSeed(values[0]) ? values[0] : null;
}

export function hashForSeed(seed) {
  return `#seed=${encodeURIComponent(seed)}`;
}

// Final mixing step of MurmurHash3: spreads every input bit over the output.
export function fmix32(value) {
  let h = value >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

// 32-bit FNV-1a over UTF-16 code units, then mixed.
export function hashString(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return fmix32(h);
}

// Hash of a seed and up to three integers (negative values are fine).
export function hashInts(seed, a, b = 0, c = 0) {
  let h = fmix32((seed ^ 0x9e3779b9) >>> 0);
  h = fmix32(h ^ Math.imul(a | 0, 0x85ebca77));
  h = fmix32(h ^ Math.imul(b | 0, 0xc2b2ae3d));
  h = fmix32(h ^ Math.imul(c | 0, 0x27d4eb2f));
  return h;
}

// Same as hashInts but mapped to [0, 1).
export function hashUnit(seed, a, b = 0, c = 0) {
  return hashInts(seed, a, b, c) / 4294967296;
}

// Small, fast seeded PRNG returning numbers in [0, 1).
export function mulberry32(state) {
  let a = state >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeed(cryptoImpl = globalThis.crypto, length = 8) {
  const bytes = cryptoImpl.getRandomValues(new Uint8Array(length));
  let out = "";
  // The slight modulo bias does not matter for a world seed.
  for (const byte of bytes) out += SEED_ALPHABET[byte % SEED_ALPHABET.length];
  return out;
}
