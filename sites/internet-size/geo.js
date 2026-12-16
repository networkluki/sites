// Geography and latency maths: great-circle distance (haversine), points along a great
// circle, speed of light in fibre and the packet-journey latency budget. Pure functions.

export const EARTH_RADIUS_KM = 6371; // mean (volumetric) radius, NASA Earth fact sheet
export const C_VACUUM_KM_S = 299_792.458; // exact by definition of the metre (SI)
export const FIBRE_GROUP_INDEX = 1.468; // single-mode fibre at 1550 nm (Corning SMF-28e+ LL: 1.4682)
export const DEG = Math.PI / 180;

/** Speed of light in fibre, km/s, for a group index n: v = c / n. */
export const fibreSpeedKmS = (n = FIBRE_GROUP_INDEX) => C_VACUUM_KM_S / n;

/** Cities with approximate city-centre coordinates (degrees; north and east positive). */
export const CITIES = [
  { id: "stockholm", lat: 59.33, lon: 18.07, name: { en: "Stockholm", sv: "Stockholm" } },
  { id: "london", lat: 51.51, lon: -0.13, name: { en: "London", sv: "London" } },
  { id: "amsterdam", lat: 52.37, lon: 4.9, name: { en: "Amsterdam", sv: "Amsterdam" } },
  { id: "frankfurt", lat: 50.11, lon: 8.68, name: { en: "Frankfurt", sv: "Frankfurt" } },
  { id: "marseille", lat: 43.3, lon: 5.37, name: { en: "Marseille", sv: "Marseille" } },
  { id: "newyork", lat: 40.71, lon: -74.01, name: { en: "New York", sv: "New York" } },
  { id: "ashburn", lat: 39.04, lon: -77.49, name: { en: "Ashburn, Virginia", sv: "Ashburn, Virginia" } },
  { id: "losangeles", lat: 34.05, lon: -118.24, name: { en: "Los Angeles", sv: "Los Angeles" } },
  { id: "saopaulo", lat: -23.55, lon: -46.63, name: { en: "São Paulo", sv: "São Paulo" } },
  { id: "fortaleza", lat: -3.73, lon: -38.52, name: { en: "Fortaleza", sv: "Fortaleza" } },
  { id: "lagos", lat: 6.52, lon: 3.38, name: { en: "Lagos", sv: "Lagos" } },
  { id: "nairobi", lat: -1.29, lon: 36.82, name: { en: "Nairobi", sv: "Nairobi" } },
  { id: "johannesburg", lat: -26.2, lon: 28.05, name: { en: "Johannesburg", sv: "Johannesburg" } },
  { id: "cairo", lat: 30.04, lon: 31.24, name: { en: "Cairo", sv: "Kairo" } },
  { id: "dubai", lat: 25.2, lon: 55.27, name: { en: "Dubai", sv: "Dubai" } },
  { id: "mumbai", lat: 19.08, lon: 72.88, name: { en: "Mumbai", sv: "Mumbai" } },
  { id: "singapore", lat: 1.35, lon: 103.82, name: { en: "Singapore", sv: "Singapore" } },
  { id: "hongkong", lat: 22.32, lon: 114.17, name: { en: "Hong Kong", sv: "Hongkong" } },
  { id: "tokyo", lat: 35.68, lon: 139.69, name: { en: "Tokyo", sv: "Tokyo" } },
  { id: "sydney", lat: -33.87, lon: 151.21, name: { en: "Sydney", sv: "Sydney" } },
];
export const CITY_BY_ID = new Map(CITIES.map((c) => [c.id, c]));
export const CITY_IDS = CITIES.map((c) => c.id);

/** Great-circle distance in km between two {lat, lon} points (haversine formula). */
export function haversineKm(a, b, radiusKm = EARTH_RADIUS_KM) {
  const dLat = (b.lat - a.lat) * DEG;
  const dLon = (b.lon - a.lon) * DEG;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * DEG) * Math.cos(b.lat * DEG) * Math.sin(dLon / 2) ** 2;
  return 2 * radiusKm * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** One-way propagation delay in ms over `km` of fibre. */
export function propagationMs(km, n = FIBRE_GROUP_INDEX) {
  return (km / fibreSpeedKmS(n)) * 1000;
}

/** Unit vector for a latitude/longitude (three.js convention: y up, lon 0 towards +z). */
export function toUnitVector(lat, lon) {
  const phi = lat * DEG;
  const lambda = lon * DEG;
  return [Math.cos(phi) * Math.sin(lambda), Math.sin(phi), Math.cos(phi) * Math.cos(lambda)];
}

/** `segments + 1` unit vectors along the great circle from a to b (spherical interpolation). */
export function greatCircle(a, b, segments = 64) {
  const p = toUnitVector(a.lat, a.lon);
  const q = toUnitVector(b.lat, b.lon);
  const dot = Math.min(1, Math.max(-1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]));
  const omega = Math.acos(dot);
  const points = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    if (omega < 1e-9) {
      points.push([...p]);
      continue;
    }
    const s0 = Math.sin((1 - t) * omega) / Math.sin(omega);
    const s1 = Math.sin(t * omega) / Math.sin(omega);
    points.push([s0 * p[0] + s1 * q[0], s0 * p[1] + s1 * q[1], s0 * p[2] + s1 * q[2]]);
  }
  return points;
}

/**
 * Parses "59.33, 18.07" (or with a semicolon, or two fields) into {lat, lon}.
 * Accepts a decimal point or, for Swedish input, a decimal comma when the two numbers are
 * separated by a semicolon or whitespace. Returns null when invalid or out of range.
 */
export function parseLatLon(latText, lonText) {
  const read = (text) => {
    if (typeof text !== "string" || text.length > 20) return NaN;
    const clean = text.trim().replace("−", "-").replace(",", ".");
    if (!/^[+-]?\d{1,3}(?:\.\d{1,8})?$/.test(clean)) return NaN;
    return Number(clean);
  };
  const lat = read(latText);
  const lon = read(lonText);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

/** Typical extra delays, ms per round trip. Illustrative ranges, not measurements. */
export const EXTRA_DELAYS = [
  { id: "wifi", min: 1, max: 10 },
  { id: "access", min: 2, max: 20 },
  { id: "queues", min: 0, max: 20 },
  { id: "server", min: 5, max: 50 },
];
export const STRETCH = { min: 1, max: 3, step: 0.1, default: 1.5 };

/**
 * Latency budget for one request and its answer between two points.
 * - minimum: light in fibre along the great circle, there and back, nothing else.
 * - typical: fibre path `stretch` times longer than the great circle, plus the midpoints
 *   of the illustrative extra delays.
 */
export function latencyBudget(from, to, stretch = STRETCH.default, n = FIBRE_GROUP_INDEX) {
  const s = Math.min(STRETCH.max, Math.max(STRETCH.min, Number(stretch) || STRETCH.default));
  const greatCircleKm = haversineKm(from, to);
  const routeKm = greatCircleKm * s;
  const minRttMs = 2 * propagationMs(greatCircleKm, n);
  const fibreRttMs = 2 * propagationMs(routeKm, n);
  const extras = EXTRA_DELAYS.map((d) => ({ ...d, mid: (d.min + d.max) / 2 }));
  const extraMs = extras.reduce((sum, d) => sum + d.mid, 0);
  return {
    greatCircleKm,
    routeKm,
    stretch: s,
    speedKmS: fibreSpeedKmS(n),
    minRttMs,
    fibreRttMs,
    extras,
    extraMs,
    typicalRttMs: fibreRttMs + extraMs,
    typicalRangeMs: [fibreRttMs + extras.reduce((t, d) => t + d.min, 0), fibreRttMs + extras.reduce((t, d) => t + d.max, 0)],
  };
}

/** The hops a request passes, in order, with the share of the path where each sits (0–1). */
export const JOURNEY_HOPS = [
  { id: "device", at: 0 },
  { id: "router", at: 0 },
  { id: "isp", at: 0.02 },
  { id: "ixp", at: 0.06 },
  { id: "cable", at: 0.5 },
  { id: "datacentre", at: 1 },
];
