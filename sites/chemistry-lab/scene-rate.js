// Reaction rate: a box of particles, the energy hill and the amounts over time.
import { GRID, INK, MUTED, SERIES, axes, clear, disc, line, text } from "./draw.js?v=40013b9cc0";
import { $, h } from "./dom.js?v=40013b9cc0";
import { showSlider, slider } from "./controls.js?v=40013b9cc0";
import { fill, fixed, sig } from "./format.js?v=40013b9cc0";
import { BOX, R, RADIUS, barrierOf, boltzmann, makeBox, setTemperature, speedUp, stepBox } from "./kinetics.js?v=40013b9cc0";
import { SLIDERS } from "./settings.js?v=40013b9cc0";

const COLOURS = Object.freeze({ A: "#5aa9ff", B: "#ff9d5c", C: "#3fd6b0", D: "#c79bff" });
const REAL_EA = 50; // kJ/mol, a common size for a real reaction, only for the comparison in the readings
const ROOM = 298.15;
const DIM = "#7c86ad"; // the hill without the catalyst

export const make = ({ pairs, temperature }) => makeBox({ pairs, temperature });
export const step = (world, settings) => stepBox(world, settings);
/** A new temperature takes hold at once; another number of particles needs a new start. */
export function apply(world, settings, changed) {
  if ("pairs" in changed) return make(settings);
  if ("temperature" in changed) setTemperature(world, settings.temperature);
  return world;
}
const share = (world) => world.products / world.pairs;
export const solved = ({ world, settings }) => (world.half !== null && share(world) >= 0.75 && world.t <= 20 && settings.temperature <= 300 && settings.ea >= 12 ? ["fast"] : []);

export function look({ world, settings, t, lang }) {
  const words = t.rate;
  const chance = boltzmann(barrierOf(settings), settings.temperature);
  const lead = fill(words.lead, { p: fixed(chance * 100, lang, chance < 0.01 ? 2 : 1) });
  if (share(world) >= 0.999) return [words.finished, words.finishedText];
  return [lead, settings.catalyst ? words.withCatalyst : settings.temperature >= 450 ? words.hot : settings.temperature < 290 ? words.cold : words.normal];
}
export function summary(s) {
  const [lead, words] = look(s);
  return `${fill(s.t.rate.sum, { done: s.world.products, all: s.world.pairs, s: fixed(s.world.t, s.lang, 0) })} ${lead} ${words}`;
}
export function readings({ world, settings, t, lang }) {
  const chance = boltzmann(barrierOf(settings), settings.temperature);
  return [
    ["time", `${fixed(world.t, lang, 1)} s`],
    ["done", `${world.products} / ${world.pairs}`],
    ["half", world.half === null ? "–" : `${fixed(world.half, lang, 1)} s`],
    ["chance", `${sig(chance * 100, lang, 3)} %`],
    ["measured", world.meetings ? `${sig((world.hits / world.meetings) * 100, lang, 2)} % (${world.hits} / ${world.meetings})` : "–"],
    ["real", `${sig(speedUp(REAL_EA, ROOM, settings.temperature), lang, 2)} ×`],
  ];
}
export function table({ world, t, lang }) {
  const rows = world.samples.filter((x) => Math.abs(x.t - Math.round(x.t)) < 1e-6).slice(-15).reverse();
  return { caption: t.rate.tableCaption, head: [t.time, "A + B", "C + D"], rows: rows.map((x) => [fixed(x.t, lang, 0), String(x.reactants), String(x.products)]) };
}

export function draw(c, { world, settings, t }) {
  const { ctx, w, h: height } = c;
  clear(c);
  const scale = Math.min((w - 8) / BOX.width, (height - 8) / BOX.height);
  const [left, top] = [(w - BOX.width * scale) / 2, (height - BOX.height * scale) / 2];
  // The background gets warmer with the temperature.
  const heat = (settings.temperature - 250) / 350;
  ctx.fillStyle = `rgba(255, 110, 50, ${(heat * 0.22).toFixed(3)})`;
  ctx.fillRect(left, top, BOX.width * scale, BOX.height * scale);
  ctx.strokeStyle = settings.catalyst ? "#ffd76b" : "#5a648c";
  ctx.lineWidth = settings.catalyst ? 5 : 2;
  ctx.setLineDash(settings.catalyst ? [10, 6] : []);
  ctx.strokeRect(left, top, BOX.width * scale, BOX.height * scale);
  ctx.setLineDash([]);
  const r = RADIUS * scale;
  for (const p of world.particles) {
    const [x, y] = [left + p.x * scale, top + p.y * scale];
    if (p.flash > 0) disc(ctx, x, y, r * (1 + p.flash * 1.2), "transparent", "#ffffff", 1.5);
    disc(ctx, x, y, r, COLOURS[p.kind], "#0b1022", 1);
    if (r >= 5.5) text(ctx, p.kind, x, y + 0.5, { size: r * 1.25, weight: 700, colour: "#14161f", align: "center" });
  }
}
function hill(c, box, { settings, t, lang }) {
  const { ctx } = c;
  const [left, top, right, bottom] = box;
  const low = bottom - top < 100;
  const barrier = `Ea ${fixed(barrierOf(settings), lang, 1)} kJ/mol`;
  text(ctx, low ? `${t.rate.hill}, ${barrier}` : t.rate.hill, left + 6, top + 11, { size: 12, weight: 600, max: right - left - 12 });
  const [a, b] = [left + 14, right - 14];
  const floor = bottom - (low ? 22 : 28);
  const high = SLIDERS.rate.ea.max * 1.08;
  const Y = (e) => floor - (e / high) * (floor - top - (low ? 24 : 42));
  const drop = (floor - top) * 0.1;
  const shape = (ea) => Array.from({ length: 61 }, (_, i) => {
    const u = i / 60;
    const bump = Math.exp(-(((u - 0.5) / 0.14) ** 2));
    return [a + (b - a) * u, Y(0) - drop * 0.5 + (u > 0.5 ? drop * (1 - bump) : 0) - (Y(0) - Y(ea)) * bump];
  });
  if (settings.catalyst) line(ctx, shape(settings.ea), DIM, 2, [5, 5]);
  line(ctx, shape(barrierOf(settings)), settings.catalyst ? "#ffd76b" : SERIES[0], 3);
  // The energy of the push along the line between the centres has the mean RT.
  const mean = Y(R * settings.temperature) - drop * 0.5;
  line(ctx, [[a, mean], [a + (b - a) * 0.3, mean]], SERIES[1], 2, [2, 5]);
  text(ctx, "A + B", a, bottom - 10, { size: 11, colour: MUTED });
  text(ctx, "C + D", b, bottom - 10, { size: 11, colour: MUTED, align: "right" });
  if (!low) text(ctx, barrier, left + 6, top + 26, { size: 11, colour: INK, max: right - left - 12 });
}
export function drawSide(c, s) {
  const { world, t, lang } = s;
  const { ctx, w, h: height } = c;
  clear(c);
  const beside = w > height * 1.35;
  const first = beside ? [0, 0, w * 0.46, height] : [0, 0, w, height * 0.48];
  const second = beside ? [w * 0.46, 0, w, height] : [0, height * 0.5, w, height];
  line(ctx, beside ? [[w * 0.46, 6], [w * 0.46, height - 6]] : [[6, height * 0.49], [w - 6, height * 0.49]], GRID, 1);
  hill(c, first, s);
  const end = Math.max(10, world.t);
  const a = axes(c, { x: [0, end], y: [0, world.pairs], xName: t.rate.seconds, yName: t.rate.amounts, lang, box: second });
  const thin = Math.max(1, Math.floor(world.samples.length / 240));
  const points = (key) => world.samples.filter((_, i) => i % thin === 0 || i === world.samples.length - 1).map((x) => [a.X(x.t), a.Y(x[key])]);
  line(ctx, points("reactants"), SERIES[0], 2.5);
  line(ctx, points("products"), SERIES[2], 2.5, [7, 4]);
}

export function panel({ s, set }) {
  const { t, settings } = s;
  const catalyst = h("input", { type: "checkbox", id: "catalyst", checked: settings.catalyst });
  catalyst.addEventListener("change", () => set({ catalyst: catalyst.checked }));
  return [
    slider("temperature", SLIDERS.rate.temperature, settings.temperature, (temperature) => set({ temperature })),
    slider("ea", SLIDERS.rate.ea, settings.ea, (ea) => set({ ea })),
    h("label", { class: "check" }, catalyst, " ", h("span", { text: t.rate.catalyst })),
    slider("pairs", SLIDERS.rate.pairs, settings.pairs, (pairs) => set({ pairs })),
    h("ul", { class: "legend" }, ...["A", "B", "C", "D"].map((kind) => {
      const key = h("span", { class: "swatch", text: kind, attrs: { "aria-hidden": "true" } });
      key.style.setProperty("--swatch", COLOURS[kind]);
      return h("li", {}, key, t.rate.kinds[kind]);
    })),
    h("p", { class: "note", text: t.rate.help }),
  ];
}
export function refresh({ settings, t, lang }) {
  showSlider("temperature", settings.temperature, fill(t.rate.temperature, { k: settings.temperature, c: fixed(settings.temperature - 273.15, lang, 0) }));
  showSlider("ea", settings.ea, fill(t.rate.ea, { ea: settings.ea }));
  showSlider("pairs", settings.pairs, fill(t.rate.pairs, { n: settings.pairs }));
  $("catalyst").checked = settings.catalyst;
}
