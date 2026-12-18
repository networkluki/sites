// The page state in the URL hash, e.g. "#topic=strings&langs=python,go&q=split" or
// "#view=language&lang=rust". The hash is untrusted: every key and value is checked against an
// allowlist; anything else is ignored and reported (fail closed), and defaults are used.
import { LANGUAGE_IDS } from "./languages.js?v=888af46467";
import { MAX_QUERY } from "./search.js?v=888af46467";
import { TOPIC_IDS } from "./topics.js?v=888af46467";

export const VIEWS = Object.freeze(["topics", "languages", "language", "favourites"]);
export const MAX_COMPARE = 4;
export const KEYS = Object.freeze(["view", "topic", "langs", "lang", "q"]);

// Percent-encoding turns one UTF-16 code unit of the query into at most 9 characters: a
// three-byte UTF-8 character such as 日 becomes %E6%97%A5 (a surrogate pair is 12 for 2 units).
const ENCODED_PER_UNIT = 9;
const longest = (ids, count = 1) => [...ids].map((id) => id.length).sort((a, b) => b - a).slice(0, count).reduce((a, b) => a + b, 0);

/**
 * The longest hash formatHash can write: every key at its longest value (more than any one view
 * uses) and a query of MAX_QUERY code units that each take 9 characters encoded. Every link the
 * page makes fits; anything longer is refused before it is parsed.
 */
export const MAX_HASH =
  "view=".length + longest(VIEWS) +
  "&topic=".length + longest(TOPIC_IDS) +
  "&langs=".length + longest(LANGUAGE_IDS, MAX_COMPARE) + (MAX_COMPARE - 1) +
  "&lang=".length + longest(LANGUAGE_IDS) +
  "&q=".length + MAX_QUERY * ENCODED_PER_UNIT;

export function defaultState() {
  return { view: "topics", topic: TOPIC_IDS[0], langs: ["python", "javascript"], lang: LANGUAGE_IDS[0], q: "" };
}

/** Parses a comma-separated list of languages: known ids only, no duplicates, 1 to MAX_COMPARE. */
export function parseLangs(raw) {
  if (typeof raw !== "string" || raw.length > 200) return null;
  const parts = raw.split(",");
  if (parts.length > MAX_COMPARE || parts.some((p) => !LANGUAGE_IDS.includes(p))) return null;
  if (new Set(parts).size !== parts.length) return null;
  return parts;
}

/** Parses a search query: printable text up to MAX_QUERY characters. */
export function parseQuery(raw) {
  if (typeof raw !== "string" || raw.length > MAX_QUERY) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(raw)) return null;
  return raw;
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
    let ok = false;
    if (key === "view" && VIEWS.includes(raw)) {
      state.view = raw;
      ok = true;
    } else if (key === "topic" && TOPIC_IDS.includes(raw)) {
      state.topic = raw;
      ok = true;
    } else if (key === "lang" && LANGUAGE_IDS.includes(raw)) {
      state.lang = raw;
      ok = true;
    } else if (key === "langs") {
      const langs = parseLangs(raw);
      if (langs) {
        state.langs = langs;
        ok = true;
      }
    } else if (key === "q") {
      const q = parseQuery(raw);
      if (q !== null) {
        state.q = q;
        ok = true;
      }
    }
    if (ok) given.push(key);
    else invalid.push(KEYS.includes(key) ? key : String(key).slice(0, 20));
  }
  return { state, given, invalid };
}

/** Builds a hash with only the keys that matter for the view. */
export function formatHash(state) {
  const params = new URLSearchParams();
  const view = VIEWS.includes(state.view) ? state.view : "topics";
  if (view !== "topics") params.set("view", view);
  if (view === "topics") {
    if (TOPIC_IDS.includes(state.topic)) params.set("topic", state.topic);
    const langs = parseLangs((state.langs ?? []).join(","));
    if (langs) params.set("langs", langs.join(","));
  }
  if (view === "language" && LANGUAGE_IDS.includes(state.lang)) params.set("lang", state.lang);
  const q = parseQuery(state.q ?? "");
  if (q) params.set("q", q);
  return `#${params.toString().replace(/%2C/g, ",")}`; // commas are fine in a fragment and easier to read
}
