// What the page shows, in the URL hash, for example
//   #v=explore&l=skeleton,nerves&p=femur&z=legs&side=back      #v=journey&j=nerve&n=3
//   #v=heart&bpm=120&sv=90                                     #v=senses&e=arrows
// The hash never holds anything personal: not age, height, weight, tapped pulse or test results.
// It is untrusted: every part is checked, and what does not fit is ignored and reported. A hash
// without "=" is a plain link to a place in the page.
import { REGION_IDS } from "./figure.js?v=6dd9f9a108";
import { RATE, STROKE } from "./heart.js?v=6dd9f9a108";
import { JOURNEY_IDS, getJourney } from "./journey.js?v=6dd9f9a108";
import { LAYERS, getPart, isLayer } from "./parts.js?v=6dd9f9a108";
import { EXPERIMENTS } from "./senses.js?v=6dd9f9a108";

export const MAX_HASH = 300;
export const VIEWS = Object.freeze(["explore", "journey", "heart", "numbers", "senses", "game"]);
export const defaultState = () => ({ view: "explore", layers: ["skeleton"], part: null, region: "whole", back: false, journey: "blood", stop: 0, bpm: RATE.def, stroke: STROKE.def, experiment: "blind" });
const wholeIn = (text, limits) => {
  const value = /^\d{1,3}$/.test(text) ? Number(text) : NaN;
  return value >= limits.min && value <= limits.max && value % limits.step === 0 ? value : null;
};

/** Returns { state, invalid, plain }; state is null for a plain hash or one without a valid view. */
export function parseHash(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  if (!text.includes("=")) return { state: null, invalid: [], plain: true };
  if (text.length > MAX_HASH) return { state: null, invalid: ["(too long)"], plain: false };
  const params = new URLSearchParams(text);
  const invalid = [];
  const state = defaultState();
  const known = {
    v: () => {},
    l: (value) => {
      const ids = value.split(",");
      const good = LAYERS.filter((l) => ids.includes(l));
      if (good.length) state.layers = good;
      return good.length > 0 && ids.every(isLayer);
    },
    p: (value) => { if (!getPart(value)) return false; state.part = value; return true; },
    z: (value) => { if (!REGION_IDS.includes(value)) return false; state.region = value; return true; },
    side: (value) => { state.back = value === "back"; return value === "back"; },
    j: (value) => { if (!JOURNEY_IDS.includes(value)) return false; state.journey = value; return true; },
    n: (value) => {
      const stop = wholeIn(value, { min: 1, max: getJourney(state.journey).stops.length, step: 1 });
      if (stop !== null) state.stop = stop - 1;
      return stop !== null;
    },
    bpm: (value) => { const v = wholeIn(value, RATE); if (v !== null) state.bpm = v; return v !== null; },
    sv: (value) => { const v = wholeIn(value, STROKE); if (v !== null) state.stroke = v; return v !== null; },
    e: (value) => { if (!EXPERIMENTS.includes(value)) return false; state.experiment = value; return true; },
  };
  for (const key of new Set(params.keys())) if (!Object.hasOwn(known, key)) invalid.push(key.replace(/[^\w-]/g, "?").slice(0, 12) || "?");
  if (!VIEWS.includes(params.get("v"))) return { state: null, invalid: [...invalid, "v"], plain: false };
  state.view = params.get("v");
  for (const [key, read] of Object.entries(known)) if (key !== "v" && params.has(key) && !read(params.get(key))) invalid.push(key);
  // The layer of a chosen part is always shown.
  if (state.part && !state.layers.includes(getPart(state.part).layer)) state.layers = params.has("l") ? LAYERS.filter((l) => state.layers.includes(l) || l === getPart(state.part).layer) : [getPart(state.part).layer];
  return { state, invalid, plain: false };
}

/** The hash for a state; "" for the state the page starts in. */
export function formatHash(state) {
  const base = defaultState();
  const parts = [`v=${state.view}`];
  if (state.view === "explore") {
    if (state.layers.join() !== base.layers.join()) parts.push(`l=${state.layers.join(",")}`);
    if (state.part) parts.push(`p=${state.part}`);
    if (state.region !== base.region) parts.push(`z=${state.region}`);
    if (state.back) parts.push("side=back");
    if (parts.length === 1) return "";
  }
  if (state.view === "journey") parts.push(`j=${state.journey}`, ...(state.stop ? [`n=${state.stop + 1}`] : []));
  if (state.view === "heart") parts.push(`bpm=${state.bpm}`, `sv=${state.stroke}`);
  if (state.view === "senses") parts.push(`e=${state.experiment}`);
  return `#${parts.join("&")}`;
}

/** The id of a plain fragment ("#quiz" → "quiz") if it is a safe id, else null. */
export function plainTarget(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  return /^[a-z][\w-]{0,60}$/i.test(text) ? text : null;
}
