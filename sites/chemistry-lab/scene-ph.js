// The pH lab: a flask with an indicator under a burette, and the titration curve.
import { GLASS, MUTED, axes, clear, disc, line, rgb, text } from "./draw.js?v=40013b9cc0";
import { $, h } from "./dom.js?v=40013b9cc0";
import { button, showSlider, slider } from "./controls.js?v=40013b9cc0";
import { pretty } from "./equations.js?v=40013b9cc0";
import { fill, fixed, sig } from "./format.js?v=40013b9cc0";
import { CLEAR, DROP_ML, FLASK_ML, HOUSEHOLD, INDICATORS, INDICATOR_IDS, KW, MAX_ML, SAMPLES, SAMPLE_IDS, colourAt, colourName, curve, getLiquid, phAt, simplePh } from "./ph.js?v=40013b9cc0";
import { SLIDERS } from "./settings.js?v=40013b9cc0";

const isKnown = (settings) => getLiquid(settings.sample) !== null; // a household liquid: only its usual pH
const phOf = ({ sample, exponent, ml }) => getLiquid(sample)?.ph ?? phAt(sample, exponent, ml);
let kept = { key: "", points: [] };
function curveOf({ sample, exponent }) {
  const key = `${sample} ${exponent}`;
  if (kept.key !== key) kept = { key, points: curve(sample, exponent) };
  return kept.points;
}
export const make = () => ({});
const concentration = (exponent, lang, t) => `${exponent >= -3 ? fixed(10 ** exponent, lang, Math.max(0, -exponent)) : sig(10 ** exponent, lang)} ${t.molar}`;
const nameOf = ({ sample }, t) => t.ph.samples[sample];

export function solved({ settings }) {
  const { sample, exponent, ml, indicator } = settings;
  if (isKnown(settings)) return [];
  const out = [];
  if (SAMPLES[sample].k !== null && Math.abs(ml - FLASK_ML / 2) < 0.31 && exponent >= -3) out.push("halfway");
  if (indicator === "phenolphthalein" && SAMPLES[sample].kind === "acid" && exponent >= -2 && ml <= FLASK_ML + 0.2 && colourName(indicator, phAt(sample, exponent, ml)) !== "acid") out.push("endpoint");
  if (sample === "hcl" && exponent === -8 && ml === 0) out.push("thin");
  return out;
}
export function look({ settings, t, lang }) {
  const words = t.ph;
  const ph = phOf(settings);
  const lead = `pH ${fixed(ph, lang, 2)}:`;
  const colour = words.colours[settings.indicator][colourName(settings.indicator, ph)];
  if (isKnown(settings)) {
    const { low, high } = getLiquid(settings.sample);
    return [`pH ≈ ${fixed(ph, lang, 1)}:`, `${low === high ? words.pureNote : fill(words.about, { low: fixed(low, lang, 1), high: fixed(high, lang, 1) })} ${fill(words.colourIs, { colour })}`];
  }
  const { sample, exponent, ml } = settings;
  const { k } = SAMPLES[sample];
  let note;
  if (exponent <= -7) note = words.notes.thin;
  else if (Math.abs(ml - FLASK_ML) < 0.05) note = k === null ? words.notes.equalStrong : words.notes[sample === "acetic" ? "equalAcetic" : "equalAmmonia"];
  else if (ml === 0) note = words.notes[k === null ? "strong" : "weak"];
  else if (k !== null && Math.abs(ml - FLASK_ML / 2) < 2.5) note = words.notes.buffer;
  else note = ml < FLASK_ML ? words.notes.before : words.notes.after;
  return [lead, `${note} ${fill(words.colourIs, { colour })}`];
}
export const summary = (s) => {
  const [lead, words] = look(s);
  return `${nameOf(s.settings, s.t)}. ${isKnown(s.settings) ? "" : `${fixed(s.settings.ml, s.lang, 1)} ${s.t.ml}. `}${lead} ${words}`;
};
export function readings({ settings, t, lang }) {
  const ph = phOf(settings);
  const known = isKnown(settings);
  const simple = known ? null : simplePh(settings.sample, settings.exponent);
  return [
    ["ph", known ? `≈ ${fixed(ph, lang, 1)}` : fixed(ph, lang, 2)],
    ["hydrogen", `${known ? "≈ " : ""}${sig(10 ** -ph, lang)} ${t.molar}`],
    ["hydroxide", `${known ? "≈ " : ""}${sig(KW / 10 ** -ph, lang)} ${t.molar}`],
    ["added", known ? "–" : `${fixed(settings.ml, lang, 1)} ${t.ml} ${pretty(SAMPLES[SAMPLES[settings.sample].titrant].formula)}`],
    ["simple", simple === null ? "–" : fixed(simple, lang, 0)],
  ];
}
export function table({ settings, t, lang }) {
  if (isKnown(settings)) return { caption: t.ph.liquidCaption, head: [t.ph.liquid, "pH"], rows: HOUSEHOLD.map((x) => [t.ph.samples[x.id], x.low === x.high ? fixed(x.ph, lang, 1) : `${fixed(x.low, lang, 1)}–${fixed(x.high, lang, 1)}`]) };
  return { caption: fill(t.ph.tableCaption, { name: nameOf(settings, t) }), head: [t.ph.addedMl, "pH"], rows: [0, 5, 10, 12.5, 15, 20, 24, 24.9, 25, 25.1, 26, 30, 40, 50].map((ml) => [fixed(ml, lang, 1), fixed(phAt(settings.sample, settings.exponent, ml), lang, 2)]) };
}

// --- Drawing -------------------------------------------------------------------------------------------------------

export function draw(c, { settings, t, lang }) {
  const { ctx, w, h } = c;
  clear(c);
  const known = isKnown(settings);
  const ph = phOf(settings);
  const colour = rgb(colourAt(settings.indicator, ph));
  const x = w / 2;
  const bottom = h - 14;
  const top = known ? h * 0.24 : h * 0.42;
  const wide = Math.min(w * 0.3, (bottom - top) * 0.62);
  const neck = Math.max(9, wide * 0.24);
  const shoulder = top + (bottom - top) * 0.3;
  const slope = (y) => neck + ((wide - neck) * (y - shoulder)) / (bottom - shoulder);
  // The liquid rises as the titrant goes in.
  const level = bottom - (bottom - shoulder) * (known ? 0.72 : 0.45 + 0.4 * (settings.ml / MAX_ML));
  ctx.beginPath();
  ctx.moveTo(x - slope(level), level);
  ctx.lineTo(x + slope(level), level);
  ctx.lineTo(x + wide - 3, bottom - 2);
  ctx.lineTo(x - wide + 3, bottom - 2);
  ctx.closePath();
  ctx.fillStyle = colour;
  ctx.fill();
  line(ctx, [[x - neck, top], [x - neck, shoulder], [x - wide, bottom], [x + wide, bottom], [x + neck, shoulder], [x + neck, top]], GLASS, 2.5);
  line(ctx, [[x - neck - 4, top], [x + neck + 4, top]], GLASS, 2.5);
  if (!known) {
    // The burette empties from the top.
    const tube = Math.max(6, Math.min(11, w * 0.025));
    const [a, b] = [8, h * 0.33];
    const full = b - 14 - a - 6;
    const fluid = a + 6 + full * (settings.ml / MAX_ML);
    ctx.fillStyle = "rgba(205, 222, 232, 0.55)";
    ctx.fillRect(x - tube + 1, fluid, tube * 2 - 2, b - 14 - fluid);
    line(ctx, [[x - tube, a], [x - tube, b - 14], [x - 2, b - 6], [x - 2, b + 2]], GLASS, 2);
    line(ctx, [[x + tube, a], [x + tube, b - 14], [x + 2, b - 6], [x + 2, b + 2]], GLASS, 2);
    for (let i = 0; i <= 5; i += 1) line(ctx, [[x + tube, a + 6 + (full * i) / 5], [x + tube + 5, a + 6 + (full * i) / 5]], GLASS, 1);
    line(ctx, [[x - 9, b - 9], [x + 9, b - 9]], "#ffb48a", 4);
    if (settings.ml > 0 && settings.ml < MAX_ML) disc(ctx, x, b + 12, 3, rgb(CLEAR));
    text(ctx, `${fixed(settings.ml, lang, 1)} ${t.ml}`, x + tube + 12, a + 16, { size: 14, weight: 700, max: w / 2 - tube - 16 });
    text(ctx, pretty(SAMPLES[SAMPLES[settings.sample].titrant].formula), x - tube - 10, a + 16, { size: 14, colour: MUTED, align: "right" });
  }
  const side = x - wide - 8;
  text(ctx, `pH ${fixed(ph, lang, known ? 1 : 2)}`, 10, known ? 20 : h * 0.55, { size: 18, weight: 700, max: Math.max(70, side - 6) });
  text(ctx, t.ph.colours[settings.indicator][colourName(settings.indicator, ph)], w - 8, h * 0.55, { size: 13, align: "right", max: Math.max(60, w / 2 - wide * 0.6 - 14) });
}
/** The colours of the indicator behind the curve, so that the jump and the change can be compared. */
function strip(c, indicator, { Y, left, right }) {
  const { ctx } = c;
  ctx.globalAlpha = 0.5;
  for (let p = 0; p < 14; p += 0.2) {
    ctx.fillStyle = rgb(colourAt(indicator, p + 0.1));
    ctx.fillRect(right - 14, Y(p + 0.2), 14, Y(p) - Y(p + 0.2) + 0.6);
  }
  ctx.globalAlpha = 0.16;
  const { from, to } = INDICATORS[indicator];
  ctx.fillStyle = "#ffffff";
  if (indicator !== "universal") ctx.fillRect(left, Y(to), right - left, Y(from) - Y(to));
  ctx.globalAlpha = 1;
}
export function drawSide(c, { settings, t, lang }) {
  clear(c);
  const { ctx, w, h } = c;
  if (isKnown(settings)) {
    // The pH scale with all the household liquids.
    const left = 26;
    const Y = (p) => 22 + ((14 - p) / 14) * (h - 36);
    for (let p = 0; p < 14; p += 0.25) {
      ctx.fillStyle = rgb(colourAt("universal", p + 0.125));
      ctx.fillRect(left, Y(p + 0.25), 16, Y(p) - Y(p + 0.25) + 0.7);
    }
    for (let p = 0; p <= 14; p += h > 200 ? 1 : 2) text(ctx, String(p), left - 5, Y(p), { size: 11, colour: MUTED, align: "right" });
    text(ctx, "pH", 8, 10, { size: 12, weight: 600 });
    const { low, high, ph } = getLiquid(settings.sample);
    line(ctx, [[left + 24, Y(low)], [left + 24, Y(high) - 0.5]], "#ffb48a", 6);
    text(ctx, nameOf(settings, t), left + 36, Math.max(24, Math.min(h - 14, Y(ph))), { size: 15, weight: 700, max: w - left - 44 });
    return;
  }
  const a = axes(c, { x: [0, MAX_ML], y: [0, 14], xName: t.ph.addedMl, yName: "pH", lang, behind: (area) => strip(c, settings.indicator, area) });
  line(ctx, curveOf(settings).map(({ ml, ph }) => [a.X(ml), a.Y(ph)]), "#5aa9ff", 2.5);
  const at = [a.X(settings.ml), a.Y(phOf(settings))];
  line(ctx, [[at[0], a.bottom], at], "#ffb48a", 1, [3, 4]);
  disc(ctx, at[0], at[1], 5.5, "#ffb48a", "#0b1022", 1.5);
}

// --- Buttons -----------------------------------------------------------------------------------------------------------

export function panel({ s, set }) {
  const { t, settings } = s;
  const words = t.ph;
  const sample = h("select", { id: "sample" },
    h("optgroup", { label: words.titrate }, ...SAMPLE_IDS.map((id) => h("option", { value: id, text: words.samples[id] }))),
    h("optgroup", { label: words.household }, ...HOUSEHOLD.map(({ id }) => h("option", { value: id, text: words.samples[id] }))));
  sample.addEventListener("change", () => set({ sample: sample.value, ml: 0 }));
  const indicator = h("select", { id: "indicator" }, ...INDICATOR_IDS.map((id) => h("option", { value: id, text: words.indicators[id] })));
  indicator.addEventListener("change", () => set({ indicator: indicator.value }));
  const drop = (by) => {
    const node = button(`drop-${String(by).replace(".", "").replace("-", "minus")}`, `${by > 0 ? "+" : "−"}${fixed(Math.abs(by), s.lang, Math.abs(by) < 1 ? 1 : 0)} ${t.ml}`, () => set((now) => ({ ml: Math.max(0, Math.min(MAX_ML, Number((now.ml + by).toFixed(1)))) })));
    node.dataset.drop = String(by);
    return node;
  };
  return [
    slider("ml", SLIDERS.ph.ml, settings.ml, (ml) => set({ ml })),
    h("div", { class: "row", attrs: { role: "group", "aria-label": words.drops } }, drop(-1), drop(-DROP_ML), drop(DROP_ML), drop(1)),
    h("label", { class: "field wide", htmlFor: "sample" }, h("span", { text: words.sample }), sample),
    h("label", { class: "field wide", htmlFor: "indicator" }, h("span", { text: words.indicator }), indicator),
    slider("exponent", SLIDERS.ph.exponent, settings.exponent, (exponent) => set({ exponent })),
    h("p", { class: "note", text: words.help }),
  ];
}
export function refresh({ settings, t, lang }) {
  const known = isKnown(settings);
  $("sample").value = settings.sample;
  $("indicator").value = settings.indicator;
  const titrant = known ? "–" : pretty(SAMPLES[SAMPLES[settings.sample].titrant].formula);
  showSlider("ml", settings.ml, known ? t.ph.noTitration : fill(t.ph.addedLabel, { ml: fixed(settings.ml, lang, 1), name: titrant }));
  showSlider("exponent", settings.exponent, fill(t.ph.strength, { c: known ? "–" : concentration(settings.exponent, lang, t) }));
  $("slider-ml").disabled = $("slider-exponent").disabled = known;
  for (const node of document.querySelectorAll("[data-drop]")) {
    const by = Number(node.dataset.drop);
    node.disabled = known || (by < 0 ? settings.ml <= 0 : settings.ml >= MAX_ML);
  }
}
