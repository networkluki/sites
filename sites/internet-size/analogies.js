// Physical analogies for amounts of data. Everything here is computed from the stated
// assumptions below, which the page shows next to the results.

/** Assumptions behind the analogies. Shown on the page; changing them changes every result. */
export const ASSUMPTIONS = Object.freeze({
  grainMm3: 1, // one byte = one coarse grain of sand of about 1 mm³ (assumption)
  charsPerPage: 2000, // one printed page of plain text (assumption)
  bytesPerChar: 1, // plain ASCII text: one byte per character
  sheetMm: 0.1, // thickness of one sheet of office paper (assumption)
  discBytes: 25e9, // single-layer Blu-ray disc, 25 GB (standard capacity)
  discMm: 1.2, // Blu-ray disc thickness (standard)
  poolM3: 50 * 25 * 2, // a 50 m × 25 m pool, 2 m deep (geometry, not a specific pool)
});

/** Reference lengths used for comparisons, in metres. Sources in facts.js. */
export const LENGTHS = Object.freeze({
  earthRadius: 6_371_000, // mean radius (NASA Earth fact sheet)
  moon: 384_400_000, // mean Earth–Moon distance (NASA)
  au: 149_597_870_700, // astronomical unit, exact (IAU 2012)
});
export const EARTH_CIRCUMFERENCE_M = 2 * Math.PI * LENGTHS.earthRadius;
export const EARTH_VOLUME_M3 = (4 / 3) * Math.PI * LENGTHS.earthRadius ** 3;

/** Sand: volume in m³ and the side of a cube holding it, in metres. */
export function sand(bytes, a = ASSUMPTIONS) {
  const volumeM3 = bytes * a.grainMm3 * 1e-9;
  return { volumeM3, cubeSideM: Math.cbrt(volumeM3), pools: volumeM3 / a.poolM3, earthFraction: volumeM3 / EARTH_VOLUME_M3 };
}

/** Paper: number of printed pages and the height of the stack, in metres. */
export function paper(bytes, a = ASSUMPTIONS) {
  const pages = bytes / (a.charsPerPage * a.bytesPerChar);
  return { pages, heightM: pages * a.sheetMm * 1e-3 };
}

/** Blu-ray: number of discs and the height of the stack, in metres. */
export function bluray(bytes, a = ASSUMPTIONS) {
  const discs = bytes / a.discBytes;
  return { discs, heightM: discs * a.discMm * 1e-3 };
}

/**
 * Picks a comparison that reads well for a length in metres:
 * short lengths stay in metres or km, longer ones become times around the Earth,
 * trips to the Moon, or astronomical units.
 */
export function compareLength(metres) {
  if (!Number.isFinite(metres) || metres < 0) return { kind: "invalid", value: NaN };
  if (metres < 1e5) return { kind: "metres", value: metres };
  if (metres < EARTH_CIRCUMFERENCE_M) return { kind: "km", value: metres / 1000 };
  if (metres < LENGTHS.moon) return { kind: "earth", value: metres / EARTH_CIRCUMFERENCE_M };
  if (metres < LENGTHS.au) return { kind: "moon", value: metres / LENGTHS.moon };
  return { kind: "au", value: metres / LENGTHS.au };
}

/** Picks a comparison for a volume in m³: litres, pools, a cube with a side in km, or Earths. */
export function compareVolume(volumeM3, a = ASSUMPTIONS) {
  if (!Number.isFinite(volumeM3) || volumeM3 < 0) return { kind: "invalid", value: NaN };
  if (volumeM3 < 1) return { kind: "litres", value: volumeM3 * 1000 };
  if (volumeM3 < a.poolM3) return { kind: "m3", value: volumeM3 };
  if (volumeM3 < 1e9) return { kind: "pools", value: volumeM3 / a.poolM3 };
  if (volumeM3 < EARTH_VOLUME_M3 / 100) return { kind: "cube", value: Math.cbrt(volumeM3) / 1000 };
  return { kind: "earths", value: volumeM3 / EARTH_VOLUME_M3 };
}
