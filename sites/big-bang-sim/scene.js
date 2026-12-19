// The picture as data: which things exist where, as a function of the clock's time. Pure and
// deterministic (a seeded generator instead of the built-in random numbers), so the same time always gives the same
// picture. Positions are fractions of the picture's width and height. render.js draws it.
//
// What the picture is and is not: an illustration of a comoving patch (it grows with the
// expansion, so things stay put on the screen), not to scale, with the numbers of particles only
// roughly in proportion: every group of 16 nucleons ends as 12 single protons and one helium-4
// nucleus (a quarter of the mass in helium), and starts with as many neutrons as protons, most of
// which turn into protons before the nuclei form (about 1 neutron for 7 protons by then).
import { JULIAN_YEAR } from "./constants.js?v=018340d604";

const years = (n) => Math.log10(n * JULIAN_YEAR);
export const T_RECOMBINATION = years(380_000);
export const T_END = 17.64;
export const DEFAULT_SEED = 20261219;

/** A small seeded generator of numbers in [0, 1) (mulberry32). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** 0 below a, 1 above b, smooth between. Not a number: 0. */
export function smooth(a, b, x) {
  if (!(typeof x === "number") || Number.isNaN(x)) return 0;
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// Background colour by time: [log10 seconds, r, g, b]. Before 10⁻³² s no temperature is known, so
// the background is a neutral dark. Later it follows the colour of a glowing body of the
// temperature at that time only loosely (blue-white when very hot, white near 10 000 K, orange
// near 3 000 K, a dull red glow near 1 500 K, then dark) and dimmed so that the particles stay visible.
export const BACKGROUND_STOPS = Object.freeze([
  [-44, 20, 18, 32],
  [-32.6, 22, 20, 40],
  [-31.6, 128, 150, 222],
  [11.3, 138, 156, 222],
  [12.2, 196, 190, 186],
  [12.7, 206, 160, 96],
  [T_RECOMBINATION, 178, 96, 40],
  [13.5, 92, 34, 20],
  [14.0, 30, 14, 18],
  [14.6, 7, 8, 18],
  [18, 5, 6, 16],
]);

/** The background colour at a time as [r, g, b] (0–255, whole numbers). */
export function backgroundColor(logT) {
  const stops = BACKGROUND_STOPS;
  const x = typeof logT === "number" && !Number.isNaN(logT) ? logT : stops[0][0];
  if (x <= stops[0][0]) return stops[0].slice(1);
  for (let i = 1; i < stops.length; i += 1) {
    if (x <= stops[i][0]) {
      const [x0, ...c0] = stops[i - 1];
      const [x1, ...c1] = stops[i];
      const f = (x - x0) / (x1 - x0);
      return c0.map((v, k) => Math.round(v + f * (c1[k] - v)));
    }
  }
  return stops[stops.length - 1].slice(1);
}

/** How visible each layer of the picture is at a time (0–1), and how far the slow changes have come. */
export function layers(logT) {
  const x = typeof logT === "number" && !Number.isNaN(logT) ? logT : -44;
  const hot = smooth(-12.6, -11.3, x); // known particles replace the anonymous soup
  const atomsGone = smooth(13.4, 14.1, x); // the view widens: single atoms give way to specks of gas
  return {
    unknown: 1 - smooth(-36.4, -35.6, x),
    grid: smooth(-36.4, -35.6, x) * (1 - smooth(-32.6, -31.6, x)),
    stretch: clamp01((x + 36) / 4), // how far inflation's stretching has come
    soup: smooth(-32.6, -31.6, x) * (1 - hot),
    quarks: hot * (1 - smooth(-4.3, -3.2, x)), // the triangles fade once they sit inside a nucleon
    gluons: hot * (1 - smooth(-5, -4.3, x)),
    bind: smooth(-5, -4.3, x), // quarks gathering three by three
    nucleons: smooth(-4.7, -4.2, x) * (1 - atomsGone),
    electrons: hot * (1 - atomsGone),
    photons: hot * (1 - smooth(13.6, 14.5, x)),
    glow: smooth(2.6, 4, x) * (1 - smooth(12.9, 13.25, x)),
    rings: 1 - atomsGone,
    matter: smooth(13.4, 14.2, x),
    growth: clamp01((x - 13.5) / (T_END - 13.5)) ** 1.6, // how far gravity has gathered the matter
  };
}

/** 0–1: how far a change that starts at `start` and takes `duration` decades has come. */
export const progress = (logT, start, duration) => smooth(start, start + duration, logT);

function shuffled(items, random) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function nearestOnSegment(px, py, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1e-9;
  const f = clamp01(((px - a.x) * dx + (py - a.y) * dy) / len2);
  return { x: a.x + f * dx, y: a.y + f * dy, f };
}

export const GROUP_SIZE = 16;
export const MAX_GROUPS = 6;

/**
 * Builds the scene. groups: how many groups of 16 nucleons (1–6; fewer on small screens);
 * specks: how many specks of matter for the late universe (50–900).
 */
export function makeScene({ seed = DEFAULT_SEED, groups = 5, specks = 520 } = {}) {
  const g = Math.min(MAX_GROUPS, Math.max(1, Math.round(Number(groups)) || 1));
  const m = Math.min(900, Math.max(50, Math.round(Number(specks)) || 50));
  const random = mulberry32(seed);
  const between = (a, b) => a + random() * (b - a);

  // --- Nucleons on a jittered grid, so that they do not overlap --------------------------------------
  const count = g * GROUP_SIZE;
  const cols = Math.ceil(Math.sqrt(count * 1.6));
  const rows = Math.ceil(count / cols);
  const cells = shuffled(Array.from({ length: cols * rows }, (_, i) => i), random).slice(0, count);
  const nucleons = cells.map((cell, i) => {
    const slot = i % GROUP_SIZE;
    const x = ((cell % cols) + 0.5 + between(-0.22, 0.22)) / cols;
    const y = (Math.floor(cell / cols) + 0.5 + between(-0.22, 0.22)) / rows;
    // Slots 0–1: protons that end up in helium. 2–3: neutrons that end up in helium. 4–9: start as
    // neutrons and turn into protons (five while the neutrinos still collide, the sixth by decay).
    // 10–15: protons throughout.
    const turnsAt = slot >= 4 && slot <= 8 ? between(-2.6, 0.2) : slot === 9 ? between(0.5, 1.6) : null;
    return {
      x,
      y,
      group: Math.floor(i / GROUP_SIZE),
      slot,
      inHelium: slot < 4,
      neutronForever: slot === 2 || slot === 3,
      turnsAt,
      phase: between(0, Math.PI * 2),
      rate: between(0.7, 1.6),
      quarks: [0, 1, 2].map(() => ({ dx: between(-0.13, 0.13), dy: between(-0.16, 0.16), phase: between(0, Math.PI * 2), rate: between(1.2, 2.6) })),
    };
  });
  // Each helium nucleus forms where its first member is, at its own moment during nucleosynthesis.
  const helium = Array.from({ length: g }, (_, group) => {
    const members = nucleons.map((n, i) => ({ n, i })).filter(({ n }) => n.group === group && n.inHelium).map(({ i }) => i);
    const first = nucleons[members[0]];
    return { members, x: first.x, y: first.y, formsAt: between(1.05, 1.55) };
  });

  // --- Electrons: one for every proton, free until the atoms form -----------------------------------
  const electrons = [];
  nucleons.forEach((n, i) => {
    if (n.neutronForever) return;
    electrons.push({ x: between(0.03, 0.97), y: between(0.04, 0.96), nucleon: i, bindsAt: between(12.9, 13.2), phase: between(0, Math.PI * 2), rate: between(1.4, 3) });
  });

  // --- Light -----------------------------------------------------------------------------------------
  const photons = Array.from({ length: Math.round(count * 0.45) }, () => ({
    x: between(0.03, 0.97),
    y: between(0.04, 0.96),
    angle: between(0, Math.PI * 2),
    releasedAt: between(12.95, 13.25),
    seed: Math.floor(between(0, 1e6)),
    phase: between(0, 1),
  }));

  // --- The anonymous soup and the gluons -------------------------------------------------------------
  const soup = Array.from({ length: count * 2 }, () => ({ x: between(0.02, 0.98), y: between(0.03, 0.97), phase: between(0, Math.PI * 2), rate: between(1.5, 3.5), size: between(0.6, 1.1) }));
  const gluons = Array.from({ length: Math.round(count * 0.4) }, () => ({ x: between(0.04, 0.96), y: between(0.05, 0.95), angle: between(0, Math.PI), phase: between(0, Math.PI * 2), rate: between(1, 2.4) }));
  const glow = Array.from({ length: 9 }, () => ({ x: between(0, 1), y: between(0, 1), r: between(0.25, 0.5), phase: between(0, Math.PI * 2), rate: between(0.15, 0.4) }));

  // --- The late universe: specks of matter that gravity gathers into a web --------------------------
  const NODE_COLS = 4;
  const NODE_ROWS = 3;
  const nodes = [];
  for (let r = 0; r < NODE_ROWS; r += 1) {
    for (let c = 0; c < NODE_COLS; c += 1) {
      nodes.push({ x: (c + 0.5 + between(-0.33, 0.33)) / NODE_COLS, y: (r + 0.5 + between(-0.33, 0.33)) / NODE_ROWS });
    }
  }
  const edgeKeys = new Set();
  nodes.forEach((node, i) => {
    const near = nodes.map((other, j) => ({ j, d: Math.hypot(other.x - node.x, other.y - node.y) })).filter(({ j }) => j !== i).sort((a, b) => a.d - b.d).slice(0, 3);
    for (const { j } of near) edgeKeys.add(i < j ? `${i}-${j}` : `${j}-${i}`);
  });
  const edges = [...edgeKeys].sort().map((key) => key.split("-").map(Number));

  const matter = Array.from({ length: m }, () => {
    const x = between(0, 1);
    const y = between(0, 1);
    // The nearest point of the web; the speck moves most of the way there, and a little along the
    // thread towards the nearer knot.
    let best = null;
    for (const [a, b] of edges) {
      const q = nearestOnSegment(x, y, nodes[a], nodes[b]);
      const d = Math.hypot(q.x - x, q.y - y);
      if (!best || d < best.d) best = { d, q, a, b };
    }
    const knot = best.q.f < 0.5 ? nodes[best.a] : nodes[best.b];
    const pull = between(0.5, 0.96);
    const along = between(0, 0.3);
    const qx = best.q.x + (knot.x - best.q.x) * along;
    const qy = best.q.y + (knot.y - best.q.y) * along;
    const tx = x + (qx - x) * pull + between(-0.012, 0.012);
    const ty = y + (qy - y) * pull + between(-0.012, 0.012);
    return { x, y, tx, ty, toKnot: Math.hypot(knot.x - tx, knot.y - ty), size: between(0.6, 1.2), phase: between(0, Math.PI * 2) };
  });

  // Stars light up first where the matter ends up densest (nearest a knot).
  const order = matter.map((speck, i) => ({ i, d: speck.toKnot })).sort((a, b) => a.d - b.d);
  const starCount = Math.min(order.length, Math.round(m / 13));
  const stars = order.slice(0, starCount).map(({ i }, rank) => ({
    speck: i,
    lightsAt: rank < 8 ? between(15.5, 15.76) : between(15.8, 16.9),
    phase: between(0, Math.PI * 2),
    size: between(0.8, 1.3),
  }));
  const galaxies = [
    ...nodes.map((node) => ({ x: node.x, y: node.y, size: between(1, 1.5) })),
    ...edges.map(([a, b]) => {
      const f = between(0.35, 0.65);
      return { x: nodes[a].x + (nodes[b].x - nodes[a].x) * f, y: nodes[a].y + (nodes[b].y - nodes[a].y) * f, size: between(0.6, 0.9) };
    }),
  ].map((galaxy) => ({ ...galaxy, formsAt: between(16.2, 16.9), angle: between(0, Math.PI * 2), turn: random() < 0.5 ? 1 : -1 }));

  return { seed, groups: g, nucleons, helium, electrons, photons, soup, gluons, glow, nodes, edges, matter, stars, galaxies };
}

/** Is nucleon n a neutron at this time? Returns 0 (proton) to 1 (neutron), smooth across the change. */
export function neutronShare(n, logT) {
  if (n.neutronForever) return 1;
  if (n.turnsAt === null) return 0;
  return 1 - smooth(n.turnsAt - 0.15, n.turnsAt + 0.15, logT);
}

/** What the picture contains at a time, as counts (for the tests and the text summary). */
export function census(scene, logT) {
  let protons = 0;
  let neutrons = 0;
  for (const n of scene.nucleons) {
    if (neutronShare(n, logT) >= 0.5) neutrons += 1;
    else protons += 1;
  }
  const formed = scene.helium.filter((h) => progress(logT, h.formsAt, 0.6) >= 0.5);
  const heliumNuclei = formed.length;
  const heliumNucleons = formed.reduce((sum, h) => sum + h.members.length, 0);
  const heliumNeutrons = formed.reduce((sum, h) => sum + h.members.filter((i) => neutronShare(scene.nucleons[i], logT) >= 0.5).length, 0);
  const atoms = scene.electrons.filter((e) => progress(logT, e.bindsAt, 0.08) >= 0.5).length;
  return {
    protons,
    neutrons,
    heliumNuclei,
    heliumNucleons,
    heliumNeutrons,
    heliumMassShare: heliumNucleons / scene.nucleons.length, // nucleons weigh nearly the same
    boundElectrons: atoms,
    stars: scene.stars.filter((s) => logT >= s.lightsAt).length,
    galaxies: scene.galaxies.filter((gx) => logT >= gx.formsAt).length,
  };
}
