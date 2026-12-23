// The controls of the scenes. Each one is built once and registers a function that writes the present
// value into it, so that a change never rebuilds the control that has the focus.
import { h } from "./dom.js?v=a922cbabc8";
import { SPECS } from "./settings.js?v=a922cbabc8";

/** A slider for a whole number. words(value, s) is its text. */
export function slider(api, key, words) {
  const spec = SPECS[api.scene][key];
  const input = h("input", { type: "range", id: `set-${key}`, min: String(spec.min), max: String(spec.max), step: String(spec.step) });
  const label = h("label", { htmlFor: input.id });
  input.addEventListener("input", () => api.set({ [key]: Number(input.value) }));
  api.track((s) => {
    const value = s.settings[key];
    const max = String(s.limits?.[key] ?? spec.max);
    if (input.max !== max) input.max = max;
    if (Number(input.value) !== value) input.value = String(value);
    const text = words(value, s);
    input.setAttribute("aria-valuetext", text);
    label.textContent = text;
  });
  return h("div", { class: "slider" }, label, input);
}
/** A drop-down list. options(s) gives [[value, text], …]. */
export function choice(api, key, label, options, { onPick = (value) => api.set({ [key]: value }) } = {}) {
  const select = h("select", { id: `set-${key}` });
  select.addEventListener("change", () => onPick(select.value));
  let shown = "";
  api.track((s) => {
    const rows = options(s);
    const now = JSON.stringify(rows);
    if (now !== shown) {
      shown = now;
      select.replaceChildren(...rows.map(([value, text]) => h("option", { value, text })));
    }
    const value = String(s.settings[key]);
    if (select.value !== value) select.value = value;
  });
  return h("label", { class: "field wide", htmlFor: select.id }, h("span", { text: label }), select);
}
/** A row of buttons where one is pressed. rows: [[value, text, long name], …]. */
export function segment(api, key, label, rows) {
  const buttons = rows.map(([value, text, name]) => {
    const node = h("button", { type: "button", class: "btn", text, attrs: { "data-value": value, ...(name ? { "aria-label": name } : {}) } });
    node.addEventListener("click", () => api.set({ [key]: value }));
    return node;
  });
  api.track((s) => buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.value === s.settings[key]))));
  return h("div", { class: "segment", id: `set-${key}`, attrs: { role: "group", "aria-label": label } }, ...buttons);
}
export function check(api, key, text) {
  const input = h("input", { type: "checkbox", id: `set-${key}` });
  input.addEventListener("change", () => api.set({ [key]: input.checked }));
  api.track((s) => {
    input.checked = s.settings[key];
  });
  return h("label", { class: "check" }, input, " ", h("span", { text }));
}
export function button(id, text, action, kind = "btn") {
  const node = h("button", { type: "button", class: kind, id, text });
  node.addEventListener("click", action);
  return node;
}
/** The number that chance starts from, and a button for another one. */
export function dice(api, text, again) {
  const spec = SPECS[api.scene].seed;
  const number = h("span", { class: "note", id: "seed" });
  api.track((s) => (number.textContent = again.replace("{n}", s.settings.seed)));
  return h("div", { class: "row" }, button("roll", text, () => api.set((s) => ({ seed: s.seed >= spec.max ? spec.min : s.seed + 1 }))), number);
}

/** A card under the pictures. */
export const card = (id, title, ...children) => h("section", { class: "card", id: `card-${id}`, attrs: { "aria-labelledby": `card-${id}-title` } }, h("h3", { class: "small-title", id: `card-${id}-title`, text: title }), ...children);
/** A table that can be scrolled sideways on its own. rows: the first cell of each is its heading. */
export function table(id, caption, head, rows, kind = "") {
  const cell = (tag, value, attrs = {}) => (value instanceof Node ? h(tag, { attrs }, value) : h(tag, { text: String(value), attrs }));
  return h("div", { class: "table-wrap", id: `wrap-${id}`, tabIndex: 0, attrs: { role: "region", "aria-labelledby": `cap-${id}` } },
    h("table", { class: kind, id: `table-${id}` }, h("caption", { id: `cap-${id}` }, h("span", { text: caption })),
      head ? h("thead", {}, h("tr", {}, ...head.map((x) => cell("th", x, { scope: "col" })))) : null,
      h("tbody", {}, ...rows.map(([first, ...others]) => h("tr", {}, cell("th", first, { scope: "row" }), ...others.map((x) => cell("td", x)))))));
}
