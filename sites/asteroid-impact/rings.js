// How the damage rings look and where their labels go: colour scales and dash patterns per
// category, which rings are drawn, label placement without overlaps, which rings the animation has
// reached, the close-up's zoom steps and the scale bar. Pure, no DOM.
import { CATEGORIES, LEVEL_DEFS } from "./effects.js?v=97cab7d1bb";
import { CLOSE_KM } from "./geo.js?v=97cab7d1bb";

/**
 * One dash pattern per category (CSS px), so the rings can be told apart without colour:
 * crater and fireball solid, heat dash-dot, air blast dashed, earthquake dotted, ejecta dash-dot-dot.
 */
export const CAT_DASH = Object.freeze({
  crater: Object.freeze([]),
  heat: Object.freeze([8, 3, 2, 3]),
  blast: Object.freeze([10, 4]),
  quake: Object.freeze([2, 3]),
  ejecta: Object.freeze([6, 3, 2, 3, 2, 3]),
});

/** Number of levels in each category (for the colour scale). */
export const CAT_SIZE = Object.freeze(Object.fromEntries(CATEGORIES.map((c) => [c, LEVEL_DEFS.filter((d) => d.cat === c).length])));

/** "#rgb" or "#rrggbb" to [r, g, b]; null for anything else. */
export function parseHex(text) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(text ?? "").trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

/** The colour a fraction t (0–1) of the way from a to b (both hex), as "#rrggbb". */
export function mixHex(a, b, t) {
  const x = parseHex(a) ?? [136, 136, 136];
  const y = parseHex(b) ?? [136, 136, 136];
  const k = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0));
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Where a level sits on its category's colour scale: 1 for the strongest level (the smallest ring),
 * 0 for the weakest.
 */
export function strength(def) {
  const n = CAT_SIZE[def.cat] ?? 1;
  return n > 1 ? 1 - def.rank / (n - 1) : 1;
}

/** The colour of a level from its category's { weak, strong } colours (hex). */
export const levelColour = (def, scale) => mixHex(scale.weak, scale.strong, strength(def));

/**
 * The levels drawn in "All levels": those that occur, whose category is on and that are not
 * switched off one by one. Largest first, so small rings are drawn on top.
 */
export function drawnLevels(levels, cats, off) {
  return levels.filter((l) => l.status === "ok" && cats[l.cat] && !off.has(l.id)).sort((a, b) => b.radius - a.radius || b.rank - a.rank);
}

const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Places map labels without overlaps. `items` come in priority order as
 *   { id, w, h, anchors: [[x, y], ...] }
 * and each is centred on the first anchor where its box, grown by `gap` on every side, stays inside
 * the map and overlaps neither an obstacle nor a label placed before it. Labels that fit nowhere
 * are left out. Returns [{ id, x, y, w, h }] with the box's top-left corner.
 */
export function placeLabels(items, { width, height, obstacles = [], gap = 2 }) {
  const placed = [];
  const taken = obstacles.map((o) => ({ ...o }));
  for (const item of items) {
    for (const [ax, ay] of item.anchors) {
      if (!Number.isFinite(ax) || !Number.isFinite(ay)) continue;
      const box = { x: ax - item.w / 2 - gap, y: ay - item.h / 2 - gap, w: item.w + 2 * gap, h: item.h + 2 * gap };
      if (box.x < 0 || box.y < 0 || box.x + box.w > width || box.y + box.h > height) continue;
      if (taken.some((t) => overlaps(box, t))) continue;
      taken.push(box);
      placed.push({ id: item.id, x: ax - item.w / 2, y: ay - item.h / 2, w: item.w, h: item.h });
      break;
    }
  }
  return placed;
}

/**
 * The ids of the rings the animation has reached in `frame` (from anim.js): nothing during the
 * entry; crater, fireball and heat at the flash; air blast, earthquake and ejecta rings once their
 * front has passed them. `rings` are { id, cat, radius } (levels, or main zones with their
 * category).
 */
export function litRings(rings, frame) {
  const lit = new Set();
  if (!frame || frame.phase === "entry") return lit;
  for (const r of rings) {
    const front = r.cat === "blast" ? frame.blast : r.cat === "quake" ? frame.seismic : r.cat === "ejecta" ? frame.ejecta : Infinity;
    if (r.radius <= front || frame.phase === "done") lit.add(r.id);
  }
  return lit;
}

/** The main zones' categories. */
export const ZONE_CAT = Object.freeze({ crater: "crater", fireball: "crater", burns: "heat", collapse: "blast", windows: "blast", shaking: "quake" });

/** Rounds a distance in km to 2 significant digits. */
export function roundKm(km) {
  if (!(km > 0)) return CLOSE_KM.min;
  const p = 10 ** (Math.floor(Math.log10(km)) - 1);
  return Math.round(km / p) * p;
}

const clampKm = (km) => Math.min(CLOSE_KM.max, Math.max(CLOSE_KM.min, km));

/** The next zoom step: half (in, dir = 1) or double (out, dir = −1) the distance to the edge. */
export const zoomStep = (km, dir) => clampKm(roundKm(km * 2 ** -dir));

/** The zoom (km from the centre to the edge) at which a ring of `radius` m fits with a margin. */
export const fitKm = (radius) => clampKm(roundKm((Math.max(radius, 0) * 1.15) / 1000 || 1));

/** The longest round length (1, 2 or 5 × 10ⁿ m) not longer than `max` m: for the scale bar. */
export function niceLength(max) {
  if (!(max > 0)) return 0;
  const p = 10 ** Math.floor(Math.log10(max));
  const m = max / p;
  return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p;
}
