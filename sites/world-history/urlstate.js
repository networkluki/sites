// The page state in the URL hash, for example "#y=1969&v=year&c=space,science&r=world&hl=1&q=moon".
// The hash is untrusted: every key is checked against an allowlist and every value against a list
// or a pattern; anything else is ignored and reported (fail closed). A hash without "=" (such as
// "#sources") is a plain link to a place in the page, not state.
import { CATEGORIES, FIRST_YEAR, REGIONS } from "./data/index.js?v=aa0b3af35e";
import { MAX_QUERY, lastYear } from "./logic.js?v=aa0b3af35e";

export const MAX_HASH = 300;
export const VIEWS = Object.freeze(["year", "timeline"]);

const oneOf = (list) => (raw) => (list.includes(raw) ? raw : null);
const flag = (raw) => (raw === "0" || raw === "1" ? Number(raw) : null);
const query = (raw) => (raw.length <= MAX_QUERY && !/[\u0000-\u001f\u007f<>]/.test(raw) ? raw : null);
function cats(raw) {
  if (raw === "") return [];
  const list = raw.split(",");
  if (list.length > CATEGORIES.length || new Set(list).size !== list.length || !list.every((c) => CATEGORIES.includes(c))) return null;
  return CATEGORIES.filter((c) => list.includes(c));
}
const yearParser = (now) => (raw) => {
  if (!/^\d{4}$/.test(raw)) return null;
  const y = Number(raw);
  return y >= FIRST_YEAR && y <= lastYear(now) ? y : null;
};

function params(now) {
  return {
    y: { initial: null, parse: yearParser(now) },
    v: { initial: "year", parse: oneOf(VIEWS) },
    c: { initial: [], parse: cats },
    r: { initial: "all", parse: oneOf(["all", ...REGIONS]) },
    hl: { initial: 0, parse: flag },
    q: { initial: "", parse: query },
  };
}
export const KEYS = Object.freeze(["y", "v", "c", "r", "hl", "q"]);

export function defaultState() {
  return { y: null, v: "year", c: [], r: "all", hl: 0, q: "" };
}

/** Reads a hash: { state, given, invalid, plain }. */
export function parseHash(hash, now = new Date()) {
  const state = defaultState();
  const given = [];
  const invalid = [];
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  if (!text.includes("=")) return { state, given, invalid, plain: true };
  if (text.length > MAX_HASH) return { state, given, invalid: ["(too long)"], plain: false };
  let list;
  try {
    list = new URLSearchParams(text);
  } catch {
    return { state, given, invalid: ["(unreadable)"], plain: false };
  }
  const P = params(now);
  const seen = new Set();
  for (const [key, raw] of list) {
    if (seen.has(key)) continue;
    seen.add(key);
    const value = Object.hasOwn(P, key) ? P[key].parse(raw) : null;
    if (value === null) invalid.push(Object.hasOwn(P, key) ? key : String(key).replace(/[^\w-]/g, "?").slice(0, 12) || "?");
    else {
      state[key] = value;
      given.push(key);
    }
  }
  return { state, given, invalid, plain: false };
}

/** Builds a hash with only the values that differ from the defaults ("" when all are defaults). */
export function formatHash(state, now = new Date()) {
  const P = params(now);
  const out = new URLSearchParams();
  for (const key of KEYS) {
    const value = state?.[key];
    if (key === "c") {
      const list = Array.isArray(value) ? P.c.parse(value.join(",")) : null;
      if (list && list.length) out.set("c", list.join(","));
      continue;
    }
    if (value === null || value === undefined) continue;
    const parsed = P[key].parse(String(value));
    if (parsed !== null && parsed !== P[key].initial) out.set(key, String(parsed));
  }
  const text = out.toString().replace(/%2C/g, ",");
  return text ? `#${text}` : "";
}
