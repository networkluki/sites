// Pure echo-sounder maths. No DOM access, so Node can unit-test it.
//
// Sound travels at about 1,500 m/s in seawater (NOAA Ocean Exploration). The real speed
// varies by a few percent with temperature, salinity and pressure, so every time shown
// on the page is labelled as approximate. An echo sounder measures the two-way travel
// time: the ping goes out, reflects and comes back, so t = 2 · distance / speed.
import { MAX_DEPTH, clampDepth } from "./depth.js";

export const SOUND_SPEED = 1500; // m/s, typical value for seawater
export const SONAR_PLAYBACK = 8; // the animation and the echo sound run this many times faster
export const TRACE_MAX_SECONDS = 15; // time axis of the trace: just above 2 · 10,935 / 1,500

export function twoWaySeconds(distance, speed = SOUND_SPEED) {
  const d = Number(distance);
  const v = Number(speed);
  if (!Number.isFinite(d) || d < 0 || !(v > 0) || !Number.isFinite(v)) return null;
  return (2 * d) / v;
}

// Echo times from a depth to the seafloor below (the bottom of this page's column, the
// Challenger Deep) and to the surface above.
export function sonarReadings(depth, floor = MAX_DEPTH, speed = SOUND_SPEED) {
  const d = clampDepth(depth);
  const toBottom = Math.max(0, clampDepth(floor) - d);
  return {
    toBottom,
    toSurface: d,
    bottomSeconds: twoWaySeconds(toBottom, speed),
    surfaceSeconds: twoWaySeconds(d, speed),
  };
}

// Horizontal position on the trace for a time in seconds.
export function traceX(seconds, width, max = TRACE_MAX_SECONDS) {
  const s = Number(seconds);
  if (!Number.isFinite(s) || !(max > 0)) return 0;
  return Math.min(1, Math.max(0, s / max)) * width;
}

// Decide which echo marks to redraw. Each cached position only changes when its
// transform is actually written, so small steps accumulate until they reach the
// threshold (otherwise a slow descent would never move the marks).
export function echoWrites(shown, s, b, threshold = 0.5) {
  const writeS = Math.abs(s - shown.s) >= threshold;
  const writeB = Math.abs(b - shown.b) >= threshold;
  return { writeS, writeB, shown: { s: writeS ? s : shown.s, b: writeB ? b : shown.b } };
}
