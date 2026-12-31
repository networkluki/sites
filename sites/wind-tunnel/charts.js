// Two small charts: the forces over time and the lift of a wing at every angle that has been measured.
import { svg } from "./dom.js?v=3d62e41472";

const [W, H] = [420, 190];
const pad = { l: 34, r: 8, t: 12, b: 26 };
const clear = (el, label) => {
  el.setAttribute("aria-label", label);
  el.replaceChildren();
};
const grid = (el, ys, y, names) => ys.forEach((v) => el.append(
  svg("line", { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), class: v === 0 ? "axis" : "grid" }),
  svg("text", { x: pad.l - 6, y: y(v) + 4, "text-anchor": "end" }, names(v)),
));
export const chart = (id) => svg("svg", { id, viewBox: `0 0 ${W} ${H}`, role: "img", class: "chart" });

/** history: [[lift, drag], …], oldest first. */
export function drawTime(el, history, label, num) {
  clear(el, label);
  const values = history.flat();
  const [low, high] = [Math.min(0, Math.floor(Math.min(...values, 0) * 2) / 2), Math.max(1, Math.ceil(Math.max(...values, 0) * 2) / 2)];
  const y = (v) => pad.t + ((high - v) / (high - low)) * (H - pad.t - pad.b);
  const x = (i) => pad.l + (i / 399) * (W - pad.l - pad.r);
  grid(el, [low, 0, (low + high) / 2, high].filter((v, i, a) => a.indexOf(v) === i), y, (v) => num(v, 1));
  for (const [i, name] of [[1, "drag"], [0, "lift"]]) el.append(svg("polyline", { points: history.map((h, j) => `${x(j).toFixed(1)},${y(Math.max(low, Math.min(high, h[i]))).toFixed(1)}`).join(" "), class: name }));
}
/** points: Map angle → lift; real: [[angle, lift], …] or null. */
export function drawCurve(el, points, real, now, label, num) {
  clear(el, label);
  const x = (a) => pad.l + ((a + 5) / 26) * (W - pad.l - pad.r);
  const y = (v) => pad.t + ((1.8 - v) / 2.6) * (H - pad.t - pad.b);
  grid(el, [-0.5, 0, 0.5, 1, 1.5], y, (v) => num(v, 1));
  for (const a of [0, 5, 10, 15, 20]) el.append(svg("text", { x: x(a), y: H - 8, "text-anchor": "middle" }, `${a}°`));
  if (real) el.append(svg("polyline", { points: real.map(([a, v]) => `${x(a)},${y(v)}`).join(" "), class: "real" }));
  const sorted = [...points].sort((a, b) => a[0] - b[0]);
  el.append(svg("polyline", { points: sorted.map(([a, v]) => `${x(a)},${y(v)}`).join(" "), class: "lift" }));
  for (const [a, v] of sorted) el.append(svg("circle", { cx: x(a), cy: y(v), r: a === now ? 6 : 4, class: "dot" }));
}
