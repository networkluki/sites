// Experiment 2: gradient descent with a single weight. The height is the error.
import { number } from "./format.js?v=44e151c688";
import { INK } from "./view.js?v=44e151c688";

const { abs, max, min } = Math;
export const WIDE = 3.1;
export const STEPS = 60;
/** The error for a weight w: two valleys, the left one deeper. */
export const height = (w) => 0.08 * w ** 4 - 0.5 * w * w + 0.16 * w + 1.25;
export const tilt = (w) => 0.32 * w ** 3 - w + 0.16;
const valley = (from) => {
  let w = from;
  for (let i = 0; i < 400; i += 1) w -= 0.2 * tilt(w);
  return w;
};
export const BEST = valley(-2);
export const OTHER = valley(2);
const restingAt = (s, w) => abs(s.w - w) < 0.02 && abs(tilt(s.w)) < 0.02;

export default {
  id: "hill",
  make: (old) => ({ start: old?.start ?? 2.8, size: old?.size ?? 0.1, w: old?.start ?? 2.8, shown: old?.start ?? 2.8, path: [old?.start ?? 2.8], wait: 0 }),
  done: (s) => s.path.length > STEPS || abs(tilt(s.w)) < 0.002,
  step(s, dt) {
    s.wait += dt;
    if (s.wait < 0.3) return null;
    s.wait = 0;
    s.w = max(-WIDE, min(WIDE, s.w - s.size * tilt(s.w)));
    s.path.push(s.w);
    if (!this.done(s)) return null;
    return restingAt(s, BEST) ? "best" : restingAt(s, OTHER) ? "stuck" : "tired";
  },
  controls: (s, { t, x, renew }, ui) => [
    ui.slider("size", x.size, { min: 0.02, max: 1.6, step: 0.02, value: () => s.size, text: (v) => number(v, t), set: (v) => { s.size = v; } }),
    ui.slider("start", x.start, { min: -3, max: 3, step: 0.1, value: () => s.start, text: (v) => number(v, t), set: (v) => { s.start = v; renew(); } }),
  ],
  hud: (s, { t, x }) => [
    ["steps", number(s.path.length - 1, t), x.most.replace("{n}", STEPS)],
    ["error", number(height(s.w), t, 2), `${x.lowest} ${number(height(BEST), t, 2)}`],
    ["weight", number(s.w, t, 2), ""],
    ["tilt", number(tilt(s.w), t, 2), x.tiltNote],
  ],
  say(s, { x }) {
    if (s.path.length === 1) return x.say.start;
    if (restingAt(s, BEST)) return x.say.best;
    if (restingAt(s, OTHER)) return x.say.stuck;
    const turns = s.path.slice(-6).filter((w, i, a) => i > 1 && (w - a[i - 1]) * (a[i - 1] - a[i - 2]) < 0).length;
    if (turns > 2) return x.say.bouncing;
    return this.done(s) ? x.say.tired : x.say.walking;
  },
  draw(p, s, { x }) {
    const top = height(WIDE) * 1.08;
    const d = p.diagram({ x: [-WIDE, WIDE], y: [0, top], xLabel: x.xLabel, yLabel: x.yLabel, area: p.main });
    const curve = Array.from({ length: 121 }, (_, i) => -WIDE + (2 * WIDE * i) / 120);
    p.path([...curve.map((w) => [d.px(w), d.py(height(w))]), [d.x + d.w, d.y + d.h], [d.x, d.y + d.h]], { fill: INK.grid });
    p.path(curve.map((w) => [d.px(w), d.py(height(w))]), { stroke: INK.ai, width: 3 });
    p.label(x.valleys[0], d.px(BEST), d.py(height(BEST)) + 22, { color: INK.good, box: p.main });
    p.label(x.valleys[1], d.px(OTHER), d.py(height(OTHER)) + 22, { color: INK.human, box: p.main });
    s.path.forEach((w, i) => {
      if (i) p.path([[d.px(s.path[i - 1]), d.py(height(s.path[i - 1]))], [d.px(w), d.py(height(w))]], { stroke: INK.text, width: 1, alpha: 0.35 });
      p.circle(d.px(w), d.py(height(w)), 3, { fill: INK.text, alpha: 0.6 });
    });
    const reach = min(0.9, 0.25 + abs(tilt(s.w)) * 0.3);
    p.path([-reach, reach].map((e) => [d.px(s.w + e), d.py(height(s.w) + e * tilt(s.w))]), { stroke: INK.bad, width: 2, dash: [5, 4] });
    p.circle(d.px(s.w), d.py(height(s.w)), 11, { fill: INK.human });
    p.circle(d.px(s.w), d.py(height(s.w)), 11, { stroke: INK.bg, width: 2 });

    const e = p.diagram({ x: [0, max(10, s.path.length - 1)], y: [0, top], xLabel: x.xLabel2, yLabel: x.yLabel });
    p.path([[e.x, e.py(height(BEST))], [e.x + e.w, e.py(height(BEST))]], { stroke: INK.good, width: 1.5, dash: [5, 5] });
    p.path(s.path.map((w, i) => [e.px(i), e.py(height(w))]), { stroke: INK.human, width: 2.5 });
    p.circle(e.px(s.path.length - 1), e.py(height(s.w)), 5, { fill: INK.text });
  },
};
