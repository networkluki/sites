// Idealised Hohmann-transfer mission planner: circular, coplanar orbits around the Sun,
// planets' own gravity ignored (a textbook estimate). The launch window is searched in
// the simulated (JPL-element) positions. Pure functions.
import { BODY_BY_ID, EPHEMERIS, PLANET_IDS } from "./bodies.js";
import { heliocentric } from "./ephemeris.js";
import { AU_KM, DEG, GM_SUN_KM3_S2, JPL_ELEMENTS, VALID_END_MS, eclipticLonLat, julianDate, solveKepler, trueAnomaly, wrap180 } from "./orbits.js";

export const MISSION_BODIES = PLANET_IDS;
const DAY_S = 86_400;

/** Mean orbit radius (au) used for the circular-orbit model: the J2000 semi-major axis. */
export function meanRadiusAu(id) {
  const row = JPL_ELEMENTS[EPHEMERIS[id]];
  if (!row) throw new RangeError(`no orbit for ${id}`);
  return row.a[0];
}

export function circularSpeed(rKm, mu = GM_SUN_KM3_S2) {
  return Math.sqrt(mu / rKm);
}

export function circularPeriodDays(rAu, mu = GM_SUN_KM3_S2) {
  const r = rAu * AU_KM;
  return (2 * Math.PI * Math.sqrt((r * r * r) / mu)) / DAY_S;
}

/** Hohmann transfer between circular orbits of radius r1 and r2 (au). Speeds in km/s. */
export function hohmann(r1Au, r2Au, mu = GM_SUN_KM3_S2) {
  if (!(r1Au > 0) || !(r2Au > 0) || r1Au === r2Au) throw new RangeError("hohmann: need two different positive radii");
  const r1 = r1Au * AU_KM;
  const r2 = r2Au * AU_KM;
  const a = (r1 + r2) / 2;
  const transferDays = (Math.PI * Math.sqrt((a * a * a) / mu)) / DAY_S;
  const dvDepart = Math.abs(circularSpeed(r1, mu) * (Math.sqrt((2 * r2) / (r1 + r2)) - 1));
  const dvArrive = Math.abs(circularSpeed(r2, mu) * (1 - Math.sqrt((2 * r1) / (r1 + r2))));
  const phaseDeg = wrap180(180 - (360 * transferDays) / circularPeriodDays(r2Au, mu));
  return {
    aAu: a / AU_KM,
    e: Math.abs(r2 - r1) / (r1 + r2),
    transferDays,
    dvDepart,
    dvArrive,
    dvTotal: dvDepart + dvArrive,
    phaseDeg,
    outward: r2 > r1,
  };
}

/** Synodic period (days) from two sidereal periods. */
export function synodicDays(p1, p2) {
  if (!(p1 > 0) || !(p2 > 0) || p1 === p2) throw new RangeError("synodicDays: need two different positive periods");
  return 1 / Math.abs(1 / p1 - 1 / p2);
}

/** Heliocentric ecliptic longitude (deg) of a body in the simulation. */
export function longitude(id, jd) {
  return eclipticLonLat(heliocentric(id, jd)).lon;
}

/** Current phase angle: how far the destination leads the origin (deg, −180..180). */
export function phaseNow(originId, destId, jd) {
  return wrap180(longitude(destId, jd) - longitude(originId, jd));
}

/**
 * First date at or after fromJd when the destination leads the origin by the Hohmann
 * phase angle, searched in the simulated positions; null if none before maxJd.
 */
export function findLaunchWindow(originId, destId, fromJd, maxJd = julianDate(VALID_END_MS)) {
  const h = hohmann(meanRadiusAu(originId), meanRadiusAu(destId));
  const syn = synodicDays(BODY_BY_ID.get(originId).periodDays, BODY_BY_ID.get(destId).periodDays);
  const f = (jd) => wrap180(phaseNow(originId, destId, jd) - h.phaseDeg);
  const step = Math.max(0.25, Math.min(4, syn / 400));
  const end = Math.min(maxJd, fromJd + 1.5 * syn + 30);
  let a = fromJd;
  let fa = f(a);
  if (Math.abs(fa) < 1e-9) return a;
  for (let b = a + step; b <= end + step; b += step) {
    const bb = Math.min(b, end);
    const fb = f(bb);
    if (Math.sign(fa) !== Math.sign(fb) && Math.abs(fa - fb) < 90) {
      let lo = a;
      let hi = bb;
      let flo = fa;
      for (let i = 0; i < 50; i += 1) {
        const mid = (lo + hi) / 2;
        const fm = f(mid);
        if (Math.sign(fm) === Math.sign(flo)) {
          lo = mid;
          flo = fm;
        } else hi = mid;
      }
      return (lo + hi) / 2;
    }
    if (bb >= end) break;
    a = bb;
    fa = fb;
  }
  return null;
}

/** A full plan for the UI. */
export function planMission(originId, destId, fromJd) {
  const r1 = meanRadiusAu(originId);
  const r2 = meanRadiusAu(destId);
  const h = hohmann(r1, r2);
  const synodic = synodicDays(BODY_BY_ID.get(originId).periodDays, BODY_BY_ID.get(destId).periodDays);
  const windowJd = findLaunchWindow(originId, destId, fromJd);
  return { origin: originId, dest: destId, r1, r2, ...h, synodic, phaseNowDeg: phaseNow(originId, destId, fromJd), windowJd };
}

/** The flight itself, launched at launchJd from the origin's actual longitude. */
export function createFlight(plan, launchJd) {
  return { ...plan, launchJd, lambda0: longitude(plan.origin, launchJd) * DEG, arrivalJd: launchJd + plan.transferDays };
}

/** Probe position (au, ecliptic plane) at jd; null before launch. After arrival it stays. */
export function probePosition(flight, jd) {
  const tau = jd - flight.launchJd;
  if (!(tau >= 0)) return null;
  const t = Math.min(tau, flight.transferDays);
  const r1 = flight.r1;
  const r2 = flight.r2;
  const a = (r1 + r2) / 2;
  const e = Math.abs(r2 - r1) / (r1 + r2);
  const M0 = flight.outward ? 0 : Math.PI;
  const M = M0 + (Math.PI * t) / flight.transferDays;
  const E = solveKepler(M, e);
  const nu = trueAnomaly(E, e);
  const swept = (((nu - M0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const r = a * (1 - e * Math.cos(E));
  const lambda = flight.lambda0 + (t >= flight.transferDays ? Math.PI : swept);
  return [r * Math.cos(lambda), r * Math.sin(lambda), 0];
}

/** Points along the transfer half-ellipse (au), for drawing. */
export function transferPath(flight, n = 128) {
  const pts = [];
  for (let k = 0; k <= n; k += 1) pts.push(probePosition(flight, flight.launchJd + (flight.transferDays * k) / n));
  return pts;
}
