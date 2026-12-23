// The plans of the drawings: our own simple shapes, in parts of a hundred of the body length. They show
// the general build and the known proportions, not anatomical detail. All angles are in degrees.
//   h: height of the hip joint above the ground     w: depth of the body at the hip
//   tail, fwd: steps [length, angle, depth] from the hip backwards and forwards (body, then neck)
//   head: [kind, length, angle, depth]              hind, front, arm: legs and arms
//   extra: what makes the animal special (plates, horns, crests, sails, feathers)
import { bounds, closed, ellipse, lineLength, onLine, smooth, tube, walk } from "./geometry.js?v=f4486934cb";

// Heads in a frame of their own: from the back of the skull (0) to the snout (1), depth from −0.5 to 0.5.
const HEADS = {
  tyrant: { p: [[-0.14, 0.3], [0.08, 0.5], [0.34, 0.5], [0.6, 0.42], [0.88, 0.3], [1, 0.08], [0.96, -0.2], [0.72, -0.34], [0.4, -0.46], [0.08, -0.5], [-0.12, -0.3]], eye: [0.3, 0.2], mouth: [[0.95, -0.04], [0.6, -0.12], [0.24, -0.2]] },
  hunter: { p: [[-0.14, 0.25], [0.06, 0.42], [0.3, 0.5], [0.6, 0.36], [0.9, 0.2], [1, 0], [0.95, -0.22], [0.7, -0.32], [0.4, -0.42], [0.08, -0.46], [-0.12, -0.3]], eye: [0.27, 0.2], mouth: [[0.95, -0.07], [0.6, -0.13], [0.2, -0.2]] },
  slim: { p: [[-0.12, 0.3], [0.1, 0.5], [0.34, 0.44], [0.65, 0.22], [0.92, 0.1], [1, -0.05], [0.93, -0.2], [0.6, -0.3], [0.25, -0.45], [-0.08, -0.4]], eye: [0.3, 0.14], mouth: [[0.95, -0.08], [0.6, -0.12], [0.25, -0.18]] },
  short: { p: [[-0.15, 0.25], [0.05, 0.5], [0.35, 0.56], [0.65, 0.5], [0.9, 0.34], [1, 0.05], [0.95, -0.22], [0.7, -0.34], [0.35, -0.44], [0.02, -0.48], [-0.14, -0.3]], eye: [0.36, 0.24], mouth: [[0.95, -0.06], [0.6, -0.14], [0.25, -0.18]] },
  croc: { p: [[-0.12, 0.3], [0.08, 0.5], [0.28, 0.44], [0.5, 0.2], [0.78, 0.12], [0.94, 0.14], [1, 0], [0.96, -0.16], [0.76, -0.2], [0.45, -0.3], [0.15, -0.46], [-0.08, -0.4]], eye: [0.24, 0.2], mouth: [[0.97, -0.02], [0.7, -0.05], [0.2, -0.2]] },
  bird: { p: [[-0.15, 0.2], [0.08, 0.48], [0.34, 0.46], [0.54, 0.2], [0.85, 0.06], [1, -0.06], [0.82, -0.16], [0.5, -0.28], [0.2, -0.46], [-0.1, -0.35]], eye: [0.3, 0.14], mouth: [[0.98, -0.05], [0.7, -0.07], [0.42, -0.14]] },
  casque: { p: [[-0.15, 0.1], [0, 0.5], [0.2, 1.05], [0.42, 1.0], [0.56, 0.5], [0.85, 0.3], [1, 0], [0.86, -0.26], [0.5, -0.36], [0.15, -0.46], [-0.1, -0.35]], eye: [0.32, 0.16], mouth: [[0.97, -0.02], [0.7, -0.1], [0.45, -0.16]] },
  small: { p: [[-0.15, 0.25], [0.12, 0.46], [0.42, 0.5], [0.7, 0.3], [0.95, 0.22], [1, 0], [0.92, -0.26], [0.6, -0.36], [0.2, -0.46], [-0.1, -0.35]], eye: [0.36, 0.2], mouth: [[0.97, -0.04], [0.6, -0.14]] },
  domed: { p: [[-0.15, 0.2], [0.1, 0.45], [0.26, 0.8], [0.5, 0.82], [0.62, 0.46], [0.88, 0.34], [1, 0.1], [0.94, -0.22], [0.6, -0.36], [0.2, -0.46], [-0.1, -0.35]], eye: [0.36, 0.22], mouth: [[0.97, -0.04], [0.6, -0.14]] },
  horse: { p: [[-0.12, 0.35], [0.12, 0.5], [0.4, 0.4], [0.68, 0.24], [0.88, 0.24], [1, 0.08], [0.98, -0.24], [0.85, -0.32], [0.6, -0.26], [0.35, -0.4], [0.05, -0.5], [-0.12, -0.3]], eye: [0.26, 0.2], mouth: [[0.96, -0.08], [0.6, -0.1], [0.36, -0.16]] },
  duck: { p: [[-0.12, 0.35], [0.12, 0.5], [0.38, 0.4], [0.62, 0.14], [0.86, 0.12], [1, -0.02], [1, -0.26], [0.86, -0.3], [0.62, -0.26], [0.36, -0.42], [0.05, -0.5], [-0.12, -0.3]], eye: [0.24, 0.2], mouth: [[0.98, -0.13], [0.6, -0.1], [0.36, -0.16]] },
  parrot: { p: [[-0.15, 0.3], [0.1, 0.5], [0.45, 0.52], [0.8, 0.4], [1, 0], [0.92, -0.35], [0.7, -0.24], [0.4, -0.42], [0.05, -0.5], [-0.12, -0.35]], eye: [0.42, 0.2], mouth: [[0.93, -0.12], [0.6, -0.12]] },
  wide: { p: [[-0.2, 0.3], [0.1, 0.5], [0.5, 0.46], [0.86, 0.3], [1, 0], [0.92, -0.3], [0.5, -0.42], [0.1, -0.46], [-0.15, -0.35]], eye: [0.42, 0.16], mouth: [[0.96, -0.08], [0.5, -0.16]] },
  needle: { p: [[-0.1, 0.35], [0.12, 0.5], [0.28, 0.32], [0.6, 0.1], [1, -0.04], [0.6, -0.16], [0.3, -0.36], [0, -0.45]], eye: [0.18, 0.12], mouth: [[0.98, -0.04], [0.32, -0.12]] },
};

const sharp = (points) => points;
/** A pointed spike from a base of width b, length len, leaning lean degrees from the angle a. */
const spike = (x, y, a, len, b, bend = 0) => {
  const [c, s] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)];
  const m = [x + (c * len) / 2 - s * bend * len, y + (s * len) / 2 + c * bend * len];
  return sharp([[x - (s * b) / 2, y + (c * b) / 2], [m[0] - (s * b) / 3.4, m[1] + (c * b) / 3.4], [x + c * len, y + s * len], [m[0] + (s * b) / 3.4, m[1] - (c * b) / 3.4], [x + (s * b) / 2, y - (c * b) / 2]]);
};
const plate = (p, len, wide, lean = 0) => {
  const a = Math.atan2(p.ny, p.nx) + (lean * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const q = (u, v) => [p.x + c * u * len - s * v * wide, p.y + s * u * len + c * v * wide];
  return closed([q(-0.15, 0.3), q(0.42, 0.52), q(1, 0.04), q(0.42, -0.5), q(-0.15, -0.3)], 4);
};

// A running or walking leg on the toes. s: thickness of the thigh, stride: where the foot stands.
function toes([x, y], s, { stride = 0, bend = 1, foot = 0.17, shin = 0.34, arch = 0.17, claw = false } = {}) {
  const at = (dx, dy, w) => [x + dx * y, y * dy, w];
  const lift = stride < -0.12 ? 0.05 : 0;
  const out = [
    tube([at(-0.02, 1, s), at(0.05 + 0.05 * bend + stride * 0.3, 0.74, s * 0.86), at(0.14 * bend + stride * 0.45, 0.54, s * 0.52), at(-0.03 * bend + stride * 0.8, 0.36, s * 0.34), at(-0.13 * bend + stride, 0.21 + lift, s * 0.24), at(-0.03 * bend + stride, 0.07 + lift / 2, s * 0.2)]),
    tube([at(-0.05 * bend + stride, 0.05 + lift / 2, s * 0.2), at(0.05 + stride, 0.032 + lift / 5, s * 0.17), at(foot + stride, 0.018, s * 0.07)]),
  ];
  if (claw) out.push(spike(x + (0.05 + stride) * y, 0.05 * y, 50, arch * y * 0.5, s * 0.14, 0.2));
  return out;
}
// A pillar of a leg with a flat foot. knee: how far the knee is from the straight line.
function pillar([x, y], s, { stride = 0, knee = 0.05, taper = 0.58 } = {}) {
  const fw = s * taper;
  const foot = x + stride * y;
  return [
    tube([[x, y, s], [x + (knee + stride * 0.4) * y, y * 0.52, s * 0.74], [foot - knee * 0.3 * y, y * 0.18, fw * 0.92], [foot, y * 0.07, fw * 0.96]]),
    [[foot - fw * 0.5, y * 0.12], [foot + fw * 0.46, y * 0.12], [foot + fw * 0.7, y * 0.03], [foot + fw * 0.66, 0], [foot - fw * 0.55, 0], [foot - fw * 0.56, y * 0.04]],
  ];
}
// An arm with fingers: out from the shoulder, len long.
function armOf([x, y], len, s, { angle = -60, fore = 20, fingers = 3, claw = 0.28 } = {}) {
  const line = walk([x, y], [[len * 0.42, angle, s * 0.62], [len * 0.36, angle + 60 + fore, s * 0.42]]);
  const hand = line[1];
  const a = angle + 20 + fore;
  return [tube([[x, y, s], ...line]), ...Array.from({ length: fingers }, (_, i) => tube(smooth([[hand[0], hand[1], s * 0.3], ...walk(hand, [[len * claw * 0.6, a + (i - 1) * 16, s * 0.22], [len * claw * 0.5, a - 24 + (i - 1) * 18, s * 0.06]])], 2), 2))];
}

/** Builds one drawing from its plan, in hundredths of the plan; build.js scales it to length one. */
function assemble(plan) {
  const parts = [];
  const add = (layer, ...polygons) => { for (const points of polygons) parts.push({ layer, points }); };
  const lines = [];
  if (plan.free) return { ...plan.free({ add, lines }), parts, lines };
  const hip = [0, plan.h];
  const back = walk(hip, plan.tail, -1).reverse();
  const front = walk(hip, plan.fwd);
  const base = front[front.length - 1];
  const [kind, len, angle, depth] = plan.head;
  const a = (angle * Math.PI) / 180;
  const tip = [base[0] + len * Math.cos(a), base[1] + len * Math.sin(a), depth * 0.2];
  // The body: the middle line lies a little above the hip joint, where the backbone is.
  const rise = plan.rise ?? plan.w * 0.12;
  const body = [...back, [hip[0], hip[1], plan.w], ...front].map(([x, y, w], i, all) => [x, y + rise * Math.min(1, i / 3, (all.length - 1 - i) / 1.5 + 0.35), w]);
  const line = smooth([...body, [tip[0], tip[1] + rise * 0.2, tip[2]]]);
  const neck = body[body.length - 1];
  const shape = HEADS[kind];
  const [hx, hy] = [Math.cos(a), Math.sin(a)];
  const local = ([u, v]) => [neck[0] + (tip[0] - neck[0]) * u - hy * v * depth, neck[1] + (line[line.length - 1][1] - neck[1]) * u + hx * v * depth];
  const spineAt = (t, off) => onLine(line, t, off);
  const shoulderT = plan.shoulder ?? 0.7;
  const shoulder = (drop = -0.35) => { const p = spineAt(shoulderT, drop); return [p.x, p.y]; };
  const c = { add, lines, at: spineAt, local, hip, tip, neck, len, depth, plan, line, shoulder, smooth };
  // Legs and arms on the far side come first, then the body, then the near side.
  const limb = (far) => {
    const layer = far ? "far" : "near";
    const o = plan.hind;
    if (o.kind === "toes") add(layer, ...toes([hip[0] + (far ? 0.8 : 0), hip[1]], o.s, { ...o, stride: far ? o.far ?? -0.3 : o.near ?? 0.08 }));
    else if (o.kind === "pillar") add(layer, ...pillar([hip[0] + (far ? o.gap ?? 2 : 0), hip[1]], o.s, { ...o, stride: far ? o.far ?? 0.2 : o.near ?? -0.08 }));
    if (plan.front) {
      const f = plan.front;
      const [sx, sy] = shoulder(f.drop ?? -0.3);
      add(layer, ...pillar([sx + (far ? f.gap ?? 2 : 0), sy], f.s, { knee: -0.06, ...f, stride: far ? f.far ?? 0.16 : f.near ?? -0.06 }));
    }
    if (plan.arm) {
      const [sx, sy] = shoulder(plan.arm.drop ?? -0.45);
      add(layer, ...armOf([sx + (far ? 1.2 : 0), sy], plan.arm.len, plan.arm.s, plan.arm));
    }
  };
  plan.before?.(c);
  limb(true);
  add("body", tube(body));
  add("body", closed(shape.p.map(local)));
  // Fills the fold where the back turns up into the neck.
  const s = shoulderT;
  add("body", [[s - 0.1, 0.94], [s - 0.03, 0.97], [s + 0.09, 0.9], [s + 0.05, -0.2], [s - 0.06, -0.2]].map(([t, off]) => { const p = spineAt(t, off); return [p.x, p.y]; }));
  limb(false);
  plan.extra?.(c);
  const [ex, ey] = local(shape.eye);
  lines.push({ kind: "eye", points: ellipse(ex, ey, depth * 0.07, depth * 0.07, 10) });
  lines.push({ kind: "mouth", points: smooth(shape.mouth.map(local), 4) });
  return { axis: line.map(([x, y]) => [x, y]), hipHeight: plan.h, parts, lines };
}

// --- Feathers --------------------------------------------------------------------------------------------
// Drawn as a layer of its own on top: short strokes along the body, long ones on arms and tail. They are
// left out of the length, because the lengths in the data are for the skeleton.
function down(c, from, to, long = 1, n = 46) {
  for (let i = 0; i <= n; i += 1) {
    const t = from + ((to - from) * i) / n;
    for (const side of [1, -1]) {
      const p = c.at(t, side * 0.96);
      if (side < 0 && t > 0.42 && t < 0.78) continue;
      const [dx, dy] = [p.nx * side * 0.55 - p.ny * 0.9, p.ny * side * 0.55 + p.nx * 0.9 * 0];
      c.add("feather", spike(p.x, p.y, (Math.atan2(dy * 1 + p.nx * -0.35, dx - 0.35) * 180) / Math.PI, long, 0.55));
    }
  }
}
function vane(c, from, to, n, len, angle, spread, width = 1.1) { // a row of long feathers between two points
  for (let i = 0; i < n; i += 1) {
    const f = n > 1 ? i / (n - 1) : 0;
    const a = ((angle + spread * f) * Math.PI) / 180;
    const [x, y] = [from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f];
    const l = len * (0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, f + 0.35)));
    c.add("feather", tube([[x, y, width * 0.5], [x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l * 0.6, width], [x + Math.cos(a) * l, y + Math.sin(a) * l, width * 0.4]], 3));
  }
}
const wing = (c, len, n = 11, reach = 9) => {
  const [x, y] = c.shoulder(-0.35);
  vane(c, [x - 2, y - 2], [x + reach * 0.35, y - reach * 0.5], n, len, 192, 44, 1.4);
};
const tailFan = (c, len, n = 9, from = 0.0, to = 0.14) => {
  const [a, b] = [c.at(from, 0), c.at(to, 0)];
  vane(c, [b.x, b.y], [a.x, a.y], n, len, 158, 44, 1.2);
};
const frond = (c, len, n = 13, to = 0.34) => { // feathers on both sides of a long tail
  for (let i = 0; i < n; i += 1) {
    const p = c.at((to * i) / n, 0);
    for (const side of [1, -1]) {
      const a = Math.atan2(p.ny, p.nx) + (side > 0 ? 1.05 : -Math.PI - 1.05);
      c.add("feather", tube([[p.x, p.y, 0.5], [p.x + (Math.cos(a) * len) / 2, p.y + (Math.sin(a) * len) / 2, 1.1], [p.x + Math.cos(a) * len, p.y + Math.sin(a) * len, 0.4]], 2));
    }
  }
};

// --- Common builds ----------------------------------------------------------------------------------------
const merge = (base, change = {}) => ({ ...base, ...change });
// Two-legged meat-eaters and their kin. h hip, w depth, n neck length, k head.
const biped = ({ h, w, t = 52, tr = 24, n = 12, head, neck = 42, bend = 14, slope = 4, tail = 2, tw = 0.5, s = null, arm = null, nw = null, ...rest }) => ({
  h, w, head,
  tail: Array.isArray(tail) ? tail : [[t * 0.18, tail + 2, w * 0.74], [t * 0.24, tail + 4, w * tw], [t * 0.3, tail, w * tw * 0.5], [t * 0.28, tail - 6, 0.5]],
  fwd: [[tr * 0.45, slope, w * 1.12], [tr * 0.35, slope + 4, w * 1.0], [tr * 0.2, slope + (neck - slope) * 0.3, w * 0.86], [n * 0.25, slope + (neck - slope) * 0.75, (w * 0.7 + (nw ?? w * 0.58)) / 2], [n * 0.35, neck, nw ?? w * 0.56], [n * 0.4, neck - bend, nw ? nw * 0.9 : w * 0.5]],
  hind: { kind: "toes", s: s ?? w * 0.95 },
  arm,
  shoulder: (t + tr * 0.9) / (t + tr + n + head[1]),
  ...rest,
});
// The long-necked ones. a: neck angle, up: how much the shoulders rise above the hips.
const sauropod = ({ h, w, t = 50, tr = 17, n = 28, a = 25, a2 = 10, up = 0, whip = 0.5, hs = null, fs = null, droop = -6, head = ["small", 3, -25, 2.2], ...rest }) => ({
  h, w, head,
  tail: [[t * 0.12, 0, w * 0.68], [t * 0.2, droop, w * 0.4], [t * 0.3, droop, w * 0.18], [t * 0.38, droop * 0.4, whip]],
  fwd: [[tr * 0.5, up, w * 1.14], [tr * 0.35, up + 3, w * 1.0], [tr * 0.15, up + (a - up) * 0.4, w * 0.82], [n * 0.12, up + (a - up) * 0.8, w * 0.58], [n * 0.2, a, w * 0.38], [n * 0.3, a + 2, w * 0.27], [n * 0.38, a2, w * 0.2]],
  hind: { kind: "pillar", s: hs ?? w * 0.5, gap: 2.4, far: 0.22, near: -0.1 },
  front: { s: fs ?? w * 0.38, gap: 2, drop: -0.25, far: 0.16, near: -0.08 },
  shoulder: (t + tr * 0.94) / (t + tr + n + head[1]),
  ...rest,
});
// Heavy four-legged plant-eaters: plated, armoured and horned ones.
const quad = ({ h, w, t = 45, tr = 30, n = 8, a = -8, a2 = 4, head, hs = null, fs = null, tail = -6, tw = 0.45, slope = -4, chest = 0.9, nw = 0.5, ...rest }) => ({
  h, w, head,
  tail: [[t * 0.18, tail / 2, w * 0.74], [t * 0.26, tail, w * tw], [t * 0.3, tail, w * tw * 0.5], [t * 0.26, tail * 0.4, 0.9]],
  fwd: [[tr * 0.34, 6, w * 1.12], [tr * 0.33, slope, w * 1.08], [tr * 0.33, slope - 4, w * chest], [n * 0.5, a, w * nw], [n * 0.5, a2, w * nw * 0.84]],
  hind: { kind: "pillar", s: hs ?? w * 0.52, gap: 2.4, far: 0.24, near: -0.1, knee: 0.08 },
  front: { s: fs ?? w * 0.36, gap: 2.2, drop: -0.5, far: 0.2, near: -0.1, knee: -0.08 },
  shoulder: (t + tr * 0.93) / (t + tr + n + head[1]),
  ...rest,
});
// Large plant-eaters with a beak, that could walk on two or four legs.
const ornithopod = ({ h, w, t = 49, tr = 23, n = 14, a = 40, bend = 30, head, front = {}, ...rest }) => ({
  h, w, head,
  tail: [[t * 0.18, 0, w * 0.78], [t * 0.26, -1, w * 0.52], [t * 0.3, -2, w * 0.3], [t * 0.26, -3, 0.9]],
  fwd: [[tr * 0.45, -3, w * 1.12], [tr * 0.35, -5, w * 0.96], [tr * 0.2, a * 0.2, w * 0.8], [n * 0.28, a * 0.7, w * 0.58], [n * 0.34, a, w * 0.42], [n * 0.38, a - bend, w * 0.36]],
  hind: { kind: "pillar", s: w * 0.62, gap: 2, far: 0.3, near: -0.08, knee: 0.12, taper: 0.46 },
  front: { s: w * 0.27, gap: 2, drop: -0.5, far: 0.26, near: -0.02, knee: -0.08, taper: 0.62, ...front },
  shoulder: (t + tr * 0.94) / (t + tr + n + head[1]),
  ...rest,
});
const claws = (c, len, n = 3) => { // long claws on the near hand
  const [x, y] = c.hand;
  for (let i = 0; i < n; i += 1) c.add("near", spike(x + i * 0.5, y, -50 - i * 14, len, 0.9, 0.12));
};
const spikes = (c, list, layer = "near") => { for (const [t, off, a, len, b, bend] of list) { const p = c.at(t, off); c.add(layer, spike(p.x, p.y, a, len, b, bend)); } };
const sail = (c, from, to, tall, shape, layer = "body") => { // a sail held up by long spines
  const n = 20;
  const top = [];
  const low = [];
  for (let i = 0; i <= n; i += 1) {
    const p = c.at(from + ((to - from) * i) / n, 0.7);
    low.push([p.x, p.y]);
    const f = shape(i / n) * tall;
    top.push([p.x + p.nx * f * 0.3, p.y + f]);
  }
  c.add(layer, [...top, ...low.reverse()]);
};
const horn = (c, u, v, a, len, b, bend = 0, layer = "near") => { const [x, y] = c.local([u, v]); c.add(layer, spike(x, y, a, len, b, bend)); };
const frill = (c, points, layer = "near") => c.add(layer, closed(points.map(c.local), 5));

export const PLANS = Object.freeze({
  // Early dinosaurs and early meat-eaters
  eoraptor: biped({ h: 26, w: 9, t: 54, n: 13, head: ["slim", 9, -12, 5], neck: 48, bend: 22, arm: { len: 13, s: 2.4 }, s: 7.5 }),
  herrerasaurus: biped({ h: 25, w: 10, t: 52, n: 12, head: ["hunter", 12, -10, 6.4], neck: 44, bend: 20, arm: { len: 13, s: 2.8 }, s: 9 }),
  coelophysis: biped({ h: 30, w: 8, t: 53, tr: 21, n: 17, nw: 3.2, head: ["slim", 10, -14, 4.2], neck: 52, bend: 32, arm: { len: 11, s: 2 }, s: 7 }),
  dilophosaurus: biped({ h: 22.5, w: 9, t: 53, tr: 22, n: 15, nw: 4.4, head: ["hunter", 11, -8, 5.4], neck: 46, bend: 26, arm: { len: 11, s: 2.4 }, s: 8, extra: (c) => frill(c, [[0.12, 0.3], [0.2, 0.95], [0.42, 1.2], [0.66, 0.9], [0.8, 0.25]]) }),
  cryolophosaurus: biped({ h: 24, w: 10, t: 52, n: 13, head: ["hunter", 11, -8, 6.2], neck: 46, bend: 24, arm: { len: 10, s: 2.6 }, s: 9, extra: (c) => frill(c, [[0.22, 0.35], [0.2, 0.8], [0.3, 1.02], [0.42, 0.84], [0.46, 0.4]]) }),
  allosaurus: biped({ h: 24, w: 12, t: 53, n: 11, head: ["hunter", 10.5, -8, 6.6], neck: 46, bend: 22, arm: { len: 12, s: 3.2 }, s: 11, extra: (c) => { horn(c, 0.36, 0.42, 100, 1.8, 1.8); } }),
  giganotosaurus: biped({ h: 25, w: 13.5, t: 51, n: 11, head: ["hunter", 13, -6, 7.8], neck: 36, bend: 18, arm: { len: 7.5, s: 2.6 }, s: 12.5 }),
  carcharodontosaurus: biped({ h: 24.5, w: 13, t: 51, n: 11.5, head: ["hunter", 13.5, -10, 8], neck: 40, bend: 18, arm: { len: 7.5, s: 2.5 }, s: 12, extra: (c) => sail(c, 0.5, 0.74, 1.8, (f) => Math.sin(Math.PI * f)) }),
  carnotaurus: biped({ h: 27, w: 11, t: 54, n: 13, head: ["short", 7.6, -8, 6.8], neck: 42, bend: 22, arm: { len: 4, s: 1.8, claw: 0.2 }, s: 10.5, extra: (c) => { horn(c, 0.3, 0.42, 66, 3, 2.2); } }),
  tyrannosaurus: biped({ h: 30.5, w: 15.5, t: 50, tr: 25, n: 10, head: ["tyrant", 12, -8, 9.6], neck: 44, bend: 20, arm: { len: 6, s: 2.2, fingers: 2 }, s: 15, tail: 1 }),
  yutyrannus: biped({ h: 28, w: 13, t: 51, tr: 24, n: 11, head: ["hunter", 12, -8, 7.8], neck: 44, bend: 20, arm: { len: 9.5, s: 2.8 }, s: 12, extra: (c) => { down(c, 0.04, 0.88, 2.1, 60); } }),
  baryonyx: biped({ h: 22, w: 11, t: 51, tr: 25, n: 13, head: ["croc", 12, -10, 5], neck: 40, bend: 26, arm: { len: 14, s: 3.6, fore: 10 }, s: 10, extra: (c) => { const [x, y] = c.shoulder(-0.45); claws({ ...c, hand: [x + 9.4, y - 6.2] }, 4.2, 1); } }),
  spinosaurus: biped({ h: 16.5, w: 12, t: 53, tr: 27, n: 11, head: ["croc", 11.5, -8, 5.2], neck: 30, bend: 16, slope: 3, arm: { len: 14, s: 3.8, fore: 0 }, s: 8.4, tail: 0,
    extra: (c) => { sail(c, 0.44, 0.8, 11.5, (f) => Math.pow(Math.sin(Math.PI * Math.min(1, f * 0.98 + 0.01)), 0.55)); sail(c, 0.015, 0.43, 4.6, (f) => Math.pow(Math.sin(Math.PI * f), 0.6)); } }),

  // Small and feathered meat-eaters
  compsognathus: biped({ h: 21, w: 7.6, t: 56, tr: 20, n: 13, nw: 3, head: ["slim", 8.5, -12, 3.8], neck: 48, bend: 28, arm: { len: 9, s: 1.9 }, s: 6.6, extra: (c) => down(c, 0.05, 0.9, 1.5, 54) }),
  sinosauropteryx: biped({ h: 19, w: 7.4, t: 60, tr: 18, n: 11, nw: 3, head: ["slim", 9, -12, 4], neck: 46, bend: 26, arm: { len: 6.5, s: 1.9 }, s: 6.2, extra: (c) => { down(c, 0.02, 0.9, 1.9, 64); for (let i = 0; i < 7; i += 1) { const [a, b] = [0.05 + i * 0.066, 0.078 + i * 0.066]; c.lines.push({ kind: "band", points: [[a, 0.95], [b, 0.95], [b, -0.95], [a, -0.95]].map(([t, off]) => { const p = c.at(t, off); return [p.x, p.y]; }) }); } } }),
  gallimimus: biped({ h: 34, w: 11, t: 47, tr: 21, n: 24, nw: 3.4, head: ["bird", 6.5, -14, 3.6], neck: 58, bend: 20, arm: { len: 16, s: 2.6, angle: -50 }, s: 9.6, extra: (c) => { down(c, 0.1, 0.84, 1.7, 50); } }),
  deinocheirus: biped({ h: 35, w: 17, t: 47, tr: 25, n: 20, nw: 5, head: ["duck", 9.5, -20, 4.4], neck: 52, bend: 24, arm: { len: 22, s: 4, angle: -64, fore: 6 }, s: 13, extra: (c) => { sail(c, 0.4, 0.64, 8, (f) => Math.pow(Math.sin(Math.PI * f), 0.8)); down(c, 0.12, 0.42, 1.8, 24); tailFan(c, 7, 7, 0, 0.05); } }),
  therizinosaurus: biped({ h: 31, w: 19, t: 34, tr: 27, n: 31, nw: 5, head: ["small", 5.5, -20, 3.2], neck: 66, bend: 10, slope: 30, tail: -2, arm: { len: 25, s: 4.4, angle: -50, fore: -4, claw: 0.1 }, s: 14, extra: (c) => { const [x, y] = c.shoulder(-0.45); claws({ ...c, hand: [x + 16, y - 9] }, 10, 3); down(c, 0.08, 0.86, 2, 50); } }),
  citipati: biped({ h: 33, w: 13, t: 36, tr: 24, n: 24, nw: 4.4, head: ["casque", 7.4, -12, 5.6], neck: 62, bend: 24, arm: { len: 20, s: 3 }, s: 11, extra: (c) => { down(c, 0.08, 0.86, 1.8, 46); wing(c, 17, 12, 14); tailFan(c, 12, 8, 0, 0.08); } }),
  caudipteryx: biped({ h: 42, w: 14, t: 28, tr: 25, n: 26, nw: 4.6, head: ["bird", 9.5, -10, 6], neck: 60, bend: 26, arm: { len: 16, s: 2.8 }, s: 11, extra: (c) => { down(c, 0.1, 0.84, 2, 44); wing(c, 15, 11, 12); tailFan(c, 20, 9, 0, 0.1); } }),
  archaeopteryx: biped({ h: 24, w: 9, t: 49, tr: 23, n: 15, nw: 4, head: ["bird", 11, -10, 5.6], neck: 50, bend: 26, arm: { len: 22, s: 2.4 }, s: 7, extra: (c) => { down(c, 0.4, 0.86, 1.8, 34); wing(c, 24, 14, 18); frond(c, 7, 16, 0.42); } }),
  anchiornis: biped({ h: 26, w: 9, t: 50, tr: 21, n: 14, nw: 4, head: ["bird", 11, -10, 6], neck: 50, bend: 26, arm: { len: 21, s: 2.3 }, s: 7, extra: (c) => { down(c, 0.4, 0.88, 2.2, 36); wing(c, 23, 14, 17); frond(c, 6, 16, 0.44); vane(c, [-1, 14], [-3, 6], 7, 11, 196, 20, 1.2); } }),
  microraptor: biped({ h: 20, w: 7.6, t: 57, tr: 19, n: 12, nw: 3.4, head: ["bird", 9, -10, 4.8], neck: 48, bend: 26, arm: { len: 20, s: 2.2 }, s: 6, tw: 0.36, extra: (c) => { down(c, 0.42, 0.88, 1.7, 34); wing(c, 22, 14, 16); vane(c, [-0.6, 13], [-2.6, 4], 9, 17, 188, 18, 1.2); tailFan(c, 11, 9, 0, 0.12); } }),
  velociraptor: biped({ h: 28, w: 9.4, t: 55, tr: 21, n: 13, nw: 4.2, head: ["slim", 12, -10, 5], neck: 52, bend: 30, arm: { len: 15, s: 2.4 }, s: 8.6, tw: 0.34, hind: { kind: "toes", s: 8.4, claw: true }, extra: (c) => { down(c, 0.36, 0.86, 1.7, 40); wing(c, 14, 11, 12); tailFan(c, 7, 8, 0, 0.12); } }),
  deinonychus: biped({ h: 26.5, w: 10, t: 54, tr: 22, n: 13, nw: 4.6, head: ["hunter", 12, -10, 5.8], neck: 50, bend: 28, arm: { len: 15, s: 2.8 }, s: 9, tw: 0.34, hind: { kind: "toes", s: 9, claw: true }, extra: (c) => { down(c, 0.36, 0.86, 1.7, 40); wing(c, 14, 11, 12); tailFan(c, 7, 8, 0, 0.12); } }),
  utahraptor: biped({ h: 27, w: 12.5, t: 50, tr: 24, n: 13, nw: 6.2, head: ["hunter", 12, -10, 7], neck: 46, bend: 26, arm: { len: 14, s: 3.4 }, s: 11.5, tw: 0.4, hind: { kind: "toes", s: 11.5, claw: true }, extra: (c) => { down(c, 0.34, 0.86, 1.7, 42); wing(c, 12, 11, 11); tailFan(c, 7, 8, 0, 0.12); } }),

  // Long-necked plant-eaters
  plateosaurus: biped({ h: 24, w: 12.5, t: 47, tr: 26, n: 20, nw: 4.6, head: ["small", 6, -14, 3.6], neck: 36, bend: 18, slope: 6, arm: { len: 13, s: 3.8 }, s: 11 }),
  europasaurus: sauropod({ h: 25, w: 14, t: 44, tr: 21, n: 29, a: 44, a2: 26, up: 6, head: ["small", 5.6, -22, 4.4] }),
  diplodocus: sauropod({ h: 14, w: 9.6, t: 55, tr: 15, n: 27, a: 16, a2: 4, up: -2, whip: 0.25, droop: -3.5, head: ["horse", 2.6, -24, 1.4] }),
  brontosaurus: sauropod({ h: 16.5, w: 13, t: 50, tr: 17, n: 29, a: 20, a2: 4, up: -1, whip: 0.3, droop: -4, head: ["horse", 2.8, -24, 1.7],
    fwd: [[8.5, -1, 14.6], [6, 2, 13], [2.5, 8, 11], [4, 17, 8.8], [6, 21, 6.8], [8, 20, 5.4], [11, 4, 3.2]] }),
  giraffatitan: sauropod({ h: 21.5, w: 14, t: 36, tr: 21, n: 38, a: 48, a2: 46, up: 20, droop: -8, head: ["domed", 4, -24, 2.8], front: { s: 5.4, gap: 2, drop: -0.1, far: 0.12, near: -0.06 } }),
  patagotitan: sauropod({ h: 15.5, w: 13, t: 43, tr: 20, n: 34, a: 32, a2: 18, up: 7, droop: -5, head: ["small", 2.8, -22, 2] }),
  argentinosaurus: sauropod({ h: 15.5, w: 14, t: 43, tr: 21, n: 33, a: 26, a2: 12, up: 6, droop: -5, head: ["small", 2.6, -22, 1.9] }),

  // Plates, spikes and armour
  stegosaurus: quad({ h: 28, w: 20, t: 46, tr: 34, n: 11, a: -22, a2: -8, slope: -20, tail: 2, chest: 0.66, nw: 0.34, head: ["small", 6.4, -22, 4],
    front: { s: 6.4, gap: 2, drop: -0.35, far: 0.2, near: -0.1, knee: -0.1 },
    before: (c) => { for (const [t, l] of [[0.24, 5], [0.35, 9.4], [0.45, 11.6], [0.55, 12.4], [0.65, 10.6], [0.75, 7.4], [0.835, 4]]) c.add("far", plate(c.at(t, 0.8), l, l * 0.92)); },
    extra: (c) => { for (const [t, l] of [[0.19, 3.6], [0.295, 7.4], [0.4, 10.4], [0.5, 12.6], [0.6, 11.8], [0.7, 9.4], [0.795, 5.6], [0.87, 3]]) c.add("near", plate(c.at(t, 0.8), l, l * 0.95)); spikes(c, [[0.02, 0.6, 128, 8, 1.4], [0.07, 0.6, 112, 8, 1.5], [0.03, 0.6, 152, 7, 1.3], [0.085, 0.6, 140, 7, 1.3]]); } }),
  kentrosaurus: quad({ h: 22, w: 16, t: 52, tr: 29, n: 11, a: -14, a2: 0, slope: -14, tail: 0, chest: 0.7, nw: 0.36, head: ["small", 6, -18, 3.6],
    front: { s: 5.4, gap: 2, drop: -0.35, far: 0.2, near: -0.1, knee: -0.1 },
    extra: (c) => { for (const [t, l] of [[0.58, 5], [0.65, 6], [0.72, 5.4], [0.78, 4.4], [0.835, 3.4], [0.88, 2.6]]) c.add("near", plate(c.at(t, 0.8), l, l * 0.8)); spikes(c, [[0.5, 0.8, 108, 11, 1.8], [0.43, 0.8, 112, 11, 1.8], [0.35, 0.8, 116, 11, 1.7], [0.26, 0.8, 122, 10, 1.6], [0.17, 0.8, 128, 9, 1.4], [0.09, 0.8, 140, 8, 1.3], [0.03, 0.6, 128, 7, 1.2]]); const [x, y] = c.shoulder(-0.1); c.add("near", spike(x, y, 158, 10, 1.9, 0.06)); } }),
  ankylosaurus: quad({ h: 17.5, w: 17, t: 41, tr: 38, n: 8, a: -14, a2: -4, slope: -5, tail: -4, chest: 0.84, nw: 0.52, head: ["wide", 9.4, -16, 7], hs: 9, front: { s: 7.4, gap: 2, drop: -0.42, far: 0.2, near: -0.1, knee: -0.12 },
    extra: (c) => { const p = c.at(0, 0); c.add("near", ellipse(p.x + 2.4, p.y, 4.6, 3.1)); for (let i = 0; i < 12; i += 1) { const t = 0.13 + i * 0.062; const l = 2.1 + 1.5 * Math.sin((Math.PI * i) / 11); c.add("near", plate(c.at(t, 0.88), l, l * 1.3, 22)); } for (let i = 0; i < 6; i += 1) { const q = c.at(0.42 + i * 0.075, 0.12); c.lines.push({ kind: "plate", points: ellipse(q.x, q.y, 1.5, 1.1, 14) }); } horn(c, 0.05, 0.4, 150, 3.2, 2.2); horn(c, 0.02, -0.3, 200, 2.8, 2); } }),
  borealopelta: quad({ h: 18, w: 17, t: 45, tr: 36, n: 9, a: -14, a2: -4, slope: -5, tail: -5, chest: 0.86, nw: 0.54, head: ["wide", 8, -14, 6], hs: 8.6, front: { s: 7, gap: 2, drop: -0.42, far: 0.2, near: -0.1, knee: -0.12 },
    extra: (c) => { for (let i = 0; i < 14; i += 1) { const t = 0.08 + i * 0.058; const l = 1.6 + 1.1 * Math.sin((Math.PI * i) / 13); c.add("near", plate(c.at(t, 0.9), l, l * 1.5, 25)); } const [x, y] = c.shoulder(0.05); c.add("near", spike(x + 1, y + 1, 152, 12.5, 3.6, -0.08)); c.add("near", spike(x + 4.5, y - 0.4, 158, 7.5, 2.8, -0.06)); c.add("near", spike(x + 7, y - 1.2, 164, 5.2, 2.2, -0.05)); } }),

  // Horns, frills and domes
  psittacosaurus: biped({ h: 27, w: 14, t: 49, tr: 26, n: 9, nw: 7, head: ["parrot", 11.5, -12, 9.4], neck: 38, bend: 16, arm: { len: 15, s: 3 }, s: 12, extra: (c) => { horn(c, 0.36, -0.2, 205, 3, 2.4); for (let i = 0; i < 26; i += 1) { const p = c.at(0.1 + i * 0.0125, 0.7); c.add("feather", spike(p.x, p.y, 118 + (i % 5) * 4, 7.6, 0.45, 0.06)); } } }),
  protoceratops: quad({ h: 24, w: 18, t: 42, tr: 30, n: 7, a: 4, a2: 8, slope: -4, head: ["parrot", 17, -26, 12.4], hs: 9.4, front: { s: 5.6, gap: 2, drop: -0.42, far: 0.2, near: -0.1, knee: -0.1 }, tw: 0.62,
    extra: (c) => { frill(c, [[0.3, 0.42], [0.06, 0.82], [-0.26, 1.02], [-0.5, 0.84], [-0.44, 0.3], [-0.2, -0.2], [0.12, -0.34]]); horn(c, 0.62, 0.4, 70, 1.8, 3); horn(c, 0.24, -0.3, 230, 4, 3.4); } }),
  styracosaurus: quad({ h: 29, w: 23, t: 36, tr: 33, n: 6, a: -4, a2: 0, slope: -5, chest: 0.84, nw: 0.62, head: ["parrot", 18, -26, 12], hs: 12.4, front: { s: 8.2, gap: 2.4, drop: -0.5, far: 0.2, near: -0.1, knee: -0.12 },
    extra: (c) => { horn(c, -0.36, 0.86, 122, 11, 2.4, -0.05); horn(c, -0.46, 0.66, 142, 11, 2.4, -0.05); horn(c, -0.5, 0.4, 160, 9.6, 2.2, -0.05); horn(c, -0.46, 0.08, 178, 6.4, 2); horn(c, -0.26, 0.96, 104, 7.4, 2.1); frill(c, [[0.3, 0.44], [0.04, 0.84], [-0.28, 1], [-0.52, 0.76], [-0.5, 0.2], [-0.24, -0.26], [0.12, -0.36]]); horn(c, 0.72, 0.36, 72, 10.5, 3.4, 0.03); } }),
  triceratops: quad({ h: 22, w: 17.5, t: 34, tr: 33, n: 5, a: -2, a2: 0, slope: -4, chest: 0.86, nw: 0.62, head: ["parrot", 20, -26, 11.6], hs: 11.4, front: { s: 7.8, gap: 2.4, drop: -0.5, far: 0.2, near: -0.1, knee: -0.12 },
    extra: (c) => { frill(c, [[0.36, 0.42], [0.16, 0.8], [-0.1, 1.0], [-0.36, 0.94], [-0.46, 0.5], [-0.34, 0], [-0.08, -0.34], [0.18, -0.4]]); horn(c, 0.36, 0.42, 34, 12.6, 2.8, -0.05); horn(c, 0.42, 0.4, 24, 12, 2.6, -0.05, "far"); horn(c, 0.82, 0.32, 62, 3.4, 2.6); } }),
  pachycephalosaurus: biped({ h: 28, w: 13.5, t: 48, tr: 26, n: 10, nw: 6, head: ["domed", 9.6, -16, 6.4], neck: 48, bend: 22, slope: 6, arm: { len: 11, s: 2.6 }, s: 11, extra: (c) => { horn(c, 0, 0.42, 150, 1.8, 1.6); horn(c, -0.05, 0.2, 172, 1.8, 1.5); horn(c, 0.84, 0.32, 80, 1.3, 1.2); } }),

  // Small plant-eaters on two legs
  heterodontosaurus: biped({ h: 26, w: 9.4, t: 54, tr: 22, n: 10, nw: 4.6, head: ["small", 9, -14, 6], neck: 46, bend: 26, arm: { len: 14, s: 2.6 }, s: 7.6 }),
  kulindadromeus: biped({ h: 25, w: 10, t: 55, tr: 22, n: 10, nw: 4.6, head: ["small", 8.4, -14, 5.6], neck: 46, bend: 26, arm: { len: 11, s: 2.4 }, s: 8, extra: (c) => { down(c, 0.52, 0.9, 1.7, 30); for (let i = 0; i < 9; i += 1) { const p = c.at(0.05 + i * 0.05, 0.5); c.lines.push({ kind: "plate", points: ellipse(p.x, p.y, 1.1, 0.6, 12) }); } } }),

  // Beaked plant-eaters
  iguanodon: ornithopod({ h: 24, w: 15.5, head: ["horse", 10.6, -14, 7], front: { s: 5.2 }, extra: (c) => { const [x] = c.shoulder(-0.5); c.add("near", spike(x + 0.4, 3.6, 40, 3.8, 1.5)); } }),
  parasaurolophus: ornithopod({ h: 25.5, w: 16, head: ["duck", 9.6, -18, 6], extra: (c) => { const [x, y] = c.local([0.5, 0.2]); c.add("near", tube([[x, y, 2.4], [x - 5.6, y + 4.4, 3], [x - 12, y + 5, 2.7], [x - 17, y + 2, 2]])); } }),
  maiasaura: ornithopod({ h: 25, w: 15.5, head: ["duck", 9.4, -18, 6.4], extra: (c) => { horn(c, 0.36, 0.4, 100, 1.4, 2.4); } }),
  edmontosaurus: ornithopod({ h: 25, w: 15.5, head: ["duck", 10.6, -16, 6.2], extra: (c) => { const [x, y] = c.local([0.16, 0.42]); c.add("near", closed([[x - 2.6, y - 1.6], [x - 2.2, y + 1.6], [x + 0.2, y + 2.6], [x + 2.4, y + 1], [x + 2.2, y - 1.4]], 4)); } }),

  // Living dinosaurs (drawn from the living birds)
  ostrich: { by: "height", free: ({ add, lines }) => {
    add("far", ...toes([1, 48], 11, { stride: -0.32, bend: 1.05, foot: 0.12 }));
    add("body", tube([[-26, 55, 6], [-14, 54, 22], [0, 53, 31], [14, 54, 24], [22, 60, 12], [25, 68, 5.4], [23, 80, 4.2], [25, 91, 4.4], [28, 96, 5]]));
    add("body", closed([[24, 96.6], [28, 100], [32, 98.6], [35, 95.8], [40, 93.8], [34.6, 92.6], [29, 92], [25, 93.4]]));
    add("near", ...toes([-1, 48], 12, { stride: 0.1, bend: 1.05, foot: 0.12 }));
    for (let i = 0; i < 11; i += 1) add("feather", tube([[-6 - i * 1.6, 44 + i * 1.4, 2], [-18 - i * 1.3, 42 + i * 1.6, 3.2], [-29 - i * 0.6, 44 + i * 1.6, 1.4]], 3));
    lines.push({ kind: "eye", points: ellipse(29.6, 97, 0.7, 0.7, 10) });
    return { axis: [[0, 0], [0, 100]] };
  } },
  chicken: { free: ({ add, lines }) => {
    add("far", tube([[2, 32, 8], [5, 20, 4], [3, 10, 3], [3, 3, 2.6]]), tube([[1, 2, 2.4], [10, 1, 1.6]]));
    add("body", tube([[-38, 64, 6], [-28, 56, 16], [-12, 46, 28], [8, 44, 36], [24, 50, 27], [33, 62, 15], [38, 74, 11], [41, 80, 11]]));
    add("body", [[45, 82], [54, 78.4], [45, 75.6]]);
    add("near", closed([[34, 84], [33, 92], [37, 89], [39, 95], [42, 89], [46, 92], [45, 83], [40, 80]], 4), ellipse(45, 72, 2.4, 4));
    add("near", tube([[-4, 32, 10], [0, 20, 4.4], [-4, 10, 3.2], [-4, 3, 2.8]]), tube([[-6, 2, 2.6], [5, 1, 1.6]]));
    for (let i = 0; i < 7; i += 1) add("feather", tube([[-26 - i, 52 + i * 2.6, 3], [-40 - i * 0.6, 58 + i * 5, 4.6], [-46 + i * 2, 64 + i * 6, 2]], 4));
    lines.push({ kind: "eye", points: ellipse(43, 82, 1.1, 1.1, 10) }, { kind: "mouth", points: smooth([[-14, 52], [-4, 36], [14, 38], [20, 48]], 4) });
    return { axis: smooth([[-38, 64], [-28, 57], [-12, 50], [8, 48], [24, 54], [33, 64], [41, 78], [54, 78.4]]).map(([x, y]) => [x, y]) };
  } },

  // Not dinosaurs
  dimetrodon: quad({ h: 13, w: 11, t: 50, tr: 32, n: 5, a: 4, a2: 0, slope: 0, tail: -4, chest: 0.94, nw: 0.62, head: ["hunter", 13, -6, 8], hind: { kind: "pillar", s: 5.6, gap: 3, far: 0.36, near: -0.24, knee: 0.3 }, front: { s: 5.2, gap: 3, drop: -0.4, far: 0.3, near: -0.24, knee: -0.3 },
    extra: (c) => { sail(c, 0.47, 0.83, 24, (f) => Math.pow(Math.sin(Math.PI * Math.min(1, f * 0.98 + 0.01)), 0.6)); for (let i = 1; i < 11; i += 1) { const p = c.at(0.47 + i * 0.033, 0.7); const f = Math.pow(Math.sin((Math.PI * i) / 11), 0.6) * 23; c.lines.push({ kind: "mouth", points: [[p.x, p.y], [p.x + p.nx * f * 0.3, p.y + f]] }); } } }),
  pteranodon: { by: "wingspan", free: ({ add, lines }) => {
    for (const s of [-1, 1]) add("body", closed([[0, 23], [s * 9, 26], [s * 17, 30], [s * 32, 27], [s * 50, 20], [s * 34, 21.4], [s * 20, 19], [s * 10, 12], [s * 4, 8], [0, 9]], 5).filter(([x]) => Math.abs(x) <= 50));
    add("near", tube([[0, 7, 1.6], [0, 13, 5], [0, 21, 6], [0, 26, 3.4]]), closed([[-1.8, 26], [-1.4, 31], [0, 36], [1.4, 31], [1.8, 26], [0, 12.6]], 5), tube([[-1.2, 9, 1.4], [-3, 3, 0.8]]), tube([[1.2, 9, 1.4], [3, 3, 0.8]]));
    lines.push({ kind: "eye", points: ellipse(0.9, 26, 0.35, 0.35, 8) }, { kind: "eye", points: ellipse(-0.9, 26, 0.35, 0.35, 8) });
    return { axis: [[-50, 20], [50, 20]] };
  } },
  quetzalcoatlus: { by: "wingspan", free: ({ add, lines }) => {
    for (const s of [-1, 1]) add("body", closed([[0, 27], [s * 8, 30], [s * 15, 34], [s * 30, 31], [s * 50, 25], [s * 33, 24], [s * 19, 20], [s * 9, 13], [s * 4, 9], [0, 10]], 5).filter(([x]) => Math.abs(x) <= 50));
    add("near", tube([[0, 8, 1.6], [0, 14, 5], [0, 23, 6], [0, 29, 3], [0, 42, 2.4]]), closed([[-1.6, 41], [-1.2, 46], [0, 48.5], [1.2, 46], [1.6, 41], [0, 24.6]], 5), tube([[-1.2, 10, 1.4], [-3, 3, 0.8]]), tube([[1.2, 10, 1.4], [3, 3, 0.8]]));
    lines.push({ kind: "eye", points: ellipse(0.8, 42, 0.32, 0.32, 8) }, { kind: "eye", points: ellipse(-0.8, 42, 0.32, 0.32, 8) });
    return { axis: [[-50, 25], [50, 25]] };
  } },
  elasmosaurus: { free: ({ add, lines }) => {
    const line = [[-24, 13, 1], [-18, 13.4, 3.4], [-8, 14, 9.6], [4, 14.4, 12.6], [14, 14.6, 8.4], [22, 15.4, 4.4], [38, 18, 3], [56, 21, 2.3], [70, 22, 2]];
    add("far", closed([[12, 13], [16, 9], [22, 2], [23, 0.8], [18, 3], [10, 10]], 4), closed([[-10, 12], [-9, 8], [-14, 2.6], [-17, 1.4], [-15, 5], [-13, 11]], 4));
    add("body", tube(line), closed([[69, 23.4], [72, 24], [75, 22.8], [77.4, 21.6], [75, 20.9], [70, 20.8]], 4));
    add("near", closed([[6, 12], [11, 11], [14, 4], [13, 0], [9.6, 3], [5, 9]], 4), closed([[-6, 12], [-4, 9], [-7, 3], [-10, 0.6], [-10.4, 4], [-9.4, 10]], 4));
    lines.push({ kind: "eye", points: ellipse(72.6, 22.9, 0.4, 0.4, 8) });
    return { axis: smooth([...line, [77.4, 21.6, 1]]).map(([x, y]) => [x, y]) };
  } },
  mosasaurus: { free: ({ add, lines }) => {
    const line = [[-52, 5, 0.8], [-42, 9, 4], [-28, 11.6, 6.4], [-10, 12, 10], [8, 12, 13], [22, 12, 10.4], [31, 12, 7]];
    add("far", closed([[19, 9], [23, 6], [25, 1.6], [20, 3], [15, 8]], 4));
    add("body", tube(line), closed([[-46, 8], [-42, 15], [-38, 19.6], [-34, 19], [-35, 12], [-40, 8]], 4), closed([[29, 15.4], [34, 16], [40, 14], [46, 12.4], [46.6, 11], [40, 9.4], [34, 8], [29, 8.6]], 5));
    add("near", closed([[13, 8.4], [18, 7], [18, 1.6], [15.6, 0], [12, 3], [9, 7.6]], 4), closed([[-10, 8.4], [-7, 7], [-9, 2], [-12, 1.2], [-13, 4], [-13, 8]], 4));
    lines.push({ kind: "eye", points: ellipse(34.4, 13.2, 0.7, 0.7, 10) }, { kind: "mouth", points: smooth([[46, 11.4], [40, 11], [33.6, 10.4]], 4) });
    return { axis: smooth([...line, [46.6, 11.2, 1]]).map(([x, y]) => [x, y]) };
  } },
  ichthyosaurus: { free: ({ add, lines }) => {
    const line = [[-50, 6, 0.6], [-40, 12, 5], [-26, 15.6, 11], [-6, 16.6, 20], [12, 16.6, 22], [25, 16.4, 15], [32, 16, 10]];
    add("far", closed([[14, 9], [18, 5], [18, 0.8], [13, 2.4], [9, 8]], 4));
    add("body", tube(line), closed([[-43, 11], [-44, 20], [-49, 29], [-41, 23], [-36, 13]], 4), closed([[-8, 25], [-12, 34], [-3, 30], [6, 26]], 4), closed([[30, 21], [35, 20.6], [40, 17.4], [53, 15.4], [53, 14.4], [40, 13.4], [34, 11.6], [30, 12]], 5));
    add("near", closed([[8, 8.6], [13, 7.4], [12, 1], [8, 0], [5, 4], [4, 8]], 4), closed([[-20, 11], [-17, 9.6], [-20, 4], [-24, 5], [-23, 10]], 4));
    lines.push({ kind: "eye", points: ellipse(34.6, 17, 1.5, 1.5, 14) }, { kind: "mouth", points: smooth([[53, 14.9], [44, 14.8], [38, 14.4]], 4) });
    return { axis: smooth([...line, [53, 15, 1]]).map(([x, y]) => [x, y]) };
  } },
});

// How four of them were pictured before. Same length along the body, another idea of the animal.
export const OLD_PLANS = Object.freeze({
  // Mounted 1915: standing upright with the tail on the ground.
  tyrannosaurus: biped({ h: 31, w: 15, t: 50, tr: 25, n: 10, head: ["tyrant", 12, -4, 9.6], neck: 74, bend: 40, slope: 58, arm: { len: 6, s: 2.2, fingers: 2, angle: -40 }, s: 15,
    tail: [[9, -30, 11], [12, -40, 7.4], [15, -36, 4.4], [16, -6, 0.8]], extra: null }),
  // From 1915 until the finds of 2014 and later: an ordinary big meat-eater with a sail.
  spinosaurus: biped({ h: 27, w: 12.5, t: 50, tr: 26, n: 12, head: ["hunter", 12, -6, 6.6], neck: 58, bend: 24, slope: 26, arm: { len: 10, s: 3 }, s: 12,
    tail: [[9, -28, 9], [12, -36, 6], [15, -34, 3.6], [16, -8, 0.8]], extra: (c) => sail(c, 0.44, 0.78, 11.5, (f) => Math.pow(Math.sin(Math.PI * Math.min(1, f * 0.98 + 0.01)), 0.7)) }),
  // The raptor of older books and films: bare skin.
  deinonychus: biped({ h: 26.5, w: 10, t: 54, tr: 22, n: 13, nw: 4.6, head: ["hunter", 12, -10, 5.8], neck: 50, bend: 28, arm: { len: 15, s: 2.8 }, tw: 0.34, hind: { kind: "toes", s: 9, claw: true } }),
  // The sculptures of 1854: a heavy four-legged beast with the thumb spike on its nose.
  iguanodon: quad({ h: 24, w: 22, t: 42, tr: 33, n: 9, a: 10, a2: 12, slope: -2, tail: -12, chest: 0.9, nw: 0.56, head: ["wide", 12, -14, 9], hs: 11, front: { s: 8.6, gap: 2.4, drop: -0.45, far: 0.2, near: -0.1, knee: -0.1 }, extra: (c) => { horn(c, 0.82, 0.3, 72, 4.4, 2.6); } }),
});

const cache = new Map();
/**
 * One drawing, scaled so that its measured line is exactly 1 long: { parts: [{ layer, points }], lines,
 * axis, box, hipHeight, by }. The box leaves the feathers out. by: what is measured (length, height, wingspan).
 */
export function drawing(id, old = false) {
  const key = `${id}${old ? ":old" : ""}`;
  if (cache.has(key)) return cache.get(key);
  const plan = (old ? OLD_PLANS : PLANS)[id];
  if (!plan) return null;
  const raw = assemble(plan);
  const k = 1 / lineLength(raw.axis);
  const solid = bounds(raw.parts.filter((p) => p.layer !== "feather").map((p) => p.points));
  const floats = Boolean(plan.free) && solid.bottom > 0.5; // fliers and swimmers are not standing
  const shift = ([x, y]) => [(x - solid.left) * k, floats ? (y - solid.bottom) * k : Math.max(0, y) * k];
  const parts = raw.parts.map((p) => Object.freeze({ layer: p.layer, points: p.points.map(shift) }));
  const result = Object.freeze({
    by: plan.by ?? "length",
    parts: Object.freeze(parts),
    lines: Object.freeze(raw.lines.map((l) => ({ kind: l.kind, points: l.points.map(shift) }))),
    axis: raw.axis.map(shift),
    hipHeight: raw.hipHeight ? raw.hipHeight * k : null,
    box: bounds(parts.filter((p) => p.layer !== "feather").map((p) => p.points)),
    outer: bounds(parts.map((p) => p.points)),
  });
  cache.set(key, result);
  return result;
}
