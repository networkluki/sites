// The sphere, the maps and what they do to shapes. Angles in radians, the sphere has radius 1.
import { LAND } from "./land.js?v=82c229e525";

export const EARTH = 6371; // km
const PI = Math.PI;
const HALF = PI / 2;
export const rad = (d) => (d * PI) / 180;
export const deg = (r) => (r * 180) / PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const vec = (lon, lat) => [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
export const lonLat = ([x, y, z]) => [Math.atan2(y, x), Math.atan2(z, Math.hypot(x, y))];

// ---- Turning the sphere (matrices with the rows after each other) ---------------------------------

const about = (a) => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];
const tilt = (a) => [Math.cos(a), 0, -Math.sin(a), 0, 1, 0, Math.sin(a), 0, Math.cos(a)];
const times = (a, b) => Array.from({ length: 9 }, (_, i) => [0, 1, 2].reduce((s, k) => s + a[3 * Math.floor(i / 3) + k] * b[3 * k + (i % 3)], 0));
export const turn = (m, [x, y, z]) => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
/** Moves one place to another so that north stays north along its meridian. */
export const carry = ([lonA, latA], [lonB, latB]) => times(about(lonB), times(tilt(latB - latA), about(-lonA)));
/** Puts a place in the middle of the map. */
export const centred = (place) => carry(place, [0, 0]);

// ---- The maps -------------------------------------------------------------------------------------

// Robinson's table: every five degrees the length of the parallel and its distance from the equator.
const ROBINSON = [[1, 0], [0.9986, 0.062], [0.9954, 0.124], [0.99, 0.186], [0.9822, 0.248], [0.973, 0.31], [0.96, 0.372], [0.9427, 0.434], [0.9216, 0.4958], [0.8962, 0.5571], [0.8679, 0.6176], [0.835, 0.6769], [0.7986, 0.7346], [0.7597, 0.7903], [0.7186, 0.8435], [0.6732, 0.8936], [0.6213, 0.9394], [0.5722, 0.9761], [0.5322, 1]];
/** A smooth curve through the table (Catmull-Rom). The first column is even around the equator, the second odd. */
function robinson(col, a) {
  const i = Math.min(17, Math.floor(a));
  const f = a - i;
  const at = (n) => (n < 0 ? (col ? -1 : 1) * ROBINSON[-n][col] : n > 18 ? 2 * ROBINSON[18][col] - ROBINSON[17][col] : ROBINSON[n][col]);
  const [p, q, r, s] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  return q + (f * (r - p + f * (2 * p - 5 * q + 4 * r - s + f * (3 * (q - r) + s - p)))) / 2;
}
export const TOP = rad(84); // Mercator never reaches the poles
const [A1, A2, A3, A4] = [1.340264, -0.081106, 0.000893, 0.003796];
const M = Math.sqrt(3) / 2;
/** Each takes longitude and latitude seen from the middle of the map. round: the edge is a circle with this radius. */
export const MAPS = Object.freeze({
  mercator: { at: (l, f) => [l, Math.log(Math.tan(PI / 4 + clamp(f, -TOP, TOP) / 2))] },
  plate: { at: (l, f) => [l, f] },
  peters: { at: (l, f) => [l * Math.SQRT1_2, Math.SQRT2 * Math.sin(f)] },
  robinson: { at: (l, f) => {
    const a = Math.abs(deg(f)) / 5;
    return [0.8487 * robinson(0, a) * l, Math.sign(f) * 1.3523 * robinson(1, a)];
  } },
  winkel: { at: (l, f) => {
    const a = Math.acos(clamp(Math.cos(f) * Math.cos(l / 2), -1, 1));
    const s = a < 1e-9 ? 1 : Math.sin(a) / a;
    return [((l * 2) / PI + (2 * Math.cos(f) * Math.sin(l / 2)) / s) / 2, (f + Math.sin(f) / s) / 2];
  } },
  equal: { at: (l, f) => {
    const p = Math.asin(M * Math.sin(f));
    const [p2, p6] = [p * p, p ** 6];
    return [(l * Math.cos(p)) / (M * (A1 + 3 * A2 * p2 + p6 * (7 * A3 + 9 * A4 * p2))), p * (A1 + A2 * p2 + p6 * (A3 + A4 * p2))];
  } },
  mollweide: { at: (l, f) => {
    let t = f;
    if (Math.abs(Math.abs(f) - HALF) > 1e-7) for (let i = 0; i < 30; i += 1) {
      const step = (2 * t + Math.sin(2 * t) - PI * Math.sin(f)) / (2 + 2 * Math.cos(2 * t));
      t = clamp(t - step, -HALF, HALF);
      if (Math.abs(step) < 1e-9) break;
    }
    return [((2 * Math.SQRT2) / PI) * l * Math.cos(t), Math.SQRT2 * Math.sin(t)];
  } },
  azimuth: { round: PI, at: (l, f) => {
    const [x, y] = [Math.cos(f) * Math.sin(l), Math.sin(f)];
    const far = Math.hypot(x, y);
    const c = Math.atan2(far, Math.cos(f) * Math.cos(l));
    const k = far < 1e-300 ? 1 : c / far;
    return [x * k, y * k];
  } },
  globe: { round: 1, half: true, at: (l, f) => {
    const [x, y] = [Math.cos(f) * Math.sin(l), Math.sin(f)];
    if (Math.cos(f) * Math.cos(l) >= 0) return [x, y];
    const far = Math.hypot(x, y) || 1;
    return [x / far, y / far];
  } },
});
/** The outline of a whole map, always with the same number of points so that one map can turn into another. */
export const EDGE = 240;
export function edge(map) {
  if (map.round) return Array.from({ length: EDGE }, (_, i) => [map.round * Math.cos((i / EDGE - 0.125) * 2 * PI), map.round * Math.sin((i / EDGE - 0.125) * 2 * PI)]);
  const n = EDGE / 4;
  return Array.from({ length: EDGE }, (_, i) => {
    const f = (i % n) / n;
    return map.at(...[[PI, f * PI - HALF], [PI - f * 2 * PI, HALF], [-PI, HALF - f * PI], [-PI + f * 2 * PI, -HALF]][Math.floor(i / n)]);
  });
}
export const frame = (map) => {
  const e = edge(map);
  return [Math.max(...e.map((p) => p[0])), Math.max(...e.map((p) => p[1]))];
};
/** How a map stretches a small spot: area, and how much angles can be wrong (radians). */
export function stretch(map, l, f) {
  const e = 1e-5;
  const g = clamp(f, -HALF + 2 * e, HALF - 2 * e);
  const [a, b, c, d] = [map.at(l + e, g), map.at(l - e, g), map.at(l, g + e), map.at(l, g - e)];
  const [xl, yl] = [0, 1].map((i) => (a[i] - b[i]) / (2 * e * Math.cos(g)));
  const [xf, yf] = [0, 1].map((i) => (c[i] - d[i]) / (2 * e));
  const area = Math.abs(xl * yf - xf * yl);
  const all = xl * xl + yl * yl + xf * xf + yf * yf;
  const [p, q] = [Math.sqrt(all + 2 * area), Math.sqrt(Math.max(0, all - 2 * area))];
  return { area, angle: 2 * Math.asin(clamp(q / p, 0, 1)) };
}
/** The average error over the part of the world where nearly all people and land are, 60° south to 80° north. */
export function errors(map) {
  const spots = [];
  for (let f = -57.5; f < 80; f += 5) for (let l = -175; l < 180; l += 10) {
    if (map.half && Math.cos(rad(f)) * Math.cos(rad(l)) < 0.05) continue;
    spots.push({ w: Math.cos(rad(f)), ...stretch(map, rad(l), rad(f)) });
  }
  const all = spots.reduce((s, p) => s + p.w, 0);
  const mean = spots.reduce((s, p) => s + p.w * Math.log(p.area), 0) / all;
  return { area: Math.exp(spots.reduce((s, p) => s + p.w * Math.abs(Math.log(p.area) - mean), 0) / all) - 1, angle: spots.reduce((s, p) => s + p.w * p.angle, 0) / all };
}
/** The place on the sphere that is drawn at a point. Null outside the map. */
export function invert(map, x, y) {
  if (map.round && Math.hypot(x, y) > map.round) return null;
  let best = [Infinity, 0, 0];
  for (let f = -85; f <= 85; f += 10) for (let l = -175; l <= 175; l += 10) {
    if (map.half && Math.cos(rad(f)) * Math.cos(rad(l)) <= 0) continue;
    const [a, b] = map.at(rad(l), rad(f));
    const d = (a - x) ** 2 + (b - y) ** 2;
    if (d < best[0]) best = [d, rad(l), rad(f)];
  }
  let [, l, f] = best;
  const e = 1e-6;
  for (let i = 0; i < 25; i += 1) {
    const [a, b] = map.at(l, f);
    const [dx, dy] = [x - a, y - b];
    if (Math.hypot(dx, dy) < 1e-10) break;
    const [p, q] = [map.at(l + e, f), map.at(l, f + e)].map((r) => [(r[0] - a) / e, (r[1] - b) / e]);
    const det = p[0] * q[1] - q[0] * p[1];
    if (Math.abs(det) < 1e-12) break;
    l = clamp(l + clamp((dx * q[1] - dy * q[0]) / det, -0.3, 0.3), -PI, PI);
    f = clamp(f + clamp((dy * p[0] - dx * p[1]) / det, -0.3, 0.3), -HALF + 1e-6, HALF - 1e-6);
  }
  const [a, b] = map.at(l, f);
  return Math.hypot(a - x, b - y) < 1e-4 ? [l, f] : null;
}

// ---- Shapes on the sphere -------------------------------------------------------------------------

const STEP = rad(3);
/** Closed ring of [longitude, latitude] with more points where the steps are long. seam marks the edge of the data. */
function dense(points) {
  return points.flatMap(([l, f], i) => {
    const [m, g] = points[(i + 1) % points.length];
    const d = m - l - 2 * PI * Math.round((m - l) / (2 * PI));
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(d) * Math.cos((f + g) / 2), Math.abs(g - f)) / STEP));
    const seam = Math.abs(Math.abs(l) - PI) < 1e-6 && Math.abs(Math.abs(m) - PI) < 1e-6;
    return Array.from({ length: n }, (_, k) => ({ v: vec(l + (d * k) / n, f + ((g - f) * k) / n), seam: seam || (k === 0 && Math.abs(Math.abs(l) - PI) < 1e-6) }));
  });
}
/** Signed area on the sphere: a map that keeps areas makes it an ordinary area. */
function round(points) {
  let [s, l0] = [0, points[0][0]];
  const start = l0;
  const line = points.map(([l, f]) => {
    l0 += l - l0 - 2 * PI * Math.round((l - l0) / (2 * PI));
    return [l0, Math.sin(f)];
  });
  const end = l0 + (start - l0 - 2 * PI * Math.round((start - l0) / (2 * PI)));
  if (Math.abs(end - start) > PI) {
    const pole = Math.sign(line.reduce((t, p) => t + p[1], 0));
    line.push([end, line[0][1]], [end, pole], [start, pole]);
  }
  line.forEach(([x, y], i) => {
    const [a, b] = line[(i + 1) % line.length];
    s += x * b - a * y;
  });
  return s / 2;
}
export const COUNTRIES = LAND.map(([code, rings]) => {
  const list = rings.map((r) => {
    let [x, y] = [0, 0];
    const out = [];
    for (let i = 0; i < r.length; i += 2) {
      x += r[i];
      y += r[i + 1];
      out.push([rad(x / 10), rad(y / 10)]);
    }
    return out;
  });
  const areas = list.map(round);
  const main = dense(list[areas.reduce((best, a, i) => (Math.abs(a) > Math.abs(areas[best]) ? i : best), 0)]);
  const middle = lonLat([0, 1, 2].map((k) => main.reduce((s, p) => s + p.v[k], 0)));
  return { code, rings: list.map(dense), middle, area: Math.abs(areas.reduce((a, b) => a + b, 0)) };
});
export const BY = Object.fromEntries(COUNTRIES.map((c) => [c.code, c]));

/** A ring as pieces inside the map: [longitude, latitude, cut] where cut tells that the point lies on the cut line. */
export function pieces(ring, m) {
  let last = null;
  let high = 0;
  const line = ring.map(({ v, seam }) => {
    const w = turn(m, v);
    const [l, f] = lonLat(w);
    high += w[2];
    last = last === null ? l : last + (l - last - 2 * PI * Math.round((l - last) / (2 * PI)));
    return [last, f, seam];
  });
  const first = line[0];
  const end = last + (first[0] - last - 2 * PI * Math.round((first[0] - last) / (2 * PI)));
  if (Math.abs(end - first[0]) > PI) {
    // The ring goes round a pole: close it along the pole.
    const pole = Math.sign(high) * HALF;
    line.push([end, first[1], true]);
    for (let i = 0; i <= 60; i += 1) line.push([end + ((first[0] - end) * i) / 60, pole, true]);
    line.push([first[0], first[1], true]);
  }
  const [low, top] = [Math.min(...line.map((p) => p[0])), Math.max(...line.map((p) => p[0]))];
  const out = [];
  for (const move of [-2 * PI, 0, 2 * PI]) {
    if (top + move < -PI || low + move > PI) continue;
    let part = line.map(([l, f, c]) => [l + move, f, c]);
    for (const side of [1, -1]) part = cut(part, side);
    if (part.length > 2) out.push(part);
  }
  return out;
}
// The middle of the cut is the point farthest from the middle of the map. On round maps it is drawn as the whole rim,
// so the cut goes round it in a tiny half circle.
const NEAR = [0.01, 0.1, 0.4, 1, 1.8].map(rad);
const ROUND = Array.from({ length: 41 }, (_, i) => ((i - 20) / 40) * PI);
const AROUND = 1e-6;
/** Takes away what lies outside the left or right edge of the map. */
function cut(points, side) {
  const inside = (p) => p[0] * side <= PI;
  if (points.every(inside)) return points;
  const out = [];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    if (inside(p)) out.push(p);
    if (inside(p) !== inside(q)) {
      const k = (side * PI - p[0]) / (q[0] - p[0]);
      out.push([side * PI, p[1] + (q[1] - p[1]) * k, true]);
    }
  });
  // Along the cut more points are needed: on round maps it is not a straight line.
  return out.flatMap((p, i) => {
    const q = out[(i + 1) % out.length];
    if (p[0] !== side * PI || q[0] !== side * PI) return [p];
    const n = Math.ceil(Math.abs(q[1] - p[1]) / STEP);
    const far = side * PI;
    const more = Array.from({ length: Math.max(0, n - 1) }, (_, k) => [far, p[1] + ((q[1] - p[1]) * (k + 1)) / n, true]);
    if (p[1] * q[1] < 0) more.push(...NEAR.flatMap((f) => [[far, f, true], [far, -f, true]]), ...ROUND.map((a) => [far - side * AROUND * Math.cos(a), AROUND * Math.sin(a), true]));
    const way = Math.sign(q[1] - p[1]);
    return [p, ...more.filter(([, f]) => (f - p[1]) * (f - q[1]) < 0).sort((a, b) => (a[1] - b[1]) * way)];
  });
}
/** The area of a country as it looks on the map, before any scale. */
export function shown(map, country, m) {
  return Math.abs(country.rings.reduce((sum, ring) => sum + pieces(ring, m).reduce((s, part) => {
    const flat = part.map(([l, f]) => map.at(l, f));
    return s + flat.reduce((t, [x, y], i) => {
      const [a, b] = flat[(i + 1) % flat.length];
      return t + x * b - a * y;
    }, 0) / 2;
  }, 0), 0));
}
/** A circle on the ground with its middle at a place and a radius in kilometres. */
export function circle([lon, lat], km) {
  const m = carry([0, HALF], [lon, lat]);
  return Array.from({ length: 48 }, (_, i) => ({ v: turn(m, vec((-i * 2 * PI) / 48, HALF - km / EARTH)), seam: false }));
}

// ---- Ways ------------------------------------------------------------------------------------------

export const between = (a, b) => Math.atan2(Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]), a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
/** Points along the shortest way over the ground. */
export function shortest(a, b, n = 90) {
  const d = between(a, b);
  if (d < 1e-9) return [a, b];
  return Array.from({ length: n + 1 }, (_, i) => {
    const [p, q] = [Math.sin(d * (1 - i / n)) / Math.sin(d), Math.sin((d * i) / n) / Math.sin(d)];
    return [0, 1, 2].map((k) => a[k] * p + b[k] * q);
  });
}
/** The shortest way and the straight line on a map between two places (vectors). m turns the sphere for the map. */
export function ways(map, a, b, m) {
  const way = shortest(a, b).map((v) => lonLat(turn(m, v)));
  const [p, q] = [way[0], way.at(-1)].map((g) => map.at(...g));
  const seen = !map.half || [way[0], way.at(-1)].every(([l, f]) => Math.cos(f) * Math.cos(l) > 0);
  const n = 40;
  const line = seen ? Array.from({ length: n + 1 }, (_, i) => invert(map, p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n)) : [null];
  const real = between(a, b) * EARTH;
  if (line.some((s) => !s)) return { way, straight: null, real, bend: null };
  const spots = line.map((s) => vec(...s));
  const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const flat = way.map((g) => map.at(...g));
  // The farthest that the shortest way gets from the straight line, compared with the length of the line.
  const bend = Math.max(...flat.map(([x, y]) => Math.abs((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) / long)) / long;
  return { way, line: [p, q], straight: Math.max(real, spots.slice(1).reduce((s, v, i) => s + between(v, spots[i]), 0) * EARTH), real, bend };
}
