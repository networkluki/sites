// Experiment 3: the bottleneck. The slowest step decides how fast everything goes.
import { fill, number, percent } from "./format.js?v=ed7b40eb39";
import { chain, STEPS } from "./model.js?v=ed7b40eb39";
import { INK } from "./view.js?v=ed7b40eb39";

const { floor, log10, max, min } = Math;
const LAP = 6; // seconds for one discovery without AI
const LAPS = 8;
const speedOf = (s) => 10 ** s.power;

export default {
  id: "chain",
  make: (old) => ({ time: 0, found: 0, power: old?.power ?? 1, on: old?.on ?? { ideas: true, code: true, analysis: true, experiments: false, machines: false, review: false } }),
  done: (s) => s.time >= LAP * LAPS,
  step(s, dt) {
    const d = min(dt, LAP * LAPS - s.time);
    s.time += d;
    s.found += (d / LAP) * chain(s.on, speedOf(s)).gain;
    return s.time >= LAP * LAPS ? "end" : null;
  },
  controls: (s, { t, x }, ui) => [
    ui.slider("power", x.speed, { min: 0, max: 4, step: 0.05, value: () => s.power, text: (v) => `${number(10 ** v, t, 2)} ×`, set: (v) => { s.power = v; } }),
    ui.checks("on", x.takes, x.steps, s.on),
  ],
  hud(s, { t, x }) {
    const c = chain(s.on, speedOf(s));
    return [
      ["gain", `${number(c.gain, t)} ×`, x.gainNote],
      ["limit", c.limit === Infinity ? x.noLimit : `${number(c.limit, t)} ×`, x.limitNote],
      ["slowest", x.steps[c.slowest], fill(x.ofTime, { n: percent(max(...c.times) / c.total, t) })],
      ["found", number(floor(s.found + 1e-9), t), fill(x.without, { n: floor(s.time / LAP + 1e-9) })],
    ];
  },
  say(s, { x }) {
    const c = chain(s.on, speedOf(s));
    if (c.limit === 1) return x.say.none;
    if (c.limit === Infinity) return x.say.all;
    return c.gain > 0.8 * c.limit ? x.say.stuck : x.say.room;
  },
  draw(p, s, { t, x }) {
    const m = p.main;
    const speed = speedOf(s);
    const c = chain(s.on, speed);
    const [left, right] = [m.x + 20, m.x + m.w - 20];
    const area = m.h * 0.7;
    const row = area / STEPS.length;
    const wide = (right - left) / max(...STEPS.map((r) => r[1]));
    // Where in the chain the work is right now.
    let place = (s.found % 1) * c.total;
    STEPS.forEach(([id, part], i) => {
      const y = m.y + 12 + row * i;
      const bar = min(16, row * 0.32);
      const top = y + p.font + 6;
      const now = c.times[i];
      const slow = id === c.slowest;
      p.label(x.steps[id], left, y + p.font, { align: "left", box: m, bold: slow, color: slow ? INK.bad : INK.text });
      p.g.fillStyle = INK.grid;
      p.g.fillRect(left, top, part * wide, bar);
      p.g.globalAlpha = 0.45;
      p.g.fillStyle = s.on[id] ? INK.ai : INK.human;
      p.g.fillRect(left, top, max(2, now * wide), bar);
      p.g.globalAlpha = 1;
      p.g.fillRect(left, top, max(0, min(now, place)) * wide, bar);
      place -= now;
    });
    // One dot for every finished discovery.
    [[x.withoutAi, s.time / LAP, INK.human], [x.withAi, s.found, INK.ai]].forEach(([name, value, color], i) => {
      const y = m.y + area + 24 + i * ((m.h - area - 24) / 2);
      const n = floor(value + 1e-9);
      p.label(`${name}: ${number(n, t)}`, left, y + p.font - 4, { align: "left", box: m, color });
      const fits = floor((right - left) / 11);
      for (let k = 0; k < min(n, fits); k += 1) p.circle(left + 4 + k * 11, y + p.font + 9, 4, { fill: color });
    });

    const d = p.diagram({ x: [0, 4], y: [0, 4], xLabel: x.xLabel, yLabel: x.yLabel });
    p.path([[d.px(0), d.py(0)], [d.px(4), d.py(4)]], { stroke: INK.dim, width: 1.5, dash: [3, 5] });
    p.label(x.ideal, d.px(2.6), d.py(2.9), { color: INK.dim, align: "right", size: p.font - 1 });
    if (c.limit < Infinity) {
      p.path([[d.x, d.py(log10(c.limit))], [d.x + d.w, d.py(log10(c.limit))]], { stroke: INK.bad, width: 2, dash: [7, 5] });
      p.label(`${x.roof}: ${number(c.limit, t)} ×`, d.x + d.w, d.py(log10(c.limit)) - 8, { color: INK.bad, align: "right", size: p.font - 1 });
    }
    p.path(Array.from({ length: 81 }, (_, i) => [d.px(i / 20), d.py(log10(chain(s.on, 10 ** (i / 20)).gain))]), { stroke: INK.ai, width: 3 });
    p.circle(d.px(s.power), d.py(log10(c.gain)), 6, { fill: INK.text });
  },
};
