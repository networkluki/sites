// Small geometry helpers. Pure.

export const TAU = Math.PI * 2;
export const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
export const lerp = (a, b, t) => a + (b - a) * t;

/** Distance along the ray (ox, oy) + t (dx, dy) to the first edge of a closed polygon, or Infinity. */
export function rayPolygon(ox, oy, dx, dy, poly) {
  let best = Infinity;
  for (let k = 0; k < poly.length; k++) {
    const [ax, ay] = poly[k];
    const [bx, by] = poly[(k + 1) % poly.length];
    const ex = bx - ax;
    const ey = by - ay;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((ax - ox) * ey - (ay - oy) * ex) / den;
    const s = ((ax - ox) * dy - (ay - oy) * dx) / den;
    if (t > 1e-9 && s >= -1e-9 && s <= 1 + 1e-9 && t < best) best = t;
  }
  return best;
}

/** Distance along a ray from a point inside [0, w] x [0, h] to the rectangle's edge. */
export function rayRect(ox, oy, dx, dy, w, h) {
  let best = Infinity;
  if (dx > 1e-12) best = Math.min(best, (w - ox) / dx);
  if (dx < -1e-12) best = Math.min(best, -ox / dx);
  if (dy > 1e-12) best = Math.min(best, (h - oy) / dy);
  if (dy < -1e-12) best = Math.min(best, -oy / dy);
  return best;
}

/** Squared distance from point (px, py) to the segment a-b, and the parameter of the closest point. */
export function segmentDistance(px, py, ax, ay, bx, by) {
  const ex = bx - ax;
  const ey = by - ay;
  const len2 = ex * ex + ey * ey;
  let t = len2 > 0 ? ((px - ax) * ex + (py - ay) * ey) / len2 : 0;
  t = clamp(t, 0, 1);
  const qx = ax + ex * t - px;
  const qy = ay + ey * t - py;
  return { d2: qx * qx + qy * qy, t };
}

/** Intersection of segments a-b and c-d: { t, u } along each, or null. */
export function segmentIntersection(ax, ay, bx, by, cx, cy, dx, dy) {
  const rx = bx - ax;
  const ry = by - ay;
  const sx = dx - cx;
  const sy = dy - cy;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((cx - ax) * sy - (cy - ay) * sx) / den;
  const u = ((cx - ax) * ry - (cy - ay) * rx) / den;
  if (t <= 1e-9 || t >= 1 - 1e-9 || u <= 1e-9 || u >= 1 - 1e-9) return null;
  return { t, u };
}
