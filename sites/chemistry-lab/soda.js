// A closed bottle of water and carbon dioxide: CO2(g) ⇌ CO2(aq). Henry's law gives the balance,
// with a constant that depends on the temperature; a disturbed balance is restored little by little.
// Left out: air in the bottle, and that a little CO2 becomes carbonic acid (0.1-0.2 % of it). Pure.
import { STEP } from "./clock.js?v=40013b9cc0";
import { solvePh } from "./ph.js?v=40013b9cc0";

const GAS = 0.08314462618; // L·bar/(mol·K)
export const CO2_MASS = 44.009; // g/mol
export const HENRY = Object.freeze({ k25: 0.034, slope: 2400 }); // mol/(L·bar) and K
export const KA1 = 4.3e-7; // CO2(aq) + H2O ⇌ H+ + HCO3−, at 25 °C
export const WATER_L = 1;
export const OUTSIDE = 0.0004; // bar of CO2 in ordinary air
const TAU = 2.5; // seconds of playback for the balance to be mostly restored (chosen for the model)
export const COLD = Object.freeze({ min: 0, max: 40, step: 1, def: 20 }); // °C
export const SPACE = Object.freeze({ min: 0.05, max: 1, step: 0.05, def: 0.1 }); // L above the water
export const START_G = 7; // g of CO2 in the bottle at the start
export const MAX_G = 12;

export const henry = (celsius) => HENRY.k25 * Math.exp(HENRY.slope * (1 / (celsius + 273.15) - 1 / 298.15));
/** The balance for a closed bottle: { pressure, dissolved } in bar and mol. */
export function balance(moles, celsius, space) {
  const inWater = henry(celsius) * WATER_L;
  const inGas = space / (GAS * (celsius + 273.15));
  const pressure = moles / (inWater + inGas);
  return { pressure, dissolved: pressure * inWater };
}
export function makeBottle({ celsius = COLD.def, space = SPACE.def } = {}) {
  const moles = START_G / CO2_MASS;
  const { dissolved } = balance(moles, celsius, space);
  const bottle = { t: 0, steps: 0, dissolved, gas: moles - dissolved, open: false, samples: [], pull: 0 };
  sample(bottle, { celsius, space });
  return bottle;
}
export const pressureOf = (bottle, { celsius, space }) => (bottle.open ? OUTSIDE : (bottle.gas * GAS * (celsius + 273.15)) / space);
/** Which way the change goes: "dissolves", "leaves" or "balance". */
export function direction(bottle, settings) {
  const wanted = henry(settings.celsius) * pressureOf(bottle, settings) * WATER_L;
  if (Math.abs(wanted - bottle.dissolved) <= 0.01 * Math.max(wanted, bottle.dissolved)) return "balance";
  return wanted > bottle.dissolved ? "dissolves" : "leaves";
}
/** Q, the momentary quotient of dissolved CO2 (mol/L) and pressure (bar); equal to K at balance. */
export const quotient = (bottle, settings) => bottle.dissolved / WATER_L / pressureOf(bottle, settings);
export const grams = (moles) => moles * CO2_MASS;
export const sodaPh = (bottle) => solvePh({ acid: [[bottle.dissolved / WATER_L, KA1]] });
export function addGas(bottle, g) {
  const room = MAX_G / CO2_MASS - bottle.dissolved - bottle.gas;
  if (bottle.open || room <= 1e-9) return false;
  bottle.gas += Math.min(room, g / CO2_MASS);
  return true;
}
/** Opening lets the gas out at once; closing keeps what is left. */
export function setOpen(bottle, open, settings) {
  if (open === bottle.open) return;
  if (open) bottle.gas = 0;
  else bottle.gas = (OUTSIDE * settings.space) / (GAS * (settings.celsius + 273.15));
  bottle.open = open;
}
function sample(bottle, settings) {
  bottle.samples.push({ t: bottle.t, dissolved: grams(bottle.dissolved), pressure: pressureOf(bottle, settings) });
  if (bottle.samples.length > 600) bottle.samples.shift();
}
export function stepBottle(bottle, settings) {
  const wanted = henry(settings.celsius) * pressureOf(bottle, settings) * WATER_L;
  // Relaxation towards the balance; what leaves the water goes to the gas.
  const change = ((wanted - bottle.dissolved) * STEP) / TAU;
  const amount = Math.max(-bottle.dissolved, bottle.open ? change : Math.min(change, bottle.gas));
  bottle.dissolved += amount;
  if (!bottle.open) bottle.gas -= amount;
  bottle.steps += 1;
  bottle.t = bottle.steps * STEP;
  if (bottle.steps % 30 === 0) sample(bottle, settings);
}
