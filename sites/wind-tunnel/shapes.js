// Things to put in the tunnel, in cells. Every shape gives inside(x, y), its size and its centre.
import { NX, NY } from "./flow.js?v=3d62e41472";

export const MID = NY / 2;
const poly = (points) => (x, y) => {
  let odd = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [[ax, ay], [bx, by]] = [points[i], points[j]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  }
  return odd;
};
const ball = (cx, cy, r) => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;

export const CHORD = 60;
export const RADIUS = 11;
/** A NACA wing with four digits: camber and thickness in parts of the chord. Outline from the nose, over the top and back below. */
export function wing(camber, thick, angle) {
  const [upper, lower] = [[], []];
  for (let i = 0; i <= 60; i += 1) {
    const x = 0.5 * (1 - Math.cos((i / 60) * Math.PI));
    const half = 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    const p = 0.4;
    const line = x < p ? (camber / p ** 2) * (2 * p * x - x * x) : (camber / (1 - p) ** 2) * (1 - 2 * p + 2 * p * x - x * x);
    const slope = Math.atan(x < p ? ((2 * camber) / p ** 2) * (p - x) : ((2 * camber) / (1 - p) ** 2) * (p - x));
    upper.push([x - half * Math.sin(slope), line + half * Math.cos(slope)]);
    lower.push([x + half * Math.sin(slope), line - half * Math.cos(slope)]);
  }
  const a = (-angle * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return [...upper, ...lower.reverse()].map(([x, y]) => [62 + CHORD * (0.25 + (x - 0.25) * c - y * s), MID + CHORD * ((x - 0.25) * s + y * c)]);
}
const shift = (points, dx, dy = 1.5) => points.map(([x, y]) => [x + dx, y + dy]);
const CAR = [[0, 5], [0, 11], [3, 14], [20, 17], [32, 26], [52, 27], [66, 20], [78, 18], [80, 14], [80, 5]];
const TRUCK = [[0, 6], [0, 28], [3, 31], [18, 31], [18, 8], [22, 8], [22, 42], [100, 42], [100, 10], [18, 6]];
const DROP = Array.from({ length: 80 }, (_, i) => {
  const a = (i / 80) * 2 * Math.PI;
  return [50 + 36 * Math.cos(a) + 14, MID + 13 * Math.sin(a) * Math.sin(a / 2) ** 1.4];
});

/** Only drawn: in a flat world wheels would shut the gap under the car, but real air goes past them. */
export const WHEELS = Object.freeze({ car: [70, 121], truck: [60, 84, 138] });
export const SHAPES = Object.freeze(["wing", "ball", "drop", "box", "car", "truck", "own"]);
/** s: { shape, angle, camber, thick, own (Uint8Array of the grid) }. outline and round are for drawing. */
export function makeShape(s) {
  const from = (outline, more = {}) => ({ inside: poly(outline), outline, size: null, ...more });
  switch (s.shape) {
    case "wing": return from(wing(s.camber, s.thick, s.angle), { size: CHORD, centre: [62 + CHORD / 4, MID] });
    case "ball": return { inside: ball(70, MID, RADIUS), round: RADIUS, size: 2 * RADIUS, centre: [70, MID] };
    case "drop": return from(DROP, { centre: [64, MID] });
    case "box": return from([[60, MID - 11], [60, MID + 11], [82, MID + 11], [82, MID - 11]], { size: 22, centre: [71, MID] });
    case "car": return from(shift(CAR, 55), { centre: [95, 17] });
    case "truck": return from(shift(TRUCK, 50), { centre: [100, 26] });
    default: return { inside: (x, y) => s.own[y * NX + x] === 1, size: null, centre: [70, MID] };
  }
}
/** How much of a wing's upper side has air that flows backwards: 0 when the air follows it. */
export function loose(flow) {
  let [all, back] = [0, 0];
  for (let x = 1; x < flow.NX; x += 1) {
    let y = flow.NY - 2;
    while (y > 0 && !flow.solid[y * flow.NX + x]) y -= 1;
    if (y <= 0) continue;
    all += 1;
    if (flow.ux[(y + 2) * flow.NX + x] < 0) back += 1;
  }
  return all ? back / all : 0;
}
/** The height that the wind meets, in cells. */
export function height(flow) {
  let n = 0;
  for (let y = 1; y < flow.NY - 1; y += 1) for (let x = 0; x < flow.NX; x += 1) {
    if (flow.solid[y * flow.NX + x]) {
      n += 1;
      break;
    }
  }
  return n;
}
