// Spider webs as graphs: nodes (points, some fixed to the edge of the picture) joined by edges
// (silk threads). The geometry is a pure function of the parameters, the size and the seed, so
// the same settings always give the same web. physics.js makes the graph wobble; webScene()
// turns it into a scene for the canvas and the SVG export.
import { createRng } from "./hash.js?v=b61332b924";
import { TAU, clamp, lerp, rayPolygon, rayRect, segmentIntersection } from "./geom.js?v=b61332b924";
import { SIZES } from "./palettes.js?v=b61332b924";

export const WEB_TYPES = Object.freeze(["orb", "sheet", "tangle", "cosmic"]);
export const EDGE_KINDS = Object.freeze(["anchor", "frame", "radial", "spiral", "hub", "mesh", "filament"]);
const E = Object.freeze(Object.fromEntries(EDGE_KINDS.map((k, i) => [k, i])));
// Keyboard order of threads: radials first, then the spiral, the frame and the rest.
const THREAD_ORDER = Object.freeze(["radial", "spiral", "frame", "anchor", "mesh", "filament", "hub"]);

/** Numeric parameters: range, step and default. The URL hash is validated against these. */
export const WEB_PARAMS = Object.freeze({
  radials: Object.freeze({ min: 6, max: 64, step: 1, def: 28 }),
  turns: Object.freeze({ min: 3, max: 60, step: 1, def: 26 }),
  spacing: Object.freeze({ min: 0.5, max: 2, step: 0.05, def: 1.15 }),
  irregularity: Object.freeze({ min: 0, max: 1, step: 0.01, def: 0.25 }),
  hub: Object.freeze({ min: 0.04, max: 0.3, step: 0.01, def: 0.12 }),
  freezone: Object.freeze({ min: 0, max: 0.3, step: 0.01, def: 0.1 }),
  broken: Object.freeze({ min: 0, max: 1, step: 0.01, def: 0.08 }),
  dew: Object.freeze({ min: 0, max: 1, step: 0.01, def: 0.35 }),
  thickness: Object.freeze({ min: 0.5, max: 3, step: 0.1, def: 1.2 }),
});
/** Parameters that only the orb web uses. */
export const ORB_ONLY = Object.freeze(["spacing", "hub", "freezone"]);
export const MAX_SEED = 4294967295;
const MAX_DROPS = 3000;

export function defaultWebParams() {
  const out = { type: "orb", seed: 20261216 };
  for (const [key, spec] of Object.entries(WEB_PARAMS)) out[key] = spec.def;
  return out;
}

class Graph {
  constructor() {
    this.x = [];
    this.y = [];
    this.fixed = [];
    this.ea = [];
    this.eb = [];
    this.ek = [];
    this.et = [];
    this.threads = [];
    this.drops = [];
    this.halos = [];
  }

  node(x, y, fixed = false) {
    this.x.push(x);
    this.y.push(y);
    this.fixed.push(fixed ? 1 : 0);
    return this.x.length - 1;
  }

  thread(kind) {
    this.threads.push({ kind, edges: [] });
    return this.threads.length - 1;
  }

  edge(a, b, kind, thread) {
    if (a === b) return -1;
    this.ea.push(a);
    this.eb.push(b);
    this.ek.push(kind);
    this.et.push(thread);
    this.threads[thread].edges.push(this.ea.length - 1);
    return this.ea.length - 1;
  }

  length(e) {
    return Math.hypot(this.x[this.eb[e]] - this.x[this.ea[e]], this.y[this.eb[e]] - this.y[this.ea[e]]);
  }

  /** Dew drops along edges of the given kinds: [edge, t, r] triples. */
  dew(kinds, dew, rng, size) {
    const chosen = [];
    for (let e = 0; e < this.ea.length; e++) if (kinds.includes(this.ek[e])) chosen.push(e);
    if (!chosen.length) return;
    const ref = chosen.reduce((sum, e) => sum + this.length(e), 0) / chosen.length;
    const base = size * clamp(ref / (size * 12), 0.45, 1.25);
    for (const e of chosen) {
      const lambda = dew * 1.6 * Math.min(3, this.length(e) / ref);
      const count = Math.floor(lambda + rng.next());
      for (let k = 0; k < count; k++) {
        const t = rng.range(0.12, 0.88);
        const r = base * rng.range(0.6, 1.5) * (0.75 + 0.5 * dew);
        if (this.drops.length < MAX_DROPS * 3) this.drops.push(e, t, r);
      }
    }
  }

  finish(type, W, H, meta) {
    // Drop empty threads and sort the rest into keyboard order.
    const used = this.threads.map((t, i) => ({ ...t, old: i })).filter((t) => t.edges.length);
    used.sort((a, b) => THREAD_ORDER.indexOf(a.kind) - THREAD_ORDER.indexOf(b.kind) || a.old - b.old);
    const map = new Int32Array(this.threads.length).fill(-1);
    used.forEach((t, i) => (map[t.old] = i));
    return {
      type,
      width: W,
      height: H,
      x: Float64Array.from(this.x),
      y: Float64Array.from(this.y),
      fixed: Uint8Array.from(this.fixed),
      ea: Int32Array.from(this.ea),
      eb: Int32Array.from(this.eb),
      kind: Uint8Array.from(this.ek),
      thread: Int32Array.from(this.et.map((t) => map[t])),
      threads: used.map((t) => ({ kind: t.kind, edges: Int32Array.from(t.edges) })),
      drops: Float64Array.from(this.drops),
      halos: Float64Array.from(this.halos),
      meta,
    };
  }
}

const inside = (v, max, margin) => clamp(v, margin, max - margin);

// --- Orb web --------------------------------------------------------------------------------------

function orb(p, W, H, rng, g) {
  const irr = p.irregularity;
  const n = p.radials;
  const turns = p.turns;
  const cx = W * 0.5 + (rng.next() - 0.5) * W * 0.05 * irr;
  const cy = H * 0.47 + (rng.next() - 0.5) * H * 0.04 * irr;
  let rx = W * 0.4;
  let ry = H * 0.4;
  if (ry > rx * 1.3) ry = rx * 1.3;
  if (rx > ry * 1.3) rx = ry * 1.3;

  // Frame: a polygon around the hub, tied to the edges of the picture by anchor threads.
  const fk = rng.int(5, 8);
  const fa0 = rng.next() * TAU;
  const frame = [];
  for (let q = 0; q < fk; q++) {
    const a = fa0 + (q * TAU) / fk + (rng.next() - 0.5) * (TAU / fk) * (0.25 + 0.4 * irr);
    const k = 1 + (rng.next() - 0.5) * 0.22 * (0.4 + irr);
    frame.push([inside(cx + Math.cos(a) * rx * k, W, W * 0.03), inside(cy + Math.sin(a) * ry * k, H, H * 0.03)]);
  }
  const frameNodes = frame.map(([x, y]) => g.node(x, y));
  frame.forEach(([x, y], q) => {
    const base = Math.atan2(y - cy, x - cx);
    const count = rng.next() < 0.5 ? 2 : 1;
    for (let k = 0; k < count; k++) {
      const a = base + (count === 2 ? (k ? 0.3 : -0.3) * rng.range(0.4, 1) : 0) + rng.gauss() * 0.08;
      const t = rayRect(x, y, Math.cos(a), Math.sin(a), W, H);
      const end = g.node(clamp(x + Math.cos(a) * t, 0, W), clamp(y + Math.sin(a) * t, 0, H), true);
      g.edge(frameNodes[q], end, E.anchor, g.thread("anchor"));
    }
  });

  // Radials: evenly spaced, each moved by at most irregularity x 0.35 of the spacing.
  const step = TAU / n;
  const a0 = rng.next() * TAU;
  const angles = [];
  const dirs = [];
  const lengths = [];
  for (let j = 0; j < n; j++) {
    const a = a0 + j * step + (rng.next() * 2 - 1) * irr * 0.35 * step;
    angles.push(a);
    dirs.push([Math.cos(a), Math.sin(a)]);
    const t = rayPolygon(cx, cy, Math.cos(a), Math.sin(a), frame);
    lengths.push(Number.isFinite(t) ? t : Math.min(rx, ry));
  }
  const endNodes = dirs.map(([dx, dy], j) => g.node(cx + dx * lengths[j], cy + dy * lengths[j]));

  // Frame threads run through the frame corners and the radial ends, in angle order.
  const norm = (a) => ((a % TAU) + TAU) % TAU;
  const ring = [
    ...frame.map(([x, y], q) => ({ angle: norm(Math.atan2(y - cy, x - cx)), node: frameNodes[q], corner: true })),
    ...endNodes.map((node, j) => ({ angle: norm(angles[j]), node, corner: false })),
  ].sort((a, b) => a.angle - b.angle);
  const first = Math.max(0, ring.findIndex((r) => r.corner));
  let side = -1;
  for (let k = 0; k < ring.length; k++) {
    const cur = ring[(first + k) % ring.length];
    const next = ring[(first + k + 1) % ring.length];
    if (cur.corner || side < 0) side = g.thread("frame");
    g.edge(cur.node, next.node, E.frame, side);
  }

  // Hub: a tight spiral around the centre.
  const center = g.node(cx, cy);
  const rmin = Math.min(...lengths);
  const hubR = p.hub * rmin;
  const hubSteps = (3 + Math.round(p.hub * 12)) * n;
  const onRadial = dirs.map(() => [{ r: 0, node: center }]);
  const hubThread = g.thread("hub");
  let prev = -1;
  for (let s = 0; s < hubSteps; s++) {
    const j = s % n;
    const r = hubR * (0.25 + (0.75 * (s + 1)) / hubSteps) * (1 + (rng.next() - 0.5) * 0.06 * irr);
    const node = g.node(cx + dirs[j][0] * r, cy + dirs[j][1] * r);
    onRadial[j].push({ r, node });
    if (prev >= 0) g.edge(prev, node, E.hub, hubThread);
    prev = node;
  }

  // Capture spiral: from the free zone out to the frame, crossing every radial each turn.
  // Jitter is limited to 0.3 of the gap to the neighbouring turns, so radii keep increasing.
  const total = turns * n;
  const f = (u) => Math.pow(clamp(u, 0, 1), p.spacing);
  const spiral = { node: new Int32Array(total), radial: new Int32Array(total), r: new Float64Array(total), u: new Float64Array(total) };
  for (let s = 0; s < total; s++) {
    const j = s % n;
    const start = Math.min(hubR + p.freezone * rmin + 0.02 * rmin, lengths[j] * 0.6);
    const span = Math.min(lengths[j], rmin * 1.25) * 0.92 - start;
    const u = (s + 1) / total;
    const gapNext = span * (f(u + n / total) - f(u));
    const gapPrev = span * (f(u) - f(u - n / total));
    const amp = irr * 0.3 * Math.min(gapNext > 0 ? gapNext : gapPrev, gapPrev);
    const r = start + span * f(u) + amp * (rng.next() * 2 - 1);
    const node = g.node(cx + dirs[j][0] * r, cy + dirs[j][1] * r);
    onRadial[j].push({ r, node });
    spiral.node[s] = node;
    spiral.radial[s] = j;
    spiral.r[s] = r;
    spiral.u[s] = u;
  }

  // Broken sections: a few patches of missing spiral, plus single gaps.
  const removed = new Uint8Array(total);
  const patches = Math.round(p.broken * 8);
  for (let c = 0; c < patches; c++) {
    const j0 = rng.int(0, n - 1);
    const width = 1 + rng.int(0, Math.max(1, Math.round(n * 0.2)));
    const t0 = rng.int(0, turns - 1);
    const height = 1 + rng.int(0, Math.max(1, Math.round(turns * 0.25)));
    for (let s = 0; s < total; s++) {
      const t = Math.floor(s / n);
      if ((s % n - j0 + n) % n < width && t >= t0 && t < t0 + height) removed[s] = 1;
    }
  }
  for (let s = 0; s < total; s++) if (rng.next() < p.broken * 0.12) removed[s] = 1;
  const turnThreads = Array.from({ length: turns }, () => g.thread("spiral"));
  let missing = 0;
  for (let s = 0; s + 1 < total; s++) {
    if (removed[s]) missing++;
    else g.edge(spiral.node[s], spiral.node[s + 1], E.spiral, turnThreads[Math.floor(s / n)]);
  }

  // Radial threads from the centre to the frame through every crossing.
  onRadial.forEach((list, j) => {
    list.sort((a, b) => a.r - b.r);
    list.push({ r: lengths[j], node: endNodes[j] });
    const thread = g.thread("radial");
    for (let k = 0; k + 1 < list.length; k++) g.edge(list[k].node, list[k + 1].node, E.radial, thread);
  });

  g.dew([E.spiral], p.dew, rng, Math.min(W, H) / 1000 * 3.4);
  return { center: [cx, cy], radials: n, turns, broken: total > 1 ? missing / (total - 1) : 0, orb: { angles, a0, step, spiral } };
}

// --- Sheet web (funnel web) -----------------------------------------------------------------------

function sheet(p, W, H, rng, g) {
  const irr = p.irregularity;
  const spokes = p.radials;
  const rings = clamp(Math.round(p.turns * 0.6), 4, 32);
  const cx = W * 0.5;
  const cy = H * 0.58;
  const RX = W * 0.45;
  const RY = Math.min(H * 0.3, RX * 0.55);
  const fa = -Math.PI / 2 + rng.range(-0.9, 0.9);
  const F = [cx + Math.cos(fa) * RX * 0.42, cy + Math.sin(fa) * RY * 0.42];
  const a0 = rng.next() * TAU;

  // The retreat: a narrowing tube rising from the funnel's mouth.
  const tubeN = 8;
  const drift = rng.range(-0.06, 0.06) * W;
  const tube = [];
  for (let z = 0; z < 3; z++) {
    const ccx = F[0] + (drift * (z + 1)) / 3;
    const ccy = F[1] - H * 0.05 * (z + 1);
    const r = RX * 0.05 * (1 - z * 0.18);
    tube.push(Array.from({ length: tubeN }, (_, k) => g.node(ccx + Math.cos((k * TAU) / tubeN) * r, ccy + Math.sin((k * TAU) / tubeN) * r * 0.5)));
  }
  tube.forEach((ringNodes, z) => {
    const th = g.thread("mesh");
    ringNodes.forEach((node, k) => g.edge(node, ringNodes[(k + 1) % tubeN], E.mesh, th));
    if (z > 0) ringNodes.forEach((node, k) => g.edge(tube[z - 1][k], node, E.mesh, th));
  });
  const top = tube[2];
  for (let k = 0; k < tubeN; k += 2) {
    const node = top[k];
    g.edge(node, g.node(clamp(g.x[node] + rng.gauss() * W * 0.03, 0, W), 0, true), E.anchor, g.thread("anchor"));
  }

  // Rings in perspective, their centres sliding from the funnel to the middle of the sheet.
  const nodes = [];
  for (let q = 1; q <= rings; q++) {
    const t = q / rings;
    const ccx = lerp(F[0], cx, Math.pow(t, 0.7));
    const ccy = lerp(F[1], cy, Math.pow(t, 0.7));
    const k = Math.pow(t, 0.9);
    nodes.push(
      Array.from({ length: spokes }, (_, j) => {
        const a = a0 + (j * TAU) / spokes + (rng.next() - 0.5) * irr * 0.5 * (TAU / spokes);
        const jitter = 1 + (rng.next() - 0.5) * irr * 0.12;
        return g.node(ccx + Math.cos(a) * RX * k * jitter, ccy + Math.sin(a) * RY * k * jitter);
      }),
    );
  }
  let missing = 0;
  let ringEdges = 0;
  nodes.forEach((ringNodes) => {
    const th = g.thread("spiral");
    ringNodes.forEach((node, j) => {
      ringEdges++;
      if (rng.next() < p.broken * 0.3) missing++;
      else g.edge(node, ringNodes[(j + 1) % spokes], E.spiral, th);
    });
  });
  for (let j = 0; j < spokes; j++) {
    const th = g.thread("radial");
    g.edge(tube[0][Math.floor((j * tubeN) / spokes)], nodes[0][j], E.radial, th);
    for (let q = 0; q + 1 < rings; q++) g.edge(nodes[q][j], nodes[q + 1][j], E.radial, th);
  }
  for (let q = 0; q + 1 < rings; q++) {
    const th = g.thread("mesh");
    for (let j = 0; j < spokes; j++) if (rng.next() < 0.18 + 0.4 * irr) g.edge(nodes[q][j], nodes[q + 1][(j + 1) % spokes], E.mesh, th);
  }

  // Scaffolding: knock-down threads up to the top edge, and ties to the sides.
  const outer = nodes[rings - 1];
  const lines = 5 + Math.round(spokes / 5);
  for (let i = 0; i < lines; i++) {
    const q = rng.int(Math.floor(rings / 2), rings - 1);
    const node = nodes[q][rng.int(0, spokes - 1)];
    g.edge(node, g.node(clamp(g.x[node] + rng.gauss() * W * 0.08, 0, W), 0, true), E.anchor, g.thread("anchor"));
  }
  let leftmost = outer[0];
  let rightmost = outer[0];
  for (const node of outer) {
    if (g.x[node] < g.x[leftmost]) leftmost = node;
    if (g.x[node] > g.x[rightmost]) rightmost = node;
  }
  g.edge(leftmost, g.node(0, clamp(g.y[leftmost] + rng.range(-0.1, 0.05) * H, 0, H), true), E.anchor, g.thread("anchor"));
  g.edge(rightmost, g.node(W, clamp(g.y[rightmost] + rng.range(-0.1, 0.05) * H, 0, H), true), E.anchor, g.thread("anchor"));
  for (let i = 0; i < 2; i++) {
    const node = outer[rng.int(0, spokes - 1)];
    g.edge(node, g.node(clamp(g.x[node] + rng.gauss() * W * 0.05, 0, W), H, true), E.anchor, g.thread("anchor"));
  }

  g.dew([E.spiral, E.mesh], p.dew, rng, Math.min(W, H) / 1000 * 3.2);
  return { center: [cx, cy * 0.92], radials: spokes, turns: rings, broken: ringEdges ? missing / ringEdges : 0 };
}

// --- Cobweb tangle -------------------------------------------------------------------------------

function tangle(p, W, H, rng, g) {
  const irr = p.irregularity;
  const count = clamp(Math.round(p.radials * (0.9 + p.turns / 45)), 10, 100);
  const corner = rng.int(0, 3);
  const left = corner % 2 === 0;
  const fromTop = corner < 2;
  const bias = 1.2 + (1 - irr) * 0.8;
  const hx = (d) => (left ? d : W - d);
  const vy = (d) => (fromTop ? d : H - d);
  const edgeY = fromTop ? 0 : H;
  const edgeX = left ? 0 : W;
  const lines = [];
  for (let i = 0; i < count; i++) {
    const kind = rng.next();
    let a;
    let b;
    if (kind < 0.62) {
      a = [hx(W * 0.95 * Math.pow(rng.next(), bias)), edgeY];
      b = [edgeX, vy(H * 0.95 * Math.pow(rng.next(), bias))];
    } else if (kind < 0.85) {
      a = [hx(W * rng.range(0.05, 0.9)), edgeY];
      b = [W - edgeX, vy(H * rng.range(0.15, 0.95))];
    } else {
      a = [edgeX, vy(H * rng.range(0.05, 0.9))];
      b = [hx(W * rng.range(0.15, 0.95)), H - edgeY];
    }
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1) continue;
    lines.push({ a, b, pts: [] });
  }
  let crossings = 0;
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length && crossings < 6000; j++) {
      const A = lines[i];
      const B = lines[j];
      const hit = segmentIntersection(A.a[0], A.a[1], A.b[0], A.b[1], B.a[0], B.a[1], B.b[0], B.b[1]);
      if (!hit) continue;
      const node = g.node(lerp(A.a[0], A.b[0], hit.t), lerp(A.a[1], A.b[1], hit.t));
      A.pts.push([hit.t, node]);
      B.pts.push([hit.u, node]);
      crossings++;
    }
  }
  let missing = 0;
  let segments = 0;
  for (const line of lines) {
    line.pts.sort((x, y) => x[0] - y[0]);
    const chain = [g.node(line.a[0], line.a[1], true), ...line.pts.map((q) => q[1]), g.node(line.b[0], line.b[1], true)];
    const th = g.thread("mesh");
    for (let k = 0; k + 1 < chain.length; k++) {
      segments++;
      if (k > 0 && k + 2 < chain.length && rng.next() < p.broken * 0.2) missing++;
      else g.edge(chain[k], chain[k + 1], E.mesh, th);
    }
  }
  g.dew([E.mesh], p.dew * 0.7, rng, Math.min(W, H) / 1000 * 2.8);
  return { center: [hx(W * 0.25), vy(H * 0.25)], radials: lines.length, turns: crossings, broken: segments ? missing / segments : 0 };
}

// --- Cosmic web ----------------------------------------------------------------------------------

function cosmic(p, W, H, rng, g) {
  const irr = p.irregularity;
  const count = clamp(p.radials, 6, 64);
  const m = Math.min(W, H) * 0.07;
  const S = Math.min(W, H) / 1000;
  const halos = [];
  for (let i = 0; i < count; i++) {
    const tries = 1 + Math.round(14 * (1 - irr));
    let best = null;
    let bestD = -1;
    for (let c = 0; c < tries; c++) {
      const x = rng.range(m, W - m);
      const y = rng.range(m, H - m);
      let d = Infinity;
      for (const h of halos) d = Math.min(d, Math.hypot(h[0] - x, h[1] - y));
      if (d > bestD) {
        bestD = d;
        best = [x, y];
      }
    }
    halos.push(best);
  }
  const haloNodes = halos.map(([x, y]) => g.node(x, y));
  const pairs = new Set();
  halos.forEach((h, i) => {
    const near = halos.map((o, j) => [Math.hypot(o[0] - h[0], o[1] - h[1]), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const k = 2 + (rng.next() < 0.45 ? 1 : 0);
    for (const [, j] of near.slice(0, k)) pairs.add(i < j ? `${i}-${j}` : `${j}-${i}`);
  });
  const segs = 3 + Math.round(p.turns / 8);
  let filaments = 0;
  for (const key of [...pairs].sort()) {
    const [i, j] = key.split("-").map(Number);
    const [ax, ay] = halos[i];
    const [bx, by] = halos[j];
    const len = Math.hypot(bx - ax, by - ay);
    const nx = -(by - ay) / len;
    const ny = (bx - ax) / len;
    const bend = (rng.next() - 0.5) * len * 0.18 * (0.3 + irr);
    const th = g.thread("filament");
    let prev = haloNodes[i];
    for (let s = 1; s < segs; s++) {
      const t = s / segs;
      const off = Math.sin(Math.PI * t) * bend + rng.gauss() * len * 0.025 * irr;
      const node = g.node(inside(lerp(ax, bx, t) + nx * off, W, m * 0.5), inside(lerp(ay, by, t) + ny * off, H, m * 0.5));
      if (rng.next() < p.broken * 0.15) prev = -1;
      else if (prev >= 0) g.edge(prev, node, E.filament, th);
      prev = node;
    }
    if (prev >= 0) g.edge(prev, haloNodes[j], E.filament, th);
    filaments++;
  }
  haloNodes.forEach((node) => g.halos.push(node, S * rng.range(7, 14)));
  g.dew([E.filament], p.dew, rng, S * 2.6);
  return { center: [W / 2, H / 2], radials: count, turns: filaments, broken: 0 };
}

const TYPES = Object.freeze({ orb, sheet, tangle, cosmic });

/** Builds a web from validated parameters (see WEB_PARAMS) and a size name. */
export function buildWeb(params, size = "square") {
  const p = { ...defaultWebParams(), ...params };
  const type = WEB_TYPES.includes(p.type) ? p.type : "orb";
  const [W, H] = SIZES[size] ?? SIZES.square;
  const rng = createRng(p.seed >>> 0);
  const g = new Graph();
  const meta = TYPES[type](p, W, H, rng, g);
  meta.drops = g.drops.length / 3;
  meta.halos = g.halos.length / 2;
  return g.finish(type, W, H, meta);
}

/** The point at parameter t along edge e, using the given positions. */
export function edgePoint(web, X, Y, e, t) {
  const a = web.ea[e];
  const b = web.eb[e];
  return [X[a] + (X[b] - X[a]) * t, Y[a] + (Y[b] - Y[a]) * t];
}

const STYLE = Object.freeze({
  anchor: ["muted", 1.4, 0.75],
  frame: ["fg", 1.5, 0.8],
  radial: ["fg", 1.1, 0.85],
  spiral: ["fg", 0.75, 0.8],
  hub: ["fg", 0.6, 0.75],
  mesh: ["fg", 0.8, 0.62],
  filament: ["fg", 0.9, 0.55],
});
const DRAW_ORDER = Object.freeze(["anchor", "frame", "mesh", "filament", "radial", "hub", "spiral"]);

/**
 * The web as a scene. `pos` ({ x, y } arrays) moves nodes away from rest; `highlight` is a
 * thread index to draw in the accent colour (or -1).
 */
export function webScene(web, palette, { thickness = 1, pos = null, highlight = -1 } = {}) {
  const X = pos?.x ?? web.x;
  const Y = pos?.y ?? web.y;
  const u = (Math.min(web.width, web.height) / 700) * thickness;
  const segs = Object.fromEntries(EDGE_KINDS.map((k) => [k, []]));
  for (let e = 0; e < web.ea.length; e++) {
    const a = web.ea[e];
    const b = web.eb[e];
    segs[EDGE_KINDS[web.kind[e]]].push(X[a], Y[a], X[b], Y[b]);
  }
  const items = [];
  if (segs.filament.length) items.push({ t: "S", seg: segs.filament, s: "accent", w: 5 * u, a: 0.08 });
  for (const kind of DRAW_ORDER) {
    if (!segs[kind].length) continue;
    const [s, w, a] = STYLE[kind];
    items.push({ t: "S", seg: segs[kind], s, w: w * u, a });
  }
  const thread = web.threads[highlight];
  if (thread) {
    const seg = [];
    for (const e of thread.edges) seg.push(X[web.ea[e]], Y[web.ea[e]], X[web.eb[e]], Y[web.eb[e]]);
    const w = STYLE[thread.kind][1];
    items.push({ t: "S", seg, s: "accent", w: (w * 6 + 2) * u, a: 0.18 });
    items.push({ t: "S", seg, s: "accent", w: (w * 2.2 + 0.8) * u, a: 0.95 });
  }
  const W = web.width;
  const H = web.height;
  if (web.drops.length) {
    const drops = [];
    const shine = [];
    for (let i = 0; i < web.drops.length; i += 3) {
      let [x, y] = edgePoint(web, X, Y, web.drops[i], web.drops[i + 1]);
      const r = web.drops[i + 2] * (0.6 + 0.4 * thickness);
      x = clamp(x, r, W - r);
      y = clamp(y, r, H - r);
      drops.push(x, y, r);
      shine.push(x - r * 0.3, y - r * 0.35, r * 0.32);
    }
    items.push({ t: "CS", c: drops, f: "drop", fa: 0.85, s: "fg", w: 0.35 * u, a: 0.35 });
    items.push({ t: "CS", c: shine, f: "hi", fa: 0.9 });
  }
  if (web.halos.length) {
    const glow = [];
    const halo = [];
    const core = [];
    for (let i = 0; i < web.halos.length; i += 2) {
      const node = web.halos[i];
      const r = web.halos[i + 1];
      glow.push(X[node], Y[node], r * 3.2);
      halo.push(X[node], Y[node], r * 1.4);
      core.push(X[node], Y[node], r * 0.55);
    }
    items.push({ t: "CS", c: glow, f: "accent", fa: 0.12 });
    items.push({ t: "CS", c: halo, f: "drop", fa: 0.5 });
    items.push({ t: "CS", c: core, f: "hi", fa: 0.95 });
  }
  const [cx, cy] = web.meta.center;
  return {
    width: web.width,
    height: web.height,
    background: { cx, cy, r: Math.hypot(web.width, web.height) * 0.62, inner: "bg2", outer: "bg" },
    items,
  };
}

/** The edge nearest to (px, py) within `maxDist`, or -1. */
export function nearestEdge(web, X, Y, px, py, maxDist = Infinity) {
  let best = -1;
  let bestD = maxDist * maxDist;
  for (let e = 0; e < web.ea.length; e++) {
    const ax = X[web.ea[e]];
    const ay = Y[web.ea[e]];
    const bx = X[web.eb[e]];
    const by = Y[web.eb[e]];
    const ex = bx - ax;
    const ey = by - ay;
    const len2 = ex * ex + ey * ey;
    let t = len2 > 0 ? ((px - ax) * ex + (py - ay) * ey) / len2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = ax + ex * t - px;
    const dy = ay + ey * t - py;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}
