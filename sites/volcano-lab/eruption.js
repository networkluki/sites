// From magma to eruption. Everything the page says about an eruption is worked out here from seven
// numbers: silica, gas, temperature, vent, supply, water contact and wind. The style is a result.
// Pure functions, no DOM. See text-*.js ("model") for what is left out.
import { ATMOSPHERE, GAS_CONSTANT_WATER, GRAVITY, KELVIN, LOG_VISCOSITY_ERROR, MELT_DENSITY, ROCK_DENSITY, bubbleShare, composition, logViscosity, rockName, saturationPressure, solubility } from "./magma.js?v=6739e8b288";

export const CHAMBER_DEPTH = 6000; // m
const OVERPRESSURE = 1e7; // Pa in the chamber above the weight of the rock (a common size: a few to some tens of MPa)
const FRICTION = 0.02; // friction factor of a rough pipe with turbulent flow
const FOAM_LIMIT = 0.75; // share of bubbles at which stiff froth bursts into ash (Sparks 1978)
const CRYSTAL_FACTOR = 1000; // dome lava full of crystals is taken as this much stiffer than its melt
const RESIDUAL_WATER = 0.1; // weight % that stays in the melt at the surface
const BIG_BUBBLE = 0.03; // m across: a bubble big enough to run ahead of the magma
// Rise speeds from a review of many eruptions (Cassidy et al. 2018): slower than this the gas mostly has time to leak out …
const LEAKY = 0.01;
const COUPLED = 0.1; // … and faster than this gas and melt rise together
const PASSIVE_GAS = 0.1; // weight %: less gas than this only makes bubbly lava
const FINE_SPRAY_GAS = 2; // weight %: runny magma with more gas than this is torn into ash, not blobs
const REFERENCE_WIND = 10; // m/s: the ordinary wind that the observed plume heights are taken to hold for
const MAX_PLUME = 55; // km
const AIR_HEAT = 1000; // J/(kg K)
const MAGMA_HEAT = 1100; // J/(kg K)
const JET_ENTRAINMENT = 0.055; // how greedily a jet draws in air; set so that a 200 m jet needs 2.4 % gas (Sparks & Wilson)
const DEPOSIT_DENSITY = 1000; // kg/m³, loose ash and pumice
const LAVA_DENSITY = 2200; // kg/m³, lava with some bubbles

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

/** Limits, start value and scale of every control. "log" sliders move in equal steps of the logarithm. */
export const CONTROLS = Object.freeze({
  silica: Object.freeze({ min: 46, max: 77, def: 64, digits: 1 }),
  gas: Object.freeze({ min: 0.1, max: 7, def: 4.6, digits: 2 }),
  temperature: Object.freeze({ min: 700, max: 1250, def: 930, digits: 0 }),
  vent: Object.freeze({ min: 1, max: 600, def: 90, digits: 1, log: true }),
  fissure: Object.freeze({ min: 0, max: 10000, def: 0, digits: 0 }),
  supply: Object.freeze({ min: 0.01, max: 1000000, def: 8000, digits: 2, log: true }),
  water: Object.freeze({ min: 0, max: 3, def: 0, digits: 2 }),
  wind: Object.freeze({ min: 0, max: 50, def: 10, digits: 0 }),
  hours: Object.freeze({ min: 0.1, max: 10000, def: 9, digits: 1, log: true }),
});
export const CONTROL_IDS = Object.freeze(Object.keys(CONTROLS));
export const defaults = () => Object.fromEntries(CONTROL_IDS.map((id) => [id, CONTROLS[id].def]));

/** A value inside its limits, rounded to what the controls can show; null when it is not a number. */
export function cleanValue(id, raw) {
  const control = CONTROLS[id];
  if (!control || typeof raw !== "number" || !Number.isFinite(raw)) return null;
  const v = clamp(raw, control.min, control.max);
  return control.log ? Number(v.toPrecision(3)) : Number(v.toFixed(control.digits));
}
export function cleanInput(input) {
  const out = defaults();
  for (const id of CONTROL_IDS) out[id] = cleanValue(id, input?.[id]) ?? out[id];
  return out;
}

/** Plume height above the vent in km from the magma flow in m³/s (Mastin et al. 2009). */
export const plumeFromFlow = (flow) => (flow > 0 ? 2.0 * flow ** 0.241 : 0);
/** Half of all eruptions lie within a factor of four in eruption rate; as a factor in height. */
const PLUME_SPREAD = 4 ** 0.241;

/** Mass flow in kg/s that a plume of height H (m) needs in a steady wind (form of Degruyter & Bonadonna 2012). */
function massForHeight(height, wind) {
  const N = 0.012; // 1/s, how strongly the air resists being lifted
  const air = 1.1;
  const reduced = (GRAVITY * (1250 * 1300 - AIR_HEAT * 268)) / (AIR_HEAT * 268);
  const still = ((2 ** 2.5 * 0.1 ** 2 * N ** 3) / 2.8 ** 4) * height ** 4;
  const bent = ((0.5 ** 2 * N ** 2 * wind) / 6) * height ** 3;
  return ((Math.PI * air) / reduced) * (still + bent);
}
/** How much lower (or higher) a plume gets than on the reference day. 1 at the reference wind. */
export function windFactor(mass, wind) {
  if (!(mass > 0)) return 1;
  const height = (w) => {
    let low = 0;
    let high = 200000;
    for (let i = 0; i < 50; i += 1) {
      const middle = (low + high) / 2;
      if (massForHeight(middle, w) < mass) low = middle;
      else high = middle;
    }
    return high;
  };
  return height(wind) / height(REFERENCE_WIND);
}

/** Speed after the mixture has expanded to the pressure of the air (Woods & Bower 1995): 1.85 √(n R T). */
export const jetSpeed = (gas, kelvin) => 1.85 * Math.sqrt(Math.max(0, gas) * GAS_CONSTANT_WATER * kelvin);
/** Vertical throw without air resistance. */
export const throwHeight = (speed) => speed ** 2 / (2 * GRAVITY);

/** Air per kilogram of erupted mixture needed before the mixture is lighter than the air around it. */
function airNeeded(gas, kelvin) {
  const airKelvin = 280;
  const lighter = (air) => {
    const t = (MAGMA_HEAT * kelvin + air * AIR_HEAT * airKelvin) / (MAGMA_HEAT + air * AIR_HEAT);
    return (gas * GAS_CONSTANT_WATER + air * 287) * t > (1 + air) * 287 * airKelvin;
  };
  let low = 0;
  let high = 20;
  if (lighter(0)) return 0;
  for (let i = 0; i < 50; i += 1) {
    const middle = (low + high) / 2;
    if (lighter(middle)) high = middle;
    else low = middle;
  }
  return high;
}
/** The widest jet (radius, m) that still draws in enough air before it runs out of speed. */
export function stableRadius(gas, kelvin, speed) {
  const jetDensity = ATMOSPHERE / (Math.max(1e-6, gas) * GAS_CONSTANT_WATER * kelvin);
  const need = airNeeded(gas, kelvin);
  if (need <= 0) return Infinity;
  return (2 * JET_ENTRAINMENT * Math.sqrt(1.1 / jetDensity) * throwHeight(speed)) / need;
}
/** Radius of the jet once it has expanded to the pressure of the air. */
function jetRadius(mass, gas, kelvin, speed) {
  const jetDensity = ATMOSPHERE / (Math.max(1e-6, gas) * GAS_CONSTANT_WATER * kelvin);
  return Math.sqrt(mass / (Math.PI * jetDensity * Math.max(1, speed)));
}

/** Kilograms of water that one kilogram of magma can boil away, and the temperature after `water` of it. */
export function waterContact(celsius, water) {
  const boil = 2.26e6 + 4186 * 90; // J/kg, from 10 °C to steam at 100 °C
  const most = (MAGMA_HEAT * (celsius - 100)) / boil;
  const steam = Math.min(water, most);
  const after = 100 + (MAGMA_HEAT * (celsius - 100) - steam * boil) / (MAGMA_HEAT + steam * 2000);
  return { most, steam, after };
}

/** The volcanic explosivity index for a volume of ash and pumice in m³ (Newhall & Self 1982). */
export function vei(volume) {
  if (!(volume >= 1e4)) return 0;
  if (volume < 1e6) return 1;
  return Math.min(8, Math.floor(Math.log10(volume) + 1e-9) - 4);
}

/** Length of a runny lava flow in m from its flow rate in m³/s (Calvari & Pinkerton 1998, Etna). */
export const channelLength = (rate) => (rate > 0 ? 1288 * rate ** 0.47 : 0);
/** Radius of a sticky heap that spreads under its own weight on flat ground (Huppert 1982). */
export const heapRadius = (rate, viscosity, seconds) => (rate > 0 && seconds > 0 ? 0.894 * ((MELT_DENSITY * GRAVITY * rate ** 3) / (3 * viscosity)) ** 0.125 * Math.sqrt(seconds) : 0);

/** Pressure loss per metre from friction in a round pipe or a crack. */
function friction(viscosity, speed, density, width, crack) {
  const viscous = crack ? (12 * viscosity * speed) / width ** 2 : (32 * viscosity * speed) / width ** 2;
  return Math.max(viscous, (FRICTION * density * speed ** 2) / width);
}

/** The pressure (Pa) at which the froth holds 75 % bubbles; 0 when it never does. */
export function foamPressure({ silica, gas, kelvin, kept }) {
  const share = (p) => bubbleShare((Math.max(0, gas - solubility(silica, p)) / 100) * kept, p, kelvin);
  if (share(ATMOSPHERE) < FOAM_LIMIT) return 0;
  let low = ATMOSPHERE;
  let high = 1e9;
  for (let i = 0; i < 50; i += 1) {
    const middle = Math.sqrt(low * high);
    if (share(middle) >= FOAM_LIMIT) low = middle;
    else high = middle;
  }
  return low;
}

/**
 * How deep that place lies. Fast magma pushes its way through rock, so the pressure is taken as that of
 * the rock around it. Slow magma stands in an open pipe: then the weight of the froth itself is added up
 * from the vent and down, with the friction against the walls.
 */
export function foamDepth({ silica, oxides, gas, celsius, kept, rise, width, crack }) {
  const kelvin = celsius + KELVIN;
  const bottom = foamPressure({ silica, gas, kelvin, kept });
  if (!bottom) return 0;
  if (rise >= COUPLED) return Math.min(CHAMBER_DEPTH, bottom / (ROCK_DENSITY * GRAVITY));
  const steps = 120;
  const ratio = (bottom / ATMOSPHERE) ** (1 / steps);
  let depth = 0;
  for (let i = 0; i < steps; i += 1) {
    const from = ATMOSPHERE * ratio ** i;
    const p = (from * (1 + ratio)) / 2; // the middle of the step
    const dissolved = Math.min(gas, solubility(silica, p));
    const share = bubbleShare(((gas - dissolved) / 100) * kept, p, kelvin);
    const density = MELT_DENSITY * (1 - share);
    const viscosity = 10 ** logViscosity(oxides, Math.max(RESIDUAL_WATER, dissolved), celsius);
    depth += (from * (ratio - 1)) / (density * GRAVITY + friction(viscosity, rise / (1 - share), density, width, crack));
  }
  return Math.min(CHAMBER_DEPTH, depth);
}

/** Share of the magma that water contact blows to ash: most near 0.2 kg of water per kg of magma. */
const waterAsh = (water) => 0.95 * Math.exp(-((Math.log(water / 0.2) / 1.1) ** 2) / 2);

/** The whole eruption for a set of controls (see CONTROLS). Never returns NaN; "Infinity" is not used either. */
export function erupt(raw) {
  const input = cleanInput(raw);
  const { silica, gas, temperature, vent, fissure, supply, water, wind, hours } = input;
  const oxides = composition(silica);
  const kelvin = temperature + KELVIN;
  const crack = fissure > vent;

  // In the chamber.
  const chamberPressure = ROCK_DENSITY * GRAVITY * CHAMBER_DEPTH + OVERPRESSURE;
  const holds = solubility(silica, chamberPressure);
  const deep = logViscosity(oxides, Math.max(RESIDUAL_WATER, Math.min(gas, holds)), temperature);
  const degassed = logViscosity(oxides, Math.min(gas, RESIDUAL_WATER), temperature);
  const bubblesFrom = Math.min(CHAMBER_DEPTH, saturationPressure(silica, gas) / (MELT_DENSITY * GRAVITY));

  // How much can the conduit let through? Driven by overpressure and by the magma being lighter than rock.
  const push = OVERPRESSURE / CHAMBER_DEPTH + (ROCK_DENSITY - MELT_DENSITY) * GRAVITY;
  const slow = ((crack ? 1 / 12 : 1 / 32) * push * vent ** 2) / 10 ** deep;
  const wild = Math.sqrt((push * vent) / (FRICTION * MELT_DENSITY));
  const area = crack ? vent * fissure : (Math.PI * vent ** 2) / 4;
  const capacity = Math.min(slow, wild) * area;
  const flow = Math.min(supply, capacity);
  const rise = flow / area;

  // Does the gas stay with the magma?
  const runny = degassed < 5; // thinner than 10^5 Pa s even without its water: bubbles can move
  const bubbleSpeed = (2 * MELT_DENSITY * GRAVITY * (BIG_BUBBLE / 2) ** 2) / (9 * 10 ** logViscosity(oxides, Math.max(RESIDUAL_WATER, Math.min(gas, 0.5)), temperature));
  const kept = runny ? 1 : rise / (rise + LEAKY);
  const free = (Math.max(0, gas - RESIDUAL_WATER) / 100) * kept;
  const foam = foamDepth({ silica, oxides, gas, celsius: temperature, kept, rise, width: vent, crack });

  // Water from outside.
  const contact = waterContact(temperature, water);
  const wet = water >= 0.02 && water <= 3 * contact.most;
  const drowned = water > 3 * contact.most;

  let style;
  if (drowned) style = "pillow";
  else if (wet) style = "phreatomagmatic";
  else if (runny) {
    if (free * 100 < PASSIVE_GAS) style = crack ? "fissure" : "effusive";
    else if (rise < bubbleSpeed) style = "strombolian";
    else if (free * 100 >= FINE_SPRAY_GAS) style = "plinian";
    else style = crack ? "fissure" : "hawaiian";
  } else if (rise < LEAKY || foam === 0 || free * 100 < PASSIVE_GAS) style = "dome";
  else style = rise < COUPLED ? "vulcanian" : "plinian";

  let ash = { pillow: 0, phreatomagmatic: Math.max(runny ? 0.05 : 0.6, waterAsh(water)), fissure: 0.002, effusive: 0, strombolian: 0.1, plinian: 1, hawaiian: 0.05, dome: 0, vulcanian: 0.9 }[style];
  if (style === "fissure" && free * 100 < PASSIVE_GAS) ash = 0;

  // The jet. Steam from outside adds gas but cools the mixture; only a part of it does work.
  const steam = style === "phreatomagmatic" ? contact.steam * 0.3 : 0;
  const jetGas = (free + steam) / (1 + steam);
  const jetKelvin = style === "phreatomagmatic" ? Math.max(400, (kelvin + contact.after + KELVIN) / 2) : kelvin;
  const quiet = ["dome", "effusive", "pillow"].includes(style);
  const speed = quiet ? 0 : jetSpeed(jetGas, jetKelvin);

  // Vulcanian explosions empty the upper conduit in one go and then it fills again.
  const seconds = hours * 3600;
  let burst = null;
  if (style === "vulcanian") {
    const volume = area * clamp(foam, 50, 3000);
    const heat = volume * MELT_DENSITY * MAGMA_HEAT * (kelvin - 280);
    burst = { volume, every: volume / flow, height: Math.min(MAX_PLUME, (1.37 * heat ** 0.25) / 1000) };
  }

  const mass = ash * flow * MELT_DENSITY; // kg/s that goes up as ash and pumice
  let plume = { low: 0, mid: 0, high: 0 };
  let collapse = "none";
  let jetWidth = 0;
  let stability = 0;
  if (burst) {
    plume = { low: burst.height / 1.6, mid: burst.height, high: Math.min(MAX_PLUME, burst.height * 1.6) };
    collapse = "partial";
  } else if (mass > 0) {
    const factor = windFactor(mass, wind);
    jetWidth = 2 * jetRadius(mass, jetGas, jetKelvin, speed);
    if (style === "plinian" || style === "phreatomagmatic") {
      stability = jetWidth / 2 / Math.max(1e-6, Math.min(1e9, stableRadius(jetGas, jetKelvin, speed)));
      collapse = stability > 2 ? "full" : stability > 0.5 ? "partial" : "none";
    }
    // From a collapsed column only the fine ash, about a third, goes up again.
    const mid = Math.min(MAX_PLUME, plumeFromFlow((mass / MELT_DENSITY) * (collapse === "full" ? 0.35 : 1)) * factor);
    plume = { low: mid / PLUME_SPREAD, mid, high: Math.min(MAX_PLUME, mid * PLUME_SPREAD) };
  }
  if (style === "plinian" && mass < 1e7) style = "subplinian";

  // The lava.
  const lavaRate = style === "pillow" ? flow : (1 - ash) * flow;
  const lavaViscosity = Math.min(1e12, 10 ** degassed * (runny ? 1 : CRYSTAL_FACTOR));
  const byCooling = channelLength(lavaRate);
  const bySpreading = heapRadius(lavaRate, lavaViscosity, seconds);
  const lavaLength = Math.min(byCooling, bySpreading);
  const lavaVolume = (lavaRate * seconds * MELT_DENSITY) / LAVA_DENSITY;
  const tephraVolume = (mass * seconds) / DEPOSIT_DENSITY;
  const lavaOut = lavaRate * seconds >= 1 ? { rate: lavaRate, low: lavaLength / 2.6, mid: lavaLength, high: lavaLength * 2.6, volume: lavaVolume, limit: byCooling <= bySpreading ? "cooling" : "spreading" } : null;

  return {
    input,
    rock: rockName(silica),
    holds,
    viscosity: { deep, degassed, error: LOG_VISCOSITY_ERROR },
    bubblesFrom,
    capacity,
    flow,
    limited: flow < supply * 0.999,
    rise,
    runny,
    crack,
    bubbleSpeed,
    kept,
    freeGas: free * 100,
    foamDepth: foam,
    contact,
    style,
    ash,
    mass,
    speed: { low: speed / 2, mid: speed },
    fountain: ["hawaiian", "fissure", "strombolian"].includes(style) ? { low: throwHeight(speed) / 4, high: throwHeight(speed) } : null,
    plume,
    collapse,
    stability,
    jetWidth,
    burst,
    lava: lavaOut,
    tephraVolume,
    magmaVolume: flow * seconds,
    vei: vei(tephraVolume),
  };
}
export const STYLES = Object.freeze(["effusive", "hawaiian", "fissure", "strombolian", "dome", "vulcanian", "subplinian", "plinian", "phreatomagmatic", "pillow"]);
