// The shadow analogy, as pure geometry: a cube under a lamp casts a 2D shadow on the floor,
// and a tesseract "under a lamp" placed along W casts a 3D shadow into our space.
// Both use the same numbers, so the two pictures line up step for step.

import { cubeEdges, cubeVertices } from "./ncube.js";
import { apply, planeRotation } from "./linalg.js";
import { shadowPoint } from "./projection.js";

export const HALF = 0.7; // half the edge length of the cube and of the tesseract
export const LIFT = 0.9; // height of their centre above the origin, towards the light
export const LIGHT = 4.2; // height of the point light
export const FLOOR = -1; // height of the floor (2D plane) or of "our space" (3D)

/**
 * Cube in 3D with Y as "up" towards the light, turned by `thetaDeg` in the XY plane
 * (the plane that contains the light direction). Its shadow lands on the floor y = FLOOR.
 */
export function cubeShadowScene(thetaDeg) {
  const turn = planeRotation(3, 0, 1, ((Number(thetaDeg) || 0) * Math.PI) / 180);
  const light = [0, LIGHT, 0];
  const solid = cubeVertices(3).map((v) => {
    const [x, y, z] = apply(turn, v.map((c) => c * HALF));
    return [x, y + LIFT, z];
  });
  const shadow = solid.map((p) => shadowPoint(p, light, 1, FLOOR));
  return { light, solid, shadow, edges: cubeEdges(3), lightAxis: 1 };
}

/**
 * Tesseract in 4D with W as "up" towards the light, turned by `thetaDeg` in the XW plane.
 * Its shadow lands in the 3D space w = FLOOR; we drop that constant w to draw it.
 */
export function tesseractShadowScene(thetaDeg) {
  const turn = planeRotation(4, 0, 3, ((Number(thetaDeg) || 0) * Math.PI) / 180);
  const light = [0, 0, 0, LIGHT];
  const solid = cubeVertices(4).map((v) => {
    const [x, y, z, w] = apply(turn, v.map((c) => c * HALF));
    return [x, y, z, w + LIFT];
  });
  const shadow = solid.map((p) => {
    const s = shadowPoint(p, light, 3, FLOOR);
    return s ? s.slice(0, 3) : null;
  });
  return { light, solid, shadow, edges: cubeEdges(4), lightAxis: 3 };
}

function cross(o, a, b) {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

/** Convex hull of 2D points (Andrew's monotone chain), counter-clockwise, no repeats. */
export function convexHull(points) {
  const pts = points
    .filter((p) => p && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .map((p) => [p[0], p[1]])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-12) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i -= 1) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-12) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}
