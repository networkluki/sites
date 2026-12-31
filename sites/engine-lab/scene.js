// The engines as solid parts, and the charts beside them. Lengths in decimetres, the crankshaft lies along x.
import { apply, ball, box, chain, lens, move, pipe, round, scale, slab, turnX, turnY, turnZ } from "./gl.js?v=f718e4d7ec";
import { currents, CYLINDERS, down, KINDS, OFFSETS, pull, ROD, STROKE, strokeAt, valve } from "./model.js?v=f718e4d7ec";

const RAD = Math.PI / 180;
const THROW = STROKE * 5; // dm, half the stroke
const LONG = ROD * 10;
const WIDE = 0.43; // radius of the cylinder
const CROWN = 0.36; // from the pin to the top of the piston
export const INK = Object.freeze({ stage: "#14181f", grid: "#2c3440", text: "#ffffff", dim: "#b9c2d0", edge: "#080a0d", total: "#ffb35c", one: "#7cc4ff", mean: "#ffffff" });
export const COLOURS = Object.freeze({ petrol: "#ffb35c", diesel: "#8fd48a", electric: "#7cc4ff" });
export const GAS = Object.freeze({ intake: [0.36, 0.66, 1], compression: [0.62, 0.52, 1], power: [1, 0.55, 0.12], exhaust: [0.62, 0.6, 0.58] });
const METAL = Object.freeze({ steel: [0.66, 0.7, 0.76, 1], dark: [0.36, 0.4, 0.46, 1], piston: [0.85, 0.87, 0.9, 1], rod: [0.52, 0.57, 0.65, 1], crank: [0.78, 0.6, 0.38, 1], block: [0.25, 0.29, 0.35, 1], head: [0.42, 0.46, 0.53, 1], into: [0.3, 0.58, 0.95, 1], out: [0.88, 0.42, 0.25, 1], cam: [0.75, 0.72, 0.5, 1], plug: [0.95, 0.95, 0.92, 1], spring: [0.55, 0.6, 0.66, 1] });

const lobe = round(0.13, 40).map(([z, y]) => (y > 0 ? [z * (1 - 1.1 * y), y * 2.2] : [z, y]));
const web = [...round(0.27, 28).filter(([, y]) => y <= 0).map(([z, y]) => [z * 1.7, y * 1.9]).reverse(), ...round(0.2, 28).filter(([, y]) => y >= 0).map(([z, y]) => [z, y + THROW]).reverse()].reverse();
export const SHAPES = {
  box: box(), rod: slab(round(1, 36)), ball: ball(), lobe: slab(lobe), web: slab(web, false),
  liner: pipe(WIDE + 0.015, 0.52, Math.PI / 2, 1.5 * Math.PI, 40), eye: pipe(0.13, 0.23), eye2: pipe(0.08, 0.15),
  stator: pipe(1.28, 1.55, 0.75, 0.75 + 1.5 * Math.PI, 60), magnet: pipe(0.72, 0.86, -0.66, 0.66, 18),
};
const UP = turnZ(Math.PI / 2); // turns a shape along x so that it stands along y
/** A round bar between two heights at x, z. */
const post = (x, y0, y1, z, r) => chain(move(x, (y0 + y1) / 2, z), UP, scale(y1 - y0, r, r));
const bar = (x0, x1, y, z, r) => chain(move((x0 + x1) / 2, y, z), scale(x1 - x0, r, r));

/** Everything in a piston engine at one angle. Also gives the points that names can be put on. */
export function pistons(kind, m, { deg, ratio, single }) {
  const items = [];
  const names = {};
  const dead = Math.max(0.045, (STROKE * 10) / (ratio - 1));
  const lid = THROW + LONG + CROWN + dead;
  const list = single ? [0] : [0, 1, 2, 3];
  const x = (c) => (single ? 0 : (c - 1.5) * 1.14);
  const [left, right] = [x(list[0]) - 0.75, x(list.at(-1)) + 0.75];
  items.push(["rod", bar(left - 0.15, right + 0.3, 0, 0, 0.15), METAL.crank], ["rod", bar(right + 0.3, right + 0.5, 0, 0, 0.95), METAL.dark], ["rod", bar(right + 0.28, right + 0.52, 0, 0, 0.3), METAL.steel]);
  // The wall behind, and the camshaft that turns half as fast.
  items.push(["box", chain(move((left + right) / 2, lid / 2 - 0.45, -0.78), scale(right - left, lid + 0.9, 0.06)), METAL.block]);
  const cam = lid + 1.02;
  items.push(["rod", bar(left, right + 0.1, cam, 0, 0.075), METAL.cam]);
  names.flywheel = [right + 0.4, 0.8, 0.4];
  names.cam = [x(list.at(-1)) + 0.52, cam, 0.05];
  for (const c of list) {
    const own = (((deg - OFFSETS[c]) % 720) + 720) % 720;
    const pin = THROW + LONG - down(own) * 10;
    const top = pin + CROWN;
    const a = own * RAD;
    const [py, pz] = [Math.cos(a) * THROW, Math.sin(a) * THROW];
    const X = x(c);
    const stroke = strokeAt(own);
    items.push(["web", chain(move(X - 0.2, 0, 0), turnX(a), scale(0.12, 1, 1)), METAL.crank], ["web", chain(move(X + 0.2, 0, 0), turnX(a), scale(0.12, 1, 1)), METAL.crank], ["rod", bar(X - 0.2, X + 0.2, py, pz, 0.13), METAL.steel]);
    const lean = Math.asin(pz / LONG);
    const rod = chain(move(X, pin, 0), turnX(-lean));
    items.push(["eye", chain(move(X, py, pz), scale(0.2, 1, 1)), METAL.rod], ["eye2", chain(move(X, pin, 0), scale(0.2, 1, 1)), METAL.rod], ["box", chain(rod, move(0, -LONG / 2 + 0.04, 0), scale(0.1, LONG - 0.33, 0.17)), METAL.rod]);
    items.push(["rod", post(X, top - 0.2, top, 0, WIDE), METAL.piston], ["rod", post(X, top - 0.27, top - 0.22, 0, WIDE), METAL.piston], ["rod", post(X, top - 0.22, top - 0.2, 0, WIDE - 0.02), METAL.dark], ["rod", post(X, top - 0.11, top - 0.09, 0, WIDE + 0.006), METAL.dark]);
    for (const side of [-1, 1]) items.push(["box", chain(move(X + side * 0.27, pin - 0.02, 0), scale(0.1, 0.34, 0.5)), METAL.piston]);
    items.push(["rod", bar(X - 0.32, X + 0.32, pin, 0, 0.075), METAL.steel]);
    // The liner is cut open: only its back half is left.
    items.push(["liner", chain(move(X, (lid + 0.95) / 2, 0), UP, scale(lid - 0.95, 1, 1)), METAL.steel]);
    items.push(["box", chain(move(X, lid + 0.19, -0.3), scale(1.02, 0.36, 0.56)), METAL.head]);
    for (const [which, side, tint] of [["intake", -1, METAL.into], ["exhaust", 1, METAL.out]]) {
      const open = valve(which, own);
      const y = lid - 0.01 - open * 0.17;
      const vx = X + side * 0.21;
      items.push(["rod", post(vx, y, y + 0.045, 0, 0.175), tint], ["rod", post(vx, y + 0.04, y + 0.86, 0, 0.034), tint], ["rod", post(vx, y + 0.82, y + 0.87, 0, 0.1), METAL.steel], ["box", chain(move(vx, lid + 0.2, -0.05), scale(0.3, 0.22, 0.1)), tint]);
      for (let k = 0; k < 4; k += 1) items.push(["rod", post(vx, lid + 0.42 + k * (0.34 - open * 0.17) / 3, lid + 0.45 + k * (0.34 - open * 0.17) / 3, 0, 0.085), METAL.spring]);
      const middle = which === "intake" ? 106.5 : 613.5;
      items.push(["lobe", chain(move(vx, cam, 0), turnX(Math.PI + ((own - middle) / 2) * RAD), scale(0.13, 1, 1)), METAL.cam]);
      if (c === list[0]) names[which] = [vx, lid + 0.5, 0.1];
    }
    items.push(["rod", post(X, lid - 0.03, lid + 0.62, -0.02, kind === "petrol" ? 0.05 : 0.04), METAL.plug]);
    const since = own - KINDS[kind].burn[0];
    const p = m.p[Math.round(own)];
    const hot = stroke === "power" && m.fires;
    const tint = hot ? GAS.power : stroke === "power" ? GAS.compression : GAS[stroke];
    const dense = Math.min(0.72, 0.2 + p * (hot ? 0.012 : 0.02));
    if (top < lid - 0.01) items.push(["rod", post(X, top + 0.004, lid - 0.004, 0, WIDE - 0.012), [...tint, dense], hot ? Math.min(0.9, 0.35 + p / 90) : 0.25]);
    if (m.fires && since > 0 && since < 34) items.push(["ball", chain(move(X, lid - 0.02, 0.02), scale(0.1 + since * 0.006, Math.min(dead * 2, 0.05 + since * 0.005), 0.1 + since * 0.006)), [1, 0.93, 0.55, 0.92], 1]);
    if (c === list[0]) Object.assign(names, { piston: [X - 0.3, top - 0.1, 0.35], rod: [X, pin - LONG / 2, 0.1], [kind === "petrol" ? "plug" : "injector"]: [X, lid + 0.6, 0] });
    if (c === list.at(-1)) names.crank = [X + 0.2, -0.35, 0.1];
  }
  return { items, names, middle: [0, lid / 2 + 0.05, 0], size: single ? 5.1 : 5.6 };
}
/** The electric motor, with a quarter of its stator cut away. */
export function rotor({ deg, gas }) {
  const items = [];
  const now = currents(deg, gas);
  const tones = [[1, 0.78, 0.25], [0.45, 0.9, 0.5], [0.95, 0.5, 0.9]];
  items.push(["stator", chain(turnX(0), scale(1.7, 1, 1)), METAL.dark]);
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * 2 * Math.PI + 0.26;
    // The quarter towards the viewer is left out.
    if (a > 0.9 && a < 2.6) continue;
    const spin = turnX(a);
    const n = i % 3;
    const power = Math.abs(now[n]);
    items.push(["box", chain(spin, move(0, 1.13, 0), scale(1.7, 0.36, 0.2)), METAL.steel]);
    const copper = [0.72, 0.42, 0.22].map((v, k) => v + (tones[n][k] - v) * (0.35 + 0.65 * power));
    for (const side of [-1, 1]) items.push(["box", chain(spin, move(0, 1.13, side * 0.16), scale(2.05, 0.28, 0.11)), [...copper, 1], power * 0.75], ["box", chain(spin, move(side * 1, 1.13, 0), scale(0.12, 0.28, 0.4)), [...copper, 1], power * 0.75]);
  }
  const at = turnX(deg * RAD);
  items.push(["rod", chain(at, scale(1.7, 0.72, 0.72)), METAL.steel], ["rod", bar(-1.9, 1.9, 0, 0, 0.2), METAL.crank], ["box", chain(at, move(1.6, 0.2, 0), scale(0.5, 0.06, 0.1)), METAL.dark]);
  for (let i = 0; i < 4; i += 1) items.push(["magnet", chain(at, turnX((i * Math.PI) / 2), scale(1.72, 1, 1)), i % 2 ? [0.25, 0.5, 0.95, 1] : [0.92, 0.28, 0.25, 1]]);
  return { items, names: { stator: [-0.85, 1.4, 0.6], winding: [-1.06, 0.8, 0.79], rotor: [0.86, 0.35, 0.45], shaft: [1.8, 0.1, 0.1] }, middle: [0, 0, 0], size: 4.4 };
}
/** Draws the scene and gives back where the names belong, in CSS pixels. */
export function drawEngine(stage, scene, { w, h, yaw, pitch, zoom }) {
  const wide = w / h;
  const away = (scene.size * Math.max(1, 1.45 / wide) * 1.62) / zoom;
  const eye = [Math.sin(yaw) * Math.cos(pitch) * away + scene.middle[0], Math.sin(pitch) * away + scene.middle[1], Math.cos(yaw) * Math.cos(pitch) * away + scene.middle[2]];
  const view = chain(lens(wide), move(0, 0, -away), turnX(pitch), turnY(-yaw), move(...scene.middle.map((v) => -v)));
  stage?.draw(view, eye, scene.items, [0.078, 0.094, 0.122]);
  return Object.entries(scene.names).map(([name, at]) => {
    const [x, y] = apply(view, at);
    return [name, ((x + 1) / 2) * w, ((1 - y) / 2) * h];
  });
}
/** Names in two columns at the sides, with a line to each part. */
export function drawNames(p, spots, words) {
  p.g.clearRect(0, 0, p.w, p.h);
  for (const side of [0, 1]) {
    const list = spots.filter(([, x]) => (x > p.w / 2 ? 1 : 0) === side).sort((a, b) => a[2] - b[2]);
    let y = 0;
    for (const [name, x, at] of list) {
      y = Math.max(y + 24, Math.min(at, p.h - 16 - 24 * (list.length - 1 - list.findIndex((n) => n[0] === name))), 18);
      const edge = side ? p.w - 8 : 8;
      p.path([[edge + (side ? -1 : 1) * (words[name].length * 7.4 + 8), y], [x, at]], { stroke: INK.text, width: 1, alpha: 0.75 });
      p.circle(x, at, 3, { fill: INK.text, stroke: INK.edge, width: 1 });
      p.label(words[name], edge, y, { align: side ? "right" : "left", color: INK.text, edge: INK.edge, size: 13, bold: true });
    }
  }
}

// ---- Charts ---------------------------------------------------------------------------------------

const axes = (p, { x0, x1, y0, y1, from, to, step, text }) => {
  for (let v = Math.ceil(from / step) * step; v <= to + 1e-9; v += step) {
    const y = y1 - ((v - from) / (to - from)) * (y1 - y0);
    p.path([[x0, y], [x1, y]], { stroke: Math.abs(v) < 1e-9 ? INK.dim : INK.grid, width: 1 });
    p.label(text(v), x0 - 6, y, { align: "right", color: INK.dim, size: 12 });
  }
};
/** The torque through two turns of the crankshaft. */
export function drawPull(p, kind, m, deg, words, text) {
  p.clear(INK.stage);
  const [x0, x1, y0, y1] = [48, p.w - 10, 30, p.h - 26];
  const all = Array.from({ length: 145 }, (_, i) => [i * 5, pull(kind, m, i * 5)]);
  const one = kind === "electric" ? null : all.map(([d]) => [d, m.torque[d]]);
  const [low, high] = [...all, ...(one ?? [])].reduce(([a, b], [, v]) => [Math.min(a, v), Math.max(b, v)], [0, 60]);
  const step = [20, 50, 100, 200, 500, 1000].find((s) => (high - low) / s < 7) ?? 2000;
  const [from, to] = [Math.floor(low / step) * step, Math.ceil(high / step) * step];
  const x = (d) => x0 + (d / 720) * (x1 - x0);
  const y = (v) => y1 - ((v - from) / (to - from)) * (y1 - y0);
  axes(p, { x0, x1, y0, y1, from, to, step, text });
  for (let d = 0; d <= 720; d += 180) p.label(`${text(d)}°`, Math.min(x(d), p.w - 18), p.h - 11, { color: INK.dim, size: 12 });
  if (one) p.path(one.map(([d, v]) => [x(d), y(v)]), { stroke: INK.one, width: 1.5, dash: [5, 4] });
  p.path(all.map(([d, v]) => [x(d), y(v)]), { stroke: COLOURS[kind], width: 2.5 });
  p.path([[x0, y(m.mean)], [x1, y(m.mean)]], { stroke: INK.mean, width: 1, dash: [2, 4] });
  p.path([[x(deg % 720), y0], [x(deg % 720), y1]], { stroke: INK.text, width: 1 });
  p.circle(x(deg % 720), y(pull(kind, m, deg % 720)), 4.5, { fill: COLOURS[kind], stroke: INK.text, width: 1.5 });
  p.label(kind === "electric" ? words.motor : `${fillIn(words.all, CYLINDERS)}`, x0 + 4, 13, { align: "left", color: COLOURS[kind], size: 13, bold: true });
  if (one) p.label(words.one, x1, 13, { align: "right", color: INK.one, size: 13, bold: true });
}
const fillIn = (text, n) => text.replace("{n}", n);
/** Torque with the pedal to the floor, for all three. */
export function drawCurves(p, curves, kind, spot, words, text) {
  p.clear(INK.stage);
  const [x0, x1, y0, y1] = [48, p.w - 14, 30, p.h - 26];
  axes(p, { x0, x1, y0, y1, from: 0, to: 400, step: 100, text });
  const x = (r) => x0 + (r / 12000) * (x1 - x0);
  const y = (v) => y1 - (Math.max(0, v) / 400) * (y1 - y0);
  for (let r = 0; r <= 12000; r += 3000) p.label(text(r), Math.min(x(r), p.w - 22), p.h - 11, { color: INK.dim, size: 12 });
  let at = x0 + 4;
  for (const [k, list] of Object.entries(curves)) {
    p.path(list.map(([r, v]) => [x(r), y(v)]), { stroke: COLOURS[k], width: k === kind ? 3 : 1.5, dash: k === kind ? [] : [6, 4] });
    p.label(words[k], at, 13, { align: "left", color: COLOURS[k], size: 13, bold: true });
    at += words[k].length * 7.6 + 16;
  }
  p.circle(x(spot[0]), y(spot[1]), 6, { fill: COLOURS[kind], stroke: INK.text, width: 2 });
}
