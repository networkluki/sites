// Small DOM helpers. Text always goes in as text, never as markup.
export const $ = (id) => document.getElementById(id);

function make(el, props, children) {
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
export const h = (tag, props = {}, ...children) => make(document.createElement(tag), props, children);
/** The same for SVG; attributes are given directly: s("path", { d: "…" }). */
export const s = (tag, attrs = {}, ...children) => make(document.createElementNS("http://www.w3.org/2000/svg", tag), { attrs }, children);
