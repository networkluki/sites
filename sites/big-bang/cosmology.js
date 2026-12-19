// Redshift relations and the flat ΛCDM model: the Friedmann equation integrated numerically for
// the age of the universe, lookback time and distances. Pure functions; invalid input throws a
// RangeError (fail closed), and nothing here returns NaN.
//
// The model: a spatially flat universe with matter (Ωm), a cosmological constant (ΩΛ) and, when
// asked for, radiation (Ωr: the photons of the 2.7255 K background plus 3.046 massless neutrino
// species). Flatness fixes ΩΛ = 1 − Ωm − Ωr. With a the scale factor (a = 1 today):
//
//   H(a) = H0 · E(a),   E(a) = sqrt(Ωr / a⁴ + Ωm / a³ + ΩΛ)
//   t(a) = (1 / H0) ∫₀ᵃ da' / (a' E(a'))            age when the scale factor was a
//   D(a) = (c / H0) ∫ₐ¹ da' / (a'² E(a'))            comoving distance light has crossed since a
//
// The integrals are done with adaptive Gauss–Kronrod quadrature (7 and 15 points) after the
// substitution a = u², which removes the square-root behaviour at a = 0. Requested relative
// tolerance: 1e-10. The unit tests compare with SciPy and Astropy to 1e-8.
import { BOLTZMANN_K, GRAVITATION_G, HBAR, LIGHT_SPEED, MPC_IN_MLY, NEUTRINO_FACTOR, N_EFF, T_CMB, hubbleDistanceMpc, hubbleTimeGyr, hubbleToSI } from "./constants.js?v=e6bed3822c";

export const LIMITS = Object.freeze({
  h0: Object.freeze({ min: 50, max: 90 }),
  omegaM: Object.freeze({ min: 0.05, max: 1 }),
  z: Object.freeze({ min: 0, max: 10_000 }),
});
export const TOLERANCE = 1e-10;

// Presets for the calculator. Radiation is switched off for the matter-only model, whose point
// is the textbook result t = 2 / (3 H0).
export const PRESETS = Object.freeze([
  Object.freeze({ id: "planck2018", h0: 67.66, omegaM: 0.3111, radiation: true, sources: Object.freeze(["planck2018"]) }),
  Object.freeze({ id: "wmap9", h0: 69.32, omegaM: 0.2865, radiation: true, sources: Object.freeze(["wmap9"]) }),
  Object.freeze({ id: "local", h0: 73.04, omegaM: 0.3111, radiation: true, sources: Object.freeze(["riess2022", "planck2018"]) }),
  Object.freeze({ id: "matterOnly", h0: 70, omegaM: 1, radiation: false, sources: Object.freeze([]) }),
]);
export const PRESET_IDS = Object.freeze(PRESETS.map((p) => p.id));
export const getPreset = (id) => PRESETS.find((p) => p.id === id) ?? null;

function finite(value, name) {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new RangeError(`${name} must be a finite number`);
  return value;
}

function within(value, name, min, max) {
  finite(value, name);
  if (value < min || value > max) throw new RangeError(`${name} must be between ${min} and ${max}`);
  return value;
}

// --- Redshift ----------------------------------------------------------------------------------------

/** Scale factor when light with redshift z was sent out: 1 + z = a_now / a_then, with a_now = 1. */
export function scaleFactor(z) {
  if (finite(z, "z") < 0) throw new RangeError("z must not be negative");
  return 1 / (1 + z);
}

/** The redshift of light sent out when the scale factor was a (0 < a ≤ 1). */
export function redshiftOf(a) {
  if (finite(a, "a") <= 0 || a > 1) throw new RangeError("a must be greater than 0 and at most 1");
  return 1 / a - 1;
}

/** Observed wavelength of light emitted at rest wavelength `emitted` (any unit) at redshift z. */
export function stretchedWavelength(emitted, z) {
  if (finite(emitted, "wavelength") <= 0) throw new RangeError("wavelength must be positive");
  if (finite(z, "z") < 0) throw new RangeError("z must not be negative");
  return emitted * (1 + z);
}

/** The redshift that turns the rest wavelength `emitted` into `observed` (same unit). */
export function redshiftFromWavelengths(observed, emitted) {
  if (finite(observed, "observed") <= 0 || finite(emitted, "emitted") <= 0) throw new RangeError("wavelengths must be positive");
  if (observed < emitted) throw new RangeError("the observed wavelength must not be shorter than the emitted one");
  return observed / emitted - 1;
}

/** Temperature of the background radiation at redshift z: T = T0 (1 + z). */
export function temperatureAt(z, today = T_CMB) {
  if (finite(z, "z") < 0) throw new RangeError("z must not be negative");
  if (finite(today, "temperature") <= 0) throw new RangeError("temperature must be positive");
  return today * (1 + z);
}

// --- The model ---------------------------------------------------------------------------------------

/**
 * Density parameters of radiation today for a Hubble constant h0 (km/s/Mpc): photons of
 * temperature tcmb, and neff massless neutrino species. Ω = ρ / ρ_crit with ρ_crit = 3 H0² / (8 π G)
 * and ρ_photons = (π² / 15) (k T)⁴ / (ħ³ c⁵).
 */
export function radiationOmega(h0, tcmb = T_CMB, neff = N_EFF) {
  within(h0, "h0", 1, 1000);
  if (finite(tcmb, "tcmb") < 0 || finite(neff, "neff") < 0) throw new RangeError("tcmb and neff must not be negative");
  const critical = (3 * hubbleToSI(h0) ** 2) / (8 * Math.PI * GRAVITATION_G);
  const photons = ((Math.PI ** 2 / 15) * (BOLTZMANN_K * tcmb) ** 4) / (HBAR ** 3 * LIGHT_SPEED ** 5);
  const gamma = photons / critical;
  const nu = NEUTRINO_FACTOR * neff * gamma;
  return { gamma, nu, total: gamma + nu };
}

/**
 * A validated model: { h0, omegaM, omegaR, omegaL, radiation }. h0 in km/s/Mpc within 50–90,
 * omegaM within 0.05–1. Throws a RangeError otherwise, also when Ωm + Ωr would exceed 1.
 */
export function makeModel({ h0, omegaM, radiation = true } = {}) {
  within(h0, "h0", LIMITS.h0.min, LIMITS.h0.max);
  within(omegaM, "omegaM", LIMITS.omegaM.min, LIMITS.omegaM.max);
  const omegaR = radiation ? radiationOmega(h0).total : 0;
  const omegaL = 1 - omegaM - omegaR;
  if (omegaL < 0) throw new RangeError("omegaM plus radiation must not exceed 1");
  return Object.freeze({ h0, omegaM, omegaR, omegaL, radiation: Boolean(radiation) });
}

export const REFERENCE = makeModel(PRESETS[0]);

function checkModel(model) {
  if (!model || typeof model !== "object") throw new RangeError("a model is required");
  for (const key of ["h0", "omegaM", "omegaR", "omegaL"]) finite(model[key], key);
  if (model.h0 <= 0 || model.omegaM <= 0 || model.omegaR < 0 || model.omegaL < 0) throw new RangeError("the model is not valid");
  return model;
}

/** E(a) = H(a) / H0. */
export function expansionRate(model, a) {
  checkModel(model);
  if (finite(a, "a") <= 0) throw new RangeError("a must be positive");
  return Math.sqrt(model.omegaR / a ** 4 + model.omegaM / a ** 3 + model.omegaL);
}

/** The Hubble parameter H(a) in km/s/Mpc. */
export function hubbleAt(model, a) {
  return model.h0 * expansionRate(model, a);
}

// --- Numerical integration ---------------------------------------------------------------------------

// Gauss–Kronrod nodes and weights (QUADPACK qk15): 15 Kronrod points, 7 of them Gauss points.
const XGK = [0.991455371120812639, 0.949107912342758525, 0.864864423359769073, 0.741531185599394440, 0.586087235467691130, 0.405845151377397167, 0.207784955007898468, 0];
const WGK = [0.022935322010529225, 0.063092092629978553, 0.104790010322250184, 0.140653259715525919, 0.169004726639267903, 0.190350578064785410, 0.204432940075298892, 0.209482141084727828];
const WG = [0.129484966168869693, 0.279705391489276668, 0.381830050505118945, 0.417959183673469388];
const MAX_DEPTH = 48;

function kronrod(f, a, b) {
  const centre = (a + b) / 2;
  const half = (b - a) / 2;
  const fc = f(centre);
  let gauss = WG[3] * fc;
  let kron = WGK[7] * fc;
  for (let i = 0; i < 7; i += 1) {
    const dx = half * XGK[i];
    const sum = f(centre - dx) + f(centre + dx);
    kron += WGK[i] * sum;
    if (i % 2 === 1) gauss += WG[(i - 1) / 2] * sum;
  }
  return { value: kron * half, error: Math.abs((kron - gauss) * half) };
}

/**
 * ∫ₐᵇ f(x) dx by adaptive Gauss–Kronrod quadrature. Intervals are halved until their error
 * estimate is below their share of tolerance × |integral| (or the depth limit is reached, in which
 * case a RangeError is thrown rather than returning a doubtful number).
 */
export function integrate(f, a, b, tolerance = TOLERANCE) {
  finite(a, "a");
  finite(b, "b");
  if (!(tolerance > 0)) throw new RangeError("tolerance must be positive");
  if (a === b) return 0;
  const whole = kronrod(f, a, b);
  if (!Number.isFinite(whole.value)) throw new RangeError("the integrand is not finite");
  const scale = Math.abs(whole.value) || Number.MIN_VALUE;
  const span = Math.abs(b - a);
  const refine = (lo, hi, estimate, depth) => {
    const share = tolerance * scale * (Math.abs(hi - lo) / span);
    // The Kronrod error estimate is pessimistic; QUADPACK's own rescaling is not needed here.
    if (estimate.error <= share) return estimate.value;
    if (depth >= MAX_DEPTH) throw new RangeError("the integral did not converge");
    const mid = (lo + hi) / 2;
    const left = kronrod(f, lo, mid);
    const right = kronrod(f, mid, hi);
    if (!Number.isFinite(left.value) || !Number.isFinite(right.value)) throw new RangeError("the integrand is not finite");
    return refine(lo, mid, left, depth + 1) + refine(mid, hi, right, depth + 1);
  };
  return refine(a, b, whole, 0);
}

// With a = u²: da / (a E) = 2 u³ du / sqrt(Ωr + Ωm u² + ΩΛ u⁸), smooth down to u = 0 (also for Ωr = 0,
// where it is written 2 u² / sqrt(Ωm + ΩΛ u⁶) to avoid 0/0).
function timeIntegrand(model) {
  const { omegaM: m, omegaR: r, omegaL: l } = model;
  if (r === 0) return (u) => (2 * u * u) / Math.sqrt(m + l * u ** 6);
  return (u) => (2 * u ** 3) / Math.sqrt(r + m * u * u + l * u ** 8);
}

// da / (a² E) = 2 u du / sqrt(Ωr + Ωm u² + ΩΛ u⁸); for Ωr = 0 this is 2 / sqrt(Ωm + ΩΛ u⁶).
function distanceIntegrand(model) {
  const { omegaM: m, omegaR: r, omegaL: l } = model;
  if (r === 0) return (u) => 2 / Math.sqrt(m + l * u ** 6);
  return (u) => (2 * u) / Math.sqrt(r + m * u * u + l * u ** 8);
}

function checkScale(a, name = "a") {
  if (finite(a, name) < 0 || a > 100) throw new RangeError(`${name} must be between 0 and 100`);
  return a;
}

// --- Times and distances -----------------------------------------------------------------------------

/** Time in Gyr for the scale factor to grow from a1 to a2 (0 ≤ a1 ≤ a2). */
export function timeBetween(model, a1, a2) {
  checkModel(model);
  checkScale(a1, "a1");
  checkScale(a2, "a2");
  if (a2 < a1) throw new RangeError("a2 must not be smaller than a1");
  return hubbleTimeGyr(model.h0) * integrate(timeIntegrand(model), Math.sqrt(a1), Math.sqrt(a2));
}

/** Age of the universe in Gyr when the scale factor was a (a = 1: today). */
export function ageAt(model, a = 1) {
  return timeBetween(model, 0, a);
}

/** Age of the universe today, in Gyr. */
export function age(model) {
  return ageAt(model, 1);
}

/** Age of the universe in Gyr when light with redshift z was sent out. */
export function ageAtRedshift(model, z) {
  return ageAt(model, scaleFactor(z));
}

/** Lookback time in Gyr: how long the light with redshift z has travelled. */
export function lookbackTime(model, z) {
  return timeBetween(model, scaleFactor(z), 1);
}

/** Comoving distance in Mpc to a source at redshift z: where it is today. */
export function comovingDistance(model, z) {
  checkModel(model);
  return hubbleDistanceMpc(model.h0) * integrate(distanceIntegrand(model), Math.sqrt(scaleFactor(z)), 1);
}

/** The particle horizon in Mpc: the present distance to the farthest matter whose light can have reached us. */
export function particleHorizon(model) {
  checkModel(model);
  return hubbleDistanceMpc(model.h0) * integrate(distanceIntegrand(model), 0, 1);
}

/** Megaparsecs to billions of light-years. */
export const toGly = (mpc) => (finite(mpc, "distance") * MPC_IN_MLY) / 1000;

/**
 * The scale factor at cosmic time tGyr (inverse of ageAt), found by bisection in ln a to a
 * relative accuracy of 1e-12 in a. tGyr must be positive and not later than the age at a = 100.
 */
export function scaleFactorAtAge(model, tGyr) {
  checkModel(model);
  if (finite(tGyr, "time") <= 0) throw new RangeError("time must be positive");
  let lo = Math.log(1e-60);
  let hi = Math.log(100);
  if (tGyr > ageAt(model, 100)) throw new RangeError("time is beyond the range of the model");
  for (let i = 0; i < 200 && hi - lo > 1e-13; i += 1) {
    const mid = (lo + hi) / 2;
    if (ageAt(model, Math.exp(mid)) < tGyr) lo = mid;
    else hi = mid;
  }
  return Math.exp((lo + hi) / 2);
}

/** Redshift at which matter and radiation had the same density: 1 + z = Ωm / Ωr (needs radiation). */
export function equalityRedshift(model) {
  checkModel(model);
  if (model.omegaR <= 0) throw new RangeError("the model has no radiation");
  return model.omegaM / model.omegaR - 1;
}

/**
 * Redshift at which the expansion changed from slowing down to speeding up, with radiation
 * neglected (it is tiny by then): 1 + z = (2 ΩΛ / Ωm)^(1/3). Throws if the model never accelerates.
 */
export function accelerationRedshift(model) {
  checkModel(model);
  const ratio = (2 * model.omegaL) / model.omegaM;
  if (ratio <= 1) throw new RangeError("the expansion of this model is not accelerating today");
  return Math.cbrt(ratio) - 1;
}

/** Everything the calculator shows for one model and one redshift. Times in Gyr, distances in Gly. */
export function summarise(model, z) {
  within(z, "z", LIMITS.z.min, LIMITS.z.max);
  const now = age(model);
  const then = ageAtRedshift(model, z);
  return {
    age: now,
    ageAtZ: then,
    lookback: now - then,
    scale: scaleFactor(z),
    temperature: temperatureAt(z),
    distanceNow: toGly(comovingDistance(model, z)),
    distanceThen: toGly(comovingDistance(model, z)) * scaleFactor(z),
    horizon: toGly(particleHorizon(model)),
    hubbleTime: hubbleTimeGyr(model.h0),
    hubbleDistance: toGly(hubbleDistanceMpc(model.h0)),
    hubbleAtZ: hubbleAt(model, scaleFactor(z)),
  };
}

// --- Input from the page -----------------------------------------------------------------------------

/**
 * Reads a number typed by the visitor: digits with an optional decimal part after a point or a
 * comma ("67.4" or "67,4"). Returns { ok: true, value } or { ok: false, code: "empty" | "format" }.
 */
export function parseDecimal(text) {
  const raw = typeof text === "string" ? text.trim() : "";
  if (raw === "") return { ok: false, code: "empty" };
  if (raw.length > 12 || !/^\d{1,6}(?:[.,]\d{1,6})?$/.test(raw)) return { ok: false, code: "format" };
  return { ok: true, value: Number(raw.replace(",", ".")) };
}

/**
 * Validates the calculator's three fields. Returns { ok, values: { h0, omegaM, z }, errors } where
 * errors maps a field to "empty", "format" or "range"; "sum" on omegaM means Ωm + Ωr > 1.
 */
export function validateInputs({ h0, omegaM, z, radiation = true } = {}) {
  const errors = {};
  const values = {};
  for (const [field, text] of [["h0", h0], ["omegaM", omegaM], ["z", z]]) {
    const parsed = parseDecimal(text);
    if (!parsed.ok) errors[field] = parsed.code;
    else if (parsed.value < LIMITS[field].min || parsed.value > LIMITS[field].max) errors[field] = "range";
    else values[field] = parsed.value;
  }
  if (!errors.h0 && !errors.omegaM && radiation && values.omegaM + radiationOmega(values.h0).total > 1) errors.omegaM = "sum";
  return { ok: Object.keys(errors).length === 0, values, errors };
}
