// Small line icons drawn as SVG elements (no markup strings, no external files).

const NS = "http://www.w3.org/2000/svg";

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

const SUN = () => [svgEl("circle", { cx: 12, cy: 12, r: 4, class: "i-sun" }), svgEl("path", { d: "M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6", class: "i-sun" })];
const SMALL_SUN = () => [svgEl("circle", { cx: 8, cy: 8, r: 3, class: "i-sun" }), svgEl("path", { d: "M8 2v1.4M2 8h1.4M3.8 3.8l1 1M12.2 3.8l-1 1", class: "i-sun" })];
const MOON = () => [svgEl("path", { d: "M15.5 3.5a8.5 8.5 0 1 0 5 13.4A7 7 0 0 1 15.5 3.5z", class: "i-moon" })];
const SMALL_MOON = () => [svgEl("path", { d: "M9.5 2.5a5.5 5.5 0 1 0 3.6 8.7A4.5 4.5 0 0 1 9.5 2.5z", class: "i-moon" })];
const CLOUD = (y = 0) => svgEl("path", { d: `M7 ${18 + y}h10.5a3.5 3.5 0 0 0 .3-7A5.5 5.5 0 0 0 7.2 ${10.5 + y}A3.8 3.8 0 0 0 7 ${18 + y}z`, class: "i-cloud" });

const SHAPES = {
  clear: SUN,
  night: MOON,
  partly: () => [...SMALL_SUN(), CLOUD(1)],
  "partly-night": () => [...SMALL_MOON(), CLOUD(1)],
  cloud: () => [CLOUD()],
  fog: () => [svgEl("path", { d: "M4 9h16M3 13h18M5 17h14", class: "i-cloud" })],
  rain: () => [CLOUD(-3), svgEl("path", { d: "M9 18l-1 3M13 18l-1 3M17 18l-1 3", class: "i-rain" })],
  snow: () => [CLOUD(-3), svgEl("path", { d: "M9 18.5v.1M13 20.5v.1M17 18.5v.1M11 21.5v.1M15 21.5v.1", class: "i-snow" })],
  thunder: () => [CLOUD(-3), svgEl("path", { d: "M13 15l-3 4h3l-2 4", class: "i-bolt" })],
  unknown: () => [svgEl("path", { d: "M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.1", class: "i-cloud" })],
};

/** An icon element; `label` makes it an image with that name, otherwise it is hidden. */
export function icon(kind, label = "") {
  const svg = svgEl("svg", { viewBox: "0 0 24 24", class: `wx-icon wx-${Object.hasOwn(SHAPES, kind) ? kind : "unknown"}`, focusable: "false" });
  if (label) {
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", label);
  } else {
    svg.setAttribute("aria-hidden", "true");
  }
  for (const shape of (SHAPES[kind] ?? SHAPES.unknown)()) svg.append(shape);
  return svg;
}
