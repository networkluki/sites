// Two small SVG diagrams: the entry path seen from the side (altitude against distance along the
// ground) and a cross-section of the crater drawn to scale. The geometry functions are pure; the
// render functions build SVG with DOM methods (text via textContent, never markup).

const NS = "http://www.w3.org/2000/svg";
const RAD = Math.PI / 180;

/**
 * Points of the entry path, from 100 km altitude (or higher if the breakup is higher) down to the
 * burst or the ground: { top, end, ground (horizontal distance, m), breakup, burst } with
 * altitudes in m. The path is a straight line at the entry angle (curvature and slowing ignored).
 */
export function entryPath(res) {
  const e = res.entry;
  const top = Math.max(100e3, (e.breakupAltitude ?? 0) + 10e3);
  const end = res.airburst ? e.burstAltitude : 0;
  const run = (z) => (top - z) / Math.tan(res.input.angle * RAD);
  return {
    top,
    end,
    length: run(end),
    breakup: e.breakupAltitude === null ? null : { z: e.breakupAltitude, x: run(e.breakupAltitude) },
    burst: res.airburst ? { z: e.burstAltitude, x: run(e.burstAltitude) } : null,
  };
}

/**
 * Crater profiles to scale, as lists of [x, y] in m (x from the centre, y up; ground at 0):
 * the transient crater (a paraboloid bowl) and the final crater (a bowl with a raised rim for a
 * simple crater; a flat floor with sloping walls for a complex one, central peak not modelled).
 */
export function craterProfiles(crater, steps = 40) {
  const R = crater.diameter / 2;
  const Rt = crater.transient / 2;
  const dt = crater.transientDepth;
  const transient = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = -Rt + (2 * Rt * i) / steps;
    transient.push([x, -dt * (1 - (x / Rt) ** 2)]);
  }
  const final = [];
  const rim = crater.rimHeight ?? 0;
  const span = 1.6 * R;
  for (let i = 0; i <= steps * 2; i += 1) {
    const x = -span + (2 * span * i) / (steps * 2);
    const a = Math.abs(x);
    let y;
    if (a >= R) {
      y = rim * (R / a) ** 3; // the ejecta-covered rim thins outwards
    } else if (crater.kind === "simple") {
      y = rim - (crater.depth + rim) * (1 - (a / R) ** 2);
    } else {
      const floor = 0.6 * R;
      y = a <= floor ? -crater.depth : -crater.depth * (1 - (a - floor) / (R - floor));
    }
    final.push([x, y]);
  }
  return { transient, final, span };
}

function svgEl(tag, attrs = {}, text = null) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  if (text !== null) node.textContent = text;
  return node;
}

const pathOf = (pts) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");

/**
 * Draws the entry diagram into `svg` (an <svg> element) `width` CSS pixels wide, so the text
 * keeps its size on small screens. `t` holds the labels: { altitude, distance, breakup, burst,
 * ground, km(m) }.
 */
export function renderEntry(svg, res, t, width = 600) {
  svg.replaceChildren();
  const W = Math.max(260, Math.round(width));
  const H = 260;
  const pad = { l: 76, r: 16, t: 14, b: 40 };
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const p = entryPath(res);
  const xMax = Math.max(p.length * 1.08, 1);
  const X = (x) => pad.l + (x / xMax) * (W - pad.l - pad.r);
  const Y = (z) => pad.t + (1 - z / p.top) * (H - pad.t - pad.b);
  svg.append(svgEl("rect", { x: pad.l, y: pad.t, width: W - pad.l - pad.r, height: H - pad.t - pad.b, class: "d-sky" }));
  svg.append(svgEl("line", { x1: pad.l, y1: Y(0), x2: W - pad.r, y2: Y(0), class: "d-ground" }));
  for (let z = 0; z <= p.top; z += p.top > 150e3 ? 50e3 : 20e3) {
    svg.append(svgEl("line", { x1: pad.l - 4, y1: Y(z), x2: pad.l, y2: Y(z), class: "d-axis" }));
    svg.append(svgEl("text", { x: pad.l - 8, y: Y(z) + 4, class: "d-tick", "text-anchor": "end" }, t.km(z)));
  }
  svg.append(svgEl("text", { x: 14, y: pad.t + (H - pad.t - pad.b) / 2, class: "d-label", transform: `rotate(-90 14 ${pad.t + (H - pad.t - pad.b) / 2})`, "text-anchor": "middle" }, t.altitude));
  svg.append(svgEl("text", { x: pad.l + (W - pad.l - pad.r) / 2, y: H - 10, class: "d-label", "text-anchor": "middle" }, t.distance(t.km(xMax))));
  svg.append(svgEl("line", { x1: X(0), y1: Y(p.top), x2: X(p.length), y2: Y(p.end), class: "d-path" }));
  const mark = (x, z, cls, label, anchor = "start") => {
    svg.append(svgEl("circle", { cx: X(x), cy: Y(z), r: 5, class: cls }));
    // Labels sit beside the point, or above it at ground level so they never cross the ground line.
    const dy = z <= 0 ? -12 : 4;
    svg.append(svgEl("text", { x: X(x) + (anchor === "end" ? -9 : 9), y: Y(z) + dy, class: "d-text", "text-anchor": anchor }, label));
  };
  if (p.breakup) mark(p.breakup.x, p.breakup.z, "d-breakup", t.breakup(t.km(p.breakup.z)), p.breakup.x > xMax * 0.6 ? "end" : "start");
  if (p.burst) mark(p.burst.x, p.burst.z, "d-burst", t.burst(t.km(p.burst.z)), p.burst.x > xMax * 0.6 ? "end" : "start");
  else mark(p.length, 0, "d-impact", t.ground, p.length > xMax * 0.6 ? "end" : "start");
}

/** Draws the crater cross-section to scale (same scale across and down), `width` CSS px wide. */
export function renderCrater(svg, crater, t, width = 600) {
  svg.replaceChildren();
  const W = Math.max(260, Math.round(width));
  const prof = craterProfiles(crater);
  const deepest = Math.max(crater.transientDepth, crater.depth);
  const scale = (W - 20) / (2 * prof.span);
  const H = Math.max(80, Math.ceil(deepest * scale + 60));
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const top = 30;
  const X = (x) => W / 2 + x * scale;
  const Y = (y) => top - y * scale;
  svg.append(svgEl("rect", { x: 0, y: Y(0), width: W, height: H - Y(0), class: "d-rock" }));
  const fin = prof.final.map(([x, y]) => [X(x), Y(y)]);
  svg.append(svgEl("path", { d: `${pathOf(fin)}L${W},0L0,0Z`, class: "d-air" }));
  svg.append(svgEl("path", { d: pathOf(prof.transient.map(([x, y]) => [X(x), Y(y)])), class: "d-transient" }));
  svg.append(svgEl("path", { d: pathOf(fin), class: "d-final" }));
  const bar = niceBar(prof.span);
  svg.append(svgEl("line", { x1: 10, y1: H - 14, x2: 10 + bar * scale, y2: H - 14, class: "d-scale" }));
  svg.append(svgEl("text", { x: 14 + bar * scale, y: H - 10, class: "d-tick" }, t.km(bar)));
}

/** A round scale-bar length (1, 2 or 5 × 10^n m) about a fifth of `span`. */
export function niceBar(span) {
  const raw = (2 * span) / 5;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p;
}
