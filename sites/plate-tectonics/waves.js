// Earthquake waves on a flat map in km, with one speed for each kind of wave; finding the epicentre
// from three stations; and what a step in magnitude means. Pure.
import { makeRandom } from "./prng.js?v=7074266cf0";

export const VP = 6; // km/s, a round value for hard rock in the crust
export const VS = 3.5;
export const AREA = Object.freeze({ width: 420, height: 300 });
export const STATIONS = Object.freeze([
  Object.freeze({ id: "A", x: 70, y: 70 }),
  Object.freeze({ id: "B", x: 360, y: 95 }),
  Object.freeze({ id: "C", x: 165, y: 255 }),
]);
export const TRACE_SECONDS = 120;
export const GAP_MAX = 50; // the longest S minus P that can be set, seconds
export const SEED_MAX = 9999;

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** Arrival times in seconds after the earthquake: { p, s, gap }. */
export const arrivals = (km) => ({ p: km / VP, s: km / VS, gap: km / VS - km / VP });
/** The distance that gives a certain time between S and P: gap · Vp·Vs / (Vp − Vs). */
export const distanceFromGap = (seconds) => (Math.max(0, seconds) * VP * VS) / (VP - VS);

/** A hidden earthquake for a seed, at least 40 km from every station. */
export function makeQuake(seed) {
  const random = makeRandom(seed);
  for (let i = 0; i < 100; i += 1) {
    const q = { x: 30 + (AREA.width - 60) * random(), y: 30 + (AREA.height - 60) * random() };
    if (STATIONS.every((s) => dist(s, q) >= 40)) return q;
  }
  return { x: 220, y: 160 };
}
/** The ground's movement at a station, -1 … 1, `time` seconds after the earthquake. */
export function wiggle(time, km, station = 0) {
  const { p, s } = arrivals(km);
  const wave = (x, f) => Math.sin(x * f + station) * 0.6 + Math.sin(x * f * 1.7 + 2 * station) * 0.4;
  let v = 0.025 * wave(time, 7.3);
  if (time >= p) v += 0.24 * wave(time - p, 6.1) * Math.exp(-(time - p) / 9);
  if (time >= s) v += 0.85 * wave(time - s, 3.7) * Math.exp(-(time - s) / 13);
  return Math.max(-1, Math.min(1, v));
}
/**
 * The point that fits the distances to the stations best: a straight solution of the circles' equations
 * followed by Gauss–Newton steps. Returns { x, y, miss } (miss = mean error in km), or null.
 */
export function locate(stations, distances) {
  if (stations.length < 3 || distances.length !== stations.length || !distances.every((d) => Number.isFinite(d) && d >= 0)) return null;
  const solve = (rows) => {
    let [a, b, c, d, e] = [0, 0, 0, 0, 0];
    for (const [x, y, r] of rows) {
      a += x * x;
      b += x * y;
      c += y * y;
      d += x * r;
      e += y * r;
    }
    const det = a * c - b * b;
    return Math.abs(det) < 1e-9 ? null : [(d * c - b * e) / det, (a * e - b * d) / det];
  };
  // Circle i minus circle 0 is a straight line.
  const [s0, d0] = [stations[0], distances[0]];
  const start = solve(stations.slice(1).map((s, i) => [2 * (s.x - s0.x), 2 * (s.y - s0.y), d0 ** 2 - distances[i + 1] ** 2 + s.x ** 2 - s0.x ** 2 + s.y ** 2 - s0.y ** 2]));
  if (!start) return null;
  let [x, y] = start;
  for (let i = 0; i < 25; i += 1) {
    const step = solve(stations.map((s, k) => {
      const r = Math.max(1e-6, Math.hypot(x - s.x, y - s.y));
      return [(x - s.x) / r, (y - s.y) / r, distances[k] - r];
    }));
    if (!step) break;
    x += Math.max(-100, Math.min(100, step[0]));
    y += Math.max(-100, Math.min(100, step[1]));
  }
  if (!Number.isFinite(x + y)) return null;
  return { x, y, miss: stations.reduce((sum, s, k) => sum + Math.abs(Math.hypot(x - s.x, y - s.y) - distances[k]), 0) / stations.length };
}

// --- Magnitude ---
export const MAG = Object.freeze({ min: 2, max: 9.5, step: 0.1 });
export const clampMagnitude = (m, def = 6) => (typeof m === "number" && Number.isFinite(m) ? Math.round(Math.min(MAG.max, Math.max(MAG.min, m)) * 10) / 10 : def);
/** How many times more energy magnitude b has than a: 10^(1.5·Δ), about 32 for one step. */
export const energyRatio = (a, b) => 10 ** (1.5 * (b - a));
/** How many times bigger the movement on a seismogram is: 10^Δ. */
export const swingRatio = (a, b) => 10 ** (b - a);
/** Seismic moment in newton metres: from M = 2/3 · (log₁₀ M₀ − 16.1), with M₀ in dyne centimetres. */
export const seismicMoment = (m) => 10 ** (1.5 * m + 16.1 - 7);
