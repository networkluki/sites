// The catalogue state in the URL hash, for example "#status=none&region=asia&q=python&s=python-regius".
// The hash is untrusted: every key is checked against an allowlist and every value against a list or a
// pattern; anything else is ignored and reported (fail closed). A hash without "=" (such as "#quiz")
// is a plain link to a place in the page, not state.
import { MAX_COMPARE, MAX_QUERY } from "./logic.js?v=79f08a5021";
import { FAMILIES, IDS, REGIONS, STATUSES } from "./species.js?v=79f08a5021";

export const MAX_HASH = 400;

const oneOf = (list) => (raw) => (list.includes(raw) ? raw : null);
const query = (raw) => (raw.length <= MAX_QUERY && !/[\u0000-\u001f\u007f<>]/.test(raw) ? raw : null);
/** "id,id,id": known ids only, no duplicates, at most three. */
const idList = (raw) => {
  const ids = raw === "" ? [] : raw.split(",");
  return ids.length <= MAX_COMPARE && new Set(ids).size === ids.length && ids.every((id) => IDS.includes(id)) ? raw : null;
};

export const PARAMS = Object.freeze({
  status: { initial: "all", parse: oneOf(["all", ...STATUSES]) },
  region: { initial: "all", parse: oneOf(["all", ...REGIONS]) },
  family: { initial: "all", parse: oneOf(["all", ...FAMILIES]) },
  q: { initial: "", parse: query },
  sort: { initial: "name", parse: oneOf(["name", "long", "short"]) },
  view: { initial: "cards", parse: oneOf(["cards", "table"]) },
  c: { initial: "", parse: idList },
  s: { initial: "", parse: oneOf(IDS) },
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
  const seen = new Set();
  for (const [key, raw] of new URLSearchParams(text)) {
    if (seen.has(key)) continue;
    seen.add(key);
    const known = Object.hasOwn(PARAMS, key);
    const value = known ? PARAMS[key].parse(raw) : null;
    if (value === null) invalid.push(known ? key : String(key).replace(/[^\w-]/g, "?").slice(0, 12) || "?");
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
  const text = params.toString().replaceAll("%2C", ",");
  return text ? `#${text}` : "";
}
