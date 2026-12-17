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

// --- Close-up view: azimuthal equidistant projection ---------------------------------------------
//
// The close-up map is centred on a point C. Every point is drawn at its true great-circle distance
// from C, in its true direction (north up at C). Geodesic circles round C become exact circles, the
// scale bar is exact along any line through C, and nothing special happens at the poles or the
// antimeridian. Plane coordinates are in metres: x east, y north.

const unit = ([lon, lat]) => {
  const l = lon * RAD;
  const p = lat * RAD;
  return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Local north and east unit vectors at [lon, lat], from the meridian `lon` (as in destination). */
function frame([lon, lat]) {
  const l = lon * RAD;
  const p = lat * RAD;
  return {
    north: [-Math.sin(p) * Math.cos(l), -Math.sin(p) * Math.sin(l), Math.cos(p)],
    east: [-Math.sin(l), Math.cos(l), 0],
  };
}

/** [x, y] in metres of the point `p` on the close-up plane centred on `centre`. */
export function aeqdForward(centre, p) {
  const c = unit(centre);
  const q = unit(p);
  const { north, east } = frame(centre);
  const n = dot(q, north);
  const e = dot(q, east);
  const s = Math.hypot(n, e); // sin of the angular distance
  const d = Math.atan2(s, dot(q, c)); // angular distance, 0…π
  if (s < 1e-15) return d < 1 ? [0, 0] : [0, -HALF]; // the centre itself, or its antipode
  return [(R_EARTH * d * e) / s, (R_EARTH * d * n) / s];
}

/** The point [lon, lat] at plane position [x, y] (m) of the close-up centred on `centre`. */
export function aeqdInverse(centre, [x, y]) {
  const d = Math.min(HALF, Math.hypot(x, y));
  if (d === 0) return [normLon(centre[0]), centre[1]];
  return destination(centre, Math.atan2(x, y) * DEG, d);
}

/** Initial bearing in degrees (0–360, clockwise from north) from `a` to `b`. */
export function bearing(a, b) {
  const [x, y] = aeqdForward(a, b);
  return (Math.atan2(x, y) * DEG + 360) % 360;
}

/** The close-up's zoom: the distance in km from the centre to the nearest edge of the map. */
export const CLOSE_KM = Object.freeze({ min: 0.05, max: 3000 });

/**
 * The close-up projection: a square map round `centre` reaching `radiusKm` from the centre to each
 * edge. Same interface as PROJECTIONS: forward([lon, lat]) → [u, v] with u, v from 0 to 1 inside
 * the map, inverse([u, v]) → [lon, lat]; plus plane([lon, lat]) → [x, y] in m and `half` (m).
 */
export function closeProjection(centre, radiusKm) {
  const half = Math.min(CLOSE_KM.max, Math.max(CLOSE_KM.min, radiusKm)) * 1000;
  const c = Object.freeze([normLon(centre[0]), Math.max(-90, Math.min(90, centre[1]))]);
  return Object.freeze({
    kind: "close",
    centre: c,
    half,
    aspect: 1,
    plane: (p) => aeqdForward(c, p),
    forward: (p) => {
      const [x, y] = aeqdForward(c, p);
      return [0.5 + x / (2 * half), 0.5 - y / (2 * half)];
    },
    inverse: ([u, v]) => aeqdInverse(c, [(u - 0.5) * 2 * half, (0.5 - v) * 2 * half]),
  });
}

/** Adds points so that neighbours in a ring of [lon, lat] are at most `maxDeg` apart. */
export function densify(ring, maxDeg = 1) {
  const out = [];
  for (let i = 0; i < ring.length; i += 1) {
    const b = ring[i];
    if (i) {
      const a = ring[i - 1];
      const n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / maxDeg);
      for (let k = 1; k < n; k += 1) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    }
    out.push(b);
  }
  return out;
}

const FAR = HALF / 2; // 90° of arc: beyond this, two neighbours never pass close to the centre

/**
 * A closed ring of [lon, lat] projected onto the close-up plane (m), ready to draw. Everything
 * farther than `cut` m from the centre is pulled onto the circle of radius `cut` along its own
 * direction (each straight piece outside the circle becomes an arc of it), and pieces that cross the
 * circle are cut exactly where they cross. So no line from the far side of the Earth crosses the
 * map, and with `cut` beyond the corners of the map this does not change which parts of the map lie
 * inside the ring (see fillRings). Neighbours that are both more than 90° away are joined along the
 * circle: their straight line on the plane would be meaningless near the antipode.
 */
export function clampedRing(ring, plane, cut, stepDeg = 10) {
  const pts = ring.map(plane);
  const out = [];
  const step = stepDeg * RAD;
  const arc = (a0, a1) => {
    let delta = a1 - a0;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    const n = Math.ceil(Math.abs(delta) / step);
    for (let i = 1; i <= n; i += 1) {
      const b = a0 + (delta * i) / n;
      out.push([cut * Math.cos(b), cut * Math.sin(b)]);
    }
  };
  const angle = ([x, y]) => Math.atan2(y, x);
  const onCircle = (p) => {
    const a = angle(p);
    return [cut * Math.cos(a), cut * Math.sin(a)];
  };
  const len = ([x, y]) => Math.hypot(x, y);
  if (!pts.length) return out;
  out.push(len(pts[0]) <= cut ? pts[0] : onCircle(pts[0]));
  for (let i = 1; i < pts.length; i += 1) {
    const A = pts[i - 1];
    const B = pts[i];
    const la = len(A);
    const lb = len(B);
    if (la > FAR && lb > FAR) {
      arc(angle(A), angle(B));
      continue;
    }
    if (la <= cut && lb <= cut) {
      out.push(B);
      continue;
    }
    // Where |A + t (B − A)| = cut, for t in [0, 1].
    const dx = B[0] - A[0];
    const dy = B[1] - A[1];
    const qa = dx * dx + dy * dy;
    const qb = 2 * (A[0] * dx + A[1] * dy);
    const qc = la * la - cut * cut;
    const disc = qb * qb - 4 * qa * qc;
    const hits = [];
    if (qa > 0 && disc > 0) {
      const sq = Math.sqrt(disc);
      for (const t of [(-qb - sq) / (2 * qa), (-qb + sq) / (2 * qa)]) if (t > 0 && t < 1) hits.push([A[0] + t * dx, A[1] + t * dy]);
    }
    if (la <= cut) {
      // Leaves the circle: straight to the crossing, then along the circle.
      const h = hits[hits.length - 1] ?? onCircle(B);
      out.push(h);
      arc(angle(h), angle(B));
    } else if (lb <= cut) {
      // Enters the circle: along the circle to the crossing, then straight.
      const h = hits[0] ?? onCircle(A);
      arc(angle(A), angle(h));
      out.push(B);
    } else if (hits.length === 2) {
      // Passes through the circle.
      arc(angle(A), angle(hits[0]));
      out.push(hits[1]);
      arc(angle(hits[1]), angle(B));
    } else {
      arc(angle(A), angle(B));
    }
  }
  return out;
}

/**
 * Prepares rings for an even-odd fill on the close-up plane. A ring that holds the far side of the
 * Earth (the antipode of the centre) is drawn round the centre, so its inside on the plane is the
 * opposite of its inside on the Earth. Each ring is therefore checked at the centre: if the plane
 * and the Earth disagree there, `invert` is true and the caller adds a rectangle round the whole
 * map, which flips the even-odd fill. `containsCentre(ring)` says whether the ring holds the centre
 * on the Earth. Returns [{ points, invert }].
 */
export function fillRings(rings, plane, cut, containsCentre) {
  return rings.map((ring) => {
    const points = clampedRing(ring, plane, cut);
    return { points, invert: inRings([0, 0], [points]) !== containsCentre(ring) };
  });
}

/** How many of `points` ([lon, lat] or objects with lon, lat) lie less than `radius` m from `centre`. */
export function countWithin(centre, radius, points) {
  let n = 0;
  for (const p of points) if (distance(centre, Array.isArray(p) ? p : [p.lon, p.lat]) < radius) n += 1;
  return n;
}
