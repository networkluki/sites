// The simulator's settings in the URL hash, for example
//   #s=two&n=400&f=1&seed=17&v=coverage:60,masks:30&close=school,shops&deaths=0&cmp=1
// The hash is untrusted: every part is checked, and what does not fit is ignored and reported.
// A hash without "=" is a plain link to a place on the page.
import { CLOSABLE, FIRST, PEOPLE, RANGES, RANGE_KEYS, SETUPS, change, clampValue, defaults, isSeed } from "./settings.js?v=337c859c29";

export const MAX_HASH = 400;
const KNOWN = new Set(["s", "n", "f", "seed", "v", "close", "deaths", "cmp"]);

/** Returns { state: { settings, compare } | null, invalid, plain }. */
export function parseHash(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  if (!text.includes("=")) return { state: null, invalid: [], plain: true };
  if (text.length > MAX_HASH) return { state: null, invalid: ["(too long)"], plain: false };
  const params = new URLSearchParams(text);
  const invalid = new Set();
  for (const key of params.keys()) if (!KNOWN.has(key)) invalid.add(key.replace(/[^\w-]/g, "?").slice(0, 12) || "?");
  let settings = defaults();
  const read = (key, name, parse) => {
    if (!params.has(key)) return;
    const value = parse(params.get(key));
    if (value === undefined) invalid.add(key);
    else settings = change(settings, name, value);
  };
  const oneOf = (list) => (raw) => list.find((v) => String(v) === raw);
  read("s", "setup", oneOf(SETUPS));
  read("n", "people", oneOf(PEOPLE));
  read("f", "first", oneOf(FIRST));
  read("seed", "seed", (raw) => (/^[1-9]\d{0,5}$/.test(raw) && isSeed(Number(raw)) ? Number(raw) : undefined));
  read("deaths", "deaths", (raw) => ({ 0: false, 1: true })[raw]);
  if (params.has("v")) {
    for (const part of params.get("v").split(",").slice(0, 12)) {
      const m = /^([a-z]{1,12}):(\d{1,3}(?:\.\d)?)$/.exec(part);
      const value = m && Object.hasOwn(RANGES, m[1]) ? clampValue(m[1], Number(m[2])) : null;
      if (value === null || value !== Number(m[2])) invalid.add("v");
      else settings = change(settings, m[1], value);
    }
  }
  if (params.has("close")) {
    for (const id of params.get("close").split(",").slice(0, 5)) {
      if (CLOSABLE.includes(id)) settings = change(settings, id, true);
      else invalid.add("close");
    }
  }
  const compare = params.get("cmp");
  if (compare !== null && compare !== "1") invalid.add("cmp");
  return { state: { settings, compare: compare === "1" }, invalid: [...invalid], plain: false };
}

/** The hash for the settings; "" for those the page starts with. */
export function formatHash({ settings, compare }) {
  const base = defaults();
  const parts = [];
  const add = (key, name) => settings[name] !== base[name] && parts.push(`${key}=${settings[name]}`);
  add("s", "setup");
  add("n", "people");
  add("f", "first");
  add("seed", "seed");
  const values = RANGE_KEYS.filter((k) => settings[k] !== base[k]).map((k) => `${k}:${settings[k]}`);
  if (values.length) parts.push(`v=${values.join(",")}`);
  const closed = CLOSABLE.filter((k) => settings[k]);
  if (closed.length) parts.push(`close=${closed.join(",")}`);
  if (!settings.deaths) parts.push("deaths=0");
  if (compare) parts.push("cmp=1");
  return parts.length ? `#${parts.join("&")}` : "";
}

/** The id of a plain fragment ("#quiz" → "quiz") if it is a safe id, else null. */
export function plainTarget(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  return /^[a-z][\w-]{0,60}$/i.test(text) ? text : null;
}
