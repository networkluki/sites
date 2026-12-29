// Experiment 4: 200 futures from the same start, to show where forecasts stop being useful.
import { fill, number, percent } from "./format.js?v=ed7b40eb39";
import { FUTURES, futures, MOMENTS, YEARS } from "./model.js?v=ed7b40eb39";
import { INK } from "./view.js?v=ed7b40eb39";

export const KINDS = ["wall", "roof", "steady"];
const COLOR = { wall: INK.bad, roof: INK.human, steady: INK.good };
const memory = { key: "", all: null };
export function allOf(s) {
  const key = [s.returns, s.spread, s.roof].join();
  if (memory.key !== key) Object.assign(memory, { key, all: futures(s) });
  return memory.all;
}
const { floor, log10, min } = Math;

export default {
  id: "futures",
  make: (old) => ({ year: 0, returns: old?.returns ?? 1, spread: old?.spread ?? 0.5, roof: old?.roof ?? 0.4 }),
  done: (s) => s.year >= YEARS,
  step(s, dt) {
    const { horizon } = allOf(s);
    const before = s.year;
    s.year = min(YEARS, before + dt * 3);
    if (s.year >= YEARS) return "end";
    return horizon !== null && before < horizon && s.year >= horizon ? "horizon" : null;
  },
  controls: (s, { t, x }, ui) => [
    ui.slider("returns", x.returns, { min: 0.4, max: 1.6, step: 0.05, value: () => s.returns, text: (v) => number(v, t), set: (v) => { s.returns = v; } }),
    ui.slider("spread", x.spread, { min: 0, max: 100, step: 5, value: () => s.spread * 100, text: (v) => percent(v / 100, t), set: (v) => { s.spread = v / 100; } }),
    ui.slider("roof", x.roof, { min: 0, max: 100, step: 5, value: () => s.roof * 100, text: (v) => percent(v / 100, t), set: (v) => { s.roof = v / 100; } }),
  ],
  hud(s, { t, x }) {
    const { count, horizon } = allOf(s);
    return [
      ...KINDS.map((kind) => [kind, String(count[kind]), fill(x.of, { n: FUTURES })]),
      ["horizon", horizon === null ? x.clear : fill(t.word.year, { n: number(horizon, t) }), horizon === null ? fill(x.within, { n: YEARS }) : x.horizonNote],
    ];
  },
  say(s, { x }) {
    const { horizon } = allOf(s);
    if (s.year >= YEARS) return x.say.end;
    return horizon !== null && s.year >= horizon ? x.say.beyond : x.say.near;
  },
  draw(p, s, { x }) {
    const { list, count, horizon } = allOf(s);
    const d = p.diagram({ x: [0, YEARS], y: [-1, 9], xLabel: x.xLabel, yLabel: x.yLabel, area: p.main });
    const upTo = (s.year / YEARS) * MOMENTS;
    p.clip(d.box, () => {
      for (const kind of [...KINDS].reverse()) for (const f of list) {
        if (f.kind !== kind) continue;
        const points = f.line.slice(0, floor(upTo) + 1).map((v, i) => [d.px((i * YEARS) / MOMENTS), d.py(log10(v))]);
        p.path(points, { stroke: COLOR[kind], width: 1.2, alpha: 0.45 });
      }
      p.path([[d.x, d.py(0)], [d.x + d.w, d.py(0)]], { stroke: INK.text, width: 1, dash: [4, 5], alpha: 0.7 });
      if (horizon !== null && s.year >= horizon) {
        p.g.fillStyle = INK.ai;
        p.g.globalAlpha = 0.09;
        p.g.fillRect(d.px(horizon), d.y, d.x + d.w - d.px(horizon), d.h);
        p.g.globalAlpha = 1;
        p.path([[d.px(horizon), d.y], [d.px(horizon), d.y + d.h]], { stroke: INK.ai, width: 2, dash: [6, 5] });
      }
    });
    p.label(x.team, d.x + d.w, d.py(0) - 7, { align: "right", size: p.font - 1 });
    if (horizon !== null && s.year >= horizon) p.label(x.line, d.px(horizon) + 8, d.y + 16, { color: INK.ai, align: "left" });

    // The three endings side by side.
    const b = p.side;
    const space = (b.h - 24) / 3;
    KINDS.forEach((kind, i) => {
      const y = b.y + 12 + space * i;
      const w = b.w - 40;
      p.label(x.kinds[kind], b.x + 20, y + p.font + 4, { align: "left", color: COLOR[kind], box: b, bold: true });
      const tall = min(34, space * 0.36);
      p.g.fillStyle = INK.grid;
      p.g.fillRect(b.x + 20, y + p.font + 14, w, tall);
      p.g.fillStyle = COLOR[kind];
      p.g.fillRect(b.x + 20, y + p.font + 14, (w * count[kind]) / FUTURES, tall);
    });
  },
};
