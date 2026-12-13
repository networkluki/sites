// Projections from n dimensions down to the 2D screen. No DOM access.
//
// Perspective: a point light (or eye) sits on the last axis at distance d from the origin;
// each point is pushed along the ray from the light onto the hyperplane "last axis = 0".
// Points nearer the light come out bigger, which is why the far copy of a tesseract looks
// like a small cube inside a big one. Parallel: simply drop the last coordinate.

export const MIN_DEPTH = 0.05;

/** Central projection from (0, …, 0, d) onto the hyperplane last = 0; drops one coordinate. */
export function perspectiveDrop(point, distance) {
  if (point.length === 0) return [];
  const last = point[point.length - 1];
  const depth = Math.max(distance - last, MIN_DEPTH * distance);
  const f = distance / depth;
  return point.slice(0, -1).map((x) => x * f);
}

export function parallelDrop(point) {
  return point.slice(0, -1);
}

/** Projects (or pads with zeros) a point to exactly `target` coordinates. */
export function projectDown(point, target, mode = "perspective", distance = 4) {
  let p = point.slice();
  while (p.length > target) p = mode === "parallel" ? parallelDrop(p) : perspectiveDrop(p, distance);
  while (p.length < target) p.push(0);
  return p;
}

/** Turns a 3D point about the Y axis (yaw, like a turntable) and then about X (pitch). */
export function tilt3([x, y, z], pitch, yaw) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  return [x1, y * cp - z1 * sp, y * sp + z1 * cp];
}

/**
 * 3D → screen with a pinhole camera at z = camera looking towards −z. Screen y grows
 * downwards, so world +y points up. Returns the pixel position and a depth (bigger = nearer).
 */
export function toScreen([x, y, z], { cx, cy, scale, camera }) {
  const f = camera / Math.max(camera - z, MIN_DEPTH * camera);
  return { x: cx + x * scale * f, y: cy - y * scale * f, depth: z };
}

/**
 * Shadow of `point` cast by a point light onto the hyperplane where coordinate `axis`
 * equals `level`. Returns null when the point is not strictly between light and plane side.
 */
export function shadowPoint(point, light, axis, level) {
  const la = light[axis];
  const pa = point[axis];
  if (!(la > level) || !(pa < la)) return null;
  const t = (la - level) / (la - pa);
  return point.map((p, k) => light[k] + (p - light[k]) * t);
}
