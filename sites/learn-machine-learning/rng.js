// A small seeded random number generator (mulberry32) so that every data set and every demo is
// reproducible: the same seed always gives the same numbers, in the browser and in the tests.

export const MAX_SEED = 0xffffffff;

export function isSeed(seed) {
  return Number.isInteger(seed) && seed >= 0 && seed <= MAX_SEED;
}

/** Returns { next, normal, int }: uniform [0, 1), standard normal (Box–Muller) and integer [0, n). */
export function makeRng(seed) {
  if (!isSeed(seed)) throw new RangeError("bad-seed");
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => {
    let u = 0;
    while (u === 0) u = next();
    const v = next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const int = (n) => {
    if (!Number.isInteger(n) || n < 1) throw new RangeError("bad-range");
    return Math.floor(next() * n);
  };
  return { next, normal, int };
}
