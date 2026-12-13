// Scene kinds and their seeded parameters. Pure module shared by the deck
// (titles, notes) and the renderer (pixels), so both always agree.
import { createRng, deriveSeed } from "./rng.js";

export const KINDS = ["nebula", "spiral", "elliptical", "starfield", "ringed", "moon", "comet", "aurora"];

const deg = Math.PI / 180;

function nebula(rng) {
  const palette = rng.pick(["emission", "narrowband", "reflection", "ember"]);
  const labels = {
    emission: "Emission nebula",
    narrowband: "Emission nebula in false colour",
    reflection: "Reflection nebula",
    ember: "Dusty star-forming cloud",
  };
  return {
    variant: palette,
    label: labels[palette],
    cx: rng.range(0.6, 1.18),
    cy: rng.range(0.38, 0.62),
    ex: rng.range(0.5, 0.8),
    ey: rng.range(0.32, 0.5),
    angle: rng.range(-0.6, 0.6),
    freq: rng.range(1.5, 2.6),
    warp: rng.range(0.9, 1.7),
    dust: rng.range(0.35, 0.85),
    glow: rng.range(0.9, 1.25),
    cluster: rng.chance(0.65),
  };
}

function spiral(rng) {
  const barred = rng.chance(0.45);
  const q = rng.chance(0.18) ? rng.range(0.14, 0.26) : rng.range(0.38, 0.95);
  let label = barred ? "Barred spiral galaxy" : "Spiral galaxy";
  if (q < 0.3) label = "Edge-on spiral galaxy";
  return {
    variant: q < 0.3 ? "edge-on" : barred ? "barred" : "spiral",
    label,
    barred,
    cx: rng.range(0.78, 1.0),
    cy: rng.range(0.44, 0.56),
    radius: rng.range(0.34, 0.44),
    q,
    angle: rng.range(-1.2, 1.2),
    arms: rng.weighted([[2, 5], [3, 2], [4, 1]]),
    pitch: rng.range(11, 24) * deg,
    twist: rng.chance(0.5) ? 1 : -1,
    clumps: rng.range(0.5, 1),
    tint: rng.range(-0.1, 0.1),
  };
}

function elliptical(rng) {
  const dustLane = rng.chance(0.22);
  return {
    variant: dustLane ? "dust-lane" : "smooth",
    label: dustLane ? "Elliptical galaxy with a dust lane" : "Giant elliptical galaxy",
    dustLane,
    cx: rng.range(0.75, 1.03),
    cy: rng.range(0.44, 0.56),
    re: rng.range(0.07, 0.11),
    q: rng.range(0.6, 0.98),
    angle: rng.range(0, Math.PI),
    globulars: rng.int(60, 160),
    companions: rng.int(0, 2),
    warmth: rng.range(0, 1),
  };
}

function starfield(rng) {
  const variant = rng.weighted([["milky-way", 5], ["cluster", 3], ["deep", 2]]);
  const labels = { "milky-way": "Milky Way star field", cluster: "Star field with an open cluster", deep: "Deep star field" };
  return {
    variant,
    label: labels[variant],
    band: variant === "milky-way" || (variant === "cluster" && rng.chance(0.5)),
    bandAngle: rng.range(-0.9, 0.9),
    bandOffset: rng.range(-0.12, 0.12),
    bandWidth: rng.range(0.12, 0.2),
    cluster: variant === "cluster",
    clusterX: rng.range(0.35, 1.4),
    clusterY: rng.range(0.25, 0.75),
    count: variant === "deep" ? 9000 : 6500,
  };
}

function ringed(rng) {
  const palette = rng.weighted([["gas", 5], ["ice", 3], ["exotic", 2]]);
  const labels = { gas: "Ringed gas giant", ice: "Ringed ice giant", exotic: "Ringed giant planet" };
  const side = rng.chance(0.5) ? 1 : -1;
  return {
    variant: palette,
    label: labels[palette],
    palette,
    cx: rng.range(0.78, 1.0),
    cy: rng.range(0.47, 0.55),
    radius: rng.range(0.19, 0.24),
    ringIn: rng.range(1.22, 1.4),
    ringOut: rng.range(1.95, 2.3),
    tilt: rng.range(9, 28) * deg,
    roll: rng.range(-24, 24) * deg,
    lightSide: side,
    lightAngle: rng.range(12, 55) * deg,
    bands: rng.range(5, 11),
    turbulence: rng.range(0.15, 0.45),
    moons: rng.int(0, 2),
  };
}

function moon(rng) {
  const tint = rng.weighted([["grey", 6], ["icy", 2], ["rusty", 2]]);
  const phaseAngle = rng.range(30, 120) * deg;
  const lit = (1 + Math.cos(phaseAngle)) / 2; // illuminated fraction of the disc
  const phase = lit < 0.35 ? "crescent" : lit < 0.65 ? "quarter" : "gibbous";
  const names = { grey: "Cratered moon", icy: "Icy cratered moon", rusty: "Rust-coloured cratered moon" };
  return {
    variant: `${tint}-${phase}`,
    label: `${names[tint]}, ${phase} phase`,
    tint,
    phase,
    cx: rng.range(0.75, 1.03),
    cy: rng.range(0.47, 0.53),
    radius: rng.range(0.32, 0.4),
    phaseAngle,
    lightSide: rng.chance(0.5) ? 1 : -1,
    craters: rng.int(380, 620),
    maria: rng.range(0, 0.75),
    planet: rng.chance(0.35),
  };
}

function comet(rng) {
  const tail = rng.range(-0.55, 0.55) + (rng.chance(0.5) ? 0 : Math.PI);
  return {
    variant: "two-tails",
    label: "Comet with dust and ion tails",
    tailAngle: tail,
    length: rng.range(0.9, 1.4),
    curve: rng.range(0.12, 0.38) * (rng.chance(0.5) ? 1 : -1),
    ion: rng.range(0.45, 1),
    dust: rng.range(0.6, 1),
    comaGreen: rng.chance(0.7),
  };
}

function aurora(rng) {
  const variant = rng.weighted([["lake", 4], ["mountains", 3], ["orbit", 3]]);
  const labels = { lake: "Aurora over a mountain lake", mountains: "Aurora over the mountains", orbit: "Aurora seen from orbit" };
  return {
    variant,
    label: labels[variant],
    curtains: rng.int(1, 2),
    red: rng.range(0.2, 1),
    purple: rng.range(0, 1),
    horizon: variant === "lake" ? rng.range(0.6, 0.66) : rng.range(0.78, 0.84),
    ridge: rng.range(0.05, 0.12),
    trees: variant !== "orbit" && rng.chance(0.6),
  };
}

const BUILDERS = { nebula, spiral, elliptical, starfield, ringed, moon, comet, aurora };

/** Deterministic parameters for one scene. */
export function sceneParams(kind, seed) {
  const build = BUILDERS[kind];
  if (!build) throw new Error(`unknown scene kind: ${kind}`);
  return build(createRng(deriveSeed(seed, "params", kind)));
}

export function isKind(kind) {
  return typeof kind === "string" && Object.hasOwn(BUILDERS, kind);
}
