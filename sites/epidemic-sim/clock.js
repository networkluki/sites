// The clock of the simulation: one step is one hour, and a frame is worth a number of steps that
// depends on the time that has passed, never on the frame rate. Pure functions.
export const HOURS = 24; // steps per day
export const START_HOUR = 12; // the simulation starts at noon, when people are out
export const SPEEDS = Object.freeze([0.25, 0.5, 1, 2, 5, 10]); // days per second
export const DEFAULT_SPEED = 1;
export const COMMUTE_MAX = 1; // faster than this, people are drawn where they are at noon
export const FRAME_CAP_MS = 100; // a tab that was asleep does not jump
export const MAX_DAYS = 365;

/** The part of a frame that counts: 0 for anything that is not a positive number. */
export function frameTime(dtMs) {
  if (typeof dtMs !== "number" || !Number.isFinite(dtMs) || dtMs <= 0) return 0;
  return Math.min(FRAME_CAP_MS, dtMs);
}
/** How many hours a frame is worth, and the part of an hour that is left over: { steps, rest }. */
export function advance(rest, dtMs, speed) {
  if (!SPEEDS.includes(speed)) throw new RangeError("unknown speed");
  const saved = Number.isFinite(rest) && rest > 0 ? Math.min(rest, 1) : 0;
  const hours = saved + (frameTime(dtMs) / 1000) * speed * HOURS;
  const steps = Math.floor(hours + 1e-9);
  return { steps, rest: Math.max(0, hours - steps) };
}
/** Reads a speed: exactly one of the speeds as text ("0.25", "1"), or null. */
export function parseSpeed(raw) {
  return SPEEDS.find((s) => String(s) === raw) ?? null;
}
