// Drawings in SVG: the size of eruptions, the cooling, the volcano types and the world map. The words
// stand beside the drawings, so that they can be read, enlarged and translated like other text.
import { CLIMATE, ERUPTIONS, cubeSide } from "./vei.js?v=6739e8b288";
import { EDGES, OUTLINES } from "./outlines.js?v=6739e8b288";
import { MAP, VOLCANOES, project } from "./world.js?v=6739e8b288";

const NS = "http://www.w3.org/2000/svg";
/** Creates an SVG element with attributes. */
export function s(tag, attrs = {}, ...children) {
  const el = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attrs)) if (value !== null) el.setAttribute(name, String(value));
  el.append(...children.filter((c) => c !== null));
  return el;
}
const picture = (w, h, label, ...children) => s("svg", { viewBox: `0 0 ${w} ${h}`, role: "img", "aria-label": label, class: "figure-svg" }, ...children);
const path = (d, cls) => s("path", { d, class: cls });

/** Cubes of magma, side by side and to scale (the lengths of the sides are). */
export function cubes(label) {
  const [w, floor] = [340, 176];
  const sides = ERUPTIONS.map((e) => cubeSide(e.km3));
  const gap = 9;
  const scale = (w - gap * (sides.length + 1)) / (sides.reduce((a, b) => a + b, 0) * 1.28);
  let x = gap;
  const parts = [path(`M0 ${floor}H${w}`, "f-line")];
  ERUPTIONS.forEach((e, i) => {
    const a = Math.max(1.5, sides[i] * scale);
    const d = a * 0.28;
    parts.push(
      path(`M${x} ${floor}v${-a}h${a}v${a}z`, "f-rock"),
      path(`M${x} ${floor - a}l${d} ${-d}h${a}l${-d} ${d}z`, "f-rock-top"),
      path(`M${x + a} ${floor}v${-a}l${d} ${-d}v${a}z`, "f-rock-side"),
      s("text", { x: x + a / 2, y: floor + 15, class: "f-text", "text-anchor": "middle" }, String(i + 1)),
    );
    x += a + gap + (i === sides.length - 1 ? 0 : d);
  });
  return picture(w, 196, label, ...parts);
}

/** Cooling after eruptions as bars from the lowest to the highest estimate. */
export function coolingChart(label, number) {
  const rows = CLIMATE.filter((c) => c.cooling && c.id !== "toba");
  const [left, w, top, high] = [26, 340, 6, 24];
  const x = (v) => left + (v / 0.9) * (w - left - 12);
  const bottom = top + rows.length * high;
  const parts = [];
  for (const v of [0, 0.2, 0.4, 0.6, 0.8]) parts.push(path(`M${x(v)} ${top}V${bottom}`, "f-grid"), s("text", { x: x(v), y: bottom + 14, class: "f-text", "text-anchor": "middle" }, number(v)));
  rows.forEach((c, i) => {
    const y = top + i * high;
    parts.push(s("text", { x: 4, y: y + 16, class: "f-text" }, String(i + 1)), s("rect", { x: x(c.cooling[0]), y: y + 5, width: Math.max(4, x(c.cooling[1]) - x(c.cooling[0])), height: 14, rx: 3, class: "f-cold" }));
  });
  return picture(w, bottom + 20, label, ...parts);
}
export const COOLING_ROWS = Object.freeze(CLIMATE.filter((c) => c.cooling && c.id !== "toba"));

const TYPE_ART = Object.freeze({
  shield: () => [path("M0 104Q80 92 118 74Q160 58 202 74Q240 92 320 104V150H0z", "f-ground"), path("M156 66V120h8V66z", "f-magma"), s("ellipse", { cx: 160, cy: 128, rx: 44, ry: 12, class: "f-magma" }), path("M160 66Q200 72 240 91Q270 100 300 102", "f-lava"), path("M40 104Q110 96 160 78Q210 96 280 104M80 104Q130 98 160 90Q190 98 240 104", "f-layer"), path("M156 66q-5 -16 -2 -22M160 66q0 -20 1 -28M164 66q5 -14 3 -22", "f-spark")],
  strato: () => [path("M0 118H70Q128 92 150 26H170Q192 92 250 118H320V150H0z", "f-ground"), path("M157 26V118h6V26z", "f-magma"), s("ellipse", { cx: 160, cy: 130, rx: 40, ry: 13, class: "f-magma" }), path("M96 118Q140 92 155 42M122 118Q146 100 156 70M224 118Q180 92 165 42M198 118Q174 100 164 70", "f-layer"), s("ellipse", { cx: 160, cy: 14, rx: 15, ry: 10, class: "f-ash" }), s("ellipse", { cx: 182, cy: 9, rx: 20, ry: 8, class: "f-ash" })],
  cinder: () => [path("M0 118H112L150 62Q160 72 170 62L208 118H320V150H0z", "f-ground"), path("M157 70V150h6V70z", "f-magma"), path("M126 118L152 78M140 118L155 88M194 118L168 78M180 118L165 88", "f-layer"), path("M160 68Q140 26 122 58M160 68Q154 14 142 40M160 68Q168 12 180 42M160 68Q180 24 200 60", "f-spark")],
  caldera: () => [path("M0 112H40L84 66L100 98H220L236 66L280 112H320V150H0z", "f-ground"), path("M97 92L100 98H220L223 92z", "f-water"), path("M100 98V132M220 98V132", "f-fault"), path("M150 98L160 80L170 98z", "f-ground2"), s("ellipse", { cx: 160, cy: 140, rx: 62, ry: 9, class: "f-magma" }), path("M160 130V84", "f-pipe")],
  fissure: () => [path("M0 106L200 74H320V150H0z", "f-ground"), path("M52 98L222 71L232 74L64 101z", "f-magma"), path("M64 101L232 74V128L64 150z", "f-wall"), ...[70, 110, 150, 190, 222].map((x, i) => path(`M${x} ${97 - (x - 60) * 0.158}q-5 -${20 + (i % 2) * 9} -8 -10M${x} ${97 - (x - 60) * 0.158}q0 -${28 + (i % 3) * 7} 2 -34M${x} ${97 - (x - 60) * 0.158}q6 -${20 + (i % 2) * 8} 9 -9`, "f-spark")), path("M120 92Q170 112 214 106T318 116", "f-lava")],
  submarine: () => [path("M0 24H320V150H0z", "f-water"), path("M0 126H78Q136 112 146 70H174Q184 112 242 126H320V150H0z", "f-ground"), path("M157 70V150h6V70z", "f-magma"), ...[[134, 100], [186, 98], [120, 114], [200, 114], [148, 76], [172, 76]].map(([cx, cy]) => s("ellipse", { cx, cy, rx: 9, ry: 5, class: "f-pillow" })), ...[[158, 60, 3], [164, 50, 2.4], [156, 42, 2], [163, 33, 1.5]].map(([cx, cy, r]) => s("circle", { cx, cy, r, class: "f-bubble" })), path("M0 24q10 -4 20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0", "f-surface")],
  super: () => [path("M0 78Q40 70 62 84Q160 92 258 84Q280 70 320 78V150H0z", "f-ground"), s("ellipse", { cx: 160, cy: 128, rx: 124, ry: 17, class: "f-magma" }), s("ellipse", { cx: 160, cy: 124, rx: 92, ry: 8, class: "f-magma2" }), path("M62 84V116M258 84V116M110 88V112M210 88V112", "f-fault"), path("M104 87q-4 -18 1 -34M206 87q-4 -15 1 -28", "f-steam"), path("M147 88l4 -10l4 10z", "f-tree")],
});
export const typePicture = (type, label) => picture(320, 150, label, ...TYPE_ART[type]());

/** The world with the volcanoes; the chosen one has a ring. Equal steps in degrees. */
export function worldMap(chosen, label) {
  const [w, h] = [720, 336];
  const point = (p) => {
    const [x, y] = project(p);
    return `${(x * w).toFixed(1)} ${(y * h).toFixed(1)}`;
  };
  // A line that crosses the edge of the map is cut there.
  const line = (points) => points.map((p, i) => `${i && Math.abs(project(p)[0] - project(points[i - 1])[0]) < 0.5 ? "L" : "M"}${point(p)}`).join("");
  return picture(w, h, label,
    s("rect", { width: w, height: h, class: "f-sea" }),
    path(OUTLINES.map((ring) => `M${ring.map(([x, y]) => `${(((x - MAP.west) / 360) * w).toFixed(1)} ${(project([0, y])[1] * h).toFixed(1)}`).join("L")}z`).join(""), "f-land"),
    ...EDGES.map((e) => path(line(e.line), `f-edge f-${e.kind}`)),
    ...VOLCANOES.map((v) => {
      const [x, y] = point([v.lon, v.lat]).split(" ").map(Number);
      const on = v.id === chosen;
      return s("g", { "data-volcano": v.id }, on ? s("circle", { cx: x, cy: y, r: 14, class: "f-ring" }) : null, path(`M${x} ${y - (on ? 9 : 6)}l${on ? 8 : 5.5} ${on ? 14 : 10}h${on ? -16 : -11}z`, on ? "f-volcano f-on" : "f-volcano"));
    }));
}

/** One instrument of the game: a dot for each week on a logarithmic scale, and the normal level. */
export function trace(values, { low, high, normal, weeks, label }) {
  const [w, h] = [300, 84];
  const y = (v) => h - 8 - ((Math.log(Math.min(high, Math.max(low, v))) - Math.log(low)) / (Math.log(high) - Math.log(low))) * (h - 16);
  const x = (i) => 14 + (i * (w - 28)) / (weeks - 1);
  return picture(w, h, label,
    s("rect", { x: 0, y: y(normal[1]), width: w, height: y(normal[0]) - y(normal[1]), class: "f-normal" }),
    ...Array.from({ length: weeks }, (_, i) => path(`M${x(i)} 4V${h - 4}`, "f-grid")),
    values.length > 1 ? path(`M${values.map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("L")}`, "f-trace") : null,
    ...values.map((v, i) => s("circle", { cx: x(i).toFixed(1), cy: y(v).toFixed(1), r: i === values.length - 1 ? 5 : 3.2, class: "f-dot" })));
}
