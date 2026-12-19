// The static figures of the story: drawn with the page's own SVG and HTML, each with a text
// alternative and, where it shows numbers, a table and a link to the sources.
import { canvas, dataTable, h, s, tableDetails, tidy } from "./dom.js?v=e6bed3822c";
import { formatNumber, formatPercent, formatPower, formatSci, withUnit } from "./format.js?v=e6bed3822c";
import { CMB, COMPOSITION, ELEMENTS, KNOWLEDGE_IDS } from "./story.js?v=e6bed3822c";

/** Section 1: "not an explosion, but a stretching space". Two small drawings with captions. */
export function whatFigure(ctx) {
  const text = ctx.c.sections.what.figure;
  const wrong = s("svg", { class: "sketch", viewBox: "0 0 200 140", role: "img", "aria-label": text.wrongAlt });
  wrong.append(s("rect", { class: "sketch-frame", x: 1, y: 1, width: 198, height: 138, rx: 8 }));
  for (let i = 0; i < 12; i += 1) {
    const angle = (i * Math.PI) / 6 + 0.2;
    const r1 = 12;
    const r2 = 34 + (i % 3) * 9;
    const x = 100 + Math.cos(angle) * r2;
    const y = 70 + Math.sin(angle) * r2;
    wrong.append(s("line", { class: "sketch-line", x1: 100 + Math.cos(angle) * r1, y1: 70 + Math.sin(angle) * r1, x2: x.toFixed(1), y2: y.toFixed(1) }), s("circle", { class: "sketch-dot", cx: x.toFixed(1), cy: y.toFixed(1), r: 3 }));
  }
  wrong.append(s("circle", { class: "sketch-dot", cx: 100, cy: 70, r: 6 }), s("line", { class: "sketch-cross", x1: 24, y1: 16, x2: 176, y2: 124 }), s("line", { class: "sketch-cross", x1: 176, y1: 16, x2: 24, y2: 124 }));

  const right = s("svg", { class: "sketch", viewBox: "0 0 200 140", role: "img", "aria-label": text.rightAlt });
  right.append(s("rect", { class: "sketch-frame", x: 1, y: 1, width: 198, height: 138, rx: 8 }));
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      const x = 34 + col * 44;
      const y = 26 + row * 44;
      right.append(s("circle", { class: "sketch-dot", cx: x, cy: y, r: 4 }));
      if (col < 3) right.append(arrow(x + 9, y, x + 35, y));
      if (row < 2) right.append(arrow(x, y + 9, x, y + 35));
    }
  }
  const panel = (svg, label, caption, cls) => h("div", { class: `sketch-panel ${cls}` }, [svg, h("p", {}, [h("strong", { text: `${label}. ` }), tidy(caption)])]);
  const node = h("figure", { class: "figure sketches", id: "fig-what", attrs: { "aria-label": text.title } }, [panel(wrong, text.wrongLabel, text.wrongText, "wrong"), panel(right, text.rightLabel, text.rightText, "right")]);
  return { node, draw: null };
}

// A double-headed arrow: the gap between two neighbours is growing.
function arrow(x1, y1, x2, y2) {
  const g = s("g", { class: "sketch-arrow" });
  const horizontal = y1 === y2;
  g.append(s("line", { x1, y1, x2, y2 }));
  for (const [x, y, dir] of [[x1, y1, -1], [x2, y2, 1]]) {
    const points = horizontal ? `${x},${y} ${x - dir * 5},${y - 3.5} ${x - dir * 5},${y + 3.5}` : `${x},${y} ${x - 3.5},${y - dir * 5} ${x + 3.5},${y - dir * 5}`;
    g.append(s("polygon", { points }));
  }
  return g;
}

const PATTERNS = { ordinary: "solid", darkMatter: "hatch", darkEnergy: "dots", other: "cross", hydrogen: "solid", helium4: "hatch" };

function patternDefs(id) {
  return s("defs", {}, [
    s("pattern", { id: `hatch-${id}`, width: 7, height: 7, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, [s("line", { class: "pattern-mark", x1: 0, y1: 0, x2: 0, y2: 7 })]),
    s("pattern", { id: `dots-${id}`, width: 9, height: 9, patternUnits: "userSpaceOnUse" }, [s("circle", { class: "pattern-dot", cx: 4.5, cy: 4.5, r: 1.4 })]),
    s("pattern", { id: `cross-${id}`, width: 6, height: 6, patternUnits: "userSpaceOnUse" }, [s("path", { class: "pattern-mark", d: "M0 3H6M3 0V6" })]),
  ]);
}

/** Section 5: what the universe is made of. One bar, three patterns, every share written out. */
export function compositionChart(ctx, sources) {
  const { t, lang } = ctx;
  const host = h("div", { class: "chart", id: "comp-chart", dataset: { summary: "comp-summary" } });
  const share = (item) => formatPercent(item.share, lang, 1);
  const summary = h("p", { class: "chart-summary", id: "comp-summary", text: t.compSummary(...COMPOSITION.map(share)) });
  const legend = h("ul", { class: "legend stacked", id: "comp-legend" }, COMPOSITION.map((item) =>
    h("li", { dataset: { part: item.id } }, [
      s("svg", { class: "swatch-svg", width: 22, height: 16, viewBox: "0 0 22 16", "aria-hidden": "true" }, [patternDefs(`legend-${item.id}`), ...segment(item.id, `legend-${item.id}`, 1, 1, 20, 14)]),
      h("span", {}, [h("strong", { text: share(item), dataset: { out: `comp-${item.id}` } }), ` ${t.compParts[item.id]}`]),
    ]),
  ));
  function draw() {
    const { svg, width, height, id } = canvas(host, { height: 96, label: t.compChartLabel, role: "img" });
    svg.append(patternDefs(id));
    const left = 10;
    const right = width - 10;
    let x = left;
    const marks = s("g", { "aria-hidden": "true" });
    for (const item of COMPOSITION) {
      const w = ((right - left) * item.share) / 100;
      marks.append(...segment(item.id, id, x, 28, w, 44));
      const label = share(item);
      if (w > label.length * 8 + 10) marks.append(s("text", { class: "bar-label", x: Math.round(x + w / 2), y: 20, "text-anchor": "middle", text: label }));
      x += w;
    }
    for (const v of [0, 25, 50, 75, 100]) {
      const tx = left + ((right - left) * v) / 100;
      marks.append(s("line", { class: "axis", x1: tx, x2: tx, y1: 72, y2: 77 }));
      marks.append(s("text", { class: "tick", x: tx, y: height - 4, "text-anchor": v === 0 ? "start" : v === 100 ? "end" : "middle", text: formatPercent(v, lang, 0) }));
    }
    svg.append(marks);
  }
  const table = dataTable({ caption: t.compTableCaption, head: [t.compColPart, t.compColShare], rows: COMPOSITION.map((item) => ({ dataset: { part: item.id, share: String(item.share) }, cells: [t.compParts[item.id], share(item)] })) }, t.compTableCaption);
  const node = h("div", { class: "demo static", id: "demo-composition" }, [
    h("figure", { class: "figure" }, [host, legend, h("figcaption", { text: tidy(t.compCaption) })]),
    summary,
    tableDetails(t.showTable, table),
    ctx.sourceLine(sources),
  ]);
  return { node, draw };
}

// One segment of a patterned bar: a filled rectangle in the part's colour, with its pattern on top.
function segment(part, id, x, y, width, height) {
  const attrs = { x: Number(x.toFixed(1)), y, width: Number(Math.max(0.5, width).toFixed(1)), height };
  const base = s("rect", { class: `part part-${part}`, ...attrs });
  const kind = PATTERNS[part];
  return kind === "solid" ? [base] : [base, s("rect", { class: "part-pattern", fill: `url(#${kind}-${id})`, ...attrs })];
}

/** Section 4c: the light elements. A two-part bar for the mass shares and a table for the traces. */
export function elementsFigure(ctx) {
  const { lang } = ctx;
  const text = ctx.c.sections.evidence.elementsFigure;
  const host = h("div", { class: "chart", id: "el-chart", dataset: { summary: "el-summary" } });
  const share = (item) => formatPercent(item.share, lang, 0);
  const summary = h("p", { class: "chart-summary", id: "el-summary", text: `${text.massCaption}: ${ELEMENTS.mass.map((item) => `${text[item.id].toLowerCase()} ${ctx.t.aboutValue(share(item))}`).join(", ")}.` });
  function draw() {
    const { svg, width, id } = canvas(host, { height: 70, label: text.massCaption, role: "img" });
    svg.append(patternDefs(id));
    const left = 10;
    const right = width - 10;
    let x = left;
    const marks = s("g", { "aria-hidden": "true" });
    for (const item of ELEMENTS.mass) {
      const w = ((right - left) * item.share) / 100;
      marks.append(...segment(item.id, id, x, 28, w, 34));
      // The labels sit at the two ends of the bar, so that they never meet on a narrow screen.
      const first = item === ELEMENTS.mass[0];
      marks.append(s("text", { class: "bar-label", x: Math.round(first ? x : x + w), y: 20, "text-anchor": first ? "start" : "end", text: `${text[item.id]} ${share(item)}` }));
      x += w;
    }
    svg.append(marks);
  }
  const amount = (trace) => (trace.mantissa === null ? text.lithiumValue : trace.mantissa === 1 ? ctx.t.aboutValue(formatPower(trace.exponent)) : ctx.t.aboutValue(formatSci(trace.mantissa * 10 ** trace.exponent, lang, 2)));
  const table = dataTable(
    {
      caption: text.traceCaption,
      head: text.columns,
      rows: ELEMENTS.traces.map((trace) => ({ dataset: { element: trace.id, agrees: String(trace.agrees) }, cells: [text[trace.id], amount(trace), `${trace.agrees ? "✓" : "✗"} ${trace.agrees ? text.agrees : text.disagrees}`] })),
    },
    text.traceCaption,
  );
  const node = h("div", { class: "demo static", id: "fig-elements" }, [h("h4", { text: text.title }), h("figure", { class: "figure" }, [host, h("figcaption", { text: text.massCaption })]), summary, table, ctx.sourceLine(ELEMENTS.sources)]);
  return { node, draw };
}

/** Section 4d: how even the background is. Two numbers and a comparison. */
export function cmbFigure(ctx) {
  const { lang } = ctx;
  const text = ctx.c.sections.evidence.cmbFigure;
  const kelvin = withUnit(formatNumber(CMB.temperature, lang, 3), "K");
  const variation = withUnit(`±${formatNumber(CMB.temperature * CMB.relativeVariation, lang, 5)}`, "K");
  const node = h("div", { class: "demo static", id: "fig-cmb" }, [
    h("h4", { text: text.title }),
    h("dl", { class: "measures" }, [
      h("div", {}, [h("dt", { text: text.mean }), h("dd", { text: kelvin, dataset: { out: "cmb-mean" } })]),
      h("div", {}, [h("dt", { text: text.variation }), h("dd", { text: `${ctx.t.aboutValue(variation)} (${ctx.t.onePartIn(formatNumber(1 / CMB.relativeVariation, lang))})`, dataset: { out: "cmb-variation" } })]),
    ]),
    h("p", { text: tidy(text.text) }),
    ctx.sourceLine(CMB.sources),
  ]);
  return { node, draw: null };
}

/** Section 7: what is measured, what is calculated, what is hypothesis and what is unknown. */
export function knowledgeTable(ctx) {
  const text = ctx.c.sections.open.figure;
  const table = h("table", { class: "data-table knowledge" }, [
    h("caption", { text: text.title }),
    h("thead", {}, [h("tr", {}, text.columns.map((label) => h("th", { text: label, attrs: { scope: "col" } })))]),
    h("tbody", {}, KNOWLEDGE_IDS.map((id) => h("tr", { dataset: { level: id } }, [h("th", { text: text.rows[id].label, attrs: { scope: "row" } }), h("td", { text: tidy(text.rows[id].text) })]))),
  ]);
  return { node: h("div", { class: "table-scroll", id: "fig-knowledge", tabIndex: 0, attrs: { role: "region", "aria-label": text.title } }, [table]), draw: null };
}
