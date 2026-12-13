// Events finder: oppositions of Mars, Jupiter and Saturn and greatest elongations of
// Mercury and Venus, found by scanning the simulated (JPL-element) positions.
// Geocentric directions use the Earth–Moon barycentre for the Earth. Pure functions.
import { heliocentric } from "./ephemeris.js";
import { eclipticLonLat, vec, wrap180 } from "./orbits.js";

export const OPPOSITION_BODIES = ["mars", "jupiter", "saturn"];
export const ELONGATION_BODIES = ["mercury", "venus"];

/** Angle Sun–Earth–planet (deg) and side: "east" = evening sky, "west" = morning sky. */
export function elongation(id, jd) {
  const earth = heliocentric("earth", jd);
  const planet = vec.sub(heliocentric(id, jd), earth);
  const sun = vec.scale(earth, -1);
  const angle = vec.angle(planet, sun);
  const dLon = wrap180(eclipticLonLat(planet).lon - eclipticLonLat(sun).lon);
  return { angle, side: dLon >= 0 ? "east" : "west" };
}

function bisect(f, lo, hi, iterations = 40) {
  let flo = f(lo);
  for (let i = 0; i < iterations; i += 1) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (Math.sign(fm) === Math.sign(flo)) {
      lo = mid;
      flo = fm;
    } else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Oppositions: the planet's heliocentric longitude equals the Earth's. */
export function findOppositions(id, startJd, endJd, step = 4) {
  const f = (jd) => wrap180(eclipticLonLat(heliocentric(id, jd)).lon - eclipticLonLat(heliocentric("earth", jd)).lon);
  const out = [];
  let a = startJd;
  let fa = f(a);
  for (let b = a + step; b <= endJd; b += step) {
    const fb = f(b);
    if (Math.sign(fa) !== Math.sign(fb) && Math.abs(fa - fb) < 90) out.push({ type: "opposition", body: id, jd: bisect(f, a, b) });
    a = b;
    fa = fb;
  }
  return out;
}

function goldenMax(f, lo, hi, iterations = 40) {
  const g = (Math.sqrt(5) - 1) / 2;
  let c = hi - g * (hi - lo);
  let d = lo + g * (hi - lo);
  let fc = f(c);
  let fd = f(d);
  for (let i = 0; i < iterations; i += 1) {
    if (fc > fd) {
      hi = d;
      d = c;
      fd = fc;
      c = hi - g * (hi - lo);
      fc = f(c);
    } else {
      lo = c;
      c = d;
      fc = fd;
      d = lo + g * (hi - lo);
      fd = f(d);
    }
  }
  return (lo + hi) / 2;
}

/** Greatest elongations: local maxima of the Sun–Earth–planet angle. */
export function findGreatestElongations(id, startJd, endJd, step = 1) {
  const f = (jd) => elongation(id, jd).angle;
  const out = [];
  let prev = f(startJd - step);
  let cur = f(startJd);
  for (let jd = startJd; jd <= endJd; jd += step) {
    const next = f(jd + step);
    if (cur > prev && cur >= next) {
      const at = goldenMax(f, jd - step, jd + step);
      const e = elongation(id, at);
      out.push({ type: "elongation", body: id, jd: at, angle: e.angle, side: e.side });
    }
    prev = cur;
    cur = next;
  }
  return out;
}

/** All events from startJd for a number of days, sorted by date. */
export function findEvents(startJd, days = 1100, endLimitJd = Infinity) {
  const end = Math.min(startJd + days, endLimitJd);
  if (!(end > startJd)) return [];
  const events = [
    ...OPPOSITION_BODIES.flatMap((id) => findOppositions(id, startJd, end)),
    ...ELONGATION_BODIES.flatMap((id) => findGreatestElongations(id, startJd, end)),
  ];
  return events.filter((e) => e.jd >= startJd && e.jd <= end).sort((a, b) => a.jd - b.jd);
}
