// Geometry and text for the 24-hour chart. Pure: numbers and strings only;
// app.js turns them into SVG elements with DOM APIs.

import { clockOf, convertTemp, formatPrecip, formatTemp } from "./units.js";

export const CHART = Object.freeze({
  width: 720,
  height: 250,
  left: 46,
  right: 46,
  top: 18,
  bottom: 34,
  barShare: 0.38, // precipitation bars use the lower part of the plot
});

const round2 = (n) => Math.round(n * 100) / 100;

// Extends [min, max] to multiples of a "nice" step with at least `minSpan` between them.
export function niceRange(min, max, minSpan = 4) {
  let lo = Math.min(min, max);
  let hi = Math.max(min, max);
  if (hi - lo < minSpan) {
    const mid = (hi + lo) / 2;
    lo = mid - minSpan / 2;
    hi = mid + minSpan / 2;
  }
  const raw = (hi - lo) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((f) => f * magnitude).find((s) => s >= raw);
  return { lo: Math.floor(lo / step) * step, hi: Math.ceil(hi / step) * step, step };
}

// SVG path "M x y L x y ..." through the points, starting a new segment after
// every null so missing hours show as gaps.
export function linePath(points) {
  let d = "";
  let pen = false;
  for (const p of points) {
    if (p.y === null) {
      pen = false;
      continue;
    }
    d += `${pen ? " L" : d ? " M" : "M"}${round2(p.x)} ${round2(p.y)}`;
    pen = true;
  }
  return d;
}

// Chart width in SVG units for a container of `cssWidth` pixels: one unit per
// pixel on small screens keeps the axis labels readable.
export function chartWidthFor(cssWidth) {
  if (!Number.isFinite(cssWidth) || cssWidth <= 0) return CHART.width;
  return Math.round(Math.min(CHART.width, Math.max(300, cssWidth)));
}

// hours: [{ time, temperature (°C) | null, precipitation (mm) | null, probability | null }]
export function buildChart(hours, tempUnit, { width = CHART.width } = {}) {
  const narrow = width < 500;
  const height = narrow ? 220 : CHART.height;
  const { left, right, top, bottom, barShare } = CHART;
  const tickEvery = narrow ? 6 : 3;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const baseY = top + plotH;
  const n = Math.max(1, hours.length);
  const slot = plotW / n;
  const xAt = (i) => left + slot * (i + 0.5);

  const temps = hours.map((h) => (h.temperature === null ? null : convertTemp(h.temperature, tempUnit)));
  const known = temps.filter((t) => t !== null);
  const range = known.length ? niceRange(Math.min(...known), Math.max(...known), tempUnit === "f" ? 8 : 4) : { lo: 0, hi: 1, step: 1 };
  const yAt = (t) => top + ((range.hi - t) / (range.hi - range.lo)) * plotH;
  const points = temps.map((t, i) => ({ x: xAt(i), y: t === null ? null : yAt(t), value: t }));

  const precip = hours.map((h) => h.precipitation ?? 0);
  const precipMax = Math.max(1, ...precip);
  const barMaxH = plotH * barShare;
  const barW = Math.max(2, slot * 0.6);
  const bars = hours.map((h, i) => {
    const value = h.precipitation ?? 0;
    const barH = (value / precipMax) * barMaxH;
    return { x: round2(xAt(i) - barW / 2), y: round2(baseY - barH), width: round2(barW), height: round2(barH), value };
  });

  const yTicks = [];
  for (let t = range.lo; t <= range.hi + 1e-9; t += range.step) yTicks.push({ y: round2(yAt(t)), label: `${round2(t)}°` });

  const xTicks = [];
  hours.forEach((h, i) => {
    if (i % tickEvery === 0) xTicks.push({ x: round2(xAt(i)), label: clockOf(h.time) });
  });

  return {
    width,
    height,
    plot: { left, top, right: width - right, bottom: baseY },
    path: linePath(points),
    points: points.map((p) => ({ ...p, x: round2(p.x), y: p.y === null ? null : round2(p.y) })),
    bars,
    yTicks,
    xTicks,
    precipMax,
    range,
  };
}

// Plain-language summary of the next hours for screen readers and everyone else.
export function summarize(hours, tempUnit) {
  if (!hours.length) return "No hourly forecast is available.";
  const temps = hours.map((h, i) => ({ t: h.temperature, i })).filter((x) => x.t !== null);
  const parts = [];
  if (temps.length) {
    const low = temps.reduce((a, b) => (b.t < a.t ? b : a));
    const high = temps.reduce((a, b) => (b.t > a.t ? b : a));
    parts.push(
      `Over the next ${hours.length} hours the temperature ranges from ${formatTemp(low.t, tempUnit)} at ${clockOf(hours[low.i].time)} to ${formatTemp(high.t, tempUnit)} at ${clockOf(hours[high.i].time)}.`,
    );
  } else {
    parts.push("Temperatures are not available.");
  }
  const total = hours.reduce((sum, h) => sum + (h.precipitation ?? 0), 0);
  const wettest = hours.reduce((best, h, i) => ((h.precipitation ?? 0) > (hours[best].precipitation ?? 0) ? i : best), 0);
  const likely = hours.reduce((best, h, i) => ((h.probability ?? -1) > (hours[best].probability ?? -1) ? i : best), 0);
  if (total >= 0.05) {
    parts.push(`Precipitation totals ${formatPrecip(total)}, heaviest at ${clockOf(hours[wettest].time)} (${formatPrecip(hours[wettest].precipitation)}).`);
  } else {
    parts.push("No measurable precipitation is expected.");
  }
  if (hours[likely].probability !== null && hours[likely].probability > 0) {
    parts.push(`The highest chance of precipitation is ${hours[likely].probability}% at ${clockOf(hours[likely].time)}.`);
  }
  return parts.join(" ");
}
