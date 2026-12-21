// The snake drawings: one shared body outline seen from above, coloured by a few parameters.
// Pure: returns plain descriptions [tag, attributes], which app.js turns into SVG elements.
// Stylised on purpose: the drawings show the idea of a pattern and are not for identification.

export const VIEW = Object.freeze({ width: 320, height: 170 });
export const PATTERNS = Object.freeze(["plain", "zigzag", "bands", "bars", "blotches", "spots", "rings", "stripes", "diamonds", "collar", "scales"]);
export const SHAPES = Object.freeze({ worm: 5, slim: 9, normal: 13, stout: 17 });
export const BACKGROUNDS = Object.freeze({ heath: "#dcd3c0", rock: "#d9d6cf", field: "#e3dfb9", forest: "#cfdcc0", desert: "#f0dfb8", savanna: "#ecd9a8", water: "#c3dbe2", soil: "#ddcab4" });

const STEPS = 160;
const round = (v) => Math.round(v * 10) / 10;

/**
 * Centre line from the tail to the neck: a sine-generated curve, the shape of a calm meander. Its
 * tightest bend is wider than the thickest body, so the outline never folds over itself.
 */
function centreLine(count) {
  const ds = 432 / count;
  const points = [[0, 0]];
  for (let i = 0; i < count; i++) {
    const s = (i + 0.5) / count;
    const heading = 1.42 * Math.sin(2 * Math.PI * 1.9 * s - 0.55) * (s > 0.86 ? 1 - ((s - 0.86) / 0.14) * 0.45 : 1);
    const [x, y] = points[i];
    points.push([x + Math.cos(heading) * ds, y + Math.sin(heading) * ds]);
  }
  const ys = points.map(([, y]) => y);
  const xs = points.map(([x]) => x);
  // Centred, with room for the head on the right.
  const dx = (VIEW.width - 34 - (Math.max(...xs) + Math.min(...xs))) / 2;
  const dy = (VIEW.height - (Math.max(...ys) + Math.min(...ys))) / 2;
  return points.map(([x, y]) => [x + dx, y + dy]);
}

/** Half width along the body: thin tail, full middle, slightly narrower neck. */
export function halfWidth(t, full) {
  const tail = Math.min(1, 0.08 + t * 3.2);
  const neck = t > 0.86 ? 1 - ((t - 0.86) / 0.14) * 0.42 : 1;
  return full * tail * neck;
}

// Points evenly spaced along the curve, with their normals.
const LINE = (() => {
  const raw = centreLine(1200);
  const lengths = [0];
  for (let i = 1; i < raw.length; i++) lengths.push(lengths[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const total = lengths.at(-1);
  const points = [];
  let j = 0;
  for (let k = 0; k <= STEPS; k++) {
    const target = (k / STEPS) * total;
    while (j < raw.length - 2 && lengths[j + 1] < target) j++;
    const f = (target - lengths[j]) / (lengths[j + 1] - lengths[j]);
    points.push([raw[j][0] + f * (raw[j + 1][0] - raw[j][0]), raw[j][1] + f * (raw[j + 1][1] - raw[j][1])]);
  }
  return points.map(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)];
    const [bx, by] = points[Math.min(STEPS, i + 1)];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    return { x, y, tx: (bx - ax) / len, ty: (by - ay) / len, nx: -(by - ay) / len, ny: (bx - ax) / len };
  });
})();

/** A point at position t (0–1) along the body and `side` (-1..1) across it. */
function at(t, side, full) {
  const pos = Math.min(1, Math.max(0, t)) * STEPS;
  const i = Math.min(STEPS - 1, Math.floor(pos));
  const f = pos - i;
  const a = LINE[i];
  const b = LINE[i + 1];
  const w = halfWidth(t, full) * side;
  const mix = (k) => a[k] + f * (b[k] - a[k]);
  return [round(mix("x") + mix("nx") * w), round(mix("y") + mix("ny") * w)];
}
const path = (points, close = false) => `M${points.map(([x, y]) => `${x} ${y}`).join(" L")}${close ? " Z" : ""}`;
const range = (from, to, count) => Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);

/** A patch between two positions along the body and two sides across it. */
function patch(t0, t1, s0, s1, full) {
  const ts = range(t0, t1, 4);
  return path([...ts.map((t) => at(t, s0, full)), ...ts.reverse().map((t) => at(t, s1, full))], true);
}
/** A rounded lozenge or oval centred at t. */
function oval(t, half, side, reach, full, points = 12) {
  return path(range(0, 2 * Math.PI, points).slice(0, -1).map((angle) => at(t + Math.cos(angle) * half, side + Math.sin(angle) * reach, full)), true);
}
const lozenge = (t, half, reach, full) => path([at(t - half, 0, full), at(t, reach, full), at(t + half, 0, full), at(t, -reach, full)], true);

function patternShapes(art, full) {
  const { pattern, mark, accent } = art;
  const out = [];
  const add = (d, fill) => out.push(["path", { d, fill }]);
  const every = (count, fn) => range(0.05, 0.93, count).forEach(fn);
  switch (pattern) {
    case "zigzag":
      out.push(["path", { d: path(range(0.03, 0.95, 46).map((t, i) => at(t, i % 2 ? 0.5 : -0.5, full))), fill: "none", stroke: mark, "stroke-width": round(full * 0.5), "stroke-linejoin": "round" }]);
      break;
    case "bands":
      every(art.thin ? 26 : 17, (t) => {
        const h = art.thin ? 0.006 : 0.013;
        if (art.hourglass) add(path([at(t - h * 1.5, -1, full), at(t - h * 0.5, 0, full), at(t - h * 1.5, 1, full), at(t + h * 1.5, 1, full), at(t + h * 0.5, 0, full), at(t + h * 1.5, -1, full)], true), mark);
        else if (art.chevron) add(path([at(t - h, -1, full), at(t + h * 1.4, 0, full), at(t - h, 1, full), at(t + h * 0.6, 1, full), at(t + h * 3, 0, full), at(t + h * 0.6, -1, full)], true), mark);
        else add(patch(t - h, t + h, -1, 1, full), mark);
      });
      break;
    case "bars":
      every(20, (t) => add(patch(t - 0.005, t + 0.005, -1, 0.35, full), mark));
      break;
    case "blotches":
      every(16, (t) => {
        add(oval(t, 0.0185, 0, 0.72, full), accent);
        add(oval(t, 0.0135, 0, 0.52, full), mark);
      });
      break;
    case "spots":
      every(art.big ? 15 : 26, (t, i) => {
        if (art.big) add(oval(t, 0.0125, i % 2 ? 0.35 : -0.35, 0.42, full), mark);
        else for (const side of [-0.42, 0.42]) add(oval(t, 0.0065, side, 0.24, full, 8), mark);
      });
      break;
    case "rings":
      every(11, (t) => {
        add(patch(t - 0.019, t + 0.019, -1, 1, full), accent);
        add(patch(t - 0.013, t + 0.013, -1, 1, full), mark);
      });
      break;
    case "stripes":
      for (const side of [-0.55, 0.55]) out.push(["path", { d: path(range(0.02, 0.97, 80).map((t) => at(t, side, full))), fill: "none", stroke: mark, "stroke-width": round(Math.max(1.2, full * 0.32)) }]);
      break;
    case "diamonds":
      every(15, (t) => {
        add(lozenge(t, 0.029, 0.92, full), accent);
        add(lozenge(t, 0.021, 0.68, full), mark);
      });
      break;
    case "scales":
      every(34, (t, i) => add(oval(t, 0.0048, i % 2 ? 0.4 : -0.4, 0.3, full, 8), mark));
      every(17, (t) => add(oval(t + 0.013, 0.004, 0, 0.2, full, 8), accent));
      break;
    case "collar":
      for (const side of [-0.6, 0.6]) add(oval(0.965, 0.014, side, 0.42, full), accent);
      for (const side of [-0.6, 0.6]) add(oval(0.94, 0.008, side, 0.4, full), mark);
      every(24, (t) => t < 0.9 && add(oval(t, 0.003, 0.75, 0.2, full, 8), mark));
      break;
    default:
      // Plain: only a soft line along the back.
      out.push(["path", { d: path(range(0.02, 0.97, 80).map((t) => at(t, 0, full))), fill: "none", stroke: mark, "stroke-width": round(Math.max(1, full * 0.35)), "stroke-opacity": "0.55" }]);
  }
  return out;
}

/** The drawing as a list of [tag, attributes], background first. */
export function drawSnake(art) {
  const full = SHAPES[art.shape] ?? SHAPES.normal;
  const outline = path([...range(0, 1, 110).map((t) => at(t, 1, full)), ...range(1, 0, 110).map((t) => at(t, -1, full))], true);
  const shapes = [["rect", { x: 0, y: 0, width: VIEW.width, height: VIEW.height, fill: BACKGROUNDS[art.bg] ?? BACKGROUNDS.field }]];
  shapes.push(["path", { d: outline, fill: "#000", "fill-opacity": "0.18", transform: "translate(3 5)" }]);
  shapes.push(["path", { d: outline, fill: art.body, stroke: "#1b1a17", "stroke-width": 1.2, "stroke-linejoin": "round" }]);
  shapes.push(...patternShapes(art, full));
  // Head: an egg shape in the direction of the neck.
  const end = LINE[STEPS];
  const angle = (Math.atan2(end.ty, end.tx) * 180) / Math.PI;
  const worm = art.shape === "worm";
  const long = worm ? full * 1.1 : 10 + full * 0.75;
  const wide = worm ? full * 0.62 : 5 + full * 0.42;
  const place = `translate(${round(end.x)} ${round(end.y)}) rotate(${round(angle)})`;
  const part = (tag, attrs) => shapes.push([tag, { ...attrs, transform: place }]);
  if (!worm) part("path", { d: `M${round(long * 1.75)} 0 l7 0 l4 -3 m-4 3 l4 3`, fill: "none", stroke: "#7a1f2b", "stroke-width": 1.3, "stroke-linecap": "round" });
  part("path", { d: `M${-round(long * 0.35)} ${-round(wide * 0.75)} C${round(long * 0.3)} ${-round(wide * 1.5)} ${round(long * 1.8)} ${-round(wide * 0.95)} ${round(long * 1.8)} 0 C${round(long * 1.8)} ${round(wide * 0.95)} ${round(long * 0.3)} ${round(wide * 1.5)} ${-round(long * 0.35)} ${round(wide * 0.75)} Z`, fill: art.body, stroke: "#1b1a17", "stroke-width": 1.2 });
  for (const side of [-1, 1]) {
    if (worm) part("circle", { cx: round(long), cy: round(side * wide * 0.4), r: 0.6, fill: "#1b1a17" });
    else {
      part("circle", { cx: round(long * 0.95), cy: round(side * wide * 0.72), r: 2.1, fill: "#f4ecc8" });
      part("circle", { cx: round(long * 0.95), cy: round(side * wide * 0.72), r: 1.1, fill: "#14130f" });
    }
  }
  if (art.rattle) {
    const tail = LINE[0];
    const back = (Math.atan2(-tail.ty, -tail.tx) * 180) / Math.PI;
    for (let i = 0; i < 4; i++) shapes.push(["ellipse", { cx: 2 + i * 4, cy: 0, rx: 2.8, ry: round(3.4 - i * 0.45), fill: "#d8c08a", stroke: "#4b3c22", "stroke-width": 0.8, transform: `translate(${round(tail.x)} ${round(tail.y)}) rotate(${round(back)})` }]);
  }
  return shapes;
}
