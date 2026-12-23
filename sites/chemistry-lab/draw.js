// Drawing helpers for the two pictures of every scene. They keep the same dark background in light and
// dark mode, so the colours here are fixed. c is { ctx, w, h } in CSS pixels.
import { fixed } from "./format.js?v=40013b9cc0";

export const INK = "#f1f2fa";
export const MUTED = "#a9afc2";
export const GRID = "#2a3150";
export const AXIS = "#5a648c";
export const GLASS = "#8fa3d6";
export const BACK = "#0b1022";
export const SERIES = Object.freeze(["#5aa9ff", "#ff9d5c", "#3fd6b0", "#c79bff"]);
export const font = (size, weight = 400) => `${weight} ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;

export function clear({ ctx, w, h }) {
  ctx.clearRect(0, 0, w, h);
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
}
export function line(ctx, points, colour, width = 2, dash = []) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
}
export function disc(ctx, x, y, r, fill, stroke = null, width = 1.5) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, 2 * Math.PI);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}
/** Text that is made smaller, down to 9 px, rather than wider than `max`. */
export function text(ctx, words, x, y, { size = 12, weight = 400, colour = INK, align = "left", base = "middle", max = Infinity } = {}) {
  ctx.font = font(size, weight);
  const width = ctx.measureText(words).width;
  if (width > max) ctx.font = font(Math.max(9, (size * max) / width), weight);
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = base;
  ctx.fillText(words, x, y);
}
export const rgb = ([r, g, b]) => `rgb(${r}, ${g}, ${b})`;

/** Round tick values inside [min, max]: about `count` of them. */
export function ticks(min, max, count = 4) {
  const raw = (max - min || 1) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * power).find((s) => s >= raw * 0.999);
  const values = [];
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step * 1e-9; v += step) values.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return { values, decimals: Math.max(0, -Math.floor(Math.log10(step) + 1e-9)) };
}
/**
 * Axes with grid lines and names. o: { x: [min, max], y: [min, max], xName, yName, lang, box: [left,
 * top, right, bottom] }. Returns { X, Y, left, top, right, bottom } that turn values into pixels.
 */
export function axes(c, o) {
  const { ctx } = c;
  const [boxLeft, boxTop, boxRight, boxBottom] = o.box ?? [0, 0, c.w, c.h];
  ctx.font = font(11);
  const wide = boxRight - boxLeft;
  const xTicks = ticks(...o.x, wide > 300 ? 5 : 3);
  const yTicks = ticks(...o.y, boxBottom - boxTop > 180 ? 5 : 3);
  const labels = yTicks.values.map((v) => fixed(v, o.lang, yTicks.decimals));
  const left = boxLeft + Math.max(...labels.map((s) => ctx.measureText(s).width)) + 12;
  const low = boxBottom - boxTop < 100; // hardly any room: the name of the x axis is left out
  const [right, top, bottom] = [boxRight - 10, boxTop + (low ? 22 : 27), boxBottom - (low ? 18 : 34)];
  const X = (v) => left + ((v - o.x[0]) / (o.x[1] - o.x[0])) * (right - left);
  const Y = (v) => bottom - ((v - o.y[0]) / (o.y[1] - o.y[0])) * (bottom - top);
  o.behind?.({ X, Y, left, top, right, bottom });
  yTicks.values.forEach((v, i) => {
    line(ctx, [[left, Y(v)], [right, Y(v)]], v === 0 ? AXIS : GRID, 1);
    text(ctx, labels[i], left - 5, Y(v), { size: 11, colour: MUTED, align: "right" });
  });
  for (const v of xTicks.values) {
    line(ctx, [[X(v), bottom], [X(v), bottom + 4]], AXIS, 1);
    text(ctx, fixed(v, o.lang, xTicks.decimals), X(v), bottom + 11, { size: 11, colour: MUTED, align: v === o.x[1] ? "right" : "center" });
  }
  line(ctx, [[left, bottom], [right, bottom]], AXIS, 1);
  text(ctx, o.yName, boxLeft + 6, boxTop + 11, { size: 12, weight: 600, max: wide - 12 });
  if (!low) text(ctx, o.xName, right, boxBottom - 9, { size: 11, colour: MUTED, align: "right", max: right - boxLeft - 6 });
  return { X, Y, left, top, right, bottom };
}
