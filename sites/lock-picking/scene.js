// The lock cut open from the side, and beside it the same lock from the front.
import { binding, heights, loose, OPEN, SHEAR } from "./model.js?v=3ffad50b52";

export const INK = Object.freeze({ back: "#15181d", house: "#4a5160", houseEdge: "#6b7386", plug: "#8a7440", plugOpen: "#3f7d58", plugEdge: "#c9ad68", slot: "#0d0f12", brass: "#e8c25a", steel: "#c3cbd8", spool: "#8fc7ff", serrated: "#d3a5ff", spring: "#8c95a6", line: "#ff8f6b", good: "#6fdc9a", bad: "#ff7f7f", tool: "#f4f6fa", wrench: "#ffb072", text: "#f1f2f5" });
const FLOOR = -4.4;
const ROOF = 15;
/** Where things are. y grows upwards in the lock and downwards on the canvas. */
export function place(p, n) {
  const wide = p.w >= 620;
  const w = wide ? p.w * 0.7 : p.w;
  const h = wide ? p.h : p.h * 0.62;
  const left = wide ? p.w - w : 0;
  const k = (h - 24) / (ROOF - FLOOR);
  const step = Math.min((w - 76) / (n + 0.6), k * 4.6);
  const body = step * (n + 0.6);
  const x0 = left + 52 + (w - 76 - body) / 2;
  return {
    wide, k, step, body, x0, x: (i) => x0 + step * (i + 0.75), y: (mm) => 12 + (ROOF - mm) * k,
    tip: (px, py) => ({ x: (px - x0) / step - 0.75, y: ROOF - (py - 12) / k }),
    front: wide ? { x: left * 0.52, y: p.h * 0.6, r: Math.min(left * 0.23, p.h * 0.19) } : { x: p.w * 0.5, y: p.h * 0.88, r: Math.min(p.h * 0.07, 40) },
  };
}
export function drawScene(p, { lock, tool, see, hints, shake, calm, down, words }) {
  const n = lock.pins.length;
  const at = place(p, n);
  const { x, y, k, step } = at;
  const seen = see === "all";
  p.clear(INK.back);
  const part = lock.angle / OPEN;
  const gone = Math.max(0, (part - 0.3) / 0.7); // the rest of the cylinder has turned away
  p.rect(at.x0, y(ROOF - 0.4), at.body, (ROOF - 0.4 - FLOOR) * k, { fill: INK.house, stroke: INK.houseEdge, r: 8 });
  p.rect(at.x0, y(SHEAR), at.body, (SHEAR + 3.2) * k, { fill: lock.open ? INK.plugOpen : INK.plug, stroke: INK.plugEdge, r: 4 });
  p.rect(at.x0, y(3.4), at.body - 6, 5.8 * k, { fill: INK.slot, r: 3 });
  const up = tool === "hook" || tool === "rake" ? null : heights(lock, tool);
  if (up) drawKey(p, at, up, tool);
  const wide = Math.min(step * 0.52, k * 2.1);
  const rattle = shake ? loose(lock) : [];
  /** How far a loose pin has jumped just now, in pixels. Each pin has its own beat. */
  const jump = (i) => {
    if (calm || !rattle.includes(lock.pins[i])) return [0, 0];
    const t = lock.time;
    return [2.6 * Math.sin(t * 53 + i * 2.1), 3.2 * Math.sin(t * 41 + i * 1.3)];
  };
  const bound = new Set(hints && seen ? binding(lock) : []);
  if (seen) lock.pins.forEach((pin, i) => {
    const [dx, dy] = jump(i);
    const cx = x(i) + dx;
    const l = cx - wide / 2;
    const y = (mm) => at.y(mm) + dy;
    const hole = x(i) - wide / 2 - 3;
    p.rect(hole, at.y(ROOF - 1), wide + 6, (ROOF - 1 - SHEAR) * k, { fill: INK.slot });
    p.rect(hole, at.y(SHEAR), wide + 6, (SHEAR - 3.4) * k, { fill: INK.slot, alpha: 1 - gone });
    // The key pin: brass, with a point.
    const top = pin.lift + SHEAR - pin.need;
    p.path([[l, y(top)], [l + wide, y(top)], [l + wide, y(pin.lift + 0.7)], [cx, y(pin.lift)], [l, y(pin.lift + 0.7)]], { fill: INK.brass, width: 0, close: true, alpha: 1 - gone });
    // The driver pin: steel, with a waist or grooves if it is a special one.
    const low = pin.drive + SHEAR - pin.need;
    const col = { plain: INK.steel, spool: INK.spool, serrated: INK.serrated }[pin.type];
    const cut = wide * 0.24;
    if (pin.type === "spool") p.path([[l, 0], [l + wide, 0], [l + wide, 0.9], [l + wide - cut, 1.1], [l + wide - cut, 2.6], [l + wide, 2.8], [l + wide, 3.8], [l, 3.8], [l, 2.8], [l + cut, 2.6], [l + cut, 1.1], [l, 0.9]].map(([a, b]) => [a, y(low + b)]), { fill: col, width: 0, close: true });
    else p.rect(l, y(low + 3.8), wide, 3.8 * k, { fill: col });
    if (pin.type === "serrated") for (const g of [0.7, 1.5, 2.3]) p.rect(l, y(low + g + 0.25), wide, 0.25 * k, { fill: INK.slot });
    const from = low + 3.8;
    const coil = Array.from({ length: 13 }, (_, j) => [cx + (j % 12 ? (j % 2 ? 1 : -1) * wide * 0.36 : 0), at.y(from + ((ROOF - 1 - from) * j) / 12) + dy * (1 - j / 12)]);
    p.path(coil, { stroke: INK.spring, width: 1.5 });
    const ring = pin.over ? INK.bad : pin.set ? INK.good : bound.has(pin) ? INK.wrench : null;
    if (ring && !lock.open) p.rect(l - 4, y(low + 4.1), wide + 8, (low + 4.1 - pin.lift + 0.2) * k, { stroke: ring, width: 3, r: 5 });
  });
  lock.pins.forEach((pin, i) => {
    const mark = !seen ? "" : pin.over ? "✗" : pin.set ? "✓" : calm && rattle.includes(pin) ? "~" : "";
    p.label(`${i + 1}${mark ? ` ${mark}` : ""}`, x(i), y(ROOF - 1) - 9 < 8 ? 10 : y(ROOF) - 3, { color: mark === "✓" ? INK.good : mark === "✗" ? INK.bad : INK.text, edge: INK.back, size: 13, bold: true });
  });
  p.path([[at.x0 - 10, y(SHEAR)], [at.x0 + at.body + 6, y(SHEAR)]], { stroke: INK.line, width: 1.5, dash: [6, 4] });
  p.label(words.line, at.x0 - 14, y(SHEAR) - 10, { color: INK.line, edge: INK.back, size: 12, align: "right" });
  if (!up) {
    // Against a loose pin the pick trembles in the hand; against the squeezed one it is still.
    const touched = lock.pins.findIndex((pin, i) => Math.abs(i - lock.tip.x) < 0.45 && lock.tip.y > 0.05);
    const [, dy] = touched < 0 ? [0, 0] : jump(touched);
    drawPick(p, at, { x: lock.tip.x, y: lock.tip.y - dy / k }, tool);
    if (calm && !seen && rattle.includes(lock.pins[touched])) p.label("~", x(lock.tip.x), y(lock.tip.y) - 14, { color: INK.wrench, edge: INK.back, size: 20, bold: true });
  }
  drawWrench(p, at, lock, down);
  drawFront(p, at.front, lock, { down, words, look: lock.look, wide: at.wide });
}
function drawPick(p, at, tip, tool) {
  const { x, y, k } = at;
  const cx = x(tip.x);
  const start = at.x0 - 60;
  const low = -1.7;
  const thick = Math.max(4, k * 0.5);
  if (cx < start + 8) return;
  if (tool === "rake") {
    const at2 = (i) => x(tip.x - i);
    const pts = [[start, y(low)], [Math.max(start, at2(2.5)), y(low)], [at2(2), y(tip.y - 0.3)], [at2(1.5), y(tip.y - 1.6)], [at2(1), y(tip.y - 0.9)], [at2(0.5), y(tip.y - 1.6)], [cx, y(tip.y)]].filter(([a], i) => i === 0 || a >= start);
    p.path(pts.map(([a, b]) => [a, b + thick / 2]), { stroke: INK.tool, width: thick });
    return;
  }
  const bend = Math.min(at.step * 0.4, 18);
  p.path([[start, y(low)], [cx - bend, y(low)], [cx - bend * 0.3, y(low + (tip.y - low) * 0.35)], [cx, y(tip.y) + thick / 2]], { stroke: INK.tool, width: thick });
}
function drawKey(p, at, up, tool) {
  const { x, y, k } = at;
  const colour = tool === "key" ? "#9fb0c6" : "#c79a9a";
  const pts = [[at.x0 - 4, y(-2)], [at.x0 - 4, y(0.5)]];
  up.forEach((h, i) => pts.push([x(i) - at.step * 0.16, y(h)], [x(i) + at.step * 0.16, y(h)]));
  pts.push([x(up.length - 1) + at.step * 0.45, y(-1)], [x(up.length - 1) + at.step * 0.45, y(-2)]);
  p.path(pts, { fill: colour, width: 0, close: true });
  p.circle(at.x0 - 26, y(-0.8), 23, { fill: colour });
  p.circle(at.x0 - 33, y(-0.8), 5, { fill: INK.back });
  p.rect(at.x0 - 10, y(0.5), 12, 2.5 * k, { fill: colour });
}
function drawWrench(p, at, lock, down) {
  const { y } = at;
  const h = 7 + 9 * lock.press;
  const cx = Math.max(16, at.x0 - 26);
  p.path([[at.x0 + 18, y(-2.7)], [at.x0 - 6, y(-2.7)], [cx, y(-2.7)], [cx, y(-4.2) + h * 0.5]], { stroke: INK.wrench, width: 6 });
  p.rect(cx - 13, y(-3.2) - 13, 26, 26, { fill: down ? INK.wrench : INK.back, stroke: INK.wrench, width: 2, r: 6 });
  p.label("D", cx, y(-3.2) + 1, { color: down ? INK.back : INK.wrench, size: 15, bold: true });
}
function drawFront(p, c, lock, { down, words, look, wide }) {
  const { g } = p;
  const r = c.r;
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
  const [lx, ly] = wide ? [c.x, c.y + r * 1.5 + 11] : [c.x - r * 1.85, c.y];
  p.label(done ? words.open : words.front, lx, ly, { align: wide ? "center" : "right", color: done ? INK.good : INK.text, edge: INK.back, size: 13, bold: true });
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
