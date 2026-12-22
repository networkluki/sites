// The simulation clock: a fixed time step with an accumulator, so the result does not depend on
// the frame rate. Pure functions; nothing here returns NaN.
export const STEP = 1 / 240; // seconds of playback per physics step, in every scene
export const SPEEDS = Object.freeze([0.1, 0.25, 0.5, 1, 2, 4]);
export const DEFAULT_SPEED = 1;
export const FRAME_CAP_MS = 100; // one frame never counts for more (a tab that was asleep does not jump)
export const SINGLE_STEP = 12; // physics steps per press of "Step" (0.05 s)

/** The part of a frame that counts: 0 for anything that is not a positive number, at most FRAME_CAP_MS. */
export function frameTime(dtMs) {
  if (typeof dtMs !== "number" || !Number.isFinite(dtMs) || dtMs <= 0) return 0;
  return Math.min(FRAME_CAP_MS, dtMs);
}

/** How many physics steps a frame is worth, and what is left over: { steps, rest } (seconds). */
export function advance(rest, dtMs, speed) {
  if (!SPEEDS.includes(speed)) throw new RangeError("unknown speed");
  const saved = Number.isFinite(rest) && rest > 0 ? Math.min(rest, STEP) : 0;
  const time = saved + (frameTime(dtMs) / 1000) * speed;
  const steps = Math.floor(time / STEP + 1e-9);
  return { steps, rest: Math.max(0, time - steps * STEP) };
}

/** Reads a speed: exactly one of the speeds as text ("0.25", "1"), or null. */
export function parseSpeed(raw) {
  return typeof raw === "string" ? (SPEEDS.find((s) => String(s) === raw) ?? null) : null;
}
