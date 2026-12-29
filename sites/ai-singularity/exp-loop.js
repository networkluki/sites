// Experiment 1: an AI that helps to make the next AI.
import { fill, number, percent } from "./format.js?v=ed7b40eb39";
import { aiShare, at, CEILING, dice, doublingTime, grow, TOP, YEARS } from "./model.js?v=ed7b40eb39";
import { INK, TAU } from "./view.js?v=ed7b40eb39";

const options = (s) => ({ returns: s.returns, help: s.help, ceiling: s.roof === "yes" ? CEILING : null });
const memory = { key: "", curve: null };
export function curveOf(s) {
  const key = [s.returns, s.help, s.roof].join();
  if (memory.key !== key) Object.assign(memory, { key, curve: grow(options(s)) });
  return memory.curve;
}
const ability = (s) => at(curveOf(s), s.year);
const end = (s) => curveOf(s).points.at(-1)[0];
const random = dice(3);
const NET = Array.from({ length: 150 }, (_, i) => {
  const r = Math.sqrt((i + 0.5) / 150);
  const a = i * 2.399963 + random() * 0.4;
  return [r * Math.cos(a), r * Math.sin(a)];
});
const { log10, max, min } = Math;

export default {
  id: "loop",
  make: (old) => ({ year: 0, turn: 0, returns: old?.returns ?? 1.3, help: old?.help ?? 1, roof: old?.roof ?? "no", scale: old?.scale ?? "plain" }),
  done: (s) => s.year >= end(s),
  step(s, dt) {
    const o = options(s);
    const before = ability(s);
    s.year = min(end(s), s.year + dt * 2);
    s.turn += dt * min(1.6, 0.12 + 0.5 / doublingTime(before, o));
    const now = ability(s);
    if (now >= TOP) return "wall";
    if (o.ceiling && before < 0.9 * o.ceiling && now >= 0.9 * o.ceiling) return "roof";
    return aiShare(before, o) < 0.5 && aiShare(now, o) >= 0.5 ? "half" : null;
  },
  controls: (s, { t, x }, ui) => [
    ui.slider("returns", x.returns, { min: 0.4, max: 1.6, step: 0.05, value: () => s.returns, text: (v) => `${number(v, t)} – ${x.returnsText[v < 0.999 ? 0 : v < 1.001 ? 1 : 2]}`, set: (v) => { s.returns = v; s.year = min(s.year, end(s)); } }),
    ui.slider("help", x.help, { min: 0, max: 100, step: 5, value: () => s.help * 100, text: (v) => percent(v / 100, t), set: (v) => { s.help = v / 100; s.year = min(s.year, end(s)); } }),
    ui.choice("roof", x.roof, x.roofs, () => s.roof, (v) => { s.roof = v; s.year = min(s.year, end(s)); }),
    ui.choice("scale", x.scale, x.scales, () => s.scale, (v) => { s.scale = v; }),
  ],
  hud(s, { t, x }) {
    const now = ability(s);
    const o = options(s);
    const { wall } = curveOf(s);
    const left = now >= TOP;
    return [
      ["ability", left ? `> ${number(TOP, t)}` : number(now, t), x.abilityNote],
      ["share", percent(aiShare(now, o), t), x.shareNote],
      ["double", left ? `${x.soon}` : now > 0.99 * (o.ceiling ?? Infinity) ? x.stopped : `${number(doublingTime(now, o), t, 2)} ${t.word.years}`, ""],
      ["wall", wall === null ? x.never : fill(t.word.year, { n: number(wall, t) }), wall === null ? fill(x.within, { n: YEARS }) : x.wallNote],
    ];
  },
  say(s, { x }) {
    const now = ability(s);
    const o = options(s);
    if (now >= TOP) return x.say.wall;
    if (o.ceiling && now > 0.9 * o.ceiling) return x.say.roof;
    if (s.help === 0) return x.say.none;
    if (aiShare(now, o) < 0.5) return x.say.start;
    return x.say[s.returns < 0.999 ? "slower" : s.returns < 1.001 ? "same" : "faster"];
  },
  draw(p, s, { t, x }) {
    const m = p.main;
    const now = ability(s);
    const share = aiShare(now, options(s));
    const [cx, cy] = [m.x + m.w / 2, m.y + m.h * 0.51];
    const R = min(m.w * 0.36, m.h * 0.36);
    p.clip(m, () => {
      p.circle(cx, cy, R, { stroke: INK.grid, width: 9 });
      // The network in the middle grows with the ability (by its logarithm; the true number is beside).
      const size = min(1, (log10(now) + 1.4) / 10.4);
      const nodes = Math.round(6 + 144 * size);
      const reach = R * (0.24 + 0.46 * size);
      const spot = (i) => {
        const [a, b] = NET[i];
        const k = Math.sqrt(150 / nodes);
        return [cx + a * k * reach, cy + b * k * reach];
      };
      for (let i = 1; i < nodes; i += 1) for (const j of [i - 1, i - 8, i - 13]) if (j >= 0) p.path([spot(i), spot(j)], { stroke: INK.ai, width: 1, alpha: 0.18 + 0.2 * Math.sin(s.turn * 9 + i) ** 2 });
      for (let i = 0; i < nodes; i += 1) p.circle(...spot(i), 2.4, { fill: INK.ai });
      // Work that goes round: the AI's part in violet, the humans' part in amber.
      const dots = 24;
      for (let i = 0; i < dots; i += 1) {
        const a = (i / dots + s.turn * 0.35) * TAU;
        p.circle(cx + R * Math.cos(a), cy + R * Math.sin(a), 5, { fill: ((i * 7) % dots) / dots < share ? INK.ai : INK.human });
      }
      const stations = [[-90, x.stations[0]], [30, x.stations[1]], [150, x.stations[2]]];
      for (const [deg, name] of stations) {
        const a = (deg * Math.PI) / 180;
        const [px, py] = [cx + R * Math.cos(a), cy + R * Math.sin(a)];
        p.circle(px, py, 13, { fill: INK.bg });
        p.circle(px, py, 13, { stroke: INK.text, width: 2 });
        p.label(name, px, py + (deg < 0 ? -22 : 34), { box: m, bold: true });
      }
    });

    const plain = s.scale === "plain";
    const top = plain ? max(2, now * 1.12) : 9;
    const d = p.diagram({ x: [0, YEARS], y: [plain ? 0 : -1, top], xLabel: x.xLabel, yLabel: x.yLabel });
    const high = (v) => d.py(plain ? v : log10(v));
    const { points, wall } = curveOf(s);
    p.path([[d.x, high(1)], [d.x + d.w, high(1)]], { stroke: INK.human, width: 1.5, dash: [4, 5], alpha: 0.9 });
    p.clip(d.box, () => {
      if (!plain) p.path(points.map(([year, v]) => [d.px(year), high(v)]), { stroke: INK.ai, width: 1.5, alpha: 0.35 });
      p.path([...points.filter(([year]) => year < s.year), [s.year, now]].map(([year, v]) => [d.px(year), high(v)]), { stroke: INK.ai, width: 3 });
      if (now >= TOP && wall !== null) p.path([[d.px(wall), d.y], [d.px(wall), d.y + d.h]], { stroke: INK.bad, width: 2, dash: [6, 5] });
    });
    if (!plain || now < 12) p.label(x.team, d.x + d.w, high(1) - 7, { color: INK.human, align: "right", size: p.font - 1 });
    if (now >= TOP && wall !== null) p.label(t.word.singularity, d.px(wall), d.y + 4, { color: INK.bad });
    p.circle(d.px(s.year), high(now), 6, { fill: INK.text });
    p.label(plain ? number(top, t, 2) : "10⁹", d.x + 6, d.y + 12, { color: INK.dim, align: "left", size: p.font - 1 });
  },
};
