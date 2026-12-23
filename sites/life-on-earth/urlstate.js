// The page's state in the URL hash, for example #t=252-201.4&c=animals&e=first-dinosaurs
//   t: window in Ma (older-younger)   s: "true" for the true scale   v: "table"
//   q: search   c: subjects joined by dots   k: certainty   e: open entry
//   w: time in "What lived then?" (Ma)   d: dinosaur, or two joined by a dot   p: two leaves of the
//   tree joined by a dot   y: clock and age in years joined by a dot
// The hash is untrusted: every part is checked, and what does not fit is ignored and reported.
// A hash without "=" is a plain link to a place in the page.
import { CATEGORIES, CERTAINTIES, LEAVES, getDinosaur, getEntry } from "./data/index.js?v=57f6e233dd";
import { getIsotope } from "./dating.js?v=57f6e233dd";
import { OLDEST, MIN_SPAN, cleanWindow, isWhole } from "./time.js?v=57f6e233dd";

export const MAX_HASH = 900;
export const MAX_QUERY = 60;
export const defaultState = () => ({
  view: { from: OLDEST, to: 0 }, scale: "readable", table: false, q: "", cats: [], cert: "all", entry: null,
  then: 67, dino: "tyrannosaurus", dino2: null, pair: ["human", "chimpanzee"], isotope: "c14", years: 5730,
});
const NUMBER = "\\d{1,4}(?:\\.\\d{1,7})?";
const isLeaf = (id) => LEAVES.some((leaf) => leaf.id === id);

const READERS = {
  t: (text, state) => {
    const m = new RegExp(`^(${NUMBER})-(${NUMBER})$`).exec(text);
    if (!m) return false;
    const [from, to] = [Number(m[1]), Number(m[2])];
    if (from > OLDEST || from - to < MIN_SPAN * 0.99) return false;
    state.view = cleanWindow(from, to);
    return true;
  },
  s: (text, state) => { if (text !== "true") return false; state.scale = "true"; return true; },
  v: (text, state) => { if (text !== "table") return false; state.table = true; return true; },
  q: (text, state) => { if (!text || text.length > MAX_QUERY || /[\u0000-\u001f\u007f]/.test(text)) return false; state.q = text; return true; },
  c: (text, state) => { const list = text.split("."); if (!list.every((c) => CATEGORIES.includes(c))) return false; state.cats = CATEGORIES.filter((c) => list.includes(c)); return true; },
  k: (text, state) => { if (!CERTAINTIES.includes(text)) return false; state.cert = text; return true; },
  e: (text, state) => { if (!getEntry(text)) return false; state.entry = text; return true; },
  w: (text, state) => { if (!new RegExp(`^${NUMBER}$`).test(text) || Number(text) > OLDEST) return false; state.then = Number(text); return true; },
  d: (text, state) => { const [a, b, more] = text.split("."); if (more !== undefined || !getDinosaur(a) || (b !== undefined && (!getDinosaur(b) || a === b))) return false; state.dino = a; state.dino2 = b ?? null; return true; },
  p: (text, state) => { const list = text.split("."); if (list.length !== 2 || !list.every(isLeaf)) return false; state.pair = list; return true; },
  y: (text, state) => { const m = /^([a-z0-9]{1,5})\.(\d{3,10})$/.exec(text); const years = m ? Number(m[2]) : 0; if (!m || !getIsotope(m[1]) || years < 100 || years > 4.6e9) return false; state.isotope = m[1]; state.years = years; return true; },
};

/** Returns { state, given, invalid, plain }. */
export function parseHash(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  const state = defaultState();
  if (!text.includes("=")) return { state, given: [], invalid: [], plain: true };
  if (text.length > MAX_HASH) return { state, given: [], invalid: ["(too long)"], plain: false };
  const params = new URLSearchParams(text);
  const given = [];
  const invalid = [];
  for (const key of new Set(params.keys())) {
    if (Object.hasOwn(READERS, key) && READERS[key](params.get(key), state)) given.push(key);
    else invalid.push(key.replace(/[^\w-]/g, "?").slice(0, 12) || "?");
  }
  return { state, given, invalid: invalid.slice(0, 5), plain: false };
}

const short = (ma) => String(Number(ma.toFixed(ma >= 100 ? 1 : ma >= 1 ? 3 : 6)));
/** The hash for a state; "" for the state the page starts in. */
export function formatHash(state) {
  const base = defaultState();
  const parts = [];
  const add = (key, value) => parts.push(`${key}=${value}`);
  if (!isWhole(state.view)) add("t", `${short(state.view.from)}-${short(state.view.to)}`);
  if (state.scale === "true") add("s", "true");
  if (state.table) add("v", "table");
  if (state.q) add("q", encodeURIComponent(state.q.slice(0, MAX_QUERY)));
  if (state.cats.length) add("c", state.cats.join("."));
  if (state.cert !== "all") add("k", state.cert);
  if (state.entry) add("e", state.entry);
  if (state.then !== base.then) add("w", short(state.then));
  if (state.dino !== base.dino || state.dino2) add("d", [state.dino, state.dino2].filter(Boolean).join("."));
  if (state.pair.join(".") !== base.pair.join(".")) add("p", state.pair.join("."));
  if (state.isotope !== base.isotope || state.years !== base.years) add("y", `${state.isotope}.${Math.round(state.years)}`);
  return parts.length ? `#${parts.join("&")}` : "";
}
/** The id of a plain fragment ("#quiz" gives "quiz") if it is a safe id, else null. */
export function plainTarget(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  return /^[a-z][\w-]{0,60}$/i.test(text) ? text : null;
}
