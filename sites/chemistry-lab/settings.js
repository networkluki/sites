// The scenes and what can be set in each of them: default values and limits. Pure.
import { PAIRS, TEMPERATURE, BARRIER } from "./kinetics.js?v=40013b9cc0";
import { EXPONENTS, INDICATOR_IDS, MAX_ML, SAMPLE_IDS, getLiquid } from "./ph.js?v=40013b9cc0";
import { COLD, SPACE } from "./soda.js?v=40013b9cc0";
import { MASS, POWER } from "./heat.js?v=40013b9cc0";

export const SCENES = Object.freeze(["build", "balance", "ph", "rate", "soda", "heat"]);
export const TIMED = Object.freeze(["rate", "soda", "heat"]); // scenes with Play, Step and Speed
export const START_MOLECULE = "water";
export const START_REACTION = "propane";

/** The sliders: scene → name → { min, max, step, def }. */
export const SLIDERS = Object.freeze({
  build: {},
  balance: {},
  ph: { exponent: { min: EXPONENTS.min, max: EXPONENTS.max, step: 1, def: EXPONENTS.def }, ml: { min: 0, max: MAX_ML, step: 0.1, def: 0 } },
  rate: { temperature: TEMPERATURE, ea: BARRIER, pairs: PAIRS },
  soda: { celsius: COLD, space: SPACE },
  heat: { power: POWER, mass: MASS },
});
/** The value on the slider's scale, or null when it is not a number within the limits. */
export function sliderValue(spec, value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < spec.min - 1e-9 || value > spec.max + 1e-9) return null;
  return Number((spec.min + Math.round((value - spec.min) / spec.step) * spec.step).toFixed(4));
}
export const isSample = (id) => SAMPLE_IDS.includes(id) || getLiquid(id) !== null;
export const isIndicator = (id) => INDICATOR_IDS.includes(id);

/** The settings a scene starts with. For build and balance: which example, or the visitor's own. */
export function defaultSettings(scene) {
  const out = Object.fromEntries(Object.entries(SLIDERS[scene]).map(([key, spec]) => [key, spec.def]));
  if (scene === "build") return { example: START_MOLECULE, mol: null };
  if (scene === "balance") return { reaction: START_REACTION, own: null, coefficients: null };
  if (scene === "ph") return { ...out, sample: "hcl", indicator: "universal" };
  if (scene === "rate") return { ...out, catalyst: false };
  return out;
}
