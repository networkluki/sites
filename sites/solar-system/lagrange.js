// Sun–Earth Lagrange points from the Earth's simulated position (circular restricted
// three-body approximations) and an illustrative position for the James Webb Space
// Telescope, which orbits around L2. Pure functions.
import { BODY_BY_ID } from "./bodies.js";
import { DEG, rotateAbout, vec } from "./orbits.js";

const M_SUN = BODY_BY_ID.get("sun").massKg;
const M_EARTH = BODY_BY_ID.get("earth").massKg + BODY_BY_ID.get("moon").massKg;
/** Mass ratio μ = m / (M + m) for the Sun and the Earth–Moon system. */
export const MU = M_EARTH / (M_SUN + M_EARTH);

/** Distance of L1/L2 from the Earth as a fraction of the Sun–Earth distance (Hill radius). */
export const HILL_FRACTION = Math.cbrt(MU / 3);

export const LAGRANGE_IDS = ["L1", "L2", "L3", "L4", "L5"];

/** Heliocentric positions (au) of L1–L5 for an Earth position (au). */
export function lagrangePoints(earth) {
  const normal = [0, 0, 1];
  return {
    L1: vec.scale(earth, 1 - HILL_FRACTION),
    L2: vec.scale(earth, 1 + HILL_FRACTION),
    L3: vec.scale(earth, -(1 + (5 * MU) / 12)),
    L4: rotateAbout(earth, normal, 60 * DEG),
    L5: rotateAbout(earth, normal, -60 * DEG),
  };
}

/** Illustrative JWST position: on a small loop around L2 (not its real halo orbit). */
export function jwstPosition(earth, jd) {
  const l2 = lagrangePoints(earth).L2;
  const r = vec.length(earth) * HILL_FRACTION * 0.35;
  const out = vec.normalize(earth);
  const side = vec.normalize(vec.cross([0, 0, 1], out));
  const angle = (2 * Math.PI * jd) / 180; // a slow loop, purely illustrative
  return vec.add(l2, vec.add(vec.scale(side, r * Math.cos(angle)), [0, 0, r * Math.sin(angle)]));
}
