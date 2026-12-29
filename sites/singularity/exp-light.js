// Experiment 3: a flash of light from a lamp that falls with space.
import { escapeShare, flow, newRay, rayEscapes, rayStep } from "./physics.js?v=552a65621e";
import { length, number, percent } from "./format.js?v=552a65621e";
import { drawHole, INK, makeRiver, TAU } from "./view.js?v=552a65621e";

const RAYS = 64;
const FAR = 9;
const flash = (r) => Array.from({ length: RAYS }, (_, i) => {
  const psi = ((i + 0.5) / RAYS) * TAU;
  const side = psi > Math.PI ? -1 : 1;
  const angle = side > 0 ? psi : TAU - psi;
  return { ray: newRay(r, angle), side, free: rayEscapes(r, angle), trail: [[r, 0]] };
});
const ended = (x) => x.ray.r <= 0.03 || x.ray.r >= FAR;

export default {
  id: "light",
  make: (old) => ({ lamp: old?.lamp ?? 3, clock: 0, rays: flash(old?.lamp ?? 3), river: makeRiver(160, 9) }),
  step(s, dt) {
    const h = dt * 1.1;
    s.clock += h;
    s.river.step(h);
    for (const x of s.rays) {
      if (ended(x)) continue;
      x.ray = rayStep(x.ray, h);
      x.trail.push([x.ray.r, x.ray.phi]);
      if (x.trail.length > 400) x.trail = x.trail.filter((_, i) => i % 2 === 0);
    }
    return this.done(s) ? "end" : null;
  },
  done: (s) => s.clock > 14 || s.rays.every(ended),
  controls: (s, ctx, ui) => [
    ui.slider("lamp", ctx.x.lamp, { min: 0.2, max: 2.5, step: 0.05, value: () => s.lamp / 2, text: (v) => `${number(v, ctx.t)} × ${ctx.x.radius}`, set: (v) => { s.lamp = v * 2; s.clock = 0; s.rays = flash(s.lamp); } }),
    ui.button("again", ctx.x.again, () => { s.clock = 0; s.rays = flash(s.lamp); }, true),
  ],
  hud: (s, ctx) => {
    const v = flow(s.lamp);
    return [
      ["where", length(s.lamp * ctx.M, ctx.t), ctx.x.place[s.lamp > 2 ? 0 : s.lamp === 2 ? 1 : 2]],
      ["flow", `${number(v, ctx.t, 2)} × c`],
      ["out", `${number(1 - v, ctx.t, 2)} × c`.replace("-", "−"), ctx.x.outNote[v < 1 ? 0 : v > 1 ? 2 : 1]],
      ["share", percent(escapeShare(s.lamp), ctx.t, 1)],
    ];
  },
  say: (s, ctx) => ctx.x.say[s.lamp > 3 ? 0 : s.lamp > 2 ? 1 : s.lamp === 2 ? 2 : 3],
  draw(p, s, ctx) {
    const m = p.main;
    const [cx, cy] = [m.x + m.w / 2, m.y + m.h / 2];
    const scale = (Math.min(m.w, m.h) / 2 - 10) / 5.6;
    p.clip(m, () => {
      drawHole(p, cx, cy, scale, ctx.t);
      s.river.draw(p, cx, cy, scale, 0.35);
      for (const x of s.rays) {
        const at = ([r, phi]) => [cx + r * Math.cos(phi) * scale, cy - x.side * r * Math.sin(phi) * scale];
        const color = x.free ? INK.free : INK.light;
        p.path(x.trail.map(at), { stroke: color, width: 1, alpha: 0.4 });
        if (!ended(x)) p.circle(...at([x.ray.r, x.ray.phi]), 2.6, { fill: color });
      }
      p.circle(cx + s.lamp * scale, cy, 6, { fill: INK.hot });
      p.label(ctx.x.lampWord, cx + s.lamp * scale, cy - 13, { box: m, bold: true });
    });

    const d = p.diagram({ x: [0, 6], y: [0, 6], xLabel: ctx.t.word.distance, yLabel: ctx.t.word.time });
    p.path([[d.px(0), d.y + d.h], [d.px(0), d.y], [d.px(2), d.y], [d.px(2), d.y + d.h]], { fill: INK.horizon, alpha: 0.12 });
    p.path([[d.px(2), d.y], [d.px(2), d.y + d.h]], { stroke: INK.horizon, width: 2 });
    p.zigzag(d.px(0), d.y + d.h, d.y);
    p.clip(d.box, () => {
      // Light cones: where light can go during the next moment.
      for (const r of [1, 2, 3, 4.2, 5.4]) {
        const v = flow(r);
        const t = 0.45;
        for (const from of [0.35, 2.3, 4.25]) p.path([[d.px(r), d.py(from)], [d.px(r - (1 + v) * t), d.py(from + t)], [d.px(r + (1 - v) * t), d.py(from + t)]], { fill: INK.flow, alpha: 0.4 });
      }
      for (const dir of [1, -1]) {
        let r = s.lamp;
        const line = [[d.px(r), d.py(0)]];
        for (let c = 0; c < Math.min(s.clock, 6) && r > 0.03 && r < 7; c += 0.02) {
          r += (dir - flow(r)) * 0.02;
          line.push([d.px(Math.max(r, 0)), d.py(c + 0.02)]);
        }
        p.path(line, { stroke: dir > 0 && s.lamp > 2 ? INK.free : INK.light, width: 3 });
      }
    });
    p.circle(d.px(s.lamp), d.py(0), 5, { fill: INK.hot });
  },
};
