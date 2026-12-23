// Repeatable chance. Every random number is looked up from a key (seed, moment, person, use), not
// drawn from a queue. Two towns with the same seed therefore meet the same luck, and differ only
// because of what the visitor has changed.
const rotl = (x, r) => (x << r) | (x >>> (32 - r));
// The mixing of MurmurHash3 (32 bits): one block for each part of the key, then a final scramble.
const mix = (h, v) => (Math.imul(rotl(h ^ Math.imul(rotl(Math.imul(v, 0xcc9e2d51), 15), 0x1b873593), 13), 5) + 0xe6546b64) | 0;
/** A number in [0, 1) that depends only on the four whole numbers. */
export function chance(seed, a, b, c) {
  let h = mix(mix(mix(mix(0x51ed270b, seed | 0), a | 0), b | 0), c | 0) ^ 16;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** A Poisson number with a small mean, from one number u in [0, 1). At most `cap`. */
export function poisson(mean, u, cap = 30) {
  if (!(mean > 0)) return 0;
  let term = Math.exp(-mean);
  let sum = term;
  let n = 0;
  while (u >= sum && n < cap) {
    n += 1;
    term *= mean / n;
    sum += term;
  }
  return n;
}
/** The seed of repeat number i (0, 1, 2, …) of a series; repeat 0 is the seed itself. */
export const seriesSeed = (seed, i) => (i === 0 ? seed : Math.floor(chance(seed, i, 7919, 101) * 999999) + 1);
