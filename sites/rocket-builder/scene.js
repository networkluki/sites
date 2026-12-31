// Two views of the same flight: close to the rocket, and the Earth from above the pole.
import { ENGINES, LOW, MISSIONS, MU, R, SPACE, shape } from "./model.js?v=fe924c42d6";
import { TAU } from "./paint.js?v=fe924c42d6";

export const INK = Object.freeze({ sky: [96, 164, 226], space: [6, 10, 18], ground: "#3f6b45", pad: "#77808f", hull: "#eef2f8", dark: "#233048", band: "#ff9d5c", bell: "#8a94a8", text: "#ffffff", edge: "#060a12", earth: "#2f6fb0", land: "#4b93d8", air: "#9ccbf5", path: "#ff9d5c", next: "#7fe3ff", goal: "#7ddc9f", star: "#c9d6f2" });
const mix = (h) => {
  const k = Math.exp(-Math.max(0, h) / 14000);
  return `rgb(${INK.sky.map((c, i) => Math.round(INK.space[i] + (c - INK.space[i]) * k)).join(" ")})`;
};
const stars = Array.from({ length: 70 }, (_, i) => [(i * 0.6180339) % 1, (i * 0.7548776) % 1, 0.6 + ((i * 7) % 5) / 6]);

/** The rocket itself. Origin at its foot, first axis along it, s pixels for a metre. */
function drawRocket(p, rocket, from, at, s, { flame = 0, engines = true, only = null } = {}) {
  const b = shape(rocket);
  const w = (b.wide * s) / 2;
  let z = 0;
  const poly = (list, style) => p.path(list.map(([a, c]) => at(a, c)), { close: true, stroke: INK.edge, width: 1, ...style });
  const last = only === null ? rocket.stages.length - 1 : only;
  for (let i = from; i <= last; i += 1) {
    const tall = b.parts[i].tall * s;
    const { wide } = ENGINES[rocket.stages[i].engine];
    const n = Math.min(rocket.stages[i].engines, 5);
    if (engines && i === from) {
      const r = Math.min((wide * s) / 2, (w * 0.9) / n);
      const y = (k) => (n === 1 ? 0 : ((k / (n - 1)) * 2 - 1) * (w - r));
      for (let k = 0; k < n; k += 1) {
        if (flame > 0) {
          const long = (6 + 5 * flame) * r * (0.9 + 0.2 * Math.random());
          poly([[z - r * 1.6, y(k) - r * 0.8], [z - long, y(k)], [z - r * 1.6, y(k) + r * 0.8]], { fill: "#ff9b3d", stroke: null });
          poly([[z - r * 1.6, y(k) - r * 0.45], [z - long * 0.55, y(k)], [z - r * 1.6, y(k) + r * 0.45]], { fill: "#fff1c2", stroke: null });
        }
        poly([[z, y(k) - r * 0.4], [z - r * 1.7, y(k) - r], [z - r * 1.7, y(k) + r], [z, y(k) + r * 0.4]], { fill: INK.bell });
      }
    }
    poly([[z, -w], [z + tall, -w], [z + tall, w], [z, w]], { fill: INK.hull });
    poly([[z + tall * 0.9, -w], [z + tall, -w], [z + tall, w], [z + tall * 0.9, w]], { fill: i % 2 ? INK.dark : INK.band });
    z += tall;
  }
  if (only === null) poly([[z, -w], [z + b.nose * s * 0.45, -w], [z + b.nose * s * 0.8, -w * 0.55], [z + b.nose * s, 0], [z + b.nose * s * 0.8, w * 0.55], [z + b.nose * s * 0.45, w], [z, w]], { fill: INK.hull });
}
export const tall = (rocket, from = 0) => {
  const b = shape(rocket);
  return b.nose + b.parts.slice(from).reduce((a, x) => a + x.tall, 0);
};
export function drawClose(p, rocket, w, view, words) {
  const h = w.height();
  p.clear(mix(h));
  const deep = Math.min(1, Math.max(0, (h - 15e3) / 45e3));
  if (deep > 0) for (const [x, y, r] of stars) p.circle(x * p.w, y * p.h, r, { fill: INK.star, alpha: deep });
  const size = tall(rocket, w.stage);
  const want = (Math.min(p.h * 0.62, p.w * 0.62)) / size;
  view.s = view.s ? view.s + (want - view.s) * view.k : want;
  const { s } = view;
  const flight = w.up;
  const lean = Math.PI / 2 - w.angle;
  // Direction of the rocket on the screen: up is away from the Earth, right is the way the ground turns.
  const d = flight ? [Math.sin(lean), -Math.cos(lean)] : [0, -1];
  const middle = [p.w / 2, p.h * 0.52];
  const half = (size * s) / 2;
  const foot = [middle[0] - d[0] * half, middle[1] - d[1] * half];
  const at = (a, c) => [foot[0] + d[0] * a - d[1] * c, foot[1] + d[1] * a + d[0] * c];
  const down = foot[1] + h * s + size * 0.06 * s;
  if (down < p.h + 40) {
    p.rect(-2, down, p.w + 4, p.h - down + 4, { fill: INK.ground });
    p.rect(foot[0] - size * 0.35 * s, down - 3, size * 0.7 * s, 8, { fill: INK.pad });
    const tx = foot[0] - size * 0.24 * s;
    for (let i = 0; i < 8; i += 1) p.path([[tx, down - (i * size * s) / 9], [tx - 12, down - ((i + 1) * size * s) / 9], [tx, down - ((i + 1) * size * s) / 9], [tx - 12, down - (i * size * s) / 9]], { stroke: INK.pad, width: 2, close: true });
  }
  // Thin clouds rush past while there is air.
  if (h > 200 && h < 14e3) for (let i = 0; i < 6; i += 1) {
    const y = ((i / 6 + h / 900) % 1) * (p.h + 80) - 40;
    p.path([[((i * 0.37) % 1) * p.w - 60, y], [((i * 0.37) % 1) * p.w + 90, y + 4]], { stroke: "#ffffff", width: 9, alpha: 0.35 });
  }
  const gone = w.dropped.at(-1);
  if (gone && w.time - gone.time < 25) {
    const t = w.time - gone.time;
    const b = shape(rocket).parts[gone.stage].tall;
    const back = (b + 2 + t * t * 1.2) * s;
    const [gx, gy] = at(-back, Math.sin(t) * 2 * s);
    const spin = t * 0.05;
    const e = [d[0] * Math.cos(spin) - d[1] * Math.sin(spin), d[0] * Math.sin(spin) + d[1] * Math.cos(spin)];
    drawRocket(p, rocket, gone.stage, (a, c) => [gx + e[0] * a - e[1] * c, gy + e[1] * a + e[0] * c], s, { only: gone.stage });
  }
  if (w.over !== "broke" && w.over !== "ground") drawRocket(p, rocket, w.stage, at, s, { flame: w.push > 0 ? 0.4 + Math.min(1, h / 40e3) : 0 });
  else for (let i = 0; i < 14; i += 1) p.circle(middle[0] + Math.cos(i * 2.4) * half * 0.12 * i ** 0.7, middle[1] + Math.sin(i * 2.4) * half * 0.12 * i ** 0.7, half * (0.28 - i * 0.012), { fill: i % 3 ? "#ff9b3d" : "#fff1c2", alpha: 0.8 });
  if (w.over) p.label(words[w.over], p.w / 2, p.h * 0.1, { color: INK.text, edge: INK.edge, size: Math.min(30, p.w / 13), bold: true });
}
/** The path it would follow if the engines stopped now. */
function coming(w) {
  const r = Math.hypot(w.x, w.y);
  const v2 = w.vx ** 2 + w.vy ** 2;
  const rv = w.x * w.vx + w.y * w.vy;
  const e = [((v2 - MU / r) * w.x - rv * w.vx) / MU, ((v2 - MU / r) * w.y - rv * w.vy) / MU];
  const ecc = Math.hypot(...e);
  const p = (w.x * w.vy - w.y * w.vx) ** 2 / MU;
  const turn = Math.atan2(e[1], e[0]);
  const out = [];
  for (let i = 0; i <= 240; i += 1) {
    const t = (i / 240) * TAU;
    const far = p / (1 + ecc * Math.cos(t));
    if (far > 0 && far < 90 * R) out.push([far * Math.cos(t + turn), far * Math.sin(t + turn)]);
    else out.push(null);
  }
  return out;
}
export function drawMap(p, w, mission, view, words) {
  p.clear(INK.edge);
  const o = w.orbit();
  const { high } = MISSIONS[mission];
  const xs = w.path.map((q) => q[0]).concat(w.x);
  const ys = w.path.map((q) => q[1]).concat(w.y);
  const round = o.low > -0.6 * R;
  const far = R + Math.min(60 * R, Math.max(o.high, 0));
  const box = round ? [-far, far, -far, far] : [Math.min(...xs), Math.max(...xs), Math.min(...ys, R - 40e3), Math.max(...ys, R + SPACE * 1.4)];
  const want = { x: (box[0] + box[1]) / 2, y: (box[2] + box[3]) / 2, span: Math.max(260e3, 1.25 * Math.max(box[1] - box[0], ((box[3] - box[2]) * p.w) / p.h)) };
  if (!view.map) view.map = want;
  for (const k of ["x", "y", "span"]) view.map[k] += (want[k] - view.map[k]) * view.k;
  const s = p.w / view.map.span;
  const at = (x, y) => [p.w / 2 + (x - view.map.x) * s, p.h / 2 - (y - view.map.y) * s];
  const [ex, ey] = at(0, 0);
  const next = coming(w).map((q) => q && at(...q));
  if (w.up) {
    let line = [];
    for (const q of [...next, null]) if (q) line.push(q);
    else {
      p.path(line, { stroke: INK.next, width: 2, dash: [6, 5] });
      line = [];
    }
  }
  p.circle(ex, ey, (R + SPACE) * s, { fill: INK.air, alpha: 0.18 });
  p.circle(ex, ey, R * s, { fill: INK.earth, stroke: INK.land, width: 2 });
  p.circle(ex, ey, (R + LOW) * s, { stroke: INK.goal, width: 1, alpha: 0.6 });
  if (high && round) p.circle(ex, ey, (R + high) * s, { stroke: INK.goal, width: 1.5, alpha: 0.8 });
  p.path([...w.path.map((q) => at(...q)), at(w.x, w.y)], { stroke: INK.path, width: 3 });
  const [x, y] = at(w.x, w.y);
  p.circle(x, y, 5, { fill: INK.text, stroke: INK.edge, width: 2 });
  if (!round) p.label(words.edge, ...at(view.map.x + view.map.span * 0.3, Math.sqrt(Math.max(0, (R + SPACE) ** 2 - (view.map.x + view.map.span * 0.3) ** 2))), { color: INK.air, edge: INK.edge, size: 13 });
}
