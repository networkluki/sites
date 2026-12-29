// The physics of the page, free of any drawing. Lengths and times are counted in units of the mass
// of the hole, G M / c² and G M / c³, so the event horizon of a hole that does not spin is at r = 2
// and the speed of light is 1. The functions at the top turn that into metres and seconds.

export const C = 299792458; // m/s, exact
export const G = 6.6743e-11; // m³ kg⁻¹ s⁻², CODATA
export const GM_SUN = 1.32712440018e20; // m³/s²
export const PLANCK = 1.616255e-35; // m, CODATA
/** Masses in solar masses: a typical hole left by a star, Sagittarius A* and M87*. */
export const HOLES = Object.freeze({ star: 10, sgra: 4.3e6, m87: 6.5e9 });

export const metres = (suns) => (GM_SUN * suns) / C ** 2;
export const seconds = (suns) => metres(suns) / C;
export const kilograms = (suns) => (GM_SUN * suns) / G;

// ---- Collapse -----------------------------------------------------------------------------------
// Oppenheimer and Snyder, 1939: an even ball of dust without pressure, falling from rest.

export function collapse(R0) {
  const chi0 = Math.asin(Math.sqrt(2 / R0));
  const k = Math.sqrt(R0 ** 3 / 8);
  const crossing = Math.PI - 2 * chi0; // the surface passes r = 2
  const birth = Math.PI - 3 * chi0; // the event horizon starts in the centre
  const time = (eta) => k * (eta + Math.sin(eta));
  const radius = (eta) => (R0 / 2) * (1 + Math.cos(eta));
  /** The radius of the shell that holds the angle chi, at the moment eta. */
  const shell = (chi, eta) => (radius(eta) * Math.sin(chi)) / Math.sin(chi0);
  return {
    R0, chi0, crossing, birth, time, radius, shell,
    total: Math.PI * k,
    /** The moment eta at the time tau on a clock that falls with the dust. */
    eta(tau) {
      let [lo, hi] = [0, Math.PI];
      for (let i = 0; i < 52; i += 1) {
        const mid = (lo + hi) / 2;
        if (time(mid) < tau) lo = mid;
        else hi = mid;
      }
      return (lo + hi) / 2;
    },
    horizon(eta) {
      if (eta <= birth) return 0;
      return eta >= crossing ? 2 : shell(chi0 - crossing + eta, eta);
    },
    /** Light sent from the centre at etaSent: its radius at eta, or null once it has left the star. */
    ray(etaSent, eta) {
      const chi = eta - etaSent;
      return chi < 0 || chi > chi0 + 1e-9 ? null : shell(chi, eta);
    },
  };
}
/** Density in kg/m³ of a ball with the radius R (in units of the mass). */
export const density = (suns, R) => (3 * kilograms(suns)) / (4 * Math.PI * (R * metres(suns)) ** 3);

// ---- Falling, with an engine --------------------------------------------------------------------
// "River" coordinates (Gullstrand and Painlevé): space flows inwards at v = √(2/r), and the ship
// moves through it with the rapidity z. Exact for motion straight in or out.

export const flow = (r) => Math.sqrt(2 / r);
/** Conserved while the engine is off. 1 for a fall from rest far away, 0 for the longest life inside. */
export const energy = ({ r, z }) => Math.cosh(z) - flow(r) * Math.sinh(z);
export const drift = ({ r, z }) => Math.sinh(z) - flow(r) * Math.cosh(z); // dr per own time
/** The rapidity that gives the energy 0 inside the horizon, where v > 1. */
export const zBest = (r) => Math.atanh(1 / flow(r));

/** Moves the ship dt of its own time. thrust: felt acceleration, outwards positive. */
export function fallStep(ship, thrust, dt) {
  const f = (r, z) => [Math.sinh(z) - flow(r) * Math.cosh(z), thrust - (flow(r) / (2 * r)) * Math.sinh(z)];
  let { r, z, tau } = ship;
  let left = dt;
  while (left > 1e-12 && r > END) {
    const h = Math.min(left, 0.02 * r ** 1.5, 0.02);
    const a = f(r, z);
    const b = f(r + (h / 2) * a[0], z + (h / 2) * a[1]);
    const c = f(r + (h / 2) * b[0], z + (h / 2) * b[1]);
    const d = f(r + h * c[0], z + h * c[1]);
    r += (h / 6) * (a[0] + 2 * b[0] + 2 * c[0] + d[0]);
    z += (h / 6) * (a[1] + 2 * b[1] + 2 * c[1] + d[1]);
    tau += h;
    left -= h;
  }
  return { r: Math.max(r, END), z, tau };
}
/** The simulation stops here, a thousandth of the horizon's radius from the centre. */
export const END = 0.002;

/** Own time from r in to the centre, coasting with the energy E. For E < 1, r must be below the top. */
function inwards(r, E) {
  const k = 1 - E * E;
  if (Math.abs(k) * r < 0.02) {
    // Close to E = 1 the exact forms lose digits; this is the same integral, summed.
    const f = (s) => (2 * s * s) / Math.sqrt(2 - k * s * s);
    const n = 40;
    const h = Math.sqrt(r) / n;
    let sum = f(0) + f(Math.sqrt(r));
    for (let i = 1; i < n; i += 1) sum += (i % 2 ? 4 : 2) * f(i * h);
    return (sum * h) / 3;
  }
  if (k > 0) {
    const a = Math.asin(Math.min(1, Math.sqrt((k * r) / 2)));
    return (2 / k ** 1.5) * (a - Math.sin(a) * Math.cos(a));
  }
  const u = Math.asinh(Math.sqrt((-k * r) / 2));
  return (2 / (-k) ** 1.5) * (Math.sinh(u) * Math.cosh(u) - u);
}
/** Own time left with the engine off, or Infinity if the ship gets away. */
export function coastTime(ship) {
  const E = energy(ship);
  if (drift(ship) <= 0) return inwards(ship.r, E);
  return E >= 1 ? Infinity : 2 * inwards(2 / (1 - E * E), E) - inwards(ship.r, E);
}
/** The longest own time anyone can have left at r, inside the horizon. At the horizon it is π. */
export const longest = (r) => inwards(Math.min(r, 2), 0);

// ---- Light --------------------------------------------------------------------------------------

const CRITICAL = Math.sqrt(27); // light that passes closer than this is caught
/** A ray from a lamp that falls with space. psi is the angle from straight outwards, seen by the lamp. */
export const newRay = (r, psi) => ({ r, phi: 0, p: Math.cos(psi), L: r * Math.sin(psi) });
export function rayStep(ray, dt) {
  const { L } = ray;
  const f = (r, p) => {
    const size = Math.hypot(p, L / r);
    return [p / size - flow(r), L / (r * r * size), (L * L) / (r ** 3 * size) - (flow(r) / (2 * r)) * p];
  };
  let { r, phi, p } = ray;
  let left = dt;
  while (left > 1e-12 && r > 0.02) {
    const h = Math.min(left, 0.02 * r ** 1.5, 0.05);
    const a = f(r, p);
    const b = f(r + (h / 2) * a[0], p + (h / 2) * a[2]);
    const c = f(r + (h / 2) * b[0], p + (h / 2) * b[2]);
    const d = f(r + h * c[0], p + h * c[2]);
    r += (h / 6) * (a[0] + 2 * b[0] + 2 * c[0] + d[0]);
    phi += (h / 6) * (a[1] + 2 * b[1] + 2 * c[1] + d[1]);
    p += (h / 6) * (a[2] + 2 * b[2] + 2 * c[2] + d[2]);
    left -= h;
  }
  return { r: Math.max(r, 0.02), phi, p, L };
}
export function rayEscapes(r, psi) {
  if (r <= 2) return false;
  const v = flow(r);
  const out = Math.cos(psi) > v;
  const b = (r * Math.sin(psi)) / (1 - v * Math.cos(psi));
  return r < 3 ? out && b < CRITICAL : out || b > CRITICAL;
}
/** The share of the lamp's light, counted in all directions, that gets away. */
export function escapeShare(r) {
  if (r <= 2) return 0;
  const n = 4000;
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    const psi = ((i + 0.5) * Math.PI) / n;
    if (rayEscapes(r, psi)) sum += Math.sin(psi);
  }
  return (sum * Math.PI) / (2 * n);
}

// ---- Curvature ----------------------------------------------------------------------------------
// The Kretschmann number measures curvature in a way that does not depend on the choice of map.
// Here r and the mass are in metres, and the answer is in m⁻⁴.

export const curvature = (r, M) => (48 * M * M) / r ** 6;
/** The factor that blows up at the horizon on Schwarzschild's map, though nothing special is there. */
export const mapFactor = (r, M) => 1 / Math.abs(1 - (2 * M) / r);
/** Where the curvature reaches one per Planck length to the fourth: general relativity is not to be trusted. */
export const limitRadius = (M) => (48 * M * M * PLANCK ** 4) ** (1 / 6);
/**
 * Hayward's suggestion from 2006 of a centre without a singularity. The size of its core is chosen
 * so that the curvature ends at the same limit, 1 / PLANCK⁴.
 */
export function curvatureCore(r, M) {
  const l2 = Math.sqrt(24) * PLANCK ** 2;
  const x = r / Math.cbrt(2 * l2 * M);
  const D = x ** 3 + 1;
  const n = 2 * x - x ** 4;
  const [f, f1, f2] = [x ** 2 / D, n / D ** 2, ((2 - 4 * x ** 3) * D - 6 * x * x * n) / D ** 3];
  return (f2 ** 2 + (4 * f1 ** 2) / x ** 2 + (4 * f ** 2) / x ** 4) / l2 ** 2;
}
/** How a loose cloud that falls from far away changes on the way from r0 to r: [length, width]. */
export const stretch = (r0, r) => [Math.sqrt(r0 / r), r / r0];
/** The difference in pull between two ends of a body, in m/s². r and M in metres. */
export const tide = (r, M, length) => (2 * M * C * C * length) / r ** 3;

// ---- Spin ---------------------------------------------------------------------------------------
// Kerr, 1963. a is the spin, 0 to 1; above 1 there is no horizon.

export function kerr(a) {
  const root = a <= 1 ? Math.sqrt(1 - a * a) : null;
  return {
    a, ring: a,
    outer: root === null ? null : 1 + root,
    inner: root === null ? null : 1 - root,
    /** The time the horizon takes for one turn, seen from far away. */
    period: root === null || a === 0 ? null : (4 * Math.PI * (1 + root)) / a,
  };
}
/** A point on the surface r at the angle from the pole: [distance from the axis, height]. */
export const spheroid = (r, a, angle) => [Math.hypot(r, a) * Math.sin(angle), r * Math.cos(angle)];
/** The outer edge of the region where nothing can stand still. */
export const ergo = (a, angle) => 1 + Math.sqrt(1 - (a * Math.cos(angle)) ** 2);
