// The playback clock. Boot time is in milliseconds. Long waits (a 90 second timeout) are shown
// faster. Pure functions, never NaN.
export const SPEEDS = Object.freeze([0.5, 1, 2, 5]);
export const DEFAULT_SPEED = 1;
export const FRAME_CAP_MS = 100; // one frame never counts for more (a tab that was asleep does not jump)
export const LONG_WAIT_MS = 2500; // a longer gap between two messages is shown in this time

export function frameTime(dtMs) {
  if (typeof dtMs !== "number" || !Number.isFinite(dtMs) || dtMs <= 0) return 0;
  return Math.min(FRAME_CAP_MS, dtMs);
}
/** How many times faster boot time runs at time t: 1, or more inside a long gap between messages. */
export function hurry(events, t) {
  let before = 0;
  for (const e of events) {
    if (e.t > t) return Math.max(1, (e.t - before) / LONG_WAIT_MS);
    before = e.t;
  }
  return 1;
}
/** The boot time after a frame. Never passes the next message's gap at the wrong pace. */
export function advance(events, t, dtMs, speed) {
  if (!SPEEDS.includes(speed)) throw new RangeError("unknown speed");
  let left = frameTime(dtMs) * speed;
  let now = Number.isFinite(t) && t > 0 ? t : 0;
  for (const e of events) {
    if (e.t <= now) continue;
    const rate = hurry(events, now);
    const need = (e.t - now) / rate;
    if (need > left) return now + left * rate;
    now = e.t;
    left -= need;
    if (left <= 0) return now;
  }
  return now;
}
/** Reads a speed: exactly one of the speeds as text ("0.5", "2"), or null. */
export function parseSpeed(raw) {
  return typeof raw === "string" ? (SPEEDS.find((s) => String(s) === raw) ?? null) : null;
}
