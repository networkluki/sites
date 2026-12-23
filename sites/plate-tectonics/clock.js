// The simulation clock: a fixed time step with an accumulator, so that the result does not depend on
// the frame rate. Pure; nothing here returns NaN.
import { DT } from "./tectonics.js?v=7074266cf0";

export const PER_SECOND = 2; // million years per second of playback at 1×
export const SPEEDS = Object.freeze([0.25, 0.5, 1, 2, 4]);
export const DEFAULT_SPEED = 1;
export const FRAME_CAP_MS = 100; // a tab that was asleep does not jump
export const SINGLE_STEP = Math.round(1 / DT); // model steps for a press of "Step": one million years

/** The part of a frame that counts: 0 for anything that is not a positive number, at most FRAME_CAP_MS. */
export function frameTime(ms) {
  return typeof ms === "number" && Number.isFinite(ms) && ms > 0 ? Math.min(FRAME_CAP_MS, ms) : 0;
}
/** Model steps for a frame and the time left over: { steps, rest } (million years). */
export function advance(rest, ms, speed) {
  if (!SPEEDS.includes(speed)) throw new RangeError("unknown speed");
  const saved = Number.isFinite(rest) && rest > 0 ? Math.min(rest, DT) : 0;
  const time = saved + (frameTime(ms) / 1000) * PER_SECOND * speed;
  const steps = Math.floor(time / DT + 1e-9);
  return { steps, rest: Math.max(0, time - steps * DT) };
}
/** Reads a playback speed: exactly one of the speeds as text, or null. */
export const parseSpeed = (raw) => (typeof raw === "string" ? (SPEEDS.find((s) => String(s) === raw) ?? null) : null);
