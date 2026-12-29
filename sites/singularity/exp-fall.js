// Experiment 2: fall in with an engine and try to stay alive.
import { coastTime, drift, END, energy, fallStep, flow, longest } from "./physics.js?v=95943540a7";
import { length, number, percent, time } from "./format.js?v=95943540a7";
import { drawHole, INK, makeRiver } from "./view.js?v=95943540a7";

export const START = 5;
export const AWAY = 7.5;
const BEST = 3; // the strongest engine setting, used by the autopilot

/** The best way: brake hard before the horizon, spend the energy inside, then switch off and drift. */
export function autopilot(ship) {
  if (ship.r > 2.35) return 0;
  if (ship.r > 2) return energy(ship) > 0.05 && drift(ship) < -0.06 ? BEST : 0;
  return energy(ship) > 0.01 ? BEST : 0;
}
export const thrustOf = (s) => (s.engine === "auto" ? autopilot(s.ship) : s.engine === "out" ? s.power : s.engine === "in" ? -s.power : 0);
export const over = (s) => s.ship.r <= END || s.ship.r >= AWAY;

export default {
  id: "fall",
  make: (old) => ({ ship: { r: START, z: 0, tau: 0 }, engine: old?.engine ?? "off", power: old?.power ?? 1, crossed: null, trail: [[START, 0]], river: makeRiver(260, 9) }),
  /** Slower inside, where everything goes fast. */
  step(s, dt) {
    const h = dt * (s.ship.r > 2.4 ? 0.9 : 0.35);
    const before = s.ship.r;
    s.river.step(h * Math.cosh(s.ship.z));
    s.ship = fallStep(s.ship, thrustOf(s), h);
    s.trail.push([s.ship.r, s.ship.tau]);
    if (s.trail.length > 3000) s.trail = s.trail.filter((_, i) => i % 2 === 0);
    if (s.ship.r <= END) return "end";
    if (s.ship.r >= AWAY) return "away";
    if (before > 2 && s.ship.r <= 2) {
      s.crossed = s.ship.tau;
      return "cross";
    }
    return null;
  },
  done: over,
  controls: (s, ctx, ui) => [
    ui.choice("engine", ctx.x.engine, ctx.x.engines, () => s.engine, (v) => { s.engine = v; }),
    ui.slider("power", ctx.x.power, { min: 0.1, max: BEST, step: 0.1, value: () => s.power, text: (v) => number(v, ctx.t), set: (v) => { s.power = v; }, off: () => s.engine === "auto" }),
  ],
  key(s, key) {
    const to = { ArrowUp: "out", ArrowDown: "in", " ": "off" }[key];
    if (to) s.engine = to;
    return Boolean(to);
  },
  hud(s, ctx) {
    const { ship } = s;
    const left = over(s) ? 0 : coastTime(ship);
    const inside = s.crossed === null ? null : ship.tau - s.crossed;
    return [
      ["distance", length(ship.r <= END ? 0 : ship.r * ctx.M, ctx.t).replace(/^0 m$/, "0 m"), ship.r > 2 ? ctx.x.outside : ctx.x.inside],
      ["flow", ship.r <= END ? "∞" : `${number(flow(ship.r), ctx.t, 2)} × c`],
      ["left", ship.r >= AWAY || left === Infinity ? ctx.x.never : time(left * ctx.T, ctx.t)],
      ["inside", inside === null ? "–" : time(inside * ctx.T, ctx.t), inside === null ? "" : `${percent(inside / Math.PI, ctx.t)} ${ctx.x.ofBest}`],
    ];
  },
  say(s, ctx) {
    const w = ctx.x.say;
    if (s.ship.r >= AWAY) return w.away;
    if (s.ship.r <= END) return `${w.end} ${percent((s.ship.tau - s.crossed) / Math.PI, ctx.t)} ${ctx.x.ofBest}.`;
    if (s.ship.r <= 2) return w.inside;
    return coastTime(s.ship) === Infinity ? w.leaving : w.outside;
  },
  draw(p, s, ctx) {
    const m = p.main;
    const [cx, cy] = [m.x + m.w / 2, m.y + m.h / 2];
    const scale = (Math.min(m.w, m.h) / 2 - 10) / Math.max(5.6, s.ship.r + 0.6);
    const thrust = over(s) ? 0 : thrustOf(s);
    const { ship } = s;
    p.clip(m, () => {
      drawHole(p, cx, cy, scale, ctx.t);
      s.river.draw(p, cx, cy, scale);
      const x = cx + ship.r * scale;
      if (thrust) {
        const back = thrust > 0 ? -1 : 1;
        p.path([[x + back * 7, cy - 5], [x + back * (13 + 6 * Math.abs(thrust)), cy], [x + back * 7, cy + 5]], { fill: INK.star });
      }
      if (ship.r > END) {
        p.path([[x + 12, cy], [x - 8, cy - 8], [x - 8, cy + 8]], { fill: INK.text });
        p.label(ctx.x.ship, x, cy - 16, { box: m, bold: true });
      }
    });

    const top = Math.max(9, ship.tau * 1.15 + 1);
    const d = p.diagram({ x: [0, Math.max(6, ship.r + 0.2)], y: [0, top], xLabel: ctx.t.word.distance, yLabel: ctx.x.own });
    p.path([[d.px(0), d.y + d.h], [d.px(0), d.y], [d.px(2), d.y], [d.px(2), d.y + d.h]], { fill: INK.horizon, alpha: 0.12 });
    p.path([[d.px(2), d.y], [d.px(2), d.y + d.h]], { stroke: INK.horizon, width: 2 });
    p.zigzag(d.px(0), d.y + d.h, d.y);
    p.label(ctx.t.word.horizon, d.px(2) + 6, d.y + 14, { color: INK.horizon, align: "left", size: p.font - 1 });
    p.clip({ x: d.x - 4, y: d.y, w: d.w + 24, h: d.h }, () => {
      if (!over(s)) {
        const plan = [];
        let ghost = ship;
        for (let i = 0; i < 260 && ghost.r > END && ghost.r < AWAY && ghost.tau < top; i += 1) {
          plan.push([d.px(ghost.r), d.py(ghost.tau)]);
          ghost = fallStep(ghost, 0, 0.05);
        }
        p.path(plan, { stroke: INK.dim, width: 2, dash: [5, 5] });
      }
      p.path(s.trail.map(([r, tau]) => [d.px(r), d.py(tau)]), { stroke: INK.text, width: 3 });
      p.circle(d.px(ship.r), d.py(ship.tau), 5, { fill: INK.star });
    });
  },
  best: (r) => longest(r),
};
