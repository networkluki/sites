// Experiment 1: a star falls in on itself.
import { collapse, density, seconds } from "./physics.js?v=552a65621e";
import { fill, length, number, time } from "./format.js?v=552a65621e";
import { dice, INK, TAU } from "./view.js?v=552a65621e";

const NUCLEUS = 2.3e17; // kg/m³, the density of an atomic nucleus
const random = dice(3);
const DUST = Array.from({ length: 900 }, () => {
  const z = 2 * random() - 1;
  const a = random() * TAU;
  const s = Math.sqrt(1 - z * z);
  return { x: s * Math.cos(a), y: z, z: s * Math.sin(a), u: Math.cbrt(random()) };
});

export default {
  id: "collapse",
  make: (old) => ({ start: old?.start ?? 4, star: collapse(2 * (old?.start ?? 4)), eta: 0, turn: 0 }),
  step(s, dt) {
    const before = s.eta;
    s.eta = Math.min(Math.PI, s.eta + dt * 0.3);
    s.turn += dt * 0.12;
    if (before < s.star.birth && s.eta >= s.star.birth) return "birth";
    if (before < s.star.crossing && s.eta >= s.star.crossing) return "inside";
    return null;
  },
  done: (s) => s.eta >= Math.PI,
  controls: (s, ctx, ui) => [
    ui.slider("moment", ctx.x.moment, { min: 0, max: 100, step: 0.5, value: () => (s.eta / Math.PI) * 100, text: (v) => time(s.star.time((v / 100) * Math.PI) * ctx.T, ctx.t), set: (v) => { s.eta = (v / 100) * Math.PI; } }),
    ui.slider("start", ctx.x.start, { min: 1.5, max: 8, step: 0.5, value: () => s.start, text: (v) => fill(ctx.x.startText, { n: number(v, ctx.t) }), set: (v) => { s.start = v; s.star = collapse(2 * v); s.eta = 0; } }),
  ],
  hud(s, ctx) {
    const R = s.star.radius(s.eta);
    const rho = density(ctx.suns, R);
    const over = s.eta >= Math.PI;
    return [
      ["left", time((s.star.total - s.star.time(s.eta)) * ctx.T, ctx.t)],
      ["size", over ? "0 m" : length(2 * R * ctx.M, ctx.t)],
      ["density", over ? "∞" : `${number(rho, ctx.t)} kg/m³`, rho >= NUCLEUS / 10 && !over ? fill(ctx.x.nucleus, { n: number(rho / NUCLEUS, ctx.t, 2) }) : ""],
      ["horizon", s.eta <= s.star.birth ? ctx.x.none : length(4 * ctx.M * (s.star.horizon(s.eta) / 2), ctx.t)],
    ];
  },
  say(s, ctx) {
    const { star, eta } = s;
    return ctx.x.say[eta >= Math.PI ? 3 : eta >= star.crossing ? 2 : eta >= star.birth ? 1 : 0];
  },
  draw(p, s, ctx) {
    const { star, eta } = s;
    const m = p.main;
    const [cx, cy] = [m.x + m.w / 2, m.y + m.h / 2 + 6];
    const R = star.radius(eta);
    // The camera moves in while the star shrinks, but slower than the star does.
    const scale = (Math.min(m.w, m.h) / 2 - 26) / Math.max(Math.sqrt(R * star.R0), 2.7);
    const dot = Math.min(1, 0.35 + (R * scale) / 130);
    const H = star.horizon(eta);
    const { g } = p;
    p.clip(m, () => {
      const inside = eta >= star.crossing;
      if (inside) p.circle(cx, cy, 2 * scale, { fill: "#000" });
      if (R * scale > 1) {
        const glow = g.createRadialGradient(cx, cy, 0, cx, cy, R * scale * 1.08);
        glow.addColorStop(0, "#ffd9a066");
        glow.addColorStop(0.85, "#ff9d3c33");
        glow.addColorStop(1, "#ff9d3c00");
        p.circle(cx, cy, R * scale * 1.08, { fill: glow });
      }
      const [c, sn] = [Math.cos(s.turn), Math.sin(s.turn)];
      for (const d of DUST) {
        const r = star.shell(star.chi0 * d.u, eta);
        const x = d.x * c - d.z * sn;
        const z = d.x * sn + d.z * c;
        p.circle(cx + x * r * scale, cy + d.y * r * scale, dot * (1.1 + 0.8 * (z + 1)), { fill: r < H ? INK.horizon : d.u < 0.5 ? INK.hot : INK.star, alpha: 0.35 + 0.3 * (z + 1) });
      }
      if (H > 0.02) {
        p.circle(cx, cy, H * scale, { stroke: INK.horizon, width: 2.5, dash: inside ? [] : [6, 5] });
        p.label(ctx.t.word.horizon, cx, cy - H * scale - 8, { color: INK.horizon, box: m });
      }
      if (eta >= Math.PI) {
        p.circle(cx, cy, 4, { fill: INK.point });
        p.label(ctx.t.word.singularity, cx, cy + 22, { color: INK.point, box: m });
      }
    });

    const d = p.diagram({ x: [0, star.R0 * 1.04], y: [0, star.total * 1.14], xLabel: ctx.t.word.distance, yLabel: ctx.t.word.time });
    const point = (r, e) => [d.px(r), d.py(star.time(e))];
    const upTo = (from, to, r) => Array.from({ length: 61 }, (_, i) => from + ((to - from) * i) / 60).map((e) => point(r(e), e));
    p.path([...upTo(0, Math.PI, star.radius), [d.px(0), d.py(0)]], { fill: INK.star, alpha: 0.13 });
    p.path(upTo(0, Math.PI, star.radius), { stroke: INK.star, width: 2, alpha: 0.35 });
    if (eta > 0) p.path(upTo(0, eta, star.radius), { stroke: INK.star, width: 3 });
    for (const sent of [star.birth - 0.8, star.birth - 0.3, star.birth + 0.3, star.birth + 0.75]) {
      if (sent < 0 || sent > eta) continue;
      const end = Math.min(eta, sent + star.chi0, Math.PI);
      if (end > sent) p.path(upTo(sent, end, (e) => star.ray(sent, e) ?? 0), { stroke: sent < star.birth ? INK.free : INK.light, width: 1.6 });
    }
    if (eta > star.birth) {
      p.path(upTo(star.birth, Math.min(eta, star.crossing), star.horizon), { stroke: INK.horizon, width: 3 });
      if (eta > star.crossing) p.path([point(2, star.crossing), [d.px(2), eta >= Math.PI ? d.y : d.py(star.time(eta))]], { stroke: INK.horizon, width: 3 });
    }
    if (eta >= Math.PI) p.zigzag(d.px(0), d.py(star.total), d.y);
    p.path([[d.x, d.py(star.time(eta))], [d.x + d.w, d.py(star.time(eta))]], { stroke: INK.text, width: 1, alpha: 0.5 });
    p.label(ctx.x.surface, d.px(star.R0 * 0.97), d.py(star.total * 0.12), { color: INK.star, align: "right", size: p.font - 1 });
  },
};
export const lastTime = (suns, start) => collapse(2 * start).total * seconds(suns);
