// Geometry parameters and animation maths for the simplified Titan model.
// Pure data and functions (no three.js, no DOM), so they can be unit-tested in Node.
//
// Coordinates are metres: x runs along the vessel (bow at +x), y is up, z is to the side.
// Published dimensions are marked; everything else is an approximate, illustrative layout.

export const DIMENSIONS = Object.freeze({
  // Published overall size (OceanGate figures as reported by The Guardian / ABC News).
  lengthOverall: 6.7,
  width: 2.8,
  height: 2.5,
  // Pressure hull (CompositesWorld, Marine Technology News, CBS interview): approximate.
  hullInnerRadius: 0.71, // 142 cm (56 in) inner diameter
  hullThickness: 0.127, // about 5 in of carbon-fibre composite
  cylinderLength: 2.4, // about 100 in
  domeThickness: 0.083, // titanium domes about 3¼ in thick
  // Published viewport sizes differ (about 380–580 mm); 380 mm is used as a default.
  viewportDiameter: 0.38,
  advertisedDepth: 4000, // OceanGate's advertised maximum depth, never independently verified
  implosionDepth: 3350, // the reports give 3,341–3,363 m
  implosionDepthMin: 3341,
  implosionDepthMax: 3363,
  titanicDepth: 3800,
  lifeSupportHours: 96,
  crew: 5,
});

const R = DIMENSIONS.hullInnerRadius;
const HULL_OUTER = R + DIMENSIONS.hullThickness;
const DOME_OUTER = R + DIMENSIONS.domeThickness;
const HALF = DIMENSIONS.cylinderLength / 2;
const RING_LENGTH = 0.16; // illustrative
const RING_OUTER = 0.87; // illustrative
const DOME_BASE = HALF + RING_LENGTH / 2 + 0.08; // where the domes meet the rings

/**
 * Pieces of the model. Each piece belongs to a part (the unit shown in the part list),
 * has a primitive shape with parameters, a base position, and an "explode" direction
 * vector whose length is the distance it moves at full exploded view.
 */
export const PIECES = Object.freeze([
  { part: "hull", shape: "tube", params: { inner: R, outer: HULL_OUTER, length: DIMENSIONS.cylinderLength, segments: 24 }, base: [0, 0, 0], explode: [0, 0, 0] },
  { part: "rings", shape: "tube", params: { inner: R, outer: RING_OUTER, length: RING_LENGTH, segments: 1 }, base: [HALF + RING_LENGTH / 2, 0, 0], explode: [0.7, 0, 0] },
  { part: "rings", shape: "tube", params: { inner: R, outer: RING_OUTER, length: RING_LENGTH, segments: 1 }, base: [-(HALF + RING_LENGTH / 2), 0, 0], explode: [-0.7, 0, 0] },
  { part: "domes", shape: "dome", params: { inner: R, outer: DOME_OUTER, hole: DIMENSIONS.viewportDiameter / 2, facing: 1 }, base: [DOME_BASE, 0, 0], explode: [1.4, 0, 0] },
  { part: "domes", shape: "dome", params: { inner: R, outer: DOME_OUTER, hole: 0, facing: -1 }, base: [-DOME_BASE, 0, 0], explode: [-1.4, 0, 0] },
  { part: "viewport", shape: "frustum", params: { outer: DIMENSIONS.viewportDiameter / 2, inner: 0.12, thickness: 0.17 }, base: [DOME_BASE + DOME_OUTER - 0.1, 0, 0], explode: [2.2, 0, 0] },
  { part: "tail", shape: "cone", params: { from: 0.8, to: 0.32, length: 1.6 }, base: [-(DOME_BASE + 0.45), 0, 0], explode: [-1.4, 0, 0] },
  { part: "tail", shape: "thruster", params: { radius: 0.17, length: 0.32, axis: "x" }, base: [-3.0, 0, 0.66], explode: [-1.4, 0, 0.35] },
  { part: "tail", shape: "thruster", params: { radius: 0.17, length: 0.32, axis: "x" }, base: [-3.0, 0, -0.66], explode: [-1.4, 0, -0.35] },
  { part: "tail", shape: "thruster", params: { radius: 0.17, length: 0.32, axis: "y" }, base: [-2.45, 0, 0.8], explode: [-1.4, 0.4, 0.25] },
  { part: "tail", shape: "thruster", params: { radius: 0.17, length: 0.32, axis: "y" }, base: [-2.45, 0, -0.8], explode: [-1.4, 0.4, -0.25] },
  { part: "frame", shape: "box", params: { size: [6.3, 0.12, 0.2] }, base: [-0.15, -1.19, 1.3], explode: [0, -1.3, 0.2] },
  { part: "frame", shape: "box", params: { size: [6.3, 0.12, 0.2] }, base: [-0.15, -1.19, -1.3], explode: [0, -1.3, -0.2] },
  { part: "frame", shape: "box", params: { size: [0.14, 0.1, 2.8] }, base: [-1.7, -0.98, 0], explode: [0, -1.3, 0] },
  { part: "frame", shape: "box", params: { size: [0.14, 0.1, 2.8] }, base: [0, -0.98, 0], explode: [0, -1.3, 0] },
  { part: "frame", shape: "box", params: { size: [0.14, 0.1, 2.8] }, base: [1.7, -0.98, 0], explode: [0, -1.3, 0] },
  { part: "frame", shape: "box", params: { size: [0.1, 0.9, 0.1] }, base: [-1.7, -0.7, 1.3], explode: [0, -1.3, 0.2] },
  { part: "frame", shape: "box", params: { size: [0.1, 0.9, 0.1] }, base: [1.7, -0.7, 1.3], explode: [0, -1.3, 0.2] },
  { part: "frame", shape: "box", params: { size: [0.1, 0.9, 0.1] }, base: [-1.7, -0.7, -1.3], explode: [0, -1.3, -0.2] },
  { part: "frame", shape: "box", params: { size: [0.1, 0.9, 0.1] }, base: [1.7, -0.7, -1.3], explode: [0, -1.3, -0.2] },
  ...[-0.9, -0.3, 0.3, 0.9].flatMap((x) => [
    { part: "ballast", shape: "box", params: { size: [0.42, 0.26, 0.2] }, base: [x, -0.98, 1.04], explode: [0, -0.5, 1.1] },
    { part: "ballast", shape: "box", params: { size: [0.42, 0.26, 0.2] }, base: [x, -0.98, -1.04], explode: [0, -0.5, -1.1] },
  ]),
  { part: "cabin", shape: "box", params: { size: [DIMENSIONS.cylinderLength + 0.6, 0.04, 1.08] }, base: [0, -0.43, 0], explode: [0, 0, 0] },
]);

/** Parts in display order, with the point (relative to the first piece) where the label sits. */
export const PARTS = Object.freeze([
  { id: "hull", anchor: [0.2, HULL_OUTER, 0.25] },
  { id: "rings", anchor: [0, RING_OUTER, 0.2] },
  { id: "domes", anchor: [0.35, 0.6, 0.25] },
  { id: "viewport", anchor: [0.05, 0, 0.15] },
  { id: "tail", anchor: [-0.6, 0.45, 0.2] },
  { id: "frame", anchor: [1.6, 0, 0.1] },
  { id: "ballast", anchor: [0, 0.1, 0.12] },
  { id: "cabin", anchor: [0.4, 0.25, 0] },
]);

export const PART_IDS = PARTS.map((p) => p.id);

/** Interior pieces only shown in the cut-away view. */
export const CUTAWAY_ONLY = new Set(["cabin"]);

/** Parts that are cut open in the cut-away view (the pressure hull and its fairing). */
export const CUT_PARTS = new Set(["hull", "rings", "domes", "tail"]);

const clamp01 = (v) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

export function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Position of a piece at an exploded-view amount between 0 and 1. */
export function explodedPosition(piece, amount) {
  const a = clamp01(amount);
  return piece.base.map((v, i) => v + piece.explode[i] * a);
}

/** World position of a part's label anchor at an exploded-view amount. */
export function anchorPosition(partId, amount) {
  const part = PARTS.find((p) => p.id === partId);
  const piece = PIECES.find((p) => p.part === partId);
  if (!part || !piece) return null;
  const origin = explodedPosition(piece, amount);
  return origin.map((v, i) => v + part.anchor[i]);
}

// --- idealised implosion ---------------------------------------------------------------

/** Phases of the idealised collapse on a normalised timeline t ∈ [0, 1]. */
export const PHASES = Object.freeze([
  { id: "intact", from: 0, to: 0.02 },
  { id: "buckle", from: 0.02, to: 0.3 },
  { id: "collapse", from: 0.3, to: 0.6 },
  { id: "separate", from: 0.6, to: 1 },
]);

export function phaseAt(t) {
  const x = clamp01(t);
  return PHASES.find((p) => x >= p.from && x < p.to) ?? PHASES.at(-1);
}

/** The moment of collapse, where the (optional) flash and shake happen. */
export const FLASH_AT = 0.3;

/** Angular distance between two angles, in [0, π]. */
function angleBetween(a, b) {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
}

/**
 * Fraction of the radius the cylinder wall has moved inward at time t, for a point at
 * angle theta around the axis (0 = top) and axial position u ∈ [-1, 1]. A local dent
 * forms first, then the whole cylinder collapses in a three-lobed pattern.
 */
export function collapseFactor(t, theta, u) {
  const local = smoothstep(0.02, 0.3, t) * 0.22 * Math.exp(-((angleBetween(theta, 0) / 0.7) ** 2) - ((u - 0.2) / 0.45) ** 2);
  const lobes = 0.5 + 0.18 * Math.cos(3 * theta);
  const global = smoothstep(0.3, 0.6, t) * lobes * (1 - 0.35 * u * u);
  return Math.min(0.78, local + global);
}

/** How far the separated parts have moved apart, 0 to 1. */
export function separation(t) {
  return smoothstep(0.6, 1, t);
}

/** How much of the cabin is shown filled with water, 0 to 1. */
export function waterFill(t) {
  return smoothstep(0.3, 0.6, t);
}

/** Camera shake amplitude (0 when reduced motion is on). */
export function shakeAmplitude(t, reduced) {
  if (reduced) return 0;
  const x = clamp01(t);
  if (x < FLASH_AT || x > 0.5) return 0;
  return 0.05 * Math.sin((Math.PI * (x - FLASH_AT)) / 0.2);
}

/** Position of a piece during the idealised collapse (the hull itself stays put). */
export function debrisPosition(piece, t) {
  const s = separation(t);
  if (piece.part === "hull" || piece.part === "cabin") return [...piece.base];
  const sink = piece.part === "frame" || piece.part === "ballast" ? -0.4 * s : 0;
  return piece.base.map((v, i) => v + piece.explode[i] * 0.8 * s + (i === 1 ? sink : 0));
}

// --- replay timing ----------------------------------------------------------------------

/**
 * The illustration's time base. Published expert estimates speak of milliseconds
 * (for example "under 20 milliseconds"); no investigation gives an exact duration, so
 * this is a schematic choice, not a measurement.
 */
export const NOMINAL_MS = 20;

export const SPEEDS = Object.freeze([
  { id: "1", factor: 1 },
  { id: "1/10", factor: 0.1 },
  { id: "1/100", factor: 0.01 },
  { id: "1/1000", factor: 0.001 },
]);

export function speedById(id) {
  return SPEEDS.find((s) => s.id === id) ?? null;
}

/** Wall-clock seconds the whole replay takes at a slow-motion factor. */
export function replaySeconds(factor) {
  if (!(factor > 0) || !Number.isFinite(factor)) throw new RangeError("factor must be positive");
  return NOMINAL_MS / 1000 / factor;
}

/** Advance the normalised replay time by dt wall-clock seconds. */
export function advanceReplay(t, dt, factor) {
  return clamp01(clamp01(t) + Math.max(0, dt) / replaySeconds(factor));
}

/** Illustrative milliseconds for a normalised time. */
export function replayMs(t) {
  return clamp01(t) * NOMINAL_MS;
}

// --- dive history (NTSB) --------------------------------------------------------------------

export const DIVES = Object.freeze({ total: 88, firstDamage: 80, furtherDamage: 82, casualty: 88 });

/** Status of a dive number in the NTSB's account. */
export function diveStatus(n) {
  if (!Number.isInteger(n) || n < 1 || n > DIVES.total) return null;
  if (n === DIVES.casualty) return "casualty";
  if (n === DIVES.firstDamage) return "damage";
  if (n === DIVES.furtherDamage) return "further";
  if (n > DIVES.firstDamage) return "damaged";
  return "normal";
}
