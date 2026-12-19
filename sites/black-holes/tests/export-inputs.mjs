// Prints, as JSON, every input the page's demos use: the masses of the named objects, the orbit
// presets and the grids of values the unit tests go through. tests/verify-math.py reads this
// and computes reference values for exactly these inputs with NumPy, SciPy and Astropy.
//
// Run:  node sites/black-holes/tests/export-inputs.mjs
import { BODY_HEIGHT, GREEN_LIGHT, OBJECTS, ORBIT_PRESETS } from "../presets.js";

export const MASS_GRID_KG = [1, 1e3, 1.7e11, 4.5e22, 5.972e24, 1.989e30, 3e31, 1e36, 8.5e36, 1.3e40, 1e42];
export const DISTANCE_GRID = [1.0001, 1.01, 1.1, 1.5, 2, 3, 5, 10, 100, 1e6];
export const SPIN_GRID = [0, 0.1, 0.5, 0.9, 0.99, 0.998];
export const THETA_GRID = [0, Math.PI / 6, Math.PI / 4, Math.PI / 3, Math.PI / 2, (2 * Math.PI) / 3, Math.PI];
export const KEPLER_GRID = [
  { period: 1, axis: 1 },
  { period: 11.86, axis: 5.204 },
  { period: 16.05, axis: 1030 },
  { period: 0.001, axis: 0.001 },
  { period: 250, axis: 39.5 },
  { period: 1e6, axis: 1e6 },
  { period: 0.0153, axis: 0.244 },
];
export const ANOMALY_GRID = [0, 0.1, 1, 2, Math.PI, 4, 6, 6.2, -1, 9];
export const ECCENTRICITY_GRID = [0, 0.02, 0.3, 0.6, 0.88, 0.95];
export const TIDAL_GRID = [
  { massSolar: 1, radiusInRs: 1, height: 2 },
  { massSolar: 1, radiusInRs: 1281, height: 2 },
  { massSolar: 10, radiusInRs: 100, height: 1.7 },
  { massSolar: 4.3e6, radiusInRs: 1, height: 2 },
  { massSolar: 6.5e9, radiusInRs: 3, height: 100 },
];

export function inputs() {
  return {
    objects: Object.fromEntries(Object.entries(OBJECTS).map(([id, o]) => [id, o.massSolar])),
    orbitPresets: Object.fromEntries(Object.entries(ORBIT_PRESETS).map(([id, o]) => [id, { period: o.period, axis: o.axis, eccentricity: o.eccentricity }])),
    bodyHeight: BODY_HEIGHT,
    greenLight: GREEN_LIGHT,
    massGridKg: MASS_GRID_KG,
    distanceGrid: DISTANCE_GRID,
    spinGrid: SPIN_GRID,
    thetaGrid: THETA_GRID,
    keplerGrid: KEPLER_GRID,
    anomalyGrid: ANOMALY_GRID,
    eccentricityGrid: ECCENTRICITY_GRID,
    tidalGrid: TIDAL_GRID,
  };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) console.log(JSON.stringify(inputs()));
