// Draws an animal, a person, a car or a bus as SVG, from the outlines in plans.js and props.js.
import { getAnimal } from "./animals.js?v=f4486934cb";
import { pathOf } from "./geometry.js?v=f4486934cb";
import { drawing } from "./plans.js?v=f4486934cb";
import { propDrawing } from "./props.js?v=f4486934cb";

const NS = "http://www.w3.org/2000/svg";
/** Creates an SVG element with attributes and children (text goes in as text). */
export function s(tag, attrs = {}, ...children) {
  const el = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) if (value !== null && value !== undefined) el.setAttribute(key, String(value));
  el.append(...children.filter((c) => c !== null && c !== undefined));
  return el;
}
/** An SVG picture with an accessible name. */
export const picture = (width, height, label, ...children) => s("svg", { viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": label, class: "figure" }, ...children);

let pen = null;
/** How wide a text will be in the page's own font, in pixels, so that names can be placed without colliding. */
export function textWidth(text, size, bold = false) {
  if (typeof document === "undefined") return text.length * size * 0.58; // in the unit tests
  pen ??= document.createElement("canvas").getContext("2d");
  pen.font = `${bold ? "700 " : ""}${size}px ${getComputedStyle(document.body).fontFamily}`;
  return pen.measureText(text).width;
}

/** A group with the drawing at length one, ground at y = 0, to be scaled by whoever places it. */
export function figure(id, { old = false, feathers = true } = {}) {
  const animal = getAnimal(id);
  const shape = animal ? drawing(id, old) : propDrawing(id);
  const g = s("g", { class: `figure-body g-${animal ? animal.group : "prop"}` });
  const layer = (name) => shape.parts.filter((p) => p.layer === name).map((p) => pathOf(p.points)).join("");
  for (const name of ["far", "body", "near"]) {
    const d = layer(name);
    if (d) g.append(s("path", { class: `part ${name}`, d, "fill-rule": "nonzero" }));
  }
  for (const kind of ["band", "plate", "hole", "mouth", "eye"]) {
    const d = shape.lines.filter((l) => l.kind === kind).map((l) => pathOf(l.points, kind !== "mouth")).join("");
    if (d) g.append(s("path", { class: `detail ${kind}`, d }));
  }
  if (feathers) {
    const d = layer("feather");
    if (d) g.append(s("path", { class: `feather ${animal?.skin === "inferred" ? "inferred" : "sure"}`, d }));
  }
  return g;
}

/** A small picture of one animal that fills a box. */
export function portrait(id, width, height, { old = false, label = null } = {}) {
  const shape = getAnimal(id) ? drawing(id, old) : propDrawing(id);
  const { left, right, top } = shape.outer;
  const k = Math.min((width - 8) / (right - left), (height - 6) / top);
  const g = figure(id, { old });
  g.setAttribute("transform", `translate(${(width - (right - left) * k) / 2 - left * k} ${height - 3}) scale(${k})`);
  return s("svg", { viewBox: `0 0 ${width} ${height}`, class: "portrait", focusable: "false", ...(label ? { role: "img", "aria-label": label } : { "aria-hidden": "true" }) }, g);
}
