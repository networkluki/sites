// Comets from JPL Horizons osculating elements (JPL Small-Body Database solutions),
// propagated as two-body orbits with the Kepler solver. Long-period and Halley-type
// orbits change slowly through planetary perturbations, so Halley uses two element
// sets (epochs 1985 and 2025) and positions far from an epoch are approximate.
// Pure functions.
import { DEG, J2000, equatorialToEcliptic, positionFromElements, vec } from "./orbits.js";

const K_DEG_PER_DAY = 0.9856076686; // Gaussian gravitational constant k in degrees/day (n = k / a^1.5)
const KM_PER_AU = 149_597_870.7;

export const COMETS = [
  {
    id: "halley",
    designation: "1P/Halley",
    // JPL Horizons, solution JPL#75 (2025-11-21), heliocentric ecliptic J2000.
    sets: [
      { until: 2453371.5, epoch: 2446427.5, e: 0.9672720310484021, q: 0.5871012352754662, i: 162.242173480887, node: 58.859136356703, argPeri: 111.8654523607364, tp: 2446470.959203236, frame: "ecliptic" },
      { until: Infinity, epoch: 2461027.5, e: 0.9679557486228271, q: 0.5722756789675585, i: 162.1604871298317, node: 59.50047145423008, argPeri: 112.3989695898805, tp: 2474051.173360097, frame: "ecliptic" },
    ],
    // Perihelion dates published by NASA (1986 and 2061) and the NASA history of Halley.
    perihelia: ["1835-11-16", "1910-04-20", "1986-02-09", "2061-07-28"],
    color: "#bfe3ff",
  },
  {
    id: "haleBopp",
    designation: "C/1995 O1 (Hale-Bopp)",
    // JPL Horizons, solution JPL#226, osculating at 1997-Apr-01 (ICRF/equatorial frame, q in km).
    sets: [{ until: Infinity, epoch: 2450539.5, e: 0.9951314746156615, q: 136_757_811.661245 / KM_PER_AU, i: 94.402737326256, node: 281.6927908129676, argPeri: 107.661255903264, tp: 2450539.633099368, frame: "equatorial" }],
    perihelia: ["1997-04-01"],
    color: "#fff2c4",
  },
];

export const COMET_BY_ID = new Map(COMETS.map((c) => [c.id, c]));
export const COMET_IDS = COMETS.map((c) => c.id);

export function elementSet(comet, jd) {
  return comet.sets.find((s) => jd < s.until) ?? comet.sets[comet.sets.length - 1];
}

export function semiMajorAxis(set) {
  return set.q / (1 - set.e);
}

export function periodYears(set) {
  return semiMajorAxis(set) ** 1.5;
}

/** Heliocentric ecliptic J2000 position (au) of a comet. */
export function cometPosition(id, jd) {
  const comet = COMET_BY_ID.get(id);
  if (!comet) throw new RangeError(`unknown comet: ${id}`);
  const set = elementSet(comet, jd);
  const a = semiMajorAxis(set);
  const n = K_DEG_PER_DAY / a ** 1.5;
  const p = positionFromElements({ a, e: set.e, i: set.i, node: set.node, argPeri: set.argPeri, M: n * (jd - set.tp) });
  return set.frame === "equatorial" ? equatorialToEcliptic(p) : p;
}

/** Perihelion time predicted by an element set nearest to jd (Julian date). */
export function predictedPerihelion(id, jd) {
  return elementSet(COMET_BY_ID.get(id), jd).tp;
}

/** Illustrative tail length (au): grows steeply near the Sun, none beyond about 4 au. */
export function tailLengthAu(rAu) {
  if (!(rAu > 0) || rAu >= 4) return 0;
  return Math.min(0.6, 0.12 * (1 / (rAu * rAu) - 1 / 16));
}

/** Unit vector pointing away from the Sun (the direction of an ion tail). */
export function tailDirection(position) {
  return vec.normalize(position);
}

/** Last and next published perihelion dates (ISO) around a date in ms. */
export function perihelionAround(id, ms) {
  const comet = COMET_BY_ID.get(id);
  const dates = comet.perihelia.map((d) => ({ iso: d, ms: Date.parse(`${d}T00:00:00Z`) }));
  let last = null;
  let next = null;
  for (const d of dates) {
    if (d.ms <= ms) last = d.iso;
    else if (!next) next = d.iso;
  }
  return { last, next };
}

export { J2000, DEG };
