// The page state in the URL hash, e.g. "#s=size&m=sgra" or "#s=evidence&p=16.05&a=1030&e=0.88".
// The hash is untrusted: every key and value is checked against an allowlist or a range; anything
// else is ignored and reported (fail closed), and defaults are used.
import { linkNumber } from "./format.js?v=4fe26551bd";
import { ECCENTRICITY_RANGE } from "./physics.js?v=4fe26551bd";
import { AXIS_RANGE_AU, DISTANCE_RANGE, HAWKING_LOG_RANGE, OBJECT_IDS, ORBIT_PRESET_IDS, PERIOD_RANGE_YEARS, SIZE_PRESETS, SIZE_RANGE_SOLAR, TIDAL_PRESETS } from "./presets.js?v=4fe26551bd";
import { VIEW_IDS } from "./sections.js?v=4fe26551bd";

export const KEYS = Object.freeze(["s", "m", "r", "t", "o", "p", "a", "e", "h"]);
export const MAX_HASH = 120;

export function defaultState() {
  return { s: VIEW_IDS[0], m: null, r: null, t: null, o: null, p: null, a: null, e: null, h: null };
}

/** A plain decimal number ("16.05", no sign, no exponent) inside [min, max]; otherwise null. */
export function parseDecimal(raw, min, max) {
  if (typeof raw !== "string" || !/^\d{1,7}(\.\d{1,6})?$/.test(raw)) return null;
  const value = Number(raw);
  return value >= min && value <= max ? value : null;
}

/** The size demo's mass: a preset id, or log10 of the mass in solar masses such as "6.63" or "-5.5". */
export function parseMass(raw) {
  if (typeof raw !== "string") return null;
  if (SIZE_PRESETS.includes(raw)) return raw;
  if (!/^-?\d{1,2}(\.\d{1,2})?$/.test(raw)) return null;
  const log = Number(raw);
  return log >= Math.log10(SIZE_RANGE_SOLAR[0]) && log <= Math.log10(SIZE_RANGE_SOLAR[1]) ? log : null;
}

/**
 * Reads a hash. Returns { state, given, invalid }: state has every key (defaults where absent or
 * invalid), given lists the valid keys found, invalid the keys that were present but rejected
 * (unknown keys included). A hash without "=" (such as "#main") is a plain fragment link.
 */
export function parseHash(hash) {
  const state = defaultState();
  const given = [];
  const invalid = [];
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  if (!text.includes("=")) return { state, given, invalid };
  if (text.length > MAX_HASH) return { state, given, invalid: ["(too long)"] };
  let params;
  try {
    params = new URLSearchParams(text);
  } catch {
    return { state, given, invalid: ["(unreadable)"] };
  }
  const seen = new Set();
  for (const [key, raw] of params) {
    if (seen.has(key)) continue;
    seen.add(key);
    let value = null;
    if (key === "s") value = VIEW_IDS.includes(raw) ? raw : null;
    else if (key === "m") value = parseMass(raw);
    else if (key === "r") value = parseDecimal(raw, DISTANCE_RANGE[0], DISTANCE_RANGE[1]);
    else if (key === "t") value = TIDAL_PRESETS.includes(raw) && OBJECT_IDS.includes(raw) ? raw : null;
    else if (key === "o") value = ORBIT_PRESET_IDS.includes(raw) ? raw : null;
    else if (key === "p") value = parseDecimal(raw, PERIOD_RANGE_YEARS[0], PERIOD_RANGE_YEARS[1]);
    else if (key === "a") value = parseDecimal(raw, AXIS_RANGE_AU[0], AXIS_RANGE_AU[1]);
    else if (key === "e") value = parseDecimal(raw, ECCENTRICITY_RANGE[0], ECCENTRICITY_RANGE[1]);
    else if (key === "h") value = parseDecimal(raw, HAWKING_LOG_RANGE[0], HAWKING_LOG_RANGE[1]);
    if (value === null) {
      invalid.push(KEYS.includes(key) ? key : String(key).slice(0, 20));
    } else {
      state[key] = value;
      given.push(key);
    }
  }
  return { state, given, invalid };
}

// Which demo settings belong to which section; other settings are left out of that section's link.
const SETTINGS = Object.freeze({ size: ["m"], time: ["r"], falling: ["t"], evidence: ["o", "p", "a", "e"], hawking: ["h"] });

/** Builds a hash with the section and only the settings that belong to it. */
export function formatHash(state) {
  const params = new URLSearchParams();
  const view = VIEW_IDS.includes(state.s) ? state.s : VIEW_IDS[0];
  params.set("s", view);
  for (const key of SETTINGS[view] ?? []) {
    const value = state[key];
    if (value === null || value === undefined) continue;
    if (state.o && ["p", "a", "e"].includes(key)) continue; // a named orbit preset replaces the three numbers
    const text = typeof value === "number" ? (key === "m" ? String(Number(value.toFixed(2))) : linkNumber(value)) : String(value);
    if (text && parseHash(`#${key}=${text}`).given.length === 1) params.set(key, text);
  }
  return `#${params.toString()}`;
}
