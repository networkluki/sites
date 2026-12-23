// The state of the page in the URL hash, for example
//   #s=margin&m=together&v=8&y=-250
// The hash is untrusted: every part is checked, and what does not fit is ignored and reported. A hash
// without "=" is a plain link to a place in the page. No part depends on the language.
import { PLATE_SPEED } from "./hotspot.js?v=7074266cf0";
import { FUTURES, FUTURE_IDS, OLDEST } from "./paleo.js?v=7074266cf0";
import { AGE, MOTIONS, SPEED, START_IDS } from "./tectonics.js?v=7074266cf0";
import { SEED_MAX } from "./waves.js?v=7074266cf0";
import { EVENT_IDS, PLATE_IDS } from "./world-facts.js?v=7074266cf0";

export const MAX_HASH = 300;
export const DEFAULTS = Object.freeze({ start: "rift", motion: "apart", speed: SPEED.def, deep: false, ageLeft: AGE.left, ageRight: AGE.right, time: 0, future: "proxima", plate: null, event: null, seed: 1, hot: PLATE_SPEED.def });

const oneOf = (list) => (text) => (list.includes(text) ? text : undefined);
const number = (min, max, step = 1) => (text) => {
  if (!/^-?\d{1,4}(\.\d)?$/.test(text)) return undefined;
  const v = Number(text);
  return v >= min && v <= max && Math.abs(Math.round(v / step) * step - v) < 1e-6 ? v : undefined;
};
/** Key in the hash → field of the state and how it is read. */
const FIELDS = Object.freeze({
  s: ["start", oneOf(START_IDS)],
  m: ["motion", oneOf(MOTIONS)],
  v: ["speed", number(SPEED.min, SPEED.max)],
  d: ["deep", (text) => (text === "1" ? true : undefined)],
  l: ["ageLeft", number(AGE.min, AGE.max, AGE.step)],
  r: ["ageRight", number(AGE.min, AGE.max, AGE.step)],
  f: ["future", oneOf(FUTURE_IDS)],
  y: ["time", number(OLDEST, 250)],
  p: ["plate", oneOf(PLATE_IDS)],
  e: ["event", oneOf(EVENT_IDS)],
  q: ["seed", number(1, SEED_MAX)],
  h: ["hot", number(PLATE_SPEED.min, PLATE_SPEED.max, 0.1)],
});

/** Returns { state, invalid, plain }; state is null for a plain hash or one that cannot be used. */
export function parseHash(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  if (!text.includes("=")) return { state: null, invalid: [], plain: true };
  if (text.length > MAX_HASH) return { state: null, invalid: ["(too long)"], plain: false };
  const params = new URLSearchParams(text);
  const state = { ...DEFAULTS };
  const invalid = [];
  for (const key of new Set(params.keys())) {
    const field = Object.hasOwn(FIELDS, key) ? FIELDS[key] : null;
    const value = field?.[1](params.get(key));
    if (value === undefined) invalid.push(key.replace(/[^\w-]/g, "?").slice(0, 12) || "?");
    else state[field[0]] = value;
  }
  if (state.time > FUTURES[state.future]) {
    state.time = FUTURES[state.future];
    invalid.push("y");
  }
  return { state, invalid, plain: false };
}
/** The hash for a state; "" for the state the page starts in. */
export function formatHash(state) {
  const parts = [];
  for (const [key, [field]] of Object.entries(FIELDS)) {
    if (state[field] !== DEFAULTS[field]) parts.push(`${key}=${state[field] === true ? 1 : state[field]}`);
  }
  return parts.length ? `#${parts.join("&")}` : "";
}
/** The id of a plain fragment ("#quiz" → "quiz") if it is a safe id, else null. */
export function plainTarget(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  return /^[a-z][\w-]{0,60}$/i.test(text) ? text : null;
}
