// Travel-time, age and weight maths for the interactive tools. Pure functions.
import { C_KM_S, DAY_MS } from "./orbits.js";

/** Reference speeds. New Horizons: NASA gives its launch speed as about 58,500 km/h
 *  (36,400 mph), the fastest launch from Earth; it later slowed down. */
export const TRAVEL_SPEEDS = Object.freeze([
  { id: "light", kmPerSecond: C_KM_S },
  { id: "newHorizons", kmPerSecond: 58_500 / 3600 },
  { id: "jet", kmPerSecond: 900 / 3600 },
  { id: "car", kmPerSecond: 100 / 3600 },
]);

/** Seconds needed to cover a distance at a constant speed. */
export function travelSeconds(distanceKm, kmPerSecond) {
  if (!(distanceKm >= 0) || !(kmPerSecond > 0)) throw new RangeError("travelSeconds: need distance ≥ 0 and speed > 0");
  return distanceKm / kmPerSecond;
}

export function lightSeconds(distanceKm) {
  return travelSeconds(distanceKm, C_KM_S);
}

export function travelTimes(distanceKm) {
  return TRAVEL_SPEEDS.map((s) => ({ id: s.id, seconds: travelSeconds(distanceKm, s.kmPerSecond) }));
}

export const MIN_BIRTH_MS = Date.UTC(1900, 0, 1);
export const WEIGHT_RANGE = Object.freeze({ min: 1, max: 500 });

/** Parse a YYYY-MM-DD birth date; returns { ms } or { error: "format" | "range" }. */
export function parseBirthDate(text, nowMs) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text ?? "").trim());
  if (!m) return { error: "format" };
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(y, mo - 1, d);
  const check = new Date(ms);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return { error: "format" };
  if (ms < MIN_BIRTH_MS || ms > nowMs) return { error: "range" };
  return { ms };
}

/** Parse a weight in kg (accepts a decimal comma); returns { value } or { error }. */
export function parseWeight(text) {
  const s = String(text ?? "").trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(s)) return { error: "format" };
  const value = Number(s);
  if (value < WEIGHT_RANGE.min || value > WEIGHT_RANGE.max) return { error: "range" };
  return { value };
}

/** Age in a body's years, plus days until the next birthday there. */
export function ageOnBody(birthMs, nowMs, periodDays) {
  if (!(periodDays > 0) || !(nowMs >= birthMs)) throw new RangeError("ageOnBody: invalid input");
  const days = (nowMs - birthMs) / DAY_MS;
  const years = days / periodDays;
  const next = Math.ceil(years + 1e-12);
  return { years, daysToNext: (next - years) * periodDays };
}

/** What a scale calibrated on Earth would show on another body. */
export function weightOn(massKg, gravity, earthGravity = 9.8) {
  if (!(massKg > 0) || !(gravity > 0) || !(earthGravity > 0)) throw new RangeError("weightOn: invalid input");
  return (massKg * gravity) / earthGravity;
}
