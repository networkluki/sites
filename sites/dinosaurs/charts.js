// The drawn figures below the stage: timeline, two animals in time, world map, track, bone and bite force.
import { ANIMALS, EXTINCT, nameOf } from "./animals.js?v=f4486934cb";
import { picture, s, textWidth } from "./figure.js?v=f4486934cb";
import { MAP, PLACES, project } from "./finds.js?v=f4486934cb";
import { fill, fixed, metres, sig } from "./format.js?v=f4486934cb";
import { BITES } from "./models.js?v=f4486934cb";
import { OUTLINES } from "./outlines.js?v=f4486934cb";
import { PERIODS } from "./periods.js?v=f4486934cb";

const f1 = (v) => v.toFixed(1);
const nameWidth = (text) => textWidth(text, 11.5, true); // as in style.css; bold when it is marked

// --- Timeline -------------------------------------------------------------------------------------------------
export const TIME_FROM = 252;
export const TIME_TO = 66;
/** The animals in the timeline: the extinct dinosaurs first, then the others that lived in the same time. */
export const LINES = Object.freeze([...[...EXTINCT].sort((a, b) => b.age[0] - a.age[0] || b.age[1] - a.age[1]), ...ANIMALS.filter((a) => !a.dinosaur && a.age[0] <= TIME_FROM).sort((a, b) => b.age[0] - a.age[0])]);
const ROW = 19;
const TOP = 54;

export function timeline(width, moment, lang, t) {
  const pad = 6;
  const X = (age) => pad + ((TIME_FROM - age) / (TIME_FROM - TIME_TO)) * (width - 2 * pad);
  const height = TOP + LINES.length * ROW + 8;
  const children = [];
  for (const p of PERIODS.filter((q) => q.mesozoic)) {
    const [x1, x2] = [X(Math.min(p.from, TIME_FROM)), X(p.to)];
    children.push(s("rect", { class: `band p-${p.id}`, x: f1(x1), width: f1(x2 - x1), y: 0, height }), s("text", { class: "band-name", x: f1((x1 + x2) / 2), y: 15, "text-anchor": "middle" }, t.periods[p.id]));
  }
  for (const age of width < 500 ? [250, 200, 150, 100] : [250, 225, 200, 175, 150, 125, 100, 75]) {
    children.push(s("line", { class: "tick", x1: f1(X(age)), x2: f1(X(age)), y1: 48, y2: height }), s("text", { class: "tick-text", x: f1(X(age)), y: 44, "text-anchor": age === 250 ? "start" : "middle" }, String(age)));
  }
  children.push(s("text", { class: "tick-text", x: pad, y: 30 }, t.timeUnit));
  LINES.forEach((a, i) => {
    const y = TOP + i * ROW;
    const [x1, x2] = [X(a.age[0]), X(a.age[1])];
    const on = moment <= a.age[0] && moment >= a.age[1];
    const name = nameOf(a, lang);
    const right = x2 + 6 + nameWidth(name) < width;
    children.push(s("g", { class: on ? "line on" : "line", "data-animal": a.id },
      s("rect", { class: `bar g-${a.group}`, x: f1(Math.min(x1, x2 - 4)), width: f1(Math.max(4, x2 - x1)), y: y + 3, height: 10, rx: 2 }),
      s("text", { class: "bar-name", x: f1(right ? x2 + 5 : Math.min(x1, x2 - 4) - 5), y: y + 12, "text-anchor": right ? "start" : "end" }, name)));
  });
  children.push(s("line", { class: "now", x1: f1(X(moment)), x2: f1(X(moment)), y1: 18, y2: height }));
  return picture(width, height, fill(t.timelineLabel, { from: TIME_FROM, to: TIME_TO, n: LINES.length }), ...children);
}
export const livingAt = (moment) => EXTINCT.filter((a) => moment <= a.age[0] && moment >= a.age[1]);

/** Two animals and today on one line of time. */
export function meetChart(a, b, width, label, lang, t) {
  const from = Math.max(a.age[0], b.age[0]) + 8;
  const X = (age) => 8 + ((from - age) / from) * (width - 16);
  const bar = (animal, y) => {
    const [x1, x2] = [X(animal.age[0]), X(animal.age[1])];
    const name = nameOf(animal, lang);
    const w = nameWidth(name);
    const at = Math.min(width - w - 4, Math.max(4, (x1 + x2) / 2 - w / 2));
    return s("g", {}, s("text", { class: "bar-name", x: f1(at), y: y - 5 }, name), s("rect", { class: `bar g-${animal.group}`, x: f1(x1), y, width: f1(Math.max(4, x2 - x1)), height: 12, rx: 2 }));
  };
  const step = from > 150 ? 50 : 25;
  const ticks = [];
  for (let age = step; age < from; age += step) ticks.push(s("line", { class: "tick", x1: f1(X(age)), x2: f1(X(age)), y1: 4, y2: 84 }), s("text", { class: "tick-text", x: f1(X(age)), y: 97, "text-anchor": "middle" }, String(age)));
  return picture(width, 102, label, ...ticks, s("line", { class: "axis", x1: 8, x2: width - 8, y1: 84, y2: 84 }), s("line", { class: "now", x1: f1(X(0)), x2: f1(X(0)), y1: 20, y2: 84 }),
    s("text", { class: "tick-text", x: width - 4, y: 97, "text-anchor": "end" }, t.today), bar(a, 20), bar(b, 58));
}

// --- Map --------------------------------------------------------------------------------------------------------
export function worldMap(chosen, label) {
  const [w, h] = [720, 344];
  const at = ([lon, lat], shift) => `${f1(((lon + shift - MAP.west) / (MAP.east - MAP.west)) * w)} ${f1(((MAP.north - lat) / (MAP.north - MAP.south)) * h)}`;
  const land = OUTLINES.flatMap((ring) => (ring.some(([lon]) => lon > MAP.east) ? [0, -360] : [0]).map((shift) => `M${ring.map((p) => at(p, shift)).join("L")}Z`)).join("");
  const dots = [...PLACES].sort((a, b) => (a.id === chosen) - (b.id === chosen)).map((p) => {
    const [x, y] = project([p.lon, p.lat]);
    const on = p.id === chosen;
    return s("circle", { class: on ? "place on" : "place", cx: f1(x * w), cy: f1(y * h), r: on ? 11 : 6, "data-place": p.id });
  });
  return picture(w, h, label, s("rect", { class: "sea", width: w, height: h }), s("path", { class: "land", d: land }), ...dots);
}

// --- Track ------------------------------------------------------------------------------------------------------
const PRINT = ["M0.02 0C0.3 -0.12 0.7 -0.1 1 0C0.7 0.1 0.3 0.12 0.02 0Z", "M0 -0.02C0.1 -0.2 0.4 -0.34 0.74 -0.36C0.55 -0.2 0.38 -0.06 0.15 0.03Z", "M0 0.02C0.1 0.2 0.4 0.34 0.74 0.36C0.55 0.2 0.38 0.06 0.15 -0.03Z", "M0 0a0.12 0.11 0 1 0 0.24 0a0.12 0.11 0 1 0 -0.24 0Z"];
export function trackPicture(foot, stride, width, lang, t) {
  const total = stride * 1.5 + foot;
  const k = (width - 24) / total;
  const step = [0.1, 0.2, 0.5, 1, 2, 5].filter((v) => v <= total / 3).pop() ?? 0.1;
  const half = Math.max(foot * 0.35, 0.05) * k;
  const height = Math.max(70, half * 4 + 60);
  const middle = (height - 34) / 2;
  const prints = [0, 1, 2, 3].map((i) => s("g", { class: "print", transform: `translate(${f1(12 + (i * stride * k) / 2)} ${f1(middle + (i % 2 ? half : -half))}) scale(${(foot * k).toFixed(2)})` }, ...PRINT.map((d) => s("path", { d }))));
  const y = height - 24;
  return picture(width, height, fill(t.trackLabel, { foot: `${fixed(foot * 100, lang, 1)} cm`, stride: metres(stride, lang) }), s("rect", { class: "mud", width, height: y - 6 }), ...prints,
    s("path", { class: "measure", d: `M12 ${y + 2}h${f1(step * k)}M12 ${y - 3}v10M${f1(12 + step * k)} ${y - 3}v10` }), s("text", { class: "tick-text", x: f1(20 + step * k), y: y + 6 }, metres(step, lang)));
}

// --- Bone -------------------------------------------------------------------------------------------------------
export function bonePicture(bone, t) {
  const size = 260;
  const R = 122 / bone.rings.at(-1);
  return picture(size, size, fill(t.ringPicture, { n: bone.rings.length }),
    s("circle", { class: "bone", cx: 130, cy: 130, r: f1(bone.rings.at(-1) * R) }),
    ...bone.rings.map((r) => s("circle", { class: "ring", cx: 130, cy: 130, r: f1(r * R) })),
    s("circle", { class: "cavity", cx: 130, cy: 130, r: f1(bone.cavity * R) }));
}

// --- Bite force -------------------------------------------------------------------------------------------------
export function biteChart(width, lang, t) {
  const max = 60000;
  const X = (v) => 8 + (v / max) * (width - 30);
  const ticks = [0, 20000, 40000, 60000].flatMap((v) => [s("line", { class: "tick", x1: f1(X(v)), x2: f1(X(v)), y1: 6, y2: 84 }), s("text", { class: "tick-text", x: f1(X(v)), y: 98, "text-anchor": v ? (v === max ? "end" : "middle") : "start" }, sig(v, lang, 2))]);
  return picture(width, 118, fill(t.biteLabel, { n: BITES.length }), ...ticks, s("text", { class: "tick-text", x: f1(X(max)), y: 113, "text-anchor": "end" }, t.biteAxis),
    ...BITES.map((b, i) => s("g", {}, s("rect", { class: `bar ${b.id === "juvenile" ? "g-outside" : "g-theropod"}`, x: f1(X(b.low ?? 0)), y: 10 + i * 25, width: f1(X(b.high) - X(b.low ?? 0)), height: 16, rx: 2 }),
      s("text", { class: "bar-name", x: f1(b.high > max * 0.75 ? X(b.low) - 6 : X(b.high) + 6), y: 23 + i * 25, "text-anchor": b.high > max * 0.75 ? "end" : "start" }, String(i + 1)))));
}
