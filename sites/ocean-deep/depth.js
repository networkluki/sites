// Pure depth physics and scroll mapping. No DOM access, so it can be unit-tested in Node.
//
// The models are deliberately simple and labelled as approximations on the page:
// - pressure: constant seawater density (real density rises slightly with depth)
// - light: NOAA's qualitative bands (sunlit to ~200 m, dim to ~1,000 m, dark below);
//   lightFraction() is only a visual curve for the sun rays, not a measurement
// - temperature: a typical open-ocean profile; real values vary by region and season

export const MAX_DEPTH = 10_935; // Challenger Deep, best estimate (m)

const RHO = 1025; // kg/m³, typical seawater
const G = 9.80665; // m/s²
const ATM_BAR = 1.01325;
const BAR_PSI = 14.5038;
const BAR_KGF_CM2 = 1.019716;
const M_PER_FT = 0.3048;
const LIGHT_K = Math.log(100) / 200; // visual curve only

// [from m, to m, px per m]: more room where more happens.
export const SEGMENTS = Object.freeze([
  [0, 200, 12],
  [200, 1000, 3],
  [1000, 3000, 1],
  [3000, 4000, 2.4],
  [4000, 6000, 0.6],
  [6000, MAX_DEPTH, 0.5],
]);

export const OCEAN_HEIGHT = SEGMENTS.reduce((sum, [a, b, k]) => sum + (b - a) * k, 0);

export function clampDepth(depth) {
  return Math.min(MAX_DEPTH, Math.max(0, Number.isFinite(depth) ? depth : 0));
}

// Depth in metres -> distance in px from the top of the ocean column.
export function depthToY(depth) {
  const d = clampDepth(depth);
  let y = 0;
  for (const [a, b, k] of SEGMENTS) {
    if (d <= b) return y + (d - a) * k;
    y += (b - a) * k;
  }
  return y;
}

// Inverse of depthToY.
export function yToDepth(y) {
  if (!(y > 0)) return 0;
  let top = 0;
  for (const [a, b, k] of SEGMENTS) {
    const height = (b - a) * k;
    if (y <= top + height) return a + (y - top) / k;
    top += height;
  }
  return MAX_DEPTH;
}

// Absolute pressure in bar (atmosphere + water column).
export function pressureBar(depth) {
  return ATM_BAR + (RHO * G * clampDepth(depth)) / 1e5;
}

export function pressureUnits(depth) {
  const bar = pressureBar(depth);
  return { bar, atm: bar / ATM_BAR, psi: bar * BAR_PSI, kgPerCm2: bar * BAR_KGF_CM2 };
}

// 1 at the surface, approaching 0 by ~300 m. Used for visuals only.
export function lightFraction(depth) {
  return Math.exp(-LIGHT_K * clampDepth(depth));
}

// NOAA: rarely any significant light beyond 200 m, none below 1,000 m.
export function lightLevel(depth) {
  const d = clampDepth(depth);
  if (d < 200) return "sunlit";
  if (d < 1000) return "dim";
  return "dark";
}

const TEMPERATURE = [
  [0, 20],
  [200, 14],
  [1000, 4],
  [3000, 2.5],
  [MAX_DEPTH, 1.5],
];

export function temperatureC(depth) {
  const d = clampDepth(depth);
  for (let i = 1; i < TEMPERATURE.length; i += 1) {
    const [d0, t0] = TEMPERATURE[i - 1];
    const [d1, t1] = TEMPERATURE[i];
    if (d <= d1) return t0 + ((t1 - t0) * (d - d0)) / (d1 - d0);
  }
  return TEMPERATURE.at(-1)[1];
}

export function metresToFeet(m) {
  return m / M_PER_FT;
}

export const ZONES = Object.freeze([
  { id: "sunlight", from: 0, to: 200 },
  { id: "twilight", from: 200, to: 1000 },
  { id: "midnight", from: 1000, to: 4000 },
  { id: "abyss", from: 4000, to: 6000 },
  { id: "hadal", from: 6000, to: Infinity },
]);

export function zoneAt(depth) {
  const d = clampDepth(depth);
  return ZONES.find((z) => d >= z.from && d < z.to) ?? ZONES.at(-1);
}

// Status of a vessel at a depth, most severe first. Thresholds come from the vessel:
//   ratedDepth     depth it is designed, certified or trained for
//   lostDepth      (historical losses only) depth where it was lost
//   strainRange    metres above lostDepth where the visualised hull strain starts
//   turnBackDepth  depth past which it would not go (it turns back instead)
//   warnFraction   fraction of ratedDepth where warnings start (default 0.85)
export function vesselStatus(vessel, depth) {
  const d = clampDepth(depth);
  if (vessel.lostDepth !== undefined) {
    if (d >= vessel.lostDepth) return "lost";
    if (d >= vessel.lostDepth - (vessel.strainRange ?? 0)) return "strain";
  }
  if (vessel.turnBackDepth !== undefined && d > vessel.turnBackDepth) return "turnback";
  if (d > vessel.ratedDepth) return "beyond";
  if (d >= vessel.ratedDepth * (vessel.warnFraction ?? 0.85)) return "warning";
  return "ok";
}

// Hull load relative to the rated depth's pressure, in percent.
export function hullLoad(vessel, depth) {
  const over = pressureBar(depth) - ATM_BAR;
  const rated = pressureBar(vessel.ratedDepth) - ATM_BAR;
  return rated > 0 ? (100 * over) / rated : 0;
}

// Background colour for a depth: stops in [depth, [r, g, b]].
const COLOURS = [
  [0, [64, 170, 220]],
  [60, [28, 120, 190]],
  [200, [12, 62, 120]],
  [600, [6, 30, 70]],
  [1000, [3, 12, 34]],
  [4000, [1, 5, 16]],
  [MAX_DEPTH, [0, 1, 6]],
];

export function waterColour(depth) {
  const d = clampDepth(depth);
  for (let i = 1; i < COLOURS.length; i += 1) {
    const [d0, c0] = COLOURS[i - 1];
    const [d1, c1] = COLOURS[i];
    if (d <= d1) {
      const f = (d - d0) / (d1 - d0);
      return c0.map((v, j) => Math.round(v + (c1[j] - v) * f));
    }
  }
  return COLOURS.at(-1)[1];
}
