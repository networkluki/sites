// Pure chart maths and data validation for the report's SVG charts. No DOM access, so it
// can be unit-tested in Node. charts.js turns the layouts computed here into SVG.

/** Round a step up to 1, 2, 2.5 or 5 times a power of ten. */
export function niceStep(rough) {
  if (!(rough > 0) || !Number.isFinite(rough)) return 1;
  const power = 10 ** Math.floor(Math.log10(rough));
  const fraction = rough / power;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return nice * power;
}

/**
 * Ticks from 0 to a "nice" maximum that is at least `max`, with about `count` intervals.
 * Bars always start at zero, so the domain minimum is fixed at 0.
 */
export function niceTicks(max, count = 5) {
  const top = Number.isFinite(max) && max > 0 ? max : 1;
  const step = niceStep(top / Math.max(1, count));
  const end = Math.ceil(top / step - 1e-9) * step;
  const ticks = [];
  for (let i = 0; i * step <= end + step * 1e-9; i += 1) ticks.push(Number((i * step).toFixed(10)));
  return { ticks, max: ticks[ticks.length - 1], step };
}

/** Linear scale mapping [d0, d1] to [r0, r1]. */
export function linearScale([d0, d1], [r0, r1]) {
  const span = d1 - d0;
  if (!Number.isFinite(span) || span === 0) throw new Error("linearScale: empty domain");
  const scale = (value) => r0 + ((value - d0) / span) * (r1 - r0);
  scale.invert = (pos) => d0 + ((pos - r0) / (r1 - r0)) * span;
  return scale;
}

/**
 * Band scale: splits [r0, r1] into one band per category with padding between bands.
 * Returns { bandwidth, start(index), center(index) }.
 */
export function bandScale(count, [r0, r1], padding = 0.3) {
  if (!Number.isInteger(count) || count < 1) throw new Error("bandScale: need at least one band");
  // Inner padding `padding` between bands and half of it at each end: every band owns
  // an equal step of the range.
  const step = (r1 - r0) / count;
  const bandwidth = step * (1 - padding);
  const offset = r0 + step * (padding / 2);
  return {
    step,
    bandwidth,
    start: (i) => offset + i * step,
    center: (i) => offset + i * step + bandwidth / 2,
  };
}

export const MAX_BAR = 24; // px, bars never fill the whole band

/**
 * Compute bar rectangles for a grouped bar chart.
 * chart: { orientation: "vertical" | "horizontal", series: [{ key }], points: [{ label, values }] }
 * box:   { x, y, width, height } of the plot area.
 * Returns { ticks, valueScale, bars: [{ point, series, value, x, y, width, height }] }.
 */
export function layoutBars(chart, box, { gap = 2, tickCount = 5 } = {}) {
  const vertical = chart.orientation !== "horizontal";
  const keys = chart.series.map((s) => s.key);
  const maxValue = Math.max(...chart.points.flatMap((p) => keys.map((k) => p.values[k])));
  const { ticks, max } = niceTicks(maxValue, tickCount);
  const valueScale = vertical ? linearScale([0, max], [box.y + box.height, box.y]) : linearScale([0, max], [box.x, box.x + box.width]);
  const bands = vertical ? bandScale(chart.points.length, [box.x, box.x + box.width]) : bandScale(chart.points.length, [box.y, box.y + box.height]);
  const thickness = Math.max(2, Math.min(MAX_BAR, (bands.bandwidth - gap * (keys.length - 1)) / keys.length));
  const groupSize = thickness * keys.length + gap * (keys.length - 1);
  const bars = [];
  chart.points.forEach((point, i) => {
    const groupStart = bands.center(i) - groupSize / 2;
    keys.forEach((key, j) => {
      const value = point.values[key];
      const along = groupStart + j * (thickness + gap);
      if (vertical) {
        const top = valueScale(value);
        bars.push({ point: i, series: j, value, x: along, y: top, width: thickness, height: box.y + box.height - top });
      } else {
        const end = valueScale(value);
        bars.push({ point: i, series: j, value, x: box.x, y: along, width: end - box.x, height: thickness });
      }
    });
  });
  return { ticks, max, valueScale, bands, thickness, bars };
}

/**
 * SVG path for a bar with a rounded data end (radius r) and a square baseline end.
 * `end` is "top" for columns and "right" for horizontal bars.
 */
export function barPath({ x, y, width, height }, end = "top", radius = 4) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  const f = (n) => Number(n.toFixed(2));
  if (end === "right") {
    return `M${f(x)},${f(y)}H${f(x + width - r)}A${r},${r} 0 0 1 ${f(x + width)},${f(y + r)}V${f(y + height - r)}A${r},${r} 0 0 1 ${f(x + width - r)},${f(y + height)}H${f(x)}Z`;
  }
  return `M${f(x)},${f(y + height)}V${f(y + r)}A${r},${r} 0 0 1 ${f(x + r)},${f(y)}H${f(x + width - r)}A${r},${r} 0 0 1 ${f(x + width)},${f(y + r)}V${f(y + height)}Z`;
}

export function formatValue(value, format) {
  const n = Number(value);
  if (format === "percent") return `${n}%`;
  if (format === "usd-billions") return `$${n.toFixed(1)} bn`;
  return n.toLocaleString("en-US");
}

export function formatTick(value, format) {
  if (format === "percent") return `${value}%`;
  if (format === "usd-billions") return `$${value}`;
  return value.toLocaleString("en-US");
}

// --- data validation -----------------------------------------------------------------

const ID_RE = /^[a-z0-9-]{1,40}$/;
const FORMATS = new Set(["number", "percent", "usd-billions"]);

export function isHttpsUrl(value) {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && Boolean(url.hostname);
  } catch {
    return false;
  }
}

/**
 * Check the report's data module. Returns a list of problems (empty when valid):
 * every value must be a finite, non-negative number with an https source URL that is
 * also listed in the references.
 */
export function validateReportData(data) {
  const problems = [];
  if (!data || typeof data !== "object") return ["data is not an object"];
  const sources = Array.isArray(data.sources) ? data.sources : [];
  if (!sources.length) problems.push("no sources");
  const known = new Set();
  for (const [i, s] of sources.entries()) {
    if (!s || !ID_RE.test(s.id || "")) problems.push(`sources[${i}] has no valid id`);
    if (!isHttpsUrl(s?.url)) problems.push(`sources[${i}] has no https url`);
    if (typeof s?.title !== "string" || !s.title) problems.push(`sources[${i}] has no title`);
    known.add(s?.url);
  }
  const charts = Array.isArray(data.charts) ? data.charts : [];
  if (!charts.length) problems.push("no charts");
  for (const chart of charts) {
    const where = `chart ${chart?.id}`;
    if (!ID_RE.test(chart?.id || "")) problems.push(`${where}: invalid id`);
    if (!FORMATS.has(chart?.format)) problems.push(`${where}: unknown format`);
    if (!["vertical", "horizontal"].includes(chart?.orientation)) problems.push(`${where}: unknown orientation`);
    const series = Array.isArray(chart?.series) ? chart.series : [];
    if (!series.length || series.length > 3) problems.push(`${where}: needs 1-3 series`);
    const points = Array.isArray(chart?.points) ? chart.points : [];
    if (!points.length) problems.push(`${where}: no points`);
    for (const point of points) {
      for (const s of series) {
        const value = point?.values?.[s.key];
        const source = point?.sources?.[s.key];
        const label = `${where} / ${point?.label} / ${s.key}`;
        if (typeof value !== "number" || !Number.isFinite(value) || value < 0) problems.push(`${label}: value is not a non-negative number`);
        if (!isHttpsUrl(source)) problems.push(`${label}: no https source URL`);
        else if (!known.has(source)) problems.push(`${label}: source ${source} is not in the references`);
      }
    }
  }
  return problems;
}
