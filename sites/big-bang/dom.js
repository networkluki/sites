// Small helpers for building DOM and SVG without any library and without HTML strings:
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

const UNITS = "K|s|m|km|mm|cm|µm|nm|eV|keV|MeV|GeV|TeV|%|Mpc|km/s";
const UNIT_RE = new RegExp(`(\\d) (?=(?:${UNITS})(?![\\wåäöÅÄÖ/]))`, "g");

/**
 * Typography for running text: a number stays on the same line as its unit ("2.725 K"), and
 * Swedish digit groups ("380 000") are joined by a narrow no-break space. Pure.
 */
export function tidy(text) {
  return String(text)
    .replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u202f")
    .replace(UNIT_RE, "$1\u00a0");
}

/** Running text as a text node (tidied). */
export const text = (value) => document.createTextNode(tidy(value));

/** The blocks of the content files as elements: { p }, { h }, { ul }, { note }. */
export function blocks(list, heading = "h4") {
  return list.map((block) => {
    if (block.p) return h("p", { text: tidy(block.p) });
    if (block.h) return h(heading, { text: tidy(block.h) });
    if (block.ul) return h("ul", {}, block.ul.map((item) => h("li", { text: tidy(item) })));
    if (block.note) return h("p", { class: "note", text: tidy(block.note) });
    return null;
  });
}

const round = (v) => Math.round(v * 100) / 100;

/** A linear scale from a data interval to a pixel interval. */
export function linear(d0, d1, r0, r1) {
  const span = d1 - d0 || 1;
  return (v) => round(r0 + ((v - d0) / span) * (r1 - r0));
}

let chartCount = 0;

/**
 * The <svg> inside `host`, created once and then reused (so that focus inside it survives a
 * redraw), sized in real pixels. Returns { svg, width, height, id }. Everything not marked
 * data-keep is removed. role "img" for a picture, "group" for a chart with controls inside.
 */
export function canvas(host, { height, label, role = "img", minWidth = 240 } = {}) {
  const width = Math.max(minWidth, Math.floor(host.clientWidth || 320));
  const h2 = typeof height === "function" ? height(width) : height;
  let svg = host.querySelector(":scope > svg");
  if (!svg) {
    chartCount += 1;
    svg = s("svg", { class: "chart-svg", "data-chart": chartCount, focusable: "false" });
    host.append(svg);
  }
  svg.setAttribute("width", width);
  svg.setAttribute("height", h2);
  svg.setAttribute("viewBox", `0 0 ${width} ${h2}`);
  svg.setAttribute("role", role);
  if (label) svg.setAttribute("aria-label", label);
  if (host.dataset.summary) svg.setAttribute("aria-describedby", host.dataset.summary);
  for (const child of [...svg.children]) if (!child.hasAttribute("data-keep")) child.remove();
  return { svg, width, height: h2, id: svg.getAttribute("data-chart") };
}

/** A data table: { caption, head: [...], rows: [[...]] }. Scrolls inside its own box if it is wide. */
export function dataTable({ caption, head, rows }, label) {
  const cell = (value, i) => {
    const node = h(i === 0 ? "th" : "td", { attrs: i === 0 ? { scope: "row" } : {} });
    if (value && typeof value === "object" && !(value instanceof Node)) {
      node.textContent = value.text;
      if (value.dataset) Object.assign(node.dataset, value.dataset);
    } else append(node, value instanceof Node ? value : String(value));
    return node;
  };
  const table = h("table", { class: "data-table" }, [
    caption ? h("caption", { text: caption }) : null,
    h("thead", {}, [h("tr", {}, head.map((label2) => h("th", { text: label2, attrs: { scope: "col" } })))]),
    h("tbody", {}, rows.map((row) => h("tr", { dataset: row.dataset ?? {} }, (row.cells ?? row).map(cell)))),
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
  const set = (number, shown = format(number)) => {
    input.value = String(number);
    output.textContent = shown;
    input.setAttribute("aria-valuetext", shown);
  };
  return { node, input, output, set };
}

/** A labelled <select>. options: [[value, text]]. */
export function select({ id, label, options, value, onChange }) {
  const control = h("select", { id }, options.map(([v, label2]) => h("option", { value: v, text: label2 })));
  control.value = value;
  control.addEventListener("change", () => onChange(control.value));
  return { node: h("div", { class: "field" }, [h("label", { htmlFor: id, text: label }), control]), control };
}

export function button(label, onClick, cls = "btn") {
  const node = h("button", { type: "button", class: cls, text: label });
  node.addEventListener("click", onClick);
  return node;
}

/** A list of measures: [[key, label, value text]] as a <dl>; values carry data-out for the tests. */
export function measures(items) {
  return h("dl", { class: "measures" }, items.map(([key, label, value]) => h("div", {}, [h("dt", { text: label }), h("dd", { text: value, dataset: { out: key } })])));
}

/** Sets the text of the measure `key` inside `root`. */
export function setOut(root, key, value) {
  const node = root.querySelector(`[data-out="${key}"]`);
  if (node && node.textContent !== value) node.textContent = value;
}
