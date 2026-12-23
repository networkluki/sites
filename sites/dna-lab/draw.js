// Drawing helpers. The pictures keep the same dark background in light and dark mode, so the colours
// here are fixed. c is { ctx, w, h } in CSS pixels. Colour never stands alone: there is always a letter,
// a pattern or a word with it.
import { fixed } from "./format.js?v=a922cbabc8";

export const INK = "#f1f2fa";
export const MUTED = "#a9afc2";
export const GRID = "#2a3150";
export const AXIS = "#5a648c";
export const BACK = "#0b1022";
export const DARK = "#0b1022";
export const SERIES = Object.freeze(["#5aa9ff", "#ff9d5c", "#3fd6b0", "#c79bff", "#ffd76b"]);
export const BASE_COLOURS = Object.freeze({ A: "#7fe0a3", C: "#7db8ff", G: "#ffd76b", T: "#ff9e9e", U: "#d9a8ff" });
export const GROUP_COLOURS = Object.freeze({ nonpolar: "#ffd08a", polar: "#8fe3d0", positive: "#9cc2ff", negative: "#ffa6b5" });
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
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}
export function box(ctx, x, y, w, h, fill, { stroke = null, width = 1.5, r = 4, dash = [] } = {}) {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.min(r, Math.max(0, w) / 2, Math.max(0, h) / 2));
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.setLineDash(dash);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.setLineDash([]);
  }
}
/** Text that is made smaller, down to 9 px, rather than wider than `max`. With `inside`, centred text is moved to fit in a picture that wide. */
export function text(ctx, words, x, y, { size = 12, weight = 400, colour = INK, align = "left", base = "middle", max = Infinity, inside = 0 } = {}) {
  ctx.font = font(size, weight);
  const width = ctx.measureText(words).width;
  if (width > max) ctx.font = font(Math.max(9, (size * max) / width), weight);
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = base;
  const half = inside && align === "center" ? ctx.measureText(words).width / 2 + 6 : 0;
  ctx.fillText(words, half ? Math.max(half, Math.min(inside - half, x)) : x, y);
}
/** One letter of DNA or RNA in its box. Introns (small letters) are hollow. */
export function letter(ctx, base, x, y, size, { up = true, alpha = 1 } = {}) {
  const big = base.toUpperCase();
  const colour = BASE_COLOURS[big] ?? MUTED;
  ctx.globalAlpha = alpha;
  const hollow = base !== big;
  box(ctx, x - size / 2 + 0.75, y - size * 0.6, size - 1.5, size * 1.2, hollow ? null : colour, { stroke: hollow ? colour : null, width: 1, r: size * 0.25, dash: hollow ? [2, 2] : [] });
  if (size >= 9) text(ctx, base, x, y + 0.5, { size: size * 0.86, weight: 700, colour: hollow ? colour : DARK, align: "center" });
  else if (up) line(ctx, [[x, y - size * 0.3], [x, y + size * 0.3]], DARK, 1);
  ctx.globalAlpha = 1;
}
/** Slanted lines over a box, so that a part can be told apart without its colour. */
export function hatch(ctx, x, y, w, h, colour, gap = 6) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let at = -h; at < w; at += gap) {
    ctx.moveTo(x + at, y + h);
    ctx.lineTo(x + at + h, y);
  }
  ctx.stroke();
  ctx.restore();
}
/** Round tick values inside [min, max]: about `count` of them. */
export function ticks(min, max, count = 4) {
  const raw = (max - min || 1) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * power).find((s) => s >= raw * 0.999);
  const values = [];
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step * 1e-9; v += step) values.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return { values, decimals: Math.max(0, -Math.floor(Math.log10(step) + 1e-9)) };
}
/** Axes. o: { x: [min, max], y: [min, max], xName, yName, lang, yLabel, xTicks }. Returns { X, Y, left, top, right, bottom }. */
export function axes(c, o) {
  const { ctx } = c;
  ctx.font = font(11);
  const yTicks = o.yTicks ?? ticks(...o.y, c.h > 180 ? 5 : 3);
  const labels = yTicks.values.map((v) => o.yLabel?.(v) ?? fixed(v, o.lang, yTicks.decimals));
  const left = Math.max(...labels.map((s) => ctx.measureText(s).width)) + 12;
  const [right, top, bottom] = [c.w - 10, 26, c.h - 32];
  const X = (v) => left + ((v - o.x[0]) / (o.x[1] - o.x[0])) * (right - left);
  const Y = (v) => bottom - ((v - o.y[0]) / (o.y[1] - o.y[0])) * (bottom - top);
  yTicks.values.forEach((v, i) => {
    line(ctx, [[left, Y(v)], [right, Y(v)]], v === 0 ? AXIS : GRID, 1);
    text(ctx, labels[i], left - 5, Y(v), { size: 11, colour: MUTED, align: "right" });
  });
  const xTicks = o.xTicks ?? ticks(...o.x, c.w > 300 ? 6 : 4);
  for (const v of xTicks.values) text(ctx, fixed(v, o.lang, xTicks.decimals), X(v), bottom + 10, { size: 11, colour: MUTED, align: "center" });
  line(ctx, [[left, bottom], [right, bottom]], AXIS, 1);
  text(ctx, o.yName, 6, 11, { size: 12, weight: 600, max: c.w - 12 });
  text(ctx, o.xName, right, c.h - 8, { size: 11, colour: MUTED, align: "right", max: c.w - 12 });
  return { X, Y, left, top, right, bottom };
}
export const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
