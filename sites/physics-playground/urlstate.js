// The playground's state in the URL hash, for example
//   #s=sandbox&set=feather&off=air&v=gravity:1.6&cmp=1
// s: scene, set: start set-up, off: laws switched off, v: slider values, cmp: compare mode.
// The hash is untrusted: every part is checked against the known scenes, laws and ranges, and what
// does not fit is ignored and reported. A hash without "=" is a plain link to a place in the page.
import { SCENE_LAWS, clampValue, defaultLaws, isScene, lawOf } from "./laws.js?v=37965fda08";
import { COMPARABLE, setupsOf } from "./worlds.js?v=37965fda08";

export const MAX_HASH = 300;
export const DEFAULT_SCENE = "sandbox";
export const defaultState = (scene = DEFAULT_SCENE) => ({ scene, setup: setupsOf(scene)[0], laws: defaultLaws(scene), compare: false });

/** Returns { state, invalid, plain }; state is null for a plain hash or one without a valid scene. */
export function parseHash(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  if (!text.includes("=")) return { state: null, invalid: [], plain: true };
  if (text.length > MAX_HASH) return { state: null, invalid: ["(too long)"], plain: false };
  const params = new URLSearchParams(text);
  const invalid = [];
  const known = new Set(["s", "set", "off", "v", "cmp"]);
  for (const key of new Set(params.keys())) if (!known.has(key)) invalid.push(key.replace(/[^\w-]/g, "?").slice(0, 12) || "?");
  const scene = params.get("s");
  if (!isScene(scene)) return { state: null, invalid: [...invalid, "s"], plain: false };
  const state = defaultState(scene);
  const setup = params.get("set");
  if (setup !== null) {
    if (setupsOf(scene).includes(setup)) state.setup = setup;
    else invalid.push("set");
  }
  const values = params.get("v");
  if (values !== null) {
    for (const part of values.split(",").slice(0, 10)) {
      const m = /^([a-z]{1,12}):(-?\d{1,2}(?:\.\d{1,2})?)$/.exec(part);
      const slider = m ? lawOf(scene, m[1])?.slider : null;
      const value = slider ? clampValue(slider, Number(m[2])) : null;
      if (value === null || value !== Number(m[2])) {
        if (!invalid.includes("v")) invalid.push("v");
      } else state.laws[m[1]] = { ...state.laws[m[1]], value };
    }
  }
  const off = params.get("off");
  if (off !== null) {
    for (const id of off.split(",").slice(0, 10)) {
      if (lawOf(scene, id)) state.laws[id] = { ...state.laws[id], on: false };
      else if (!invalid.includes("off")) invalid.push("off");
    }
  }
  const compare = params.get("cmp");
  if (compare !== null) {
    if (compare === "1" && COMPARABLE.includes(scene)) state.compare = true;
    else invalid.push("cmp");
  }
  return { state, invalid, plain: false };
}

/** The hash for a state; "" for the state the page starts in. */
export function formatHash({ scene, setup, laws, compare }) {
  const parts = [`s=${scene}`];
  const base = defaultState(scene);
  if (setup !== base.setup) parts.push(`set=${setup}`);
  const off = SCENE_LAWS[scene].filter((l) => !laws[l.id].on).map((l) => l.id);
  if (off.length) parts.push(`off=${off.join(",")}`);
  const values = SCENE_LAWS[scene].filter((l) => l.slider && laws[l.id].value !== l.slider.def).map((l) => `${l.id}:${laws[l.id].value}`);
  if (values.length) parts.push(`v=${values.join(",")}`);
  if (compare && COMPARABLE.includes(scene)) parts.push("cmp=1");
  return parts.length === 1 && scene === DEFAULT_SCENE ? "" : `#${parts.join("&")}`;
}

/** The id of a plain fragment ("#quiz" → "quiz") if it is a safe id, else null. */
export function plainTarget(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  return /^[a-z][\w-]{0,60}$/i.test(text) ? text : null;
}
