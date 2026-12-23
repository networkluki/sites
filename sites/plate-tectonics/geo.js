// Geometry on the globe: vectors, rotations, distances, plate velocities and two map projections. Pure.
export const EARTH_KM = 6371;
const RAD = Math.PI / 180;
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/** A longitude as -180 … 180. */
export const wrapLon = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;

export const toVec = ([lon, lat]) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
export const toLonLat = ([x, y, z]) => [Math.atan2(y, x) / RAD, Math.asin(clamp(z / (Math.hypot(x, y, z) || 1), -1, 1)) / RAD];

// --- Rotations as unit quaternions [w, x, y, z] ---
export const IDENTITY = Object.freeze([1, 0, 0, 0]);
/** The rotation by `degrees` (anticlockwise seen from above) about the pole at [lon, lat]. */
export function rotation([lon, lat], degrees) {
  const half = (degrees * RAD) / 2;
  const [x, y, z] = toVec([lon, lat]);
  return [Math.cos(half), Math.sin(half) * x, Math.sin(half) * y, Math.sin(half) * z];
}
/** First b, then a. */
export const compose = ([w, x, y, z], [W, X, Y, Z]) => [w * W - x * X - y * Y - z * Z, w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W];
export function normalize(q) {
  const size = Math.hypot(...q);
  return size > 0 ? q.map((v) => v / size) : [...IDENTITY];
}
export function rotate([w, x, y, z], [a, b, c]) {
  const tx = 2 * (y * c - z * b);
  const ty = 2 * (z * a - x * c);
  const tz = 2 * (x * b - y * a);
  return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx];
}
/** The rotation a fraction f of the way from a to b, at constant speed along the shortest way. */
export function slerp(a, b, f) {
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const sign = dot < 0 ? -1 : 1;
  dot = Math.min(1, dot * sign);
  if (dot > 0.999999) return normalize(a.map((v, i) => v + (sign * b[i] - v) * f));
  const angle = Math.acos(dot);
  const p = Math.sin((1 - f) * angle) / Math.sin(angle);
  const q = (sign * Math.sin(f * angle)) / Math.sin(angle);
  return normalize(a.map((v, i) => p * v + q * b[i]));
}

/** Great-circle distance in km between two [lon, lat]. */
export function distanceKm(a, b) {
  const [u, v] = [toVec(a), toVec(b)];
  const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  return EARTH_KM * Math.atan2(Math.hypot(...cross), u[0] * v[0] + u[1] * v[1] + u[2] * v[2]);
}

/**
 * How a point on a plate moves: { east, north, speed } in cm per year and the direction in degrees
 * clockwise from north. pole = [latitude, longitude, degrees per million years]. v = ω × r.
 */
export function plateVelocity(pole, [lon, lat]) {
  const [plat, plon, rate] = pole;
  const w = toVec([plon, plat]).map((v) => v * rate * RAD); // radians per million years
  const r = toVec([lon, lat]);
  const v = [w[1] * r[2] - w[2] * r[1], w[2] * r[0] - w[0] * r[2], w[0] * r[1] - w[1] * r[0]].map((c) => (c * EARTH_KM) / 10); // km/My → cm/year
  const east = -Math.sin(lon * RAD) * v[0] + Math.cos(lon * RAD) * v[1];
  const north = -Math.sin(lat * RAD) * Math.cos(lon * RAD) * v[0] - Math.sin(lat * RAD) * Math.sin(lon * RAD) * v[1] + Math.cos(lat * RAD) * v[2];
  return { east, north, speed: Math.hypot(east, north), bearing: (Math.atan2(east, north) / RAD + 360) % 360 };
}
/** 0 … 7 for north, north-east, … north-west. */
export const compass = (bearing) => Math.round((((bearing % 360) + 360) % 360) / 45) % 8;

/** Is a point inside a ring of [x, y]? (Even–odd rule, flat.) */
export function inRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Adds points so that no step along a ring (or line) is longer than `max` degrees, straight in longitude
 * and latitude, the short way around the globe (a step that seems to go most of the way round is the
 * place where a ring around a pole closes).
 */
export function densify(points, max = 4, closed = true) {
  const out = [];
  const n = points.length;
  for (let i = 0; i < (closed ? n : n - 1); i += 1) {
    const a = points[i];
    const next = points[(i + 1) % n];
    const b = [a[0] + wrapLon(next[0] - a[0]), next[1]];
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / max));
    for (let k = 0; k < steps; k += 1) out.push([a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps]);
  }
  if (!closed) out.push(points[n - 1]);
  return out;
}

// --- The flat map: the Equal Earth projection (Šavrič, Patterson & Jenny 2018), where areas are right ---
const [A1, A2, A3, A4] = [1.340264, -0.081106, 0.000893, 0.003796];
const M = Math.sqrt(3) / 2;
export function equalEarth(lon, lat) {
  const t = Math.asin(M * Math.sin(clamp(lat, -90, 90) * RAD));
  const t2 = t * t;
  const t6 = t2 * t2 * t2;
  return [(lon * RAD * Math.cos(t)) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2))), t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2))];
}
const X_MAX = equalEarth(180, 0)[0];
const Y_MAX = equalEarth(0, 90)[1];
export const MAP_ASPECT = X_MAX / Y_MAX;

/** A view of the world: { kind: "map" | "globe", width, height, lon, lat } with its scale worked out. */
export function makeView({ kind = "map", width, height, lon = 0, lat = 0, pad = 4 }) {
  const [w, h] = [Math.max(10, width - 2 * pad), Math.max(10, height - 2 * pad)];
  const scale = kind === "globe" ? Math.min(w, h) / 2 : Math.min(w / (2 * X_MAX), h / (2 * Y_MAX));
  return { kind, width, height, lon: wrapLon(lon), lat: kind === "globe" ? clamp(lat, -90, 90) : 0, scale, cx: width / 2, cy: height / 2 };
}
/** Screen position of [lon, lat]: { x, y, front } (front is false on the far side of the globe). */
export function project(view, [lon, lat]) {
  if (view.kind === "map") {
    const [x, y] = equalEarth(wrapLon(lon - view.lon), lat);
    return { x: view.cx + x * view.scale, y: view.cy - y * view.scale, front: true };
  }
  const [dl, p, p0] = [(lon - view.lon) * RAD, lat * RAD, view.lat * RAD];
  const x = Math.cos(p) * Math.sin(dl);
  const y = Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(dl);
  const z = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(dl);
  return { x: view.cx + x * view.scale, y: view.cy - y * view.scale, z, front: z >= 0 };
}
/** [lon, lat] under a point on the screen, or null outside the world. */
export function unproject(view, px, py) {
  const [x, y] = [(px - view.cx) / view.scale, (view.cy - py) / view.scale];
  if (view.kind === "globe") {
    const r = Math.hypot(x, y);
    if (r > 1) return null;
    if (r < 1e-9) return [view.lon, view.lat];
    const [c, p0] = [Math.asin(r), view.lat * RAD];
    const lat = Math.asin(clamp(Math.cos(c) * Math.sin(p0) + (y * Math.sin(c) * Math.cos(p0)) / r, -1, 1)) / RAD;
    return [wrapLon(view.lon + Math.atan2(x * Math.sin(c), r * Math.cos(p0) * Math.cos(c) - y * Math.sin(p0) * Math.sin(c)) / RAD), lat];
  }
  if (Math.abs(y) > Y_MAX) return null;
  let [lo, hi] = [-90, 90]; // y grows with the latitude: halve the interval
  for (let i = 0; i < 40; i += 1) {
    const mid = (lo + hi) / 2;
    if (equalEarth(0, mid)[1] < y) lo = mid;
    else hi = mid;
  }
  const lat = (lo + hi) / 2;
  const lon = x / equalEarth(1, lat)[0];
  return Math.abs(lon) > 180.0001 ? null : [wrapLon(lon + view.lon), lat];
}

/**
 * Cuts a ring at the rim of the globe: closed paths of the parts in front, joined along the rim on
 * the side where the inside is. Works for rings that cover less than half the globe.
 */
function rimClip(view, ring) {
  const pts = ring.map((p) => project(view, p));
  const n = pts.length;
  const first = pts.findIndex((p, i) => p.front && !pts[(i + n - 1) % n].front);
  if (first < 0) return n && pts[0].front ? [pts.map((p) => [p.x, p.y])] : [];
  // Which way around is the inside? The sum of a × b points out of the globe there if the ring turns left.
  const [sum, middle] = [[0, 0, 0], [0, 0, 0]];
  let a = toVec(ring[n - 1]);
  for (const p of ring) {
    const b = toVec(p);
    for (let i = 0; i < 3; i += 1) {
      sum[i] += a[(i + 1) % 3] * b[(i + 2) % 3] - a[(i + 2) % 3] * b[(i + 1) % 3];
      middle[i] += b[i];
    }
    a = b;
  }
  const left = sum[0] * middle[0] + sum[1] * middle[1] + sum[2] * middle[2] > 0;
  /** The angle on the rim where the line between a point in front and one behind crosses it. */
  const crossing = (p, q) => {
    const t = p.z / (p.z - q.z || 1);
    return Math.atan2(view.cy - (p.y + (q.y - p.y) * t), p.x + (q.x - p.x) * t - view.cx);
  };
  const chains = [];
  for (let k = 0; k < n; k += 1) {
    const [before, p] = [pts[(first + k + n - 1) % n], pts[(first + k) % n]];
    if (p.front && !before.front) chains.push({ from: crossing(p, before), path: [] });
    if (p.front) chains.at(-1).path.push([p.x, p.y]);
    else if (before.front) chains.at(-1).to = crossing(before, p);
  }
  const full = 2 * Math.PI;
  const step = (from, to) => ((((left ? to - from : from - to) % full) + full) % full);
  const paths = [];
  const rest = new Set(chains);
  while (rest.size) {
    const start = rest.values().next().value;
    const path = [];
    let chain = start;
    do {
      rest.delete(chain);
      path.push(...chain.path);
      // Along the rim to the nearest place where the ring comes back.
      const { to } = chain;
      const next = [start, ...rest].reduce((best, c) => (step(to, c.from) < step(to, best.from) ? c : best));
      const angle = step(to, next.from);
      for (let d = 0; d <= angle; d += 0.05) path.push(rim(view, to + (left ? d : -d)));
      path.push(rim(view, next.from));
      chain = next;
    } while (chain !== start);
    paths.push(path);
  }
  return paths;
}
const rim = (view, angle) => [view.cx + Math.cos(angle) * view.scale, view.cy - Math.sin(angle) * view.scale];

/**
 * The outline of a ring of [lon, lat] as closed paths of [x, y] on the screen. On the map a ring may
 * cross the edge (then it is drawn once on each side; clip to the map) or go around a pole.
 */
export function ringPaths(view, ring) {
  if (view.kind === "globe") {
    return rimClip(view, ring);
  }
  const line = [];
  let last = null;
  for (const [lon, lat] of ring) {
    let l = wrapLon(lon - view.lon);
    if (last !== null) l = last + wrapLon(l - last);
    line.push([l, lat]);
    last = l;
  }
  if (!line.length) return [];
  const edge = line.length;
  const turn = Math.round((last + wrapLon(line[0][0] - last) - line[0][0]) / 360);
  if (turn !== 0) {
    // Around a pole: close the shape along the top or the bottom of the map.
    const pole = ring.reduce((s, p) => s + p[1], 0) < 0 ? -90 : 90;
    line.push([line[0][0] + 360 * turn, line[0][1]], [line[0][0] + 360 * turn, pole], [line[0][0], pole]);
  }
  const lons = line.map((p) => p[0]);
  const [lo, hi] = [Math.min(...lons), Math.max(...lons)];
  const paths = [];
  for (const shift of [-360, 0, 360]) {
    if (hi + shift < -180 || lo + shift > 180) continue;
    const path = line.map(([l, lat]) => {
      const [x, y] = equalEarth(l + shift, lat);
      return [view.cx + x * view.scale, view.cy - y * view.scale];
    });
    if (turn !== 0) path.edge = edge + 1; // the first points are the real outline, the rest only closes it
    paths.push(path);
  }
  return paths;
}
/** A line of [lon, lat] as open paths on the screen, cut at the edge of the map or the rim of the globe. */
export function linePaths(view, line) {
  const paths = [];
  let path = [];
  let before = null;
  for (const p of line) {
    const s = project(view, p);
    const jump = before !== null && view.kind === "map" && Math.abs(wrapLon(p[0] - view.lon) - before) > 180;
    if (!s.front || jump) {
      if (path.length > 1) paths.push(path);
      path = [];
    }
    if (s.front) path.push([s.x, s.y]);
    before = wrapLon(p[0] - view.lon);
  }
  if (path.length > 1) paths.push(path);
  return paths;
}
/** The edge of the world on the screen. */
export function worldOutline(view) {
  if (view.kind === "globe") return Array.from({ length: 120 }, (_, i) => [view.cx + Math.cos((i / 60) * Math.PI) * view.scale, view.cy + Math.sin((i / 60) * Math.PI) * view.scale]);
  const side = (lon) => Array.from({ length: 37 }, (_, i) => equalEarth(lon, -90 + i * 5));
  return [...side(-180), ...side(180).reverse()].map(([x, y]) => [view.cx + x * view.scale, view.cy - y * view.scale]);
}
