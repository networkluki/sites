// Demo for the classification module: a threshold slider over a fixed set of scored e-mails, with
// the confusion matrix and the four measures following.
import { button, dataTable, frame, h, legendItem, marker, measures, s, slider, tableDetails } from "./charts.js?v=ccb688fcc4";
import { CLASSIFIED, THRESHOLD_DEFAULT, THRESHOLD_MAX, THRESHOLD_MIN, THRESHOLD_STEP } from "./datasets.js?v=ccb688fcc4";
import { confusion, metrics } from "./metrics.js?v=ccb688fcc4";

export function buildThresholdDemo(ctx) {
  const { t, fmt } = ctx;
  const host = h("div", { class: "chart", id: "thr-chart" });
  const out = h("div", { class: "demo-out" });
  const matrix = h("div", { id: "thr-matrix" });
  const summary = h("p", { class: "chart-summary", id: "thr-summary" });

  const threshold = slider({
    id: "thr-slider",
    label: t.thrSlider,
    min: THRESHOLD_MIN,
    max: THRESHOLD_MAX,
    step: THRESHOLD_STEP,
    value: ctx.state.t,
    format: (v) => fmt(v, 0),
    onInput(value) {
      ctx.set({ t: value });
      draw();
    },
  });
  const reset = button(t.reset, () => {
    ctx.set({ t: THRESHOLD_DEFAULT });
    threshold.set(THRESHOLD_DEFAULT);
    draw();
    ctx.say(t.resetDone);
  });

  function draw() {
    const at = ctx.state.t;
    const cm = confusion(CLASSIFIED.scores, CLASSIFIED.labels, at);
    const m = metrics(cm);
    const f = frame(host, { height: 230, label: t.thrLabel(at), x: { min: 0, max: 100, title: t.thrAxis, ticks: [0, 20, 40, 60, 80, 100], format: (v) => fmt(v, 0) } });
    const rows = [f.top + (f.bottom - f.top) * 0.46, f.bottom - 12];
    const marks = s("g", { class: "marks", "aria-hidden": "true" }, [
      s("rect", { class: "flagged", x: f.sx(Math.min(100, at)), y: f.top, width: Math.max(0, f.right - f.sx(Math.min(100, at))), height: f.bottom - f.top }),
      s("text", { class: "mark-label", x: f.left + 2, y: f.top + 10, text: t.thrRowSpam }),
      s("text", { class: "mark-label", x: f.left + 2, y: rows[0] + 22, text: t.thrRowOther }),
    ]);
    const stacks = new Map();
    CLASSIFIED.scores.forEach((score, i) => {
      const positive = CLASSIFIED.labels[i] === 1;
      const key = `${positive}:${Math.round(score / 2)}`;
      const level = stacks.get(key) ?? 0;
      stacks.set(key, level + 1);
      const x = f.sx(score);
      const y = rows[positive ? 0 : 1] - level * 11;
      const wrong = score >= at !== positive;
      marks.append(marker(positive ? "triangle" : "circle", x, y, 5, { class: positive ? "series-b" : "series-a" }));
      if (wrong) marks.append(s("path", { class: "wrong", d: `M${x - 6} ${y - 6}L${x + 6} ${y + 6}M${x - 6} ${y + 6}L${x + 6} ${y - 6}` }));
    });
    const lineX = f.sx(Math.min(100, at));
    marks.append(s("line", { class: "threshold-line", x1: lineX, x2: lineX, y1: f.top, y2: f.bottom }));
    f.svg.append(marks);

    const cell = (key, name, value, cls) => h("td", { class: cls }, [h("span", { class: "cm-name", text: name }), h("strong", { text: fmt(value, 0), dataset: { out: key } })]);
    matrix.replaceChildren(
      h("table", { class: "confusion" }, [
        h("caption", { text: t.thrMatrix(at) }),
        h("thead", {}, [h("tr", {}, [h("td", {}), h("th", { text: t.thrSaidSpam, attrs: { scope: "col" } }), h("th", { text: t.thrSaidOther, attrs: { scope: "col" } })])]),
        h("tbody", {}, [
          h("tr", {}, [h("th", { text: t.thrIsSpam, attrs: { scope: "row" } }), cell("tp", t.tp, cm.tp, "good"), cell("fn", t.fn, cm.fn, "bad")]),
          h("tr", {}, [h("th", { text: t.thrIsOther, attrs: { scope: "row" } }), cell("fp", t.fp, cm.fp, "bad"), cell("tn", t.tn, cm.tn, "good")]),
        ]),
      ]),
    );
    const show = (v) => (v === null ? t.notDefined : fmt(v, 3));
    out.replaceChildren(
      measures([
        ["accuracy", t.accuracy, show(m.accuracy)],
        ["precision", t.precision, show(m.precision)],
        ["recall", t.recall, show(m.recall)],
        ["f1", "F1", show(m.f1)],
      ]),
    );
    summary.textContent = t.thrSummary({ at, ...cm, accuracy: fmt(m.accuracy * 100, 1), recall: m.recall === null ? null : fmt(m.recall * 100, 0), precision: m.precision === null ? null : fmt(m.precision * 100, 0) });
  }

  const node = h("div", { class: "demo", id: "demo-threshold" }, [
    h("div", { class: "controls" }, [threshold.node, h("div", { class: "field" }, [reset])]),
    h("figure", { class: "figure" }, [
      host,
      h("ul", { class: "legend" }, [legendItem("triangle", "series-b", t.thrLegendSpam), legendItem("circle", "series-a", t.thrLegendOther), h("li", {}, [h("span", { class: "legend-cross", text: "×", attrs: { "aria-hidden": "true" } }), h("span", { text: t.thrLegendWrong })])]),
      h("figcaption", { text: t.thrCaption }),
    ]),
    h("div", { class: "split" }, [matrix, out]),
    summary,
    tableDetails(t.showTable, dataTable({ caption: t.thrTable, head: ["#", t.thrScore, t.thrActual], rows: CLASSIFIED.scores.map((score, i) => [i + 1, score, CLASSIFIED.labels[i] === 1 ? t.thrLegendSpam : t.thrLegendOther]) })),
  ]);
  host.dataset.summary = "thr-summary";
  return { node, draw };
}
