// The maths behind every number on the page. Pure functions in SI units, no DOM.
//
// Everything here is for a non-rotating, uncharged (Schwarzschild) black hole unless a function
// says otherwise. Invalid input never produces NaN: it throws an InputError with a code that the
// page turns into a message.
import { AU, C, G, GM_SUN, G_STANDARD, HBAR, JULIAN_YEAR, K_B, LIGHT_YEAR, M_SUN, PARSEC } from "./constants.js?v=4fe26551bd";

export class InputError extends Error {
  constructor(code, detail = "") {
    super(detail ? `${code}: ${detail}` : code);
    this.name = "InputError";
    this.code = code;
  }
}

/** Masses the formulas accept, in kilograms: from one kilogram to far above any known black hole. */
export const MASS_RANGE_KG = Object.freeze([1, 1e42]);

const isNumber = (value) => typeof value === "number" && Number.isFinite(value);

function checkMass(massKg) {
  if (!isNumber(massKg)) throw new InputError("notNumber", "mass");
  if (massKg < MASS_RANGE_KG[0] || massKg > MASS_RANGE_KG[1]) throw new InputError("massRange");
  return massKg;
}

function checkPositive(value, name) {
  if (!isNumber(value)) throw new InputError("notNumber", name);
  if (value <= 0) throw new InputError("notPositive", name);
  return value;
}

// --- Unit conversions ----------------------------------------------------------------------------

const convert = (factor) => (value) => {
  if (!isNumber(value)) throw new InputError("notNumber", "value");
  return value * factor;
};
const invert = (factor) => (value) => {
  if (!isNumber(value)) throw new InputError("notNumber", "value");
  return value / factor;
};

export const solarMassesToKg = convert(M_SUN);
export const kgToSolarMasses = invert(M_SUN);
export const auToMetres = convert(AU);
export const metresToAu = invert(AU);
export const lightYearsToMetres = convert(LIGHT_YEAR);
export const metresToLightYears = invert(LIGHT_YEAR);
export const parsecsToMetres = convert(PARSEC);
export const metresToParsecs = invert(PARSEC);
export const yearsToSeconds = convert(JULIAN_YEAR);
export const secondsToYears = invert(JULIAN_YEAR);

// --- Radii ---------------------------------------------------------------------------------------

/** Schwarzschild radius r_s = 2GM/c^2 in metres: the radius of the event horizon. */
export function schwarzschildRadius(massKg) {
  return (2 * G * checkMass(massKg)) / (C * C);
}

/** The same for a mass in solar masses, using the nominal solar mass parameter GM_sun directly. */
export function schwarzschildRadiusSolar(massSolar) {
  checkMass(solarMassesToKg(massSolar));
  return (2 * GM_SUN * massSolar) / (C * C);
}

/** Photon sphere: the radius where light can circle the hole, 1.5 r_s. */
export function photonSphereRadius(massKg) {
  return 1.5 * schwarzschildRadius(massKg);
}

/** Innermost stable circular orbit for matter, 3 r_s (non-rotating hole). */
export function iscoRadius(massKg) {
  return 3 * schwarzschildRadius(massKg);
}

function checkSpin(spin) {
  if (!isNumber(spin)) throw new InputError("notNumber", "spin");
  if (spin < 0 || spin > 1) throw new InputError("spinRange");
  return spin;
}

/**
 * Rotating (Kerr) hole with dimensionless spin a* in [0, 1], radii in units of r_s
 * (Boyer–Lindquist coordinates). Outer event horizon: (1 + sqrt(1 − a*^2)) / 2.
 */
export function kerrHorizon(spin) {
  const a = checkSpin(spin);
  return (1 + Math.sqrt(1 - a * a)) / 2;
}

/** Outer edge of the ergosphere at polar angle theta (0 at the pole), in units of r_s. */
export function kerrErgosphere(spin, theta) {
  const a = checkSpin(spin);
  if (!isNumber(theta)) throw new InputError("notNumber", "theta");
  const cos = Math.cos(theta);
  return (1 + Math.sqrt(1 - a * a * cos * cos)) / 2;
}

/**
 * Innermost stable circular orbit in the equatorial plane of a Kerr hole, in units of r_s
 * (Bardeen, Press & Teukolsky 1972). prograde: the orbit turns the same way as the hole.
 */
export function kerrIsco(spin, prograde = true) {
  const a = checkSpin(spin);
  const z1 = 1 + Math.cbrt(1 - a * a) * (Math.cbrt(1 + a) + Math.cbrt(1 - a));
  const z2 = Math.sqrt(3 * a * a + z1 * z1);
  const root = Math.sqrt((3 - z1) * (3 + z1 + 2 * z2));
  const inUnitsOfGM = 3 + z2 + (prograde ? -root : root);
  return inUnitsOfGM / 2; // r_s = 2 GM/c^2
}

// --- Density and gravity -------------------------------------------------------------------------

/**
 * Mass divided by the volume of a sphere with the Schwarzschild radius, kg/m^3:
 * 3c^6 / (32 pi G^3 M^2). A bookkeeping number, not the density of anything inside.
 */
export function meanDensity(massKg) {
  const m = checkMass(massKg);
  return (3 * C ** 6) / (32 * Math.PI * G ** 3 * m * m);
}

/** The mass (kg) whose mean density inside the horizon equals `density` (kg/m^3). */
export function massForDensity(density) {
  const rho = checkPositive(density, "density");
  return Math.sqrt((3 * C ** 6) / (32 * Math.PI * G ** 3 * rho));
}

/** Newtonian escape speed from radius r (m) around mass M (kg), in m/s. */
export function escapeSpeed(massKg, radius) {
  const m = checkPositive(massKg, "mass");
  return Math.sqrt((2 * G * m) / checkPositive(radius, "radius"));
}

/** Newtonian escape speed as a fraction of c at x = r / r_s (x >= 1): sqrt(1 / x). */
export function escapeFraction(x) {
  if (!isNumber(x)) throw new InputError("notNumber", "radius");
  if (x < 1) throw new InputError("insideHorizon");
  return Math.sqrt(1 / x);
}

/**
 * Tidal stretch: the difference in gravitational acceleration between the two ends of a body of
 * length h (m) pointing at the hole, at distance r (m) from the centre. Newtonian estimate
 * 2GM h / r^3 in m/s^2, valid for h much smaller than r.
 */
export function tidalAcceleration(massKg, radius, height) {
  const m = checkMass(massKg);
  const r = checkPositive(radius, "radius");
  const h = checkPositive(height, "height");
  if (h > r / 10) throw new InputError("bodyTooLong");
  return (2 * G * m * h) / r ** 3;
}

/** The same estimate at the event horizon: h c^6 / (4 G^2 M^2). */
export function tidalAtHorizon(massKg, height) {
  return tidalAcceleration(massKg, schwarzschildRadius(massKg), height);
}

/** Distance from the centre (m) at which the tidal stretch over h equals `acceleration`. */
export function tidalDistance(massKg, height, acceleration = G_STANDARD) {
  const m = checkMass(massKg);
  const h = checkPositive(height, "height");
  const a = checkPositive(acceleration, "acceleration");
  return Math.cbrt((2 * G * m * h) / a);
}

// --- Time and light ------------------------------------------------------------------------------

function checkOutside(x) {
  if (!isNumber(x)) throw new InputError("notNumber", "radius");
  if (x <= 0) throw new InputError("notPositive", "radius");
  if (x === 1) throw new InputError("atHorizon");
  if (x < 1) throw new InputError("insideHorizon");
  return x;
}

/**
 * Gravitational time dilation for a clock held still at x = r / r_s, compared with a clock far
 * away: d(tau)/dt = sqrt(1 − 1/x). Only defined outside the horizon (x > 1): nothing can hover
 * at or inside it.
 */
export function timeDilation(x) {
  return Math.sqrt(1 - 1 / checkOutside(x));
}

/** Gravitational redshift 1 + z = 1 / sqrt(1 − 1/x) of light sent from x and received far away. */
export function redshiftFactor(x) {
  return 1 / timeDilation(x);
}

/** Wavelength received far away for light emitted with `wavelength` by a source hovering at x. */
export function observedWavelength(wavelength, x) {
  return checkPositive(wavelength, "wavelength") * redshiftFactor(x);
}

/**
 * Bending of a light ray that passes far from a mass: 4GM / (c^2 b) radians for impact
 * parameter b (m). A weak-field formula: refused closer than 20 r_s.
 */
export function lightDeflection(massKg, impact) {
  const rs = schwarzschildRadius(massKg);
  const b = checkPositive(impact, "impact");
  if (b < 20 * rs) throw new InputError("notWeakField");
  return (2 * rs) / b;
}

/**
 * The longest time (s) that can pass on a clock falling from the horizon to the centre of a
 * non-rotating hole: pi G M / c^3, which is (pi / 2) r_s / c. Firing an engine only shortens it.
 */
export function longestFallTime(massKg) {
  return (Math.PI * G * checkMass(massKg)) / C ** 3;
}

/** Diameter of the dark "shadow" seen from far away, in units of the horizon's diameter: sqrt(27) / 2. */
export const SHADOW_TO_HORIZON = Math.sqrt(27) / 2;

// --- Orbits --------------------------------------------------------------------------------------

/**
 * Kepler's third law: the total mass (kg) that keeps a body on an orbit with period T (s) and
 * semi-major axis a (m): 4 pi^2 a^3 / (G T^2). The eccentricity does not enter.
 */
export function keplerMass(periodSeconds, semiMajorAxis) {
  const t = checkPositive(periodSeconds, "period");
  const a = checkPositive(semiMajorAxis, "axis");
  return (4 * Math.PI ** 2 * a ** 3) / (G * t * t);
}

/** The same in the astronomer's units: years and astronomical units in, solar masses out. */
export function keplerMassSolar(periodYears, axisAu) {
  const t = checkPositive(periodYears, "period") * JULIAN_YEAR;
  const a = checkPositive(axisAu, "axis") * AU;
  return (4 * Math.PI ** 2 * a ** 3) / (GM_SUN * t * t);
}

/** Orbital period (s) for a total mass (kg) and semi-major axis (m). */
export function keplerPeriod(massKg, semiMajorAxis) {
  const m = checkPositive(massKg, "mass");
  const a = checkPositive(semiMajorAxis, "axis");
  return 2 * Math.PI * Math.sqrt(a ** 3 / (G * m));
}

export const ECCENTRICITY_RANGE = Object.freeze([0, 0.95]);

function checkEccentricity(e) {
  if (!isNumber(e)) throw new InputError("notNumber", "eccentricity");
  if (e < ECCENTRICITY_RANGE[0] || e > ECCENTRICITY_RANGE[1]) throw new InputError("eccentricityRange");
  return e;
}

/**
 * Solves Kepler's equation E − e sin E = M for the eccentric anomaly E (radians) by Newton's
 * method, to about 1e-13. M may be any finite angle.
 */
export function eccentricAnomaly(meanAnomaly, eccentricity) {
  const e = checkEccentricity(eccentricity);
  if (!isNumber(meanAnomaly)) throw new InputError("notNumber", "anomaly");
  const turns = Math.floor(meanAnomaly / (2 * Math.PI));
  const m = meanAnomaly - turns * 2 * Math.PI; // in [0, 2 pi)
  let big = e < 0.8 ? m : Math.PI;
  for (let i = 0; i < 60; i += 1) {
    const step = (big - e * Math.sin(big) - m) / (1 - e * Math.cos(big));
    big -= step;
    if (Math.abs(step) < 1e-14) break;
  }
  return big + turns * 2 * Math.PI;
}

/**
 * Position on an ellipse with semi-major axis 1 and the attracting mass at the origin (a focus),
 * after `phase` of a period (0 = closest approach). Returns { x, y, r }.
 */
export function orbitPosition(phase, eccentricity) {
  const e = checkEccentricity(eccentricity);
  if (!isNumber(phase)) throw new InputError("notNumber", "phase");
  const big = eccentricAnomaly(2 * Math.PI * phase, e);
  const x = Math.cos(big) - e;
  const y = Math.sqrt(1 - e * e) * Math.sin(big);
  return { x, y, r: 1 - e * Math.cos(big) };
}

// --- Hawking radiation -----------------------------------------------------------------------------

/** Hawking temperature T = hbar c^3 / (8 pi G M k_B) in kelvin. */
export function hawkingTemperature(massKg) {
  return (HBAR * C ** 3) / (8 * Math.PI * G * checkMass(massKg) * K_B);
}

/** The mass (kg) whose Hawking temperature is `temperature` (K). */
export function massForTemperature(temperature) {
  return (HBAR * C ** 3) / (8 * Math.PI * G * checkPositive(temperature, "temperature") * K_B);
}

/**
 * Power radiated, in watts, if the horizon shone as a perfect black body of that temperature in
 * photons only: hbar c^6 / (15360 pi G^2 M^2). The standard textbook estimate.
 */
export function hawkingPower(massKg) {
  const m = checkMass(massKg);
  return (HBAR * C ** 6) / (15_360 * Math.PI * G * G * m * m);
}

/**
 * Time (s) for an isolated hole to radiate all its mass away at that rate:
 * 5120 pi G^2 M^3 / (hbar c^4). Same assumptions as hawkingPower; nothing falls in.
 */
export function evaporationTime(massKg) {
  const m = checkMass(massKg);
  return (5120 * Math.PI * G * G * m ** 3) / (HBAR * C ** 4);
}

/** The mass (kg) that would take `seconds` to evaporate by the same estimate. */
export function massForLifetime(seconds) {
  const t = checkPositive(seconds, "time");
  return Math.cbrt((t * HBAR * C ** 4) / (5120 * Math.PI * G * G));
}
