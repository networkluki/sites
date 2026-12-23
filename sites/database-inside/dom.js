// Small DOM helpers. Text always goes in as text, never as markup.
export const $ = (id) => document.getElementById(id);

function fillNode(el, props, children) {
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined) continue;
    if (key === "class") el.setAttribute("class", value);
    else if (key === "text") el.textContent = value;
    else if (key === "attrs") {
      for (const [name, v] of Object.entries(value)) if (v !== null && v !== undefined) el.setAttribute(name, v);
    } else if (/^aria[A-Z]/.test(key)) el.setAttribute(`aria-${key.slice(4).toLowerCase()}`, value);
    else el[key] = value;
  }
  el.append(...children.flat().filter((child) => child !== null && child !== undefined));
  return el;
}
/** Creates an element: h("p", { class: "x", id: "y", text: "…", attrs: {…} }, ...children). */
export const h = (tag, props = {}, ...children) => fillNode(document.createElement(tag), props, children);
/** The same for SVG; everything but class and text goes in attrs. */
export const svg = (tag, attrs = {}, ...children) => {
  const { text, ...rest } = attrs;
  return fillNode(document.createElementNS("http://www.w3.org/2000/svg", tag), { text, attrs: rest }, children);
};
/** A button with an action. */
export const button = (text, onClick, props = {}) => {
  const el = h("button", { type: "button", class: "btn", text, ...props });
  el.addEventListener("click", onClick);
  return el;
};
/** A labelled drop-down: options are [value, text] pairs. */
export function picker(id, label, options, value, onChange, props = {}) {
  const select = h("select", { id }, ...options.map(([v, text]) => h("option", { value: v, text })));
  select.value = value;
  select.addEventListener("change", () => onChange(select.value));
  return h("label", { class: "field", htmlFor: id, ...props }, h("span", { text: label }), " ", select);
}
/** A labelled slider; words(value) gives the text of the label. */
export function slider(id, words, { min, max, step = 1, value }, onInput) {
  const input = h("input", { type: "range", id, min: String(min), max: String(max), step: String(step), value: String(value) });
  const label = h("label", { htmlFor: id, text: words(value) });
  input.setAttribute("aria-valuetext", words(value));
  input.addEventListener("input", () => {
    const v = Number(input.value);
    label.textContent = words(v);
    input.setAttribute("aria-valuetext", words(v));
    onInput(v);
  });
  return h("div", { class: "slider" }, label, input);
}
/** A labelled tick box. */
export function tick(id, label, checked, onChange) {
  const input = h("input", { type: "checkbox", id, checked });
  input.addEventListener("change", () => onChange(input.checked));
  return h("label", { class: "check" }, input, " ", h("span", { text: label }));
}
/** A table from a caption, column heads and rows; the first cell of each row is its head. */
export function table(caption, heads, rows, props = {}) {
  const cell = (tag, value, attrs) => (value instanceof Node ? h(tag, { attrs }, value) : h(tag, { text: String(value), attrs }));
  return h("table", props,
    caption ? h("caption", { text: caption }) : null,
    h("thead", {}, h("tr", {}, ...heads.map((text) => h("th", { text, attrs: { scope: "col" } })))),
    h("tbody", {}, ...rows.map((row) => h("tr", {}, ...row.map((value, i) => cell(i === 0 ? "th" : "td", value, i === 0 ? { scope: "row" } : {}))))));
}
/** An explanation of colours and patterns: [class of the swatch, words] pairs that never part. */
export const legend = (pairs) => h("p", { class: "note legend" }, ...pairs.map(([kind, text]) => h("span", { class: "pair" }, h("span", { class: `swatch ${kind}` }), ` ${text}`)));
/** A box that scrolls sideways by itself, reachable with the keyboard. */
export const scroller = (label, ...children) => h("div", { class: "table-wrap", tabIndex: 0, attrs: { role: "region", "aria-label": label } }, ...children);
/** Fills in the values of a list of readings: dd elements with data-out. */
export function readouts(id, values) {
  for (const [key, text] of Object.entries(values)) $(id).querySelector(`[data-out="${key}"]`).textContent = text;
}
/** A list of readings to be filled in: labels is { key: words }. */
export const readoutList = (id, labels) => h("dl", { class: "readouts", id }, ...Object.entries(labels).map(([key, text]) => h("div", {}, h("dt", { text }), h("dd", { attrs: { "data-out": key } }))));
