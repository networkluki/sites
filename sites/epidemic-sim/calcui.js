// The calculators on the page: number fields, results and the two curves. The sums are in calc.js.
import { grow, outbreak, testResult } from "./calc.js?v=337c859c29";
import { drawChart } from "./chart.js?v=337c859c29";
import { $, h } from "./dom.js?v=337c859c29";
import { big, fill, fixed, percent, short } from "./format.js?v=337c859c29";
import { curve } from "./seir.js?v=337c859c29";

/** [id, words, min, max, step, value]; the values stay when the language changes. */
const FIELDS = {
  growth: [["start", "calcStart", 1, 1000000, 1, 10], ["doubling", "calcDoubling", 0.5, 100, 0.5, 4], ["days", "calcDays", 0, 365, 1, 28]],
  test: [["prevalence", "testPrevalence", 0, 100, 0.1, 1], ["sensitivity", "testSensitivity", 0, 100, 0.1, 95], ["specificity", "testSpecificity", 0, 100, 0.1, 95]],
  r: [["r0", "calcR0", 0.1, 20, 0.1, 3], ["coverage", "calcCoverage", 0, 100, 1, 0], ["efficacy", "calcEfficacy", 0, 100, 1, 90], ["incubation", "calcIncubation", 0.5, 30, 0.5, 3], ["infectious", "calcInfectious", 0.5, 30, 0.5, 6]],
};
const input = (group, id) => $(`${group}-${id}`);

export function buildCalculators(t, update) {
  for (const [group, fields] of Object.entries(FIELDS)) {
    $(`${group}-inputs`).replaceChildren(...fields.map(([id, words, min, max, step, value]) => {
      const old = input(group, id)?.value;
      const el = h("input", { type: "number", id: `${group}-${id}`, min: String(min), max: String(max), step: String(step), value: old ?? String(value), attrs: { inputmode: "decimal" } });
      el.addEventListener("input", update);
      return h("label", { class: "number", htmlFor: el.id }, h("span", { text: t[words] }), el);
    }));
  }
}
/** The numbers of one calculator, or null (and the field is marked) when one is outside its range. */
function read(group, lang, t, sayBad) {
  const out = {};
  let bad = null;
  for (const [id, , min, max] of FIELDS[group]) {
    const el = input(group, id);
    const v = el.value.trim() === "" ? NaN : Number(el.value);
    const ok = Number.isFinite(v) && v >= min && v <= max;
    el.setAttribute("aria-invalid", String(!ok));
    if (!ok) bad ??= [min, max];
    out[id] = v;
  }
  if (bad) sayBad(fill(t.calcBad, { min: short(bad[0], lang), max: short(bad[1], lang) }));
  return bad ? null : out;
}
const put = (id, text) => {
  if ($(id).textContent !== text) $(id).textContent = text;
};

function growth(lang, t) {
  const v = read("growth", lang, t, (text) => put("growth-out", text));
  const g = v && grow(v);
  if (g) put("growth-out", fill(t.growthResult, { days: short(v.days, lang), end: big(g.end, lang), n: short(g.doublings, lang), daily: percent(g.daily, lang) }));
}
function test(lang, t) {
  const v = read("test", lang, t, (text) => put("test-out", text));
  const r = v && testResult({ prevalence: v.prevalence / 100, sensitivity: v.sensitivity / 100, specificity: v.specificity / 100 });
  if (!r) return $("test-table").replaceChildren();
  put("test-out", `${r.ppv === null ? t.testNoneP : fill(t.testPositive, { v: percent(r.ppv, lang, r.ppv < 0.1 ? 1 : 0) })} ${r.npv === null ? t.testNoneN : fill(t.testNegative, { v: percent(r.npv, lang, 2) })}`);
  const n = (x) => fixed(x, lang, 0);
  const row = (name, a, b) => h("tr", {}, h("th", { text: name, attrs: { scope: "row" } }), h("td", { text: n(a) }), h("td", { text: n(b) }));
  $("test-table").replaceChildren(h("table", { class: "numbers" }, h("caption", { text: t.testCaption }),
    h("thead", {}, h("tr", {}, h("td", {}), h("th", { text: t.testIll, attrs: { scope: "col" } }), h("th", { text: t.testWell, attrs: { scope: "col" } }))),
    h("tbody", {}, row(t.testPos, r.tp, r.fp), row(t.testNeg, r.fn, r.tn))));
}

const flat = { samples: null, hover: null, series: [] };
function fromR(lang, t) {
  const v = read("r", lang, t, (text) => put("r-bad", text));
  const r = v && outbreak({ ...v, coverage: v.coverage / 100, efficacy: v.efficacy / 100 });
  $("r-out").hidden = !r;
  if (!r) return;
  put("r-bad", "");
  const days = (d) => fill(t.dayCount, { n: short(Math.abs(d), lang, 1) });
  const rows = [
    ["re", t.rRows.re, short(r.re, lang, 2)],
    ["limit", t.rRows.limit, percent(r.limit, lang)],
    ["need", t.rRows.need, r.need === null ? t.rImpossible : percent(r.need, lang)],
    ["final", t.rRows.final, percent(r.final, lang)],
    ["rate", t.rRows.rate, `${r.rate > 0 ? "+" : ""}${percent(Math.exp(r.rate) - 1, lang, 1)}`],
    ["doubling", r.rate < 0 ? t.rHalves : t.rRows.doubling, r.doubling === null ? t.rNone : days(r.doubling)],
  ];
  $("r-out").replaceChildren(...rows.map(([id, name, text]) => h("div", {}, h("dt", { text: name }), h("dd", { id: `r-out-${id}`, text }))));
  const a = curve({ r0: r.re, incubation: v.incubation, infectious: v.infectious, days: 365, stepsPerDay: 8 });
  const b = curve({ r0: r.re / 2, incubation: v.incubation, infectious: v.infectious, days: 365, stepsPerDay: 8 });
  const top = (c) => c.reduce((m, p) => (p[3] > m[3] ? p : m));
  const [pa, pb] = [top(a), top(b)];
  let end = 364;
  while (end > 40 && a[end][3] < 0.0005 && b[end][3] < 0.0005) end -= 1;
  flat.samples = a.slice(0, end + 1).map((p, i) => ({ t: p[0], a: p[3] * 100, b: b[i][3] * 100 }));
  flat.series = [r.re, r.re / 2].map((x) => fill(t.flatFull, { r: short(x, lang, 2) }));
  $("chart-flat").setAttribute("aria-label", fill(t.flatLabel, { a: short(r.re, lang, 2), x: percent(pa[3], lang, 1), dx: pa[0], b: short(r.re / 2, lang, 2), y: percent(pb[3], lang, 1), dy: pb[0] }));
}

export function updateCalculators(lang, t) {
  growth(lang, t);
  test(lang, t);
  fromR(lang, t);
}
/** Draws the calculator's curve; prepare(canvas) gives a context in CSS pixels, or null. */
export function drawFlat(prepare, colours, lang, t) {
  const p = flat.samples && prepare($("chart-flat"));
  if (!p) return;
  drawChart(p.ctx, p.width, p.height, flat.samples, {
    series: [{ key: "a", name: flat.series[0], colour: colours.i, width: 2 }, { key: "b", name: flat.series[1], colour: colours.v, dash: [6, 4], width: 2 }],
    colours, lang, unit: lang === "sv" ? "\u00a0%" : "%", day: t.day, minDays: 30, hover: flat.hover,
  });
}
export const setFlatHover = (x) => (flat.hover = x);
