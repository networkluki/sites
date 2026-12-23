// The playback clock. The whole eruption, however long, is played in RUN seconds at normal speed.
// Pure functions; nothing here returns NaN.
export const RUN = 40; // seconds of playback for the whole eruption
export const SPEEDS = Object.freeze([0.25, 0.5, 1, 2, 4]);
export const DEFAULT_SPEED = 1;
export const FRAME_CAP_MS = 100; // one frame never counts for more (a tab that was asleep does not jump)
const SINGLE_STEP = 0.5; // seconds of playback per press of "Step"
export const STILL = 10; // where the page starts under reduced motion, so that there is something to see

/** The time after a frame: never backwards, never past the end. */
export function advance(time, dtMs, speed) {
  if (!SPEEDS.includes(speed)) throw new RangeError("unknown speed");
  const now = Number.isFinite(time) ? Math.min(RUN, Math.max(0, time)) : 0;
  const dt = typeof dtMs === "number" && Number.isFinite(dtMs) && dtMs > 0 ? Math.min(FRAME_CAP_MS, dtMs) : 0;
  return Math.min(RUN, now + (dt / 1000) * speed);
}
export const stepOnce = (time) => Math.min(RUN, Math.round((time + SINGLE_STEP) * 1000) / 1000);
/** Share of the eruption that has passed. */
export const progress = (time) => Math.min(1, Math.max(0, time / RUN));

/** Reads a speed: exactly one of the speeds as text ("0.25", "1"), or null. */
export function parseSpeed(raw) {
  return typeof raw === "string" ? (SPEEDS.find((s) => String(s) === raw) ?? null) : null;
}
