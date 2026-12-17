// Checks the map data files at load (structure, coordinate ranges, size). Returns clean data or
// null; the page works without maps (presets and latitude/longitude fields) if a file is bad.
// Pure, no DOM.
import { NORDIC_BOX } from "./geo.js?v=1838b64ad6";

export const MAX_POINTS = 40000;
export const NORDIC_CODES = Object.freeze(["SE", "NO", "FI", "DK", "EE", "LV", "LT", "RU", "PL", "DE", "BY", "NL"]);
const SWEDEN_BOX = Object.freeze([10.5, 24.5, 55, 69.5]);
const WORLD_BOX = Object.freeze([-180, 180, -90, 90]);
const EPS = 1e-9;

const isPoint = (p) => Array.isArray(p) && p.length === 2 && typeof p[0] === "number" && typeof p[1] === "number" && Number.isFinite(p[0]) && Number.isFinite(p[1]);
const inside = ([x, y], [a, b, c, d]) => x >= a - EPS && x <= b + EPS && y >= c - EPS && y <= d + EPS;

/** A ring: at least 4 points, all inside the box, first equal to last. */
export function validRing(ring, box) {
  if (!Array.isArray(ring) || ring.length < 4) return false;
  for (const p of ring) if (!isPoint(p) || !inside(p, box)) return false;
  const a = ring[0];
  const b = ring[ring.length - 1];
  return a[0] === b[0] && a[1] === b[1];
}

function validRings(rings, box, budget) {
  if (!Array.isArray(rings) || rings.length === 0) return -1;
  let n = 0;
  for (const r of rings) {
    if (!validRing(r, box)) return -1;
    n += r.length;
    if (n > budget) return -1;
  }
  return n;
}

/** nordic.json: { countries: [{ code, rings }], lakes: [ring] }. */
export function parseNordic(json) {
  if (!json || typeof json !== "object" || !Array.isArray(json.countries) || !Array.isArray(json.lakes)) return null;
  let budget = MAX_POINTS;
  const countries = [];
  const seen = new Set();
  for (const c of json.countries) {
    if (!c || typeof c !== "object" || !NORDIC_CODES.includes(c.code) || seen.has(c.code)) return null;
    seen.add(c.code);
    const n = validRings(c.rings, NORDIC_BOX, budget);
    if (n < 0) return null;
    budget -= n;
    countries.push({ code: c.code, rings: c.rings });
  }
  if (!seen.has("SE")) return null;
  let lakes = [];
  if (json.lakes.length) {
    const n = validRings(json.lakes, NORDIC_BOX, budget);
    if (n < 0) return null;
    lakes = json.lakes;
  }
  return { countries, lakes, land: countries.flatMap((c) => c.rings) };
}

/** world.json: { land: [ring] }. */
export function parseWorld(json) {
  if (!json || typeof json !== "object") return null;
  if (validRings(json.land, WORLD_BOX, MAX_POINTS) < 0) return null;
  return { land: json.land };
}

/** sweden-counties.json: { counties: [{ code, iso, rings }] } with 21 counties. */
export function parseCounties(json) {
  if (!json || typeof json !== "object" || !Array.isArray(json.counties) || json.counties.length !== 21) return null;
  let budget = MAX_POINTS;
  const rings = [];
  const seen = new Set();
  for (const c of json.counties) {
    if (!c || typeof c !== "object" || typeof c.code !== "string" || !/^\d{2}$/.test(c.code) || seen.has(c.code)) return null;
    seen.add(c.code);
    const n = validRings(c.rings, SWEDEN_BOX, budget);
    if (n < 0) return null;
    budget -= n;
    rings.push(...c.rings);
  }
  return { rings };
}
