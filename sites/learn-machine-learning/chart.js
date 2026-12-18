// Charts drawn as SVG by this page's own code (no library). A plot is rebuilt at the pixel width
// of its container, so text stays readable on phones and nothing scrolls sideways. Classes are
// told apart by shape as well as colour.
import { h } from "./ui.js?v=e2ef7af342";

const SVG = "http://www.w3.org/2000/svg";

export function s(name, attrs = {}, text) {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attrs)) if (value !== null && value !== undefined) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}

/** About `count` round tick values covering [min, max]. */
export function niceTicks(min, max, count = 5) {
  if (!Number.isFinite(min) || !Number.isFinite(max) || !(max > min)) return [];
  const raw = (max - min) / Math.max(1, count);
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((v) => v >= raw) ?? 10 * power;
  const out = [];
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step * 1e-9 && out.length < 50; v += step) {
    out.push(Math.abs(v) < step * 1e-9 ? 0 : Number(v.toPrecision(12)));
  }
  return out;
}

export const SHAPES = Object.freeze(["circle", "square", "triangle", "diamond", "plus", "down"]);

/** One mark: a shape centred on (x, y) in pixels. */
export function mark(shape, x, y, r, cls) {
  const f = (v) => v.toFixed(1);
  if (shape === "circle") return s("circle", { cx: f(x), cy: f(y), r: f(r), class: cls });
  if (shape === "square") return s("rect", { x: f(x - r * 0.9), y: f(y - r * 0.9), width: f(r * 1.8), height: f(r * 1.8), class: cls });
  let d;
  if (shape === "triangle") d = `M${f(x)} ${f(y - r * 1.2)}L${f(x + r * 1.1)} ${f(y + r * 0.9)}L${f(x - r * 1.1)} ${f(y + r * 0.9)}Z`;
  else if (shape === "down") d = `M${f(x)} ${f(y + r * 1.2)}L${f(x + r * 1.1)} ${f(y - r * 0.9)}L${f(x - r * 1.1)} ${f(y - r * 0.9)}Z`;
  else if (shape === "diamond") d = `M${f(x)} ${f(y - r * 1.3)}L${f(x + r * 1.3)} ${f(y)}L${f(x)} ${f(y + r * 1.3)}L${f(x - r * 1.3)} ${f(y)}Z`;
  else if (shape === "cross") {
    const a = r * 1.1;
    return s("path", { d: `M${f(x - a)} ${f(y - a)}L${f(x + a)} ${f(y + a)}M${f(x + a)} ${f(y - a)}L${f(x - a)} ${f(y + a)}`, class: cls });
  } else {
    const a = r * 1.3;
    const b = r * 0.45;
    d = `M${f(x - b)} ${f(y - a)}H${f(x + b)}V${f(y - b)}H${f(x + a)}V${f(y + b)}H${f(x + b)}V${f(y + a)}H${f(x - b)}V${f(y + b)}H${f(x - a)}V${f(y - b)}H${f(x - b)}Z`;
  }
  return s("path", { d, class: cls });
}

/**
 * Builds an empty plot of the given pixel width: axes, ticks and labels. Returns the svg, the
 * scale functions sx/sy (data → pixels), their inverses, and a `layer` to draw into.
 * equal: true makes one data unit the same length on both axes (needed when distances matter).
 */
export function createPlot({ width, aspect = 0.72, x, y, xLabel = "", yLabel = "", label, equal = false, format = String, maxHeight = 420, xTicks, yTicks, clipId }) {
  const w = Math.max(240, Math.min(720, Math.round(width)));
  const height = Math.round(Math.min(maxHeight, Math.max(180, w * aspect)));
  const m = { left: yLabel ? 58 : 44, right: 14, top: 12, bottom: xLabel ? 46 : 28 };
  const iw = w - m.left - m.right;
  const ih = height - m.top - m.bottom;
  let [x0, x1] = x;
  let [y0, y1] = y;
  if (equal) {
    const unit = Math.max((x1 - x0) / iw, (y1 - y0) / ih);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    [x0, x1] = [cx - (unit * iw) / 2, cx + (unit * iw) / 2];
    [y0, y1] = [cy - (unit * ih) / 2, cy + (unit * ih) / 2];
  }
  const sx = (v) => m.left + ((v - x0) / (x1 - x0)) * iw;
  const sy = (v) => m.top + ih - ((v - y0) / (y1 - y0)) * ih;
  const ix = (px) => x0 + ((px - m.left) / iw) * (x1 - x0);
  const iy = (py) => y0 + ((m.top + ih - py) / ih) * (y1 - y0);

  const svg = s("svg", { viewBox: `0 0 ${w} ${height}`, width: w, height, class: "plot-svg", role: "img", "aria-label": label, focusable: "false" });
  svg.append(s("rect", { x: m.left, y: m.top, width: iw, height: ih, class: "plot-bg" }));
  const id = clipId ?? `clip-${Math.random().toString(36).slice(2, 9)}`;
  const defs = s("defs");
  const clip = s("clipPath", { id });
  clip.append(s("rect", { x: m.left, y: m.top, width: iw, height: ih }));
  defs.append(clip);
  svg.append(defs);
  const back = s("g", { "clip-path": `url(#${id})` });
  const axes = s("g", { class: "axes", "aria-hidden": "true" });
  const layer = s("g", { "clip-path": `url(#${id})` });
  const top = s("g");
  svg.append(back, axes, layer, top);

  const tx = xTicks ?? niceTicks(x0, x1, Math.max(2, Math.floor(iw / 70)));
  const ty = yTicks ?? niceTicks(y0, y1, Math.max(2, Math.floor(ih / 45)));
  for (const v of tx) {
    if (v < x0 - 1e-9 || v > x1 + 1e-9) continue;
    axes.append(s("line", { x1: sx(v), x2: sx(v), y1: m.top, y2: m.top + ih, class: "grid-line" }));
    axes.append(s("text", { x: sx(v), y: m.top + ih + 16, class: "tick", "text-anchor": "middle" }, format(v)));
  }
  for (const v of ty) {
    if (v < y0 - 1e-9 || v > y1 + 1e-9) continue;
    axes.append(s("line", { x1: m.left, x2: m.left + iw, y1: sy(v), y2: sy(v), class: "grid-line" }));
    axes.append(s("text", { x: m.left - 6, y: sy(v) + 4, class: "tick", "text-anchor": "end" }, format(v)));
  }
  axes.append(s("rect", { x: m.left, y: m.top, width: iw, height: ih, class: "plot-frame" }));
  if (xLabel) axes.append(s("text", { x: m.left + iw / 2, y: height - 8, class: "axis-label", "text-anchor": "middle" }, xLabel));
  if (yLabel) axes.append(s("text", { x: 14, y: m.top + ih / 2, class: "axis-label", "text-anchor": "middle", transform: `rotate(-90 14 ${m.top + ih / 2})` }, yLabel));

  return { svg, sx, sy, ix, iy, back, layer, top, x: [x0, x1], y: [y0, y1], box: { left: m.left, top: m.top, width: iw, height: ih }, width: w, height };
}

/** Colours an nx × ny grid of cells by classOf(x, y) (0 or 1): the decision regions. */
export function drawRegions(plot, classOf, nx = 28, ny = 21) {
  const cw = plot.box.width / nx;
  const ch = plot.box.height / ny;
  for (let i = 0; i < nx; i += 1) {
    for (let j = 0; j < ny; j += 1) {
      const px = plot.box.left + (i + 0.5) * cw;
      const py = plot.box.top + (j + 0.5) * ch;
      const cls = classOf(plot.ix(px), plot.iy(py));
      plot.back.append(s("rect", { x: (px - cw / 2).toFixed(1), y: (py - ch / 2).toFixed(1), width: (cw + 0.6).toFixed(1), height: (ch + 0.6).toFixed(1), class: `region r${cls}` }));
    }
  }
}

/** Draws labelled points: class c → shape and colour c; hollow for the test set. */
export function drawPoints(plot, points, labels, { r = 4.2, hollow = false, shapes = SHAPES } = {}) {
  points.forEach((p, i) => {
    const c = labels ? labels[i] : 0;
    plot.layer.append(mark(shapes[c % shapes.length], plot.sx(p[0]), plot.sy(p[1]), r, `pt c${c}${hollow ? " hollow" : ""}`));
  });
}

/** An SVG path through data points; values outside the y range are clamped a little beyond it. */
export function linePath(plot, points) {
  const lo = plot.y[0] - (plot.y[1] - plot.y[0]);
  const hi = plot.y[1] + (plot.y[1] - plot.y[0]);
  return points
    .map(([x, y], i) => `${i ? "L" : "M"}${plot.sx(x).toFixed(1)} ${plot.sy(Math.min(hi, Math.max(lo, y))).toFixed(1)}`)
    .join("");
}

/**
 * A figure with a plot that follows the width of its container, a text summary and a
 * "show the data as a table" toggle. draw(width) must return a plot from createPlot;
 * table() returns { head: [...], rows: [[...], …] }.
 */
export function chartFigure({ title, ui, draw, table, interactive = null }) {
  const host = h("div", { class: "plot" });
  if (interactive) {
    host.tabIndex = 0;
    host.setAttribute("role", "application");
    host.setAttribute("aria-label", interactive.label);
    host.classList.add("plot-interactive");
  }
  const summary = h("p", { class: "chart-summary" });
  const tableHost = h("div", { class: "table-scroll", attrs: { tabindex: "0", role: "region", "aria-label": `${ui.tableFor} ${title}` } });
  const details = h("details", { class: "data-table" }, h("summary", { text: ui.showTable }), tableHost);
  const root = h("figure", { class: "chart" }, h("figcaption", { text: title }), host, summary, table ? details : null);
  let plot = null;
  let lastWidth = 0;

  const fillTable = () => {
    if (!table || !details.open) return;
    const data = table();
    const head = h("tr", {}, data.head.map((text) => h("th", { text, attrs: { scope: "col" } })));
    const body = data.rows.map((row) => h("tr", {}, row.map((text) => h("td", { text: String(text) }))));
    tableHost.replaceChildren(h("table", {}, h("caption", { class: "visually-hidden", text: title }), h("thead", {}, head), h("tbody", {}, body)));
  };
  details.addEventListener("toggle", fillTable);

  const redraw = () => {
    const width = host.clientWidth || 480;
    lastWidth = width;
    plot = draw(width);
    if (interactive) plot.svg.setAttribute("aria-hidden", "true");
    host.replaceChildren(plot.svg);
    fillTable();
  };
  let observer = null;
  if (typeof ResizeObserver === "function") {
    observer = new ResizeObserver(() => {
      if (host.clientWidth && Math.abs(host.clientWidth - lastWidth) >= 1) redraw();
    });
    observer.observe(host);
  }
  return {
    root,
    host,
    summary,
    redraw,
    get plot() {
      return plot;
    },
    destroy() {
      observer?.disconnect();
    },
  };
}
