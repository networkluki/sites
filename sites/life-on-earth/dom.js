// Small DOM helpers. Text always goes in as text, never as markup.
import { silhouette } from "./silhouettes.js?v=57f6e233dd";

export const $ = (id) => document.getElementById(id);

/** Creates an element: h("p", { class: "x", id: "y", text: "…", attrs: {…} }, ...children). */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined) continue;
    if (key === "class") el.className = value;
    else if (key === "text") el.textContent = value;
    else if (key === "attrs") for (const [name, v] of Object.entries(value)) el.setAttribute(name, v);
    else el[key] = value;
  }
  el.append(...children.filter((child) => child !== null && child !== undefined));
  return el;
}
const SVG = "http://www.w3.org/2000/svg";
export function s(tag, attrs = {}, ...children) {
  const el = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) if (value !== null && value !== undefined) el.setAttribute(name, value);
  el.append(...children);
  return el;
}
/** A silhouette as a group, scaled to `width` and standing with its feet at (x, y). */
export function figure(id, x, y, width, attrs = {}) {
  const shape = silhouette(id);
  const scale = width / shape.width;
  return s("g", { transform: `translate(${x} ${y - shape.height * scale}) scale(${scale})`, class: "shape", ...attrs },
    ...shape.paths.map((d) => s("path", { d })), ...shape.lines.map((d) => s("path", { d, class: "shape-line" })));
}
/** A silhouette as a picture of its own, for lists. Decorative: the text next to it says what it is. */
export function icon(id, className = "icon") {
  const { width, height } = silhouette(id);
  return s("svg", { viewBox: `-2 -2 ${width + 4} ${height + 4}`, class: className, "aria-hidden": "true", focusable: "false" }, figure(id, 0, height, width));
}
