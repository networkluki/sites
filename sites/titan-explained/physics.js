// Idealised physics for the Titan explainer. Pure functions, no DOM, so they can be
// unit-tested in Node. Every model here is a textbook simplification and is labelled
// as such on the page:
// - hydrostatics: constant seawater density (real density rises slightly with depth)
// - forces: pressure times area, using the approximate published dimensions
// - adiabatic compression: ideal gas, no heat loss, constant gamma
// - leaks: Bernoulli/Torricelli jet through a sharp-edged hole with a fixed discharge
//   coefficient and a constant pressure difference
// - hull stress: Lamé's elastic solutions for a perfect thick-walled sphere or long
//   cylinder; real hulls usually fail first by buckling, fatigue or defects.

export const RHO_SEAWATER = 1025; // kg/m³, typical seawater
export const G = 9.80665; // m/s², standard gravity
export const ATM_PA = 101_325; // Pa
export const BAR_PA = 100_000; // Pa
export const PSI_PA = 6894.757; // Pa
export const GAMMA_AIR = 1.4; // ratio of specific heats for air (NASA Glenn)
export const CD_SHARP_ORIFICE = 0.6; // typical discharge coefficient, sharp-edged hole
export const KELVIN = 273.15;

function check(name, value, { min = -Infinity, minExclusive = false } = {}) {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new RangeError(`${name} must be a finite number`);
  if (minExclusive ? value <= min : value < min) throw new RangeError(`${name} is out of range`);
  return value;
}

// --- pressure -------------------------------------------------------------------

/** Gauge pressure (Pa) of the water column: p = ρ·g·h. */
export function gaugePressure(depth, rho = RHO_SEAWATER) {
  check("depth", depth, { min: 0 });
  check("rho", rho, { min: 0, minExclusive: true });
  return rho * G * depth;
}

/** Absolute pressure (Pa): atmosphere plus water column. */
export function absolutePressure(depth, rho = RHO_SEAWATER) {
  return ATM_PA + gaugePressure(depth, rho);
}

/** NOAA's rule of thumb: 1 atm at the surface plus about 1 atm per 10 m of seawater. */
export function noaaRuleAtm(depth) {
  check("depth", depth, { min: 0 });
  return 1 + depth / 10;
}

export function pressureUnits(pa) {
  check("pressure", pa);
  return { pa, bar: pa / BAR_PA, mpa: pa / 1e6, psi: pa / PSI_PA, atm: pa / ATM_PA };
}

/** Load in percent of the gauge pressure at a reference (rated) depth. */
export function loadPercent(depth, ratedDepth) {
  check("ratedDepth", ratedDepth, { min: 0, minExclusive: true });
  return (100 * gaugePressure(depth)) / gaugePressure(ratedDepth);
}

// --- areas and forces -------------------------------------------------------------

export function circleArea(diameter) {
  check("diameter", diameter, { min: 0 });
  return (Math.PI * diameter * diameter) / 4;
}

export function cylinderLateralArea(radius, length) {
  check("radius", radius, { min: 0 });
  check("length", length, { min: 0 });
  return 2 * Math.PI * radius * length;
}

export function hemisphereArea(radius) {
  check("radius", radius, { min: 0 });
  return 2 * Math.PI * radius * radius;
}

export function force(pressure, area) {
  check("pressure", pressure);
  check("area", area, { min: 0 });
  return pressure * area;
}

/** Newtons to tonnes-force (the weight of that many tonnes at standard gravity). */
export function tonnesForce(newtons) {
  check("force", newtons);
  return newtons / (1000 * G);
}

/**
 * Areas of the simplified Titan pressure hull (m²), from approximate dimensions:
 * the cylinder's outer surface, one dome's outer surface, the total outer surface
 * (rings ignored), the projected area of one dome and the viewport area.
 */
export function hullAreas(dims) {
  const outerRadius = dims.hullInnerRadius + dims.hullThickness;
  const domeOuterRadius = dims.hullInnerRadius + dims.domeThickness;
  const cylinder = cylinderLateralArea(outerRadius, dims.cylinderLength);
  const dome = hemisphereArea(domeOuterRadius);
  return {
    cylinder,
    dome,
    total: cylinder + 2 * dome,
    domeProjected: circleArea(2 * domeOuterRadius),
    viewport: circleArea(dims.viewportDiameter),
  };
}

/** Interior volume (m³) of the cylinder plus two hemispherical domes. */
export function cabinVolume(dims) {
  const r = dims.hullInnerRadius;
  return Math.PI * r * r * dims.cylinderLength + (4 / 3) * Math.PI * r ** 3;
}

/** Pressure, forces and gauge values for the depth panel. */
export function depthPanel(depth, dims) {
  const gauge = gaugePressure(depth);
  const areas = hullAreas(dims);
  return {
    gauge,
    absolute: ATM_PA + gauge,
    noaaAtm: noaaRuleAtm(depth),
    hullForce: force(gauge, areas.total),
    viewportForce: force(gauge, areas.viewport),
    domeForce: force(gauge, areas.domeProjected),
    load: loadPercent(depth, dims.advertisedDepth),
  };
}

// --- adiabatic compression -----------------------------------------------------------

/** T₂ = T₁·(V₁/V₂)^(γ−1) for a reversible adiabatic compression of an ideal gas. */
export function adiabaticTemperature(t1Kelvin, ratio, gamma = GAMMA_AIR) {
  check("t1", t1Kelvin, { min: 0, minExclusive: true });
  check("ratio", ratio, { min: 1 });
  check("gamma", gamma, { min: 1, minExclusive: true });
  return t1Kelvin * ratio ** (gamma - 1);
}

/** p₂/p₁ = (V₁/V₂)^γ for the same process. */
export function adiabaticPressureRatio(ratio, gamma = GAMMA_AIR) {
  check("ratio", ratio, { min: 1 });
  return ratio ** gamma;
}

/** Volume ratio V₁/V₂ at which the adiabatic pressure ratio reaches pressureRatio. */
export function ratioForPressure(pressureRatio, gamma = GAMMA_AIR) {
  check("pressureRatio", pressureRatio, { min: 1 });
  return pressureRatio ** (1 / gamma);
}

// --- leaks -----------------------------------------------------------------------------

/** Bernoulli/Torricelli jet speed (m/s): v = √(2ΔP/ρ). */
export function jetSpeed(deltaP, rho = RHO_SEAWATER) {
  check("deltaP", deltaP, { min: 0 });
  check("rho", rho, { min: 0, minExclusive: true });
  return Math.sqrt((2 * deltaP) / rho);
}

/** Volume flow (m³/s) through a round hole: Q = Cd·A·v. */
export function orificeFlow(holeDiameter, deltaP, cd = CD_SHARP_ORIFICE, rho = RHO_SEAWATER) {
  check("cd", cd, { min: 0, minExclusive: true });
  return cd * circleArea(holeDiameter) * jetSpeed(deltaP, rho);
}

/** Seconds to fill a volume at a constant flow; Infinity when nothing flows. */
export function fillTime(volume, flow) {
  check("volume", volume, { min: 0 });
  check("flow", flow, { min: 0 });
  if (flow === 0) return volume === 0 ? 0 : Infinity;
  return volume / flow;
}

/**
 * The "what if the window cracks?" scenario. Inputs in SI units:
 * depth (m), holeDiameter (m), cabinVolume (m³), viewportDiameter (m).
 */
export function crackScenario({ depth, holeDiameter, cabinVolume: volume, viewportDiameter }) {
  const deltaP = gaugePressure(depth);
  const speed = jetSpeed(deltaP);
  const flow = orificeFlow(holeDiameter, deltaP);
  return {
    deltaP,
    speed,
    flow,
    fillTime: fillTime(volume, flow),
    viewportForce: force(deltaP, circleArea(viewportDiameter)),
  };
}

// --- hull stress and buoyancy -------------------------------------------------------------

/**
 * Peak (inner-surface) compressive stress magnitude for external pressure p on a
 * thick-walled shell with inner radius a and outer radius b (Lamé):
 *   sphere:   σ = 3·p·b³ / (2·(b³ − a³))
 *   cylinder: σ = 2·p·b² / (b² − a²)   (hoop stress, long cylinder)
 */
export function peakStress(shape, p, a, b) {
  check("pressure", p, { min: 0 });
  check("inner radius", a, { min: 0 });
  check("outer radius", b, { min: a, minExclusive: true });
  if (shape === "sphere") return (3 * p * b ** 3) / (2 * (b ** 3 - a ** 3));
  if (shape === "cylinder") return (2 * p * b * b) / (b * b - a * a);
  throw new RangeError("shape must be 'sphere' or 'cylinder'");
}

/** Thin-wall membrane stress at the mean radius: sphere p·r/(2t), cylinder p·r/t. */
export function thinWallStress(shape, p, rMean, t) {
  check("pressure", p, { min: 0 });
  check("radius", rMean, { min: 0 });
  check("thickness", t, { min: 0, minExclusive: true });
  if (shape === "sphere") return (p * rMean) / (2 * t);
  if (shape === "cylinder") return (p * rMean) / t;
  throw new RangeError("shape must be 'sphere' or 'cylinder'");
}

/**
 * Hull mass divided by the mass of water it displaces (a long cylinder per unit
 * length; a whole sphere). Below 1 the shell floats on its own; above 1 it needs
 * extra buoyancy such as syntactic foam.
 */
export function buoyancyRatio(shape, a, b, density, rho = RHO_SEAWATER) {
  check("inner radius", a, { min: 0 });
  check("outer radius", b, { min: a, minExclusive: true });
  check("density", density, { min: 0, minExclusive: true });
  if (shape === "sphere") return (density * (b ** 3 - a ** 3)) / (rho * b ** 3);
  if (shape === "cylinder") return (density * (b * b - a * a)) / (rho * b * b);
  throw new RangeError("shape must be 'sphere' or 'cylinder'");
}

/** Everything the pressure playground shows for one design at one depth. */
export function hullDesign({ shape, innerRadius, thickness, density, yieldStrength }, depth) {
  const p = gaugePressure(depth);
  const b = innerRadius + thickness;
  const stress = peakStress(shape, p, innerRadius, b);
  return {
    pressure: p,
    stress,
    thinStress: thinWallStress(shape, p, innerRadius + thickness / 2, thickness),
    yieldFraction: yieldStrength ? stress / yieldStrength : null,
    buoyancy: buoyancyRatio(shape, innerRadius, b, density),
  };
}
