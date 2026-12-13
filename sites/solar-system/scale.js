// Mapping from real sizes and distances to scene units, for the two scale modes.
//
// "visible" scale: distances from the Sun are compressed logarithmically and radii are
// exaggerated (radius^0.4), so every body is visible at once. Moon distances are
// compressed around their planet so moons stay outside the enlarged planet.
// "true" scale: 1 au = TRUE_UNITS_PER_AU scene units, real radii and real distances.
// A transition parameter t ∈ [0, 1] (0 = visible, 1 = true) blends the two.
import { AU_KM } from "./orbits.js";

export const VISIBLE = Object.freeze({ distanceScale: 30, distanceKnee: 0.4, radiusScale: 0.032, radiusPower: 0.4 });
export const TRUE_UNITS_PER_AU = 10;
export const SCALE_MODES = ["visible", "true"];

export const clamp01 = (t) => Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0));
export const lerp = (a, b, t) => a + (b - a) * t;
/** Interpolate positive numbers on a log scale (smooth for huge ratios). */
export const lerpLog = (a, b, t) => Math.exp(lerp(Math.log(a), Math.log(b), t));
export const easeInOut = (t) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
};

/** Visible-scale distance (scene units) for a heliocentric distance in au. */
export function visibleDistance(rAu) {
  return VISIBLE.distanceScale * Math.log1p(Math.max(0, rAu) / VISIBLE.distanceKnee);
}

/** Inverse of visibleDistance. */
export function visibleDistanceInverse(units) {
  return VISIBLE.distanceKnee * Math.expm1(Math.max(0, units) / VISIBLE.distanceScale);
}

export function trueDistance(rAu) {
  return Math.max(0, rAu) * TRUE_UNITS_PER_AU;
}

export function visibleRadius(radiusKm) {
  return VISIBLE.radiusScale * Math.max(0, radiusKm) ** VISIBLE.radiusPower;
}

export function trueRadius(radiusKm) {
  return (Math.max(0, radiusKm) / AU_KM) * TRUE_UNITS_PER_AU;
}

/** Map a heliocentric vector (au) to scene units in a mode, keeping its direction. */
export function mapHeliocentric(p, t) {
  const r = Math.hypot(p[0], p[1], p[2]);
  if (r === 0) return [0, 0, 0];
  const d = lerp(visibleDistance(r), trueDistance(r), clamp01(t));
  return [(p[0] / r) * d, (p[1] / r) * d, (p[2] / r) * d];
}

/** Display radius of a body in scene units. */
export function displayRadius(radiusKm, t) {
  return lerpLog(visibleRadius(radiusKm), trueRadius(radiusKm), clamp01(t));
}

/**
 * Visible-scale distance of a satellite from its planet (scene units): compressed
 * logarithmically in units of the planet's radius, and always outside the planet.
 */
export function visibleSatelliteDistance(aKm, parentRadiusKm, ownRadiusKm = 0) {
  const ratio = Math.max(1, aKm / Math.max(1, parentRadiusKm));
  return visibleRadius(parentRadiusKm) * (1.4 + 0.55 * Math.log(ratio)) + visibleRadius(ownRadiusKm);
}

/** Map a planet-centred offset (au) of a satellite or point to scene units. */
export function mapSatelliteOffset(offsetAu, parentRadiusKm, ownRadiusKm, t) {
  const r = Math.hypot(offsetAu[0], offsetAu[1], offsetAu[2]);
  if (r === 0) return [0, 0, 0];
  const aKm = r * AU_KM;
  const d = lerp(visibleSatelliteDistance(aKm, parentRadiusKm, ownRadiusKm), trueDistance(r), clamp01(t));
  return [(offsetAu[0] / r) * d, (offsetAu[1] / r) * d, (offsetAu[2] / r) * d];
}

/** Ecliptic (x, y, z) → three.js scene axes (x, y-up, z): ecliptic north is +Y. */
export function toScene(p) {
  return [p[0], p[2], -p[1]];
}

export function fromScene(p) {
  return [p[0], -p[2], p[1]];
}

/** How far the camera may zoom out, in scene units, for a mode blend. */
export function systemExtent(t) {
  return lerp(visibleDistance(60), trueDistance(60), clamp01(t));
}
