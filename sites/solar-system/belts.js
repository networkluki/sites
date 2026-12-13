// Illustrative particle belts (asteroid belt, Kuiper belt): seeded random orbits that
// move with Kepler's third law. These are not real asteroids. Pure functions.
import { DEG, J2000, rotateFromOrbitPlane, solveKepler } from "./orbits.js";
import { mulberry32 } from "./noise.js";

export const BELTS = Object.freeze({
  // NASA: the main belt lies between Mars and Jupiter. Range drawn here is illustrative.
  asteroids: { count: 2600, aMin: 2.1, aMax: 3.3, eMax: 0.15, iMax: 15, seed: 4242 },
  // NASA: the Kuiper belt extends from about 30 to 55 au.
  kuiper: { count: 1800, aMin: 30, aMax: 55, eMax: 0.12, iMax: 20, seed: 9001 },
});

const DEG_PER_DAY_AT_1AU = 360 / 365.256; // Kepler's third law with Earth's sidereal year

/** Generate orbital elements: Float64Array of [a, e, i, node, argPeri, M0, size] per particle. */
export function generateBelt({ count, aMin, aMax, eMax, iMax, seed }) {
  const rand = mulberry32(seed);
  const out = new Float64Array(count * 7);
  for (let k = 0; k < count; k += 1) {
    const o = k * 7;
    out[o] = aMin + (aMax - aMin) * Math.sqrt(rand()); // more particles further out
    out[o + 1] = eMax * rand() * rand();
    out[o + 2] = iMax * (rand() - 0.5) * rand();
    out[o + 3] = 360 * rand();
    out[o + 4] = 360 * rand();
    out[o + 5] = 360 * rand();
    out[o + 6] = 0.4 + 0.6 * rand();
  }
  return out;
}

/** Heliocentric positions (au) at a Julian date into out (Float64Array, 3 per particle). */
export function beltPositions(elements, jd, out = new Float64Array((elements.length / 7) * 3)) {
  const n = elements.length / 7;
  const dt = jd - J2000;
  for (let k = 0; k < n; k += 1) {
    const o = k * 7;
    const a = elements[o];
    const e = elements[o + 1];
    const M = (elements[o + 5] + (DEG_PER_DAY_AT_1AU / a ** 1.5) * dt) * DEG;
    const E = solveKepler(M, e, 1e-9);
    const p = rotateFromOrbitPlane(a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E), elements[o + 2], elements[o + 3], elements[o + 4]);
    out[k * 3] = p[0];
    out[k * 3 + 1] = p[1];
    out[k * 3 + 2] = p[2];
  }
  return out;
}

export function periodDaysForA(a) {
  return 365.256 * a ** 1.5;
}
