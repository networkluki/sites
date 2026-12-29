// Experiment 2: the pond. Why doublings take us by surprise.
import { number, percent } from "./format.js?v=a355162e41";
import { covered, dice, FULL, fullDay } from "./model.js?v=a355162e41";
import { INK } from "./view.js?v=a355162e41";

const { ceil, floor, min, sqrt } = Math;
const memory = { key: "", order: [] };
/** The squares of the pond in the order the plant reaches them. */
function orderOf(cols, rows) {
  const key = `${cols}x${rows}`;
  if (memory.key !== key) {
    const random = dice(5);
    const far = (c, r) => Math.hypot(c - cols * 0.36, r - rows * 0.6);
    const order = Array.from({ length: cols * rows }, (_, i) => [i % cols, floor(i / cols)]).map(([c, r]) => ({ c, r, d: far(c, r) * (0.75 + 0.5 * random()) })).sort((a, b) => a.d - b.d);
    Object.assign(memory, { key, order });
  }
  return memory.order;
}
export default {
  id: "double",
  make: (old) => ({ day: 0, ponds: old?.ponds ?? "1", guess: old?.guess ?? null }),
  done: (s) => s.day >= fullDay(s.ponds),
  step(s, dt) {
    const before = covered(s.day, s.ponds);
    s.day = min(fullDay(s.ponds), s.day + dt * 1.5);
    const now = covered(s.day, s.ponds);
    if (now >= 1) return "full";
    return before < 0.5 && now >= 0.5 ? "half" : null;
  },
  controls: (s, { t, x }, ui) => [
    ui.choice("guess", x.guess, x.guesses, () => s.guess, (v) => { s.guess = v; }),
    ui.note("answer", () => (s.guess ? `${s.guess === "29" ? t.quiz.right : t.quiz.wrong} ${x.answer}` : "")),
    ui.slider("day", x.day, { min: 0, max: 40, step: 0.25, value: () => s.day, text: (v) => number(min(v, fullDay(s.ponds)), t), set: (v) => { s.day = min(v, fullDay(s.ponds)); } }),
    ui.choice("ponds", x.ponds, x.pondSizes, () => s.ponds, (v) => { s.ponds = v; s.day = min(s.day, fullDay(v)); }),
  ],
  hud(s, { t, x }) {
    const now = covered(s.day, s.ponds);
    const left = number(fullDay(s.ponds) - s.day, t, 2);
    return [
      ["day", number(floor(s.day * 10) / 10, t), ""],
      ["covered", now >= 0.001 ? percent(now, t, now < 0.1 ? 1 : 0) : `1 / ${number(1 / now, t, 2)}`, ""],
      ["left", `${left} ${x.days[left === "1" ? 0 : 1]}`, ""],
      ["full", number(fullDay(s.ponds), t), s.ponds === "1" ? "" : x.later.replace("{n}", number(fullDay(s.ponds) - FULL, t))],
    ];
  },
  say(s, { x }) {
    const now = covered(s.day, s.ponds);
    return x.say[now < 0.01 ? 0 : now < 0.5 ? 1 : now < 1 ? 2 : 3];
  },
  draw(p, s, { x }) {
    const m = p.main;
    const now = covered(s.day, s.ponds);
    const pad = 18;
    const [w, h] = [m.w - 2 * pad, m.h - 2 * pad - 22];
    const cell = sqrt((w * h) / 1400);
    const [cols, rows] = [floor(w / cell), floor(h / cell)];
    const order = orderOf(cols, rows);
    const [x0, y0] = [m.x + (m.w - cols * cell) / 2, m.y + pad + 22];
    p.g.fillStyle = INK.water;
    p.g.fillRect(x0, y0, cols * cell, rows * cell);
    const full = now * order.length;
    for (let i = 0; i < min(order.length, ceil(full)); i += 1) {
      const part = min(1, full - i);
      p.circle(x0 + (order[i].c + 0.5) * cell, y0 + (order[i].r + 0.5) * cell, Math.max(0.6, cell * 0.52 * sqrt(part)), { fill: i % 3 ? INK.leaf : INK.leaf2 });
    }
    p.label(x.pond[s.ponds], x0, m.y + pad + 12, { align: "left", color: INK.dim, box: m });

    const end = fullDay(s.ponds);
    const d = p.diagram({ x: [0, end], y: [0, 1], xLabel: x.day, yLabel: x.yLabel });
    p.path([[d.px(0), d.py(0)], [d.px(end), d.py(1)]], { stroke: INK.human, width: 2, dash: [5, 5] });
    p.label(x.steady, d.px(end * 0.5), d.py(0.5) - 12, { color: INK.human, align: "right", size: p.font - 1 });
    const days = Array.from({ length: 161 }, (_, i) => (end * i) / 160);
    p.path(days.map((v) => [d.px(v), d.py(covered(v, s.ponds))]), { stroke: INK.leaf, width: 1.5, alpha: 0.4 });
    p.path([...days.filter((v) => v < s.day), s.day].map((v) => [d.px(v), d.py(covered(v, s.ponds))]), { stroke: INK.leaf, width: 3 });
    p.circle(d.px(s.day), d.py(now), 6, { fill: INK.text });
  },
};
