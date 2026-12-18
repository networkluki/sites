// Small DOM helpers shared by the page and the demos. Text always goes in with textContent.

/** Creates an HTML element: h("p", { class: "x", text: "…", attrs: { id: "a" } }, child, …). */
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  if (props.class) node.className = props.class;
  if (props.text !== undefined) node.textContent = props.text;
  for (const [name, value] of Object.entries(props.attrs ?? {})) {
    if (value !== null && value !== undefined && value !== false) node.setAttribute(name, value === true ? "" : String(value));
  }
  for (const child of children.flat()) if (child) node.append(child);
  return node;
}

export function button(label, onClick, cls = "btn") {
  const node = h("button", { class: cls, text: label, attrs: { type: "button" } });
  node.addEventListener("click", onClick);
  return node;
}

let counter = 0;
export const uid = (prefix) => `${prefix}-${(counter += 1)}`;

/**
 * A labelled native range input with its value shown next to it.
 * Returns { root, input, set(value) }; onInput gets the number.
 */
export function slider({ label, min, max, step, value, format = String, onInput, name }) {
  const id = uid("range");
  const out = h("output", { class: "range-value", attrs: { for: id } });
  const input = h("input", { attrs: { type: "range", id, min, max, step, value, "data-control": name } });
  const show = () => {
    out.textContent = format(Number(input.value));
    input.setAttribute("aria-valuetext", out.textContent);
  };
  input.addEventListener("input", () => {
    show();
    onInput(Number(input.value));
  });
  show();
  const root = h("div", { class: "field range-field" }, h("label", { text: label, attrs: { for: id } }), input, out);
  return {
    root,
    input,
    set(v) {
      input.value = String(v);
      show();
    },
  };
}

/** A labelled native select. options: [[value, label], …]. */
export function select({ label, options, value, onChange, name }) {
  const id = uid("select");
  const input = h("select", { attrs: { id, "data-control": name } });
  for (const [v, text] of options) input.append(h("option", { text, attrs: { value: v, selected: String(v) === String(value) } }));
  input.value = String(value);
  input.addEventListener("change", () => onChange(input.value));
  return { root: h("div", { class: "field" }, h("label", { text: label, attrs: { for: id } }), input), input };
}

/** Number formatting in the page language, with a fixed number of decimals. */
export function makeFormat(lang) {
  const cache = new Map();
  return (value, digits = 2) => {
    if (typeof value !== "number" || !Number.isFinite(value)) return "–";
    if (!cache.has(digits)) {
      cache.set(digits, new Intl.NumberFormat(lang === "sv" ? "sv-SE" : "en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false }));
    }
    // A plain hyphen-minus keeps numbers easy to copy and to compare in tests.
    return cache.get(digits).format(Object.is(value, -0) ? 0 : value).replace("\u2212", "-");
  };
}

/** Fills a template: fill("Step {n}", { n: 3 }). Unknown names are left as they are. */
export function fill(template, values) {
  return String(template).replace(/\{(\w+)\}/g, (all, key) => (key in values ? String(values[key]) : all));
}
