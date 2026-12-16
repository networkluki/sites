// The six code-art styles. Each builds a scene: plain numbers and colour keys (see scene.js
// for the item types), drawn the same way on the canvas and in the SVG export. The scene is a
// pure function of the analysis (numbers only, no code text), the style, the size and the
// variation, so the same code and settings always give the same picture.
import { createRng, mix32, valueNoise } from "./hash.js?v=f291e9a2d1";
import { TAU, clamp, rayPolygon, rayRect } from "./geom.js?v=f291e9a2d1";
import { SIZES } from "./palettes.js?v=f291e9a2d1";
import { KINDS } from "./tokenizer.js?v=f291e9a2d1";

export const STYLES = Object.freeze(["web", "weave", "stars", "helix", "flow", "circuit"]);
const SALT = Object.freeze({ web: 0x1001, weave: 0x2002, stars: 0x3003, helix: 0x4004, flow: 0x5005, circuit: 0x6006 });
const WRAP = 160; // long lines (minified code) wrap into rows of this many columns
const VISIBLE = KINDS.slice(0, 6); // every kind except whitespace

/** The seed of a picture: the code's hash mixed with the style and the variation. */
export function artSeed(codeHash, style, variation) {
  return mix32(mix32(codeHash >>> 0, SALT[style] ?? 0), variation >>> 0);
}

const L = (x1, y1, x2, y2, s, w, a) => ({ t: "L", x1, y1, x2, y2, s, w, a });
const Pth = (p, { s = null, w = 1, a = 1, f = null, fa = 1, z = false, q = false } = {}) => ({ t: "P", p, s, w, a, f, fa, z, q });
const Rect = (x, y, w, h, f, fa, rr = 0) => ({ t: "R", x, y, rw: w, rh: h, f, fa, rr });
const Circ = (x, y, r, { f = null, fa = 1, s = null, w = 1, a = 1 } = {}) => ({ t: "C", x, y, r, f, fa, s, w, a });
const Multi = (ls, s, w, a) => ({ t: "M", ls, s, w, a });
const Dots = (c, { f = null, fa = 1, s = null, w = 1, a = 1 } = {}) => ({ t: "CS", c, f, fa, s, w, a });
const r1 = (v) => Math.round(v * 10) / 10;

function byKind() {
  return Object.fromEntries(VISIBLE.map((k) => [k, []]));
}

/**
 * Rows for drawing: lines longer than WRAP columns wrap into several rows, and tokens are
 * thinned with a fixed stride so huge inputs stay fast. Returns { rows, rowLen, maxLen, count }.
 */
export function prepare(A, maxTokens) {
  const stride = Math.max(1, Math.ceil(A.tokenCount / maxTokens));
  const rows = [];
  const rowLen = [];
  let index = 0;
  let count = 0;
  for (let li = 0; li < A.lineCount; li++) {
    const len = A.lineLen[li];
    const parts = Math.max(1, Math.ceil(len / WRAP));
    const base = rows.length;
    for (let k = 0; k < parts; k++) {
      rows.push([]);
      rowLen.push(Math.max(0, Math.min(WRAP, len - k * WRAP)));
    }
    for (const tok of A.lines[li]) {
      if (index++ % stride !== 0) continue;
      const part = Math.min(parts - 1, Math.floor(tok.c / WRAP));
      const c = tok.c - part * WRAP;
      rows[base + part].push({ k: tok.k, n: Math.max(1, Math.min(tok.n, WRAP - c)), c, id: tok.id });
      count++;
    }
  }
  let maxLen = 1;
  for (const len of rowLen) if (len > maxLen) maxLen = len;
  return { rows, rowLen, maxLen, count };
}

/** Merges consecutive rows so there are at most `max`. */
function group(prep, max) {
  const total = prep.rows.length;
  const size = Math.max(1, Math.ceil(total / max));
  if (size === 1) return { rows: prep.rows, rowLen: prep.rowLen };
  const rows = [];
  const rowLen = [];
  for (let start = 0; start < total; start += size) {
    const merged = [];
    let len = 0;
    for (let i = start; i < Math.min(total, start + size); i++) {
      for (const tok of prep.rows[i]) merged.push(tok);
      len = Math.max(len, prep.rowLen[i]);
    }
    merged.sort((a, b) => a.c - b.c);
    rows.push(merged);
    rowLen.push(len);
  }
  return { rows, rowLen };
}

const background = (W, H, cx = W / 2, cy = H / 2) => ({ cx, cy, r: Math.hypot(W, H) * 0.62, inner: "bg2", outer: "bg" });

// --- 1. Code web: lines are radial threads, tokens are knots on a spiral ---------------------------

function codeWeb(A, W, H, rng, items) {
  const S = Math.min(W, H) / 1000;
  const cx = W / 2;
  const cy = H / 2;
  let rx = W * 0.42;
  let ry = H * 0.42;
  if (ry > rx * 1.45) ry = rx * 1.45;
  if (rx > ry * 1.45) rx = ry * 1.45;
  const prep = prepare(A, 2400);
  const a0 = rng.next() * TAU;

  // Lay every token along the spiral by its length; line breaks leave a small gap.
  const knots = [];
  const rowStarts = [];
  let at = 0;
  prep.rows.forEach((row, r) => {
    rowStarts.push({ r, at, used: row.length > 0 });
    for (const tok of row) {
      const len = Math.min(tok.n, 24);
      knots.push({ tok, mid: at + len / 2 });
      at += len + 1.2;
    }
    at += row.length ? 2.5 : 4;
  });
  const total = Math.max(1, at);
  const turns = clamp(Math.sqrt(knots.length) / 2, 2.5, 22);
  const angleAt = (u) => a0 + TAU * turns * u;
  const radiusAt = (u) => 0.12 + 0.82 * u;
  const pointAt = (u) => {
    const a = angleAt(u);
    const r = radiusAt(u);
    return [cx + Math.cos(a) * r * rx, cy + Math.sin(a) * r * ry];
  };

  // Frame polygon and anchor threads out to the edges.
  const fk = rng.int(5, 8);
  const frame = [];
  for (let q = 0; q < fk; q++) {
    const a = a0 + ((q + 0.5) * TAU) / fk + (rng.next() - 0.5) * (TAU / fk) * 0.35;
    const k = 1.06 + rng.next() * 0.1;
    frame.push([clamp(cx + Math.cos(a) * rx * k, W * 0.03, W * 0.97), clamp(cy + Math.sin(a) * ry * k, H * 0.03, H * 0.97)]);
  }
  const anchors = [];
  for (const [x, y] of frame) {
    const base = Math.atan2(y - cy, x - cx);
    for (const spread of [-0.28, 0.24]) {
      const a = base + spread * rng.next();
      const t = rayRect(x, y, Math.cos(a), Math.sin(a), W, H);
      anchors.push([r1(x), r1(y), r1(x + Math.cos(a) * t), r1(y + Math.sin(a) * t)]);
    }
  }
  items.push(Multi(anchors, "muted", 1.8 * S, 0.55));
  items.push(Pth(frame.flat().map(r1), { s: "muted", w: 2.4 * S, a: 0.8, z: true }));

  // One radial per line, at the angle where the line starts on the spiral.
  const used = rowStarts.filter((row) => row.used);
  const every = Math.max(1, Math.ceil(used.length / 160));
  const radials = [];
  used.forEach((row, i) => {
    if (i % every) return;
    const a = angleAt(row.at / total);
    const dx = Math.cos(a) * rx;
    const dy = Math.sin(a) * ry;
    const d = Math.hypot(dx, dy);
    const t = rayPolygon(cx, cy, dx / d, dy / d, frame);
    const len = Number.isFinite(t) ? t : d;
    radials.push([r1(cx + (dx / d) * len * 0.03), r1(cy + (dy / d) * len * 0.03), r1(cx + (dx / d) * len), r1(cy + (dy / d) * len)]);
  });
  if (radials.length) items.push(Multi(radials, "fg", 1.2 * S, 0.28));

  // The capture spiral itself.
  const steps = Math.ceil(turns * 90);
  const spiral = [];
  for (let i = 0; i <= steps; i++) spiral.push(...pointAt(i / steps).map(r1));
  items.push(Pth(spiral, { s: "fg", w: 1.3 * S, a: 0.42 }));

  // Knots, sized by token length, coloured by kind.
  const gap = (0.82 * Math.min(rx, ry)) / turns;
  const scale = clamp(gap / (S * 46), 0.5, 2.2);
  const glow = byKind();
  const core = byKind();
  for (const { tok, mid } of knots) {
    const [x, y] = pointAt(mid / total);
    const r = Math.min(gap * 0.42, S * (2.2 + 1.7 * Math.sqrt(Math.min(tok.n, 30))) * scale);
    const kind = KINDS[tok.k];
    glow[kind].push(r1(x), r1(y), r1(r * 2.4));
    core[kind].push(r1(x), r1(y), r1(r));
  }
  for (const kind of VISIBLE) if (glow[kind].length) items.push(Dots(glow[kind], { f: kind, fa: 0.14 }));
  for (const kind of VISIBLE) {
    if (!core[kind].length) continue;
    if (kind === "comment") items.push(Dots(core[kind], { s: kind, w: 1.8 * S * scale, a: 0.95 }));
    else items.push(Dots(core[kind], { f: kind, fa: 0.95 }));
  }
  const hub = Math.min(rx, ry);
  for (const f of [0.035, 0.065, 0.095]) items.push(Circ(cx, cy, hub * f, { s: "muted", w: 1.4 * S, a: 0.75 }));
  items.push(Circ(cx, cy, 5 * S, { f: "accent", fa: 1 }));
  return background(W, H);
}

// --- 2. Tapestry: one weft thread per line, crossing the warp at every token ---------------------------

function weave(A, W, H, rng, items) {
  const S = Math.min(W, H) / 1000;
  const m = Math.min(W, H) * 0.08;
  const fringe = H * 0.05;
  const top = m + 12 * S;
  const innerW = W - 2 * m;
  const innerH = H - top - m - fringe;
  const prep = prepare(A, 4000);
  const { rows } = group(prep, H > W ? 150 : 110);
  const R = Math.max(1, rows.length);
  const cols = clamp(prep.maxLen, 30, WRAP);
  const colW = innerW / cols;
  const rowH = innerH / R;
  const th = rowH * 0.74;
  const nw = clamp(Math.round(innerW / Math.max(th * 1.5, 18 * S)), 12, 72);
  const gap = innerW / nw;
  const ww = gap * 0.46;
  const phase = rng.int(0, 1);
  const warpX = Array.from({ length: nw }, (_, q) => m + (q + 0.5) * gap);

  items.push(Rect(m - 16 * S, top - 22 * S, innerW + 32 * S, 12 * S, "fg", 0.85, 6 * S));
  items.push(Multi(warpX.map((x) => [x, top - 10 * S, x, top + innerH]), "muted", ww, 0.5));
  const tails = warpX.map((x) => {
    const len = fringe * (0.55 + 0.4 * rng.next());
    const drift = (rng.next() - 0.5) * gap * 0.8;
    return [x, top + innerH, x + drift * 0.3, top + innerH + len * 0.35, x + drift * 0.8, top + innerH + len * 0.7, x + drift, top + innerH + len].map(r1);
  });
  for (const tail of tails) items.push(Pth(tail, { s: "muted", w: ww * 0.7, a: 0.8, q: true }));

  const sheen = [];
  const knots = [];
  for (let r = 0; r < R; r++) {
    const y = top + r * rowH + (rowH - th) / 2 + (rng.next() - 0.5) * rowH * 0.06;
    const tokens = rows[r] ?? [];
    items.push(Rect(r1(m), r1(y + th * 0.38), r1(innerW), r1(th * 0.24), "space", 0.85, r1(th * 0.12)));
    if (!tokens.length) continue;
    const spans = [];
    for (const tok of tokens) {
      const c0 = Math.min(tok.c, cols);
      const x0 = m + c0 * colW;
      let x1 = m + Math.min(tok.c + tok.n, cols) * colW - colW * 0.12;
      if (x1 - x0 < colW * 0.6) x1 = x0 + colW * 0.6;
      if (x0 >= m + innerW) continue;
      x1 = Math.min(x1, m + innerW);
      const w = x1 - x0;
      const rr = Math.min(th * 0.45, w / 2);
      items.push(Rect(r1(x0), r1(y), r1(w), r1(th), KINDS[tok.k], 0.95, r1(rr)));
      if (w > rr * 2 + S) sheen.push([r1(x0 + rr), r1(y + th * 0.3), r1(x1 - rr), r1(y + th * 0.3)]);
      knots.push(r1(x0 + Math.min(rr, w / 2)), r1(y + th / 2), r1(th * 0.11));
      spans.push([x0, x1]);
    }
    // The warp passes over the weft at every other crossing.
    let s = 0;
    for (let q = 0; q < nw; q++) {
      if ((r + q + phase) % 2 !== 0) continue;
      const x = warpX[q];
      while (s < spans.length && spans[s][1] < x) s++;
      if (s < spans.length && spans[s][0] <= x) items.push(Rect(r1(x - ww / 2), r1(y - S), r1(ww), r1(th + 2 * S), "muted", 0.92, r1(ww * 0.3)));
    }
  }
  if (sheen.length) items.push(Multi(sheen, "hi", Math.max(S, th * 0.1), 0.16));
  if (knots.length) items.push(Dots(knots, { f: "fg", fa: 0.3 }));
  return background(W, H, W / 2, H * 0.4);
}

// --- 3. Constellation: names are stars, linked when they appear side by side -------------------------

function constellation(A, W, H, rng, items, seed) {
  const S = Math.min(W, H) / 1000;
  const cx = W / 2;
  const cy = H / 2;
  let rx = W * 0.46;
  let ry = H * 0.46;
  if (ry > rx * 1.6) ry = rx * 1.6;
  if (rx > ry * 1.6) rx = ry * 1.6;
  const lines = Math.max(1, A.lineCount);
  const arms = rng.int(2, 4);
  const twist = rng.range(2.2, 4.2) * rng.sign();
  const armStart = rng.next() * TAU;
  const at = (r, a) => [cx + Math.cos(a) * r * rx, cy + Math.sin(a) * r * ry];

  // Nebulae along the arms.
  const nebula = [[], [], [], [], [], []];
  for (let i = 0; i < 30; i++) {
    const r = 0.1 + 0.8 * rng.next();
    const a = armStart + (rng.int(0, arms - 1) * TAU) / arms + twist * r + rng.gauss() * 0.2;
    const [x, y] = at(r, a);
    const size = S * rng.range(70, 190);
    const set = i % 2 ? 0 : 3;
    [1, 0.66, 0.4].forEach((k, layer) => nebula[set + layer].push(r1(x), r1(y), r1(size * k)));
  }
  nebula.forEach((list, i) => items.push(Dots(list, { f: i < 3 ? "accent" : "keyword", fa: 0.022 })));
  const field = [];
  for (let i = 0; i < 420; i++) field.push(r1(rng.range(0, W)), r1(rng.range(0, H)), r1(S * rng.range(0.6, 1.8)));
  items.push(Dots(field, { f: "fg", fa: 0.35 }));

  // Dust: every token that is not a name.
  const prep = prepare(A, 2600);
  const R = Math.max(1, prep.rows.length);
  const dust = byKind();
  prep.rows.forEach((row, ri) => {
    for (const tok of row) {
      if (KINDS[tok.k] === "identifier") continue;
      const r = clamp(0.04 + 0.92 * Math.sqrt((ri + 0.5) / R) + rng.gauss() * 0.03, 0.02, 0.98);
      const a = armStart + (rng.int(0, arms - 1) * TAU) / arms + twist * r + rng.gauss() * 0.3;
      const [x, y] = at(r, a);
      dust[KINDS[tok.k]].push(r1(x), r1(y), r1(S * rng.range(0.9, 2.3)));
    }
  });
  for (const kind of VISIBLE) if (dust[kind].length) items.push(Dots(dust[kind], { f: kind, fa: 0.55 }));

  // Stars: the most used names, placed by a hash of the name.
  const order = A.ids.map((_, i) => i).sort((a, b) => A.ids[b].count - A.ids[a].count || A.ids[a].first - A.ids[b].first || a - b);
  const top = order.slice(0, 420);
  const rank = new Map(top.map((id, i) => [id, i]));
  const stars = top.map((id) => {
    const { hash, count, first } = A.ids[id];
    const h = mix32(hash, seed);
    const r = clamp(0.06 + 0.9 * Math.sqrt((first + 0.5) / lines) * (0.85 + 0.3 * ((h >>> 20) / 4096)), 0.04, 0.97);
    const a = armStart + ((h % arms) * TAU) / arms + twist * r + (((h >>> 8) & 0xfff) / 4096 - 0.5) * 0.84 * (1 - r * 0.4);
    const [x, y] = at(r, a);
    return { x, y, size: Math.min(22 * S, S * (1.6 + 2.4 * Math.log2(1 + count))) };
  });

  // Links between names that appear next to each other on a line.
  const pairs = new Map();
  for (const line of A.lines) {
    let prev = -1;
    for (const tok of line) {
      if (tok.id < 0 || !rank.has(tok.id)) continue;
      if (prev >= 0 && prev !== tok.id) {
        const a = Math.min(prev, tok.id);
        const b = Math.max(prev, tok.id);
        const key = a * 1_000_000 + b;
        pairs.set(key, (pairs.get(key) ?? 0) + 1);
      }
      prev = tok.id;
    }
  }
  const links = [...pairs.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 1000);
  const most = links.length ? links[0][1] : 1;
  const buckets = [[], [], []];
  for (const [key, weight] of links) {
    const sa = stars[rank.get(Math.floor(key / 1_000_000))];
    const sb = stars[rank.get(key % 1_000_000)];
    const level = weight / most > 0.5 ? 2 : weight / most > 0.2 ? 1 : 0;
    buckets[level].push([r1(sa.x), r1(sa.y), r1(sb.x), r1(sb.y)]);
  }
  [[0.12, 0.8], [0.24, 1.1], [0.45, 1.5]].forEach(([a, w], i) => {
    if (buckets[i].length) items.push(Multi(buckets[i], "identifier", w * S, a));
  });

  const glow = [];
  const halo = [];
  const core = [];
  for (const s of stars) {
    glow.push(r1(s.x), r1(s.y), r1(s.size * 4.2));
    halo.push(r1(s.x), r1(s.y), r1(s.size * 1.9));
    core.push(r1(s.x), r1(s.y), r1(s.size * 0.9));
  }
  if (stars.length) {
    items.push(Dots(glow, { f: "identifier", fa: 0.1 }));
    items.push(Dots(halo, { f: "identifier", fa: 0.35 }));
    items.push(Dots(core, { f: "hi", fa: 0.95 }));
    const sparks = [];
    for (const s of stars.slice(0, 12)) {
      const len = s.size * 3.5;
      sparks.push([r1(s.x - len), r1(s.y), r1(s.x + len), r1(s.y)], [r1(s.x), r1(s.y - len), r1(s.x), r1(s.y + len)]);
    }
    items.push(Multi(sparks, "hi", 1.3 * S, 0.5));
  }
  return background(W, H);
}

// --- 4. DNA bars: a barcode strip per line, twisted into a double helix --------------------------------

function helix(A, W, H, rng, items) {
  const vertical = H >= W;
  const along = vertical ? H : W;
  const across = vertical ? W : H;
  const S = Math.min(W, H) / 1000;
  const m = along * 0.05;
  const prep = prepare(A, 4000);
  const { rows, rowLen } = group(prep, 200);
  const R = Math.max(1, rows.length);
  const spacing = (along - 2 * m) / R;
  const turnRows = clamp(R / rng.range(2.2, 3.6), 8, 40);
  const dphi = TAU / turnRows;
  const phi0 = rng.next() * TAU;
  const amp = across * 0.24;
  const c = across / 2;
  const pt = (a, b) => (vertical ? [r1(b), r1(a)] : [r1(a), r1(b)]);
  const seg = (a1, b1, a2, b2) => [...pt(a1, b1), ...pt(a2, b2)];

  // Gel lanes on both sides: line length on one side, token count on the other.
  let maxLen = 1;
  let maxTok = 1;
  rows.forEach((row, r) => {
    maxLen = Math.max(maxLen, rowLen[r]);
    maxTok = Math.max(maxTok, row.length);
  });
  const lane = across * 0.15;
  const laneBars = byKind();
  rows.forEach((row, r) => {
    if (!row.length) return;
    const p = m + (r + 0.5) * spacing;
    const tally = new Array(6).fill(0);
    for (const tok of row) tally[tok.k] += tok.n;
    const dominant = VISIBLE[tally.indexOf(Math.max(...tally))];
    const left = across * 0.03;
    const right = across * 0.97;
    laneBars[dominant].push(seg(p, left, p, left + Math.max(S * 4, (lane * rowLen[r]) / maxLen)));
    laneBars[dominant].push(seg(p, right, p, right - Math.max(S * 4, (lane * row.length) / maxTok)));
  });
  for (const kind of VISIBLE) if (laneBars[kind].length) items.push(Multi(laneBars[kind], kind, spacing * 0.55, 0.55));

  const strand = (r, which) => {
    const phi = phi0 + r * dphi;
    const b = c + (which ? 1 : -1) * amp * Math.sin(phi);
    const depth = (which ? -1 : 1) * Math.cos(phi);
    return { a: m + (r + 0.5) * spacing, b, depth };
  };
  const LEVELS = 5;
  const back = Array.from({ length: LEVELS }, () => ({ fg: [], accent: [] }));
  const front = Array.from({ length: LEVELS }, () => ({ fg: [], accent: [] }));
  const nodes = Array.from({ length: LEVELS }, () => []);
  for (let r = 0; r < R; r++) {
    for (const which of [0, 1]) {
      const p0 = strand(r, which);
      const p1 = strand(r + 1, which);
      const depth = (p0.depth + p1.depth) / 2;
      const level = clamp(Math.floor(((depth + 1) / 2) * LEVELS), 0, LEVELS - 1);
      (depth < 0 ? back : front)[level][which ? "fg" : "accent"].push(seg(p0.a, p0.b, p1.a, p1.b));
      nodes[clamp(Math.floor(((p0.depth + 1) / 2) * LEVELS), 0, LEVELS - 1)].push(...pt(p0.a, p0.b), r1(S * (2 + 2.5 * ((p0.depth + 1) / 2))));
    }
  }
  const strandItems = (list) =>
    list.forEach((level, i) => {
      const w = S * (3 + 4 * (i / (LEVELS - 1)));
      const a = 0.3 + 0.6 * (i / (LEVELS - 1));
      if (level.accent.length) items.push(Multi(level.accent, "accent", w, a));
      if (level.fg.length) items.push(Multi(level.fg, "fg", w, a));
    });
  strandItems(back);

  // Rungs: each line split into its tokens, coloured by kind.
  const rungs = [byKind(), byKind(), byKind()];
  rows.forEach((row, r) => {
    if (!row.length) return;
    const A0 = strand(r, 0);
    const B0 = strand(r, 1);
    if (Math.abs(B0.b - A0.b) < 2 * S) return;
    const total = row.reduce((sum, tok) => sum + tok.n, 0);
    const level = clamp(Math.floor(Math.abs(A0.depth) * 3), 0, 2);
    let at = 0;
    for (const tok of row) {
      const t0 = at / total;
      at += tok.n;
      const t1 = at / total;
      const pad = (t1 - t0) * 0.12;
      rungs[level][KINDS[tok.k]].push(seg(A0.a, A0.b + (B0.b - A0.b) * (t0 + pad), A0.a, A0.b + (B0.b - A0.b) * (t1 - pad)));
    }
  });
  rungs.forEach((set, level) => {
    for (const kind of VISIBLE) if (set[kind].length) items.push(Multi(set[kind], kind, spacing * 0.5 * (0.75 + 0.12 * level), 0.55 + 0.18 * level));
  });
  strandItems(front);
  nodes.forEach((list, i) => {
    if (list.length) items.push(Dots(list, { f: "hi", fa: 0.25 + 0.65 * (i / (LEVELS - 1)) }));
  });
  return background(W, H);
}

// --- 5. Flow field: every token releases a particle into a seeded current -----------------------------

const FLOW_WIDTH = Object.freeze({ keyword: 3.4, identifier: 2.2, string: 2.8, number: 3.2, comment: 1.3, operator: 1.6 });

function flow(A, W, H, rng, items, seed) {
  const S = Math.min(W, H) / 1000;
  const m = Math.min(W, H) * 0.07;
  const innerW = W - 2 * m;
  const innerH = H - 2 * m;
  const prep = prepare(A, 1000);
  const R = Math.max(1, prep.rows.length);
  const cols = clamp(prep.maxLen, 30, WRAP);
  const s1 = mix32(seed, 11);
  const s2 = mix32(seed, 23);
  const f = 1 / (Math.min(W, H) * 0.3);
  const swirl = rng.range(1.2, 2.2);
  const base = rng.next() * TAU;
  const field = (x, y) => base + (valueNoise(x * f, y * f, s1) * 0.7 + valueNoise(x * f * 2.2 + 31.7, y * f * 2.2 - 11.3, s2) * 0.3) * TAU * swirl;
  const stepLen = S * 6.5;
  const lo = m * 0.4;
  const trails = byKind();
  const heads = byKind();
  const copies = clamp(Math.round(700 / Math.max(1, prep.count)), 1, 6);
  prep.rows.forEach((row, r) => {
    for (const tok of row) for (let copy = 0; copy < copies; copy++) {
      const spread = copy ? 3 : 0.8;
      let x = m + clamp((tok.c + tok.n / 2) / cols, 0, 1) * innerW + (rng.next() - 0.5) * (innerW / cols) * spread;
      let y = m + ((r + 0.5) / R) * innerH + (rng.next() - 0.5) * (innerH / R) * spread;
      const kind = KINDS[tok.k];
      const pts = [r1(x), r1(y)];
      const steps = clamp(Math.round(14 + tok.n * 4), 14, 80);
      for (let s = 0; s < steps; s++) {
        const a = field(x, y);
        x += Math.cos(a) * stepLen;
        y += Math.sin(a) * stepLen;
        if (x < lo || x > W - lo || y < lo || y > H - lo) break;
        pts.push(r1(x), r1(y));
      }
      if (pts.length >= 4) trails[kind].push(pts);
      if (!copy) heads[kind].push(pts[0], pts[1], r1(FLOW_WIDTH[kind] * S * 0.9));
    }
  });
  for (const kind of VISIBLE) if (trails[kind].length) items.push(Multi(trails[kind], kind, FLOW_WIDTH[kind] * S, 0.7));
  for (const kind of VISIBLE) if (heads[kind].length) items.push(Dots(heads[kind], { f: kind, fa: 0.9 }));
  return background(W, H);
}

// --- 6. Circuit board: every line is a trace, keywords make it jog, strings leave vias -----------------

function circuit(A, W, H, rng, items) {
  const S = Math.min(W, H) / 1000;
  const m = Math.min(W, H) * 0.07;
  const innerW = W - 2 * m;
  const innerH = H - 2 * m;
  const prep = prepare(A, 3000);
  const { rows } = group(prep, H > W ? 90 : 60);
  const R = Math.max(1, rows.length);
  const rowGap = innerH / R;
  const g = Math.min(rowGap * 0.8, S * 26);
  const cols = clamp(prep.maxLen, 30, WRAP);
  const unit = innerW / cols;

  const sp = Math.max(g * 1.6, S * 26);
  const grid = [];
  for (let y = sp / 2; y < H && grid.length < 18000; y += sp) for (let x = sp / 2; x < W; x += sp) grid.push(r1(x), r1(y), r1(S * 1.5));
  items.push(Dots(grid, { f: "muted", fa: 0.22 }));

  const traces = [];
  const cores = byKind();
  const vias = byKind();
  const pads = [];
  const ends = [];
  const endDots = [];
  const bus = [];
  const fingers = [];
  rows.forEach((row, r) => {
    if (!row.length) return;
    let y = m + (r + 0.5) * rowGap;
    let x = m + Math.min(row[0].c, cols) * unit;
    let lane = 0;
    const pts = [r1(x), r1(y)];
    ends.push(r1(x), r1(y), r1(g * 0.32));
    for (const tok of row) {
      let target = m + Math.min(tok.c + tok.n, cols) * unit;
      if (target <= x) target = x + unit * 0.5;
      const kind = KINDS[tok.k];
      const piece = [r1(x), r1(y)];
      if (kind === "keyword" && rng.next() < 0.85) {
        const next = lane === 0 ? rng.sign() : 0;
        const dy = (next - lane) * rowGap * 0.32;
        const jog = Math.min(Math.abs(dy), Math.max(0, target - x));
        if (jog > 0) {
          x += jog;
          y += Math.sign(dy) * jog;
          lane = next;
          pts.push(r1(x), r1(y));
          piece.push(r1(x), r1(y));
        }
      }
      x = Math.max(x, target);
      pts.push(r1(x), r1(y));
      piece.push(r1(x), r1(y));
      cores[kind].push(piece);
      if (kind === "string") vias[kind].push(r1(x), r1(y), r1(g * 0.2));
      if (kind === "number") pads.push(r1(x), r1(y), r1(g * 0.17));
    }
    traces.push(pts);
    ends.push(r1(x), r1(y), r1(g * 0.32));
    endDots.push(r1(x), r1(y), r1(g * 0.12));
    // Route on to a gold finger at the right edge.
    const edge = W - m * 0.55;
    if (edge - x > g) {
      const home = m + (r + 0.5) * rowGap;
      const dy = home - y;
      const jog = Math.min(Math.abs(dy), Math.max(0, edge - x - g));
      bus.push([r1(x), r1(y), r1(x + jog), r1(y + Math.sign(dy) * jog), r1(edge), r1(y + Math.sign(dy) * jog)]);
      fingers.push(Rect(r1(edge), r1(y + Math.sign(dy) * jog - g * 0.32), r1(m * 0.55 - S * 4), r1(g * 0.64), "accent", 0.85, r1(g * 0.12)));
    }
  });
  if (bus.length) items.push(Multi(bus, "muted", g * 0.16, 0.7));
  for (const finger of fingers) items.push(finger);
  if (traces.length) items.push(Multi(traces, "muted", g * 0.34, 0.9));
  for (const kind of VISIBLE) if (cores[kind].length) items.push(Multi(cores[kind], kind, g * 0.13, 0.95));
  if (vias.string.length) items.push(Dots(vias.string, { f: "bg", fa: 1, s: "string", w: g * 0.09, a: 1 }));
  if (pads.length) items.push(Dots(pads, { f: "number", fa: 1 }));
  if (ends.length) items.push(Dots(ends, { f: "bg", fa: 1, s: "fg", w: g * 0.1, a: 0.9 }));
  if (endDots.length) items.push(Dots(endDots, { f: "accent", fa: 1 }));
  return background(W, H);
}

const BUILDERS = Object.freeze({ web: codeWeb, weave, stars: constellation, helix, flow, circuit });

/**
 * Builds the scene for an analysis and settings { style, palette, size, variation }.
 * Returns { width, height, palette, background, items, seed }.
 */
export function buildArt(A, { style = "web", palette = "midnight", size = "square", variation = 0 } = {}) {
  const st = STYLES.includes(style) ? style : "web";
  const [W, H] = SIZES[size] ?? SIZES.square;
  const seed = artSeed(A.hash, st, variation);
  const rng = createRng(seed);
  const items = [];
  const bg = BUILDERS[st](A, W, H, rng, items, seed);
  return { width: W, height: H, palette, background: bg, items, seed };
}
