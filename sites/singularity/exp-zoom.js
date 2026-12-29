// Experiment 4: go closer and closer, until the theory has nothing more to say.
import { curvature, curvatureCore, limitRadius, mapFactor, PLANCK, stretch, tide } from "./physics.js?v=95943540a7";
import { length, number } from "./format.js?v=95943540a7";
import { dice, INK, TAU } from "./view.js?v=95943540a7";

const G0 = 9.80665;
const BODY = 1.8;
/** Things to compare the distance with: [metres, name]. */
export const SIZES = Object.freeze([
  [9e12, "neptune"], [1.5e11, "earthSun"], [1.4e9, "sun"], [1.27e7, "earth"], [1.57e6, "sweden"], [1e4, "city"], [100, "field"], [1.8, "human"],
  [0.01, "nail"], [1e-4, "hair"], [2e-6, "bacterium"], [1e-10, "atom"], [1.7e-15, "proton"],
]);
export const nearest = (r) => SIZES.reduce((a, b) => (Math.abs(Math.log(b[0] / r)) < Math.abs(Math.log(a[0] / r)) ? b : a));
const random = dice(11);
const CLOUD = Array.from({ length: 260 }, () => {
  const a = random() * TAU;
  const r = Math.sqrt(random());
  return [r * Math.cos(a), r * Math.sin(a)];
});
const log = Math.log10;
export const range = (M) => [log(6 * M), log(limitRadius(M) / 1000)];
export const place = (s, M) => {
  const [from, to] = range(M);
  return 10 ** (from + (to - from) * s.way);
};

export default {
  id: "zoom",
  make: (old) => ({ way: 0, core: old?.core ?? "einstein" }),
  step(s, dt, ctx) {
    const before = place(s, ctx.M);
    s.way = Math.min(1, s.way + dt / 16);
    const now = place(s, ctx.M);
    if (before > 2 * ctx.M && now <= 2 * ctx.M) return "horizon";
    if (before > limitRadius(ctx.M) && now <= limitRadius(ctx.M)) return "limit";
    return null;
  },
  done: (s) => s.way >= 1,
  controls: (s, ctx, ui) => [
    ui.slider("way", ctx.x.way, { min: 0, max: 100, step: 0.25, value: () => s.way * 100, text: () => length(place(s, ctx.M), ctx.t), set: (v) => { s.way = v / 100; } }),
    ui.choice("core", ctx.x.core, ctx.x.cores, () => s.core, (v) => { s.core = v; }),
  ],
  hud(s, ctx) {
    const r = place(s, ctx.M);
    const beyond = r < limitRadius(ctx.M);
    const [long, thin] = stretch(6 * ctx.M, r);
    const pull = tide(r, ctx.M, BODY) / G0;
    return [
      ["distance", length(r, ctx.t), `${ctx.x.like} ${ctx.x.sizes[nearest(r)[1]]}`],
      ["tide", beyond ? "?" : `${number(pull, ctx.t, 2)} g`, ctx.x.tideNote],
      ["shape", beyond ? "?" : `${number(long, ctx.t, 2)} ×`, beyond ? "" : `${ctx.x.thin} ${number(1 / thin, ctx.t, 2)} ×`],
      ["share", `${number((s.core === "core" ? curvatureCore(r, ctx.M) : curvature(r, ctx.M)) * PLANCK ** 4, ctx.t, 2)}`, ctx.x.shareNote],
    ];
  },
  say(s, ctx) {
    const r = place(s, ctx.M);
    if (r < limitRadius(ctx.M)) return ctx.x.say[s.core === "core" ? 4 : 3];
    return ctx.x.say[r > 2 * ctx.M ? 0 : r > ctx.M * 1e-4 ? 1 : 2];
  },
  draw(p, s, ctx) {
    const m = p.main;
    const { M } = ctx;
    const r = place(s, M);
    const [cx, cy] = [m.x + m.w / 2, m.y + m.h * 0.62];
    const at = Math.min(m.w * 0.42, m.h * 0.34);
    // Every step outwards is a tenfold distance; the traveller always stands on the same circle.
    const ring = (metres) => at * 1.5 ** log(metres / r);
    const limit = limitRadius(M);
    p.clip(m, () => {
      const far = Math.hypot(m.w, m.h);
      p.circle(cx, cy, ring(2 * M) < far * 3 ? ring(2 * M) : far * 3, { fill: "#000", alpha: 0.6 });
      for (let k = Math.ceil(log(r) - 12); k < log(r) + 6; k += 1) {
        const size = ring(10 ** k);
        if (size > 6 && size < far) p.circle(cx, cy, size, { stroke: INK.flow, width: 1, alpha: 0.28 });
      }
      for (const [metres, name] of SIZES) {
        const size = ring(metres);
        if (size < at * 0.3 || size > cy - m.y - 8) continue;
        p.circle(cx, cy, size, { stroke: INK.dim, width: 1, dash: [3, 5], alpha: 0.7 });
        p.label(ctx.x.sizes[name], cx - size * 0.72, cy - size * 0.72, { color: INK.dim, box: m, size: p.font - 1 });
      }
      if (ring(limit) > 5) {
        p.circle(cx, cy, Math.min(ring(limit), far * 3), { fill: s.core === "core" ? INK.free : INK.point, alpha: 0.16 });
        p.circle(cx, cy, ring(limit), { stroke: s.core === "core" ? INK.free : INK.point, width: 2, dash: [8, 6] });
      }
      if (ring(2 * M) < far) {
        p.circle(cx, cy, ring(2 * M), { stroke: INK.horizon, width: 2.5 });
        p.label(ctx.t.word.horizon, cx + ring(2 * M) * 0.72, cy - ring(2 * M) * 0.72, { color: INK.horizon, box: m });
      }
      p.circle(cx, cy, 4, { fill: s.core === "core" ? INK.free : INK.point });
      p.label(s.core === "core" ? ctx.x.coreWord : ctx.t.word.singularity, cx, cy + 22, { color: s.core === "core" ? INK.free : INK.point, box: m });
      // The cloud of dust: the true numbers stand beside the picture, the drawing is scaled down.
      const [long, thin] = stretch(6 * M, r);
      const height = at * (0.2 + 0.4 * (1 - 1 / (1 + 0.35 * log(long))));
      const width = Math.max(1.2, at * 0.2 * thin ** 0.35);
      const y = cy - at;
      if (r > limit) for (const [a, b] of CLOUD) p.circle(cx + a * width, y + b * height, 1.7, { fill: INK.star, alpha: 0.9 });
      else p.label("?", cx, y + 10, { size: 34, bold: true, color: INK.light, box: m });
    });

    const [from, to] = range(M);
    const top = log(curvature(10 ** to, M)) + 6;
    const bottom = log(curvature(10 ** from, M)) - 8;
    const d = p.diagram({ x: [from + 0.6, to], y: [bottom, top], xLabel: ctx.x.closer, yLabel: ctx.x.curve });
    const rows = Array.from({ length: 481 }, (_, i) => from + ((to - from) * i) / 480);
    p.path([[d.px(log(limit)), d.y], [d.px(to), d.y], [d.px(to), d.y + d.h], [d.px(log(limit)), d.y + d.h]], { fill: INK.point, alpha: 0.14 });
    p.path([[d.px(log(2 * M)), d.y], [d.px(log(2 * M)), d.y + d.h]], { stroke: INK.horizon, width: 1.5, dash: [4, 4] });
    // The map's number has another unit, so only its shape can be compared.
    p.clip(d.box, () => p.path(rows.map((x) => [d.px(x), d.py(bottom + 7 + 9 * Math.min(4, Math.max(0, log(mapFactor(10 ** x, M)))) )]).concat(), { stroke: INK.horizon, width: 2 }));
    p.path(rows.map((x) => [d.px(x), d.py(log(curvature(10 ** x, M)))]), { stroke: INK.star, width: 3, alpha: s.core === "core" ? 0.35 : 1 });
    if (s.core === "core") p.path(rows.map((x) => [d.px(x), d.py(log(curvatureCore(10 ** x, M)))]), { stroke: INK.free, width: 3 });
    p.label(ctx.x.unknown, d.px(to), d.py((bottom + top) / 2), { color: INK.point, align: "right", size: p.font - 1 });
    p.label(ctx.x.mapLine, d.px(log(limit)), d.py(bottom + 7) - 8, { color: INK.horizon, align: "right", size: p.font - 1 });
    const now = s.core === "core" ? curvatureCore(r, M) : curvature(r, M);
    p.circle(d.px(log(r)), d.py(log(now)), 6, { fill: INK.text });
  },
};
