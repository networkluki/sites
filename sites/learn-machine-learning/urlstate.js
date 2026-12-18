// The page state in the URL hash, e.g. "#m=knn&k=7". The hash is untrusted: every key and value
// is checked against an allowlist or a range; anything else is ignored and reported (fail
// closed), and the defaults are used.
import { DEFAULTS } from "./datasets.js?v=e2ef7af342";
import { PAGES } from "./modules.js?v=e2ef7af342";

export const MAX_HASH = 120;
export const MAX_QUERY = 40;

/** Demo settings that may be in the hash, the page they belong to, and how each is checked. */
const NUMBER = /^-?\d{1,4}(?:\.\d{1,2})?$/;
const ranged = (min, max, integer) => (raw) => {
  if (!NUMBER.test(raw)) return null;
  const v = Number(raw);
  if (v < min || v > max || (integer && !Number.isInteger(v))) return null;
  return v;
};
export const SETTINGS = Object.freeze({
  lr: Object.freeze({ page: "gd", parse: ranged(0.01, 1, false) }),
  k: Object.freeze({ page: "knn", parse: ranged(1, 25, true) }),
  depth: Object.freeze({ page: "trees", parse: ranged(0, 8, true) }),
  t: Object.freeze({ page: "eval", parse: ranged(0, 1, false) }),
  lambda: Object.freeze({ page: "regularisation", parse: ranged(0, DEFAULTS.ridgeLambdas.length - 1, true) }),
});

/** A glossary search: printable text of at most MAX_QUERY characters. */
export function parseQuery(raw) {
  if (typeof raw !== "string" || raw.length > MAX_QUERY) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(raw)) return null;
  return raw;
}

export function defaultState() {
  return { page: PAGES[0], settings: {}, q: "" };
}

/**
 * Parses a hash into { state, ignored }. `ignored` lists the parts that were not understood
 * (shortened, for the notice on the page).
 */
export function parseHash(hash) {
  const state = defaultState();
  const ignored = [];
  let text = typeof hash === "string" ? hash : "";
  if (text.startsWith("#")) text = text.slice(1);
  if (!text) return { state, ignored };
  if (text.length > MAX_HASH) return { state, ignored: [`${text.slice(0, 20)}…`] };
  const seen = new Set();
  for (const part of text.split("&")) {
    if (!part) continue;
    const at = part.indexOf("=");
    const key = at < 0 ? part : part.slice(0, at);
    let value = null;
    try {
      value = at < 0 ? null : decodeURIComponent(part.slice(at + 1));
    } catch {
      value = null;
    }
    // Reported decoded where possible (it is shown as plain text), and shortened.
    const shown = value === null ? part : `${key}=${value}`;
    const bad = () => ignored.push(shown.length > 24 ? `${shown.slice(0, 24)}…` : shown);
    if (value === null || seen.has(key)) {
      bad();
      continue;
    }
    seen.add(key);
    if (key === "m") {
      if (PAGES.includes(value)) state.page = value;
      else bad();
    } else if (key === "q") {
      const q = parseQuery(value);
      if (q === null) bad();
      else state.q = q;
    } else if (Object.hasOwn(SETTINGS, key)) {
      const v = SETTINGS[key].parse(value);
      if (v === null) bad();
      else state.settings[key] = v;
    } else bad();
  }
  // A setting only applies on its own page; elsewhere it is dropped and reported.
  for (const key of Object.keys(state.settings)) {
    if (SETTINGS[key].page !== state.page) {
      ignored.push(`${key}=${state.settings[key]}`);
      delete state.settings[key];
    }
  }
  if (state.q && state.page !== "glossary") {
    ignored.push("q");
    state.q = "";
  }
  return { state, ignored };
}

/** Writes a state as a hash (without "#"). Defaults are left out. */
export function formatHash(state) {
  const parts = [`m=${state.page}`];
  for (const [key, spec] of Object.entries(SETTINGS)) {
    const v = state.settings?.[key];
    if (spec.page === state.page && v !== null && v !== undefined && spec.parse(String(v)) !== null) parts.push(`${key}=${v}`);
  }
  if (state.page === "glossary" && state.q && parseQuery(state.q) !== null) parts.push(`q=${encodeURIComponent(state.q)}`);
  return parts.join("&");
}
