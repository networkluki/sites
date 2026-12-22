// The numbers on the "What if" cards, computed: the unit tests compare them with the texts and with SciPy. SI units.
export const EARTH_RADIUS = 6378137; // m, at the equator (NASA fact sheet)
export const SIDEREAL_DAY = 86164.1; // s
export const ORBIT_SPEED = (2 * Math.PI * 149597870700) / (365.256 * 86400); // m/s, mean, circular orbit
export const G0 = 9.80665; // m/s², standard gravity
export const C = 299792458; // m/s, exact

/** Speed of the ground at a latitude, and how far a straight line rises above it. */
export const groundSpeed = (latitude = 0) => ((2 * Math.PI * EARTH_RADIUS) / SIDEREAL_DAY) * Math.cos((latitude * Math.PI) / 180);
/** Height gained in t seconds along the tangent at the equator (exact geometry). */
export const driftHeight = (t) => Math.hypot(EARTH_RADIUS, groundSpeed() * t) - EARTH_RADIUS;
/** The first second as ½·(v²/R)·t², straight up at a latitude (it shrinks with the square of the cosine). */
export const driftFirstSecond = (latitude = 0) => (0.5 * groundSpeed(latitude) ** 2) / EARTH_RADIUS;
export const orbitDistance = (seconds) => ORBIT_SPEED * seconds;
/** Speed after falling h metres without air. */
export const impactSpeed = (h) => Math.sqrt(2 * G0 * h);
/** Braking distance from v (m/s) with friction coefficient mu. */
export const brakingDistance = (v, mu) => (v * v) / (2 * mu * G0);
/** Height of the n-th bounce when each one gives `factor` times the energy. */
export const bounceHeight = (start, factor, n) => start * factor ** n;
/** The chance that n molecules are all in the left half at once. */
export const allLeft = (n) => 0.5 ** n;
/** Recoil speed of the Earth when m kg jumps up at v m/s. */
export const earthRecoil = (m, v) => (m * v) / 5.972e24;
/** Electric repulsion divided by gravitational pull between two protons. */
export const protonRatio = () => (8.9875517923e9 * 1.602176634e-19 ** 2) / (6.6743e-11 * 1.67262192e-27 ** 2);
/** Force between two protons at distance r, in newton. */
export const protonForce = (r) => (8.9875517923e9 * 1.602176634e-19 ** 2) / (r * r);
/** Speed of the electron in Bohr's model of hydrogen: the fine-structure constant times c. */
export const bohrSpeed = () => 7.2973525643e-3 * C;
/** Time for a fall straight through an Earth of even density, to the other side. */
export const tunnelTime = () => Math.PI * Math.sqrt(EARTH_RADIUS / G0);
export const lightDelay = (metres) => metres / C;
