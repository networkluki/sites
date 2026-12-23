// The playback clock: how many packets a frame is worth. The packets carry their own (simulated)
// times; playback sends them one after another at an even pace. Pure.
export const SPEEDS = Object.freeze([0.5, 1, 2, 5, 20]);
export const DEFAULT_SPEED = 1;
export const INTERVAL_MS = 1000; // between two packets at speed 1
export const FRAME_CAP_MS = 200; // one frame never counts for more (a tab that was asleep does not jump)
export const MAX_PER_FRAME = 8;

/** { count, rest }: packets to send now, and the time (ms at speed 1) that is left over. */
export function advance(rest, dtMs, speed) {
  if (!SPEEDS.includes(speed)) throw new RangeError("unknown speed");
  const dt = typeof dtMs === "number" && Number.isFinite(dtMs) && dtMs > 0 ? Math.min(FRAME_CAP_MS, dtMs) : 0;
  const time = (Number.isFinite(rest) && rest > 0 ? Math.min(rest, INTERVAL_MS) : 0) + dt * speed;
  const count = Math.min(MAX_PER_FRAME, Math.floor(time / INTERVAL_MS));
  return { count, rest: Math.min(INTERVAL_MS - 1e-6, time - count * INTERVAL_MS) };
}
/** How long one packet travels on the screen, in ms. */
export const travelTime = (speed) => Math.max(260, Math.min(INTERVAL_MS / speed, 1600) * 0.9);
/** Reads a speed: exactly one of the speeds as text, or null. */
export const parseSpeed = (raw) => (typeof raw === "string" ? (SPEEDS.find((s) => String(s) === raw) ?? null) : null);
