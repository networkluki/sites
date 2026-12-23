// The magma itself: composition, viscosity and how much water it can hold. Pure functions, no DOM.
// Units: weight per cent, °C at the edge and kelvin inside, pascal, metres, seconds.

export const GAS_CONSTANT_WATER = 461.5; // J/(kg K), for water vapour
export const MELT_DENSITY = 2500; // kg/m³: also the "dense rock" that eruption volumes are counted in
export const ROCK_DENSITY = 2700;
export const GRAVITY = 9.81;
export const ATMOSPHERE = 101325;
export const KELVIN = 273.15;

// Average volcanic rocks (Le Maitre 1976), oxides in weight per cent. All iron is counted as FeO.
const rock = (SiO2, TiO2, Al2O3, Fe2O3, FeO, MnO, MgO, CaO, Na2O, K2O, P2O5) =>
  Object.freeze({ SiO2, TiO2, Al2O3, FeO: FeO + 0.8998 * Fe2O3, MnO, MgO, CaO, Na2O, K2O, P2O5 });
const ROCKS = Object.freeze({
  basalt: rock(49.2, 1.84, 15.74, 3.79, 7.13, 0.2, 6.73, 9.47, 2.91, 1.1, 0.35),
  andesite: rock(57.94, 0.87, 17.02, 3.27, 4.04, 0.14, 3.33, 6.79, 3.48, 1.62, 0.21),
  dacite: rock(65.01, 0.58, 15.91, 2.43, 2.3, 0.09, 1.78, 4.32, 3.79, 2.17, 0.15),
  rhyolite: rock(72.82, 0.28, 13.27, 1.48, 1.11, 0.06, 0.39, 1.14, 3.55, 4.3, 0.07),
});
const LADDER = Object.freeze(Object.values(ROCKS));
const MOLAR = Object.freeze({ SiO2: 60.084, TiO2: 79.866, Al2O3: 101.961, FeO: 71.844, MnO: 70.937, MgO: 40.304, CaO: 56.077, Na2O: 61.979, K2O: 94.196, P2O5: 141.945, H2O: 18.015 });

/** The rock's name from its silica content (the usual borders at 52, 63 and 69 %; dacite in between). */
export function rockName(silica) {
  if (silica < 52) return "basalt";
  if (silica < 63) return "andesite";
  return silica < 69 ? "dacite" : "rhyolite";
}

/** A composition for any silica content: a straight line between the averages, the end ones outside. */
export function composition(silica) {
  const i = Math.max(0, LADDER.findLastIndex((r) => r.SiO2 <= silica));
  const a = LADDER[Math.min(i, LADDER.length - 2)];
  const b = LADDER[Math.min(i, LADDER.length - 2) + 1];
  const f = Math.min(1, Math.max(0, (silica - a.SiO2) / (b.SiO2 - a.SiO2)));
  return Object.fromEntries(Object.keys(a).map((key) => [key, a[key] + f * (b[key] - a[key])]));
}

/** Mole per cent, water included; the oxides are scaled so that they and the water make 100 % by weight. */
export function molePercent(oxides, water) {
  const sum = Object.values(oxides).reduce((s, v) => s + v, 0);
  const moles = Object.fromEntries(Object.entries(oxides).map(([key, v]) => [key, (v * (100 - water)) / sum / MOLAR[key]]));
  moles.H2O = water / MOLAR.H2O;
  const total = Object.values(moles).reduce((s, v) => s + v, 0);
  return Object.fromEntries(Object.entries(moles).map(([key, v]) => [key, (100 * v) / total]));
}

/** The two numbers B and C of Giordano, Russell & Dingwell (2008); log10 η = −4.55 + B / (T − C). */
function viscosityTerms(oxides, water) {
  const m = molePercent(oxides, water);
  const V = m.H2O;
  const TA = m.TiO2 + m.Al2O3;
  const FM = m.FeO + m.MnO + m.MgO;
  const NK = m.Na2O + m.K2O;
  const B =
    159.6 * (m.SiO2 + m.TiO2) - 173.3 * m.Al2O3 + 72.1 * (m.FeO + m.MnO + m.P2O5) + 75.7 * m.MgO - 39.0 * m.CaO - 84.1 * (m.Na2O + V) + 141.5 * (V + Math.log(1 + V)) -
    2.43 * (m.SiO2 + m.TiO2) * FM - 0.91 * (m.SiO2 + TA + m.P2O5) * (NK + V) + 17.6 * m.Al2O3 * NK;
  const C = 2.75 * m.SiO2 + 15.7 * TA + 8.3 * FM + 10.2 * m.CaO - 12.3 * NK - 99.5 * Math.log(1 + V) + 0.3 * (m.Al2O3 + FM + m.CaO - m.P2O5) * (NK + V);
  return { B, C };
}
const LOG_VISCOSITY_LIMIT = 12; // at 10^12 Pa s the melt is a glass
export const LOG_VISCOSITY_ERROR = 0.4; // the model's own typical error, in powers of ten

/** log10 of the viscosity in Pa s of a crystal-free melt with that much dissolved water. */
export function logViscosity(oxides, water, celsius) {
  const { B, C } = viscosityTerms(oxides, water);
  const above = celsius + KELVIN - C;
  if (above <= B / (LOG_VISCOSITY_LIMIT + 4.55)) return LOG_VISCOSITY_LIMIT;
  return -4.55 + B / above;
}

/** Weight per cent of water a melt can hold at a pressure: between basalt's law and rhyolite's. */
export function solubility(silica, pressure) {
  const p = Math.max(0, pressure);
  const f = Math.min(1, Math.max(0, (silica - 50) / (73 - 50)));
  return 100 * ((1 - f) * 6.8e-8 * p ** 0.7 + f * 4.11e-6 * Math.sqrt(p));
}

/** The pressure at which the first bubbles form (the solubility law turned round by halving). */
export function saturationPressure(silica, water) {
  let low = 0;
  let high = 2e9;
  for (let i = 0; i < 60; i += 1) {
    const middle = (low + high) / 2;
    if (solubility(silica, middle) < water) low = middle;
    else high = middle;
  }
  return high;
}

/** The share of the volume that is bubbles, for `gas` (mass fraction) of steam at p and T. */
export function bubbleShare(gas, pressure, kelvin) {
  if (gas <= 0) return 0;
  const gasVolume = (gas * GAS_CONSTANT_WATER * kelvin) / pressure;
  return gasVolume / (gasVolume + (1 - gas) / MELT_DENSITY);
}

/** Usual temperatures in °C for magma with that much silica, rounded to tens (a rough rule from textbooks). */
export const usualTemperature = (silica) => ({ low: Math.round((1040 - 16 * (silica - 48)) / 10) * 10, high: Math.round(Math.min(1250, 1280 - 14 * (silica - 48)) / 10) * 10 });
