// Day-night colour cycle for "Digital world 3D". Pure module.
// Colours are [r, g, b] in 0..1 (sRGB).

export const CYCLE_SECONDS = 240;

const KEYFRAMES = [
  {
    name: "Night",
    at: 0,
    skyTop: [0.01, 0.0, 0.06],
    skyHorizon: [0.22, 0.02, 0.3],
    fog: [0.09, 0.01, 0.14],
    grid: [0.0, 0.85, 1.0],
    accent: [1.0, 0.2, 0.8],
  },
  {
    name: "Dawn",
    at: 0.25,
    skyTop: [0.06, 0.05, 0.25],
    skyHorizon: [0.95, 0.38, 0.45],
    fog: [0.42, 0.16, 0.3],
    grid: [1.0, 0.45, 0.75],
    accent: [1.0, 0.75, 0.3],
  },
  {
    name: "Day",
    at: 0.5,
    skyTop: [0.02, 0.22, 0.42],
    skyHorizon: [0.45, 0.85, 0.95],
    fog: [0.26, 0.55, 0.66],
    grid: [0.1, 1.0, 0.85],
    accent: [0.2, 0.6, 1.0],
  },
  {
    name: "Dusk",
    at: 0.75,
    skyTop: [0.1, 0.02, 0.2],
    skyHorizon: [0.85, 0.2, 0.55],
    fog: [0.32, 0.06, 0.25],
    grid: [0.75, 0.35, 1.0],
    accent: [1.0, 0.45, 0.2],
  },
];

const KEYS = ["skyTop", "skyHorizon", "fog", "grid", "accent"];

function smooth(t) {
  return t * t * (3 - 2 * t);
}

/** Phase of the cycle in [0, 1) for a time in seconds. */
export function cyclePhase(seconds, period = CYCLE_SECONDS) {
  if (!Number.isFinite(seconds) || !(period > 0)) return 0;
  const p = (seconds / period) % 1;
  return p < 0 ? p + 1 : p;
}

/** Interpolated palette for a phase in [0, 1). */
export function paletteAt(phase) {
  const p = Number.isFinite(phase) ? ((phase % 1) + 1) % 1 : 0;
  let index = KEYFRAMES.length - 1;
  for (let i = 0; i < KEYFRAMES.length; i += 1) if (KEYFRAMES[i].at <= p) index = i;
  const a = KEYFRAMES[index];
  const b = KEYFRAMES[(index + 1) % KEYFRAMES.length];
  const end = b.at > a.at ? b.at : 1;
  const t = smooth((p - a.at) / (end - a.at));
  const out = { name: t < 0.5 ? a.name : b.name };
  for (const key of KEYS) out[key] = a[key].map((v, i) => v + (b[key][i] - v) * t);
  return out;
}
