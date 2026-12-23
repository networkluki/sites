// Turns the plans in plans.js into outlines. Every animal is a list of polygons in metres for an animal
// that is one metre long, with the ground at y = 0, y upwards and the head to the right. The length is
// measured along the middle of the body, from the tip of the tail to the snout, because that is how the
// lengths in the data are measured. Everything on the page is scaled from that one line.
const RAD = Math.PI / 180;
const catmull = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** A smooth open line through points of any dimension, `steps` pieces between two points. */
export function smooth(points, steps = 6) {
  const at = (i) => points[Math.min(points.length - 1, Math.max(0, i))];
  const out = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    for (let s = 0; s < steps; s += 1) out.push(points[i].map((_, k) => catmull(at(i - 1)[k], at(i)[k], at(i + 1)[k], at(i + 2)[k], s / steps)));
  }
  out.push([...points[points.length - 1]]);
  return out;
}

/** A smooth closed outline through the points. */
export function closed(points, steps = 6) {
  const n = points.length;
  const at = (i) => points[((i % n) + n) % n];
  const out = [];
  for (let i = 0; i < n; i += 1) for (let s = 0; s < steps; s += 1) out.push([0, 1].map((k) => catmull(at(i - 1)[k], at(i)[k], at(i + 1)[k], at(i + 2)[k], s / steps)));
  return out;
}

export const lineLength = (line) => line.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), 0);

/** The outline of a tube along [x, y, width] points; the ends are rounded. */
export function tube(points, steps = 6) {
  const line = smooth(points, steps);
  const sides = [[], []];
  line.forEach(([x, y, w], i) => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const r = Math.max(0.05, w) / 2;
    sides[0].push([x - ((b[1] - a[1]) / len) * r, y + ((b[0] - a[0]) / len) * r]);
    sides[1].push([x + ((b[1] - a[1]) / len) * r, y - ((b[0] - a[0]) / len) * r]);
  });
  const cap = (at, from, sign) => {
    const start = Math.atan2(from[1] - at[1], from[0] - at[0]);
    const r = Math.hypot(from[0] - at[0], from[1] - at[1]);
    return Array.from({ length: 8 }, (_, i) => start + (sign * (i + 1) * Math.PI) / 9).map((t) => [at[0] + r * Math.cos(t), at[1] + r * Math.sin(t)]);
  };
  const end = line[line.length - 1];
  return [...sides[0], ...cap(end, sides[0][sides[0].length - 1], -1), ...sides[1].reverse(), ...cap(line[0], sides[1][sides[1].length - 1], -1)];
}

export function ellipse(x, y, rx, ry, n = 28) {
  return Array.from({ length: n }, (_, i) => [x + rx * Math.cos((2 * Math.PI * i) / n), y + ry * Math.sin((2 * Math.PI * i) / n)]);
}

/** Walks from a point: steps of [length, angle in degrees, width]. dir −1 walks towards the tail. */
export function walk([x, y], steps, dir = 1) {
  const out = [];
  for (const [length, angle, width] of steps) {
    x += dir * length * Math.cos(angle * RAD);
    y += length * Math.sin(angle * RAD);
    out.push([x, y, width]);
  }
  return out;
}

/** A place on a smooth line: t from 0 to 1 along it, off in half widths from the middle (1 is the skin). */
export function onLine(line, t, off = 0) {
  const total = lineLength(line);
  let left = Math.min(1, Math.max(0, t)) * total;
  for (let i = 1; i < line.length; i += 1) {
    const [a, b] = [line[i - 1], line[i]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (left <= len || i === line.length - 1) {
      const f = len ? Math.min(1, left / len) : 0;
      const w = a[2] + (b[2] - a[2]) * f;
      const [nx, ny] = len ? [-(b[1] - a[1]) / len, (b[0] - a[0]) / len] : [0, 1];
      return { x: a[0] + (b[0] - a[0]) * f + (nx * off * w) / 2, y: a[1] + (b[1] - a[1]) * f + (ny * off * w) / 2, nx, ny, w };
    }
    left -= len;
  }
  return null;
}

export function bounds(polygons) {
  const box = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
  for (const points of polygons) for (const [x, y] of points) {
    box.left = Math.min(box.left, x);
    box.right = Math.max(box.right, x);
    box.bottom = Math.min(box.bottom, y);
    box.top = Math.max(box.top, y);
  }
  return box;
}

const r4 = (v) => Math.round(v * 1e4) / 1e4;
/** SVG path of a polygon or line; y is turned round, because y points down on a screen. */
export const pathOf = (points, close = true) => points.map(([x, y], i) => `${i ? "L" : "M"}${r4(x)} ${r4(-y)}`).join("") + (close ? "Z" : "");
