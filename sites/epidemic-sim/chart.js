// A line chart on a canvas: one axis, thin lines, names at the right-hand ends with a piece of the
// line (or the symbol of the state) in front of each, so that colour is never the only difference.
// The numbers behind it are also in a table on the page. Drawing only.
import { group } from "./render.js?v=337c859c29";
import { fixed, short } from "./format.js?v=337c859c29";

/** Round tick values that cover [0, max]: about `count` of them. */
export function ticks(max, count = 3) {
  const top = max > 0 && Number.isFinite(max) ? max : 1;
  const raw = top / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * power).find((s) => s >= raw * 0.999) ?? 10 * power;
  const out = [];
  for (let v = 0; v <= top * 1.0001; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

const KEY = 22; // room for the sample in front of a name
/** A piece of a series' line, or the symbol of its state, at (x, y). */
function sample(ctx, s, x, y) {
  if (s.state) return group(ctx, s.state, [0], [x + 8], [y], 4, { [s.state]: s.colour });
  ctx.strokeStyle = s.colour;
  ctx.lineWidth = s.width ?? 2;
  ctx.setLineDash(s.dash ?? []);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 17, y);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** o: { series: [{ key, name, colour, dash: [6, 4], width, state }], marks, colours, lang, unit, day, minDays, max, hover } */
export function drawChart(ctx, w, h, samples, o) {
  ctx.clearRect(0, 0, w, h);
  ctx.font = '12px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.textBaseline = "middle";
  let max = o.max ?? 0;
  if (!o.max) for (const p of samples) for (const s of o.series) if (Number.isFinite(p[s.key])) max = Math.max(max, p[s.key]);
  max = Math.max(max * 1.05, o.max ? 0 : 5);
  const values = ticks(max);
  const text = (v) => `${short(v, o.lang, 1)}${o.unit ?? ""}`;
  const left = Math.max(...values.map((v) => ctx.measureText(text(v)).width)) + 8;
  const names = Math.max(...o.series.map((s) => ctx.measureText(s.name).width)) + 8 + KEY;
  const right = Math.max(left + 40, w - names);
  const top = 8;
  const bottom = h - 18;
  const last = samples[samples.length - 1]?.t ?? 0;
  const span = Math.max(o.minDays ?? 20, last);
  const X = (t) => left + (t / span) * (right - left);
  const Y = (v) => bottom - (v / max) * (bottom - top);
  ctx.lineWidth = 1;
  for (const v of values) {
    ctx.strokeStyle = v === 0 ? o.colours.axis : o.colours.grid;
    ctx.beginPath();
    ctx.moveTo(left, Math.round(Y(v)) + 0.5);
    ctx.lineTo(right, Math.round(Y(v)) + 0.5);
    ctx.stroke();
    ctx.fillStyle = o.colours.muted;
    ctx.textAlign = "right";
    ctx.fillText(text(v), left - 5, Y(v));
  }
  ctx.textAlign = "center";
  const days = ticks(span, Math.max(2, Math.min(6, Math.floor((right - left) / 70))));
  for (const d of days) ctx.fillText(d === 0 ? `${o.day} 0` : fixed(d, o.lang, 0), Math.max(X(d), d === 0 ? left + 12 : 0), h - 8);
  ctx.setLineDash([2, 4]);
  ctx.strokeStyle = o.colours.muted;
  for (const mark of o.marks ?? []) {
    ctx.beginPath();
    ctx.moveTo(X(mark), top);
    ctx.lineTo(X(mark), bottom);
    ctx.stroke();
  }
  const ends = [];
  for (const s of o.series) {
    ctx.beginPath();
    ctx.setLineDash(s.dash ?? []);
    let y = null;
    let x = left;
    for (const p of samples) {
      if (!Number.isFinite(p[s.key])) continue;
      const next = Y(p[s.key]);
      if (y === null) ctx.moveTo(X(p.t), next);
      else ctx.lineTo(X(p.t), next);
      y = next;
      x = X(p.t);
    }
    ctx.strokeStyle = s.colour;
    ctx.lineWidth = s.width ?? 2;
    ctx.lineJoin = "round";
    ctx.stroke();
    if (y !== null) ends.push({ x, y, s });
  }
  ctx.setLineDash([]);
  // The names at the ends, pushed apart so that they do not cover each other.
  ends.sort((a, b) => a.y - b.y);
  const gap = 14;
  ends.forEach((e, i) => (e.at = Math.max(e.y, i ? ends[i - 1].at + gap : top + 4)));
  const over = ends.length ? ends[ends.length - 1].at - (bottom - 2) : 0;
  if (over > 0) {
    ends[ends.length - 1].at -= over;
    for (let i = ends.length - 2; i >= 0; i -= 1) ends[i].at = Math.min(ends[i].at, ends[i + 1].at - gap);
  }
  ctx.textAlign = "left";
  const x0 = Math.min(right, X(last)) + 8;
  for (const { x, y, s, at } of ends) {
    if (!s.state) {
      ctx.fillStyle = s.colour;
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, 2 * Math.PI);
      ctx.fill();
    }
    sample(ctx, s, x0, at);
    ctx.fillStyle = o.colours.ink;
    ctx.fillText(s.name, x0 + KEY, at);
  }
  if (o.hover === null || o.hover === undefined || samples.length < 2) return;
  // Crosshair: the values on the day under the pointer.
  let at = samples[0];
  for (const p of samples) if (Math.abs(X(p.t) - o.hover) < Math.abs(X(at.t) - o.hover)) at = p;
  const x = X(at.t);
  ctx.fillStyle = o.colours.muted;
  ctx.fillRect(Math.round(x), top, 1, bottom - top);
  const rows = [`${o.day} ${short(at.t, o.lang, 1)}`, ...o.series.map((s) => `${s.name}: ${Number.isFinite(at[s.key]) ? text(at[s.key]) : "–"}`)];
  const boxW = Math.max(...rows.map((r) => ctx.measureText(r).width)) + KEY + 14;
  const boxH = rows.length * 16 + 8;
  const bx = x + 10 + boxW < w ? x + 10 : Math.max(0, x - 10 - boxW);
  ctx.fillStyle = o.colours.surface;
  ctx.fillRect(bx, top, boxW, boxH);
  ctx.strokeStyle = o.colours.axis;
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 0.5, top + 0.5, boxW - 1, boxH - 1);
  rows.forEach((r, i) => {
    const y = top + 12 + i * 16;
    if (i) sample(ctx, o.series[i - 1], bx + 6, y);
    ctx.fillStyle = o.colours.ink;
    ctx.fillText(r, bx + (i ? 6 + KEY : 6), y);
  });
}
