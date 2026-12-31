// Line charts as SVG. Every line also has a dash of its own, so that colour is not needed to tell them apart.
import { svg } from "./dom.js?v=20e3c90364";

const [W, H] = [420, 190];
const pad = { l: 58, r: 10, t: 14, b: 26 };
export const chart = (id) => svg("svg", { id, viewBox: `0 0 ${W} ${H}`, role: "img", class: "chart" });
const nice = (v) => {
  const unit = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 3, 5, 10].map((k) => k * unit).find((k) => k >= v * 0.999) ?? v;
};
function frame(el, label, top, words) {
  el.setAttribute("aria-label", label);
  el.replaceChildren();
  const y = (v) => pad.t + (1 - Math.min(1, v / top)) * (H - pad.t - pad.b);
  for (const v of [0, top / 2, top]) el.append(svg("line", { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), class: "grid" }), svg("text", { x: pad.l - 6, y: y(v) + 4, "text-anchor": "end" }, words(v)));
  return y;
}
/** rows: [[…values], …] oldest first, one value per name; null leaves a gap. */
export function drawTime(el, rows, names, least, label, words, foot) {
  const top = nice(Math.max(least, ...rows.flat().filter((v) => v !== null)));
  const y = frame(el, label, top, words);
  const x = (i) => pad.l + (i / 119) * (W - pad.l - pad.r);
  names.forEach((name, k) => {
    let part = [];
    const flush = () => {
      if (part.length > 1) el.append(svg("polyline", { points: part.join(" "), class: name }));
      part = [];
    };
    rows.forEach((r, i) => (r[k] === null ? flush() : part.push(`${x(i).toFixed(1)},${y(r[k]).toFixed(1)}`)));
    flush();
  });
  el.append(svg("text", { x: W - pad.r, y: H - 8, "text-anchor": "end" }, foot));
}
/** The bend: answer time against how much of the servers is used. */
export function drawBend(el, mean, job, now, label, words) {
  const top = nice(job * 10);
  const y = frame(el, label, top, words);
  const x = (r) => pad.l + (Math.min(1.3, r) / 1.3) * (W - pad.l - pad.r);
  const points = [];
  for (let r = 0; r < 1; r += 0.01) {
    const v = mean(r);
    points.push(`${x(r).toFixed(1)},${y(v).toFixed(1)}`);
    if (v > top) break;
  }
  el.append(svg("line", { x1: x(1), x2: x(1), y1: pad.t, y2: H - pad.b, class: "wall" }), svg("polyline", { points: points.join(" "), class: "theory" }));
  for (const r of [0, 0.5, 1]) el.append(svg("text", { x: x(r), y: H - 8, "text-anchor": "middle" }, `${r * 100} %`));
  if (now[1] !== null) el.append(svg("circle", { cx: x(now[0]), cy: y(now[1]), r: 7, class: "now" }));
}
