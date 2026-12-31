// Bridges as trusses: straight bars that meet in joints. Lengths in metres, forces in kN.
// Points sit on a grid of 4 m and are written [column, row]; row 0 is the road.
export const CELL = 4;
const G = 9.81;
/** area m², E and strength in kN/m² (= kPa), inertia m⁴ for buckling, weight kN/m, cost per metre, longest bar in metres. */
export const MATERIALS = Object.freeze({
  wood: { area: 0.04, E: 11e6, strength: 18e3, inertia: 1.333e-4, weight: (500 * 0.04 * G) / 1000, cost: 10, longest: 6 },
  steel: { area: 0.006, E: 210e6, strength: 235e3, inertia: 2e-5, weight: (7850 * 0.006 * G) / 1000, cost: 35, longest: 12 },
  cable: { area: 0.003, E: 160e6, strength: 600e3, inertia: 0, weight: (7850 * 0.003 * G) / 1000, cost: 25, longest: 60 },
});
/** The road itself is a chain of steel girders with asphalt on top. It carries load only along its own length. */
const DECK = { area: 0.02, E: 210e6, strength: 235e3, inertia: 1e-4, weight: 3 };
export const TRUCK = Object.freeze({ length: 6, front: 0.35 });
export const MARGIN = 6; // metres of road on each bank that the truck starts from

/** span in columns; rows [lowest, highest]; supports besides the two ends of the road; free: columns where nothing may be below the road. */
export const LEVELS = Object.freeze([
  { id: "brook", span: 3, tons: 12, rows: [-1, 2], supports: [], good: 600, best: 320 },
  { id: "river", span: 5, tons: 25, rows: [-2, 2], supports: [[0, -1], [5, -1]], good: 1200, best: 620 },
  { id: "ravine", span: 7, tons: 40, rows: [-1, 3], supports: [], good: 3000, best: 1400 },
  { id: "ships", span: 8, tons: 50, rows: [0, 3], supports: [[0, 3], [8, 3]], good: 3000, best: 1900 },
  { id: "sound", span: 10, tons: 60, rows: [-2, 4], supports: [[0, -2], [10, -2], [0, 4], [10, 4]], good: 4600, best: 3100 },
]);
export const key = ([x, y]) => `${x},${y}`;
export const same = (m, a, b) => (key(m.a) === key(a) && key(m.b) === key(b)) || (key(m.a) === key(b) && key(m.b) === key(a));
export const lengthOf = (m) => Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]) * CELL;
const spec = (m) => (m.kind === "deck" ? DECK : MATERIALS[m.kind]);
export const deck = (level) => Array.from({ length: level.span }, (_, i) => ({ a: [i, 0], b: [i + 1, 0], kind: "deck" }));
export const fixed = (level) => new Set([[0, 0], [level.span, 0], ...level.supports].map(key));
export const cost = (bars) => bars.reduce((s, m) => s + lengthOf(m) * MATERIALS[m.kind].cost, 0);
export const weight = (bars) => bars.reduce((s, m) => s + lengthOf(m) * MATERIALS[m.kind].weight, 0) / G; // tonnes

/** Why a bar may not be built; null when it may. */
export function refuse(level, bars, a, b, kind) {
  const inside = ([x, y]) => x >= 0 && x <= level.span && y >= level.rows[0] && y <= level.rows[1];
  if (!MATERIALS[kind] || ![a, b].every((p) => p.length === 2 && p.every(Number.isInteger) && inside(p))) return "outside";
  if (key(a) === key(b)) return "same";
  if (a[1] === 0 && b[1] === 0) return "road";
  if (lengthOf({ a, b }) > MATERIALS[kind].longest) return "long";
  // A bar straight through another point would skip the joint there.
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const steps = gcd(Math.abs(dx), Math.abs(dy));
  if (steps > 1 && kind !== "cable") return "through";
  if (bars.some((m) => same(m, a, b))) return "exists";
  return null;
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/** How much a bar can take, in kN: pulled apart, and pushed together (where long slim bars buckle, as Euler showed). */
export function limits(m) {
  const s = spec(m);
  const L = lengthOf(m);
  const crush = s.area * s.strength;
  const buckle = (Math.PI ** 2 * s.E * s.inertia) / L ** 2;
  return { pull: crush, push: Math.min(crush, buckle), buckles: buckle < crush };
}

/** Where the wheels press. x is the front of the truck, in metres from the left end of the bridge. */
export function wheels(level, x, tons) {
  const all = tons * G;
  return [[x, all * TRUCK.front], [x - TRUCK.length, all * (1 - TRUCK.front)]].filter(([at]) => at > 0 && at < level.span * CELL);
}

/** Solves K·u = f by Cholesky. Returns null when something can move freely. */
function solveSystem(K, f, n) {
  const L = K;
  let most = 0;
  for (let i = 0; i < n; i += 1) most = Math.max(most, K[i * n + i]);
  for (let j = 0; j < n; j += 1) {
    let d = L[j * n + j];
    for (let k = 0; k < j; k += 1) d -= L[j * n + k] ** 2;
    if (d <= most * 1e-9) return null;
    const root = Math.sqrt(d);
    L[j * n + j] = root;
    for (let i = j + 1; i < n; i += 1) {
      let s = L[i * n + j];
      for (let k = 0; k < j; k += 1) s -= L[i * n + k] * L[j * n + k];
      L[i * n + j] = s / root;
    }
  }
  const u = Float64Array.from(f);
  for (let i = 0; i < n; i += 1) {
    for (let k = 0; k < i; k += 1) u[i] -= L[i * n + k] * u[k];
    u[i] /= L[i * n + i];
  }
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let k = i + 1; k < n; k += 1) u[i] -= L[k * n + i] * u[k];
    u[i] /= L[i * n + i];
  }
  return u;
}
/** Forces in every bar with the truck at x (null: no truck). bars include the road. Positive force: pulled. */
export function analyse(level, bars, x, tons) {
  const all = [...deck(level).filter((_, i) => !bars.noRoad?.has(i)), ...bars];
  const held = fixed(level);
  const points = new Map();
  for (const m of all) for (const p of [m.a, m.b]) if (!points.has(key(p))) points.set(key(p), { p, i: -1, load: 0 });
  let n = 0;
  for (const [id, v] of points) if (!held.has(id)) {
    v.i = n;
    n += 2;
  }
  for (const m of all) for (const p of [m.a, m.b]) points.get(key(p)).load += (spec(m).weight * lengthOf(m)) / 2;
  if (x !== null) for (const [at, force] of wheels(level, x, tons)) {
    const c = Math.min(level.span - 1, Math.floor(at / CELL));
    const part = at / CELL - c;
    if (points.has(`${c},0`)) points.get(`${c},0`).load += force * (1 - part);
    if (points.has(`${c + 1},0`)) points.get(`${c + 1},0`).load += force * part;
  }
  const slack = new Set();
  for (let round = 0; round < 12; round += 1) {
    const K = new Float64Array(n * n);
    const f = new Float64Array(n);
    for (const { i, load } of points.values()) if (i >= 0) f[i + 1] = -load;
    all.forEach((m, k) => {
      if (slack.has(k)) return;
      const L = lengthOf(m);
      const [c, s] = [((m.b[0] - m.a[0]) * CELL) / L, ((m.b[1] - m.a[1]) * CELL) / L];
      const stiff = (spec(m).E * spec(m).area) / L;
      const at = [points.get(key(m.a)).i, points.get(key(m.b)).i];
      const v = [c, s];
      for (let p = 0; p < 2; p += 1) for (let q = 0; q < 2; q += 1) {
        if (at[p] < 0 || at[q] < 0) continue;
        for (let r = 0; r < 2; r += 1) for (let w = 0; w < 2; w += 1) K[(at[p] + r) * n + at[q] + w] += (p === q ? 1 : -1) * stiff * v[r] * v[w];
      }
    });
    const u = n ? solveSystem(K, f, n) : new Float64Array(0);
    if (!u) return { stable: false, bars: all.map((m) => ({ ...m, force: 0, use: 0 })), move: new Map(), worst: -1, sag: 0 };
    const move = new Map([...points].map(([id, { i }]) => [id, i < 0 ? [0, 0] : [u[i], u[i + 1]]]));
    const forces = all.map((m, k) => {
      if (slack.has(k)) return 0;
      const L = lengthOf(m);
      const [ua, ub] = [move.get(key(m.a)), move.get(key(m.b))];
      return (((spec(m).E * spec(m).area) / L) * ((ub[0] - ua[0]) * (m.b[0] - m.a[0]) + (ub[1] - ua[1]) * (m.b[1] - m.a[1])) * CELL) / L;
    });
    // A cable cannot push. Take the ones that would and try again without them.
    const loose = all.map((_, k) => k).filter((k) => all[k].kind === "cable" && !slack.has(k) && forces[k] < -1e-6);
    if (loose.length) {
      for (const k of loose) slack.add(k);
      continue;
    }
    const out = all.map((m, k) => {
      const l = limits(m);
      return { ...m, force: forces[k], use: forces[k] >= 0 ? forces[k] / l.pull : -forces[k] / l.push, slack: slack.has(k) };
    });
    let worst = -1;
    out.forEach((m, k) => { if (m.use > (out[worst]?.use ?? 1e-9)) worst = k; });
    return { stable: true, bars: out, move, worst, sag: Math.max(0, ...[...move.values()].map(([, y]) => -y)) };
  }
  return { stable: false, bars: all.map((m) => ({ ...m, force: 0, use: 0 })), move: new Map(), worst: -1, sag: 0 };
}
/** The hardest moment while the truck drives across. */
export function crossing(level, bars, tons, step = 0.5) {
  let hardest = { use: 0, x: null, stable: true, sag: 0, worst: null };
  for (let x = 0; x <= level.span * CELL + TRUCK.length; x += step) {
    const r = analyse(level, bars, x, tons);
    if (!r.stable) return { use: Infinity, x, stable: false, sag: 0, worst: null };
    const use = r.bars[r.worst]?.use ?? 0;
    if (use > hardest.use) hardest = { ...hardest, use, x, worst: r.bars[r.worst] };
    hardest.sag = Math.max(hardest.sag, r.sag);
  }
  return hardest;
}
/** Which bars and pieces of road are gone after bar k of `analysis.bars` broke. */
export function without(level, bars, broken) {
  const road = deck(level).findIndex((d) => same(d, broken.a, broken.b));
  const left = bars.filter((m) => !same(m, broken.a, broken.b));
  left.noRoad = new Set(bars.noRoad ?? []);
  if (broken.kind === "deck") left.noRoad.add(road);
  return left;
}
/** 0: broke. 1: held. 2: held within the budget. 3: held and cheap. */
export const stars = (level, bars, held) => (!held ? 0 : cost(bars) <= level.best ? 3 : cost(bars) <= level.good ? 2 : 1);

// ---- Examples ---------------------------------------------------------------------------------------

const bar = (kind) => (ax, ay, bx, by) => ({ a: [ax, ay], b: [bx, by], kind });
/** Known kinds of bridges that fit the level. */
export const EXAMPLES = Object.freeze({
  /** Slanting bars that lean towards the middle are pulled, the upright ones pushed. */
  pratt(level, kind) {
    const m = bar(kind);
    const n = level.span;
    const out = [];
    for (let i = 1; i < n; i += 1) {
      out.push(m(i, 0, i, 1));
      if (i < n - 1) out.push(m(i, 1, i + 1, 1));
    }
    out.push(m(0, 0, 1, 1), m(n, 0, n - 1, 1));
    for (let i = 1; i < n - 1; i += 1) out.push(i < (n - 1) / 2 ? m(i, 1, i + 1, 0) : m(i + 1, 1, i, 0));
    return out;
  },
  /** The other way round: here the slanting bars are pushed. */
  howe(level, kind) {
    const m = bar(kind);
    const n = level.span;
    const out = EXAMPLES.pratt(level, kind).filter((b) => !(b.a[0] !== b.b[0] && b.a[1] !== b.b[1]));
    out.push(m(0, 0, 1, 1), m(n, 0, n - 1, 1));
    for (let i = 1; i < n - 1; i += 1) out.push(i < (n - 1) / 2 ? m(i, 0, i + 1, 1) : m(i + 1, 0, i, 1));
    return out;
  },
  /** Legs from the banks hold the road from below. */
  legs(level, kind) {
    const m = bar(kind);
    const n = level.span;
    const out = [m(0, -1, 1, 0), m(n, -1, n - 1, 0)];
    if (n > 3) {
      out.push(m(0, -1, 1, -1), m(n, -1, n - 1, -1), m(1, -1, 1, 0), m(n - 1, -1, n - 1, 0));
      for (let i = 1; i < n - 1; i += 1) out.push(m(i, -1, i + 1, -1), i < (n - 1) / 2 ? m(i, -1, i + 1, 0) : m(i + 1, -1, i, 0));
      for (let i = 2; i < n - 1; i += 1) out.push(m(i, -1, i, 0));
    }
    return out;
  },
  /** Every point of the road hangs in its own cable from the nearest tower. */
  cables(level) {
    const n = level.span;
    const top = Math.max(...level.supports.map(([, y]) => y));
    return Array.from({ length: n - 1 }, (_, i) => i + 1).map((i) => bar("cable")(i, 0, i <= n / 2 ? 0 : n, top));
  },
});
export function examples(level) {
  const has = (y) => level.supports.some((s) => (y < 0 ? s[1] === -1 : s[1] > 0));
  return ["pratt", "howe", ...(has(-1) ? ["legs"] : []), ...(has(1) ? ["cables"] : [])];
}
