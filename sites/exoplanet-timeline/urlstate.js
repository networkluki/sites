// The filter state in the URL hash, for example "#cat=habitable&m=transit&d=2010&q=kepler&sort=desc&hl=1".
// The hash is untrusted: every key is checked against an allowlist and every value against a list or
// a pattern. Anything else is ignored and reported (fail closed). A hash without "=" (such as "#main"
// or "#src-mayor1995") is a plain link to a place in the page, not state.
import { CATEGORIES, METHODS } from "./entries.js?v=1f8c5b05c1";
import { DECADES, MAX_QUERY } from "./logic.js?v=1f8c5b05c1";

export const MAX_HASH = 300;

const oneOf = (list) => (raw) => (list.includes(raw) ? raw : null);
const decade = (raw) => (/^\d{4}$/.test(raw) && DECADES.includes(Number(raw)) ? Number(raw) : null);
const flag = (raw) => (raw === "0" || raw === "1" ? Number(raw) : null);
// Search text: printable, no control characters, limited length.
const query = (raw) => (raw.length <= MAX_QUERY && !/[\u0000-\u001f\u007f<>]/.test(raw) ? raw : null);

export const PARAMS = Object.freeze({
  cat: { initial: "all", parse: oneOf(["all", ...CATEGORIES]) },
  m: { initial: "all", parse: oneOf(["all", ...METHODS.filter((m) => m !== "none")]) },
  d: { initial: 0, parse: decade },
  q: { initial: "", parse: query },
  sort: { initial: "asc", parse: oneOf(["asc", "desc"]) },
  hl: { initial: 0, parse: flag },
});
export const KEYS = Object.freeze(Object.keys(PARAMS));

export const defaultState = () => Object.fromEntries(KEYS.map((k) => [k, PARAMS[k].initial]));

/** Reads a hash: { state, given, invalid, plain }. */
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
    if (value === null) invalid.push(Object.hasOwn(PARAMS, key) ? key : String(key).replace(/[^\w-]/g, "?").slice(0, 12) || "?");
    else {
      state[key] = value;
      given.push(key);
    }
  }
  return { state, given, invalid, plain: false };
}

/** Builds a hash with only the values that differ from the defaults ("" when all are defaults). */
export function formatHash(state) {
  const params = new URLSearchParams();
  for (const key of KEYS) {
    const value = PARAMS[key].parse(String(state?.[key] ?? ""));
    if (value !== null && value !== PARAMS[key].initial) params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `#${text}` : "";
}

/** The id of a plain fragment if it is a safe id, else null. */
export function plainTarget(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  return /^[a-z][\w-]{0,60}$/i.test(text) ? text : null;
}
