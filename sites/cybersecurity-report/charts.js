// Accessible SVG bar charts built with DOM APIs from data.json.
// Each figure gets: a title and subtitle, a legend (two or more series), the SVG with
// <title>/<desc>, a written summary, a hover tooltip, sources, and a data table.

import { barPath, formatTick, formatValue, layoutBars } from "./chart-scale.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const FONT_PX = 12;

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null) continue;
    if (key === "text") node.textContent = value;
    else node.setAttribute(key, String(value));
  }
  node.append(...children.filter(Boolean));
  return node;
}

// Rough text width for the system sans at 12 px; used to keep labels inside the plot.
const textWidth = (text, px = FONT_PX) => String(text).length * px * 0.56;

function sourceTitle(sources, url) {
  return sources.find((s) => s.url === url)?.title || url;
}

/** Draw (or redraw) the SVG for one chart at the given width. */
export function drawChart(chart, width, idBase) {
  const vertical = chart.orientation !== "horizontal";
  const keys = chart.series.map((s) => s.key);
  const values = chart.points.flatMap((p) => keys.map((k) => p.values[k]));
  const longestTick = Math.max(...values.map((v) => textWidth(formatValue(v, chart.format))));
  let box;
  let height;
  if (vertical) {
    height = width < 420 ? 230 : 270;
    box = { x: 44, y: 22, width: width - 44 - 8, height: height - 22 - 30 };
  } else {
    const labelSpace = 18;
    const groupSize = keys.length * 18 + (keys.length - 1) * 2;
    const step = labelSpace + groupSize + 16;
    height = chart.points.length * step + 28;
    box = { x: 4, y: 4, width: width - 4 - longestTick - 12, height: chart.points.length * step };
  }
  const layout = layoutBars(chart, box, { tickCount: vertical ? 5 : width < 420 ? 3 : 5 });
  const titleId = `${idBase}-svg-title`;
  const descId = `${idBase}-svg-desc`;
  const root = svg("svg", {
    class: "chart-svg",
    viewBox: `0 0 ${width} ${height}`,
    width,
    height,
    role: "img",
    "aria-labelledby": `${titleId} ${descId}`,
  });
  root.append(svg("title", { id: titleId, text: chart.title }), svg("desc", { id: descId, text: chart.summary }));

  // Gridlines and value axis (recessive hairlines).
  const grid = svg("g", { class: "grid", "aria-hidden": "true" });
  for (const tick of layout.ticks) {
    const pos = layout.valueScale(tick);
    if (vertical) {
      grid.append(svg("line", { x1: box.x, x2: box.x + box.width, y1: pos, y2: pos, class: tick === 0 ? "baseline" : "gridline" }));
      grid.append(svg("text", { x: box.x - 6, y: pos + 4, "text-anchor": "end", class: "tick", text: formatTick(tick, chart.format) }));
    } else {
      grid.append(svg("line", { x1: pos, x2: pos, y1: box.y, y2: box.y + box.height, class: tick === 0 ? "baseline" : "gridline" }));
      grid.append(svg("text", { x: pos, y: box.y + box.height + 16, "text-anchor": tick === 0 ? "start" : "middle", class: "tick", text: formatTick(tick, chart.format) }));
    }
  }
  root.append(grid);

  // Category labels.
  const labels = svg("g", { class: "labels", "aria-hidden": "true" });
  chart.points.forEach((point, i) => {
    if (vertical) {
      labels.append(svg("text", { x: layout.bands.center(i), y: box.y + box.height + 18, "text-anchor": "middle", class: "category", text: point.label }));
    } else {
      const firstBar = layout.bars.find((b) => b.point === i);
      labels.append(svg("text", { x: box.x, y: firstBar.y - 6, class: "category", text: point.label }));
    }
  });
  root.append(labels);

  // Bars with a value label at the tip.
  const marks = svg("g", { class: "marks" });
  const showAllLabels = !vertical || layout.thickness >= 18 || keys.length === 1;
  for (const bar of layout.bars) {
    const point = chart.points[bar.point];
    const series = chart.series[bar.series];
    const text = `${point.label}, ${series.label}: ${formatValue(bar.value, chart.format)}`;
    const shape = svg("path", {
      d: barPath(bar, vertical ? "top" : "right"),
      class: `bar s${bar.series}`,
      "data-point": bar.point,
      "data-series": bar.series,
      "data-value": bar.value,
      "data-tip": text,
    });
    shape.append(svg("title", { text }));
    marks.append(shape);
    if (showAllLabels || bar.series === 0) {
      const label = formatValue(bar.value, chart.format);
      if (vertical) marks.append(svg("text", { x: bar.x + bar.width / 2, y: bar.y - 5, "text-anchor": "middle", class: "value", "aria-hidden": "true", text: label }));
      else marks.append(svg("text", { x: bar.x + bar.width + 5, y: bar.y + bar.height / 2 + 4, class: "value", "aria-hidden": "true", text: label }));
    }
  }
  root.append(marks);
  return root;
}

function buildTable(chart, sources, tableId) {
  const head = el("tr", {}, el("th", { scope: "col", text: chart.orientation === "horizontal" ? "Category" : "Year" }), chart.series.map((s) => el("th", { scope: "col", text: s.label })), el("th", { scope: "col", text: "Source" }));
  const rows = chart.points.map((point) => {
    const urls = [...new Set(chart.series.map((s) => point.sources[s.key]))];
    return el(
      "tr",
      {},
      el("th", { scope: "row", text: point.label }),
      chart.series.map((s) => el("td", { class: "num", text: formatValue(point.values[s.key], chart.format) })),
      el("td", {}, urls.flatMap((url, i) => [i ? "; " : null, el("a", { href: url, text: sourceTitle(sources, url) })])),
    );
  });
  return el("div", { class: "table-scroll", id: tableId, hidden: "" }, el("table", { class: "data-table" }, el("caption", { text: `Data: ${chart.title}` }), el("thead", {}, head), el("tbody", {}, rows)));
}

/** Render one chart into its <figure>, replacing the fallback text. */
export function renderChart(figure, chart, sources) {
  const idBase = figure.id || `fig-${chart.id}`;
  const tableId = `${idBase}-table`;
  const plot = el("div", { class: "chart-plot" });
  const tooltip = el("div", { class: "chart-tooltip", role: "presentation", hidden: "" });
  const toggle = el("button", { type: "button", class: "table-toggle", "aria-expanded": "false", "aria-controls": tableId, text: "Show data table" });
  const table = buildTable(chart, sources, tableId);
  const urls = [...new Set(chart.points.flatMap((p) => chart.series.map((s) => p.sources[s.key])))];

  const parts = [
    el("figcaption", {}, el("span", { class: "chart-title", text: chart.title }), el("span", { class: "chart-subtitle", text: chart.subtitle })),
    chart.series.length > 1 ? el("ul", { class: "legend" }, chart.series.map((s, i) => el("li", {}, el("span", { class: `swatch s${i}`, "aria-hidden": "true" }), s.label))) : null,
    plot,
    el("p", { class: "chart-summary" }, el("strong", { text: "Summary: " }), chart.summary),
    el("p", { class: "chart-source" }, chart.note ? `${chart.note} ` : "", "Source: ", urls.flatMap((url, i) => [i ? "; " : null, el("a", { href: url, text: sourceTitle(sources, url) })]), "."),
    toggle,
    table,
  ];
  figure.replaceChildren(...parts.filter(Boolean));

  const draw = () => {
    const width = Math.max(260, Math.min(760, Math.floor(plot.clientWidth || 600)));
    if (plot.dataset.width === String(width)) return;
    plot.dataset.width = String(width);
    plot.replaceChildren(drawChart(chart, width, idBase), tooltip);
  };
  draw();
  let timer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(timer);
    timer = setTimeout(draw, 150);
  });

  toggle.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "Hide data table" : "Show data table";
    table.hidden = !open;
  });

  // Hover tooltip for pointer users (the data table carries the same values for everyone).
  plot.addEventListener("pointermove", (event) => {
    const bar = event.target.closest?.(".bar");
    if (!bar) {
      tooltip.hidden = true;
      return;
    }
    tooltip.textContent = bar.dataset.tip;
    tooltip.hidden = false;
    const rect = plot.getBoundingClientRect();
    const x = Math.min(event.clientX - rect.left + 12, rect.width - tooltip.offsetWidth - 4);
    tooltip.style.setProperty("left", `${Math.max(4, x)}px`);
    tooltip.style.setProperty("top", `${Math.max(0, event.clientY - rect.top - 36)}px`);
  });
  plot.addEventListener("pointerleave", () => {
    tooltip.hidden = true;
  });
}
