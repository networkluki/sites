// Demo for the visualisation module: the same four numbers as a bar chart with an honest axis
// (from 0) and with a truncated one (from 80).
import { button, dataTable, frame, h, s, tableDetails } from "./charts.js?v=ccb688fcc4";
import { AXIS_DATA, AXIS_TRUNCATED_FROM } from "./datasets.js?v=ccb688fcc4";

export function buildAxisDemo(ctx) {
  const { t, fmt } = ctx;
  const host = h("div", { class: "chart", id: "axis-chart" });
  const summary = h("p", { class: "chart-summary", id: "axis-summary", attrs: { role: "status" } });
  const radios = ["honest", "truncated"].map((mode) => {
    const input = h("input", { type: "radio", name: "axis-mode", id: `axis-${mode}`, value: mode, checked: ctx.state.axis === mode });
    input.addEventListener("change", () => {
      ctx.set({ axis: mode });
      draw();
    });
    return h("label", { class: "choice", htmlFor: `axis-${mode}` }, [input, h("span", { text: mode === "honest" ? t.axisHonest : t.axisTruncated(AXIS_TRUNCATED_FROM) })]);
  });

  function draw() {
    const truncated = ctx.state.axis === "truncated";
    const min = truncated ? AXIS_TRUNCATED_FROM : 0;
    const max = truncated ? 88 : 100;
    const f = frame(host, {
      height: 260,
      label: t.axisLabel(min),
      x: { min: 0, max: AXIS_DATA.length, ticks: [] },
      y: { min, max, ticks: truncated ? [80, 82, 84, 86, 88] : [0, 20, 40, 60, 80, 100], title: t.axisValue, format: (v) => fmt(v, 0) },
    });
    const marks = s("g", { class: "marks", "aria-hidden": "true" });
    AXIS_DATA.forEach((item, i) => {
      const x0 = f.sx(i + 0.2);
      const x1 = f.sx(i + 0.8);
      marks.append(
        s("rect", { class: "bar series-a", x: x0, y: f.sy(item.value), width: x1 - x0, height: f.bottom - f.sy(item.value), "data-bar": item.id }),
        s("text", { class: "mark-label", x: (x0 + x1) / 2, y: f.sy(item.value) - 5, "text-anchor": "middle", text: fmt(item.value, 0) }),
        s("text", { class: "tick", x: (x0 + x1) / 2, y: f.bottom + 16, "text-anchor": "middle", text: t.axisProduct(item.id) }),
      );
    });
    if (truncated) marks.append(s("text", { class: "warn-label", x: f.left + 6, y: f.bottom - 6, text: t.axisBreak(min) }));
    f.svg.append(marks);
    const first = AXIS_DATA[0].value;
    const last = AXIS_DATA[AXIS_DATA.length - 1].value;
    summary.textContent = t.axisSummary({ truncated, from: min, drawn: fmt((last - min) / (first - min), truncated ? 1 : 2), real: fmt((last / first - 1) * 100, 0) });
  }

  const reset = button(t.reset, () => {
    ctx.set({ axis: "honest" });
    node.querySelector("#axis-honest").checked = true;
    draw();
    ctx.say(t.resetDone);
  });
  const node = h("div", { class: "demo", id: "demo-axis" }, [
    h("div", { class: "controls" }, [h("fieldset", { class: "choices" }, [h("legend", { text: t.axisLegend }), ...radios]), h("div", { class: "field" }, [reset])]),
    h("figure", { class: "figure" }, [host, h("figcaption", { text: t.axisCaption })]),
    summary,
    tableDetails(t.showTable, dataTable({ caption: t.axisCaption, head: [t.axisProductHead, t.axisValue], rows: AXIS_DATA.map((item) => [t.axisProduct(item.id), item.value]) })),
  ]);
  host.dataset.summary = "axis-summary";
  return { node, draw };
}
