// Small helpers for building DOM and SVG charts without any library and without HTML strings:
// everything is created with createElement / createElementNS and textContent.
//
// Charts are drawn in real CSS pixels at the width of their container and redrawn when it changes,
// so text keeps its size on a phone and nothing overflows sideways.

const SVG_NS = "http://www.w3.org/2000/svg";

function append(node, children) {
  for (const child of [children].flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

/** An HTML element. props: class, text, dataset, attrs (object of attributes) and DOM properties. */
export function h(name, props = {}, children = []) {
  const node = document.createElement(name);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key === "dataset") Object.assign(node.dataset, value);
    else if (key === "attrs") {
      for (const [a, v] of Object.entries(value)) {
        if (v !== null && v !== undefined && v !== false) node.setAttribute(a, v === true ? "" : String(v));
      }
    } else node[key] = value;
  }
  return append(node, children);
}

/** An SVG element with attributes. */
export function s(name, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "text") node.textContent = value;
    else node.setAttribute(key, String(value));
  }
  return append(node, children);
}

/** Text with `code` spans: returns a list of nodes. */
export function inline(text) {
  return String(text)
    .split("`")
    .map((part, i) => (i % 2 === 1 ? h("code", { text: part }) : document.createTextNode(part)));
}

const round = (v) => Math.round(v * 100) / 100;

/** A linear scale from a data interval to a pixel interval. */
export function linear(d0, d1, r0, r1) {
  const span = d1 - d0 || 1;
  return (v) => round(r0 + ((v - d0) / span) * (r1 - r0));
}

/** About `target` round tick values covering min … max (1, 2 or 5 times a power of ten apart). */
export function niceTicks(min, max, target = 5) {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return [min];
  const rough = (max - min) / Math.max(1, target);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * power).find((candidate) => candidate >= rough) ?? 10 * power;
  const ticks = [];
  for (let i = Math.ceil(min / step - 1e-9); i * step <= max + step * 1e-9 && ticks.length < 50; i += 1) {
    ticks.push(Number((i * step).toPrecision(12)));
  }
  return ticks;
}

/** A domain a little wider than the data, ending on round numbers. */
export function niceDomain(min, max, target = 5) {
  if (max === min) return [min - 1, max + 1];
  const ticks = niceTicks(min, max, target);
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1;
  return [Math.floor(min / step + 1e-9) * step, Math.ceil(max / step - 1e-9) * step].map((v) => Number(v.toPrecision(12)));
}

let chartCount = 0;

/**
 * Prepares the <svg> inside `host` (created once, then reused so that focus and pointer capture
 * survive a redraw) and draws the axes. Returns { svg, sx, sy, left, right, top, bottom, width,
 * height, id }. options: { height, label, x: { min, max, ticks, title, format }, y: { same; omit
 * for charts without a value axis }, margin, grid }.
 */
export function frame(host, options) {
  const width = Math.max(240, Math.floor(host.clientWidth || 320));
  const height = options.height ?? Math.round(Math.min(360, Math.max(220, width * 0.6)));
  let svg = host.querySelector(":scope > svg");
  if (!svg) {
    chartCount += 1;
    svg = s("svg", { class: "chart-svg", "data-chart": chartCount });
    host.append(svg);
  }
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  if (options.label) svg.setAttribute("aria-label", options.label);
  if (!svg.hasAttribute("role")) svg.setAttribute("role", "img");
  if (host.dataset.summary) svg.setAttribute("aria-describedby", host.dataset.summary);
  // Layers marked data-keep stay in the document (removing a focused element would drop the focus).
  for (const child of [...svg.children]) if (!child.hasAttribute("data-keep")) child.remove();
  const fmt = (axis) => axis.format ?? ((v) => String(v));
  const yTicks = options.y ? (options.y.ticks ?? niceTicks(options.y.min, options.y.max, height < 200 ? 3 : 5)) : [];
  const longest = yTicks.reduce((m, v) => Math.max(m, fmt(options.y)(v).length), 0);
  const margin = {
    top: 12,
    right: 14,
    bottom: options.x?.title ? 44 : 26,
    left: options.y ? Math.max(30, 10 + longest * 7) + (options.y.title ? 18 : 0) : 14,
    ...options.margin,
  };
  const left = margin.left;
  const right = width - margin.right;
  const top = margin.top;
  const bottom = height - margin.bottom;
  const sx = linear(options.x.min, options.x.max, left, right);
  const sy = options.y ? linear(options.y.min, options.y.max, bottom, top) : () => bottom;
  const axes = s("g", { class: "axes", "aria-hidden": "true" });
  if (options.y) {
    for (const v of yTicks) {
      if (options.grid !== false) axes.append(s("line", { class: "grid", x1: left, x2: right, y1: sy(v), y2: sy(v) }));
      axes.append(s("text", { class: "tick", x: left - 6, y: sy(v) + 4, "text-anchor": "end", text: fmt(options.y)(v) }));
    }
    axes.append(s("line", { class: "axis", x1: left, x2: left, y1: top, y2: bottom }));
    if (options.y.title) {
      axes.append(s("text", { class: "axis-title", transform: `translate(12 ${round((top + bottom) / 2)}) rotate(-90)`, "text-anchor": "middle", text: options.y.title }));
    }
  }
  const xTicks = options.x.ticks ?? niceTicks(options.x.min, options.x.max, width < 420 ? 4 : 8);
  for (const v of xTicks) {
    axes.append(s("line", { class: "axis", x1: sx(v), x2: sx(v), y1: bottom, y2: bottom + 4 }));
    axes.append(s("text", { class: "tick", x: sx(v), y: bottom + 16, "text-anchor": "middle", text: fmt(options.x)(v) }));
  }
  axes.append(s("line", { class: "axis", x1: left, x2: right, y1: bottom, y2: bottom }));
  if (options.x.title) axes.append(s("text", { class: "axis-title", x: round((left + right) / 2), y: height - 6, "text-anchor": "middle", text: options.x.title }));
  svg.prepend(axes);
  return { svg, sx, sy, left, right, top, bottom, width, height, id: svg.getAttribute("data-chart") };
}

export const SHAPES = Object.freeze(["circle", "square", "triangle", "diamond", "down", "plus"]);

/** A marker centred on (x, y). Shapes differ, so series are never told apart by colour alone. */
export function marker(shape, x, y, size = 5, attrs = {}) {
  const r = size;
  const pts = (list) => list.map(([dx, dy]) => `${round(x + dx)},${round(y + dy)}`).join(" ");
  switch (shape) {
    case "square":
      return s("rect", { x: round(x - r * 0.9), y: round(y - r * 0.9), width: round(r * 1.8), height: round(r * 1.8), ...attrs });
    case "triangle":
      return s("polygon", { points: pts([[0, -r * 1.2], [r * 1.1, r * 0.9], [-r * 1.1, r * 0.9]]), ...attrs });
    case "down":
      return s("polygon", { points: pts([[0, r * 1.2], [r * 1.1, -r * 0.9], [-r * 1.1, -r * 0.9]]), ...attrs });
    case "diamond":
      return s("polygon", { points: pts([[0, -r * 1.3], [r * 1.1, 0], [0, r * 1.3], [-r * 1.1, 0]]), ...attrs });
    case "plus": {
      const a = r * 0.4;
      const b = r * 1.15;
      return s("polygon", { points: pts([[-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]]), ...attrs });
    }
    default:
      return s("circle", { cx: round(x), cy: round(y), r, ...attrs });
  }
}

/** A legend entry: a small marker and a text. */
export function legendItem(shape, cls, text) {
  const icon = s("svg", { class: "legend-icon", width: 16, height: 16, viewBox: "0 0 16 16", "aria-hidden": "true" }, [marker(shape, 8, 8, 5, { class: cls })]);
  return h("li", {}, [icon, h("span", { text })]);
}

/** A data table: { caption, head: [...], rows: [[...]] }. Scrolls inside its own box if it is wide. */
export function dataTable({ caption, head, rows }, label) {
  const table = h("table", { class: "data-table" }, [
    caption ? h("caption", { text: caption }) : null,
    h("thead", {}, [h("tr", {}, head.map((text) => h("th", { text, attrs: { scope: "col" } })))]),
    h("tbody", {}, rows.map((row) => h("tr", {}, row.map((cell, i) => h(i === 0 ? "th" : "td", { text: String(cell), attrs: i === 0 ? { scope: "row" } : {} }))))),
  ]);
  return h("div", { class: "table-scroll", tabIndex: 0, attrs: { role: "region", "aria-label": label ?? caption ?? "" } }, [table]);
}

/** "Show as table": a closed <details> holding the data behind a chart. */
export function tableDetails(summaryText, table) {
  return h("details", { class: "as-table" }, [h("summary", { text: summaryText }), table]);
}

/** A labelled native slider with its value shown next to it. onInput gets the number. */
export function slider({ id, label, min, max, step = 1, value, format = String, onInput }) {
  const output = h("output", { class: "slider-value", htmlFor: id, text: format(value) });
  const input = h("input", { type: "range", id, min: String(min), max: String(max), step: String(step), value: String(value) });
  input.setAttribute("aria-valuetext", format(value));
  input.addEventListener("input", () => {
    const number = Number(input.value);
    output.textContent = format(number);
    input.setAttribute("aria-valuetext", format(number));
    onInput(number);
  });
  const node = h("div", { class: "field slider" }, [h("label", { htmlFor: id, text: label }), h("div", { class: "slider-row" }, [input, output])]);
  const set = (number, limits = {}) => {
    if (limits.min !== undefined) input.min = String(limits.min);
    if (limits.max !== undefined) input.max = String(limits.max);
    input.value = String(number);
    output.textContent = format(number);
    input.setAttribute("aria-valuetext", format(number));
  };
  return { node, input, output, set };
}

/** A labelled <select>. options: [[value, text]]. */
export function select({ id, label, options, value, onChange }) {
  const control = h("select", { id }, options.map(([v, text]) => h("option", { value: v, text })));
  control.value = value;
  control.addEventListener("change", () => onChange(control.value));
  return { node: h("div", { class: "field" }, [h("label", { htmlFor: id, text: label }), control]), control };
}

export function button(text, onClick, cls = "btn") {
  const node = h("button", { type: "button", class: cls, text });
  node.addEventListener("click", onClick);
  return node;
}

/** A list of measures: [[key, label, value text]] as a <dl>; values carry data-out for the tests. */
export function measures(items) {
  return h("dl", { class: "measures" }, items.map(([key, label, value]) => h("div", {}, [h("dt", { text: label }), h("dd", { text: value, dataset: { out: key } })])));
}
