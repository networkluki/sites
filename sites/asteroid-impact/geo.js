// Geometry on the sphere and the two map projections. Pure, no DOM.
//
// Zones are geodesic circles: every point lies the same great-circle distance from the impact.
// They are computed on the sphere and only then projected, so they are correct far north, across
// the antimeridian (±180°) and around the poles.

export const R_EARTH = 6.371e6; // m, mean Earth radius (same as physics.js)
const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const HALF = Math.PI * R_EARTH; // farthest distance on the sphere

/** Longitude in (−180, 180]. */
export function normLon(lon) {
  let x = ((((lon + 180) % 360) + 360) % 360) - 180;
  if (x === -180) x = 180;
  return x;
}

/** Great-circle distance in m between two points given as [lon, lat] in degrees (haversine). */
export function distance([lon1, lat1], [lon2, lat2]) {
  const p1 = lat1 * RAD;
  const p2 = lat2 * RAD;
  const dp = p2 - p1;
  const dl = (lon2 - lon1) * RAD;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * The point reached by travelling `dist` m from [lon, lat] on the initial bearing (° from north).
 * Computed with unit vectors: the start point P, the local north N and east E, and
 * Q = P cos d + (N cos b + E sin b) sin d. Unlike the usual trigonometric formula this stays exact
 * at the poles, where that formula divides 0 by 0. N and E come from the meridian `lon`, as at any
 * point nearby: from the North Pole bearing 0 leads down the meridian lon + 180°, from the South
 * Pole down the meridian lon.
 */
export function destination([lon, lat], bearing, dist) {
  const d = dist / R_EARTH;
  const b = bearing * RAD;
  const l = lon * RAD;
  const p = lat * RAD;
  const cosP = Math.cos(p);
  const sinP = Math.sin(p);
  const cosL = Math.cos(l);
  const sinL = Math.sin(l);
  const n = Math.cos(b) * Math.sin(d);
  const e = Math.sin(b) * Math.sin(d);
  const x = cosP * cosL * Math.cos(d) - sinP * cosL * n - sinL * e;
  const y = cosP * sinL * Math.cos(d) - sinP * sinL * n + cosL * e;
  const z = sinP * Math.cos(d) + cosP * n;
  return [normLon(Math.atan2(y, x) * DEG), Math.atan2(z, Math.hypot(x, y)) * DEG];
}

/** The point on the opposite side of the Earth. */
export const antipode = ([lon, lat]) => [normLon(lon + 180), -lat];

/**
 * A geodesic circle as a polygon in longitude/latitude, ready to project:
 *   { kind: "none" }                         radius 0
 *   { kind: "all" }                          the whole Earth
 *   { kind: "inside",  ring, pole }          fill the inside of ring
 *   { kind: "outside", ring, pole }          fill everything except the inside of ring
 * Rings are closed lists of [lon, lat] whose longitudes are unwrapped (no jumps of 180° between
 * neighbours), so they may run past ±180; draw them shifted by −360, 0 and +360 and clip.
 * If the ring goes round a pole (pole = 1 north, −1 south), it is closed along that pole's
 * latitude so that it encloses the polar cap.
 * A circle wider than a hemisphere is returned as the "outside" of the smaller circle around the
 * antipode, which is the same set of points.
 */
export function geodesicCircle(centre, radius, segments = 256) {
  if (!(radius > 0)) return { kind: "none" };
  if (radius >= HALF * 0.9999) return { kind: "all" };
  let c = centre;
  let r = radius;
  let kind = "inside";
  if (radius > HALF / 2) {
    c = antipode(centre);
    r = HALF - radius;
    kind = "outside";
  }
  const pts = [];
  let prevLon = null;
  let offset = 0;
  for (let i = 0; i <= segments; i += 1) {
    const [lon, lat] = destination(c, (360 * i) / segments, r);
    if (prevLon !== null) {
      const raw = lon + offset;
      if (raw - prevLon > 180) offset -= 360;
      else if (raw - prevLon < -180) offset += 360;
    }
    const u = lon + offset;
    pts.push([u, lat]);
    prevLon = u;
  }
  // Does the circle contain a pole? (Distance from the centre to the pole < radius.)
  let pole = 0;
  if ((90 - c[1]) * RAD * R_EARTH < r) pole = 1;
  else if ((90 + c[1]) * RAD * R_EARTH < r) pole = -1;
  if (pole !== 0) {
    const last = pts[pts.length - 1];
    pts.push([last[0], 90 * pole], [pts[0][0], 90 * pole], pts[0]);
  } else {
    pts[pts.length - 1] = pts[0];
  }
  return { kind, ring: pts, pole };
}

/** Even-odd point-in-polygon test over a set of closed rings of [lon, lat]. */
export function inRings([x, y], rings) {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

export const inBox = ([lon, lat], [minLon, maxLon, minLat, maxLat]) => lon >= minLon && lon <= maxLon && lat >= minLat && lat <= maxLat;

/**
 * Map projections to normalised coordinates: u from 0 (left) to 1 (right), v from 0 (top) to
 * 1 (bottom). `aspect` is width / height.
 *
 * Nordic map: equirectangular with the longitude scale set by cos 62° (a latitude through
 * central Sweden), which keeps Sweden from looking squashed or stretched.
 * World map: plain equirectangular (plate carrée), 360° by 180°.
 */
export const NORDIC_BOX = Object.freeze([3, 33, 53, 71.5]);
export const NORDIC_LAT0 = 62;

function equirect(box, kx) {
  const [minLon, maxLon, minLat, maxLat] = box;
  const w = maxLon - minLon;
  const h = maxLat - minLat;
  return Object.freeze({
    box: Object.freeze([...box]),
    aspect: (w * kx) / h,
    forward: ([lon, lat]) => [(lon - minLon) / w, (maxLat - lat) / h],
    inverse: ([u, v]) => [minLon + u * w, maxLat - v * h],
  });
}

export const PROJECTIONS = Object.freeze({
  nordic: equirect(NORDIC_BOX, Math.cos(NORDIC_LAT0 * RAD)),
  world: equirect([-180, 180, -90, 90], 1),
});
