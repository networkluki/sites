// Starting points for the controls. A preset only sets the numbers: which style comes out is decided by
// eruption.js, like for any other setting. The unit tests check that the two agree. No DOM.
import { cleanInput } from "./eruption.js?v=6739e8b288";

const preset = (silica, gas, temperature, vent, fissure, supply, water, wind, hours) => Object.freeze({ silica, gas, temperature, vent, fissure, supply, water, wind, hours });
export const PRESETS = Object.freeze({
  hawaiian: preset(50, 0.5, 1170, 20, 0, 340, 0, 8, 12),
  strombolian: preset(50, 0.4, 1130, 10, 0, 0.3, 0, 8, 720),
  vulcanian: preset(60, 4, 850, 30, 0, 8.8, 0, 8, 168),
  plinian: preset(64, 4.6, 930, 90, 0, 8000, 0, 10, 9),
  phreatomagmatic: preset(48, 0.8, 1140, 40, 0, 200, 0.2, 12, 48),
  icelandic: preset(50, 0.4, 1175, 1.5, 1500, 90, 0, 12, 4320),
});
export const PRESET_IDS = Object.freeze(Object.keys(PRESETS));
export const DEFAULT_PRESET = "plinian";
export const startInput = () => cleanInput(PRESETS[DEFAULT_PRESET]);

/** The preset that these controls still equal, or null. */
export const presetOf = (input) => PRESET_IDS.find((id) => Object.entries(PRESETS[id]).every(([key, v]) => input[key] === v)) ?? null;
