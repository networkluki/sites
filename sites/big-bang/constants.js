// Physical constants and unit conversions used by the maths modules. Pure data, SI units.
//
// h, c, k and e are exact by the definition of the SI (2019). The values are those of CODATA 2018
// (the same in CODATA 2022). G is measured: CODATA 2018, relative uncertainty 2.2e-5.
// The astronomical unit is exact (IAU 2012 Resolution B2) and so is the parsec, 648000/π au
// (IAU 2015 Resolution B2). A year here is always the Julian year of 365.25 days.

export const PLANCK_H = 6.62607015e-34; // J s (exact)
export const LIGHT_SPEED = 299_792_458; // m/s (exact)
export const BOLTZMANN_K = 1.380649e-23; // J/K (exact)
export const ELEMENTARY_CHARGE = 1.602176634e-19; // C (exact); 1 eV = this many joules
export const GRAVITATION_G = 6.6743e-11; // m³ kg⁻¹ s⁻² (CODATA 2018: 6.67430(15)e-11)

export const HBAR = PLANCK_H / (2 * Math.PI);
export const EV = ELEMENTARY_CHARGE; // J

// Wien's displacement law, λ_max · T = b. b = h c / (k x) where x solves x = 5 (1 − e^−x):
// x = 4.965114231744276…, which gives CODATA's b = 2.897771955… × 10⁻³ m K.
export const WIEN_X = 4.965114231744276;
export const WIEN_B = (PLANCK_H * LIGHT_SPEED) / (BOLTZMANN_K * WIEN_X); // m K
// The peak of the spectrum per unit frequency is somewhere else: h ν_max = y k T, y = 3 (1 − e^−y).
export const WIEN_Y = 2.821439372122079;
export const WIEN_NU = (WIEN_Y * BOLTZMANN_K) / PLANCK_H; // Hz/K (about 58.79 GHz per kelvin)

export const STEFAN_BOLTZMANN = (2 * Math.PI ** 5 * BOLTZMANN_K ** 4) / (15 * PLANCK_H ** 3 * LIGHT_SPEED ** 2); // W m⁻² K⁻⁴
export const ZETA_3 = 1.2020569031595942; // Riemann ζ(3), for the number of photons in black-body radiation

export const ASTRONOMICAL_UNIT = 149_597_870_700; // m (exact)
export const PARSEC = (648_000 / Math.PI) * ASTRONOMICAL_UNIT; // m, 3.0856775814913673e16
export const MEGAPARSEC = 1e6 * PARSEC; // m
export const KM_PER_MPC = MEGAPARSEC / 1000; // 3.0856775814913673e19 km in one megaparsec
export const JULIAN_YEAR = 365.25 * 86_400; // s, 31 557 600
export const GIGAYEAR = 1e9 * JULIAN_YEAR; // s
export const LIGHT_YEAR = LIGHT_SPEED * JULIAN_YEAR; // m, 9.4607304725808e15
export const MPC_IN_MLY = MEGAPARSEC / (1e6 * LIGHT_YEAR); // 1 Mpc = 3.2615637… million light-years

// The temperature of the cosmic microwave background today (Fixsen 2009: 2.72548 ± 0.00057 K)
// and the effective number of neutrino species used by Planck 2018.
export const T_CMB = 2.7255; // K
export const N_EFF = 3.046;
// Energy density of one massless neutrino species relative to the photons: (7/8) (4/11)^(4/3).
export const NEUTRINO_FACTOR = (7 / 8) * (4 / 11) ** (4 / 3); // 0.22710731766…

/** Converts a Hubble constant in km/s/Mpc to 1/s. */
export function hubbleToSI(h0) {
  return h0 / KM_PER_MPC;
}

/** The Hubble time 1/H0 in gigayears, for H0 in km/s/Mpc (977.79… / H0). */
export function hubbleTimeGyr(h0) {
  return KM_PER_MPC / h0 / GIGAYEAR;
}

/** The Hubble distance c/H0 in megaparsecs, for H0 in km/s/Mpc. */
export function hubbleDistanceMpc(h0) {
  return LIGHT_SPEED / 1000 / h0;
}

export const mpcToGly = (mpc) => (mpc * MPC_IN_MLY) / 1000;
export const kelvinToEv = (kelvin) => (BOLTZMANN_K * kelvin) / EV;
