// Black-body radiation: Planck's law, Wien's displacement law and a few totals. Pure functions in
// SI units. Invalid input (not a finite positive number) throws a RangeError: nothing here ever
// returns NaN.
import { BOLTZMANN_K, LIGHT_SPEED, PLANCK_H, STEFAN_BOLTZMANN, WIEN_B, WIEN_NU, WIEN_X, ZETA_3 } from "./constants.js?v=e6bed3822c";

export const MIN_TEMPERATURE = 1; // K, the range of the page's slider
export const MAX_TEMPERATURE = 10_000;

function positive(value, name) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) throw new RangeError(`${name} must be a positive number`);
  return value;
}

/**
 * Planck's law per unit wavelength: the spectral radiance B_λ(λ, T) in W m⁻² sr⁻¹ m⁻¹,
 * B_λ = 2 h c² / λ⁵ · 1 / (e^(h c / (λ k T)) − 1).
 */
export function planckLambda(wavelength, temperature) {
  positive(wavelength, "wavelength");
  positive(temperature, "temperature");
  const x = (PLANCK_H * LIGHT_SPEED) / (wavelength * BOLTZMANN_K * temperature);
  // expm1 keeps the long-wavelength end exact; for x > 700 the result underflows to 0, as it should.
  return (2 * PLANCK_H * LIGHT_SPEED ** 2) / wavelength ** 5 / Math.expm1(x);
}

/** Planck's law per unit frequency: B_ν(ν, T) in W m⁻² sr⁻¹ Hz⁻¹, B_ν = 2 h ν³ / c² · 1 / (e^(h ν / (k T)) − 1). */
export function planckNu(frequency, temperature) {
  positive(frequency, "frequency");
  positive(temperature, "temperature");
  const x = (PLANCK_H * frequency) / (BOLTZMANN_K * temperature);
  return (2 * PLANCK_H * frequency ** 3) / LIGHT_SPEED ** 2 / Math.expm1(x);
}

/** Wien's displacement law: the wavelength (m) where B_λ peaks, λ_max = b / T. */
export function wienPeakWavelength(temperature) {
  return WIEN_B / positive(temperature, "temperature");
}

/** The frequency (Hz) where B_ν peaks. Note that this is not c / λ_max: the two spectra peak in different places. */
export function wienPeakFrequency(temperature) {
  return WIEN_NU * positive(temperature, "temperature");
}

/** B_λ at its peak, in W m⁻² sr⁻¹ m⁻¹ (it grows as T⁵). */
export function peakRadiance(temperature) {
  return planckLambda(wienPeakWavelength(temperature), temperature);
}

/** B_λ(λ, T) divided by its peak value: a number from 0 to 1 that only depends on λ T. */
export function relativeRadiance(wavelength, temperature) {
  positive(wavelength, "wavelength");
  positive(temperature, "temperature");
  const x = (PLANCK_H * LIGHT_SPEED) / (wavelength * BOLTZMANN_K * temperature);
  // (x / x_peak)⁵ · (e^x_peak − 1) / (e^x − 1), written so that neither factor overflows.
  return (x / WIEN_X) ** 5 * (Math.expm1(WIEN_X) / Math.expm1(x));
}

/** Total power radiated per square metre of a black body: the Stefan–Boltzmann law, σ T⁴ (W/m²). */
export function radiantExitance(temperature) {
  return STEFAN_BOLTZMANN * positive(temperature, "temperature") ** 4;
}

/** Number of photons per cubic metre in black-body radiation: 16 π ζ(3) (k T / (h c))³. */
export function photonDensity(temperature) {
  return 16 * Math.PI * ZETA_3 * ((BOLTZMANN_K * positive(temperature, "temperature")) / (PLANCK_H * LIGHT_SPEED)) ** 3;
}

// The parts of the electromagnetic spectrum, by wavelength in metres (upper limits; the names are
// conventions, and the limits are the round numbers commonly used).
export const BANDS = Object.freeze([
  Object.freeze({ id: "gamma", max: 1e-11 }),
  Object.freeze({ id: "xray", max: 1e-8 }),
  Object.freeze({ id: "uv", max: 3.8e-7 }),
  Object.freeze({ id: "visible", max: 7.5e-7 }),
  Object.freeze({ id: "infrared", max: 1e-3 }),
  Object.freeze({ id: "microwave", max: 1 }),
  Object.freeze({ id: "radio", max: Infinity }),
]);

/** The id of the band a wavelength (m) belongs to. */
export function bandOf(wavelength) {
  positive(wavelength, "wavelength");
  return BANDS.find((band) => wavelength < band.max).id;
}

/** n wavelengths evenly spaced in log10 from min to max (both included), for drawing the curve. */
export function logSpace(min, max, n) {
  positive(min, "min");
  positive(max, "max");
  if (!Number.isInteger(n) || n < 2 || max <= min) throw new RangeError("logSpace needs n >= 2 and max > min");
  const a = Math.log10(min);
  const step = (Math.log10(max) - a) / (n - 1);
  return Array.from({ length: n }, (_, i) => 10 ** (a + i * step));
}
