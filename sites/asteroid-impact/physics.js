// The impact model: Collins, G. S., Melosh, H. J. & Marcus, R. A. (2005), "Earth Impact Effects
// Program: A Web-based computer program for calculating the regional environmental consequences of
// a meteoroid impact on Earth", Meteoritics & Planetary Science 40(6), 817–840,
// doi:10.1111/j.1945-5100.2005.tb00157.x. Equation numbers ("Eq.") refer to that paper.
//
// Where the 2005 paper leaves a detail open, the rule used by the authors' own program
// (Imperial College London, "Impact: Earth!", github.com/ImperialCollegeLondon/impact, Apache-2.0)
// is followed, and the comment says so.
//
// Pure functions only: no DOM, no randomness. SI units (m, kg, s, J, Pa) unless a name says
// otherwise. Angles are degrees from the horizontal. Every public function either returns finite
// numbers or throws a RangeError for input outside the allowed ranges (fail closed).

export const C = Object.freeze({
  g: 9.81, // m/s², surface gravity
  RE: 6.371e6, // m, mean Earth radius
  rho0: 1, // kg/m³, surface air density used by the paper (a deliberate round value)
  H: 8000, // m, scale height of the atmosphere
  CD: 2, // drag coefficient of the impactor in air
  fp: 7, // pancake factor: the airburst happens when the spreading body is fp times wider
  JPerKt: 4.184e12, // J per kiloton of TNT (definition)
  JPerMt: 4.184e15, // J per megaton of TNT
  hiroshimaKt: 15, // best estimate of the Hiroshima yield (Malik 1985, LA-8819)
  eta: 3e-3, // luminous efficiency: share of the energy radiated as heat (Eq. 34)
  Tstar: 3000, // K, temperature of the fireball when most heat is radiated
  sigma: 5.670374419e-8, // W m⁻² K⁻⁴, Stefan–Boltzmann constant
  vFireball: 15000, // m/s; below this impact speed little vapour forms and there is no fireball
  P0: 1e5, // Pa, ambient air pressure
  c0: 330, // m/s, speed of sound used for the blast arrival time
  px: 75000, // Pa, crossover overpressure (Eq. 54)
  rx: 290, // m, crossover distance for a 1 kt surface burst (Eq. 54)
  Dc: 3200, // m, final diameter where simple craters give way to complex ones on Earth
  vSeismic: 5000, // m/s, speed of the seismic surface waves used for arrival times
  rhoWater: 1000, // kg/m³
  CDwater: 0.877, // drag coefficient of the impactor in water (program value)
  rhoSeafloor: 2700, // kg/m³, rock under a water layer (program value)
});

/** Impactor kinds. Densities are the program's choices (ice, porous rock, dense rock, iron). */
export const IMPACTORS = Object.freeze({
  stony: Object.freeze({ density: 3000, speed: 17 }),
  iron: Object.freeze({ density: 8000, speed: 17 }),
  carbonaceous: Object.freeze({ density: 1500, speed: 17 }),
  comet: Object.freeze({ density: 1000, speed: 51 }),
});
export const IMPACTOR_KINDS = Object.freeze(Object.keys(IMPACTORS));

/** Target kinds and their densities (kg/m³). */
export const TARGETS = Object.freeze({ crystalline: 2750, sedimentary: 2500, water: 1000 });
export const TARGET_KINDS = Object.freeze(Object.keys(TARGETS));

/** Allowed input ranges. Speed in km/s, everything else SI. */
export const LIMITS = Object.freeze({
  diameter: Object.freeze({ min: 1, max: 20000 }),
  density: Object.freeze({ min: 500, max: 8000 }),
  speed: Object.freeze({ min: 11.2, max: 72 }),
  angle: Object.freeze({ min: 5, max: 90 }),
  waterDepth: Object.freeze({ min: 1, max: 11000 }),
});

/** The farthest any point on Earth can be from the impact (half the circumference), m. */
export const MAX_DISTANCE = Math.PI * C.RE;

const RAD = Math.PI / 180;
const sinDeg = (deg) => Math.sin(deg * RAD);
const isNum = (x) => typeof x === "number" && Number.isFinite(x);

function need(name, value, min, max) {
  if (!isNum(value) || value < min || value > max) throw new RangeError(`${name} must be a number from ${min} to ${max}`);
}

/**
 * Checks an input object and returns a clean copy: { diameter (m), density (kg/m³),
 * speed (km/s), angle (°), target, waterDepth (m, only for water) }. Throws a RangeError for
 * anything missing, not finite or out of range.
 */
export function checkInput(input) {
  if (!input || typeof input !== "object") throw new RangeError("input must be an object");
  const { diameter, density, speed, angle, target } = input;
  need("diameter", diameter, LIMITS.diameter.min, LIMITS.diameter.max);
  need("density", density, LIMITS.density.min, LIMITS.density.max);
  need("speed", speed, LIMITS.speed.min, LIMITS.speed.max);
  need("angle", angle, LIMITS.angle.min, LIMITS.angle.max);
  if (!TARGET_KINDS.includes(target)) throw new RangeError("unknown target");
  let waterDepth = 0;
  if (target === "water") {
    waterDepth = input.waterDepth;
    need("waterDepth", waterDepth, LIMITS.waterDepth.min, LIMITS.waterDepth.max);
  }
  return { diameter, density, speed, angle, target, waterDepth };
}

// --- Energy (Eqs. 1 and 3) ---------------------------------------------------------------------------

/** Mass of a spherical impactor. */
export const mass = (diameter, density) => (Math.PI / 6) * density * diameter ** 3;

/** Kinetic energy (Eq. 1). */
export const kineticEnergy = (m, v) => 0.5 * m * v * v;

/** Average years between impacts of this energy anywhere on Earth: T ≈ 109 E_Mt^0.78 (Eq. 3). */
export const recurrenceYears = (energyMt) => 109 * energyMt ** 0.78;

// --- Atmospheric entry (Eqs. 8–18) -------------------------------------------------------------

/** Air density at altitude z in the paper's exponential atmosphere: ρ(z) = ρ0 e^(−z/H). */
export const airDensity = (z) => C.rho0 * Math.exp(-z / C.H);

/** Strength of the impactor from its density: Y = 10^(2.107 + 0.0624 √ρ) Pa (Eq. 9). */
export const strength = (density) => 10 ** (2.107 + 0.0624 * Math.sqrt(density));

/**
 * Speed of an intact impactor at altitude z (Eq. 8): v = v0 exp(−3 ρ(z) C_D H / (4 ρi L0 sin θ)).
 * The 4 comes from the drag force ½ C_D ρ A v² on a sphere of diameter L0.
 */
export function intactSpeed(v0, z, diameter, density, angle) {
  return v0 * Math.exp((-3 * airDensity(z) * C.CD * C.H) / (4 * density * diameter * sinDeg(angle)));
}

/**
 * The integral in Eq. 17, ∫ e^((z*−z)/H) L(z)² dz from altitude z down to z*, divided by L0² l,
 * in closed form. With Δz = z* − z, β = e^(Δz/2H) − 1 and k = 2H/l (L(z) from Eq. 15):
 *   k [β + β²/2 + k² (β³/3 + β⁴/4)].
 * This form avoids the cancellation of the expanded version for small β. At the burst altitude,
 * where L = fp L0, β = √(fp² − 1)/k and it equals the closed form in the authors' program.
 */
export function pancakeIntegral(beta, k) {
  return k * (beta + (beta * beta) / 2 + k * k * (beta ** 3 / 3 + beta ** 4 / 4));
}

/**
 * Atmospheric entry. Returns:
 *   kind: "intact" (reaches the ground in one piece), "broken" (breaks up but the fragments
 *         reach the ground together) or "airburst" (bursts in the air);
 *   If (Eq. 12), strength (Pa), breakupAltitude z* (m, Eq. 11), burstAltitude z_b (m, Eq. 18),
 *   speedAtBreakup, groundSpeed (m/s, 0 for an airburst), burstSpeed (m/s, airburst only),
 *   dispersion: width of the fragment cloud at the ground (m, Eq. 15).
 */
export function entry(diameter, density, v0, angle) {
  const s = sinDeg(angle);
  const Y = strength(density);
  const If = (4.07 * C.CD * C.H * Y) / (density * diameter * v0 * v0 * s); // Eq. 12
  // Terminal speed of a sphere (½ C_D ρ0 A v² = m g); the program uses it as a floor.
  const terminal = Math.sqrt((4 * density * diameter * C.g) / (3 * C.CD * C.rho0));
  const intactResult = () => ({
    kind: "intact",
    If,
    strength: Y,
    breakupAltitude: null,
    burstAltitude: null,
    speedAtBreakup: null,
    groundSpeed: Math.max(intactSpeed(v0, 0, diameter, density, angle), Math.min(v0, terminal)),
    burstSpeed: null,
    dispersion: diameter,
  });
  if (If >= 1) return intactResult();

  // Breakup altitude (Eq. 11).
  const zStar = -C.H * (Math.log(Y / (C.rho0 * v0 * v0)) + 1.308 - 0.314 * If - 1.303 * Math.sqrt(1 - If));
  if (!(zStar > 0)) return intactResult(); // would break up "below ground": it lands in one piece
  const rhoStar = airDensity(zStar);
  const vStar = intactSpeed(v0, zStar, diameter, density, angle); // Eq. 8 at z*
  const l = diameter * s * Math.sqrt(density / (C.CD * rhoStar)); // dispersion length scale (Eq. 16)
  const alpha = Math.sqrt(C.fp * C.fp - 1);
  const zBurst = zStar - 2 * C.H * Math.log1p((l / (2 * C.H)) * alpha); // Eq. 18
  const k = (2 * C.H) / l;
  const factor = 0.75 * Math.sqrt((C.CD * rhoStar) / density); // (3/4) C_D ρ(z*) / (ρi L0 sin θ) · l
  if (zBurst > 0) {
    // At the burst altitude the body is fp times wider: β = α / k.
    const vBurst = vStar * Math.exp(-factor * pancakeIntegral(alpha / k, k)); // Eq. 17
    return { kind: "airburst", If, strength: Y, breakupAltitude: zStar, burstAltitude: zBurst, speedAtBreakup: vStar, groundSpeed: 0, burstSpeed: vBurst, dispersion: null };
  }
  const beta = Math.expm1(zStar / (2 * C.H));
  const vGround = vStar * Math.exp(-factor * pancakeIntegral(beta, k)); // Eq. 17 down to z = 0
  const dispersion = diameter * Math.sqrt(1 + k * k * beta * beta); // L(0) from Eq. 15
  return { kind: "broken", If, strength: Y, breakupAltitude: zStar, burstAltitude: null, speedAtBreakup: vStar, groundSpeed: vGround, burstSpeed: null, dispersion };
}

// --- Craters (Eqs. 21–28) -----------------------------------------------------------------------

/**
 * Transient crater diameter (Eq. 21): D_tc = 1.161 (ρi/ρt)^⅓ L^0.78 v^0.44 g^−0.22 sin^⅓ θ.
 * With coefficient 1.365 it gives the cavity in a water layer (impacts into water).
 */
export function transientDiameter(diameter, density, targetDensity, v, angle, coefficient = 1.161) {
  if (!(v > 0)) return 0;
  return coefficient * Math.cbrt(density / targetDensity) * diameter ** 0.78 * v ** 0.44 * C.g ** -0.22 * Math.cbrt(sinDeg(angle));
}

/**
 * The final crater from the transient diameter (Eqs. 22–28).
 * Simple (final diameter below 3.2 km): D_fr = 1.25 D_tc, breccia lens 0.032 D_fr³, rim height
 * 0.07 D_tc⁴/D_fr³, depth = transient depth + rim − breccia lens thickness.
 * Complex: D_fr = 1.17 D_tc^1.13 / D_c^0.13 (Eq. 27), depth 0.4 D_fr^0.3 in km (Eq. 28).
 */
export function finalCrater(transient) {
  const dtc = transient / (2 * Math.SQRT2); // transient crater depth
  if (1.25 * transient < C.Dc) {
    const D = 1.25 * transient;
    if (!(D > 0)) return { kind: "simple", transient, transientDepth: 0, diameter: 0, depth: 0, rimHeight: 0, brecciaThickness: 0 };
    const breccia = 0.032 * D ** 3;
    const rim = (0.07 * transient ** 4) / D ** 3;
    const lens = (2.8 * breccia * (dtc + rim)) / (dtc * D * D);
    return { kind: "simple", transient, transientDepth: dtc, diameter: D, depth: dtc + rim - lens, rimHeight: rim, brecciaThickness: lens };
  }
  const D = (1.17 * transient ** 1.13) / C.Dc ** 0.13;
  return { kind: "complex", transient, transientDepth: dtc, diameter: D, depth: 400 * (D / 1000) ** 0.3, rimHeight: null, brecciaThickness: null };
}

// --- Thermal radiation (Eqs. 32–39) ---------------------------------------------------------------

/** Fireball radius R_f = 0.002 E^⅓ m (Eq. 32). */
export const fireballRadius = (energy) => 0.002 * Math.cbrt(energy);

/** Thermal thresholds for a 1 Mt explosion, J/m² (the paper's ignition table). */
export const THERMAL_1MT = Object.freeze({
  clothing: 1.0e6,
  plywood: 6.7e5,
  burns3: 4.2e5,
  grass: 3.8e5,
  newspaper: 3.3e5,
  burns2: 2.5e5,
  trees: 2.5e5,
  burns1: 1.3e5,
});
export const THERMAL_EFFECTS = Object.freeze(Object.keys(THERMAL_1MT));

/** A threshold scaled to the energy: Φ(E) = Φ(1 Mt) · E_Mt^(1/6) (Eq. 39). */
export const thermalThreshold = (key, energy) => THERMAL_1MT[key] * (energy / C.JPerMt) ** (1 / 6);

/**
 * Heat at ground distance r (Eqs. 34, 36, 37): Φ = f η E / (2π r²), where f is the share of the
 * fireball above the horizon. Returns { exposure (J/m²), visibleFraction, belowHorizon }.
 */
export function thermalExposure(energy, r) {
  const Rf = fireballRadius(energy);
  const h = (1 - Math.cos(r / C.RE)) * C.RE; // height hidden below the horizon (Eq. 37)
  if (h >= Rf) return { exposure: 0, visibleFraction: 0, belowHorizon: true };
  let f = 1;
  if (h > 0) {
    const x = h / Rf;
    const delta = Math.acos(x);
    f = (2 / Math.PI) * (delta - x * Math.sin(delta)); // Eq. 36
  }
  return { exposure: (f * C.eta * energy) / (2 * Math.PI * r * r), visibleFraction: f, belowHorizon: false };
}

/** Ground distance at which the fireball sinks below the horizon. */
export const horizonDistance = (energy) => C.RE * Math.acos(Math.max(-1, 1 - fireballRadius(energy) / C.RE));

// --- Earthquake (Eqs. 40–41) ---------------------------------------------------------------------

/** Richter-like magnitude from the energy that reaches the ground (Eq. 40). */
export const seismicMagnitude = (energy) => 0.67 * Math.log10(energy) - 5.87;

/**
 * Effective magnitude at ground distance r (Eq. 41). For r ≥ 700 km the paper's third branch uses
 * the epicentral angle Δ; it is taken in radians here, as in the authors' program, which keeps
 * the three branches within 0.3 magnitudes of each other at 60 and 700 km.
 */
export function effectiveMagnitude(M, r) {
  const km = r / 1000;
  if (km < 60) return M - 0.0238 * km;
  if (km < 700) return M - 0.0048 * km - 1.1644;
  return M - 1.66 * Math.log10(r / C.RE) - 6.399;
}

/** Modified Mercalli intensity range for an effective magnitude (the paper's table). */
export function mercalli(Meff) {
  if (Meff >= 9) return [10, 12];
  if (Meff >= 8) return [10, 11];
  if (Meff >= 7) return [9, 10];
  if (Meff >= 6) return [7, 8];
  if (Meff >= 5) return [6, 7];
  if (Meff >= 4) return [4, 5];
  if (Meff >= 3) return [3, 4];
  if (Meff >= 2) return [1, 2];
  return null;
}

// --- Ejecta (Eqs. 47–53) -------------------------------------------------------------------------

/** Average ejecta thickness at distance r from the crater centre: D_tc⁴ / (112 r³) (Eq. 47). */
export const ejectaThickness = (transient, r) => transient ** 4 / (112 * r ** 3);

/**
 * Arrival time of ballistic ejecta at ground distance r (Eqs. 49–52): launched at 45° on an
 * ellipse around the Earth's centre. The eccentricity is taken negative at every distance, as in
 * the authors' program; this keeps the time continuous and increasing beyond 90° of arc (about
 * 10,000 km), where a positive sign would make it jump back to a few minutes.
 */
export function ejectaArrival(r) {
  const Delta = r / C.RE;
  const t = Math.tan(Delta / 2);
  const X = (2 * t) / (1 + t); // v_e² / (g R_E), Eq. 52
  const e = -Math.sqrt(0.5 * (X - 1) ** 2 + 0.5); // eccentricity, Eq. 50
  const a = (X * C.RE) / (2 * (1 - e * e)); // semi-major axis, Eq. 51
  const time =
    ((2 * a ** 1.5) / Math.sqrt(C.g * C.RE * C.RE)) *
    (2 * Math.atan(Math.sqrt((1 - e) / (1 + e)) * Math.tan(Delta / 4)) - (e * Math.sqrt(1 - e * e) * Math.sin(Delta / 2)) / (1 + e * Math.cos(Delta / 2))); // Eq. 49
  return time;
}

/** Mean ejecta fragment size at distance r (Eq. 53); D_fr and r in m, result in m. */
export function ejectaFragmentSize(finalDiameter, r) {
  const halfKm = finalDiameter / 2000;
  const dc = 2400 * halfKm ** -1.62;
  return dc * (finalDiameter / (2 * r)) ** 2.65;
}

// --- Air blast (Eqs. 54–59) ----------------------------------------------------------------------

/** Peak overpressure of a surface burst at scaled distance r1 (m for 1 kt), Eq. 54. */
const surfaceBurst = (r1, rx) => ((C.px * rx) / (4 * r1)) * (1 + 3 * (rx / r1) ** 1.3);

/**
 * Peak overpressure (Pa) at ground distance r for an explosion of `energy` J at altitude zb.
 * Distances are scaled to a 1 kt explosion by E_kt^⅓ (Eq. 57). A surface burst uses Eq. 54.
 * An airburst uses p0 e^(−β r1) with p0 = 3.14×10¹¹ zb1^−2.6 and β = 34.87 zb1^−1.73 inside the
 * regular-reflection region, and Eq. 54 with r_x = 289 + 0.65 zb1 in the Mach region beyond
 * r_m1 = 550 zb1 / (1.2 (550 − zb1)) (Eqs. 54–58).
 */
export function overpressure(energy, r, zb = 0) {
  if (!(energy > 0)) return 0;
  const scale = Math.cbrt(energy / C.JPerKt);
  const r1 = Math.max(r, 1e-3) / scale;
  const z1 = zb / scale;
  if (!(z1 > 0)) return surfaceBurst(r1, C.rx);
  const rm1 = z1 >= 550 ? Infinity : (550 * z1) / (1.2 * (550 - z1));
  if (r1 >= rm1) return surfaceBurst(r1, 289 + 0.65 * z1);
  return 3.14e11 * z1 ** -2.6 * Math.exp(-34.87 * z1 ** -1.73 * r1);
}

/** Peak wind speed behind the shock front (Eq. 59). */
export function windSpeed(p) {
  const x = p / C.P0;
  return ((5 * x) / 7) * (C.c0 / Math.sqrt(1 + (6 * x) / 7));
}

/** Arrival time of the air blast: slant distance over the speed of sound (as in the program). */
export const blastArrival = (r, zb = 0) => Math.hypot(r, zb) / C.c0;

/** Damage thresholds (Pa) from the paper's air blast table, strongest first. */
export const BLAST_DAMAGE = Object.freeze([
  ["vehicles", 426000],
  ["girderBridges", 379000],
  ["carsOverturn", 297000],
  ["steelFrame", 273000],
  ["trussCollapse", 121000],
  ["trussDistort", 100000],
  ["masonryCollapse", 42600],
  ["masonryCrack", 38500],
  ["woodCollapse", 26800],
  ["woodDamage", 22900],
  ["windows", 6900],
]);

// --- The whole scenario --------------------------------------------------------------------------

/**
 * Everything about one impact that does not depend on where you are. `input` is checked with
 * checkInput (throws on bad input). Speed in km/s.
 */
export function computeImpact(input) {
  const inp = checkInput(input);
  const v0 = inp.speed * 1000;
  const m = mass(inp.diameter, inp.density);
  const energy = kineticEnergy(m, v0);
  const atm = entry(inp.diameter, inp.density, v0, inp.angle);
  const out = {
    input: inp,
    mass: m,
    energy,
    energyMt: energy / C.JPerMt,
    hiroshimas: energy / (C.hiroshimaKt * C.JPerKt),
    recurrenceYears: recurrenceYears(energy / C.JPerMt),
    entry: atm,
    airburst: atm.kind === "airburst",
    surfaceEnergy: 0, // kinetic energy when it reaches the ground or water surface
    groundShare: 0, // share of the entry energy that reaches the surface
    blastEnergy: 0,
    blastAltitude: 0,
    crater: null, // final crater in rock (seafloor for water impacts), or null
    craterField: false, // fragments spread wider than the crater: a field of smaller craters
    strewnField: false, // airburst of a dense (iron) body: fragments may still hit the ground
    water: null, // { depth, cavityDiameter, seafloorSpeed, seafloorCrater (bool) }
    seismicEnergy: 0,
    magnitude: null,
    fireball: null, // { radius, peakTime, duration }
  };
  if (atm.kind === "airburst") {
    out.blastEnergy = 0.5 * m * (v0 * v0 - atm.burstSpeed * atm.burstSpeed);
    out.blastAltitude = atm.burstAltitude;
    out.strewnField = inp.density >= 5000; // program rule
    return out;
  }
  const vi = atm.groundSpeed;
  const surfaceEnergy = kineticEnergy(m, vi);
  out.surfaceEnergy = surfaceEnergy;
  out.groundShare = surfaceEnergy / energy;
  // The program uses the larger of the energy lost in the air and the impact energy for the blast.
  out.blastEnergy = Math.max(surfaceEnergy, energy - surfaceEnergy);

  let craterSpeed = vi;
  let targetDensity = TARGETS[inp.target];
  if (inp.target === "water") {
    const s = sinDeg(inp.angle);
    const cavityDiameter = transientDiameter(inp.diameter, inp.density, C.rhoWater, vi, inp.angle, 1.365);
    // Speed when the impactor reaches the seafloor after crossing the water layer.
    const seafloorSpeed = vi * Math.exp((-3 * C.rhoWater * C.CDwater * inp.waterDepth) / (2 * inp.density * inp.diameter * s));
    craterSpeed = seafloorSpeed;
    targetDensity = C.rhoSeafloor;
    out.water = { depth: inp.waterDepth, cavityDiameter, seafloorSpeed, seafloorCrater: false };
  }
  let transient = transientDiameter(inp.diameter, inp.density, targetDensity, craterSpeed, inp.angle);
  if (atm.kind === "broken" && atm.dispersion >= transient && 1.25 * transient >= 2) {
    // Program rule: the fragments spread wider than the crater, so a crater field forms; the
    // largest crater is estimated as half the size.
    out.craterField = true;
    transient /= 2;
  }
  const crater = finalCrater(transient);
  const seafloorEnergy = kineticEnergy(m, craterSpeed);
  if (out.water) {
    out.water.seafloorCrater = crater.diameter >= 1;
    out.crater = out.water.seafloorCrater ? crater : null;
  } else {
    out.crater = crater.diameter > 0 ? crater : null;
  }
  out.seismicEnergy = out.crater ? seafloorEnergy : 0;
  out.magnitude = out.seismicEnergy > 0 ? seismicMagnitude(out.seismicEnergy) : null;
  if (vi >= C.vFireball) {
    const radius = fireballRadius(surfaceEnergy);
    out.fireball = {
      radius,
      peakTime: radius / vi, // Eq. 33
      duration: (C.eta * surfaceEnergy) / (2 * Math.PI * radius * radius * C.sigma * C.Tstar ** 4), // Eq. 35
      horizon: horizonDistance(surfaceEnergy),
    };
  }
  return out;
}
