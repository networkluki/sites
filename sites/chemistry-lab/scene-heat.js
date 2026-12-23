// Ice, water and steam: a pot of particles and the heating curve.
import { GLASS, MUTED, SERIES, axes, clear, disc, line, text } from "./draw.js?v=40013b9cc0";
import { showSlider, slider } from "./controls.js?v=40013b9cc0";
import { h } from "./dom.js?v=40013b9cc0";
import { fill, fixed } from "./format.js?v=40013b9cc0";
import { COLDEST, HOTTEST, PARTS, TOTAL, makePot, phases, secondsFor, startOf, stateAt, stepPot } from "./heat.js?v=40013b9cc0";
import { makeRandom } from "./prng.js?v=40013b9cc0";
import { SLIDERS } from "./settings.js?v=40013b9cc0";

const COUNT = 72;
const SPOTS = (() => {
  const random = makeRandom(11);
  return Array.from({ length: COUNT }, () => [random(), random(), random(), random()]);
})();

export const make = () => ({ ...makePot(), clock: 0 });
export function step(world, settings) {
  stepPot(world, settings);
  world.clock += 1 / 120;
}
export const apply = (world) => world;
export function solved({ world, settings, playing }) {
  const { part, share } = stateAt(world.heat);
  const out = [];
  // Passing by is not enough: the time or the burner must have been stopped.
  if ((!playing || settings.power === 0) && part === "melting" && share >= 0.45 && share <= 0.55) out.push("melting");
  if (part === "steam") out.push("steam");
  return out;
}
/** Minutes and seconds in the pot. */
const clock = (seconds, t) => fill(t.heat.clock, { m: Math.floor(Math.round(seconds) / 60), s: Math.round(seconds) % 60 });
export function look({ world, settings, t, lang }) {
  const { part, temperature, share } = stateAt(world.heat);
  const words = t.heat;
  const cooling = settings.power < 0;
  const note = settings.power === 0 ? words.still : words[cooling ? "cooling" : "heating"][part];
  return [`${fixed(temperature, lang, part === "melting" || part === "boiling" ? 0 : 1)} °C:`, `${fill(words.parts[part], { n: fixed(share * 100, lang, 0) })} ${note}`];
}
export function summary(s) {
  const [lead, words] = look(s);
  return `${lead} ${words} ${fill(s.t.heat.sum, { kj: fixed(s.world.heat * s.settings.mass, s.lang, 0) })}`;
}
export function readings({ world, settings, t, lang }) {
  const { temperature } = stateAt(world.heat);
  const { ice, liquid, steam } = phases(world.heat);
  const percent = (x) => fixed(x * 100, lang, 0);
  return [
    ["celsius", `${fixed(temperature, lang, 1)} °C`],
    ["heatIn", `${fixed(world.heat * settings.mass, lang, 0)} kJ`],
    ["phases", `${percent(ice)} / ${percent(liquid)} / ${percent(steam)} %`],
    ["potTime", clock(world.t, t)],
    ["meltTime", settings.power ? clock(secondsFor("melting", settings.mass, settings.power), t) : "–"],
    ["boilTime", settings.power ? clock(secondsFor("boiling", settings.mass, settings.power), t) : "–"],
  ];
}
export function table({ settings, t, lang }) {
  return {
    caption: fill(t.heat.tableCaption, { kg: fixed(settings.mass, lang, 1) }),
    head: [t.heat.partName, t.heat.perKg, t.heat.forThis, t.heat.shareOfAll],
    rows: PARTS.map(([id, size]) => [t.heat.partNames[id], `${fixed(size, lang, 0)} kJ`, `${fixed(size * settings.mass, lang, 0)} kJ`, `${fixed((size / TOTAL) * 100, lang, 0)} %`]),
  };
}
export function draw(c, { world, settings }) {
  const { ctx, w, h: height } = c;
  clear(c);
  const { temperature } = stateAt(world.heat);
  const { ice, liquid } = phases(world.heat);
  const wide = Math.min(w * 0.66, height * 1.15);
  const left = (w - wide) / 2;
  const [top, bottom] = [12, height - 34];
  const time = world.clock;
  line(ctx, [[left, top], [left, bottom], [left + wide, bottom], [left + wide, top]], GLASS, 3);
  const columns = 12;
  const gap = (wide - 16) / columns;
  const r = Math.max(3, gap * 0.36);
  // Every particle has a place in the ice, one in the liquid and a path in the steam.
  const solidCount = Math.round(ice * COUNT);
  const liquidCount = Math.round((ice + liquid) * COUNT);
  const shake = 0.25 + 0.75 * ((temperature - COLDEST) / (HOTTEST - COLDEST));
  const liquidHigh = Math.max(gap, Math.ceil(COUNT / columns) * gap * 0.86);
  for (let i = 0; i < COUNT; i += 1) {
    const [u, v, k, q] = SPOTS[i];
    const row = Math.floor(i / columns);
    let x;
    let y;
    let colour;
    if (i < solidCount) {
      x = left + 8 + ((i % columns) + (row % 2 ? 0.9 : 0.4)) * gap * 0.97 + Math.sin(time * 14 + k * 40) * gap * 0.07 * shake;
      y = bottom - 6 - r - row * gap * 0.9 + Math.cos(time * 13 + q * 40) * gap * 0.07 * shake;
      colour = "#dff1ff";
    } else if (i < liquidCount) {
      const drift = time * (0.35 + 0.35 * shake);
      const [a, b] = [wave(2 * u + drift * (0.1 + k * 0.12)), wave(2 * v + drift * (0.12 + q * 0.12))];
      x = left + 8 + r + a * (wide - 16 - 2 * r);
      y = bottom - 6 - r - b * Math.max(0, liquidHigh - 2 * r);
      colour = "#5aa9ff";
    } else {
      const speed = 0.35 + 0.25 * k;
      x = left + 8 + r + wave(2 * u + time * speed) * (wide - 16 - 2 * r);
      y = bottom - 6 - r - wave(2 * v + time * speed * (0.6 + q * 0.7)) * (bottom - top - 12 - 2 * r);
      colour = "#ffcf8a";
    }
    disc(ctx, x, y, r, colour, "#0b1022", 1);
  }
  // Heat from below, or cold.
  const n = Math.round((Math.abs(settings.power) / 2000) * 9);
  for (let i = 0; i < n; i += 1) {
    const x = left + (wide * (i + 0.5)) / n;
    const [a, b] = settings.power > 0 ? [bottom + 27, bottom + 9] : [bottom + 9, bottom + 27];
    line(ctx, [[x, a], [x, b]], settings.power > 0 ? "#ff7a45" : "#6fc3ff", 3);
    line(ctx, [[x - 4, b + Math.sign(a - b) * 5], [x, b], [x + 4, b + Math.sign(a - b) * 5]], settings.power > 0 ? "#ff7a45" : "#6fc3ff", 3);
  }
  // The thermometer.
  const [tx, t0, t1] = [Math.max(14, left - 26), top + 6, bottom - 12];
  line(ctx, [[tx, t0], [tx, t1]], "#1f2742", 9);
  const share = (temperature - COLDEST) / (HOTTEST - COLDEST);
  line(ctx, [[tx, t1], [tx, t1 - share * (t1 - t0)]], "#ff7a45", 5);
  disc(ctx, tx, t1 + 5, 8, "#ff7a45", GLASS, 1.5);
  for (const mark of [0, 100]) {
    const y = t1 - ((mark - COLDEST) / (HOTTEST - COLDEST)) * (t1 - t0);
    line(ctx, [[tx + 5, y], [tx + 10, y]], MUTED, 1.5);
  }
}
/** Back and forth between 0 and 1, so that particles turn at the walls. */
const wave = (x) => Math.abs((((x % 2) + 2) % 2) - 1);

export function drawSide(c, { world, settings, t, lang }) {
  clear(c);
  const { ctx } = c;
  const total = TOTAL * settings.mass;
  const a = axes(c, { x: [0, total], y: [COLDEST, HOTTEST], xName: t.heat.xName, yName: "°C", lang });
  let heat = 0;
  const points = [[a.X(0), a.Y(COLDEST)]];
  for (const [, size, , to] of PARTS) {
    heat += size * settings.mass;
    points.push([a.X(heat), a.Y(to)]);
  }
  line(ctx, points, SERIES[0], 3);
  for (const id of ["melting", "boiling"]) {
    const [, size, at] = PARTS.find((p) => p[0] === id);
    const x = a.X((startOf(id) + (id === "melting" ? 0 : size / 2)) * settings.mass);
    text(ctx, t.heat.partNames[id], x, a.Y(at) + (id === "melting" ? 13 : 14), { size: 11, colour: MUTED, align: id === "melting" ? "left" : "center", max: a.X(size * settings.mass) - a.left + 30 });
  }
  disc(ctx, a.X(world.heat * settings.mass), a.Y(stateAt(world.heat).temperature), 6, "#ffb48a", "#0b1022", 1.5);
}
export function panel({ s, set }) {
  const { t, settings } = s;
  return [
    slider("power", SLIDERS.heat.power, settings.power, (power) => set({ power })),
    slider("mass", SLIDERS.heat.mass, settings.mass, (mass) => set({ mass })),
    h("p", { class: "note", text: t.heat.help }),
  ];
}
export function refresh({ settings, t, lang }) {
  const { power, mass } = settings;
  showSlider("power", power, power === 0 ? t.heat.off : fill(power > 0 ? t.heat.warm : t.heat.cool, { w: fixed(Math.abs(power), lang, 0) }));
  showSlider("mass", mass, fill(t.heat.mass, { kg: fixed(mass, lang, 1) }));
}
