// The tissue, everything that swims in it and the flag. Every kind also has a shape of its own.
import { DAY, H, W } from "./model.js?v=1cfc0ba0ed";
import { TAU } from "./paint.js?v=1cfc0ba0ed";

export const INK = Object.freeze({
  stage: "#2a131c", cell: "#e79fae", core: "#b5586f", sick: "#a06bd6", dead: "#4b2a36", virus: "#ff6a5e", bacterium: "#a6e05c", strong: "#ffe07a", edge: "#16080e",
  macrophage: "#dfe9ff", neutrophil: "#ffd9c2", killer: "#7cc4ff", plasma: "#ffd45e", messenger: "#8ff0d4", antibody: "#ffe98f", text: "#fff3f6",
});
export const frame = (p) => {
  const s = Math.min(p.w / W, p.h / H);
  const [ox, oy] = [(p.w - W * s) / 2, (p.h - H * s) / 2];
  return { s, x: (x) => ox + x * s, y: (y) => oy + y * s, back: (x, y) => [(x - ox) / s, (y - oy) / s] };
};
const blob = (x, y, r, a, n, depth) => Array.from({ length: 24 }, (_, i) => {
  const t = (i / 24) * TAU;
  const d = r * (1 + depth * Math.sin(n * t + a * 2));
  return [x + Math.cos(t) * d, y + Math.sin(t) * d];
});
/** One of each kind, also used for the picture key. */
export function drawKind(p, kind, x, y, s, m = { a: 0.4, full: 0 }) {
  const { edge } = INK;
  if (kind === "virus") {
    for (let i = 0; i < 6; i += 1) {
      const t = (i / 6) * TAU + m.a;
      p.path([[x, y], [x + Math.cos(t) * 1.7 * s, y + Math.sin(t) * 1.7 * s]], { stroke: INK.virus, width: Math.max(1, 0.4 * s) });
    }
    p.circle(x, y, 1.05 * s, { fill: INK.virus, stroke: edge, width: 0.8 });
  } else if (kind === "bacterium" || kind === "strong") {
    const [dx, dy] = [Math.cos(m.a) * 1.3 * s, Math.sin(m.a) * 1.3 * s];
    p.path([[x - dx, y - dy], [x + dx, y + dy]], { stroke: kind === "strong" ? INK.strong : edge, width: 2.9 * s });
    p.path([[x - dx, y - dy], [x + dx, y + dy]], { stroke: INK.bacterium, width: 1.9 * s });
  } else if (kind === "antibody") {
    const [c, d] = [Math.cos(m.a), Math.sin(m.a)];
    const at = (u, v) => [x + (u * c - v * d) * s, y + (u * d + v * c) * s];
    p.path([at(-1.5, 0), at(0, 0), at(1.1, 1.1)], { stroke: INK.antibody, width: Math.max(1.3, 0.5 * s) });
    p.path([at(0, 0), at(1.1, -1.1)], { stroke: INK.antibody, width: Math.max(1.3, 0.5 * s) });
  } else if (kind === "macrophage") {
    p.path(blob(x, y, 4.6 * s, m.a, 5, 0.12), { fill: INK.macrophage, stroke: edge, close: true, width: 1.5 });
    p.circle(x - 0.8 * s, y, 1.6 * s, { fill: "#8b9cc9" });
  } else if (kind === "neutrophil") {
    p.circle(x, y, 2.6 * s, { fill: INK.neutrophil, stroke: edge, width: 1.2 });
    for (let i = 0; i < 3; i += 1) p.circle(x + Math.cos(m.a + i * 2.1) * 1.05 * s, y + Math.sin(m.a + i * 2.1) * 1.05 * s, 0.75 * s, { fill: "#a2546f" });
  } else if (kind === "messenger") {
    for (let i = 0; i < 7; i += 1) {
      const t = (i / 7) * TAU + m.a;
      p.path([[x, y], [x + Math.cos(t) * 4 * s, y + Math.sin(t) * 4 * s]], { stroke: INK.messenger, width: 1.1 * s });
    }
    p.circle(x, y, 2 * s, { fill: INK.messenger, stroke: edge, width: 1 });
  } else {
    p.circle(x, y, 2.9 * s, { fill: INK[kind], stroke: edge, width: 1.5 });
    p.label(kind === "killer" ? "T" : "B", x, y, { color: "#10202c", size: Math.max(9, 3.4 * s), bold: true });
  }
}
/** Cells first, then what is between them. */
export function drawTissue(p, w, { cursor = null, words }) {
  p.clear(INK.stage);
  const { s, x, y } = frame(p);
  for (const c of w.cells) {
    const [cx, cy] = [x(c.x), y(c.y)];
    if (c.state === "dead") {
      p.path(blob(cx, cy, 3.3 * s, c.x, 7, 0.18), { fill: INK.dead, close: true });
      continue;
    }
    const sick = c.state === "infected" ? Math.min(1, (w.time - c.since) / (1.3 * DAY)) : 0;
    p.path(blob(cx, cy, 4.7 * s, c.x + c.y, 6, 0.05), { fill: INK.cell, close: true, alpha: 0.45 + 0.45 * c.hp, stroke: w.time < w.warned && !sick ? INK.messenger : null, width: 2 });
    p.circle(cx, cy, 1.7 * s, { fill: INK.core, alpha: 0.9 });
    if (sick > 0.19) {
      p.path(blob(cx, cy, 4.7 * s, c.x + c.y, 6, 0.05), { fill: INK.sick, close: true, alpha: 0.35 + 0.6 * sick });
      for (let i = 0; i < Math.ceil(sick * 5); i += 1) p.circle(cx + Math.cos(i * 1.26 + c.x) * 2.3 * s, cy + Math.sin(i * 1.26 + c.x) * 2.3 * s, 0.7 * s, { fill: INK.virus });
    }
  }
  const put = (kind, m) => drawKind(p, kind, x(m.x), y(m.y), s, m);
  for (const b of w.bacteria) {
    put(b.strong ? "strong" : "bacterium", b);
    if (b.tag) drawKind(p, "antibody", x(b.x), y(b.y) - 2 * s, s * 0.8, { a: 1.6 });
  }
  for (const v of w.virus) put("virus", v);
  for (const a of w.antibodies) put("antibody", a);
  for (const m of w.immune) put(m.kind, m);
  const flag = (at, alpha) => {
    const [fx, fy] = [x(at[0]), y(at[1])];
    p.circle(fx, fy, 6 * s, { stroke: INK.text, width: 2, alpha });
    p.path([[fx, fy], [fx, fy - 9 * s], [fx + 6 * s, fy - 7 * s], [fx, fy - 5 * s]], { stroke: INK.edge, fill: INK.text, width: 1.5, alpha });
  };
  if (w.flag) flag(w.flag, 1);
  if (cursor) flag(cursor, 0.5);
  if (w.fever) p.rect(0, 0, p.w, p.h, { fill: "#ff4d1f", alpha: 0.1 });
  if (w.time < w.dose) p.rect(0, 0, p.w, p.h, { fill: "#4dd6ff", alpha: 0.1 });
  if (w.over) p.label(words[w.over], p.w / 2, p.h / 2, { color: INK.text, edge: INK.edge, size: Math.min(34, p.w / 12), bold: true });
}
