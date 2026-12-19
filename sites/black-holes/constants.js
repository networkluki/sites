// Physical and astronomical constants in SI units. Pure data.
//
// CODATA 2018 (Tiesinga et al. 2021): c, h and k_B are exact by definition of the SI; G is measured
// and is the least certain of them (relative uncertainty 2.2e-5). IAU 2015 Resolution B3 gives the
// nominal solar and terrestrial values, IAU 2012 Resolution B2 the astronomical unit. These are
// the same values astropy.constants uses (its "codata2018" and "iau2015" sets), which is what
// tests/verify-math.py compares against.

export const C = 299_792_458; // speed of light, m/s (exact)
export const G = 6.6743e-11; // Newtonian constant of gravitation, m^3 kg^-1 s^-2
export const H_PLANCK = 6.626_070_15e-34; // Planck constant, J s (exact)
export const HBAR = H_PLANCK / (2 * Math.PI); // reduced Planck constant, J s
export const K_B = 1.380_649e-23; // Boltzmann constant, J/K (exact)
export const G_STANDARD = 9.806_65; // standard acceleration of gravity, m/s^2 (exact, conventional)

export const GM_SUN = 1.327_124_4e20; // nominal solar mass parameter, m^3/s^2
export const GM_EARTH = 3.986_004e14; // nominal terrestrial mass parameter, m^3/s^2
export const R_SUN = 6.957e8; // nominal solar radius, m
export const R_EARTH = 6.3781e6; // nominal terrestrial equatorial radius, m

export const AU = 149_597_870_700; // astronomical unit, m (exact)
export const JULIAN_YEAR = 31_557_600; // 365.25 days of 86 400 s
export const LIGHT_YEAR = C * JULIAN_YEAR; // m
export const PARSEC = (AU * 648_000) / Math.PI; // m

export const M_SUN = GM_SUN / G; // kg, about 1.988 41e30
export const M_EARTH = GM_EARTH / G; // kg, about 5.972 17e24

// Measured values used for comparisons on the page (see sources.js).
export const T_CMB = 2.7255; // temperature of the cosmic microwave background today, K (Fixsen 2009)
export const AGE_UNIVERSE_YEARS = 13.787e9; // Planck 2018 results VI
export const WATER_DENSITY = 1000; // kg/m^3, the conventional round value for liquid water
