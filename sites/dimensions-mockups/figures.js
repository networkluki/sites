// Small SVG wireframes of n-cubes and the Flatland slices for the mockups. The geometry
// part (figureSegments) is pure; buildFigure turns it into SVG elements.

const SVG_NS = "http://www.w3.org/2000/svg";

function cube(n) {
  const vertices = [];
  for (let i = 0; i < 2 ** n; i += 1) {
    vertices.push(Array.from({ length: n }, (_, j) => ((i >> j) & 1 ? 1 : -1)));
  }
  const edges = [];
  for (let i = 0; i < 2 ** n; i += 1) {
    for (let axis = 0; axis < n; axis += 1) if (!((i >> axis) & 1)) edges.push([i, i | (1 << axis), axis]);
  }
  return { vertices, edges };
}

function rotate(p, i, j, angle) {
  const q = p.slice();
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  q[i] = p[i] * c - p[j] * s;
  q[j] = p[i] * s + p[j] * c;
  return q;
}

/** Projects an n-cube (n = 0..5) into the square [−1, 1]²: lines with their axis, points. */
export function figureSegments(n) {
  if (!Number.isInteger(n) || n < 0 || n > 5) return { lines: [], points: [] };
  const { vertices, edges } = cube(n);
  const flat = vertices.map((v) => {
    let p = v.slice();
    if (n >= 4) p = rotate(p, 0, 3, 0.35);
    if (n >= 5) p = rotate(p, 1, 4, 0.3);
    while (p.length > 3) {
      const last = p[p.length - 1];
      const f = 3.2 / (3.2 - last);
      p = p.slice(0, -1).map((x) => x * f);
    }
    while (p.length < 3) p.push(0);
    if (n >= 3) {
      p = rotate(p, 0, 2, 0.6); // yaw
      p = rotate(p, 1, 2, 0.42); // pitch
    }
    const f = 7 / (7 - p[2]);
    return [p[0] * f, -p[1] * f];
  });
  const extent = Math.max(1e-9, ...flat.map(([x, y]) => Math.max(Math.abs(x), Math.abs(y))));
  const scale = n === 0 ? 0 : 0.86 / extent;
  const points = flat.map(([x, y]) => ({ x: x * scale, y: y * scale }));
  const lines = edges.map(([a, b, axis]) => ({ x1: points[a].x, y1: points[a].y, x2: points[b].x, y2: points[b].y, axis }));
  return { lines, points };
}

function el(name, attrs = {}) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

const round = (x) => Math.round(x * 1000) / 1000;

/** SVG wireframe of the n-cube with edges coloured by axis through CSS classes. */
export function buildFigure(n) {
  const svg = el("svg", { viewBox: "-1 -1 2 2", class: `fig fig-${n}`, "aria-hidden": "true", focusable: "false" });
  const { lines, points } = figureSegments(n);
  for (const l of lines) {
    svg.append(el("line", { x1: round(l.x1), y1: round(l.y1), x2: round(l.x2), y2: round(l.y2), class: `e e-${l.axis}` }));
  }
  for (const p of points) svg.append(el("circle", { cx: round(p.x), cy: round(p.y), r: n === 0 ? 0.09 : 0.035, class: "v" }));
  return svg;
}

/** A sphere passing through Flatland: the plane and the circles the Square would see. */
export function buildFlatland() {
  const svg = el("svg", { viewBox: "0 0 200 80", class: "fig fig-flatland", "aria-hidden": "true", focusable: "false" });
  svg.append(el("line", { x1: 4, y1: 46, x2: 196, y2: 46, class: "plane" }));
  const R = 13;
  for (let i = 0; i < 5; i += 1) {
    const cx = 24 + i * 38;
    const offset = (i - 2) * 6; // the sphere sinks through the plane from left to right
    const r = Math.sqrt(R * R - offset * offset); // radius of the circle where it meets the plane
    svg.append(el("circle", { cx, cy: 46 + offset, r: R, class: "ball" }));
    svg.append(el("ellipse", { cx, cy: 46, rx: round(r), ry: round(r * 0.3), class: "slice" }));
  }
  return svg;
}
