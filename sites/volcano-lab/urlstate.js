// The eruption in the URL hash, for example #p=hawaiian&to=ne or #e=64,4.6,930,90,0,8000,0,10,9&mud=large
// p: a preset; e: the nine controls in the order of CONTROL_IDS; to: where the wind blows; mud: mudflow size.
// The hash is untrusted: every part is checked against the known names and limits, and what does not fit
// is ignored and reported. A hash without "=" is a plain link to a place in the page.
import { CONTROL_IDS, cleanInput, cleanValue } from "./eruption.js?v=6739e8b288";
import { DEFAULT_MAP, LAHAR_IDS, WIND_IDS } from "./hazards.js?v=6739e8b288";
import { DEFAULT_PRESET, PRESETS, presetOf, startInput } from "./presets.js?v=6739e8b288";

export const MAX_HASH = 200;
export const defaultState = () => ({ input: startInput(), map: { ...DEFAULT_MAP } });
const NUMBER = /^\d{1,7}(?:\.\d{1,4})?$/;

/** Returns { state, invalid, plain }; state is null for a plain hash and for one with nothing usable. */
export function parseHash(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  if (!text.includes("=")) return { state: null, invalid: [], plain: true };
  if (text.length > MAX_HASH) return { state: null, invalid: ["(too long)"], plain: false };
  const params = new URLSearchParams(text);
  const invalid = [];
  let used = 0;
  for (const key of new Set(params.keys())) if (!["p", "e", "to", "mud"].includes(key)) invalid.push(key.replace(/[^\w-]/g, "?").slice(0, 12) || "?");
  const state = defaultState();
  const take = (key, ok) => {
    const raw = params.get(key);
    if (raw === null) return;
    if (ok(raw)) used += 1;
    else invalid.push(key);
  };
  take("p", (raw) => {
    if (!Object.hasOwn(PRESETS, raw)) return false;
    state.input = cleanInput(PRESETS[raw]);
    return true;
  });
  take("e", (raw) => {
    const parts = raw.split(",");
    if (parts.length !== CONTROL_IDS.length || !parts.every((v) => NUMBER.test(v))) return false;
    const values = CONTROL_IDS.map((id, i) => cleanValue(id, Number(parts[i])));
    if (values.some((v, i) => v !== Number(parts[i]))) return false; // outside the limits
    state.input = Object.fromEntries(CONTROL_IDS.map((id, i) => [id, values[i]]));
    return true;
  });
  take("to", (raw) => WIND_IDS.includes(raw) && Boolean((state.map.wind = raw)));
  take("mud", (raw) => LAHAR_IDS.includes(raw) && Boolean((state.map.lahar = raw)));
  return { state: used ? state : null, invalid, plain: false };
}

/** The hash for a state; "" for the state the page starts in. */
export function formatHash({ input, map }) {
  const parts = [];
  const preset = presetOf(input);
  if (!preset) parts.push(`e=${CONTROL_IDS.map((id) => input[id]).join(",")}`);
  else if (preset !== DEFAULT_PRESET) parts.push(`p=${preset}`);
  if (map.wind !== DEFAULT_MAP.wind) parts.push(`to=${map.wind}`);
  if (map.lahar !== DEFAULT_MAP.lahar) parts.push(`mud=${map.lahar}`);
  return parts.length ? `#${parts.join("&")}` : "";
}

/** The id of a plain fragment ("#quiz" → "quiz") if it is a safe id, else null. */
export function plainTarget(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  return /^[a-z][\w-]{0,60}$/i.test(text) ? text : null;
}
