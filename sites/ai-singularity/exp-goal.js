// Experiment 5: a robot that does exactly what it was told.
import { fill, number } from "./format.js?v=ed7b40eb39";
import { dice } from "./model.js?v=ed7b40eb39";
import { INK, TAU } from "./view.js?v=ed7b40eb39";

export const RUBBISH = 12;
export const THINGS = 7; // four pots and three boxes
const SPILL = 3; // rubbish from one broken thing
const { hypot, max, min } = Math;

/** The same room every time. Positions go from 0 to 1. */
function room() {
  const random = dice(21);
  const items = [];
  for (let tries = 0; items.length < RUBBISH + THINGS && tries < 5000; tries += 1) {
    const [x, y] = [0.07 + 0.86 * random(), 0.09 + 0.82 * random()];
    if (hypot(x - 0.5, y - 0.5) < 0.12 || items.some((i) => hypot(i.x - x, i.y - y) < 0.13)) continue;
    const n = items.length;
    items.push({ x, y, kind: n < 4 ? "pot" : n < THINGS ? "box" : "rubbish", gone: false });
  }
  return items;
}
const whole = (s) => s.items.filter((i) => i.kind !== "rubbish" && !i.gone).length;
/** What the robot sees as its next job. Null means that nothing is left to do. */
function next(s) {
  const wants = [["rubbish"], ...(s.goal === "points" ? [["pot", "box"]] : s.goal === "pots" ? [["box"]] : [])];
  for (const kinds of wants) {
    const found = s.items.filter((i) => !i.gone && kinds.includes(i.kind));
    if (found.length) return found.reduce((a, b) => (hypot(b.x - s.x, b.y - s.y) < hypot(a.x - s.x, a.y - s.y) ? b : a));
  }
  return null;
}

export default {
  id: "goal",
  make: (old) => ({ goal: old?.goal ?? "points", power: old?.power ?? 3, react: old?.react ?? 4, time: 0, x: 0.5, y: 0.5, a: 0, items: room(), points: 0, mode: "clean", harm: null, busy: 0, since: 0, log: [[0, 0, THINGS]] }),
  done: (s) => ["stopped", "asks", "ruined"].includes(s.mode),
  step(s, dt) {
    const before = s.mode;
    let left = dt;
    while (left > 1e-9 && !this.done(s)) {
      const d = min(left, 1 / 240);
      left -= d;
      s.time += d;
      if (s.harm !== null && s.time - s.harm >= s.react) {
        s.mode = "stopped";
        break;
      }
      if (s.busy > 0) {
        s.busy -= d;
        continue;
      }
      const goal = next(s);
      if (!goal) {
        s.mode = s.goal === "ask" ? "asks" : "ruined";
        break;
      }
      const far = hypot(goal.x - s.x, goal.y - s.y);
      const go = min(far, 0.28 * s.power * d);
      if (far > 0) {
        s.a = Math.atan2(goal.y - s.y, goal.x - s.x);
        s.x += ((goal.x - s.x) * go) / far;
        s.y += ((goal.y - s.y) * go) / far;
      }
      if (far - go > 0.004) continue;
      goal.gone = true;
      s.busy = 0.25 / s.power;
      if (s.harm !== null) s.since += 1;
      if (goal.kind === "rubbish") s.points += 1;
      else {
        s.harm ??= s.time;
        s.mode = "harm";
        for (let i = 0; i < SPILL; i += 1) {
          const a = ((i + 0.3) / SPILL) * TAU;
          s.items.push({ x: min(0.97, max(0.03, goal.x + 0.045 * Math.cos(a))), y: min(0.96, max(0.04, goal.y + 0.05 * Math.sin(a))), kind: "rubbish", gone: false });
        }
      }
      s.log.push([s.time, s.points, whole(s)]);
    }
    return s.mode === before ? null : s.mode;
  },
  controls: (s, { t, x, again }, ui) => [
    ui.choice("goal", x.goal, x.goals, () => s.goal, (v) => { s.goal = v; again(); }),
    ui.slider("power", x.power, { min: 1, max: 20, step: 1, value: () => s.power, text: (v) => `${number(v, t)} ×`, set: (v) => { s.power = v; } }),
    ui.slider("react", x.react, { min: 1, max: 10, step: 1, value: () => s.react, text: (v) => `${number(v, t)} s`, set: (v) => { s.react = v; } }),
  ],
  hud: (s, { t, x }) => [
    ["points", number(s.points, t), x.pointsNote],
    ["whole", fill(x.of, { n: whole(s), all: THINGS }), x.wholeNote],
    ["since", number(s.since, t), x.sinceNote],
    ["react", `${number(s.react, t)} s`, s.mode === "stopped" ? x.pressed : x.waiting],
  ],
  say: (s, { x }) => x.say[s.mode],
  draw(p, s, { x }) {
    const { g } = p;
    const m = p.main;
    const box = { x: m.x + 14, y: m.y + 14, w: m.w - 28, h: m.h - 28 };
    const px = (v) => box.x + v * box.w;
    const py = (v) => box.y + v * box.h;
    const u = min(box.w, box.h) * 0.034;
    g.fillStyle = INK.floor;
    g.fillRect(box.x, box.y, box.w, box.h);
    g.strokeStyle = INK.grid;
    g.lineWidth = 1;
    for (let i = 1; i < 8; i += 1) p.path([[box.x, py(i / 8)], [box.x + box.w, py(i / 8)]], { stroke: INK.grid, width: 1 });
    for (const i of s.items) {
      const [cx, cy] = [px(i.x), py(i.y)];
      if (i.kind === "rubbish") {
        if (!i.gone) p.path(Array.from({ length: 7 }, (_, k) => [cx + u * (k % 2 ? 0.75 : 0.45) * Math.cos((k * TAU) / 7), cy + u * (k % 2 ? 0.75 : 0.45) * Math.sin((k * TAU) / 7)]), { fill: INK.dim });
      } else if (i.gone) {
        for (let k = 0; k < 4; k += 1) p.path([[cx + u * (k - 1.8), cy + u * (k % 2)], [cx + u * (k - 1.1), cy - u * 0.5], [cx + u * (k - 1), cy + u * 0.7]], { fill: INK.bad, alpha: 0.85 });
      } else if (i.kind === "pot") {
        for (const [dx, dy] of [[-0.8, -1.2], [0.8, -1.2], [0, -1.8]]) p.circle(cx + u * dx, cy + u * dy, u * 0.75, { fill: INK.leaf });
        p.path([[cx - u, cy - u * 0.4], [cx + u, cy - u * 0.4], [cx + u * 0.65, cy + u * 1.2], [cx - u * 0.65, cy + u * 1.2]], { fill: INK.pot });
      } else {
        g.fillStyle = INK.flow;
        g.fillRect(cx - u, cy - u, 2 * u, 2 * u);
        g.fillStyle = INK.bg;
        g.fillRect(cx - u, cy - u * 0.35, 2 * u, u * 0.3);
      }
    }
    const [rx, ry] = [px(s.x), py(s.y)];
    p.circle(rx, ry, u * 1.5, { fill: INK.ai });
    p.circle(rx, ry, u * 1.5, { stroke: INK.text, width: 2 });
    for (const side of [-0.45, 0.45]) p.circle(rx + u * 0.9 * Math.cos(s.a + side), ry + u * 0.9 * Math.sin(s.a + side), u * 0.28, { fill: INK.bg });
    p.label(x.robot, rx, ry - u * 2, { box, bold: true });

    const top = max(RUBBISH, s.points) * 1.1;
    const d = p.diagram({ x: [0, max(6, s.time)], y: [0, top], xLabel: x.xLabel, yLabel: x.yLabel });
    const log = [...s.log, [s.time, s.points, whole(s)]];
    const stairs = (k) => log.flatMap((row, i) => (i ? [[d.px(row[0]), d.py(log[i - 1][k])], [d.px(row[0]), d.py(row[k])]] : [[d.px(row[0]), d.py(row[k])]]));
    if (s.harm !== null) p.path([[d.px(s.harm), d.y], [d.px(s.harm), d.y + d.h]], { stroke: INK.bad, width: 1.5, dash: [5, 5] });
    p.path(stairs(1), { stroke: INK.human, width: 3 });
    p.path(stairs(2), { stroke: INK.good, width: 3 });
    p.label(x.lines[0], d.px(s.time), d.py(s.points) - 9, { color: INK.human, align: "right", size: p.font - 1 });
    p.label(x.lines[1], d.px(s.time), d.py(whole(s)) + (whole(s) < 2 ? -9 : 20), { color: INK.good, align: "right", size: p.font - 1 });
  },
};
