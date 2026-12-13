// Simulation clock: speeds, advancing, clamping to the valid range and parsing the
// date/time inputs (UTC). Pure functions.
import { DAY_MS, VALID_END_MS, VALID_START_MS } from "./orbits.js";

export const SPEEDS = Object.freeze([
  { id: "1s", seconds: 1 },
  { id: "1h", seconds: 3600 },
  { id: "1d", seconds: 86_400 },
  { id: "1w", seconds: 7 * 86_400 },
  { id: "1mo", seconds: (365.25 / 12) * 86_400 },
  { id: "1y", seconds: 365.25 * 86_400 },
]);
export const DEFAULT_SPEED = "1d";

export function speedById(id) {
  return SPEEDS.find((s) => s.id === id) ?? null;
}

export function clampDate(ms) {
  if (!Number.isFinite(ms)) return VALID_START_MS;
  return Math.min(VALID_END_MS, Math.max(VALID_START_MS, ms));
}

/**
 * Advance the clock by a real-time step. direction is +1 or −1. Returns the new time
 * and which limit (if any) was reached.
 */
export function advanceTime(ms, dtSeconds, speedSeconds, direction = 1) {
  const dt = Math.min(0.25, Math.max(0, Number.isFinite(dtSeconds) ? dtSeconds : 0)); // cap after long frames
  const next = ms + (direction < 0 ? -1 : 1) * dt * speedSeconds * 1000;
  if (next <= VALID_START_MS) return { ms: VALID_START_MS, limit: "start" };
  if (next >= VALID_END_MS) return { ms: VALID_END_MS, limit: "end" };
  return { ms: next, limit: null };
}

/** Parse "YYYY-MM-DD" and optional "HH:MM" as UTC within the valid range, or null. */
export function parseDateTime(dateText, timeText = "00:00") {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateText ?? "").trim());
  const t = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(timeText || "00:00").trim());
  if (!d || !t) return null;
  const [y, mo, day, h, mi, s] = [d[1], d[2], d[3], t[1], t[2], t[3] ?? "0"].map(Number);
  if (h > 23 || mi > 59 || s > 59) return null;
  const ms = Date.UTC(y, mo - 1, day, h, mi, s);
  const check = new Date(ms);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== day) return null;
  if (ms < VALID_START_MS || ms > VALID_END_MS) return null;
  return ms;
}

const pad = (n, w = 2) => String(n).padStart(w, "0");
export function isoDate(ms) {
  const d = new Date(ms);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
export function isoTime(ms) {
  const d = new Date(ms);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** Start of the UTC day. */
export function startOfDay(ms) {
  return Math.floor(ms / DAY_MS) * DAY_MS;
}
