// The named objects and reference values the demos use. Pure data; every entry names its sources.
import { AU, GM_EARTH, GM_SUN, LIGHT_YEAR, R_EARTH, R_SUN } from "./constants.js?v=4fe26551bd";

/**
 * Masses in solar masses, rounded as the sources give them. "hypothetical" marks bodies that are
 * not black holes and never will be: they only show what the formula gives for that mass.
 */
export const OBJECTS = Object.freeze({
  earth: { massSolar: GM_EARTH / GM_SUN, hypothetical: true, sources: ["iau2015"] },
  sun: { massSolar: 1, hypothetical: true, sources: ["iau2015"] },
  cygx1: { massSolar: 21.2, sources: ["millerJones2021"] },
  gw150914: { massSolar: 62, sources: ["ligo2016"] },
  gw190521: { massSolar: 142, sources: ["gw190521"] },
  sgra: { massSolar: 4.3e6, sources: ["gravity2022"] },
  m87: { massSolar: 6.5e9, sources: ["eht2019"] },
  ton618: { massSolar: 6.6e10, estimate: true, sources: ["shemmer2004"] },
});
export const OBJECT_IDS = Object.freeze(Object.keys(OBJECTS));

/** Presets of the size demo, the tidal demo and the Hawking demo. */
export const SIZE_PRESETS = Object.freeze(["earth", "sun", "cygx1", "sgra", "m87", "ton618"]);
export const TIDAL_PRESETS = Object.freeze(["sun", "cygx1", "gw150914", "sgra", "m87", "ton618"]);
export const HAWKING_PRESETS = Object.freeze(["earth", "sun", "sgra", "m87"]);
export const KIND_EXAMPLES = Object.freeze(["cygx1", "gw150914", "gw190521", "sgra", "m87", "ton618"]);

/** Lengths for the size ladder, in metres. `unit` entries are plain units and need no source. */
export const LADDER = Object.freeze([
  { id: "mm", metres: 1e-3, unit: true },
  { id: "cm", metres: 1e-2, unit: true },
  { id: "m", metres: 1, unit: true },
  { id: "km", metres: 1e3, unit: true },
  { id: "earthRadius", metres: R_EARTH, sources: ["iau2015"] },
  { id: "sunRadius", metres: R_SUN, sources: ["iau2015"] },
  { id: "earthOrbit", metres: AU, sources: ["iau2012"] },
  { id: "neptuneOrbit", metres: 30.07 * AU, sources: ["nasaPlanets"] },
  { id: "lightYear", metres: LIGHT_YEAR, unit: true },
]);

/** Orbit sizes for the comparison with the solar system, in astronomical units (semi-major axes). */
export const ORBITS_AU = Object.freeze({ mercury: 0.387, earth: 1, jupiter: 5.204, neptune: 30.07 });

/** Presets of the orbit demo: period in years, semi-major axis in AU, eccentricity. */
export const ORBIT_PRESETS = Object.freeze({
  s2: { period: 16.05, axis: 1030, eccentricity: 0.88, sources: ["gravity2018", "gravity2022"] },
  earth: { period: 1, axis: 1, eccentricity: 0.02, sources: ["nasaPlanets"] },
  jupiter: { period: 11.86, axis: 5.204, eccentricity: 0.05, sources: ["nasaPlanets"] },
});
export const ORBIT_PRESET_IDS = Object.freeze(Object.keys(ORBIT_PRESETS));

// Ranges of what the visitor may choose. Input outside them is refused with a message.
export const SIZE_RANGE_SOLAR = Object.freeze([1e-6, 1e11]);
export const DISTANCE_RANGE = Object.freeze([0.01, 1e6]); // r / r_s in the time demo's text field
export const DISTANCE_SLIDER = Object.freeze([0.5, 10]);
export const PERIOD_RANGE_YEARS = Object.freeze([0.001, 1e6]);
export const AXIS_RANGE_AU = Object.freeze([0.001, 1e6]);
export const HAWKING_LOG_RANGE = Object.freeze([8, 41]); // log10 of the mass in kilograms
export const BODY_HEIGHT = 2; // metres: the falling body in the tidal demo
export const GREEN_LIGHT = 500e-9; // metres: the test wavelength in the time demo
