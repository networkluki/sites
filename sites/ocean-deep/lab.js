// Pure helpers for the "lab" panel: Boyle's law balloon, the illustrative foam cup,
// the dive clock and the colour-absorption strip. No DOM access, so Node can unit-test it.
import { MAX_DEPTH, clampDepth, pressureBar } from "./depth.js";

// --- Boyle's law ------------------------------------------------------------------
// At constant temperature, p·V is constant for a gas: V(depth) = V0 · p(0) / p(depth),
// with p the absolute pressure (atmosphere + water column) from depth.js.
export function balloonLitres(depth, surfaceLitres = 1) {
  if (!(surfaceLitres > 0)) return 0;
  return (surfaceLitres * pressureBar(0)) / pressureBar(depth);
}

// A sphere's radius scales with the cube root of its volume.
export function balloonRadiusFactor(depth) {
  return Math.cbrt(balloonLitres(depth));
}

// Illustrative only: a foam cup loses much of its size as the pressure squeezes the gas
// out of the foam (NOAA Ocean Exploration). How much depends on the foam, so this curve
// is a picture, not a measurement, and the page labels it that way.
export const CUP_MIN_SCALE = 0.45;
const CUP_DEPTH_SCALE = 1200; // m, controls how quickly the illustrative curve flattens

export function cupScale(depth) {
  const d = clampDepth(depth);
  return CUP_MIN_SCALE + (1 - CUP_MIN_SCALE) * Math.exp(-d / CUP_DEPTH_SCALE);
}

// --- Dive clock --------------------------------------------------------------------
// Descent rates in metres per minute. Estimates are flagged so the page can label them.
//   alvin:   WHOI: crews transit the water column at an average of ~40 m/min
//            ("25 minutes for every 1,000 m").
//   titan:   estimate: about 3,340 m (last message, USCG) about 1 h 45 min after the
//            descent began (TSB, USCG): 3,340 / 105 ≈ 32 m/min.
//   trieste: estimate: a "nearly five-hour" descent (US Office of Naval Research) to about
//            10,916 m: 10,916 / ~295 min ≈ 37 m/min.
export const DIVE_RATES = Object.freeze([
  { id: "alvin", mPerMin: 40, estimate: false },
  { id: "titan", mPerMin: 32, estimate: true },
  { id: "trieste", mPerMin: 37, estimate: true },
]);

export const CUSTOM_RATE = Object.freeze({ min: 5, max: 100, fallback: 40 });

export function clampRate(rate) {
  const r = Number(rate);
  if (!Number.isFinite(r)) return CUSTOM_RATE.fallback;
  return Math.min(CUSTOM_RATE.max, Math.max(CUSTOM_RATE.min, Math.round(r)));
}

// Minutes to descend from the surface to depth at a constant rate (m/min).
export function diveMinutes(depth, rate) {
  const r = Number(rate);
  if (!(r > 0)) return Infinity;
  return clampDepth(depth) / r;
}

export function minutesToBottom(depth, rate) {
  return diveMinutes(MAX_DEPTH, rate) - diveMinutes(depth, rate);
}

// Whole minutes split into hours and minutes, rounded to the nearest minute.
export function splitDuration(minutes) {
  if (!Number.isFinite(minutes) || minutes < 0) return null;
  const total = Math.round(minutes);
  return { hours: Math.floor(total / 60), minutes: total % 60, total };
}

// --- Colour absorption ---------------------------------------------------------------
// Sourced: water absorbs red first, then orange, yellow and green; blue penetrates deepest
// (NOAA Ocean Exploration, NASA Ocean Color); red does not reach 100 m (NOAA); there is
// rarely significant light below 200 m and none below 1,000 m (NOAA). Sources disagree on
// violet, so it is flagged as uncertain. The fade curves between those anchors are
// illustrative: goneAt is where a swatch reaches zero on the page, not a measured depth.
export const COLOURS = Object.freeze([
  { id: "red", hex: "#e8443a", goneAt: 60 },
  { id: "orange", hex: "#f28c28", goneAt: 110 },
  { id: "yellow", hex: "#f4d03f", goneAt: 170 },
  { id: "green", hex: "#3fbf6a", goneAt: 300 },
  { id: "blue", hex: "#3a7bea", goneAt: 1000 },
  { id: "violet", hex: "#8e5bd8", goneAt: 450, uncertain: true },
]);

const FADE_POWER = 5;
const VISIBLE_AT = 0.35;

// Visibility 0..1 for each colour at a depth, plus a coarse state for text labels.
export function colourVisibility(depth) {
  const d = clampDepth(depth);
  return COLOURS.map((c) => {
    const visibility = d >= c.goneAt ? 0 : (1 - d / c.goneAt) ** FADE_POWER;
    const state = visibility === 0 ? "gone" : visibility >= VISIBLE_AT ? "visible" : "fading";
    return { id: c.id, visibility, state, uncertain: Boolean(c.uncertain) };
  });
}

// --- Depth rail ------------------------------------------------------------------------
// The rail shows the whole column at true scale: 0 at the top, MAX_DEPTH at the bottom.
export function railFraction(depth) {
  return clampDepth(depth) / MAX_DEPTH;
}
