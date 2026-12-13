// Seasons and day/night geometry for the Earth panel: the Sun's ecliptic longitude
// from the simulated Earth position, declination (subsolar latitude), day length and
// the subsolar point (using the USNO approximate GMST). Pure functions.
import { heliocentric } from "./ephemeris.js";
import { DEG, OBLIQUITY_J2000, centuriesSinceJ2000, eclipticLonLat, wrap180, wrap360 } from "./orbits.js";

/** General precession in longitude, IAU 2006: 5028.796195″ per Julian century. */
export const PRECESSION_DEG_PER_CENTURY = 5028.796195 / 3600;

/** Geocentric ecliptic longitude of the Sun (deg), referred to the equinox of date
 *  (the J2000 longitude plus precession), so equinoxes and solstices fall on time. */
export function sunLongitude(jd) {
  return wrap360(eclipticLonLat(heliocentric("earth", jd)).lon + 180 + PRECESSION_DEG_PER_CENTURY * centuriesSinceJ2000(jd));
}

/** Declination of the Sun (deg) = latitude where it is overhead at noon. */
export function solarDeclination(jd) {
  return Math.asin(Math.sin(OBLIQUITY_J2000 * DEG) * Math.sin(sunLongitude(jd) * DEG)) / DEG;
}

/** Geometric day length in hours at a latitude (ignores refraction and the Sun's size). */
export function dayLengthHours(latDeg, decDeg) {
  const x = -Math.tan(latDeg * DEG) * Math.tan(decDeg * DEG);
  if (x <= -1) return 24;
  if (x >= 1) return 0;
  return (2 * Math.acos(x)) / DEG / 15;
}

/** Astronomical season in a hemisphere from the Sun's longitude. */
export function season(lambdaDeg, hemisphere = "north") {
  const names = ["spring", "summer", "autumn", "winter"];
  const index = Math.floor(wrap360(lambdaDeg) / 90);
  return names[hemisphere === "south" ? (index + 2) % 4 : index];
}

/** USNO approximate Greenwich mean sidereal time in degrees. */
export function gmstDegrees(jd) {
  return wrap360(15 * (18.697375 + 24.065709824279 * (jd - 2451545.0)));
}

/** Subsolar point (deg, east longitude positive). */
export function subsolarPoint(jd) {
  const lambda = sunLongitude(jd) * DEG;
  const eps = OBLIQUITY_J2000 * DEG;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda)) / DEG;
  return { lat: solarDeclination(jd), lon: wrap180(ra - gmstDegrees(jd)) };
}

/** Is a point (deg) in daylight? Sun's elevation > 0 (geometric). */
export function isDay(latDeg, lonDeg, sub) {
  const c = Math.sin(latDeg * DEG) * Math.sin(sub.lat * DEG) + Math.cos(latDeg * DEG) * Math.cos(sub.lat * DEG) * Math.cos((lonDeg - sub.lon) * DEG);
  return c > 0;
}
