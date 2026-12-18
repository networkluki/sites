// Demo for the statistics module: edit a small data set and watch the measures, a dot plot with a
// box plot, and a histogram follow. Moving the largest value shows what an outlier does to the
// mean and (not) to the median.
import { button, dataTable, frame, h, measures, niceDomain, s, select, slider, tableDetails } from "./charts.js?v=ccb688fcc4";
import { STATS_PRESETS, STATS_PRESET_IDS } from "./datasets.js?v=ccb688fcc4";
import { DataError, MAX_ABS, MAX_POINTS, describe, histogram, parseNumberList } from "./stats.js?v=ccb688fcc4";

const SLIDER_TOP = 200;

export function buildStatsDemo(ctx) {
  const { t, fmt } = ctx;
  const model = ctx.model("stats", () => ({ preset: null, values: [], custom: false }));
  const load = (preset) => {
    model.preset = preset;
    model.values = [...STATS_PRESETS[preset]];
    model.custom = false;
  };
  if (model.preset !== ctx.state.set) load(ctx.state.set);

  const error = h("p", { class: "error", id: "stats-error", attrs: { role: "status" }, hidden: true });
  const out = h("div", { class: "demo-out" });
  const dots = h("div", { class: "chart", id: "stats-dots" });
  const hist = h("div", { class: "chart", id: "stats-hist" });
  const summary = h("p", { class: "chart-summary", id: "stats-summary" });
  const tables = h("div", {});
  const text = (values) => values.map((v) => String(v).replace(".", ctx.lang === "sv" ? "," : ".")).join(" ");
  const input = h("textarea", { id: "stats-values", rows: 3, spellcheck: false, value: text(model.values), attrs: { "aria-describedby": "stats-values-hint stats-error", autocomplete: "off", maxlength: "5000" } });

  const largest = slider({
    id: "stats-largest",
    label: t.statsLargest,
    min: 0,
    max: SLIDER_TOP,
    value: 0,
    format: (v) => fmt(v, 0),
    onInput(value) {
      const top = Math.max(...model.values);
      model.values[model.values.indexOf(top)] = value;
      model.custom = true;
      input.value = text(model.values);
      showError([]);
      draw();
    },
  });

  const preset = select({
    id: "stats-preset",
    label: t.statsPreset,
    options: STATS_PRESET_IDS.map((id) => [id, t.statsPresets[id]]),
    value: model.preset,
    onChange(id) {
      load(id);
      ctx.set({ set: id });
      input.value = text(model.values);
      showError([]);
      draw();
      ctx.say(t.statsLoaded(t.statsPresets[id]));
    },
  });

  function showError(errors) {
    error.hidden = errors.length === 0;
    input.setAttribute("aria-invalid", errors.length ? "true" : "false");
    error.textContent = errors
      .slice(0, 3)
      .map((e) => (e.code === "empty" ? t.errEmpty : e.code === "too-many" ? t.errTooMany(MAX_POINTS) : e.code === "out-of-range" ? t.errRange(e.token, fmt(MAX_ABS, 0)) : t.errNumber(e.token)))
      .join(" ");
  }

  input.addEventListener("input", () => {
    const parsed = parseNumberList(input.value);
    const errors = [...parsed.errors];
    if (parsed.values.length === 0 && errors.length === 0) errors.push({ code: "empty", token: "" });
    showError(errors);
    if (errors.length === 0) {
      model.values = parsed.values;
      model.custom = true;
      draw();
    }
  });

  const reset = button(t.reset, () => {
    load(STATS_PRESET_IDS[0]);
    ctx.set({ set: STATS_PRESET_IDS[0] });
    preset.control.value = model.preset;
    input.value = text(model.values);
    showError([]);
    draw();
    ctx.say(t.resetDone);
  });

  function drawDots(d) {
    const values = [...model.values].sort((a, b) => a - b);
    const [min, max] = niceDomain(d.min, d.max, 6);
    const f = frame(dots, { height: 230, label: t.statsDotsLabel, x: { min, max, title: t.statsValueAxis, format: (v) => fmt(v, Number.isInteger(v) ? 0 : 1) } });
    const r = values.length > 80 ? 3 : values.length > 30 ? 4 : 5;
    const boxMid = f.bottom - 22;
    const base = boxMid - 26;
    const room = base - 52;
    const stacks = new Map();
    const marks = s("g", { class: "marks", "aria-hidden": "true" });
    const columns = values.map((v) => Math.round(f.sx(v) / (2 * r)));
    const tallest = Math.max(...columns.map((c, i) => columns.slice(0, i + 1).filter((x) => x === c).length));
    const gap = Math.min(2 * r, room / tallest);
    values.forEach((v, i) => {
      const level = stacks.get(columns[i]) ?? 0;
      stacks.set(columns[i], level + 1);
      marks.append(s("circle", { class: "dot series-a", cx: f.sx(v), cy: Math.round((base - r - level * gap) * 10) / 10, r }));
    });
    // Box plot: whiskers, box, median line and outliers.
    const b = d.box;
    marks.append(
      s("line", { class: "box-line", x1: f.sx(b.whiskerLow), x2: f.sx(b.q1), y1: boxMid, y2: boxMid }),
      s("line", { class: "box-line", x1: f.sx(b.q3), x2: f.sx(b.whiskerHigh), y1: boxMid, y2: boxMid }),
      s("line", { class: "box-line", x1: f.sx(b.whiskerLow), x2: f.sx(b.whiskerLow), y1: boxMid - 6, y2: boxMid + 6 }),
      s("line", { class: "box-line", x1: f.sx(b.whiskerHigh), x2: f.sx(b.whiskerHigh), y1: boxMid - 6, y2: boxMid + 6 }),
      s("rect", { class: "box", x: f.sx(b.q1), y: boxMid - 10, width: Math.max(1, f.sx(b.q3) - f.sx(b.q1)), height: 20 }),
      s("line", { class: "box-median", x1: f.sx(b.median), x2: f.sx(b.median), y1: boxMid - 10, y2: boxMid + 10 }),
    );
    for (const v of b.outliers) marks.append(s("circle", { class: "box-outlier", cx: f.sx(v), cy: boxMid, r: 3.5 }));
    // Mean (dashed) and median (solid) with text labels on two rows, so that they never collide.
    const label = (value, cls, name, row) => {
      const x = f.sx(value);
      const anchor = x > f.width - 70 ? "end" : x < 70 ? "start" : "middle";
      marks.append(s("line", { class: cls, x1: x, x2: x, y1: 40, y2: base + 2 }), s("text", { class: "mark-label", x, y: 18 + row * 15, "text-anchor": anchor, text: `${name} ${fmt(value, 2)}` }));
    };
    label(d.mean, "mean-line", t.mean, 0);
    label(d.median, "median-line", t.median, 1);
    f.svg.append(marks);
  }

  function drawHist(d) {
    const bins = Math.min(12, Math.max(3, Math.ceil(Math.sqrt(d.n))));
    const { edges, counts } = histogram(model.values, bins);
    const top = Math.max(...counts);
    const f = frame(hist, {
      height: 200,
      label: t.statsHistLabel,
      x: { min: edges[0], max: edges[bins], title: t.statsValueAxis, format: (v) => fmt(v, Number.isInteger(v) ? 0 : 1) },
      y: { min: 0, max: top, ticks: top <= 5 ? Array.from({ length: top + 1 }, (_, i) => i) : undefined, title: t.count, format: (v) => fmt(v, 0) },
    });
    const bars = s("g", { class: "marks", "aria-hidden": "true" });
    counts.forEach((c, i) => {
      const x0 = f.sx(edges[i]);
      const x1 = f.sx(edges[i + 1]);
      bars.append(s("rect", { class: "bar series-a", x: x0 + 0.5, y: f.sy(c), width: Math.max(1, x1 - x0 - 1), height: Math.max(0, f.bottom - f.sy(c)) }));
    });
    f.svg.append(bars);
    return { edges, counts };
  }

  function draw() {
    let d;
    try {
      d = describe(model.values);
    } catch (e) {
      showError([{ code: e instanceof DataError && e.code === "empty" ? "empty" : "not-a-number", token: "" }]);
      return;
    }
    const sortedValues = [...model.values].sort((a, b) => a - b);
    const second = sortedValues.length > 1 ? sortedValues[sortedValues.length - 2] : sortedValues[0];
    largest.input.disabled = d.n < 2;
    largest.set(Math.round(d.max), { min: Math.ceil(second), max: Math.max(SLIDER_TOP, Math.ceil(d.max)) });
    largest.output.textContent = fmt(d.max, Number.isInteger(d.max) ? 0 : 2);
    const na = t.needsTwo;
    const modeText = d.modes.count === 1 && d.n > 1 ? t.noMode : `${d.modes.values.map((v) => fmt(v, Number.isInteger(v) ? 0 : 2)).join(", ")} (${t.times(d.modes.count)})`;
    out.replaceChildren(
      measures([
        ["n", t.statsN, fmt(d.n, 0)],
        ["mean", t.mean, fmt(d.mean)],
        ["median", t.median, fmt(d.median)],
        ["mode", t.mode, modeText],
        ["range", t.range, fmt(d.range)],
        ["q1", t.q1, fmt(d.q1)],
        ["q3", t.q3, fmt(d.q3)],
        ["iqr", t.iqr, fmt(d.iqr)],
        ["var-sample", t.varSample, d.varianceSample === null ? na : fmt(d.varianceSample)],
        ["sd-sample", t.sdSample, d.sdSample === null ? na : fmt(d.sdSample)],
        ["var-pop", t.varPop, fmt(d.variancePopulation)],
        ["sd-pop", t.sdPop, fmt(d.sdPopulation)],
      ]),
    );
    drawDots(d);
    const { edges, counts } = drawHist(d);
    summary.textContent = t.statsSummary({ n: d.n, min: fmt(d.min), max: fmt(d.max), mean: fmt(d.mean), median: fmt(d.median), diff: d.mean - d.median, diffText: fmt(Math.abs(d.mean - d.median)), outliers: d.box.outliers.length });
    const open = tables.querySelector("details")?.open ?? false;
    const details = tableDetails(t.showTable, [
      dataTable({ caption: t.statsTableValues, head: ["#", t.value], rows: sortedValues.map((v, i) => [i + 1, fmt(v, Number.isInteger(v) ? 0 : 2)]) }),
      dataTable({ caption: t.statsTableHist, head: [t.interval, t.count], rows: counts.map((c, i) => [`${fmt(edges[i], 1)} – ${fmt(edges[i + 1], 1)}`, c]) }),
    ]);
    details.open = open;
    tables.replaceChildren(details);
  }

  const node = h("div", { class: "demo", id: "demo-stats" }, [
    h("div", { class: "controls" }, [
      preset.node,
      h("div", { class: "field wide" }, [h("label", { htmlFor: "stats-values", text: t.statsValues }), input, h("p", { class: "hint", id: "stats-values-hint", text: t.statsValuesHint(MAX_POINTS) }), error]),
      largest.node,
      h("div", { class: "field" }, [reset]),
    ]),
    out,
    h("figure", { class: "figure" }, [dots, h("figcaption", { text: t.statsDotsCaption })]),
    summary,
    h("figure", { class: "figure" }, [hist, h("figcaption", { text: t.statsHistCaption })]),
    tables,
  ]);
  dots.dataset.summary = "stats-summary";
  hist.dataset.summary = "stats-summary";
  return { node, draw };
}
