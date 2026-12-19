// The six detection methods and a tiny diagram for each, as plain shape lists that app.js turns
// into SVG elements (no markup strings). Classes set colours in style.css. Pure data.
export const METHOD_ORDER = Object.freeze(["transit", "rv", "imaging", "microlensing", "astrometry", "timing"]);
export const METHOD_SOURCES = Object.freeze(["nasaMethods"]);

const s = (tag, attrs) => Object.freeze({ tag, attrs: Object.freeze(attrs) });

// Every diagram uses viewBox 0 0 120 60.
export const DIAGRAMS = Object.freeze({
  transit: [
    s("circle", { cx: 40, cy: 24, r: 16, class: "d-star" }),
    s("circle", { cx: 46, cy: 22, r: 4, class: "d-planet" }),
    s("polyline", { points: "70,40 84,40 88,48 98,48 102,40 116,40", class: "d-line" }),
  ],
  rv: [
    s("circle", { cx: 30, cy: 30, r: 12, class: "d-star" }),
    s("path", { d: "M14 30 h-8 m4 -4 l-4 4 l4 4", class: "d-line" }),
    s("path", { d: "M46 30 h8 m-4 -4 l4 4 l-4 4", class: "d-line" }),
    s("path", { d: "M66 30 q8 -20 16 0 t16 0 t16 0", class: "d-line" }),
  ],
  imaging: [
    s("circle", { cx: 40, cy: 30, r: 12, class: "d-mask" }),
    s("circle", { cx: 40, cy: 30, r: 22, class: "d-ring" }),
    s("circle", { cx: 86, cy: 18, r: 3.5, class: "d-planet" }),
  ],
  microlensing: [
    s("circle", { cx: 20, cy: 30, r: 6, class: "d-star" }),
    s("circle", { cx: 26, cy: 22, r: 2.5, class: "d-planet" }),
    s("path", { d: "M50 48 C70 48 74 12 80 12 C86 12 88 30 92 22 C96 16 100 48 116 48", class: "d-line" }),
  ],
  astrometry: [
    s("ellipse", { cx: 40, cy: 30, rx: 14, ry: 8, class: "d-ring" }),
    s("circle", { cx: 54, cy: 30, r: 6, class: "d-star" }),
    s("circle", { cx: 100, cy: 30, r: 3.5, class: "d-planet" }),
    s("path", { d: "M60 30 h34", class: "d-dash" }),
  ],
  timing: [
    s("circle", { cx: 22, cy: 30, r: 5, class: "d-star" }),
    s("path", { d: "M22 22 l-6 -14 M22 38 l6 14", class: "d-line" }),
    s("path", { d: "M44 44 v-12 M60 44 v-16 M78 44 v-12 M94 44 v-16 M110 44 v-12", class: "d-line" }),
  ],
});
