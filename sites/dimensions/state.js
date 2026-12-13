// Pure state helpers: hash deep links, stored preferences, angles and spin speeds.

import { MAX_DIM } from "./ncube.js";
import { planesFor } from "./linalg.js";

export const PREFS_KEY = "sites.dimensions.prefs.v1";
export const PROJECTIONS = ["perspective", "parallel"];
export const DEFAULT_PREFS = Object.freeze({ projection: "perspective", faces: false, vertices: true });
const MAX_PREFS_LENGTH = 1000;

/** "#d=4" → 4. Anything else (other text, other numbers, extra characters) → null. */
export function parseHash(hash) {
  if (typeof hash !== "string" || hash.length > 8) return null;
  const match = /^#d=([0-9])$/.exec(hash);
  if (!match) return null;
  const d = Number(match[1]);
  return d <= MAX_DIM ? d : null;
}

export function formatHash(d) {
  return `#d=${d}`;
}

/** Reads stored preferences; unknown keys and wrong types fall back to the defaults. */
export function parsePrefs(raw) {
  if (raw === null || raw === undefined) return { prefs: { ...DEFAULT_PREFS }, error: null };
  if (typeof raw !== "string" || raw.length > MAX_PREFS_LENGTH) return { prefs: { ...DEFAULT_PREFS }, error: "too long" };
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { prefs: { ...DEFAULT_PREFS }, error: "not valid JSON" };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return { prefs: { ...DEFAULT_PREFS }, error: "not an object" };
  const prefs = { ...DEFAULT_PREFS };
  let error = null;
  if (PROJECTIONS.includes(data.projection)) prefs.projection = data.projection;
  else if ("projection" in data) error = "unknown projection";
  for (const key of ["faces", "vertices"]) {
    if (typeof data[key] === "boolean") prefs[key] = data[key];
    else if (key in data) error = `${key} is not true/false`;
  }
  return { prefs, error };
}

export function serializePrefs(prefs) {
  const { prefs: clean } = parsePrefs(JSON.stringify(prefs ?? {}));
  return JSON.stringify(clean);
}

/** Wraps degrees into (−180, 180]. */
export function normalizeDegrees(deg) {
  if (!Number.isFinite(deg)) return 0;
  let a = deg % 360;
  if (a <= -180) a += 360;
  if (a > 180) a -= 360;
  return Object.is(a, -0) ? 0 : a;
}

/** Degrees per second for each plane while the rotation plays, per dimension. */
export const SPIN = Object.freeze({
  0: {},
  1: {},
  2: { XY: 24 },
  3: { XZ: 26, YZ: 11 },
  4: { XW: 24, ZW: 13, XY: 5 },
  5: { XW: 20, YV: 15, ZW: 8, XZ: 5 },
});

/** Advances the angles (degrees) of the planes that spin in dimension `dim` by `dtSeconds`. */
export function spinAngles(angles, dim, dtSeconds) {
  const next = { ...angles };
  const dt = Number.isFinite(dtSeconds) ? Math.min(Math.max(dtSeconds, 0), 0.1) : 0;
  for (const [key, speed] of Object.entries(SPIN[dim] ?? {})) {
    next[key] = normalizeDegrees((Number(next[key]) || 0) + speed * dt);
  }
  return next;
}

/** Keeps only the planes that exist in `dim` dimensions; the others go back to 0. */
export function clampAngles(angles, dim) {
  const keep = new Set(planesFor(dim).map((p) => p.key));
  const out = {};
  for (const [key, value] of Object.entries(angles)) {
    if (keep.has(key) && Number.isFinite(value) && value !== 0) out[key] = normalizeDegrees(value);
  }
  return out;
}

/** Adjacent steps from one dimension to another, e.g. 1 → 4 gives 1→2, 2→3, 3→4. */
export function planSteps(from, to) {
  const steps = [];
  const dir = to > from ? 1 : -1;
  for (let d = from; d !== to; d += dir) steps.push({ from: d, to: d + dir });
  return steps;
}

/** Seconds per step: one step is slow enough to follow, a long chain moves faster. */
export function stepSeconds(stepCount) {
  if (stepCount <= 1) return 1.8;
  if (stepCount === 2) return 1.3;
  return 0.95;
}
