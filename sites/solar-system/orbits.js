// Orbital mechanics: time scales, the JPL "Approximate Positions of the Planets"
// Keplerian elements (Table 1, valid 1800–2050), a robust Kepler solver, element
// propagation and coordinate transforms. Pure functions, unit-tested in Node.
//
// Coordinates are heliocentric, in au, in the mean ecliptic and equinox of J2000:
// x towards the vernal equinox, z towards the north ecliptic pole.

export const J2000 = 2451545.0; // JD of 2000-01-01 12:00 TT
export const DAY_MS = 86_400_000;
export const UNIX_EPOCH_JD = 2440587.5;
export const AU_KM = 149_597_870.7; // IAU 2012, exact
export const C_KM_S = 299_792.458; // speed of light, exact (SI)
export const OBLIQUITY_J2000 = 23.43928; // degrees, as used in the JPL approximate-positions document
export const GM_SUN_KM3_S2 = 1.32712e11; // NASA Sun fact sheet: GM = 132,712 × 10^6 km³/s²
export const DEG = Math.PI / 180;

/** Valid range of the JPL Table 1 elements. */
export const VALID_START_MS = Date.UTC(1800, 0, 1, 0, 0, 0);
export const VALID_END_MS = Date.UTC(2050, 11, 31, 23, 59, 59);

// --- time --------------------------------------------------------------------------------

/** Julian date for a Unix time in ms. UTC is used as an approximation of TDB: the
 *  difference (about a minute) is far below the accuracy of the approximate elements. */
export function julianDate(ms) {
  return ms / DAY_MS + UNIX_EPOCH_JD;
}

export function msFromJulian(jd) {
  return (jd - UNIX_EPOCH_JD) * DAY_MS;
}

export function centuriesSinceJ2000(jd) {
  return (jd - J2000) / 36525;
}

// --- small vector helpers ------------------------------------------------------------------

export const vec = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  length: (a) => Math.hypot(a[0], a[1], a[2]),
  normalize(a) {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  /** Angle between two vectors in degrees. */
  angle(a, b) {
    const c = vec.dot(a, b) / ((vec.length(a) || 1) * (vec.length(b) || 1));
    return Math.acos(Math.min(1, Math.max(-1, c))) / DEG;
  },
};

/** Normalise an angle in degrees to (−180, 180]. */
export function wrap180(deg) {
  let a = ((deg + 180) % 360 + 360) % 360 - 180;
  if (a === -180) a = 180;
  return a;
}

/** Normalise an angle in degrees to [0, 360). */
export function wrap360(deg) {
  return ((deg % 360) + 360) % 360;
}

// --- JPL Table 1 ----------------------------------------------------------------------------------
// "Keplerian elements and their rates, with respect to the mean ecliptic and equinox of
// J2000, valid for the time-interval 1800 AD – 2050 AD" (E. M. Standish, JPL/Caltech).
// [value at J2000, rate per Julian century]: a (au), e, I (deg), L (deg), long. peri (deg), long. node (deg).

export const JPL_ELEMENTS = Object.freeze({
  mercury: { a: [0.38709927, 0.00000037], e: [0.20563593, 0.00001906], I: [7.00497902, -0.00594749], L: [252.2503235, 149472.67411175], peri: [77.45779628, 0.16047689], node: [48.33076593, -0.12534081] },
  venus: { a: [0.72333566, 0.0000039], e: [0.00677672, -0.00004107], I: [3.39467605, -0.0007889], L: [181.9790995, 58517.81538729], peri: [131.60246718, 0.00268329], node: [76.67984255, -0.27769418] },
  emb: { a: [1.00000261, 0.00000562], e: [0.01671123, -0.00004392], I: [-0.00001531, -0.01294668], L: [100.46457166, 35999.37244981], peri: [102.93768193, 0.32327364], node: [0.0, 0.0] },
  mars: { a: [1.52371034, 0.00001847], e: [0.0933941, 0.00007882], I: [1.84969142, -0.00813131], L: [-4.55343205, 19140.30268499], peri: [-23.94362959, 0.44441088], node: [49.55953891, -0.29257343] },
  jupiter: { a: [5.202887, -0.00011607], e: [0.04838624, -0.00013253], I: [1.30439695, -0.00183714], L: [34.39644051, 3034.74612775], peri: [14.72847983, 0.21252668], node: [100.47390909, 0.20469106] },
  saturn: { a: [9.53667594, -0.0012506], e: [0.05386179, -0.00050991], I: [2.48599187, 0.00193609], L: [49.95424423, 1222.49362201], peri: [92.59887831, -0.41897216], node: [113.66242448, -0.28867794] },
  uranus: { a: [19.18916464, -0.00196176], e: [0.04725744, -0.00004397], I: [0.77263783, -0.00242939], L: [313.23810451, 428.48202785], peri: [170.9542763, 0.40805281], node: [74.01692503, 0.04240589] },
  neptune: { a: [30.06992276, 0.00026291], e: [0.00859048, 0.00005105], I: [1.77004347, 0.00035372], L: [-55.12002969, 218.45945325], peri: [44.96476227, -0.32241464], node: [131.78422574, -0.00508664] },
  pluto: { a: [39.48211675, -0.00031596], e: [0.2488273, 0.0000517], I: [17.14001206, 0.00004818], L: [238.92903833, 145.20780515], peri: [224.06891629, -0.04062942], node: [110.30393684, -0.01183482] },
});

/** Ceres: JPL Horizons heliocentric ecliptic osculating elements (solution JPL#48),
 *  epoch 2020-01-01.0 TDB. Propagated as a two-body orbit, so the error grows slowly
 *  away from the epoch (planetary perturbations are ignored). */
export const CERES_ELEMENTS = Object.freeze({
  epoch: 2458849.5,
  a: 2.769289292143484,
  e: 0.07687465013145245,
  i: 10.59127767086216,
  node: 80.3011901917491,
  argPeri: 73.80896808746482,
  M0: 130.3159688200986,
  n: 0.213870839, // deg/day
});

// --- Kepler's equation ---------------------------------------------------------------------------

/**
 * Solve Kepler's equation E − e·sin E = M for elliptic orbits (0 ≤ e < 1).
 * Angles in radians. Newton–Raphson with a safe starting value and a bisection
 * fallback, so it also converges for e close to 1 (comets).
 */
export function solveKepler(M, e, tolerance = 1e-12) {
  if (!Number.isFinite(M) || !Number.isFinite(e) || e < 0 || e >= 1) throw new RangeError("solveKepler: need finite M and 0 ≤ e < 1");
  // Reduce M to [−π, π) and use the odd symmetry of the equation: E ∈ [0, π] for m ∈ [0, π].
  const twoPi = 2 * Math.PI;
  const turns = Math.floor((M + Math.PI) / twoPi);
  const reduced = M - twoPi * turns;
  const sign = reduced < 0 ? -1 : 1;
  const m = Math.abs(reduced);
  let E = m;
  if (m > 0 && e > 0) {
    // Starting value: E0 = π is safe for high e (Danby); otherwise M + e·sin M.
    E = e > 0.8 ? Math.PI : Math.min(Math.PI, m + e * Math.sin(m));
    let lo = 0;
    let hi = Math.PI;
    for (let i = 0; i < 100; i += 1) {
      const f = E - e * Math.sin(E) - m;
      if (Math.abs(f) <= tolerance) break;
      if (f > 0) hi = E;
      else lo = E;
      let next = E - f / (1 - e * Math.cos(E));
      // Keep the iterate inside the bracket; otherwise bisect.
      if (!(next > lo && next < hi)) next = (lo + hi) / 2;
      if (next === E) break;
      E = next;
    }
  }
  return twoPi * turns + sign * E;
}

/** True anomaly (radians) from the eccentric anomaly. */
export function trueAnomaly(E, e) {
  return 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
}

/**
 * Position in the reference plane from elements (angles in degrees).
 * a: semi-major axis, e: eccentricity, i: inclination, node: longitude of the
 * ascending node, argPeri: argument of perihelion, M: mean anomaly.
 */
export function positionFromElements({ a, e, i, node, argPeri, M }) {
  const E = solveKepler(M * DEG, e);
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  return rotateFromOrbitPlane(xp, yp, i, node, argPeri);
}

/** Rotate orbit-plane coordinates (perihelion on +x) into the reference frame. */
export function rotateFromOrbitPlane(xp, yp, iDeg, nodeDeg, argPeriDeg) {
  const w = argPeriDeg * DEG;
  const O = nodeDeg * DEG;
  const I = iDeg * DEG;
  const cw = Math.cos(w);
  const sw = Math.sin(w);
  const cO = Math.cos(O);
  const sO = Math.sin(O);
  const cI = Math.cos(I);
  const sI = Math.sin(I);
  return [
    (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
    (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
    sw * sI * xp + cw * sI * yp,
  ];
}

/** Elements of a planet at a Julian date, following the JPL recipe (angles in degrees). */
export function jplElementsAt(id, jd) {
  const row = JPL_ELEMENTS[id];
  if (!row) throw new RangeError(`unknown planet: ${id}`);
  const T = centuriesSinceJ2000(jd);
  const at = ([v, rate]) => v + rate * T;
  const a = at(row.a);
  const e = at(row.e);
  const i = at(row.I);
  const L = at(row.L);
  const peri = at(row.peri);
  const node = at(row.node);
  return { a, e, i, L, peri, node, argPeri: peri - node, M: wrap180(L - peri) };
}

/** Heliocentric ecliptic J2000 position (au) of a JPL Table 1 body. */
export function jplPosition(id, jd) {
  return positionFromElements(jplElementsAt(id, jd));
}

/** Ceres from its osculating elements (two-body propagation). */
export function ceresPosition(jd) {
  const c = CERES_ELEMENTS;
  return positionFromElements({ a: c.a, e: c.e, i: c.i, node: c.node, argPeri: c.argPeri, M: c.M0 + c.n * (jd - c.epoch) });
}

/** Sample an orbit as a closed polyline of n points (au), for drawing. */
export function orbitPolyline(elements, n = 256) {
  const { a, e, i, node, argPeri } = elements;
  const pts = [];
  const b = a * Math.sqrt(1 - e * e);
  for (let k = 0; k < n; k += 1) {
    const E = (k / n) * 2 * Math.PI;
    pts.push(rotateFromOrbitPlane(a * (Math.cos(E) - e), b * Math.sin(E), i, node, argPeri));
  }
  return pts;
}

// --- coordinate transforms -----------------------------------------------------------------------

/** Ecliptic J2000 → equatorial J2000 (ICRF-aligned) rotation about the x axis. */
export function eclipticToEquatorial([x, y, z], obliquityDeg = OBLIQUITY_J2000) {
  const c = Math.cos(obliquityDeg * DEG);
  const s = Math.sin(obliquityDeg * DEG);
  return [x, c * y - s * z, s * y + c * z];
}

export function equatorialToEcliptic([x, y, z], obliquityDeg = OBLIQUITY_J2000) {
  const c = Math.cos(obliquityDeg * DEG);
  const s = Math.sin(obliquityDeg * DEG);
  return [x, c * y + s * z, -s * y + c * z];
}

/** Unit vector (ecliptic J2000) for equatorial right ascension/declination in degrees. */
export function raDecToEcliptic(raDeg, decDeg) {
  const ra = raDeg * DEG;
  const dec = decDeg * DEG;
  return equatorialToEcliptic([Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]);
}

/** Ecliptic longitude and latitude (degrees) of a vector. */
export function eclipticLonLat([x, y, z]) {
  return { lon: wrap360(Math.atan2(y, x) / DEG), lat: Math.atan2(z, Math.hypot(x, y)) / DEG };
}

/** Unit normal of an orbit plane (direction of the orbital angular momentum). */
export function orbitNormal(iDeg, nodeDeg) {
  const i = iDeg * DEG;
  const O = nodeDeg * DEG;
  return [Math.sin(i) * Math.sin(O), -Math.sin(i) * Math.cos(O), Math.cos(i)];
}

/** Rotate vector v about unit axis k by angle (radians), Rodrigues' formula. */
export function rotateAbout(v, k, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const kv = vec.cross(k, v);
  const kd = vec.dot(k, v) * (1 - c);
  return [v[0] * c + kv[0] * s + k[0] * kd, v[1] * c + kv[1] * s + k[1] * kd, v[2] * c + kv[2] * s + k[2] * kd];
}

/** Orthonormal basis (u, v) of the plane perpendicular to the unit vector p; u lies in the
 *  ecliptic (the ascending node of that plane), v completes the right-handed set. */
export function planeBasis(p) {
  let u = vec.cross([0, 0, 1], p);
  if (vec.length(u) < 1e-9) u = [1, 0, 0];
  u = vec.normalize(u);
  const v = vec.normalize(vec.cross(p, u));
  return { u, v };
}
