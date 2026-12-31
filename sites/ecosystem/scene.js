// The forest from above, and one line for every kind of life.
import { H, summer, W, wet, YEAR } from "./model.js?v=df09eb2d81";

export const INK = Object.freeze({ stage: "#15200f", soil: [92, 74, 48], grass: [112, 158, 62], woods: [28, 84, 44], snow: [226, 234, 238], water: "#2f6f94", ice: "#a9c9d8", edge: "#0a1006", text: "#ffffff", dim: "#bcc8ab", grid: "#33422a", tree: "#1d5a30", trunk: "#4b3621", mark: "#ffd75e" });
/** Every kind has its own colour and, on the map, its own shape. */
export const COLOURS = Object.freeze({ grass: "#a5d65a", trees: "#5fc27e", hare: "#f1e3c6", deer: "#e0a368", fox: "#ff8a3d", wolf: "#a9c4ea" });
export const frame = (p) => {
  const s = Math.min(p.w / W, p.h / H);
  const [ox, oy] = [(p.w - W * s) / 2, (p.h - H * s) / 2];
  return { s, x: (x) => ox + x * s, y: (y) => oy + y * s, back: (x, y) => [(x - ox) / s, (y - oy) / s] };
};
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (c) => `rgb(${c.map((v) => Math.round(v)).join(" ")})`;

/** An animal seen from the side, r wide. Hares have ears, deer antlers, foxes a thick tail and wolves a long back. */
export function animal(p, kind, x, y, r, left = false) {
  const m = left ? -1 : 1;
  const at = (list) => list.map(([a, b]) => [x + a * r * m, y + b * r]);
  const ink = { fill: COLOURS[kind], stroke: INK.edge, width: Math.max(0.6, r * 0.12), close: true };
  if (kind === "hare") {
    p.path(at([[0.35, -0.3], [0.2, -1.1], [0.45, -1.1], [0.6, -0.35]]), ink);
    p.circle(x, y, r * 0.55, { fill: ink.fill, stroke: INK.edge, width: ink.width });
    p.circle(x + 0.5 * r * m, y - 0.25 * r, r * 0.32, { fill: ink.fill });
  } else if (kind === "deer") {
    p.path(at([[-0.8, -0.35], [0.45, -0.35], [0.75, -0.95], [1.1, -0.75], [0.8, 0.15], [0.55, 0.9], [0.35, 0.9], [0.35, 0.25], [-0.5, 0.25], [-0.6, 0.9], [-0.8, 0.9]]), ink);
    p.path(at([[0.8, -0.95], [0.65, -1.5]]), { stroke: ink.fill, width: Math.max(1, r * 0.16) });
    p.path(at([[0.95, -0.9], [1.1, -1.45]]), { stroke: ink.fill, width: Math.max(1, r * 0.16) });
  } else {
    const thick = kind === "fox" ? 0.42 : 0.24;
    p.path(at([[-0.75, -0.15], [-1.5, -0.05 - thick / 2], [-1.7, 0.2], [-1.4, 0.05 + thick], [-0.7, 0.15]]), ink);
    p.path(at([[-0.8, -0.3], [0.45, -0.35], [0.6, -0.85], [0.8, -0.6], [1.3, -0.25], [0.7, 0.05], [0.6, 0.7], [0.4, 0.7], [0.35, 0.2], [-0.5, 0.2], [-0.55, 0.7], [-0.78, 0.7]]), ink);
  }
}
/** part: how much of the week has passed, so that the animals glide between their places. */
export function drawForest(p, f, { part = 1, season = "" }) {
  p.clear(INK.stage);
  const { s, x, y } = frame(p);
  const white = Math.max(0, 1 - summer(f.week) / 0.22) * 0.75;
  const sprout = [];
  for (let v = 0; v < H; v += 1) for (let u = 0; u < W; u += 1) {
    const i = v * W + u;
    if (wet(u + 0.5, v + 0.5)) {
      p.rect(x(u), y(v), s + 0.6, s + 0.6, { fill: white > 0.3 ? INK.ice : INK.water });
      continue;
    }
    const ground = mix(mix(INK.soil, INK.grass, Math.min(1, f.grass[i] * 1.4)), INK.woods, f.trees[i] * 0.75);
    p.rect(x(u), y(v), s + 0.6, s + 0.6, { fill: rgb(mix(ground, INK.snow, white * (1 - f.trees[i] * 0.45))) });
    if ((u * 7 + v * 13) % 3 === 0 && f.trees[i] > 0.12) sprout.push([u + 0.5 + (((u * 31 + v * 17) % 10) - 5) * 0.05, v + 0.5, f.trees[i]]);
  }
  for (const [u, v, t] of sprout) {
    const r = s * (0.35 + 1.1 * t);
    p.path([[x(u), y(v) - r * 1.3], [x(u) + r * 0.55, y(v) + r * 0.3], [x(u) - r * 0.55, y(v) + r * 0.3]], { fill: INK.tree, stroke: INK.edge, width: 0.5, close: true });
  }
  const size = { hare: 0.55, deer: 0.7, fox: 0.7, wolf: 0.95 };
  for (const kind of ["hare", "deer", "fox", "wolf"]) for (const a of f.animals) if (a.kind === kind) {
    const [u, v] = [a.px + (a.x - a.px) * part, a.py + (a.y - a.py) * part];
    animal(p, kind, x(u), y(v), Math.max(3.2, s * size[kind]), a.x < a.px);
  }
  p.label(season, 10, 16, { align: "left", color: INK.text, edge: INK.edge, size: 14, bold: true });
}
/** One row for each kind, with its own scale. cut: the week when something was taken away. */
export function drawLines(p, f, { names, text, cut = null, gone = "", from = 0 }) {
  p.clear(INK.stage);
  const keys = Object.keys(COLOURS);
  const log = f.log;
  const row = p.h / keys.length;
  const [x0, x1] = [Math.min(104, p.w * 0.3), p.w - 10];
  const [a, b] = [from, Math.max(from + 6 * YEAR, log.at(-1)[0])];
  const x = (w) => x0 + ((w - a) / (b - a)) * (x1 - x0);
  for (let year = Math.ceil(a / YEAR); year * YEAR <= b; year += (b - a) / YEAR > 30 ? 10 : 2) p.path([[x(year * YEAR), 0], [x(year * YEAR), p.h]], { stroke: INK.grid, width: 1 });
  for (const [i, key] of keys.entries()) {
    const base = (i + 1) * row - 4;
    const top = Math.max({ grass: 100, trees: 100, hare: 200, deer: 100, fox: 20, wolf: 20 }[key], ...log.map(([, n]) => n[key]));
    const y = (n) => base - (n / top) * (row - 10);
    const line = log.filter(([w]) => w >= a).map(([w, n]) => [x(w), y(n[key])]);
    if (line.length > 1) {
      p.path([[line[0][0], base], ...line, [line.at(-1)[0], base]], { fill: COLOURS[key], alpha: 0.28, close: true });
      p.path(line, { stroke: COLOURS[key], width: 2 });
    }
    p.path([[0, base + 2], [p.w, base + 2]], { stroke: INK.grid, width: 1 });
    p.label(names[key], 8, base - row / 2 - 5, { align: "left", color: COLOURS[key], size: 13, bold: true });
    p.label(text(key, log.at(-1)[1][key]), 8, base - row / 2 + 12, { align: "left", color: INK.text, size: 13 });
  }
  if (cut !== null && cut >= a && cut <= b) {
    p.path([[x(cut), 0], [x(cut), p.h]], { stroke: INK.mark, width: 2, dash: [5, 4] });
    p.label(gone, Math.min(x(cut) + 6, p.w - 90), 12, { align: "left", color: INK.mark, edge: INK.edge, size: 12, bold: true });
  }
}
