// Experiment 5: a spinning hole, where the singularity is a ring.
import { ergo, kerr, spheroid } from "./physics.js?v=95943540a7";
import { length, percent, time } from "./format.js?v=95943540a7";
import { INK, TAU } from "./view.js?v=95943540a7";

const clampTilt = (x) => Math.max(-1.45, Math.min(1.45, x));

export default {
  id: "spin",
  drags: true,
  make: (old) => ({ a: old?.a ?? 0.7, turn: 0.4, tilt: 0.45, show: old?.show ?? { ergo: true, outer: true, inner: true } }),
  step(s, dt) {
    s.turn += dt * 0.25;
    return null;
  },
  done: () => false,
  drag(s, dx, dy) {
    s.turn += dx * 0.01;
    s.tilt = clampTilt(s.tilt + dy * 0.01);
  },
  key(s, key) {
    const move = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[key];
    if (move) this.drag(s, ...move);
    return Boolean(move);
  },
  controls: (s, ctx, ui) => [
    ui.slider("a", ctx.x.spin, { min: 0, max: 120, step: 1, value: () => s.a * 100, text: (v) => percent(v / 100, ctx.t), set: (v) => { s.a = v / 100; } }),
    ui.checks("show", ctx.x.show, ctx.x.layers, s.show),
  ],
  hud(s, ctx) {
    const k = kerr(s.a);
    return [
      ["ring", s.a === 0 ? "0 m" : length(2 * k.ring * ctx.M, ctx.t), s.a === 0 ? ctx.x.point : ""],
      ["outer", k.outer === null ? ctx.x.none : length(2 * Math.hypot(k.outer, s.a) * ctx.M, ctx.t)],
      ["inner", k.inner === null || s.a === 0 ? ctx.x.none : length(2 * Math.hypot(k.inner, s.a) * ctx.M, ctx.t)],
      ["period", k.period === null ? "–" : time(k.period * ctx.T, ctx.t), k.period === null ? "" : ctx.x.periodNote],
    ];
  },
  say: (s, ctx) => ctx.x.say[s.a === 0 ? 0 : s.a < 0.9 ? 1 : s.a < 1 ? 2 : s.a === 1 ? 3 : 4],
  draw(p, s, ctx) {
    const m = p.main;
    const [cx, cy] = [m.x + m.w / 2, m.y + m.h / 2];
    const scale = (Math.min(m.w, m.h) / 2 - 26) / 2.35;
    const [ct, st, cp, sp] = [Math.cos(s.turn), Math.sin(s.turn), Math.cos(s.tilt), Math.sin(s.tilt)];
    /** Height is along the axis of rotation. Returns [x, y, depth]. */
    const see = (x, y, z) => {
      const [u, v] = [x * ct - z * st, x * st + z * ct];
      return [cx + u * scale, cy - (y * cp - v * sp) * scale, y * sp + v * cp];
    };
    const wire = (surface, color, strong) => {
      const lines = [];
      for (let i = 1; i < 8; i += 1) lines.push(Array.from({ length: 49 }, (_, j) => surface((i * Math.PI) / 8, (j / 48) * TAU)));
      for (let j = 0; j < 12; j += 1) lines.push(Array.from({ length: 25 }, (_, i) => surface((i * Math.PI) / 24, (j / 12) * TAU)));
      for (const line of lines) {
        for (let i = 1; i < line.length; i += 1) {
          const near = (line[i][2] + 2.2) / 4.4;
          p.path([line[i - 1], line[i]], { stroke: color, width: 1.2, alpha: strong * (0.2 + 0.8 * Math.max(0, near)) });
        }
      }
    };
    const { a } = s;
    const k = kerr(a);
    const surface = (radius) => (angle, turn) => {
      const [axis, height] = spheroid(radius(angle), a, angle);
      return see(axis * Math.cos(turn), height, axis * Math.sin(turn));
    };
    p.clip(m, () => {
      if (k.outer !== null) {
        if (s.show.ergo && a > 0) wire(surface((angle) => ergo(a, angle)), INK.flow, 0.45);
        if (s.show.outer) wire(surface(() => k.outer), INK.horizon, 0.75);
        if (s.show.inner && k.inner > 0.01) wire(surface(() => k.inner), INK.free, 0.75);
      }
      const ring = Array.from({ length: 73 }, (_, i) => see(a * Math.cos((i / 72) * TAU), 0, a * Math.sin((i / 72) * TAU)));
      p.path([see(0, -2.25, 0), see(0, 2.25, 0)], { stroke: INK.dim, width: 1, dash: [4, 5] });
      if (a > 0) {
        p.path(ring, { stroke: INK.point, width: 10, alpha: 0.25 });
        p.path(ring, { stroke: INK.point, width: 4 });
      } else p.circle(cx, cy, 5, { fill: INK.point });
      p.label(ctx.x.ringWord[a > 0 ? 1 : 0], cx, m.y + m.h - 12, { color: INK.point, box: m, bold: true });
    });

    const d = p.diagram({ x: [0, 1.2], y: [0, 2.15], xLabel: ctx.x.spin, yLabel: ctx.x.size });
    const curve = (f, to = 1) => Array.from({ length: 101 }, (_, i) => Math.sin((i / 100) * (Math.PI / 2)) * to).map((x) => [d.px(x), d.py(f(x))]);
    p.path([[d.px(1), d.y], [d.px(1.2), d.y], [d.px(1.2), d.y + d.h], [d.px(1), d.y + d.h]], { fill: INK.point, alpha: 0.14 });
    p.path(curve((x) => kerr(x).outer), { stroke: INK.horizon, width: 3 });
    p.path(curve((x) => kerr(x).inner), { stroke: INK.free, width: 3 });
    p.path([[d.px(a), d.y], [d.px(a), d.y + d.h]], { stroke: INK.text, width: 1.5 });
    if (k.outer !== null) {
      p.circle(d.px(a), d.py(k.outer), 5, { fill: INK.horizon });
      p.circle(d.px(a), d.py(k.inner), 5, { fill: INK.free });
    }
    p.label(ctx.x.outerWord, d.px(0.04), d.py(1.8), { color: INK.horizon, align: "left", size: p.font - 1 });
    p.label(ctx.x.innerWord, d.px(0.04), d.py(0.2), { color: INK.free, align: "left", size: p.font - 1 });
    p.label(ctx.x.naked, d.px(1.2), d.y + 14, { color: INK.point, align: "right", size: p.font - 1 });
  },
};

