// The tunnel: a coloured map of the air, smoke, the object and the two forces.
import { NX, NY, WIND } from "./flow.js?v=3d62e41472";
import { WHEELS } from "./shapes.js?v=3d62e41472";

export const SHOWN = NX - 32; // the last columns only let the air out
export const INK = Object.freeze({ stage: "#0b1120", text: "#f2f6ff", edge: "#060a14", smoke: "#f4f8ff", body: "#dfe6f3", line: "#6d7c9c", lift: "#79d9a6", drag: "#ffb35c", tyre: "#2a3347" });
const lerp = (stops, t) => {
  const x = Math.max(0, Math.min(0.9999, t)) * (stops.length - 1);
  const i = Math.floor(x);
  return stops[i].map((v, k) => v + (stops[i + 1][k] - v) * (x - i));
};
const table = (stops) => Array.from({ length: 256 }, (_, i) => lerp(stops, i / 255));
export const MAPS = Object.freeze({
  speed: table([[13, 20, 48], [24, 58, 128], [32, 122, 170], [88, 190, 170], [246, 226, 122]]),
  pressure: table([[40, 110, 220], [24, 48, 92], [16, 22, 40], [96, 36, 50], [240, 96, 84]]),
  swirl: table([[70, 190, 240], [24, 66, 110], [14, 20, 38], [104, 58, 24], [255, 176, 82]]),
});
const small = document.createElement("canvas");
small.width = SHOWN;
small.height = NY - 2;
const pen = small.getContext("2d");
const image = pen.createImageData(SHOWN, NY - 2);

function map(flow, view) {
  const { data } = image;
  const colours = MAPS[view];
  for (let y = 1; y < NY - 1; y += 1) for (let x = 0; x < SHOWN; x += 1) {
    const k = y * NX + x;
    const at = ((NY - 2 - y) * SHOWN + x) * 4;
    let t = 0;
    if (view === "speed") t = Math.hypot(flow.ux[k], flow.uy[k]) / (1.8 * WIND);
    else if (view === "pressure") t = 0.5 + (flow.rho[k] - 1) * 22;
    else if (x > 0) t = 0.5 + ((flow.uy[k + 1] - flow.uy[k - 1]) - (flow.ux[k + NX] - flow.ux[k - NX])) * 7;
    const c = colours[Math.max(0, Math.min(255, Math.round(t * 255)))] ?? colours[0];
    [data[at], data[at + 1], data[at + 2]] = flow.solid[k] ? [120, 132, 158] : c;
    data[at + 3] = 255;
  }
  pen.putImageData(image, 0, 0);
}
const arrow = (p, x, y, dx, dy, colour) => {
  const length = Math.hypot(dx, dy);
  if (length < 4) return;
  const [u, v] = [dx / length, dy / length];
  const [ex, ey] = [x + dx, y + dy];
  p.path([[x, y], [ex, ey]], { stroke: INK.edge, width: 8 });
  p.path([[x, y], [ex, ey]], { stroke: colour, width: 5 });
  p.path([[ex + u * 9, ey + v * 9], [ex - v * 7, ey + u * 7], [ex + v * 7, ey - u * 7]], { fill: colour, stroke: INK.edge, width: 1.5, close: true });
};
/** From cells to pixels and back. */
export const frame = (p) => ({ k: p.w / SHOWN, x: (c) => (c * p.w) / SHOWN, y: (c) => p.h - ((c - 0.5) * p.h) / (NY - 2), at: (x, y) => [Math.floor((x * SHOWN) / p.w), Math.floor(((p.h - y) * (NY - 2)) / p.h) + 1] });
/** view: { flow, smoke, shape, name, view, lift, drag, spin, turn, cursor } */
export function drawTunnel(p, s, w) {
  const f = frame(p);
  const { g } = p;
  p.clear(INK.stage);
  map(s.flow, s.view);
  g.imageSmoothingEnabled = true;
  g.drawImage(small, 0, 0, p.w, p.h);
  if (s.lines) {
    g.lineWidth = Math.max(1, f.k * 0.55);
    g.strokeStyle = INK.smoke;
    g.globalAlpha = 0.72;
    for (const line of s.smoke.lines) {
      g.beginPath();
      line.forEach(([x, y], i) => {
        const near = i && Math.hypot(x - line[i - 1][0], y - line[i - 1][1]) < 9;
        if (near) g.lineTo(f.x(x), f.y(y));
        else g.moveTo(f.x(x), f.y(y));
      });
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  const { outline, round, centre } = s.shape;
  if (outline) p.path(outline.map(([x, y]) => [f.x(x + 0.5), f.y(y)]), { fill: INK.body, stroke: INK.edge, width: 2, close: true });
  if (round) {
    p.circle(f.x(centre[0] + 0.5), f.y(centre[1]), (round + 0.5) * f.k, { fill: INK.body, stroke: INK.edge, width: 2 });
    for (let i = 0; i < 3; i += 1) {
      const a = s.turn + (i * Math.PI * 2) / 3;
      p.path([[f.x(centre[0] + 0.5), f.y(centre[1])], [f.x(centre[0] + 0.5 + Math.cos(a) * round * 0.85), f.y(centre[1] + Math.sin(a) * round * 0.85)]], { stroke: INK.line, width: 3 });
    }
  }
  for (const x of WHEELS[s.name] ?? []) p.circle(f.x(x), f.y(5.5), 5 * f.k, { fill: INK.tyre, stroke: INK.body, width: 2 });
  if (s.arrows) {
    const reach = p.h * 0.26;
    const size = (v) => Math.sign(v) * Math.min(reach, Math.abs(v) * reach * 0.6);
    const [x, y] = [f.x(centre[0]), f.y(centre[1])];
    arrow(p, x, y, size(s.drag), 0, INK.drag);
    arrow(p, x, y, 0, -size(s.lift), INK.lift);
    if (Math.abs(s.lift) > 0.08) p.label(s.lift > 0 ? w.lift : w.down, x, y - size(s.lift) + (s.lift > 0 ? -16 : 26), { color: INK.text, edge: INK.edge, bold: true });
    if (Math.abs(s.drag) > 0.08) p.label(w.drag, x + size(s.drag) + 16, y + 5, { color: INK.text, edge: INK.edge, align: "left", bold: true });
  }
  if (s.cursor) p.rect(f.x(s.cursor[0] - 2), f.y(s.cursor[1] + 2.5), 5 * f.k, 5 * f.k, { stroke: INK.text, width: 2 });
}
