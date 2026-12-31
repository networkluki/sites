// The picture: Sweden with its four areas and three crossings, and the frequency over time.
import { AREAS, F0, islands, mainIsland, SHED } from "./model.js?v=f7d35752ae";
import { OUTLINE } from "./outline.js?v=f7d35752ae";

export const INK = Object.freeze({
  bg: "#070b13", land: "#1a2740", dark: "#0c111b", edge: "#5d7296", text: "#edf2fa", dim: "#a9b6cb", grid: "#26334a",
  ok: "#6fdc9c", warn: "#ffb45c", bad: "#ff8f86", lamp: "#ffe27a", flow: "#6fb1ff", band: "#1d4a36",
});
const CENTRE = [[20.3, 66.7], [16, 63.5], [15.4, 59.35], [14.2, 56.45]];
const BORDER = [[[13.5, 65.7], [22.5, 64.4]], [[11, 61.3], [18.5, 60.8]], [[11.5, 57.05], [17.6, 57.15]]];
const TOWNS = [
  [[67.86, 20.23], [65.58, 22.15], [66.61, 19.83]], [[63.83, 20.26], [63.18, 14.64], [62.39, 17.31]],
  [[59.33, 18.07], [57.71, 11.97], [59.27, 15.21], [58.41, 15.62], [57.78, 14.16], [59.38, 13.5], [60.67, 17.14], [57.63, 18.29], [59.61, 16.55], [58.59, 16.18]],
  [[55.6, 13], [56.88, 14.81], [56.66, 16.36], [56.05, 12.69], [56.16, 15.59], [56.67, 12.86]],
];
const COS = Math.cos((62.2 * Math.PI) / 180);

export function layout(p) {
  const wide = p.w > 560;
  const box = wide ? { x: 10, y: 10, w: p.w * 0.44, h: p.h - 20 } : { x: 6, y: p.h * 0.36, w: p.w - 12, h: p.h * 0.64 - 6 };
  const plot = wide ? { x: p.w * 0.5, y: 60, w: p.w * 0.5 - 20, h: p.h - 100 } : { x: 44, y: 34, w: p.w - 56, h: p.h * 0.36 - 58 };
  const scale = Math.min(box.h / 14.1, box.w / (wide ? 9.6 : 11.5));
  const left = box.x + (wide ? 0.2 : 0.8) * scale;
  const top = box.y + (box.h - 14 * scale) / 2;
  return { wide, box, plot, scale, at: ([lon, lat]) => [left + (lon - 10.9) * COS * scale, top + (69.15 - lat) * scale] };
}
const pairs = (flat) => Array.from({ length: flat.length / 2 }, (_, i) => [flat[2 * i], flat[2 * i + 1]]);
const tone = (f) => (Math.abs(f - F0) <= 0.1 ? INK.ok : Math.abs(f - F0) <= 0.5 ? INK.warn : INK.bad);

function map(p, l, grid, t, clock) {
  const { g } = p;
  const rings = OUTLINE.map((r) => pairs(r).map(l.at));
  const edges = [[[9, 70], [26, 70]], ...BORDER, [[9, 54.8], [26, 54.8]]];
  g.save();
  g.beginPath();
  for (const ring of rings) {
    ring.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
  }
  g.clip();
  AREAS.forEach((_, i) => {
    const s = grid.areas[i];
    const [a, b] = [edges[i], edges[i + 1]];
    // Stretch the borders past the coast so that nothing is left out.
    const far = ([[x0, y0], [x1, y1]]) => [[9, y0 + ((9 - x0) * (y1 - y0)) / (x1 - x0)], [26, y0 + ((26 - x0) * (y1 - y0)) / (x1 - x0)]];
    const [[p1, p2], [p3, p4]] = [far(a), far(b)];
    p.path([p1, p2, p4, p3].map(l.at), { fill: s.alive ? INK.land : INK.dark, close: true });
  });
  for (const b of BORDER) p.path(b.map(l.at), { stroke: INK.edge, width: 1.2, dash: [5, 5] });
  g.restore();
  for (const ring of rings) p.path(ring, { stroke: INK.edge, width: 1.2, close: true });
  TOWNS.forEach((towns, i) => {
    const s = grid.areas[i];
    const lit = s.alive ? s.back * (1 - s.shed * 0.12) : 0;
    towns.forEach(([lat, lon], n) => {
      const [x, y] = l.at([lon, lat]);
      const on = (n + 0.5) / towns.length <= lit;
      if (on) p.circle(x, y, 7, { fill: INK.lamp, alpha: 0.22 });
      p.circle(x, y, 2.6, on ? { fill: INK.lamp } : { stroke: INK.edge, width: 1 });
    });
  });
  // Crossings.
  grid.lines.forEach((line, k) => {
    const [a, b] = [l.at(CENTRE[k]), l.at(CENTRE[k + 1])];
    const share = Math.abs(line.flow) / line.limit;
    const from = [a[0] + (b[0] - a[0]) * 0.25, a[1] + (b[1] - a[1]) * 0.25];
    const to = [a[0] + (b[0] - a[0]) * 0.8, a[1] + (b[1] - a[1]) * 0.8];
    const colour = !line.on ? INK.edge : share > 1 ? INK.bad : share > 0.85 ? INK.warn : INK.flow;
    p.path([from, to], { stroke: colour, width: line.on ? 3 + Math.min(1.2, share) * 6 : 2, dash: line.on ? [] : [3, 7], alpha: line.on ? 0.55 : 1 });
    if (line.on && Math.abs(line.flow) > 40) {
      const way = Math.sign(line.flow);
      for (let i = 0; i < 3; i += 1) {
        let part = (((clock * 0.35 + i / 3) % 1) + 1) % 1;
        if (way < 0) part = 1 - part;
        const [x, y] = [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part];
        p.path([[x - 5, y - 4 * way], [x, y + 3 * way], [x + 5, y - 4 * way]], { stroke: INK.text, width: 2 });
      }
    } else if (!line.on) {
      const [x, y] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
      p.path([[x - 7, y - 7], [x + 7, y + 7]], { stroke: INK.bad, width: 3 });
      p.path([[x + 7, y - 7], [x - 7, y + 7]], { stroke: INK.bad, width: 3 });
    }
    const right = l.at([l.wide ? 20.6 : 21.4, 0])[0];
    const y = l.at([0, [65.1, 61.5, 57.6][k]])[1];
    const words = line.on ? `${t.gw(Math.abs(line.flow))} / ${t.gw(line.limit)}` : t.cut;
    p.label(words, Math.max(right, to[0] + 14), y, { color: line.on ? (share > 0.85 ? colour : INK.dim) : INK.bad, align: "left", edge: INK.bg, size: p.font - 1 });
  });
  AREAS.forEach((a, i) => {
    const s = grid.areas[i];
    const x = l.at([l.wide ? 20.6 : 21.4, 0])[0] + (i === 0 ? (l.wide ? 1.6 : 1.3) * l.scale : 0);
    const y = l.at([0, [67.6, 63.3, 59.9, 56.2][i]])[1];
    p.label(`${a.id.toUpperCase()}`, x, y, { color: INK.text, align: "left", bold: true, edge: INK.bg });
    p.label(s.alive ? `${t.num(s.f, 2)} Hz` : t.dark, x, y + p.font + 4, { color: s.alive ? tone(s.f) : INK.bad, align: "left", edge: INK.bg, size: p.font - 1 });
  });
}
function plot(p, l, grid, t) {
  const b = l.plot;
  const main = mainIsland(grid);
  const f = main ? grid.areas[main[0]].f : 0;
  const recent = grid.history.filter(([when]) => when > grid.t - 40);
  const low = Math.min(49.5, ...recent.map(([, v]) => Math.max(47.4, v - 0.1)));
  const high = Math.max(50.5, ...recent.map(([, v]) => Math.min(53, v + 0.1)));
  const y = (v) => b.y + b.h - ((Math.max(low, Math.min(high, v)) - low) / (high - low)) * b.h;
  const x = (when) => b.x + b.w - ((grid.t - when) / 40) * b.w;
  p.rect(b.x, y(50.1), b.w, y(49.9) - y(50.1), { fill: INK.band });
  const by = high - low > 2 ? 1 : high - low > 1.2 ? 0.5 : 0.25;
  for (let v = Math.ceil(low / by) * by; v <= high + 1e-9; v += by) {
    p.path([[b.x, y(v)], [b.x + b.w, y(v)]], { stroke: INK.grid, width: 1 });
    p.label(t.num(v, 2), b.x - 5, y(v) + 4, { color: INK.dim, align: "right", size: p.font - 2 });
  }
  if (low < SHED[0]) {
    p.path([[b.x, y(SHED[0])], [b.x + b.w, y(SHED[0])]], { stroke: INK.bad, width: 1.5, dash: [6, 5] });
    p.label(t.shedLine, b.x + b.w - 4, y(SHED[0]) - 6, { color: INK.bad, align: "right", size: p.font - 1, edge: INK.bg });
  }
  p.path(recent.map(([when, v]) => [x(when), y(v)]), { stroke: INK.lamp, width: 2.5 });
  const big = l.wide ? 34 : 20;
  p.label(main ? `${t.num(f, 2)} Hz` : t.dark, b.x, b.y - 12, { color: main ? tone(f) : INK.bad, align: "left", size: big, bold: true });
  p.label(t.time(grid.minute), b.x + b.w, b.y - 12, { color: INK.text, align: "right", size: l.wide ? 22 : 16, bold: true });
  p.label(t.ago, b.x + b.w, b.y + b.h + p.font + 5, { color: INK.dim, align: "right", size: p.font - 1 });
}
export function drawScene(p, grid, words, clock) {
  p.clear(INK.bg);
  const l = layout(p);
  map(p, l, grid, words, clock);
  plot(p, l, grid, words);
  if (islands(grid).length === 0) p.label(words.allDark, p.w / 2, p.h / 2, { color: INK.bad, bold: true, size: p.font + 6, edge: INK.bg });
}
