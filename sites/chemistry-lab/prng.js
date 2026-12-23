// A small seeded random generator (mulberry32), so that every start state can be repeated exactly.
export function makeRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A pair of independent normal deviates (Box–Muller). */
export function gaussianPair(random) {
  const r = Math.sqrt(-2 * Math.log(1 - random()));
  const phi = 2 * Math.PI * random();
  return [r * Math.cos(phi), r * Math.sin(phi)];
}
