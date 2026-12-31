// The valley, the bridge, the forces in it and the truck.
import { CELL, fixed, key, MARGIN, TRUCK } from "./model.js?v=c14febd510";

export const INK = Object.freeze({
  sky: "#0f1c26", far: "#1b3140", land: "#33473c", soil: "#22322b", water: "#1f5a77", text: "#eef6fa", edge: "#0a141b",
  pull: "#5cb8ff", push: "#ff9d4d", rest: "#9aabb5", over: "#ff5a5a", dot: "#6f8794", held: "#ffffff", road: "#4c5a64", truck: "#f3c94b", cab: "#e0574f",
});
/** From metres to pixels. */
export function frame(p, level) {
  const side = p.w < 520 ? 3 : MARGIN;
  const wide = level.span * CELL + 2 * side;
  const [low, high] = [(level.rows[0] - 1.6) * CELL, Math.max(level.rows[1] + 0.7, 1.6) * CELL];
  const k = Math.min(p.w / wide, p.h / (high - low));
  const left = (p.w - level.span * CELL * k) / 2;
  const top = (p.h - (high - low) * k) / 2 + high * k;
  return { k, x: (m) => left + m * k, y: (m) => top - m * k, at: (x, y) => [(x - left) / k / CELL, (top - y) / k / CELL] };
}
const mix = (a, b, t) => `#${[1, 3, 5].map((i) => {
  const [p, q] = [parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16)];
  return Math.round(p + (q - p) * t).toString(16).padStart(2, "0");
}).join("")}`;
export const tint = (force, use) => (use > 1 ? INK.over : mix(INK.rest, force >= 0 ? INK.pull : INK.push, Math.min(1, 0.12 + use * 1.1)));

function land(p, f, level, t) {
  p.clear(INK.sky);
  const ridge = [[0, p.h]];
  for (let i = 0; i <= 30; i += 1) ridge.push([(i / 30) * p.w, f.y(2 + 3 * Math.sin(i * 0.7) + 2 * Math.sin(i * 1.7))]);
  p.path([...ridge, [p.w, p.h]], { fill: INK.far, close: true });
  const bottom = (level.rows[0] - 1.4) * CELL;
  const end = level.span * CELL;
  p.rect(f.x(-1), f.y(bottom + 2.6), (end + 2) * f.k, p.h, { fill: INK.water });
  for (let i = 0; i < 9; i += 1) {
    const x = ((i / 9 + t * 0.02) % 1) * end;
    p.path([[f.x(x), f.y(bottom + 1.8 - (i % 3) * 0.6)], [f.x(x + 1.6), f.y(bottom + 1.8 - (i % 3) * 0.6)]], { stroke: "#7fc3de", width: 1.5, alpha: 0.5 });
  }
  p.rect(-2, f.y(0), f.x(0) + 2, p.h, { fill: INK.soil });
  p.rect(f.x(end), f.y(0), p.w, p.h, { fill: INK.soil });
  p.rect(-2, f.y(0) - 2, f.x(0) + 2, 7, { fill: INK.land });
  p.rect(f.x(end), f.y(0) - 2, p.w, 7, { fill: INK.land });
  if (level.id === "ships") {
    const x = ((t * 0.03) % 1.4 - 0.2) * end;
    p.path([[f.x(x - 3), f.y(bottom + 3.6)], [f.x(x + 3), f.y(bottom + 3.6)], [f.x(x + 2.2), f.y(bottom + 2.2)], [f.x(x - 2.6), f.y(bottom + 2.2)]], { fill: "#b9c6ce", close: true });
    p.rect(f.x(x - 1), f.y(bottom + 4.8), 2 * f.k, 1.2 * f.k, { fill: "#e5edf1" });
  }
  // Towers on the banks where there is a support above the road.
  for (const x of [0, level.span]) {
    const top = Math.max(0, ...level.supports.filter((s) => s[0] === x).map((s) => s[1]));
    if (top) p.rect(f.x(x * CELL) - 0.45 * f.k, f.y(top * CELL), 0.9 * f.k, top * CELL * f.k, { fill: "#63737d", stroke: INK.edge });
  }
}
function drawTruck(p, f, rear, front, tons) {
  const { g, w } = p;
  const [x, y] = [f.x(rear.x), f.y(rear.y)];
  if (x > w + 80) return;
  g.save();
  g.translate(x, y);
  g.rotate(-Math.atan2(front.y - rear.y, front.x - rear.x));
  const k = f.k;
  p.rect(-1.4 * k, -3.2 * k, 5.6 * k, 2.4 * k, { fill: INK.truck, stroke: INK.edge, r: 2 });
  p.rect(4.4 * k, -2.7 * k, 2.4 * k, 1.9 * k, { fill: INK.cab, stroke: INK.edge, r: 3 });
  p.rect(5.6 * k, -2.4 * k, 0.9 * k, 0.8 * k, { fill: "#cfe9f5", r: 1 });
  for (const at of [0, TRUCK.length]) {
    p.circle(at * k, -0.55 * k, 0.55 * k, { fill: "#1b2329", stroke: "#c9d3d9", width: 1.5 });
  }
  if (k > 8) {
    g.font = `600 ${Math.min(14, k * 1.3)}px "Space Grotesk", system-ui, sans-serif`;
    g.fillStyle = "#2b2203";
    g.textAlign = "center";
    g.fillText(tons, 1.4 * k, -1.6 * k);
  }
  g.restore();
}
/** view: { level, result, fall, x, tons, grid, cursor, from, bend, marks, broken, time } */
export function drawBridge(p, view, w) {
  const { level, result, fall, x } = view;
  const f = frame(p, level);
  land(p, f, level, view.time);
  const held = fixed(level);
  if (view.grid) {
    for (let i = 0; i <= level.span; i += 1) for (let j = level.rows[0]; j <= level.rows[1]; j += 1) p.circle(f.x(i * CELL), f.y(j * CELL), 2.6, { fill: INK.dot });
  }
  const place = (q) => {
    const [dx, dy] = result.move.get(key(q)) ?? [0, 0];
    return [f.x(q[0] * CELL + dx * view.bend), f.y(q[1] * CELL + dy * view.bend)];
  };
  const thick = { wood: 6, steel: 5, cable: 2.5, deck: 5 };
  const scale = Math.max(0.6, Math.min(1.3, f.k / 14));
  if (fall) {
    const first = view.broken[0];
    if (first) p.path([first.a, first.b].map(([i, j]) => [f.x(i * CELL), f.y(j * CELL)]), { stroke: INK.over, width: 4, dash: [4, 9] });
    for (const l of fall.links) p.path([[f.x(l.a.x), f.y(l.a.y)], [f.x(l.b.x), f.y(l.b.y)]], { stroke: l.kind === "deck" ? INK.road : INK.rest, width: thick[l.kind] * scale + (l.kind === "deck" ? 3 : 0) });
    for (const n of fall.nodes) p.circle(f.x(n.x), f.y(n.y), 3.5 * scale, { fill: n.held ? INK.held : INK.rest });
    if (fall.truck) drawTruck(p, f, fall.truck.rear, fall.truck.front, w.tons.replace("{n}", view.tons));
  } else {
    for (const m of result.bars) {
      const [a, b] = [place(m.a), place(m.b)];
      const colour = result.stable ? tint(m.force, m.use) : INK.rest;
      if (m.kind === "deck") p.path([a, b], { stroke: INK.road, width: 10 * scale });
      else p.path([a, b], { stroke: INK.edge, width: thick[m.kind] * scale + 3 });
      p.path([a, b], { stroke: colour, width: (m.kind === "deck" ? 4 : thick[m.kind]) * scale, dash: m.slack ? [5, 7] : [] });
      if (m.kind === "wood" && f.k > 9) p.path([a, b], { stroke: "#5d3b16", width: 1.2, alpha: 0.7 });
    }
    const seen = new Set();
    for (const m of result.bars) for (const q of [m.a, m.b]) {
      if (seen.has(key(q))) continue;
      seen.add(key(q));
      const [cx, cy] = place(q);
      p.circle(cx, cy, 4 * scale, { fill: INK.edge, stroke: INK.text, width: 1.5 });
    }
    if (x !== null) {
      const on = (at) => {
        const c = Math.floor(at / CELL);
        const [l, r] = [[c, 0], [c + 1, 0]].map((q) => (result.move.get(key(q)) ?? [0, 0])[1]);
        return (l + (r - l) * (at / CELL - c)) * view.bend;
      };
      drawTruck(p, f, { x: x - TRUCK.length, y: on(x - TRUCK.length) }, { x, y: on(x) }, w.tons.replace("{n}", view.tons));
    }
    if (view.marks) {
      const most = result.bars.filter((m) => m.use > 0.05).sort((a, b) => b.use - a.use).slice(0, p.w < 520 ? 3 : 5);
      const taken = [];
      for (const m of most) {
        const [a, b] = [place(m.a), place(m.b)];
        const [cx, cy] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (taken.some(([u, v]) => Math.abs(u - cx) < 44 && Math.abs(v - cy) < 18)) continue;
        taken.push([cx, cy]);
        p.label(`${Math.round(m.use * 100)} %`, cx, cy + 4, { color: INK.text, edge: INK.edge, size: p.font - 1, bold: m.use > 0.8 });
      }
    }
  }
  for (const id of held) {
    const [i, j] = id.split(",").map(Number);
    const [cx, cy] = [f.x(i * CELL), f.y(j * CELL)];
    p.path([[cx, cy + 2], [cx - 8 * scale, cy + 14 * scale], [cx + 8 * scale, cy + 14 * scale]], { fill: INK.held, stroke: INK.edge, width: 1.5, close: true });
  }
  if (view.from) {
    const [cx, cy] = [f.x(view.from[0] * CELL), f.y(view.from[1] * CELL)];
    p.circle(cx, cy, 11, { stroke: INK.truck, width: 3 });
    if (view.to) p.path([[cx, cy], view.to], { stroke: INK.truck, width: 3, dash: [6, 6] });
  }
  if (view.cursor) p.rect(f.x(view.cursor[0] * CELL) - 13, f.y(view.cursor[1] * CELL) - 13, 26, 26, { stroke: INK.text, width: 2, r: 5 });
  return f;
}
/** Which bar the point (in grid units) hits, or -1. */
export function hit(bars, [x, y], reach) {
  let best = -1;
  let close = reach;
  bars.forEach((m, i) => {
    const [dx, dy] = [m.b[0] - m.a[0], m.b[1] - m.a[1]];
    const s = Math.max(0, Math.min(1, ((x - m.a[0]) * dx + (y - m.a[1]) * dy) / (dx * dx + dy * dy)));
    const d = Math.hypot(x - m.a[0] - dx * s, y - m.a[1] - dy * s);
    if (d < close) [best, close] = [i, d];
  });
  return best;
}
