// Small DOM helpers. Text always goes in as text, never as markup.
export const $ = (id) => document.getElementById(id);
const SVG = "http://www.w3.org/2000/svg";

function fillIn(el, props, children) {
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined) continue;
    if (key === "class") el.setAttribute("class", value);
    else if (key === "text") el.textContent = value;
    else if (key === "attrs") for (const [name, v] of Object.entries(value)) el.setAttribute(name, v);
    else el[key] = value;
  }
  el.append(...children.filter((child) => child !== null && child !== undefined));
  return el;
}
/** Creates an element: h("p", { class: "x", id: "y", text: "…", attrs: {…} }, ...children). */
export const h = (tag, props = {}, ...children) => fillIn(document.createElement(tag), props, children);
/** Creates an SVG element; everything but class and text is an attribute. */
export function s(tag, attrs = {}, ...children) {
  const { text, ...rest } = attrs;
  return fillIn(document.createElementNS(SVG, tag), { text, attrs: rest }, children);
}
/** Sets text only when it changed, so that screen readers and layout are left alone. */
export function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}
