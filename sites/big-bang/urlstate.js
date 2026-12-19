// The page state in the URL hash, for example "#s=age&h0=70&om=0.3&z=2" or "#s=timeline&e=bbn".
// The hash is untrusted: every key is checked against an allowlist and every value against a list
// or a range. Anything else is ignored and reported (fail closed). A hash without "=" (such as
// "#main" or "#src-planck2018") is a plain link to a place in the page, not state.
import { MAX_TEMPERATURE, MIN_TEMPERATURE } from "./blackbody.js?v=e6bed3822c";
import { LIMITS, PRESETS } from "./cosmology.js?v=e6bed3822c";
import { GALAXY_COUNT, MAX_SCALE, MIN_SCALE, SCALE_STEP } from "./galaxies.js?v=e6bed3822c";
import { EPOCH_IDS, LINE_IDS, NAV_IDS } from "./story.js?v=e6bed3822c";

export const MAX_HASH = 200;

const oneOf = (list) => (raw) => (list.includes(raw) ? raw : null);
const int = (min, max, step = 1) => (raw) => {
  if (!/^\d{1,5}$/.test(raw)) return null;
  const value = Number(raw);
  return value >= min && value <= max && (value - min) % step === 0 ? value : null;
};
// A plain decimal number with at most `decimals` decimals, inside [min, max].
const decimal = (min, max, decimals) => (raw) => {
  if (raw.length > 12 || !new RegExp(`^\\d{1,6}(?:\\.\\d{1,${decimals}})?$`).test(raw)) return null;
  const value = Number(raw);
  return value >= min && value <= max ? value : null;
};

const PLANCK = PRESETS[0];

// key: { section it belongs to (null = all), initial value, parse }.
export const PARAMS = Object.freeze({
  s: { section: null, initial: "what", parse: oneOf(NAV_IDS) },
  e: { section: "timeline", initial: "today", parse: oneOf(EPOCH_IDS) },
  home: { section: "expansion", initial: 0, parse: int(0, GALAXY_COUNT - 1) },
  a: { section: "expansion", initial: 100, parse: int(Math.round(MIN_SCALE * 100), Math.round(MAX_SCALE * 100), Math.round(SCALE_STEP * 100)) },
  line: { section: "expansion", initial: LINE_IDS[0], parse: oneOf(LINE_IDS) },
  zr: { section: "expansion", initial: 1, parse: decimal(LIMITS.z.min, LIMITS.z.max, 3) },
  temp: { section: "evidence", initial: 2.725, parse: decimal(MIN_TEMPERATURE, MAX_TEMPERATURE, 3) },
  h0: { section: "age", initial: PLANCK.h0, parse: decimal(LIMITS.h0.min, LIMITS.h0.max, 2) },
  om: { section: "age", initial: PLANCK.omegaM, parse: decimal(LIMITS.omegaM.min, LIMITS.omegaM.max, 4) },
  z: { section: "age", initial: 1, parse: decimal(LIMITS.z.min, LIMITS.z.max, 3) },
  rad: { section: "age", initial: 1, parse: int(0, 1) },
});
export const KEYS = Object.freeze(Object.keys(PARAMS));

export function defaultState() {
  return Object.fromEntries(KEYS.map((key) => [key, PARAMS[key].initial]));
}

/**
 * Reads a hash. Returns { state, given, invalid, plain }: state has every key (defaults where
 * absent or invalid), given lists the valid keys found and invalid the keys that were rejected
 * (unknown keys included, shortened). plain is true for a hash without "=".
 */
export function parseHash(hash) {
  const state = defaultState();
  const given = [];
  const invalid = [];
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  if (!text.includes("=")) return { state, given, invalid, plain: true };
  if (text.length > MAX_HASH) return { state, given, invalid: ["(too long)"], plain: false };
  let params;
  try {
    params = new URLSearchParams(text);
  } catch {
    return { state, given, invalid: ["(unreadable)"], plain: false };
  }
  const seen = new Set();
  for (const [key, raw] of params) {
    if (seen.has(key)) continue;
    seen.add(key);
    const value = Object.hasOwn(PARAMS, key) ? PARAMS[key].parse(raw) : null;
    if (value === null) {
      invalid.push(Object.hasOwn(PARAMS, key) ? key : String(key).replace(/[^\w-]/g, "?").slice(0, 12) || "?");
    } else {
      state[key] = value;
      given.push(key);
    }
  }
  return { state, given, invalid, plain: false };
}

/** Builds a hash: the section, plus that section's settings where they differ from the defaults. */
export function formatHash(state) {
  const section = PARAMS.s.parse(String(state?.s)) ?? PARAMS.s.initial;
  const parts = [`s=${section}`];
  for (const key of KEYS) {
    const param = PARAMS[key];
    if (key === "s" || param.section !== section) continue;
    const value = param.parse(String(state[key]));
    if (value !== null && value !== param.initial) parts.push(`${key}=${value}`);
  }
  return `#${parts.join("&")}`;
}

/** The id of a plain fragment ("#src-planck2018" → "src-planck2018") if it is a safe id, else null. */
export function plainTarget(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  return /^[a-z][\w-]{0,60}$/i.test(text) ? text : null;
}
