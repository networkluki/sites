// What the impact does at a given distance, and the radii of the zones drawn on the map. Pure,
// no DOM. Builds on physics.js (Collins, Melosh & Marcus 2005).
import {
  BLAST_DAMAGE,
  C,
  MAX_DISTANCE,
  THERMAL_EFFECTS,
  blastArrival,
  effectiveMagnitude,
  ejectaArrival,
  ejectaThickness,
  mercalli,
  overpressure,
  thermalExposure,
  thermalThreshold,
  windSpeed,
} from "./physics.js?v=57c282d527";

/** The zones drawn on the map, innermost first, with what defines each. */
export const ZONES = Object.freeze(["crater", "fireball", "burns", "collapse", "windows", "shaking"]);
export const COLLAPSE_PA = 26800; // wood-frame buildings almost completely collapse
export const WINDOWS_PA = 6900; // glass windows shatter
export const SHAKING_MEFF = 6; // effective magnitude 6 or more: Mercalli VII–VIII or stronger
export const MIN_DISTANCE = 1; // m; effects are not evaluated closer than this

/**
 * The largest distance r in [lo, hi] where f(r) ≥ threshold, or 0 if there is none. Works for
 * functions that are not monotonic (the airburst blast model jumps at the Mach-stem boundary):
 * scans a logarithmic grid from the outside in, then refines by bisection.
 */
export function outerRadius(f, threshold, lo = MIN_DISTANCE, hi = MAX_DISTANCE, steps = 480) {
  if (!(hi > lo)) return 0;
  const ratio = Math.log(hi / lo);
  let prev = hi;
  if (f(hi) >= threshold) return hi;
  for (let i = steps - 1; i >= 0; i -= 1) {
    const r = lo * Math.exp((ratio * i) / steps);
    if (f(r) >= threshold) {
      let a = r;
      let b = prev;
      for (let k = 0; k < 60; k += 1) {
        const mid = (a + b) / 2;
        if (f(mid) >= threshold) a = mid;
        else b = mid;
      }
      return a;
    }
    prev = r;
  }
  return 0;
}

const finiteOr = (x, fallback = 0) => (Number.isFinite(x) ? x : fallback);

/** Radii (m) of the map zones; 0 where a zone does not exist. */
export function zoneRadii(res) {
  const out = { crater: 0, fireball: 0, burns: 0, collapse: 0, windows: 0, shaking: 0 };
  if (res.crater) out.crater = res.crater.diameter / 2;
  else if (res.water && res.water.cavityDiameter > 0) out.crater = res.water.cavityDiameter / 2;
  if (res.fireball) {
    out.fireball = res.fireball.radius;
    const E = res.surfaceEnergy;
    const limit = thermalThreshold("burns3", E);
    out.burns = outerRadius((r) => thermalExposure(E, r).exposure, limit, Math.max(MIN_DISTANCE, res.fireball.radius), Math.min(MAX_DISTANCE, res.fireball.horizon));
    if (out.burns === 0 && thermalExposure(E, res.fireball.radius).exposure >= limit) out.burns = res.fireball.radius;
  }
  if (res.blastEnergy > 0) {
    const p = (r) => overpressure(res.blastEnergy, r, res.blastAltitude);
    out.collapse = outerRadius(p, COLLAPSE_PA);
    out.windows = outerRadius(p, WINDOWS_PA);
  }
  if (res.magnitude !== null && res.magnitude >= SHAKING_MEFF) {
    out.shaking = outerRadius((r) => effectiveMagnitude(res.magnitude, r), SHAKING_MEFF);
  }
  for (const key of ZONES) out[key] = Math.min(MAX_DISTANCE, Math.max(0, finiteOr(out[key])));
  return out;
}

/** The largest zone radius (m), for choosing the map view. */
export const largestZone = (radii) => Math.max(0, ...ZONES.map((k) => radii[k]));

/**
 * Everything someone at ground distance r (m) from the impact point would experience.
 * Each part is null when the model has nothing for it (for example no fireball at low speed).
 */
export function effectsAt(res, distance) {
  if (typeof distance !== "number" || !Number.isFinite(distance)) throw new RangeError("distance must be a finite number");
  const r = Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, distance));
  const out = { distance: r, insideCrater: false, insideCavity: false, thermal: null, seismic: null, blast: null, ejecta: null };
  if (res.crater && r < res.crater.diameter / 2) out.insideCrater = true;
  if (res.water && !res.crater && r < res.water.cavityDiameter / 2) out.insideCavity = true;

  if (res.fireball) {
    const E = res.surfaceEnergy;
    const t = thermalExposure(E, r);
    out.thermal = {
      insideFireball: r < res.fireball.radius,
      belowHorizon: t.belowHorizon,
      exposure: t.exposure,
      peakTime: res.fireball.peakTime,
      duration: res.fireball.duration,
      effects: THERMAL_EFFECTS.filter((key) => t.exposure >= thermalThreshold(key, E)),
    };
  }

  if (res.magnitude !== null) {
    const Meff = effectiveMagnitude(res.magnitude, r);
    out.seismic = { magnitude: res.magnitude, effective: Meff, mercalli: mercalli(Meff), arrival: r / C.vSeismic };
  }

  if (res.blastEnergy > 0) {
    const p = overpressure(res.blastEnergy, r, res.blastAltitude);
    out.blast = {
      overpressure: p,
      wind: windSpeed(p),
      arrival: blastArrival(r, res.blastAltitude),
      damage: BLAST_DAMAGE.filter(([, limit]) => p >= limit).map(([key]) => key),
    };
  }

  if (res.crater) {
    const transient = res.crater.transient;
    const E = res.surfaceEnergy;
    let status = "deposit";
    let thickness = 0;
    let arrival = null;
    if (r <= transient / 2) status = "excavated";
    else if (r < res.crater.diameter / 2) status = "collapse";
    else if (E / C.JPerMt < 200 && r > 0.002 * Math.cbrt(E)) status = "blocked"; // program rule: the air stops most ejecta
    else {
      arrival = ejectaArrival(r);
      thickness = ejectaThickness(transient, r);
      if (arrival >= 3600) status = "vapour";
      else if (thickness < 1e-6) status = "none";
    }
    out.ejecta = { status, thickness: finiteOr(thickness), arrival: arrival === null ? null : finiteOr(arrival, null) };
  }
  return out;
}

/** The headline damage at a place, for a one-word summary in tables (strongest first). */
export function severity(e) {
  if (e.insideCrater || e.insideCavity) return "crater";
  if (e.thermal && e.thermal.insideFireball) return "fireball";
  if (e.blast && e.blast.damage.includes("woodCollapse")) return "collapse";
  if (e.thermal && e.thermal.effects.includes("burns3")) return "burns";
  if (e.seismic && e.seismic.mercalli && e.seismic.mercalli[0] >= 7) return "shaking";
  if (e.blast && e.blast.damage.includes("windows")) return "windows";
  if ((e.seismic && e.seismic.mercalli) || (e.blast && e.blast.overpressure >= 1)) return "felt"; // program: below 1 Pa the blast is not noticed
  return "none";
}
