// Positions of every body at a Julian date: planets and Pluto from the JPL approximate
// elements, Ceres from its osculating elements, moons on simplified circular orbits
// (correct radius and period, illustrative phase). Pure functions.
import { BODY_BY_ID, EPHEMERIS, SUN_ORBITERS } from "./bodies.js";
import {
  AU_KM,
  CERES_ELEMENTS,
  DEG,
  J2000,
  ceresPosition,
  jplElementsAt,
  jplPosition,
  orbitNormal,
  planeBasis,
  raDecToEcliptic,
  rotateAbout,
  vec,
} from "./orbits.js";

const ZERO = [0, 0, 0];
const axisCache = new Map();

/** Unit vector of a body's spin axis (the right-hand-rule pole), ecliptic J2000. */
export function spinAxis(id) {
  if (axisCache.has(id)) return axisCache.get(id);
  const body = BODY_BY_ID.get(id);
  if (!body) throw new RangeError(`unknown body: ${id}`);
  let axis;
  if (body.spinPole) {
    axis = raDecToEcliptic(body.spinPole.ra, body.spinPole.dec);
  } else if (id === "ceres") {
    // Simplified: the orbit normal tilted by NASA's "about 4 degrees" about the node line.
    const n = orbitNormal(CERES_ELEMENTS.i, CERES_ELEMENTS.node);
    const nodeLine = [Math.cos(CERES_ELEMENTS.node * DEG), Math.sin(CERES_ELEMENTS.node * DEG), 0];
    axis = rotateAbout(n, nodeLine, body.tiltDeg * DEG);
  } else if (body.orbit) {
    axis = moonOrbitFrame(id).n; // synchronous moons: spin axis ≈ orbit normal
  } else {
    axis = [0, 0, 1];
  }
  axis = vec.normalize(axis);
  axisCache.set(id, axis);
  return axis;
}

const frameCache = new Map();

/** Orthonormal frame of a moon's (simplified) orbit: u, v span the plane, n is the normal. */
export function moonOrbitFrame(id) {
  if (frameCache.has(id)) return frameCache.get(id);
  const body = BODY_BY_ID.get(id);
  if (!body?.orbit) throw new RangeError(`not a moon: ${id}`);
  const reference = body.orbit.plane === "ecliptic" ? [0, 0, 1] : spinAxis(body.parent);
  const { u, v } = planeBasis(reference);
  const inc = body.orbit.incDeg * DEG;
  const v2 = vec.normalize(rotateAbout(v, u, inc));
  const frame = { u, v: v2, n: vec.normalize(vec.cross(u, v2)) };
  frameCache.set(id, frame);
  return frame;
}

/** Orbital angle of a moon (radians) at a Julian date. */
export function moonAngle(id, jd) {
  const { orbit } = BODY_BY_ID.get(id);
  return (orbit.phase0 * DEG) + (2 * Math.PI * (jd - J2000)) / orbit.periodDays;
}

/** Offset of a moon from its planet (au) on its simplified circular orbit. */
export function moonOffset(id, jd) {
  const body = BODY_BY_ID.get(id);
  const { u, v } = moonOrbitFrame(id);
  const theta = moonAngle(id, jd);
  const r = body.orbit.aKm / AU_KM;
  return vec.add(vec.scale(u, r * Math.cos(theta)), vec.scale(v, r * Math.sin(theta)));
}

/** Heliocentric ecliptic J2000 position (au) of a body. */
export function heliocentric(id, jd) {
  if (id === "sun") return ZERO;
  const source = EPHEMERIS[id];
  if (source === "ceres") return ceresPosition(jd);
  if (source) return jplPosition(source, jd);
  const body = BODY_BY_ID.get(id);
  if (!body?.parent) throw new RangeError(`unknown body: ${id}`);
  return vec.add(heliocentric(body.parent, jd), moonOffset(id, jd));
}

/** Distance between two bodies' centres in km at a Julian date. */
export function distanceKm(a, b, jd) {
  return vec.length(vec.sub(heliocentric(a, jd), heliocentric(b, jd))) * AU_KM;
}

/** Osculating-style elements of a Sun orbiter for drawing its orbit. */
export function orbitElements(id, jd) {
  if (id === "ceres") return { a: CERES_ELEMENTS.a, e: CERES_ELEMENTS.e, i: CERES_ELEMENTS.i, node: CERES_ELEMENTS.node, argPeri: CERES_ELEMENTS.argPeri };
  const source = EPHEMERIS[id];
  if (!source) throw new RangeError(`no orbit for ${id}`);
  return jplElementsAt(source, jd);
}

/** All heliocentric positions at once (Map id → [x, y, z] au). */
export function allPositions(jd, ids) {
  const out = new Map();
  for (const id of SUN_ORBITERS) out.set(id, heliocentric(id, jd));
  for (const id of ids) {
    if (out.has(id)) continue;
    const body = BODY_BY_ID.get(id);
    if (id === "sun") out.set(id, ZERO);
    else if (body?.parent) out.set(id, vec.add(out.get(body.parent) ?? heliocentric(body.parent, jd), moonOffset(id, jd)));
  }
  return out;
}
