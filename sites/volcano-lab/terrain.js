// The invented landscape and what flows down through it: lava, hot avalanches and mudflows.
// Everything is computed from one height function, with the same result every time. No DOM.
// x and y in km (y grows to the south), heights in metres.
import { makeRandom } from "./prng.js?v=6739e8b288";

export const LAND = Object.freeze({ x0: -36, y0: -24, width: 72, height: 48, cell: 0.25 });
export const COLS = LAND.width / LAND.cell;
export const ROWS = LAND.height / LAND.cell;
export const VOLCANO = Object.freeze({ x: -5, y: -3 });

// Four valleys from the mountain to the sea or to the edge of the map.
export const RIVERS = Object.freeze({
  north: Object.freeze([[-5.5, -5], [-7, -9], [-4, -13], [-6, -18], [-3, -24]]),
  east: Object.freeze([[-3, -3.5], [2, -5], [7, -3], [13, -4.5], [19, -1], [26, 1], [31, 5]]),
  south: Object.freeze([[-4.5, -1], [-3, 4], [-6, 9], [-2, 14], [1, 19], [4, 24]]),
  west: Object.freeze([[-7, -3], [-12, -1], [-17, -4], [-23, -2], [-29, -5], [-36, -4]]),
});
export const RIVER_IDS = Object.freeze(Object.keys(RIVERS));

// Places in the landscape. The names are invented; kinds decide which advice is shown.
export const PLACES = Object.freeze([
  Object.freeze({ id: "askby", name: "Askby", x: 6.5, y: -3.6, kind: "town" }),
  Object.freeze({ id: "flodvik", name: "Flodvik", x: 29.5, y: 3.8, kind: "town" }),
  Object.freeze({ id: "norrdal", name: "Norrdal", x: -5.2, y: -17, kind: "town" }),
  Object.freeze({ id: "sunnaker", name: "Sunnåker", x: -9.5, y: 6.5, kind: "farm" }),
  Object.freeze({ id: "granhed", name: "Granhed", x: 13, y: -15, kind: "farm" }),
  Object.freeze({ id: "flygfaltet", name: "Slättmo", x: 20, y: -8.5, kind: "airport" }),
  Object.freeze({ id: "hamnudd", name: "Hamnudd", x: 7.5, y: 17.5, kind: "town" }),
  Object.freeze({ id: "vastersjo", name: "Västersjö", x: -26, y: -5.6, kind: "town" }),
]);
export const ROADS = Object.freeze([
  Object.freeze([[-36, -6.5], [-26, -5.6], [-15, -9], [-5.2, -17], [4, -15.5], [13, -15], [20, -8.5], [29.5, 3.8]]),
  Object.freeze([[-26, -5.6], [-18, 3], [-9.5, 6.5], [-1, 12], [7.5, 17.5], [18, 12], [29.5, 3.8]]),
  Object.freeze([[6.5, -3.6], [13, -7], [20, -8.5]]),
]);

const smooth = (t) => t * t * (3 - 2 * t);
const HILLS = (() => {
  const random = makeRandom(4711);
  const size = 40;
  const grid = Float64Array.from({ length: size * size }, () => random() - 0.5);
  return (x, y) => {
    const gx = x + 1000;
    const gy = y + 1000;
    const [ix, iy] = [Math.floor(gx), Math.floor(gy)];
    const [fx, fy] = [smooth(gx - ix), smooth(gy - iy)];
    const at = (a, b) => grid[(b % size) * size + (a % size)];
    return (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy;
  };
})();

/** Distance in km from a point to a line of points, and how far along it (0–1) the nearest place is. */
export function toLine(x, y, line) {
  let best = Infinity;
  let along = 0;
  for (let i = 1; i < line.length; i += 1) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
    const d = Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
    if (d < best) {
      best = d;
      along = (i - 1 + t) / (line.length - 1);
    }
  }
  return { distance: best, along };
}

/** Height of the ground in metres; below 0 is sea. */
export function groundHeight(x, y) {
  const r = Math.hypot(x - VOLCANO.x, y - VOLCANO.y);
  const coast = 31.5 - 0.42 * (x + 3) + 2.5 * HILLS(x / 7, y / 7) - y; // km of land left towards the south-east
  let h = 330 * (1 - Math.exp(-Math.max(0, coast) / 9)) + (coast < 0 ? 25 * coast : 0);
  h += 260 * HILLS(x / 9, y / 9) * Math.min(1, Math.max(0, coast) / 6) + 60 * HILLS(x / 2.5 + 7, y / 2.5) * Math.min(1, Math.max(0, coast) / 4);
  h += 420 * Math.exp(-(((x + 26) / 9) ** 2) - ((y + 20) / 6) ** 2) + 380 * Math.exp(-(((x - 27) / 8) ** 2) - ((y + 19) / 6) ** 2);
  h += 2150 * Math.exp(-((r / 5.2) ** 1.15));
  if (r < 0.7) h -= 260 * (1 - (r / 0.7) ** 2); // the crater
  for (const id of RIVER_IDS) {
    const { distance, along } = toLine(x, y, RIVERS[id]);
    if (distance > 4) continue;
    const width = 0.45 + 0.9 * along;
    const floor = Math.max(-5, 900 * (1 - along) ** 3 + 170 * (1 - along));
    const cut = Math.exp(-((distance / width) ** 2));
    if (h > floor) h -= (h - floor) * cut * 0.9;
  }
  return h;
}

const index = (col, row) => row * COLS + col;
const colOf = (x) => Math.min(COLS - 1, Math.max(0, Math.floor((x - LAND.x0) / LAND.cell)));
const rowOf = (y) => Math.min(ROWS - 1, Math.max(0, Math.floor((y - LAND.y0) / LAND.cell)));
const xOf = (col) => LAND.x0 + (col + 0.5) * LAND.cell;
const yOf = (row) => LAND.y0 + (row + 0.5) * LAND.cell;
const NEIGHBOURS = Object.freeze([[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]);

/** The heights as a grid, and a copy with every hollow filled so that water can always run on. */
function makeGrid() {
  const heights = new Float64Array(COLS * ROWS);
  for (let row = 0; row < ROWS; row += 1) for (let col = 0; col < COLS; col += 1) heights[index(col, row)] = groundHeight(xOf(col), yOf(row));
  const filled = Float64Array.from(heights);
  const done = new Uint8Array(COLS * ROWS);
  // Priority flood: work inwards from the edge and the sea, always from the lowest cell.
  const heap = [];
  const push = (i) => {
    heap.push(i);
    let c = heap.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (filled[heap[p]] <= filled[heap[c]]) break;
      [heap[p], heap[c]] = [heap[c], heap[p]];
      c = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let p = 0;
      for (;;) {
        let c = 2 * p + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && filled[heap[c + 1]] < filled[heap[c]]) c += 1;
        if (filled[heap[p]] <= filled[heap[c]]) break;
        [heap[p], heap[c]] = [heap[c], heap[p]];
        p = c;
      }
    }
    return top;
  };
  for (let i = 0; i < heights.length; i += 1) {
    const col = i % COLS;
    const row = (i - col) / COLS;
    if (heights[i] < 0 || col === 0 || row === 0 || col === COLS - 1 || row === ROWS - 1) {
      done[i] = 1;
      push(i);
    }
  }
  while (heap.length) {
    const i = pop();
    const col = i % COLS;
    const row = (i - col) / COLS;
    for (const [dc, dr] of NEIGHBOURS) {
      const [c, r] = [col + dc, row + dr];
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue;
      const j = index(c, r);
      if (done[j]) continue;
      done[j] = 1;
      filled[j] = Math.max(filled[j], filled[i] + 0.01);
      push(j);
    }
  }
  return { heights, filled };
}
let grid = null;
export function land() {
  grid ??= makeGrid();
  return grid;
}

/** Follows the steepest way down from a point: a list of [x, y] in km, until the sea, the edge or `limit` km. */
export function downhill(x, y, limit, wobble = null) {
  const { heights, filled } = land();
  let col = colOf(x);
  let row = rowOf(y);
  const path = [[x, y]];
  let length = 0;
  const seen = new Set([index(col, row)]);
  while (length < limit) {
    const here = index(col, row);
    if (heights[here] < 0) break;
    let best = null;
    let drop = 0;
    for (const [dc, dr] of NEIGHBOURS) {
      const [c, r] = [col + dc, row + dr];
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return { path, length, end: "edge" };
      const j = index(c, r);
      if (seen.has(j)) continue;
      const d = (filled[here] - filled[j] + (wobble ? wobble() : 0)) / Math.hypot(dc, dr);
      if (best === null || d > drop) {
        best = [c, r];
        drop = d;
      }
    }
    if (!best) break;
    const next = [xOf(best[0]), yOf(best[1])];
    const [px, py] = path[path.length - 1];
    const stepLength = Math.hypot(next[0] - px, next[1] - py);
    if (length + stepLength > limit) {
      const f = (limit - length) / stepLength;
      path.push([px + f * (next[0] - px), py + f * (next[1] - py)]);
      return { path, length: limit, end: "stopped" };
    }
    path.push(next);
    length += stepLength;
    [col, row] = best;
    seen.add(index(col, row));
  }
  return { path, length, end: heights[index(col, row)] < 0 ? "sea" : "stopped" };
}

/** Paths that lava may take: several tries with small random bumps, as real lava is not quite predictable. */
export function lavaPaths(lengthKm, fissureKm = 0, tries = 10) {
  if (!(lengthKm > 0.05)) return [];
  const random = makeRandom(1783);
  const paths = [];
  for (let i = 0; i < tries; i += 1) {
    // A crack runs through the top, as at Hekla, and lava starts anywhere along it; from a round vent at a low place in the rim, to the south.
    const s = fissureKm > 0 ? (i / Math.max(1, tries - 1) - 0.5) * Math.min(10, fissureKm) : 0;
    const angle = 0.9 + random() * 0.9;
    const x = fissureKm > 0 ? VOLCANO.x + s * 0.35 : VOLCANO.x + 0.8 * Math.cos(angle);
    const y = fissureKm > 0 ? VOLCANO.y + s : VOLCANO.y + 0.8 * Math.sin(angle);
    paths.push(downhill(x, y, lengthKm, () => (random() - 0.5) * 24));
  }
  return paths;
}

/**
 * The reach of a hot avalanche in 120 directions (km), with the "energy cone": it starts at a height and
 * loses `drag` metres for every metre along the ground, and stops where the ground rises above that line.
 */
export function avalancheReach(startHeight, drag, directions = 120) {
  if (!(startHeight > 0) || !(drag > 0)) return [];
  return Array.from({ length: directions }, (_, i) => {
    const angle = (2 * Math.PI * i) / directions;
    let r = 0;
    for (; r < 60; r += 0.25) {
      const x = VOLCANO.x + (r + 0.25) * Math.cos(angle);
      const y = VOLCANO.y + (r + 0.25) * Math.sin(angle);
      if (r > 1 && groundHeight(x, y) > startHeight - drag * (r + 0.25) * 1000) break;
      if (groundHeight(x, y) < -60) break;
    }
    return r;
  });
}

/** Cross-section (m²) and covered area (m²) of a mudflow from its volume in m³ (Iverson and others 1998). */
export const mudflowSize = (volume) => ({ section: 0.05 * volume ** (2 / 3), area: 200 * volume ** (2 / 3) });

/** A mudflow down one valley: a list of { x, y, width } (km) that together cover the area above. */
export function mudflow(river, volume) {
  if (!(volume > 0)) return { reaches: [], length: 0, end: "none" };
  const { section, area } = mudflowSize(volume);
  const [sx, sy] = RIVERS[river][0];
  const { path, end } = downhill(sx, sy, 90);
  const reaches = [];
  let covered = 0;
  let length = 0;
  for (let i = 1; i < path.length; i += 1) {
    const [x, y] = path[i];
    const [px, py] = path[i - 1];
    const step = Math.hypot(x - px, y - py);
    if (!step) continue;
    // The profile across the valley, every 25 m, is filled from its bottom until it holds the cross-section.
    const [nx, ny] = [-(y - py) / step, (x - px) / step];
    const profile = [];
    for (let s = -2; s <= 2; s += 0.025) profile.push(groundHeight(x + nx * s, y + ny * s));
    const floor = Math.min(...profile);
    let low = floor;
    let high = floor + 200;
    for (let k = 0; k < 24; k += 1) {
      const level = (low + high) / 2;
      let filledArea = 0;
      for (const z of profile) filledArea += Math.max(0, level - z) * 25;
      if (filledArea < section) low = level;
      else high = level;
    }
    const width = Math.max(0.025, profile.filter((z) => z < high).length * 0.025);
    reaches.push({ x, y, width });
    covered += width * step * 1e6;
    length += step;
    if (covered >= area) return { reaches, length, end: "stopped" };
  }
  return { reaches, length, end };
}
