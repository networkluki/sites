// Left: the slice through the Earth in true scale. Right: a magnifying glass over the phone.
import { EARTH, ORBIT, phone, WALLS } from "./model.js?v=848fff53ac";

export const INK = Object.freeze({ stage: "#050d14", orbit: "#27414f", earth: "#1f6f6a", edge: "#5fc9b9", text: "#ffffff", dim: "#93b2c0", ground: "#12332f", wall: "#33475a", real: "#74dba0", fix: "#ffffff", dot: "#f4be62", off: "#8296a1" });
export const HUES = Object.freeze(["#5fd3f3", "#ffb35c", "#ff8fc7", "#a9e34b", "#c79bff", "#ffe066", "#7ab8ff", "#ff9a8a", "#66e0c0", "#d6d6ff"]);
const REACH = ORBIT * 1.13;
/** Where the two pictures are: beside each other when there is room, otherwise below. */
export function frames(p) {
  if (p.w >= 620) {
    const side = Math.min(p.h, p.w * 0.54);
    return { slice: [0, 0, side, p.h], lens: [side + 8, 8, p.w - side - 16, p.h - 16] };
  }
  const high = Math.min(p.w, p.h * 0.55);
  return { slice: [0, 0, p.w, high], lens: [8, high + 4, p.w - 16, p.h - high - 12] };
}
function view([x, y, w, h], half, [cx, cy]) {
  const k = Math.min(w, h) / 2 / half;
  return { to: ([mx, my]) => [x + w / 2 + (mx - cx) * k, y + h / 2 - (my - cy) * k], k };
}
/** The satellite at a place on the canvas, or null. */
export function grab(p, sats, x, y) {
  const { to } = view(frames(p).slice, REACH, [0, 0]);
  const near = sats.map((s) => [s.i, Math.hypot(to(s.at)[0] - x, to(s.at)[1] - y)]).sort((a, b) => a[1] - b[1])[0];
  return near && near[1] < 26 ? near[0] : null;
}
/** The direction from the middle of the Earth to a place on the canvas. */
export function angleAt(p, x, y) {
  const [cx, cy] = view(frames(p).slice, REACH, [0, 0]).to([0, 0]);
  return Math.atan2(x - cx, cy - y);
}
function clipped(p, [x, y, w, h], draw) {
  p.g.save();
  p.g.beginPath();
  p.g.rect(x, y, w, h);
  p.g.clip();
  draw();
  p.g.restore();
}
/** A piece of a large circle near the middle of the picture. */
function arc(at, r, centre, half) {
  const middle = Math.atan2(centre[0] - at[0], centre[1] - at[1]);
  const wide = Math.min(Math.PI, (half * 3) / Math.max(r, 1));
  const n = 60;
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = middle + wide * ((2 * i) / n - 1);
    return [at[0] + r * Math.sin(a), at[1] + r * Math.cos(a)];
  });
}
/** Half the width of the magnified picture in metres: 1, 2 or 5 followed by zeros. */
export function zoom(v) {
  const want = Math.max(25, 1.4 * Math.max(v.wrong ?? 0, 3.2 * (v.blur ?? 0)));
  const ten = 10 ** Math.floor(Math.log10(want));
  return ten * [1, 2, 5, 10].find((f) => f * ten >= want);
}

export function drawScene(p, { v, s, wave, chosen, words, metres }) {
  p.clear(INK.stage);
  const { slice, lens } = frames(p);
  const rings = v.heard;
  clipped(p, slice, () => {
    const { to, k } = view(slice, REACH, [0, 0]);
    const [cx, cy] = to([0, 0]);
    p.circle(cx, cy, ORBIT * k, { stroke: INK.orbit, width: 1 });
    for (const h of rings) {
      const [x, y] = to(h.at);
      p.circle(x, y, Math.max(0, h.measured) * k * wave, { stroke: HUES[h.i], width: 1.8, alpha: chosen === null || chosen === h.i ? 0.9 : 0.35 });
    }
    p.circle(cx, cy, EARTH * k, { fill: INK.earth, stroke: INK.edge, width: 1.5 });
    p.label(words.earth, cx, cy, { color: INK.text, size: 12 });
    const [px, py] = to(phone);
    p.circle(px, py, 5, { fill: INK.real, stroke: INK.stage, width: 1.5 });
    for (const h of v.all) {
      const [x, y] = to(h.at);
      if (h.heard && wave >= 1) p.path([[x, y], [px, py]], { stroke: HUES[h.i], width: 1, dash: [3, 5], alpha: 0.5 });
      if (h.i === chosen) p.circle(x, y, 15, { stroke: INK.text, width: 2 });
      p.circle(x, y, 10, { fill: h.heard ? HUES[h.i] : INK.stage, stroke: h.heard ? INK.stage : INK.off, width: 1.5 });
      p.label(String(h.i + 1), x, y, { color: h.heard ? "#04222c" : INK.dim, size: 12, bold: true });
    }
    if (v.off && wave >= 1 && Math.hypot(...v.off) * k > 6) {
      const [x, y] = to(v.found.fix);
      p.path([[x - 6, y - 6], [x + 6, y + 6]], { stroke: INK.fix, width: 2.5 });
      p.path([[x + 6, y - 6], [x - 6, y + 6]], { stroke: INK.fix, width: 2.5 });
    }
  });
  const half = zoom(v);
  p.rect(...lens, { fill: "#0a1822", r: 10 });
  clipped(p, lens, () => {
    const { to, k } = view(lens, half, phone);
    const centre = phone;
    const reach = half * Math.max(lens[2], lens[3]) / Math.min(lens[2], lens[3]);
    const ground = arc([0, 0], EARTH, centre, reach).map(to);
    p.path([...ground, [lens[0] + lens[2] + 50, lens[1] + lens[3] + 50], [lens[0] - 50, lens[1] + lens[3] + 50]], { fill: INK.ground, width: 0, close: true });
    p.path(ground, { stroke: INK.edge, width: 1.5 });
    if (s.city && half <= 500) for (const [at, high] of [[-25, WALLS.left], [25, WALLS.right]]) {
      const [x, y] = to([at, EARTH + 25 * Math.tan(high)]);
      const wide = 18 * k;
      p.rect(at < 0 ? x - wide : x, y, wide, to(phone)[1] - y, { fill: INK.wall });
    }
    if (wave >= 1) {
      for (const h of rings) p.path(arc(h.at, h.measured, centre, reach).map(to), { stroke: HUES[h.i], width: 2, alpha: chosen === null || chosen === h.i ? 0.95 : 0.35 });
      if (v.off) {
        const [bx, by] = [v.found.fix[0], v.found.fix[1]];
        for (const [dx, dy] of v.dots) p.circle(...to([bx + dx, by + dy]), 2, { fill: INK.dot, alpha: 0.75 });
        const [x, y] = to(v.found.fix);
        p.path([to(phone), [x, y]], { stroke: INK.text, width: 1.5, dash: [4, 4] });
        for (const d of [1, -1]) p.path([[x - 7, y - 7 * d], [x + 7, y + 7 * d]], { stroke: INK.fix, width: 3 });
        if (v.wrong * k > 24) p.label(words.fix, x, y - 18, { color: INK.fix, edge: INK.stage, size: 13, bold: true });
      }
    }
    const [x, y] = to(phone);
    p.circle(x, y, 6, { fill: INK.real, stroke: INK.stage, width: 2 });
    p.label(words.real, x, y + 20, { color: INK.real, edge: INK.stage, size: 13, bold: true });
    const long = (half / 2) * k;
    const [sx, sy] = [lens[0] + 14, lens[1] + lens[3] - 14];
    p.path([[sx, sy - 5], [sx, sy], [sx + long, sy], [sx + long, sy - 5]], { stroke: INK.text, width: 2 });
    p.label(metres(half / 2), sx + long / 2, sy - 13, { color: INK.text, edge: INK.stage, size: 13 });
    p.label(words.lens, lens[0] + 12, lens[1] + 16, { color: INK.dim, size: 12, align: "left" });
  });
  p.rect(...lens, { stroke: INK.orbit, width: 1.5, r: 10 });
  return half;
}
