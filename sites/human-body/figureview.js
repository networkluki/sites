// Puts the schematic figure on the page: layers, the chosen part, front and back, and picking a part
// with the mouse or a finger. The list of parts next to it is the equivalent way in for the keyboard.
import { s } from "./dom.js?v=6dd9f9a108";
import { BOX, CLOTHES, OUTLINE, REGIONS, SHAPES } from "./figure.js?v=6dd9f9a108";
import { getPart } from "./parts.js?v=6dd9f9a108";

const MIRROR = `matrix(-1 0 0 1 ${BOX[2]} 0)`;

/** Builds the figure in an <svg>. Only the parts in `ids` are drawn (all of them by default). */
export function buildFigure(svg, ids = null) {
  const root = s("g", { class: "fig-root" }, s("path", { d: OUTLINE, class: "fig-body" }), ...CLOTHES.map((d) => s("path", { d, class: "fig-clothes" })));
  const groups = new Map();
  for (const [id, shapes] of Object.entries(SHAPES)) {
    if (ids && !ids.includes(id)) continue;
    const { layer } = getPart(id);
    const group = s("g", { class: `part layer-${layer}`, "data-part": id });
    for (const [d, o] of shapes) {
      const cls = [o.deco ? `deco-${o.deco}` : o.w ? "line" : "area", o.view ? `only-${o.view}` : ""].join(" ").trim();
      const make = (extra) => s("path", { d, class: cls, ...(o.w ? { "stroke-width": o.w, "data-w": o.w } : {}), ...extra });
      group.append(make({}));
      if (o.m) group.append(make({ transform: MIRROR }));
    }
    groups.set(id, group);
    root.append(group);
  }
  svg.replaceChildren(root);
  return { svg, root, groups };
}

/** Shows some layers, one chosen part, one side and one region. */
export function showFigure({ svg, root, groups }, { layers, selected = null, back = false, region = "whole" }) {
  svg.setAttribute("viewBox", REGIONS[region].join(" "));
  svg.classList.toggle("is-back", back);
  svg.classList.toggle("has-selected", selected !== null);
  if (back) root.setAttribute("transform", MIRROR);
  else root.removeAttribute("transform");
  for (const [id, group] of groups) {
    group.classList.toggle("on", layers.includes(getPart(id).layer) || id === selected);
    group.classList.toggle("sel", id === selected);
  }
}

const RINGS = [0, 5, 10, 16];
/** The part at a place on the screen, or near it (small parts would otherwise be hard to hit). */
export function pickPart(svg, x, y) {
  let skin = null;
  for (const radius of RINGS) {
    const turns = radius ? 8 : 1;
    for (let i = 0; i < turns; i += 1) {
      const angle = (i / turns) * 2 * Math.PI;
      for (const el of document.elementsFromPoint(x + radius * Math.cos(angle), y + radius * Math.sin(angle))) {
        const id = svg.contains(el) ? el.closest("[data-part].on")?.dataset.part : null;
        if (id && id !== "skin") return id;
        if (id && !radius) skin = id;
      }
    }
  }
  return skin;
}
