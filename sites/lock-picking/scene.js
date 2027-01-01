// The lock cut open from the side, and in a picture of its own the same lock from the front.
import { binding, heights, LINE, shaky, TOUCH } from "./model.js?v=1d31a0a0c5";
import { dice, TAU } from "./paint.js?v=1d31a0a0c5";

const INK = Object.freeze({ back: "#15181d", house: "#8e9096", houseEdge: "#c4c6cb", plug: "#c39a45", plugOpen: "#3f9d68", plugEdge: "#ecd48a", slot: "#1b1b1b", steel: "#c9cbd0", good: "#6fdc9a", wrench: "#ffb072", text: "#f1f2f5", band: "#292929", hole: "#6e6e6e", tool: "#918f8d" });
// Every pin is shaded across: from its left edge to its right one.
const METAL = Object.freeze({
  brass: ["#d8bd6c", "#f6e08f", "#c9973a", "#dca64a", "#94793f"],
  good: ["#5fc98a", "#b4f5cd", "#2f9d5e", "#48bd78", "#256f46"],
  bad: ["#d86c6c", "#ffb9b4", "#b93a3a", "#d85252", "#7d2a2a"],
});
const HEAD = Object.freeze({ spool: "#4f9dff", serrated: "#b070f0" });
// The picture is measured in units: it is 277 high, and one millimetre in the lock is 10.
const HIGH = 277;
const MM = 10;
const REST = 181; // the point of a pin that nobody lifts
const EDGE = 153; // where the steel ends and the dark cylinder begins
const FLOOR = 260; // where the cylinder ends
const LONG = 40; // a pin
const PITCH = 56;

/** Where things are. y grows upwards in the lock and downwards on the canvas. */
export function place(p, n) {
  const s = p.h / HIGH;
  const step = Math.min(PITCH * s, (p.w - 60 * s) / Math.max(1, n - 1));
  const x0 = p.w / 2 - (step * (n - 1)) / 2;
  const k = MM * s;
  return { s, k, step, x: (i) => x0 + step * i, y: (mm) => REST * s - mm * k, tip: (px, py) => ({ x: (px - x0) / step, y: (REST * s - py) / k }) };
}
let strip = null;
/** Brushed metal: one row of greys, drawn as tall as it is needed. */
function brushed() {
  if (strip) return strip;
  strip = document.createElement("canvas");
  strip.width = 740;
  strip.height = 1;
  const g = strip.getContext("2d");
  const roll = dice(11);
  let slow = 0;
  for (let i = 0; i < strip.width; i += 1) {
    slow = slow * 0.93 + (roll() - 0.5) * 9;
    const v = Math.round(184 + slow + (roll() - 0.5) * 16);
    g.fillStyle = `rgb(${v} ${v} ${v})`;
    g.fillRect(i, 0, 1, 1);
  }
  return strip;
}
function metal({ g, w }, y, h, alpha) {
  g.globalAlpha = alpha;
  g.drawImage(brushed(), 0, y, w, h);
  g.globalAlpha = 1;
}
export function drawScene(p, { lock, tool, see, hints, shake, calm, words }) {
  const at = place(p, lock.pins.length);
  const { x, y, s, k } = at;
  const { g } = p;
  const seen = see === "all";
  p.clear("#b8b8b8");
  metal(p, 0, EDGE * s, 1);
  p.rect(0, FLOOR * s, p.w, p.h - FLOOR * s, { fill: "#dadada" });
  metal(p, FLOOR * s, p.h - FLOOR * s, 0.35);
  p.rect(0, EDGE * s, p.w, (FLOOR - EDGE) * s, { fill: lock.open ? "#1f3a2b" : INK.band });
  metal(p, EDGE * s, (FLOOR - EDGE) * s, 0.05);
  const rattle = shake ? shaky(lock, tool) : [];
  /** How far a loose pin has jumped just now, in pixels: straight up or down in its hole. Each pin has its own beat. */
  const jump = (i) => (calm || !rattle.includes(lock.pins[i]) ? 0 : s * (2.8 * Math.sin(lock.time * 53 + i * 2.1) + 2.2 * Math.sin(lock.time * 83 + i * 1.3)));
  const bound = new Set(hints && seen ? binding(lock) : []);
  if (seen) lock.pins.forEach((pin, i) => {
    const half = 10.25 * s;
    const shade = g.createLinearGradient(x(i) - half, 0, x(i) + half, 0);
    for (const [stop, colour] of [[0, "#4f4f4f"], [0.15, INK.hole], [0.85, "#747474"], [1, "#5a5a5a"]]) shade.addColorStop(stop, colour);
    p.rect(x(i) - half, 0, 2 * half, p.h, { fill: shade });
    const point = y(Math.min(LINE, pin.drive)) + jump(i); // a pin in place stays up when the pick goes down
    drawSpring(g, x(i), 8 * s, point - LONG * s, s);
    drawPin(p, x(i), point, s, pin);
    if (bound.has(pin)) p.rect(x(i) - 12 * s, point - (LONG + 3) * s, 24 * s, (LONG + 6) * s, { stroke: INK.wrench, width: 3, r: 5 });
  });
  if (tool === "key" || tool === "wrong") drawKey(p, at, heights(lock, tool), tool);
  else {
    // Against a loose pin the pick trembles in the hand; against the squeezed one it is still.
    const touched = lock.pins.findIndex((_, i) => Math.abs(i - lock.tip.x) < 0.45 && lock.tip.y > -TOUCH);
    const dy = touched < 0 ? 0 : jump(touched);
    drawPick(p, at, { x: lock.tip.x, y: Math.min(LINE, lock.tip.y) - dy / k }, tool);
    if (calm && !seen && rattle.includes(lock.pins[touched])) p.label("~", x(lock.tip.x), y(lock.tip.y) - 14, { color: INK.wrench, edge: INK.back, size: 20, bold: true });
  }
  lock.pins.forEach((pin, i) => {
    const mark = !seen ? "" : pin.over ? "✗" : pin.set ? "✓" : calm && rattle.includes(pin) ? "~" : "";
    p.label(`${i + 1}${mark ? ` ${mark}` : ""}`, x(i), ((FLOOR + HIGH) / 2) * s, { color: mark === "✓" ? INK.good : mark === "✗" ? "#ff9c9c" : INK.text, edge: INK.back, size: 13, bold: true });
  });
  if (lock.open) p.label(words.open, p.w / 2, ((EDGE + FLOOR) / 2) * s, { color: INK.good, edge: INK.back, size: Math.max(24, 26 * s), bold: true });
}
/** A coil seen from the side: the strands in front are light, the ones behind are dark. */
function drawSpring(g, cx, top, bottom, s) {
  const turns = 13;
  const parts = 12;
  const tall = bottom - top - 5 * s;
  const at = (j) => {
    const a = (j / parts) * TAU;
    return [cx + 8 * s * Math.cos(a), top + 2 * s + (tall * j) / (turns * parts) + 1.6 * s * Math.sin(a)];
  };
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const [first, colour, width] of [[parts / 2, "#a29e9b", 1], [0, "#d3d1cf", 1.5]]) {
    g.strokeStyle = colour;
    g.lineWidth = Math.max(0.8, width * s);
    g.beginPath();
    for (let t = 0; t < turns; t += 1) for (let j = 0; j <= parts / 2; j += 1) {
      const [px, py] = at(t * parts + first + j);
      if (j) g.lineTo(px, py);
      else g.moveTo(px, py);
    }
    g.stroke();
  }
  g.fillStyle = "#a5a19d"; // the cap that the spring rests on
  g.beginPath();
  g.roundRect(cx - 7 * s, bottom - 5 * s, 14 * s, 5 * s, 2 * s);
  g.fill();
}
/** A pin of brass with grooves at the top and a blunt point. It turns green in place and red when it is jammed. */
function drawPin(p, cx, point, s, pin) {
  const { g } = p;
  const half = 9 * s;
  const top = point - LONG * s;
  const shape = (dy) => {
    g.beginPath();
    g.moveTo(cx - half, top + dy);
    g.lineTo(cx + half, top + dy);
    g.lineTo(cx + half, point - 6.5 * s + dy);
    g.lineTo(cx + 3 * s, point - 0.8 * s + dy);
    g.quadraticCurveTo(cx, point + 0.8 * s + dy, cx - 3 * s, point - 0.8 * s + dy);
    g.lineTo(cx - half, point - 6.5 * s + dy);
    g.closePath();
    g.fill();
  };
  g.fillStyle = "rgb(0 0 0 / 0.35)";
  shape(2 * s);
  const colours = METAL[pin.over ? "bad" : pin.set ? "good" : "brass"];
  const shade = g.createLinearGradient(cx - half, 0, cx + half, 0);
  [0, 0.16, 0.5, 0.8, 1].forEach((stop, i) => shade.addColorStop(stop, colours[i]));
  g.fillStyle = shade;
  shape(0);
  const head = HEAD[pin.type];
  if (head) p.rect(cx - half, top, 2 * half, 13 * s, { fill: head, alpha: 0.8 });
  for (const groove of [0.6, 4.4, 8.4, 12.4]) {
    p.rect(cx - half, top + groove * s, 2 * half, 1.1 * s, { fill: "#4a3508", alpha: 0.55 });
    p.rect(cx - half, top + (groove + 1.3) * s, 2 * half, 1.1 * s, { fill: "#fff6cf", alpha: 0.6 });
  }
}
/** The pick comes in from the right: a straight shaft, thicker towards the hand, with a small hook at its end. */
function drawPick(p, at, tip, tool) {
  const { x, y, s } = at;
  const { g } = p;
  const cx = x(tip.x);
  const cy = y(tip.y);
  const end = p.w + 10;
  const rake = tool === "rake";
  const bend = rake ? [x(tip.x + 2.5), y(tip.y - 2.4)] : [cx + 21 * s, cy + 23 * s];
  const under = 250 * s;
  g.save();
  g.shadowColor = "rgb(0 0 0 / 0.45)";
  g.shadowBlur = 3 * s;
  g.shadowOffsetY = 1.5 * s;
  g.strokeStyle = INK.tool;
  g.fillStyle = INK.tool;
  g.lineWidth = 6 * s;
  g.lineCap = "round";
  g.lineJoin = "round";
  // One shape for the shaft and the hook, so that no seam shows.
  g.beginPath();
  g.moveTo(cx, cy + 3 * s);
  if (rake) for (const [dx, down] of [[0.5, 1.6], [1, 0.9], [1.5, 1.6], [2, 0.3]]) g.lineTo(x(tip.x + dx), y(tip.y - down) + 3 * s);
  else g.quadraticCurveTo(cx + 7 * s, cy + 21 * s, ...bend);
  if (rake) g.lineTo(...bend);
  g.stroke();
  g.shadowColor = "transparent";
  if (bend[0] < end) {
    g.beginPath();
    g.moveTo(bend[0], bend[1] - 3 * s);
    g.lineTo(end, under - 15 * s);
    g.lineTo(end, under);
    g.lineTo(bend[0], bend[1] + 3 * s);
    g.closePath();
    g.fill();
  }
  g.restore();
}
function drawKey(p, at, up, tool) {
  const { x, y, s, step } = at;
  const wide = Math.min(step * 0.16, 7 * s);
  const low = 250 * s;
  const pts = [[x(0) - 26 * s, low], [x(0) - 26 * s, y(-2.5)]];
  up.forEach((h, i) => pts.push([x(i) - wide, y(h)], [x(i) + wide, y(h)]));
  pts.push([x(up.length - 1) + 22 * s, y(0.5)], [p.w + 10, y(0.5)], [p.w + 10, low]);
  p.path(pts, { fill: tool === "key" ? "#a9b4c2" : "#c79a9a", stroke: "#4b4f55", width: 1, close: true });
  p.rect(x(0) - 20 * s, y(-5), p.w, 2.5 * s, { fill: "#4b4f55", alpha: 0.5 });
}
/** The same lock from the front, in a picture of its own. */
export function drawFront(p, lock, { down, words }) {
  const { g } = p;
  const { look } = lock;
  const r = Math.min(p.w * 0.2, (p.h - 34) / 4.7);
  const c = { x: p.w / 2 - (look === "pad" ? 0 : r * 0.4), y: r * 3.1 + 6 };
  p.clear(INK.back);
  const done = lock.open;
  if (look === "pad") {
    const up = done ? r * 0.4 : 0;
    g.lineCap = "butt";
    g.strokeStyle = INK.steel;
    g.lineWidth = r * 0.38;
    g.beginPath();
    g.moveTo(c.x - r * 0.95, c.y - r * (done ? 1.5 : 1.2));
    g.lineTo(c.x - r * 0.95, c.y - r * 1.55 - up);
    g.arc(c.x, c.y - r * 1.55 - up, r * 0.95, Math.PI, 0);
    g.lineTo(c.x + r * 0.95, c.y - r * 1.2);
    g.stroke();
    p.rect(c.x - r * 1.6, c.y - r * 1.45, r * 3.2, r * 2.9, { fill: INK.house, stroke: INK.houseEdge, r: r * 0.3 });
  } else {
    const out = done ? 0.15 : 0.8;
    p.rect(c.x + r * 1.2, c.y - r * 0.45, r * (0.3 + out), r * 0.9, { fill: INK.steel, r: 3 });
    p.rect(c.x - r * 1.4, c.y - r * 1.9, r * 2.8, r * 3.4, { fill: INK.house, stroke: INK.houseEdge, r: r * 0.2 });
  }
  p.circle(c.x, c.y, r, { fill: done ? INK.plugOpen : INK.plug, stroke: INK.plugEdge, width: 2 });
  g.save();
  g.translate(c.x, c.y);
  g.rotate((lock.angle * Math.PI) / 180);
  g.fillStyle = INK.slot;
  g.beginPath();
  g.moveTo(-r * 0.13, -r * 0.7);
  for (const [a, b] of [[0.13, -0.7], [0.13, -0.25], [0.26, -0.1], [0.26, 0.2], [0.13, 0.3], [0.13, 0.8], [-0.13, 0.8], [-0.13, 0.05], [-0.24, -0.05], [-0.24, -0.35], [-0.13, -0.45]]) g.lineTo(a * r, b * r);
  g.closePath();
  g.fill();
  g.strokeStyle = INK.wrench;
  g.lineWidth = Math.max(4, r * 0.13);
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(0, r * 0.7);
  g.lineTo(-r * 1.15, r * 0.7);
  g.stroke();
  g.restore();
  p.label(done ? words.open : words.front, p.w / 2, p.h - 13, { color: done ? INK.good : INK.text, edge: INK.back, size: 13, bold: true });
  if (down && !done) {
    g.strokeStyle = INK.wrench;
    g.lineWidth = 2 + 3 * lock.press;
    g.beginPath();
    g.arc(c.x, c.y, r * 1.18, -2.3, -0.9);
    g.stroke();
    const e = -0.9;
    p.path([[c.x + r * 1.18 * Math.cos(e) + 9, c.y + r * 1.18 * Math.sin(e) + 10], [c.x + r * 1.32 * Math.cos(e), c.y + r * 1.32 * Math.sin(e)], [c.x + r * 1.04 * Math.cos(e), c.y + r * 1.04 * Math.sin(e)]], { fill: INK.wrench, width: 0, close: true });
  }
}
