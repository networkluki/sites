// Small DOM and SVG helpers shared by the page, the figures and the demos. Text always goes in
// through textContent or attributes; nothing here parses HTML.

const SVG_NS = "http://www.w3.org/2000/svg";

// "r_s" and "k_B" in a text become a letter with a subscript.
const SUB_RE = /(?<![A-Za-z0-9_])([A-Za-z])_([A-Za-z])(?![A-Za-z0-9_])/g;

/** Splits a text into plain strings and { base, sub } parts for the subscripted symbols. */
export function splitSubscripts(text) {
  const parts = [];
  let last = 0;
  for (const match of String(text).matchAll(SUB_RE)) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push({ base: match[1], sub: match[2] });
    last = match.index + match[0].length;
  }
  if (last < String(text).length) parts.push(String(text).slice(last));
  return parts;
}

/** DOM nodes for a text in which r_s is written with a real subscript. */
export function rich(text) {
  return splitSubscripts(text).map((part) => (typeof part === "string" ? document.createTextNode(part) : el("span", { className: "sym" }, [el("i", { text: part.base }), el("sub", { text: part.sub })])));
}

/** The same text for an attribute such as aria-label: "r_s" becomes "r s". */
export function spoken(text) {
  return String(text).replace(SUB_RE, "$1 $2");
}

function apply(node, props, setAttr) {
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "text") node.textContent = value;
    else if (key === "rich") node.replaceChildren(...rich(value));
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

export function button(text, onClick, props = {}) {
  return el("button", { type: "button", className: "btn", text, on: { click: onClick }, ...props });
}

/** A labelled native range input with its value shown next to it. */
export function rangeField({ id, label, min, max, step, value, show, onInput }) {
  const output = el("output", { for: id, className: "range-value" });
  const input = el("input", { type: "range", id, min, max, step, value });
  const render = () => {
    fill(output, rich(show(Number(input.value))));
  };
  input.addEventListener("input", () => {
    render();
    onInput(Number(input.value));
  });
  render();
  const node = el("div", { className: "field range" }, [el("label", { for: id, rich: label }), el("div", { className: "range-row" }, [input, output])]);
  return {
    node,
    input,
    /** Moves the slider. `text` replaces the shown value when the exact value is not on the slider's grid. */
    set(next, text = null) {
      input.value = String(next);
      if (text === null) render();
      else fill(output, rich(text));
    },
  };
}

/** A labelled text input for a number; the caller parses and validates the text. */
export function textField({ id, label, value, onInput, maxlength = 16, width = 10, describedBy = null }) {
  const input = el("input", { type: "text", id, inputmode: "decimal", autocomplete: "off", spellcheck: "false", maxlength, size: width, value, "aria-describedby": describedBy });
  input.addEventListener("input", () => onInput(input.value));
  return { node: el("div", { className: "field" }, [el("label", { for: id, rich: label }), input]), input };
}

/** A row of preset buttons; exactly one may be pressed. Returns { node, mark(id) }. */
export function presetRow({ label, items, onPick }) {
  const buttons = items.map(([id, text]) => {
    const node = button("", () => onPick(id), { className: "btn small preset", "aria-pressed": "false", dataset: { preset: id } });
    fill(node, rich(text));
    return node;
  });
  const node = el("div", { className: "presets", role: "group", "aria-label": label }, [el("span", { className: "presets-label", "aria-hidden": "true", text: label }), ...buttons]);
  return {
    node,
    mark(id) {
      for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.preset === id));
    },
  };
}

/** A table from a header row and body rows. A cell is text, or { text, th, dataset, className, node }. */
export function table({ caption, head, rows, className = "data" }) {
  const cell = (c, tag) => {
    if (c === null || typeof c !== "object") return el(tag, { rich: String(c ?? "") });
    const node = el(c.th ? "th" : tag, { className: c.className, dataset: c.dataset, scope: c.th ? "row" : null }, c.node ? [c.node] : []);
    if (c.text !== undefined && !c.node) fill(node, rich(c.text));
    return node;
  };
  return el("table", { className }, [
    caption ? el("caption", {}, [el("span", { rich: caption })]) : null, // the span lets the text wrap to the screen when the table scrolls
    head ? el("thead", {}, [el("tr", {}, head.map((h) => el("th", { scope: "col", rich: h })))]) : null,
    el("tbody", {}, rows.map((row) => el("tr", { dataset: row.dataset }, (row.cells ?? row).map((c) => cell(c, "td"))))),
  ]);
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/**
 * An SVG that is redrawn at the width of its container, one user unit per CSS pixel, so that
 * text keeps its size on a phone. draw(width, height) returns the child nodes; aspect(width)
 * gives the height. A zero-height ruler is observed instead of the drawing itself, so a redraw
 * can never trigger another one.
 */
export function responsiveSvg({ className = "", aspect, draw, min = 248, max = 720 }) {
  const node = svg("svg", { class: `drawing ${className}`.trim(), focusable: "false" });
  const ruler = el("div", { className: "chart-ruler", "aria-hidden": "true" });
  const holder = el("div", { className: "chart-drawing" }, [ruler, node]);
  let width = 0;
  const render = (raw) => {
    width = clamp(Math.round(raw), min, max);
    const height = Math.round(aspect(width));
    node.setAttribute("viewBox", `0 0 ${width} ${height}`);
    node.setAttribute("width", String(width));
    node.setAttribute("height", String(height));
    node.dataset.width = String(width);
    fill(node, draw(width, height));
    fitLabels(node, width);
  };
  render(640);
  if (typeof ResizeObserver === "function") {
    let seen = false;
    new ResizeObserver((entries) => {
      const available = entries[0].contentRect.width;
      if (available <= 0) return;
      if (clamp(Math.round(available), min, max) !== width) render(available);
      else if (!seen) fitLabels(node, width); // the first drawing was made before the page could measure text
      seen = true;
    }).observe(ruler);
  }
  return { holder, node, redraw: () => render(width) };
}

/**
 * Fonts differ between machines. A label that would stick out of the drawing with the font in
 * use is squeezed just enough to fit (never clipped). Texts are written to fit without this.
 */
function fitLabels(node, width) {
  if (!node.isConnected) return;
  const edge = 2;
  for (const text of node.querySelectorAll("text")) {
    const length = text.getComputedTextLength();
    if (!(length > 0)) continue;
    const x = Number(text.getAttribute("x"));
    const anchor = text.getAttribute("text-anchor");
    const room = anchor === "end" ? x - edge : anchor === "middle" ? 2 * Math.min(x - edge, width - edge - x) : width - edge - x;
    if (length <= room || room <= 0) continue;
    text.setAttribute("textLength", room.toFixed(1));
    text.setAttribute("lengthAdjust", "spacingAndGlyphs");
    text.dataset.squeezed = (room / length).toFixed(3);
  }
}

let figureCount = 0;

/**
 * A figure: caption, a drawing with role="img" and an accessible name, a text summary, a button
 * that shows the numbers behind the drawing as a table, and the links to its sources.
 * Returns { node, setSummary, setLabel, setTable } where setTable takes a function that builds
 * the table, called only while the table is shown.
 */
export function figureBox({ id, title, drawing, showText, hideText, sources = null, note = null, extra = [] }) {
  figureCount += 1;
  const tableId = `fig-table-${figureCount}`;
  drawing.node.setAttribute("role", "img");
  const summary = el("p", { className: "chart-summary", dataset: { summary: id } });
  const holder = el("div", { className: "chart-table table-wrap", id: tableId, hidden: true, tabindex: "0" });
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
  const node = el("figure", { className: "chart", id: `fig-${id}`, dataset: { figure: id } }, [
    el("figcaption", { text: title }),
    drawing.holder,
    note ? el("p", { className: "chart-note", rich: note }) : null,
    summary,
    ...extra,
    toggle,
    holder,
    sources,
  ]);
  return {
    node,
    setSummary(text) {
      fill(summary, rich(text));
    },
    setLabel(text) {
      drawing.node.setAttribute("aria-label", spoken(text));
    },
    setTable(builder) {
      build = builder;
      refresh();
    },
    refresh,
  };
}

/** Linear scale from a data interval to a pixel interval. */
export const scale = (d0, d1, r0, r1) => (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);

/** "M x y L x y ..." for a list of [x, y] pixel points. */
export function pathData(points) {
  return points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
}

/** SVG text with a class; anchor is "start", "middle" or "end". */
export function label(x, y, text, { anchor = "start", className = "lbl" } = {}) {
  const parts = splitSubscripts(text);
  const node = svg("text", { x: x.toFixed(1), y: y.toFixed(1), "text-anchor": anchor, class: className });
  if (parts.length === 1 && typeof parts[0] === "string") {
    node.textContent = text;
    return node;
  }
  let lowered = false;
  for (const part of parts) {
    // After a subscript the baseline has to come back up for the text that follows.
    if (typeof part === "string") node.append(svg("tspan", { dy: lowered ? "-3" : null, text: part }));
    else node.append(svg("tspan", { dy: lowered ? "-3" : null, class: "sym-base", text: part.base }), svg("tspan", { dy: "3", class: "sym-sub", text: part.sub }));
    lowered = typeof part !== "string";
  }
  return node;
}

/** A numbered badge for diagrams whose parts are explained in a list below. */
export function badge(x, y, number) {
  return svg("g", { class: "badge" }, [svg("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: 10 }), svg("text", { x: x.toFixed(1), y: (y + 4).toFixed(1), "text-anchor": "middle", text: String(number) })]);
}
