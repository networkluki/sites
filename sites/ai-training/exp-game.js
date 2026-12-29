// Experiment 6: the game. You run a lab and decide how fast the AI may grow.
import { fill, number } from "./format.js?v=9cc900341a";
import { act, answer, canDo, canLetGo, COST, gain, GOAL, income, newGame, SAFE, SELF, TURNS } from "./game.js?v=9cc900341a";
import { INK, TAU } from "./view.js?v=9cc900341a";

const TODO = ["train", "safe", "compute", "data", "sell"];
const { min, PI } = Math;

export default {
  id: "game",
  make: (old) => newGame((old?.seed ?? 0) + 1),
  still: () => true,
  done: (s) => s.ending !== null,
  step: () => null,
  controls(s, { t, x, tell }, ui) {
    const after = () => {
      if (s.ending) tell(s.ending);
      else if (s.event) tell("event");
    };
    return [
      ui.only(() => !s.event && !s.ending, ui.name(x.choose), ...TODO.map((id) => ui.action(`do-${id}`, () => fill(x.todo[id], { n: number(gain(s), t, 2) }) + (COST[id] ? ` (${fill(x.cost, { n: COST[id] })})` : ""), () => { act(s, id); after(); }, () => !canDo(s, id), "todo"))),
      ui.only(() => s.event && !s.ending, ui.note("event", () => (s.event ? x.stories[s.event][0] : "")), ...[0, 1].map((i) => ui.action(`event-${i}`, () => (s.event ? x.stories[s.event][1 + i] : ""), () => { answer(s, i); after(); }, () => !s.event, "todo"))),
      ui.only(() => canLetGo(s), ui.toggle("self", x.self, () => s.self, (v) => { s.self = v; })),
      ui.only(() => s.ending, ui.action("new", () => x.again, () => ui.restart(), () => !s.ending, "todo primary")),
    ];
  },
  hud: (s, { t, x }) => [
    ["ability", number(s.ability, t, 2), fill(x.goalNote, { n: GOAL })],
    ["control", `${number(s.control, t, 2)}`, fill(x.controlNote, { n: SAFE })],
    ["money", number(s.money, t), fill(x.moneyNote, { n: income(s) })],
    ["turn", number(TURNS - s.turn, t), fill(x.stock, { a: s.compute, b: s.data })],
  ],
  say(s, { x }) {
    if (s.ending) return x.endings[s.ending];
    if (s.event) return x.eventNow;
    if (s.turn === 0) return x.begin;
    if (s.self && s.ability >= SELF) return x.running;
    if (s.ability >= SELF) return s.control >= SAFE ? x.ready : x.risky;
    return s.control < 35 ? x.low : x.going;
  },
  draw(p, s, { x }) {
    const m = p.main;
    const [cx, cy] = [m.x + m.w / 2, m.y + m.h / 2];
    const R = min(m.w, m.h) * 0.36;
    // The shield is the control, the network inside is the ability. When it grows out, nothing holds it.
    p.circle(cx, cy, R, { stroke: INK.grid, width: 12 });
    const color = s.control >= SAFE ? INK.good : s.control >= 35 ? INK.human : INK.bad;
    p.g.beginPath();
    p.g.arc(cx, cy, R, -PI / 2, -PI / 2 + (TAU * s.control) / 100);
    p.g.strokeStyle = color;
    p.g.lineWidth = 12;
    p.g.stroke();
    const need = -PI / 2 + (TAU * SAFE) / 100;
    p.path([[cx + (R - 12) * Math.cos(need), cy + (R - 12) * Math.sin(need)], [cx + (R + 12) * Math.cos(need), cy + (R + 12) * Math.sin(need)]], { stroke: INK.text, width: 3 });
    const loose = s.ending === "bad" || s.ending === "lost";
    const reach = R * (0.14 + 0.72 * (s.ability / GOAL)) * (loose ? 1.45 : 1);
    const nodes = Math.round(6 + s.ability * 1.1);
    const at = (i) => {
      const r = Math.sqrt((i + 0.5) / nodes) * reach;
      return [cx + r * Math.cos(i * 2.399963), cy + r * Math.sin(i * 2.399963)];
    };
    const ink = loose ? INK.bad : INK.ai;
    for (let i = 1; i < nodes; i += 1) for (const j of [i - 3, i - 5]) if (j >= 0) p.path([at(i), at(j)], { stroke: ink, width: 1, alpha: 0.35 });
    for (let i = 0; i < nodes; i += 1) p.circle(...at(i), 2.6, { fill: ink });
    p.label(x.shield, cx, cy - R - 16, { color, box: m });
    p.label(x.brain, cx, cy + R + 30, { color: ink, box: m });

    const d = p.diagram({ x: [0, TURNS], y: [0, 100], xLabel: x.xLabel, yLabel: x.yLabel });
    for (const [v, name] of [[SELF, x.selfLine], [GOAL, x.goalLine]]) {
      p.path([[d.x, d.py(v)], [d.x + d.w, d.py(v)]], { stroke: INK.dim, width: 1, dash: [4, 5] });
      p.label(name, d.x + d.w, d.py(v) + (v === GOAL ? 15 : -6), { color: INK.dim, align: "right", size: p.font - 1 });
    }
    const line = (k) => s.log.map((row) => [d.px(row[0]), d.py(row[k])]);
    p.path(line(2), { stroke: color, width: 2.5 });
    p.path(line(1), { stroke: INK.ai, width: 3 });
    p.circle(...line(2).at(-1), 5, { fill: color });
    p.circle(...line(1).at(-1), 5, { fill: INK.ai });
  },
};
