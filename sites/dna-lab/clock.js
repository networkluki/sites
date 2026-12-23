// Time in the animations. Every animation is a list of steps; the position is a number between 0 and
// the last step. Pure functions; nothing here returns NaN.
export const SPEEDS = Object.freeze([0.25, 0.5, 1, 2, 4, 8]);
export const DEFAULT_SPEED = 1;
export const FRAME_CAP_MS = 100; // one frame never counts for more (a tab that was asleep does not jump)

/** The part of a frame that counts: 0 for anything that is not a positive number, at most FRAME_CAP_MS. */
export function frameTime(dtMs) {
  if (typeof dtMs !== "number" || !Number.isFinite(dtMs) || dtMs <= 0) return 0;
  return Math.min(FRAME_CAP_MS, dtMs);
}
/** The new position after a frame: rate is in steps per second at speed 1. */
export function advance(pos, dtMs, speed, rate, last) {
  if (!SPEEDS.includes(speed)) throw new RangeError("unknown speed");
  return Math.min(last, Math.max(0, pos) + (frameTime(dtMs) / 1000) * speed * rate);
}
/** The next whole step after pressing Step. */
export const nextStep = (pos, last) => Math.min(last, Math.floor(pos + 1e-9) + 1);
/** Reads a speed: exactly one of the speeds as text ("0.25", "1"), or null. */
export function parseSpeed(raw) {
  return typeof raw === "string" ? (SPEEDS.find((s) => String(s) === raw) ?? null) : null;
}
