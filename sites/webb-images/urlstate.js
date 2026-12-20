// The gallery state in the URL hash, for example "#type=nebula&ins=MIRI&y=2023&q=ring&sort=asc&img=weic2320a".
// The hash is untrusted: every key is checked against an allowlist and every value against a list or a
// pattern; anything else is ignored and reported (fail closed). A hash without "=" (such as "#gallery")
// is a plain link to a place in the page, not state.
import { IMAGES, TYPES } from "./images.js?v=3a2698969e";
import { MAX_QUERY, USED_INSTRUMENTS, YEARS } from "./logic.js?v=3a2698969e";

export const MAX_HASH = 300;
export const IDS = Object.freeze(IMAGES.map((x) => x.id));

const oneOf = (list) => (raw) => (list.includes(raw) ? raw : null);
const year = (raw) => (/^\d{4}$/.test(raw) && YEARS.includes(Number(raw)) ? Number(raw) : null);
const query = (raw) => (raw.length <= MAX_QUERY && !/[\u0000-\u001f\u007f<>]/.test(raw) ? raw : null);

export const PARAMS = Object.freeze({
  type: { initial: "all", parse: oneOf(["all", ...TYPES]) },
  ins: { initial: "all", parse: oneOf(["all", ...USED_INSTRUMENTS]) },
  y: { initial: 0, parse: year },
  q: { initial: "", parse: query },
  sort: { initial: "desc", parse: oneOf(["desc", "asc"]) },
  img: { initial: "", parse: oneOf(IDS) },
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
