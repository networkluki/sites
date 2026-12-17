// The scenario in the URL hash, e.g. "#type=stony&d=60&rho=3000&v=17&a=45&lat=59.35&lon=18.1".
// The hash is untrusted: every key is checked against an allowlist and every value against a
// list of allowed values, a set of allowed values or a numeric range. Anything else is ignored
// and reported, and the current value is kept (fail closed). Pure, no DOM.
import { CATEGORIES } from "./effects.js?v=1838b64ad6";
import { CLOSE_KM } from "./geo.js?v=1838b64ad6";
import { IMPACTOR_KINDS, LIMITS } from "./physics.js?v=1838b64ad6";
import { PLACE_IDS } from "./places.js?v=1838b64ad6";
import { SCENARIO_IDS } from "./scenarios.js?v=1838b64ad6";

const enumOf = (values) => ({ kind: "enum", values });
const numOf = (min, max, decimals) => ({ kind: "num", min, max, decimals });
// A set of allowed values written as "a.b.c" (each at most once, kept in the allowed order), or
// "none" for the empty set.
const setOf = (values) => ({ kind: "set", values });

export const TARGET_CHOICES = Object.freeze(["auto", "crystalline", "sedimentary", "water"]);
export const MAP_CHOICES = Object.freeze(["auto", "nordic", "world", "close"]);
export const RING_MODES = Object.freeze(["main", "all"]);
export const MAX_DISTANCE_KM = 20015;

export const SPEC = Object.freeze({
  s: enumOf(SCENARIO_IDS),
  type: enumOf(IMPACTOR_KINDS),
  d: numOf(LIMITS.diameter.min, LIMITS.diameter.max, 2),
  rho: numOf(LIMITS.density.min, LIMITS.density.max, 0),
  v: numOf(LIMITS.speed.min, LIMITS.speed.max, 2),
  a: numOf(LIMITS.angle.min, LIMITS.angle.max, 1),
  lat: numOf(-90, 90, 2),
  lon: numOf(-180, 180, 2),
  p: enumOf(PLACE_IDS),
  t: enumOf(TARGET_CHOICES),
  w: numOf(LIMITS.waterDepth.min, LIMITS.waterDepth.max, 0),
  r: numOf(1, MAX_DISTANCE_KM, 1),
  map: enumOf(MAP_CHOICES),
  // Added in version 2 (after the original keys, so older links read and write as before):
  z: numOf(CLOSE_KM.min, CLOSE_KM.max, 2), // close-up: km from the centre to the edge
  rings: enumOf(RING_MODES), // ring detail: the main zones or all levels
  cats: setOf(CATEGORIES), // ring categories shown in "All levels"
});
export const KEYS = Object.freeze(Object.keys(SPEC));
export const MAX_HASH = 600;

// Plain decimal numbers only: no exponents, no hex, no "Infinity", at most 6 decimals.
const NUM = /^-?(0|[1-9]\d{0,5})(\.\d{1,6})?$/;

/** Parses one value; returns { ok, value }. Numbers are rounded to the key's decimals. */
export function parseValue(key, raw) {
  const spec = Object.hasOwn(SPEC, key) ? SPEC[key] : null;
  if (!spec || typeof raw !== "string") return { ok: false };
  if (spec.kind === "enum") return spec.values.includes(raw) ? { ok: true, value: raw } : { ok: false };
  if (spec.kind === "set") {
    if (raw === "none") return { ok: true, value: [] };
    const parts = raw.split(".");
    if (parts.some((x) => !spec.values.includes(x)) || new Set(parts).size !== parts.length) return { ok: false };
    return { ok: true, value: spec.values.filter((x) => parts.includes(x)) };
  }
  if (!NUM.test(raw)) return { ok: false };
  const v = Number(raw);
  if (!Number.isFinite(v) || v < spec.min || v > spec.max) return { ok: false };
  const f = 10 ** spec.decimals;
  return { ok: true, value: Math.round(v * f) / f || 0 };
}

/**
 * Reads a hash ("#a=1&b=2" or without "#"). Returns { values, invalid }: values holds only the
 * keys that were present and valid; invalid lists the keys that were present but rejected
 * (unknown keys are ignored silently, repeated keys count once). A hash without "=" is a plain
 * fragment link (such as "#main") and gives nothing.
 */
export function parseHash(hash) {
  const values = {};
  const invalid = [];
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  if (!text.includes("=")) return { values, invalid };
  if (text.length > MAX_HASH) return { values, invalid: ["(too long)"] };
  let params;
  try {
    params = new URLSearchParams(text);
  } catch {
    return { values, invalid: ["(unreadable)"] };
  }
  const seen = new Set();
  for (const [key, raw] of params) {
    if (!Object.hasOwn(SPEC, key) || seen.has(key)) continue;
    seen.add(key);
    const parsed = parseValue(key, raw);
    if (parsed.ok) values[key] = parsed.value;
    else invalid.push(key);
  }
  return { values, invalid };
}

/** Builds a hash from values (keys in SPEC order; missing, null or invalid values left out). */
export function formatHash(values) {
  const params = new URLSearchParams();
  for (const key of KEYS) {
    const v = values[key];
    if (v === null || v === undefined) continue;
    const spec = SPEC[key];
    let raw = String(v);
    if (spec.kind === "num") raw = String(Math.round(v * 10 ** spec.decimals) / 10 ** spec.decimals);
    else if (spec.kind === "set") raw = Array.isArray(v) ? (v.length ? v.join(".") : "none") : "";
    const check = parseValue(key, raw);
    if (!check.ok) continue;
    params.set(key, spec.kind === "set" ? (check.value.length ? check.value.join(".") : "none") : String(check.value));
  }
  const s = params.toString();
  return s ? `#${s}` : "";
}
