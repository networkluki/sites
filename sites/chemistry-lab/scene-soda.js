// Le Chatelier in a bottle of soda water: CO2 in the gas and CO2 in the water.
import { GLASS, INK, MUTED, SERIES, axes, clear, disc, line, text } from "./draw.js?v=40013b9cc0";
import { $, h } from "./dom.js?v=40013b9cc0";
import { button, showSlider, slider } from "./controls.js?v=40013b9cc0";
import { fill, fixed, sig } from "./format.js?v=40013b9cc0";
import { makeRandom } from "./prng.js?v=40013b9cc0";
import { SLIDERS } from "./settings.js?v=40013b9cc0";
import { MAX_G, addGas, balance, direction, grams, henry, makeBottle, pressureOf, quotient, setOpen, sodaPh, stepBottle } from "./soda.js?v=40013b9cc0";

const SPOTS = (() => {
  const random = makeRandom(42);
  return Array.from({ length: 160 }, () => [random(), random(), random()]);
})();
const DOTS_PER_G = 10;

export function make(settings) {
  return { ...makeBottle(settings), bubbles: 0 };
}
export function step(world, settings) {
  stepBottle(world, settings);
  // How strongly it bubbles, for the picture only.
  const leaving = direction(world, settings) === "leaves" ? 1 : 0;
  world.bubbles += (leaving - world.bubbles) / 60;
}
export const apply = (world) => world;
export function solved({ world, settings }) {
  const out = [];
  if (!world.open && grams(world.dissolved + world.gas) < 0.7) out.push("flat");
  if (!world.open && direction(world, settings) === "balance" && grams(world.dissolved) >= 6.5 && pressureOf(world, settings) < 2.5) out.push("fizz");
  return out;
}
export function look({ world, settings, t, lang }) {
  const words = t.soda;
  const way = direction(world, settings);
  return [words.ways[way], world.open ? words.openText : fill(words[`${way}Text`], { p: fixed(pressureOf(world, settings), lang, 1) })];
}
export function summary(s) {
  const [lead, words] = look(s);
  return `${fill(s.t.soda.sum, { g: fixed(grams(s.world.dissolved), s.lang, 1), p: fixed(pressureOf(s.world, s.settings), s.lang, 1), c: s.settings.celsius })} ${lead} ${words}`;
}
export function readings({ world, settings, t, lang }) {
  return [
    ["pressure", `${sig(pressureOf(world, settings), lang)} bar`],
    ["dissolved", `${fixed(grams(world.dissolved), lang, 2)} g`],
    ["inGas", `${fixed(grams(world.gas), lang, 2)} g`],
    ["quotient", `${sig(quotient(world, settings), lang)} ${t.henryUnit}`],
    ["constant", `${sig(henry(settings.celsius), lang)} ${t.henryUnit}`],
    ["sodaPh", fixed(sodaPh(world), lang, 1)],
  ];
}
export function table({ world, settings, t, lang }) {
  const total = world.dissolved + world.gas;
  return {
    caption: fill(t.soda.tableCaption, { g: fixed(grams(total), lang, 1), l: fixed(settings.space, lang, 2) }),
    head: ["°C", t.r.constant, t.r.pressure, t.r.dissolved],
    rows: [0, 5, 10, 20, 30, 40].map((c) => {
      const b = balance(total, c, settings.space);
      return [String(c), sig(henry(c), lang), `${fixed(b.pressure, lang, 2)} bar`, `${fixed(grams(b.dissolved), lang, 2)} g`];
    }),
  };
}
export function draw(c, { world, settings, t }) {
  const { ctx, w, h: height } = c;
  clear(c);
  const wide = Math.min(w * 0.46, height * 0.62);
  const left = (w - wide) / 2;
  const [top, bottom] = [30, height - 8];
  // The room above the water grows with the slider; the water is the same litre.
  const waterHigh = (bottom - top) * 0.52;
  const airHigh = 12 + ((bottom - top) * 0.48 - 14) * Math.sqrt(settings.space);
  const surface = bottom - waterHigh;
  const lid = surface - airHigh;
  ctx.fillStyle = "rgba(80, 150, 230, 0.38)";
  ctx.fillRect(left, surface, wide, waterHigh);
  line(ctx, [[left, lid], [left, bottom], [left + wide, bottom], [left + wide, lid]], GLASS, 3);
  if (world.open) line(ctx, [[left + wide * 0.62, lid - 16], [left + wide * 1.12, lid - 5]], "#ffb48a", 8);
  else line(ctx, [[left - 3, lid], [left + wide + 3, lid]], "#ffb48a", 8);
  const pad = 9;
  const dots = (grammes, from, to, shift, colour) => {
    const n = Math.min(SPOTS.length, Math.round(grammes * DOTS_PER_G));
    for (let i = 0; i < n; i += 1) {
      const [u, v, k] = SPOTS[(i + shift) % SPOTS.length];
      const x = left + pad + u * (wide - 2 * pad) + Math.sin(world.t * (1 + k) + k * 9) * 3;
      const y = from + pad + v * Math.max(0, to - from - 2 * pad) + Math.cos(world.t * (1 + k * 0.8) + u * 9) * 3;
      disc(ctx, x, y, 3, colour);
    }
  };
  dots(grams(world.gas), lid, surface, 80, "#ffffff");
  dots(grams(world.dissolved), surface, bottom, 0, "#9fd0ff");
  // Bubbles on their way up while gas leaves the water.
  for (let i = 0; i < 22 * world.bubbles; i += 1) {
    const [u, v, k] = SPOTS[i + 30];
    const up = (v + world.t * (0.25 + k * 0.25)) % 1;
    disc(ctx, left + pad + u * (wide - 2 * pad), bottom - 6 - up * (waterHigh - 8), 3 + k * 4, "rgba(255, 255, 255, 0.18)", "#e6f2ff", 1.2);
  }
  text(ctx, "CO₂(g)", left - 8, (lid + surface) / 2, { size: 13, weight: 700, align: "right", max: left - 12 });
  text(ctx, "CO₂(aq)", left - 8, surface + waterHigh / 2, { size: 13, weight: 700, align: "right", max: left - 12 });
  // The pressure gauge.
  const [gx, gy, r] = [left + wide + Math.min(46, (w - left - wide) / 2 + 2), surface - 2, Math.min(28, (w - left - wide) / 2 - 6)];
  if (r > 12) {
    const part = Math.min(1, pressureOf(world, settings) / 8);
    disc(ctx, gx, gy, r, "#1a2036", INK, 2);
    const angle = Math.PI * (0.75 + 1.5 * part);
    line(ctx, [[gx, gy], [gx + Math.cos(angle) * r * 0.75, gy + Math.sin(angle) * r * 0.75]], "#ffb48a", 3);
    text(ctx, "bar", gx, gy + r * 0.62, { size: 10, colour: MUTED, align: "center" });
  }
  text(ctx, t.soda.ways[direction(world, settings)], w / 2, 13, { size: 13, weight: 600, align: "center", max: w - 16 });
}
export function drawSide(c, { world, t, lang }) {
  clear(c);
  const { samples } = world;
  const from = samples[0].t;
  const end = Math.max(from + 20, samples.at(-1).t);
  const a = axes(c, { x: [from, end], y: [0, MAX_G], xName: t.soda.seconds, yName: t.soda.chart, lang });
  line(c.ctx, samples.map((x) => [a.X(x.t), a.Y(x.dissolved)]), SERIES[0], 2.5);
  line(c.ctx, samples.map((x) => [a.X(x.t), a.Y(Math.min(MAX_G, x.pressure))]), SERIES[1], 2.5, [7, 4]);
}
export function panel({ s, set, act }) {
  const { t, settings } = s;
  const key = (colour, words, dashed) => {
    const mark = h("span", { class: `key${dashed ? " dashed" : ""}`, attrs: { "aria-hidden": "true" } });
    mark.style.setProperty("--key", colour);
    return h("li", {}, mark, words);
  };
  return [
    slider("celsius", SLIDERS.soda.celsius, settings.celsius, (celsius) => set({ celsius })),
    slider("space", SLIDERS.soda.space, settings.space, (space) => set({ space })),
    h("div", { class: "row" }, button("gas", t.soda.add, () => act((world) => addGas(world, 1))), button("cap", "", () => act((world, now) => setOpen(world, !world.open, now)))),
    h("ul", { class: "legend" }, key("var(--s1)", t.soda.keyDissolved), key("var(--s2)", t.soda.keyPressure, true)),
    h("p", { class: "note", text: t.soda.help }),
  ];
}
export function refresh({ world, settings, t, lang }) {
  showSlider("celsius", settings.celsius, fill(t.soda.celsius, { c: settings.celsius }));
  showSlider("space", settings.space, fill(t.soda.space, { l: fixed(settings.space, lang, 2) }));
  $("cap").textContent = world.open ? t.soda.close : t.soda.open;
  $("gas").disabled = world.open || grams(world.dissolved + world.gas) >= MAX_G - 0.01;
}
