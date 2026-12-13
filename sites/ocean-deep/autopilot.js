// Pure maths for the autopilot dive. No DOM access, so Node can unit-test it.
//
// The autopilot descends at the dive clock's rate (metres per minute, see lab.js)
// multiplied by a time speed-up. Each animation frame advances the depth by the
// time since the previous frame; a long gap (a hidden tab, a slow device) is capped
// so the dive never jumps ahead in one leap.
import { MAX_DEPTH, clampDepth } from "./depth.js";

export const MULTIPLIERS = Object.freeze([1, 10, 60, 600]);
export const DEFAULT_MULTIPLIER = 60;
export const MAX_FRAME_MS = 250;
// A jump lands a pixel past its stop, which is up to 2 m on the deepest part of the
// page's scale: a stop this close above counts as the one the reader is at.
export const STOP_TOLERANCE = 3; // m

export function clampMultiplier(value) {
  const n = Number(value);
  return MULTIPLIERS.includes(n) ? n : DEFAULT_MULTIPLIER;
}

// Descent speed in metres per second of real (reader) time.
export function metresPerSecond(ratePerMinute, multiplier) {
  const rate = Number(ratePerMinute);
  const m = Number(multiplier);
  if (!(rate > 0) || !(m > 0) || !Number.isFinite(rate * m)) return 0;
  return (rate * m) / 60;
}

// The depth after one frame of dtMs milliseconds.
export function advanceDepth(depth, ratePerMinute, multiplier, dtMs) {
  const dt = Math.min(MAX_FRAME_MS, Math.max(0, Number.isFinite(dtMs) ? dtMs : 0));
  return clampDepth(clampDepth(depth) + (metresPerSecond(ratePerMinute, multiplier) * dt) / 1000);
}

// Real seconds left until the autopilot reaches the bottom.
export function secondsToBottom(depth, ratePerMinute, multiplier) {
  const speed = metresPerSecond(ratePerMinute, multiplier);
  if (!(speed > 0)) return Infinity;
  return (MAX_DEPTH - clampDepth(depth)) / speed;
}

// Seconds split into hours, minutes and seconds (rounded to the nearest second).
export function splitSeconds(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  const total = Math.round(seconds);
  return { hours: Math.floor(total / 3600), minutes: Math.floor((total % 3600) / 60), seconds: total % 60, total };
}

function sortedStops(stops) {
  return [...new Set(stops.filter(Number.isFinite).map(clampDepth))].sort((a, b) => a - b);
}

// Reduced motion: instead of scrolling, the autopilot jumps from stop to stop.
// A stop counts as passed once the reader is half a metre beyond it.
export function nextStop(depth, stops) {
  const d = clampDepth(depth);
  return sortedStops(stops).find((s) => s > d + 0.5) ?? MAX_DEPTH;
}

export function previousStop(depth, stops) {
  const d = clampDepth(depth);
  return sortedStops(stops).reverse().find((s) => s < d - STOP_TOLERANCE) ?? 0;
}
