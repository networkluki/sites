// Stored view preferences: strict validation so corrupt or tampered data never
// reaches the page. Pure functions.
import { SPEEDS, DEFAULT_SPEED } from "./time.js";

export const DEFAULT_PREFS = Object.freeze({ scale: "visible", labels: true, orbits: true, highlight: false, lagrange: false, speed: DEFAULT_SPEED });
const BOOLEAN_KEYS = ["labels", "orbits", "highlight", "lagrange"];

/**
 * Parse stored preferences. Returns { prefs, corrupt }: corrupt is true when the text
 * was present but not a valid JSON object (the caller backs it up). Unknown keys and
 * invalid values fall back to the defaults.
 */
export function parsePrefs(raw) {
  if (raw === null || raw === undefined || raw === "") return { prefs: { ...DEFAULT_PREFS }, corrupt: false };
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { prefs: { ...DEFAULT_PREFS }, corrupt: true };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return { prefs: { ...DEFAULT_PREFS }, corrupt: true };
  const prefs = { ...DEFAULT_PREFS };
  if (data.scale === "visible" || data.scale === "true") prefs.scale = data.scale;
  for (const key of BOOLEAN_KEYS) if (typeof data[key] === "boolean") prefs[key] = data[key];
  if (SPEEDS.some((s) => s.id === data.speed)) prefs.speed = data.speed;
  return { prefs, corrupt: false };
}

export function serializePrefs(prefs) {
  const out = {};
  for (const key of Object.keys(DEFAULT_PREFS)) out[key] = prefs[key];
  return JSON.stringify(out);
}
