// The track plan with switches, signals and trains.
import { H, W } from "./model.js?v=154a25c1bf";

export const INK = Object.freeze({ stage: "#0f1714", sleeper: "#3a4a42", rail: "#93a59b", way: "#eef7f1", off: "#5a6b62", stop: "#ff6a5e", go: "#5fe08f", edge: "#070b09", text: "#ffffff", plate: "#25342c" });
/** Every destination has its own colour and its own letter. */
export const COLOURS = Object.freeze({ A: "#ffb04d", B: "#7cc4ff", C: "#d99bff", O: "#ffe07a", P: "#8ff0d4", Q: "#ff9ebb" });
export const frame = (p) => {
  const s = Math.min(p.w / (W + 1), p.h / (H + 1));
  const [ox, oy] = [(p.w - W * s) / 2, (p.h - H * s) / 2];
  return { s, x: (x) => ox + x * s, y: (y) => oy + y * s, back: (x, y) => [(x - ox) / s, (y - oy) / s] };
};
/** Where the signal of a place stands: beside the track, on the right-hand side of the driver. */
export function post(level, id) {
  const [a, b] = [level.nodes[level.signals[id]], level.nodes[id]];
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [dx, dy] = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
  return { x: b[0] - dy * 1.7, y: b[1] + dx * 1.7, dx, dy };
}
/** What was pointed at, as the id of a switch or a signal. */
export function hit(level, [x, y]) {
  const spots = [...Object.keys(level.switches).map((id) => [id, ...level.nodes[id]]), ...Object.keys(level.signals).map((id) => [id, post(level, id).x, post(level, id).y])];
  const [id, d] = spots.map(([k, a, b]) => [k, Math.hypot(a - x, b - y)]).sort((a, b) => a[1] - b[1])[0] ?? [null, Infinity];
  return d < 2.4 ? id : null;
}
export function drawPlan(p, w, { names, words }) {
  p.clear(INK.stage);
  const { s, x, y } = frame(p);
  const { level } = w;
  const at = (n) => [x(level.nodes[n][0]), y(level.nodes[n][1])];
  const pieces = level.tracks.flatMap((row) => row.split(" ").slice(1).map((n, i) => [row.split(" ")[i], n]));
  for (const [a, b] of pieces) {
    const [[ax, ay], [bx, by]] = [at(a), at(b)];
    const long = Math.hypot(bx - ax, by - ay);
    const [dx, dy] = [(bx - ax) / long, (by - ay) / long];
    for (let d = s * 0.4; d < long; d += s * 0.8) p.path([[ax + dx * d - dy * s * 0.5, ay + dy * d + dx * s * 0.5], [ax + dx * d + dy * s * 0.5, ay + dy * d - dx * s * 0.5]], { stroke: INK.sleeper, width: Math.max(1.5, s * 0.22) });
  }
  for (const [a, b] of pieces) for (const side of [-0.28, 0.28]) {
    const [[ax, ay], [bx, by]] = [at(a), at(b)];
    const long = Math.hypot(bx - ax, by - ay);
    const [nx, ny] = [(-(by - ay) / long) * s * side, ((bx - ax) / long) * s * side];
    p.path([[ax + nx, ay + ny], [bx + nx, by + ny]], { stroke: INK.rail, width: Math.max(1, s * 0.12) });
  }
  const short = (a, b, d) => {
    const [[ax, ay], [bx, by]] = [at(a), at(b)];
    const long = Math.hypot(bx - ax, by - ay);
    return [ax + ((bx - ax) / long) * d, ay + ((by - ay) / long) * d];
  };
  for (const [id, [stem, ...arms]] of Object.entries(level.switches)) {
    const now = arms[w.set[id]];
    p.path([at(id), short(id, arms[1 - w.set[id]], 2 * s)], { stroke: INK.off, width: Math.max(3, s * 0.5), dash: [3, 5] });
    p.path([short(id, stem, 1.6 * s), at(id), short(id, now, 2.6 * s)], { stroke: INK.way, width: Math.max(4, s * 0.55) });
    p.circle(...at(id), Math.max(8, s * 0.85), { fill: INK.plate, stroke: INK.way, width: 2 });
    p.label(names[id], ...at(id), { color: INK.text, size: Math.max(11, s), bold: true });
  }
  for (const id of Object.keys(level.signals)) {
    const q = post(level, id);
    const [px, py] = [x(q.x), y(q.y)];
    const go = w.green[id];
    const r = Math.max(9, s * 0.95);
    p.path([[px, py], [x(level.nodes[id][0]), y(level.nodes[id][1])]], { stroke: INK.off, width: 1.5 });
    p.circle(px, py, r, { fill: INK.edge, stroke: go ? INK.go : INK.stop, width: 3 });
    // A bar for stop and an arrow for go, so that the colour is not needed.
    if (go) p.path([[px + q.dx * r * 0.6, py + q.dy * r * 0.6], [px - q.dx * r * 0.4 - q.dy * r * 0.45, py - q.dy * r * 0.4 + q.dx * r * 0.45], [px - q.dx * r * 0.4 + q.dy * r * 0.45, py - q.dy * r * 0.4 - q.dx * r * 0.45]], { fill: INK.go, close: true });
    else p.path([[px - q.dy * r * 0.5, py + q.dx * r * 0.5], [px + q.dy * r * 0.5, py - q.dx * r * 0.5]], { stroke: INK.stop, width: r * 0.42 });
    p.label(names[id], px - q.dy * r * 1.75, py + q.dx * r * 1.75, { color: INK.text, edge: INK.stage, size: Math.max(11, s * 0.9), bold: true });
  }
  const ends = Object.keys(level.nodes).filter((n) => pieces.filter((e) => e.includes(n)).length === 1);
  for (const id of ends) {
    const out = level.trains.some((t) => t[2] === id);
    const [ex, ey] = at(id);
    const inside = [ex + (ex < p.w / 2 ? 1 : -1) * s * (level.nodes[id][0] % W ? 0 : 1.1), ey - s * 1.7 * (level.nodes[id][1] < H / 2 && level.nodes[id][1] === 0 ? -0.8 : 1)];
    if (out) {
      p.rect(inside[0] - s * 0.95, inside[1] - s * 0.95, s * 1.9, s * 1.9, { fill: COLOURS[id], r: 4 });
      p.label(names[id], ...inside, { color: "#101614", size: Math.max(12, s * 1.3), bold: true });
    } else {
      const next = w.waiting.find((t) => t.from === id);
      // On the driver's left, because the signal stands on the right.
      if (next && level.nodes[id][0] === W) inside[1] = ey + s * 1.7;
      if (next) p.label(`${Math.max(0, Math.ceil(next.time - w.time))} s → ${names[next.to]}`, inside[0], inside[1], { color: COLOURS[next.to], edge: INK.stage, size: Math.max(11, s * 0.85), bold: true });
    }
  }
  for (const t of w.trains) {
    const colour = COLOURS[t.to];
    for (const [i, d] of [2.95, 1.75, 0.55].entries()) {
      const [cx, cy, dx, dy] = w.spot(t, d);
      const [a, b] = [0.52 * s, 0.42 * s];
      const o = [x(cx), y(cy)];
      const c = (u, v) => [o[0] + dx * u - dy * v, o[1] + dy * u + dx * v];
      const nose = i === 2 ? a * 1.25 : a;
      p.path([c(-a, -b), c(a, -b), c(nose, 0), c(a, b), c(-a, b)], { fill: colour, stroke: INK.edge, width: 1.5, close: true });
      if (i === 2) p.label(names[t.to], ...o, { color: "#101614", size: Math.max(10, s * 0.85), bold: true });
    }
    if (t.fast > 1.2) p.label("»", x(w.spot(t, 4.6)[0]), y(w.spot(t, 4.6)[1]), { color: colour, size: s * 1.6, bold: true });
  }
  if (w.crash) for (let i = 0; i < 9; i += 1) p.circle(x(w.crash[0]) + Math.cos(i * 2.4) * s * 0.35 * i ** 0.7, y(w.crash[1]) + Math.sin(i * 2.4) * s * 0.35 * i ** 0.7, s * (1 - i * 0.06), { fill: i % 2 ? "#ff9b3d" : "#fff1c2", alpha: 0.85 });
  if (w.over) p.label(words[w.over], p.w / 2, p.h / 2, { color: INK.text, edge: INK.edge, size: Math.min(32, p.w / 12), bold: true });
}
