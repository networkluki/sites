// Sphere geometry, the map projection and the population model. Pure, no DOM.
import { plumeHalfWidth } from "./model.js?v=2d2f7d4d1b";

export const R = 6371; // km
const RAD = Math.PI / 180;
export const SWEDEN_VIEW = Object.freeze({ lat: 62.6, lon: 16.8, heightKm: 1720 });
/** Ground zero may be placed inside this box: Sweden and the waters around it. */
export const BOX = Object.freeze({ minLat: 55, maxLat: 69.3, minLon: 10.5, maxLon: 24.5 });

export function distanceKm(aLat, aLon, bLat, bLon) {
  const s = Math.sin(((bLat - aLat) * RAD) / 2) ** 2 + Math.cos(aLat * RAD) * Math.cos(bLat * RAD) * Math.sin(((bLon - aLon) * RAD) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** [lat, lon] reached after `km` from (lat, lon) in the direction `bearing` (° from north). */
export function destination(lat, lon, bearing, km) {
  const d = km / R;
  const b = bearing * RAD;
  const p = lat * RAD;
  const q = Math.asin(Math.sin(p) * Math.cos(d) + Math.cos(p) * Math.sin(d) * Math.cos(b));
  const l = lon * RAD + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p), Math.cos(d) - Math.sin(p) * Math.sin(q));
  return [q / RAD, l / RAD];
}

export const clampToBox = (lat, lon) => [Math.min(BOX.maxLat, Math.max(BOX.minLat, lat)), Math.min(BOX.maxLon, Math.max(BOX.minLon, lon))];

export function circle(lat, lon, km, steps = 96) {
  const out = [];
  for (let i = 0; i < steps; i += 1) out.push(destination(lat, lon, (i * 360) / steps, km));
  return out;
}

/** Outline of a fallout pattern blowing towards `towards` (° from north). */
export function plume(lat, lon, towards, length, width, steps = 40) {
  const side = (sign) => {
    const pts = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = (i / steps) ** 2; // closer together near ground zero, where the outline turns
      const x = t * length;
      const y = plumeHalfWidth(width, t);
      pts.push(destination(lat, lon, towards + (sign * Math.atan2(y, x)) / RAD, Math.hypot(x, y)));
    }
    return pts;
  };
  return [...side(-1), ...side(1).reverse()];
}

// --- Web Mercator view -----------------------------------------------------------------------------

const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2));
const invMercY = (y) => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) / RAD;

/** A view: its centre, the height in km it shows, and its size in pixels. */
export function projection({ lat, lon, heightKm }, w, h) {
  const k = (h * R * Math.cos(lat * RAD)) / heightKm; // px per radian of longitude
  const cy = mercY(lat);
  return {
    kmPerPx: heightKm / h,
    toPx: (la, lo) => [w / 2 + (lo - lon) * RAD * k, h / 2 - (mercY(la) - cy) * k],
    toGeo: (x, y) => [invMercY(cy - (y - h / 2) / k), lon + (x - w / 2) / k / RAD],
  };
}

// --- Data files ------------------------------------------------------------------------------------

const num = Number.isFinite;

/** map.json → { land: [{ code, rings }], lakes }; rings are flat [lon, lat, …] arrays, or null. */
export function parseMap(json) {
  try {
    const ring = (flat) => {
      if (!Array.isArray(flat) || flat.length < 6 || flat.length % 2) throw new Error("ring");
      const out = new Float64Array(flat.length);
      let x = 0;
      let y = 0;
      for (let i = 0; i < flat.length; i += 2) {
        x += flat[i];
        y += flat[i + 1];
        if (!num(x) || !num(y) || Math.abs(x) > 180000 || Math.abs(y) > 85000) throw new Error("point");
        out[i] = x / 1000;
        out[i + 1] = y / 1000;
      }
      return out;
    };
    const land = json.countries.map((c) => ({ code: String(c.code), rings: c.rings.map(ring) }));
    if (!land.some((c) => c.code === "SE")) return null;
    return { land, lakes: json.lakes.map(ring) };
  } catch {
    return null;
  }
}

const RURAL_RADIUS_KM = 8;

/** places.json → { towns, discs }, or null. A disc is a round area with evenly spread people. */
export function parsePlaces(json) {
  try {
    const town = (se) => ([name, lat, lon, people, r]) => {
      if (typeof name !== "string" || ![lat, lon, people, r].every(num) || people < 0 || r <= 0) throw new Error("town");
      return { name, lat, lon, people, r, se };
    };
    const towns = json.towns.map(town(true));
    const abroad = json.neighbours.map(town(false));
    const rural = json.rural.map(([lat, lon, people]) => {
      if (![lat, lon, people].every(num) || people < 0) throw new Error("rural");
      return { lat, lon, people, r: RURAL_RADIUS_KM, se: true };
    });
    if (!towns.length) return null;
    return { towns: [...towns, ...abroad], discs: [...towns, ...rural, ...abroad] };
  } catch {
    return null;
  }
}

/** Area shared by two circles with radii a and b whose centres are d apart. */
export function lens(a, b, d) {
  if (d >= a + b) return 0;
  const small = Math.min(a, b);
  if (d <= Math.abs(a - b)) return Math.PI * small * small;
  const x = (d * d + a * a - b * b) / (2 * d);
  const y = Math.sqrt(Math.max(0, a * a - x * x));
  const cos = (v) => Math.acos(Math.min(1, Math.max(-1, v)));
  return a * a * cos(x / a) + b * b * cos((d - x) / b) - d * y;
}

/** People living within `km` of a point, in Sweden and in the neighbouring countries. */
export function peopleWithin(discs, lat, lon, km) {
  let sweden = 0;
  let abroad = 0;
  for (const c of discs) {
    // 1° of latitude is 111 km: a cheap test before the exact distance.
    if (Math.abs(c.lat - lat) * 111 > km + c.r + 1) continue;
    const n = (c.people * lens(km, c.r, distanceKm(lat, lon, c.lat, c.lon))) / (Math.PI * c.r * c.r);
    if (c.se) sweden += n;
    else abroad += n;
  }
  return { sweden, abroad, total: sweden + abroad };
}

/** The Swedish town whose centre is nearest: { town, km }. */
export function nearestTown(towns, lat, lon) {
  let best = null;
  for (const t of towns) {
    if (!t.se) continue;
    const km = distanceKm(lat, lon, t.lat, t.lon);
    if (!best || km < best.km) best = { town: t, km };
  }
  return best;
}
