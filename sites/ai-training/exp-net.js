// Experiment 1: a small network learns to tell two colours apart, live.
import { number, percent } from "./format.js?v=9c951987c2";
import { correct, errorOf, learn, makeData, makeNet, think } from "./net.js?v=9c951987c2";
import { INK } from "./view.js?v=9c951987c2";

export const ROUNDS = 900;
const RATES = { slow: 0.01, good: 0.3, wild: 9 };
const { floor, max, min, round } = Math;
const setup = (s) => {
  s.data = makeData(s.kind, 1, s.wrong);
  s.fresh = makeData(s.kind, 2); // points that the network never trains on
  s.net = makeNet(s.hidden);
  Object.assign(s, { rounds: 0, wait: 0, log: [errorOf(s.net, s.data)] });
  measure(s);
  return s;
};
function measure(s) {
  s.error = errorOf(s.net, s.data);
  s.old = correct(s.net, s.data);
  s.seen = correct(s.net, s.fresh);
}
export default {
  id: "net",
  make: (old) => setup({ kind: old?.kind ?? "ring", hidden: old?.hidden ?? 4, rate: old?.rate ?? "good", wrong: old?.wrong ?? 0 }),
  done: (s) => s.rounds >= ROUNDS,
  step(s, dt) {
    const before = s.seen;
    s.wait += dt * 45;
    const n = min(floor(s.wait), ROUNDS - s.rounds);
    s.wait -= floor(s.wait);
    for (let i = 0; i < n; i += 1) {
      learn(s.net, s.data, RATES[s.rate]);
      s.rounds += 1;
      if (s.rounds % 6 === 0) s.log.push(errorOf(s.net, s.data));
    }
    if (n) measure(s);
    if (s.rounds >= ROUNDS) return "end";
    return before < 0.95 && s.seen >= 0.95 ? "good" : null;
  },
  controls: (s, { t, x, again }, ui) => [
    ui.choice("kind", x.kind, x.kinds, () => s.kind, (v) => { s.kind = v; again(); }),
    ui.slider("hidden", x.hidden, { min: 1, max: 10, step: 1, value: () => s.hidden, text: (v) => number(v, t), set: (v) => { s.hidden = v; setup(s); } }),
    ui.choice("rate", x.rate, x.rates, () => s.rate, (v) => { s.rate = v; again(); }),
    ui.slider("wrong", x.wrong, { min: 0, max: 30, step: 5, value: () => s.wrong * 100, text: (v) => percent(v / 100, t), set: (v) => { s.wrong = v / 100; setup(s); } }),
  ],
  hud: (s, { t, x }) => [
    ["rounds", number(s.rounds, t), x.roundsNote.replace("{n}", number(s.net.w.length, t))],
    ["error", number(s.error, t, 2), x.errorNote],
    ["old", percent(s.old, t), x.oldNote],
    ["fresh", percent(s.seen, t), x.freshNote],
  ],
  say(s, { x }) {
    if (!s.rounds) return x.say.start;
    if (s.rounds > 300 && s.old - s.seen > 0.04 && s.wrong === 0) return x.say.gap;
    if (s.seen >= 0.95) return s.wrong ? x.say.despite : x.say.good;
    if (s.rounds < 200) return x.say.learning;
    if (s.rate === "wild") return x.say.wild;
    if (s.rate === "slow") return x.say.slow;
    if (s.wrong && s.hidden > 2) return x.say.fooled;
    return s.hidden < 3 && s.kind !== "sides" ? x.say.small : x.say.almost;
  },
  draw(p, s, { x }) {
    const { g } = p;
    const m = p.main;
    const size = min(m.w - 28, m.h - 28);
    const [x0, y0] = [m.x + (m.w - size) / 2, m.y + (m.h - size) / 2];
    const cells = 36;
    const cell = size / cells;
    // The colour behind the points is the network's answer at that place.
    for (let i = 0; i < cells; i += 1) for (let j = 0; j < cells; j += 1) {
      const v = think(s.net, ((i + 0.5) / cells) * 2 - 1, 1 - ((j + 0.5) / cells) * 2);
      g.fillStyle = v > 0.5 ? INK.human : INK.ai;
      g.globalAlpha = 0.06 + 0.5 * Math.abs(v - 0.5) * 2;
      const [left, up] = [round(x0 + i * cell), round(y0 + j * cell)];
      g.fillRect(left, up, round(x0 + (i + 1) * cell) - left, round(y0 + (j + 1) * cell) - up); // whole pixels, so no seams
    }
    g.globalAlpha = 1;
    for (const d of s.data) {
      const [px, py] = [x0 + ((d.x + 1) / 2) * size, y0 + ((1 - d.y) / 2) * size];
      p.circle(px, py, 5, { fill: d.answer ? INK.human : INK.ai });
      p.circle(px, py, 5, { stroke: INK.bg, width: 1.5 });
    }

    // The network itself. Thick lines are strong connections; colour shows which answer they push towards.
    const b = p.side;
    const area = { x: b.x + 16, y: b.y + 16, w: b.w - 32, h: b.h * 0.52 };
    const n = s.hidden;
    const place = (layer, i, count) => [area.x + 14 + (layer / 2) * (area.w - 28), area.y + 14 + (area.h - 28) * ((i + 0.5) / count)];
    const line = (from, to, w) => p.path([from, to], { stroke: w > 0 ? INK.human : INK.ai, width: min(6, 0.5 + Math.abs(w) * 0.5), alpha: 0.75 });
    const inside = [];
    const out = think(s.net, 0, 0, inside);
    for (let i = 0; i < n; i += 1) {
      line(place(0, 0, 2), place(1, i, n), s.net.w[i * 3]);
      line(place(0, 1, 2), place(1, i, n), s.net.w[i * 3 + 1]);
      line(place(1, i, n), place(2, 0, 1), s.net.w[n * 3 + i]);
    }
    const node = (at, color, r = 9) => {
      p.circle(...at, r, { fill: color });
      p.circle(...at, r, { stroke: INK.text, width: 1.5 });
    };
    [0, 1].forEach((i) => node(place(0, i, 2), INK.grid));
    for (let i = 0; i < n; i += 1) node(place(1, i, n), inside[i] > 0 ? INK.human : INK.ai, min(9, area.h / n / 2.6));
    node(place(2, 0, 1), out > 0.5 ? INK.human : INK.ai, 12);
    p.label(x.layers[0], area.x, area.y + 4, { align: "left", color: INK.dim, size: p.font - 1 });
    p.label(x.layers[1], area.x + area.w, area.y + 4, { align: "right", color: INK.dim, size: p.font - 1 });

    const top = max(0.8, min(2, max(...s.log)));
    const d = p.diagram({ x: [0, ROUNDS], y: [0, top], xLabel: x.xLabel, yLabel: x.yLabel, area: { x: b.x, y: b.y + b.h * 0.55, w: b.w, h: b.h * 0.45 } });
    p.clip(d.box, () => p.path(s.log.map((v, i) => [d.px(i * 6), d.py(min(v, top * 1.2))]), { stroke: INK.bad, width: 2.5 }));
    p.circle(d.px(s.rounds), d.py(min(top, s.error)), 5, { fill: INK.text });
  },
};
