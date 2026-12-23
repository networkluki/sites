// Water from −30 °C ice to 130 °C steam at normal air pressure. All heat goes into the water, and
// each heat capacity is taken as constant. The state is one number: the heat added since −30 °C. Pure.
import { STEP } from "./clock.js?v=40013b9cc0";

export const WATER = Object.freeze({ ice: 2.09, liquid: 4.186, steam: 2.02, melt: 334, boil: 2256 }); // kJ/(kg·K) and kJ/kg
export const COLDEST = -30;
export const HOTTEST = 130;
export const MASS = Object.freeze({ min: 0.1, max: 1, step: 0.1, def: 0.5 }); // kg
export const POWER = Object.freeze({ min: -2000, max: 2000, step: 100, def: 1000 }); // W; negative cools
export const TIME_FACTOR = 30; // seconds in the pot per second of playback

/** The five parts of the curve per kilogram: [id, heat in kJ/kg, temperature before, after]. */
export const PARTS = Object.freeze([
  ["ice", WATER.ice * (0 - COLDEST), COLDEST, 0],
  ["melting", WATER.melt, 0, 0],
  ["liquid", WATER.liquid * 100, 0, 100],
  ["boiling", WATER.boil, 100, 100],
  ["steam", WATER.steam * (HOTTEST - 100), 100, HOTTEST],
]);
export const TOTAL = PARTS.reduce((sum, p) => sum + p[1], 0); // kJ/kg

/** { part, temperature, share } for the heat (kJ/kg) added since −30 °C; share: how far through the part. */
export function stateAt(heat) {
  let left = Math.min(TOTAL, Math.max(0, heat));
  for (const [i, [part, size, from, to]] of PARTS.entries()) {
    if (left < size || i === PARTS.length - 1) {
      const share = Math.min(1, left / size);
      return { part, temperature: from + (to - from) * share, share };
    }
    left -= size;
  }
  return null;
}
/** Shares of the water that are { ice, liquid, steam }. */
export function phases(heat) {
  const { part, share } = stateAt(heat);
  if (part === "melting") return { ice: 1 - share, liquid: share, steam: 0 };
  if (part === "boiling") return { ice: 0, liquid: 1 - share, steam: share };
  return { ice: part === "ice" ? 1 : 0, liquid: part === "liquid" ? 1 : 0, steam: part === "steam" ? 1 : 0 };
}
/** The heat (kJ/kg) at which a part of the curve starts. */
export const startOf = (id) => PARTS.slice(0, PARTS.findIndex((p) => p[0] === id)).reduce((sum, p) => sum + p[1], 0);
export const makePot = () => ({ t: 0, steps: 0, heat: 0 });
export function stepPot(pot, { mass, power }) {
  const before = pot.heat;
  pot.heat = Math.min(TOTAL, Math.max(0, pot.heat + ((power / 1000) * STEP * TIME_FACTOR) / mass));
  if (pot.heat === before) return;
  pot.steps += 1;
  pot.t = pot.steps * STEP * TIME_FACTOR;
}
/** Seconds for one part of the curve at a power in watts. */
export const secondsFor = (id, mass, power) => (PARTS.find((p) => p[0] === id)[1] * mass * 1000) / Math.abs(power);
