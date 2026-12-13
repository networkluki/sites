// Builds the geometry of one animation frame: n-cube → jump offsets → rotation → 3D.
// Pure: no DOM, no canvas. The renderer only turns the result into pixels.

import { cubeEdges, cubeVertices, squareFaces } from "./ncube.js";
import { apply, planesFor, rotationMatrix } from "./linalg.js";
import { projectDown, tilt3 } from "./projection.js";

/** Fraction of a jump spent sliding the old shape back before the copy is dragged out. */
export const SHIFT_PHASE = 0.3;
/** Distance of the light/eye on the last axis for each perspective step (5D→4D, 4D→3D). */
export const LIGHT_DISTANCE = 4;
/** The fixed "look from slightly above and to the side" tilt used once there is depth. */
export const PITCH = 0.36;
export const YAW = 0.62;
export const CAMERA = 7;

export function clamp01(t) {
  return Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0;
}

export function smoothstep(t) {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

/**
 * Where the two copies sit on the new axis at jump progress t ∈ [0, 1]. First the old shape
 * slides back to −1 (both copies together), then the copy is dragged out to +1, leaving the
 * new edges behind as trails.
 */
export function extrusionOffsets(t) {
  const shift = smoothstep(t / SHIFT_PHASE);
  const drag = smoothstep((t - SHIFT_PHASE) / (1 - SHIFT_PHASE));
  return { original: 0 - shift, copy: 2 * drag - shift };
}

/** How much of the 3D tilt is applied at a continuous dimension level (0 up to 2, 1 from 3). */
export function tiltAmount(level) {
  return smoothstep(level - 2);
}

/** Radius the projected shape needs, per dimension, so a fixed zoom keeps it on screen. */
const FIT_RADIUS = {
  perspective: [1, 1.12, 1.48, 2.0, 2.55, 3.15],
  parallel: [1, 1.12, 1.48, 1.95, 2.25, 2.5],
};

export function fitRadius(level, projection = "perspective") {
  const table = FIT_RADIUS[projection] ?? FIT_RADIUS.perspective;
  const l = Math.min(Math.max(Number.isFinite(level) ? level : 0, 0), table.length - 1);
  const lo = Math.floor(l);
  const hi = Math.min(lo + 1, table.length - 1);
  return table[lo] + (table[hi] - table[lo]) * (l - lo);
}

/**
 * One frame of the shape with `dim` coordinates. `t` < 1 means the jump into `dim` is still
 * in progress along the last axis. Angles are in degrees per plane, e.g. { XW: 30 }.
 * Returns 3D points, edges (with their axis and whether they are new trails) and squares.
 */
export function buildFrame({ dim, t = 1, anglesDeg = {}, projection = "perspective", faces = false }) {
  const progress = clamp01(t);
  const last = dim - 1;
  const { original, copy } = extrusionOffsets(progress);
  const unwind = smoothstep((progress - SHIFT_PHASE) / (1 - SHIFT_PHASE));
  const radians = {};
  for (const { key, i, j } of planesFor(dim)) {
    const deg = Number(anglesDeg[key]) || 0;
    const scaled = i === last || j === last ? deg * unwind : deg;
    radians[key] = (scaled * Math.PI) / 180;
  }
  const rotation = rotationMatrix(dim, radians);
  const level = dim === 0 ? 0 : last + progress;
  const tilt = tiltAmount(level);
  const points = cubeVertices(dim).map((v, index) => {
    const p = v.slice();
    if (dim > 0) p[last] = (index >> last) & 1 ? copy : original;
    const turned = dim > 0 ? apply(rotation, p) : p;
    const p3 = projectDown(turned, 3, projection, LIGHT_DISTANCE);
    return tilt3(p3, PITCH * tilt, YAW * tilt);
  });
  const edges = cubeEdges(dim).map((e) => ({ ...e, fresh: e.axis === last && progress < 1 }));
  return {
    dim,
    level,
    t: progress,
    points,
    edges,
    squares: faces ? squareFaces(dim) : [],
  };
}
