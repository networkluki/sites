// Settings in the URL hash, e.g. "#view=web&type=orb&radials=28&seed=42". The hash is untrusted:
// every key is checked against an allowlist and every value against a list of allowed values or
// a numeric range; anything else is ignored and reported, and the default is used (fail
// closed). The hash never holds code: the art is shared as settings plus "fp", the code's
// fingerprint (a hash), so a link cannot carry or reveal the code.
import { STYLES } from "./art.js?v=b61332b924";
import { PALETTE_NAMES, SIZE_NAMES } from "./palettes.js?v=b61332b924";
import { MAX_SEED, WEB_PARAMS, WEB_TYPES, defaultWebParams } from "./spiderweb.js?v=b61332b924";
import { LANGUAGES } from "./tokenizer.js?v=b61332b924";

const enumOf = (values, def) => ({ kind: "enum", values, def });
const intOf = (min, max, def) => ({ kind: "int", min, max, def });

export const SPEC = Object.freeze({
  view: enumOf(["code", "web"], "code"),
  style: enumOf(STYLES, "web"),
  palette: enumOf(PALETTE_NAMES, null),
  size: enumOf(SIZE_NAMES, "square"),
  var: intOf(0, 9999, 0),
  syntax: enumOf(["auto", ...LANGUAGES], "auto"),
  fp: { kind: "hex", def: null },
  type: enumOf(WEB_TYPES, "orb"),
  ...Object.fromEntries(
    Object.entries(WEB_PARAMS).map(([key, s]) => [key, Number.isInteger(s.step) ? intOf(s.min, s.max, s.def) : { kind: "num", min: s.min, max: s.max, step: s.step, def: s.def }]),
  ),
  theme: enumOf(PALETTE_NAMES, null),
  wsize: enumOf(SIZE_NAMES, "square"),
  seed: intOf(0, MAX_SEED, defaultWebParams().seed),
});
export const KEYS = Object.freeze(Object.keys(SPEC));
export const MAX_HASH = 2000;

const INT = /^(0|[1-9]\d{0,9})$/;
const NUM = /^(0|[1-9]\d{0,3})(\.\d{1,4})?$/;
const HEX8 = /^[0-9a-f]{8}$/;

const decimals = (step) => (String(step).split(".")[1] ?? "").length;

/** Parses one value; returns { ok, value }. */
export function parseValue(key, raw) {
  const spec = SPEC[key];
  if (!spec || typeof raw !== "string") return { ok: false };
  switch (spec.kind) {
    case "enum":
      return spec.values.includes(raw) ? { ok: true, value: raw } : { ok: false };
    case "hex":
      return HEX8.test(raw) ? { ok: true, value: raw } : { ok: false };
    case "int": {
      if (!INT.test(raw)) return { ok: false };
      const v = Number(raw);
      return v >= spec.min && v <= spec.max ? { ok: true, value: v } : { ok: false };
    }
    case "num": {
      if (!NUM.test(raw)) return { ok: false };
      const v = Number(raw);
      if (!(v >= spec.min && v <= spec.max)) return { ok: false };
      const f = 10 ** decimals(spec.step);
      return { ok: true, value: Math.round(v * f) / f };
    }
    default:
      return { ok: false };
  }
}

export function defaults() {
  return Object.fromEntries(KEYS.map((key) => [key, SPEC[key].def]));
}

/**
 * Reads a hash ("#a=1&b=2" or without "#"). Returns { values, given, invalid }:
 * values has every key (defaults where absent or invalid), given lists the keys that were
 * valid, invalid the keys that were present but rejected. A hash without "=" is a plain
 * fragment link (such as "#main") and gives defaults with nothing given or invalid.
 */
export function parseHash(hash) {
  const values = defaults();
  const given = [];
  const invalid = [];
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  if (!text.includes("=")) return { values, given, invalid };
  if (text.length > MAX_HASH) return { values, given, invalid: ["(too long)"] };
  let params;
  try {
    params = new URLSearchParams(text);
  } catch {
    return { values, given, invalid: ["(unreadable)"] };
  }
  const seen = new Set();
  for (const [key, raw] of params) {
    if (!Object.hasOwn(SPEC, key) || seen.has(key)) continue;
    seen.add(key);
    const parsed = parseValue(key, raw);
    if (parsed.ok) {
      values[key] = parsed.value;
      given.push(key);
    } else {
      invalid.push(key);
    }
  }
  return { values, given, invalid };
}

/** Builds a hash from values (keys in SPEC order, null values left out). */
export function formatHash(values) {
  const params = new URLSearchParams();
  for (const key of KEYS) {
    const v = values[key];
    if (v === null || v === undefined) continue;
    const check = parseValue(key, String(v));
    if (check.ok) params.set(key, String(check.value));
  }
  return `#${params.toString()}`;
}
