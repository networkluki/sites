// A small live line chart on a canvas: one axis, thin lines, names at the right-hand ends. The
// numbers behind it are also in a table on the page. Drawing only.
import { fixed, reading } from "./format.js?v=37965fda08";

/** Round tick values that cover [min, max]: about three of them. */
export function ticks(min, max) {
  const span = max - min || 1;
  const raw = span / 3;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * power).find((s) => s >= raw * 0.999) ?? 10 * power;
  const out = [];
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return { values: out, step };
}
/** The range of the vertical axis: from zero when nothing is negative, with a little air. */
export function range(samples, keys) {
  let min = Infinity;
  let max = -Infinity;
  for (const s of samples) for (const key of keys) if (s[key] !== null && s[key] !== undefined) {
    min = Math.min(min, s[key]);
    max = Math.max(max, s[key]);
  }
  if (!(max >= min)) return { min: 0, max: 1 };
  if (min >= 0) min = 0;
  if (max <= 0) max = 0;
  if (max - min < 1e-6) max = min + 1;
  return { min: min < 0 ? min - (max - min) * 0.05 : 0, max: max + (max - min) * 0.08 };
}

/** o: { series: [{ key, name, colour, width }], marks, title, colours: { ink, muted, grid, axis, surface }, seconds, lang, hover } — hover: the pointer's x in CSS px, or null */
export function drawChart(ctx, w, h, samples, o) {
  ctx.clearRect(0, 0, w, h);
  const font = '12px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.font = font;
  ctx.textBaseline = "middle";
  const { min, max } = range(samples, o.series.map((s) => s.key));
  const { values, step } = ticks(min, max);
  const decimals = Math.max(0, Math.min(3, -Math.floor(Math.log10(step) + 1e-9)));
  const texts = values.map((v) => (Math.abs(max) >= 1e6 || Math.abs(min) >= 1e6 ? v.toExponential(0).replace("e+", "e").replace("-", "−") : fixed(v, o.lang, decimals)));
  const left = Math.max(...texts.map((t) => ctx.measureText(t).width), 10) + 8;
  const names = o.series.length > 1 ? Math.max(...o.series.map((s) => ctx.measureText(s.name).width)) + 10 : 6;
  const right = w - names;
  const top = 8;
  const bottom = h - 18;
  const last = samples[samples.length - 1]?.t ?? 0;
  const from = Math.max(0, last - o.seconds);
  const X = (t) => left + ((t - from) / Math.max(5, Math.min(o.seconds, Math.max(last, 5)))) * (right - left);
  const Y = (v) => bottom - ((v - min) / (max - min)) * (bottom - top);
  ctx.lineWidth = 1;
  values.forEach((v, i) => {
    ctx.strokeStyle = v === 0 ? o.colours.axis : o.colours.grid;
    ctx.beginPath();
    ctx.moveTo(left, Math.round(Y(v)) + 0.5);
    ctx.lineTo(right, Math.round(Y(v)) + 0.5);
    ctx.stroke();
    ctx.fillStyle = o.colours.muted;
    ctx.textAlign = "right";
    ctx.fillText(texts[i], left - 5, Y(v));
  });
  ctx.textAlign = "left";
  ctx.fillText(`${fixed(from, o.lang, 0)} s`, left, h - 8);
  ctx.textAlign = "right";
  if (last - from > 2) ctx.fillText(`${fixed(last, o.lang, 0)} s`, Math.min(right, X(last) + 12), h - 8);
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = o.colours.muted;
  for (const mark of o.marks) {
    if (mark < from || mark > last) continue;
    ctx.beginPath();
    ctx.moveTo(X(mark), top);
    ctx.lineTo(X(mark), bottom);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  const ends = [];
  for (const s of o.series) {
    ctx.beginPath();
    let pen = false;
    let y = null;
    for (const p of samples) {
      if (p.t < from || p[s.key] === null) {
        pen = false;
        continue;
      }
      y = Y(p[s.key]);
      if (pen) ctx.lineTo(X(p.t), y);
      else ctx.moveTo(X(p.t), y);
      pen = true;
    }
    ctx.strokeStyle = s.colour;
    ctx.lineWidth = s.width ?? 2;
    ctx.lineJoin = "round";
    ctx.stroke();
    if (y !== null) {
      ctx.beginPath();
      ctx.arc(X(last), y, 4, 0, 2 * Math.PI);
      ctx.fillStyle = s.colour;
      ctx.fill();
      ends.push({ y, name: s.name });
    }
  }
  if (o.series.length > 1) {
    // The names at the ends, pushed apart so that they do not cover each other.
    ends.sort((a, b) => a.y - b.y);
    const gap = 14;
    ends.forEach((e, i) => {
      e.at = Math.max(e.y, i ? ends[i - 1].at + gap : top + 4);
    });
    const over = ends.length ? ends[ends.length - 1].at - (bottom + 4) : 0;
    if (over > 0) {
      ends[ends.length - 1].at -= over;
      for (let i = ends.length - 2; i >= 0; i -= 1) ends[i].at = Math.min(ends[i].at, ends[i + 1].at - gap);
    }
    ctx.textAlign = "left";
    ctx.fillStyle = o.colours.ink;
    const x = Math.min(right, X(last)) + 8;
    for (const e of ends) ctx.fillText(e.name, x, e.at);
  }
  if (o.hover === null || o.hover === undefined || samples.length < 2) return;
  // Crosshair: the values at the moment under the pointer.
  const shown = samples.filter((p) => p.t >= from);
  let at = shown[0];
  for (const p of shown) if (Math.abs(X(p.t) - o.hover) < Math.abs(X(at.t) - o.hover)) at = p;
  const x = X(at.t);
  ctx.fillStyle = o.colours.muted;
  ctx.fillRect(Math.round(x), top, 1, bottom - top);
  const rows = [`${fixed(at.t, o.lang, 1)} s`, ...o.series.map((s) => `${s.name}: ${at[s.key] === null ? "–" : reading(at[s.key], o.lang)}`)];
  const boxW = Math.max(...rows.map((text) => ctx.measureText(text).width)) + 26;
  const boxH = rows.length * 16 + 8;
  const bx = x + 10 + boxW < w ? x + 10 : Math.max(0, x - 10 - boxW);
  ctx.fillStyle = o.colours.surface;
  ctx.fillRect(bx, top, boxW, boxH);
  ctx.strokeStyle = o.colours.axis;
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 0.5, top + 0.5, boxW - 1, boxH - 1);
  ctx.textAlign = "left";
  rows.forEach((text, i) => {
    const y = top + 12 + i * 16;
    if (i) {
      ctx.fillStyle = o.series[i - 1].colour;
      ctx.fillRect(bx + 6, y - 1.5, 10, 3);
    }
    ctx.fillStyle = o.colours.ink;
    ctx.fillText(text, bx + (i ? 20 : 6), y);
  });
}
