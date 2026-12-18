// Small DOM and SVG helpers shared by the page and the demos. Text always goes in through
// textContent or attributes; nothing here parses HTML.

const SVG_NS = "http://www.w3.org/2000/svg";

function apply(node, props, setAttr) {
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "text") node.textContent = value;
    else if (key === "className") setAttr("class", value);
    else if (key === "dataset") Object.assign(node.dataset, value);
    else if (key === "on") for (const [event, handler] of Object.entries(value)) node.addEventListener(event, handler);
    else setAttr(key, value === true ? "" : String(value));
  }
}

function append(node, children) {
  for (const child of children) if (child !== null && child !== undefined && child !== false) node.append(child);
  return node;
}

export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  apply(node, props, (k, v) => node.setAttribute(k, v));
  return append(node, children);
}

export function svg(tag, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NS, tag);
  apply(node, attrs, (k, v) => node.setAttribute(k, v));
  return append(node, children);
}

/** Replaces the children of a node. */
export function fill(node, children) {
  node.replaceChildren(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

/** A labelled native range input with its value shown next to it. */
export function rangeField({ id, label, min, max, step, value, show, onInput }) {
  const output = el("output", { for: id, className: "range-value" });
  const input = el("input", { type: "range", id, min, max, step, value });
  const render = () => {
    output.textContent = show(Number(input.value));
  };
  input.addEventListener("input", () => {
    render();
    onInput(Number(input.value));
  });
  render();
  const node = el("div", { className: "field range" }, [el("label", { for: id, text: label }), el("div", { className: "range-row" }, [input, output])]);
  return {
    node,
    input,
    set(next) {
      input.value = String(next);
      render();
    },
  };
}

/** A labelled select. options: [[value, label], ...]. */
export function selectField({ id, label, options, value, onChange }) {
  const select = el("select", { id }, options.map(([v, text]) => el("option", { value: v, text, selected: String(v) === String(value) })));
  select.value = String(value);
  select.addEventListener("change", () => onChange(select.value));
  return { node: el("div", { className: "field" }, [el("label", { for: id, text: label }), select]), select };
}

/** A labelled text input for a number; the caller parses and validates the text. */
export function textField({ id, label, value, onInput, numeric = "decimal", width = 6, hiddenLabel = false }) {
  const input = el("input", { type: "text", id, inputmode: numeric, autocomplete: "off", spellcheck: "false", maxlength: 12, size: width, value });
  if (hiddenLabel) input.setAttribute("aria-label", label);
  input.addEventListener("input", () => onInput(input.value));
  const node = hiddenLabel ? input : el("div", { className: "field" }, [el("label", { for: id, text: label }), input]);
  return { node, input };
}

export function button(text, onClick, props = {}) {
  return el("button", { type: "button", className: "btn", text, on: { click: onClick }, ...props });
}

/** A table from a header row and body rows. A cell is text, or { text, th, dataset, className, node }. */
export function table({ caption, head, rows, className = "data" }) {
  const cell = (c, tag) => {
    if (c === null || typeof c !== "object") return el(tag, { text: String(c ?? "") });
    const node = el(c.th ? "th" : tag, { className: c.className, dataset: c.dataset, scope: c.th ? "row" : null }, c.node ? [c.node] : []);
    if (c.text !== undefined && !c.node) node.textContent = c.text;
    return node;
  };
  return el("table", { className }, [
    caption ? el("caption", {}, [el("span", { text: caption })]) : null, // the span lets the text wrap to the screen when the table scrolls
    head ? el("thead", {}, [el("tr", {}, head.map((h) => el("th", { scope: "col", text: h })))]) : null,
    el("tbody", {}, rows.map((row) => el("tr", { dataset: row.dataset }, (row.cells ?? row).map((c) => cell(c, "td"))))),
  ]);
}

let chartCount = 0;

/**
 * A figure around an SVG chart: caption, the drawing (role="img" with an accessible name), a
 * text summary, and a button that shows the numbers behind the chart as a table.
 * Returns { node, setSummary, setLabel, setTable } where setTable takes a function that builds
 * the table, called only while the table is shown.
 */
export function chartFigure({ title, drawing, showText, hideText, className = "" }) {
  chartCount += 1;
  const tableId = `chart-table-${chartCount}`;
  drawing.setAttribute("role", "img");
  const summary = el("p", { className: "chart-summary" });
  const holder = el("div", { className: "chart-table", id: tableId, hidden: true });
  let build = null;
  const refresh = () => {
    if (!holder.hidden && build) fill(holder, [build()]);
  };
  const toggle = el("button", { type: "button", className: "btn small table-toggle", "aria-expanded": "false", "aria-controls": tableId, text: showText });
  toggle.addEventListener("click", () => {
    holder.hidden = !holder.hidden;
    toggle.setAttribute("aria-expanded", String(!holder.hidden));
    toggle.textContent = holder.hidden ? showText : hideText;
    refresh();
  });
  const node = el("figure", { className: `chart ${className}`.trim() }, [el("figcaption", { text: title }), el("div", { className: "chart-drawing" }, [drawing]), summary, toggle, holder]);
  return {
    node,
    setSummary(text) {
      summary.textContent = text;
    },
    setLabel(text) {
      drawing.setAttribute("aria-label", text);
    },
    setTable(builder) {
      build = builder;
      refresh();
    },
  };
}

/** A horizontal bar inside a table cell, with the value written next to it. width in [0, 1]. */
export function barCell(width, text, className = "") {
  const bar = el("span", { className: `bar ${className}`.trim(), "aria-hidden": "true" }, [el("span", { className: "bar-fill" })]);
  // Set through the CSSOM: the page's CSP forbids style attributes in markup.
  bar.firstChild.style.setProperty("inline-size", `${(100 * Math.max(0, Math.min(1, width))).toFixed(1)}%`);
  return el("span", { className: "bar-cell" }, [bar, el("span", { className: "bar-value", text })]);
}

/** Linear scale from a data interval to a pixel interval. */
export const scale = (d0, d1, r0, r1) => (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);

/** "M x y L x y ..." for a list of [x, y] pixel points. */
export function pathData(points) {
  return points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
}

/** A marker shape centred on (x, y): "circle", "triangle", "square" or "diamond". */
export function marker(shape, x, y, r, attrs = {}) {
  if (shape === "circle") return svg("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r, ...attrs });
  if (shape === "square") return svg("rect", { x: (x - r).toFixed(1), y: (y - r).toFixed(1), width: 2 * r, height: 2 * r, ...attrs });
  const pts = shape === "triangle" ? [[x, y - 1.2 * r], [x + 1.1 * r, y + 0.9 * r], [x - 1.1 * r, y + 0.9 * r]] : [[x, y - 1.3 * r], [x + 1.3 * r, y], [x, y + 1.3 * r], [x - 1.3 * r, y]];
  return svg("polygon", { points: pts.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" "), ...attrs });
}
