// The thermal history behind the timeline: temperature, typical particle energy and size of the
// universe at a given time after the start of the expansion. Pure functions.
//
// Two regimes, joined at 1000 seconds:
//
//  * From 1000 s until today the flat ΛCDM reference model (Planck 2018 with radiation) is used:
//    the time fixes the scale factor a, and the radiation temperature is T = T0 / a. This is good
//    to about a percent, so values are shown with two significant figures.
//
//  * Before that the universe is radiation-dominated and the textbook relation holds,
//        t = sqrt(45 ħ³ c⁵ / (16 π³ G g*)) / (k T)²        (t ≈ 2.4 s · g*^(−1/2) · (k T / MeV)^(−2))
//    where g* counts the kinds of particles that are light enough to be part of the hot gas.
//    g* falls in steps as the universe cools; here it is interpolated between the standard values
//    (106.75 for all Standard Model particles, 61.75 just before quarks are confined, 10.75 for
//    photons, electrons, positrons and neutrinos, about 3.4 today). The result is an order of
//    magnitude, and is shown as one ("about 10¹² K").
//
// Earlier than 10⁻³² s nothing is established (inflation, grand unification, the Planck epoch):
// the functions return no numbers there, only the flag.
import { BOLTZMANN_K, EV, GIGAYEAR, GRAVITATION_G, HBAR, LIGHT_SPEED, MEGAPARSEC, NEUTRINO_FACTOR, N_EFF, T_CMB } from "./constants.js?v=018340d604";
import { REFERENCE, age, particleHorizon, scaleFactorAtAge } from "./cosmology.js?v=018340d604";

export const MIN_LOG_TIME = -44; // log10 of seconds: just before the Planck time (5.4e-44 s)
export const ESTABLISHED_LOG_TIME = -32; // earlier than this: not established
export const MODEL_LOG_TIME = 3; // later than this: the ΛCDM model, two significant figures

// Effective degrees of freedom today: photons (2) plus massless neutrinos. For the energy density
// g* = 2 (1 + 0.2271 N_eff) ≈ 3.38; for the entropy g*s = 2 + (7/8) · 2 · N_eff · (4/11) ≈ 3.94.
export const G_ENERGY_TODAY = 2 * (1 + NEUTRINO_FACTOR * N_EFF);
export const G_ENTROPY_TODAY = 2 + (7 / 8) * 2 * N_EFF * (4 / 11);

// [log10 seconds, g* for energy, g* for entropy]; constant outside, interpolated linearly between.
export const G_ANCHORS = Object.freeze([
  Object.freeze([-11, 106.75, 106.75]),
  Object.freeze([-5, 61.75, 61.75]),
  Object.freeze([-4, 10.75, 10.75]),
  Object.freeze([0, 10.75, 10.75]),
  Object.freeze([2, G_ENERGY_TODAY, G_ENTROPY_TODAY]),
]);

function finite(value, name) {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new RangeError(`${name} must be a finite number`);
  return value;
}

/** { energy, entropy }: the effective numbers of particle kinds at log10(t / s). */
export function degreesOfFreedom(logSeconds) {
  finite(logSeconds, "time");
  const first = G_ANCHORS[0];
  const last = G_ANCHORS[G_ANCHORS.length - 1];
  if (logSeconds <= first[0]) return { energy: first[1], entropy: first[2] };
  if (logSeconds >= last[0]) return { energy: last[1], entropy: last[2] };
  const i = G_ANCHORS.findIndex((anchor) => anchor[0] > logSeconds);
  const [x0, e0, s0] = G_ANCHORS[i - 1];
  const [x1, e1, s1] = G_ANCHORS[i];
  const f = (logSeconds - x0) / (x1 - x0);
  return { energy: e0 + f * (e1 - e0), entropy: s0 + f * (s1 - s0) };
}

/** Temperature in kelvin of a radiation-dominated universe at time t (s) with g* kinds of particles. */
export function radiationEraTemperature(seconds, gStar) {
  if (finite(seconds, "time") <= 0) throw new RangeError("time must be positive");
  if (finite(gStar, "g*") <= 0) throw new RangeError("g* must be positive");
  const kT = ((45 * HBAR ** 3 * LIGHT_SPEED ** 5) / (16 * Math.PI ** 3 * GRAVITATION_G * gStar)) ** 0.25 / Math.sqrt(seconds);
  return kT / BOLTZMANN_K;
}

// The age and the horizon of a model are needed for every reading; they are computed once per model.
const basics = new WeakMap();
function basicsOf(model) {
  if (!basics.has(model)) basics.set(model, { ageSeconds: age(model) * GIGAYEAR, horizon: particleHorizon(model) * MEGAPARSEC });
  return basics.get(model);
}

/** log10 of the age of the reference universe in seconds: the right-hand end of the timeline. */
export function maxLogTime(model = REFERENCE) {
  return Math.log10(basicsOf(model).ageSeconds);
}

/**
 * The state of the universe at log10(t / s). Returns
 *   { logSeconds, seconds, established, precision: "none" | "order" | "two",
 *     temperature (K), energy (eV, k T), scale (a; 1 today), redshift, radius (m) }
 * where radius is the size then of the region that is the observable universe today. Before
 * 10⁻³² s the numbers are null. Times later than today are clamped to today.
 */
export function stateAt(logSeconds, model = REFERENCE) {
  finite(logSeconds, "time");
  if (logSeconds < MIN_LOG_TIME) throw new RangeError("time is before the start of the timeline");
  const { ageSeconds, horizon } = basicsOf(model);
  const today = logSeconds >= Math.log10(ageSeconds);
  const seconds = today ? ageSeconds : 10 ** logSeconds;
  const base = { logSeconds: today ? Math.log10(ageSeconds) : logSeconds, seconds, established: logSeconds >= ESTABLISHED_LOG_TIME };
  if (!base.established) return { ...base, precision: "none", temperature: null, energy: null, scale: null, redshift: null, radius: null };
  let temperature;
  let scale;
  if (logSeconds >= MODEL_LOG_TIME) {
    scale = today ? 1 : scaleFactorAtAge(model, seconds / GIGAYEAR);
    temperature = T_CMB / scale;
  } else {
    const g = degreesOfFreedom(logSeconds);
    temperature = radiationEraTemperature(seconds, g.energy);
    // Entropy is conserved: g*s (a T)³ stays the same.
    scale = (T_CMB / temperature) * Math.cbrt(G_ENTROPY_TODAY / g.entropy);
  }
  return {
    ...base,
    precision: logSeconds >= MODEL_LOG_TIME ? "two" : "order",
    temperature,
    energy: (BOLTZMANN_K * temperature) / EV,
    scale,
    redshift: 1 / scale - 1,
    radius: scale * horizon,
  };
}
