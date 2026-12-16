// Map geometry: validates the county outlines (sweden-counties.json, from Natural Earth),
// projects longitude/latitude to SVG units and builds path strings. Pure, no DOM.
import { COUNTY_CODES } from "./facts.js";

// Sweden's extent with a margin (longitude, latitude in degrees).
export const SWEDEN_BBOX = Object.freeze({ minLon: 10.5, maxLon: 24.5, minLat: 55, maxLat: 69.5 });
const LON0 = 17; // central meridian of the sinusoidal (equal-area) projection
const SCALE = 100; // SVG units per degree of latitude
const RAD = Math.PI / 180;
const MAX_POINTS = 20000;

/** Sinusoidal projection: equal-area, so the counties' sizes compare fairly. */
export function project([lon, lat]) {
  return [(lon - LON0) * Math.cos(lat * RAD) * SCALE, -lat * SCALE];
}

export const inSweden = ([lon, lat]) =>
  Number.isFinite(lon) && Number.isFinite(lat) && lon >= SWEDEN_BBOX.minLon && lon <= SWEDEN_BBOX.maxLon && lat >= SWEDEN_BBOX.minLat && lat <= SWEDEN_BBOX.maxLat;

const isPoint = (p) => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === "number");

/** A ring is valid if it has at least four points inside Sweden and is closed. */
export function validRing(ring) {
  if (!Array.isArray(ring) || ring.length < 4) return false;
  if (!ring.every((p) => isPoint(p) && inSweden(p))) return false;
  const [a, b] = [ring[0], ring[ring.length - 1]];
  return a[0] === b[0] && a[1] === b[1];
}

/**
 * Checks fetched map data and returns Map<code, rings[]>, or null if anything is wrong:
 * exactly the 21 county codes, each once, every ring valid, and not absurdly many points.
 */
export function parseMapData(json) {
  if (!json || typeof json !== "object" || !Array.isArray(json.counties)) return null;
  if (json.counties.length !== COUNTY_CODES.length) return null;
  const out = new Map();
  let points = 0;
  for (const county of json.counties) {
    if (!county || typeof county !== "object" || !COUNTY_CODES.includes(county.code) || out.has(county.code)) return null;
    if (!Array.isArray(county.rings) || county.rings.length === 0 || !county.rings.every(validRing)) return null;
    points += county.rings.reduce((n, r) => n + r.length, 0);
    if (points > MAX_POINTS) return null;
    out.set(county.code, county.rings);
  }
  return out;
}

const fmt = (n) => (Math.round(n * 10) / 10).toString();

/** SVG path data for a list of rings ("M…Z" per ring). */
export function ringsPath(rings) {
  return rings
    .map((ring) => {
      const pts = ring.slice(0, -1).map(project);
      return `M${pts.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join("L")}Z`;
    })
    .join("");
}

/** SVG path data for an open polyline (used for the schematic zone boundaries). */
export function linePath(points) {
  return `M${points.map(project).map(([x, y]) => `${fmt(x)},${fmt(y)}`).join("L")}`;
}

/** Bounding box of all projected points, as an SVG viewBox string with padding. */
export function viewBoxFor(ringLists, pad = 12) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const rings of ringLists) {
    for (const ring of rings) {
      for (const p of ring) {
        const [x, y] = project(p);
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }
  const w = maxX - minX + 2 * pad;
  const h = maxY - minY + 2 * pad;
  return { x: minX - pad, y: minY - pad, w, h, text: `${fmt(minX - pad)} ${fmt(minY - pad)} ${fmt(w)} ${fmt(h)}` };
}

/** Area-weighted centre (longitude, latitude) of a county's largest ring. */
export function centre(rings) {
  const ring = [...rings].sort((a, b) => ringArea(b) - ringArea(a))[0];
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    const cross = x1 * y2 - x2 * y1;
    a += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  if (a === 0) return ring[0];
  return [cx / (3 * a), cy / (3 * a)];
}

export function ringArea(ring) {
  let s = 0;
  for (let i = 0; i < ring.length - 1; i += 1) s += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return Math.abs(s) / 2;
}

/** County codes ordered from north to south by their centres (for arrow-key navigation). */
export function northToSouth(byCode) {
  return [...byCode.entries()].map(([code, rings]) => ({ code, lat: centre(rings)[1] })).sort((a, b) => b.lat - a.lat).map((c) => c.code);
}
