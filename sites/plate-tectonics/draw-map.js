// The two world maps: continents through time, and the plates of today. Only drawing.
import { CENTRES, PIECES, TODAY_ONLY } from "./continents.js?v=7074266cf0";
import { densify, inRing, linePaths, plateVelocity, project, ringPaths, rotate, toLonLat, toVec, worldOutline } from "./geo.js?v=7074266cf0";
import { blockRotation, namesAt, swedenAt } from "./paleo.js?v=7074266cf0";
import { BOUNDARIES, PLATES, POLES } from "./plates-data.js?v=7074266cf0";
import { ARROWS, EVENTS, PLATE_AT, PLATE_IDS, VOLCANOES } from "./world-facts.js?v=7074266cf0";
import { tag } from "./draw-lab.js?v=7074266cf0";

export const BLOCK_COLOURS = Object.freeze({ nam: "#d98a4e", grn: "#e9d9b0", sam: "#7fb069", afr: "#e0b84c", mad: "#c77d5b", arb: "#d6a37a", ind: "#c96f8f", eur: "#8fa8dc", sib: "#a08bc9", nch: "#d9b3d0", sea: "#79bfae", irn: "#c2b280", tib: "#b7a0a0", aus: "#cf6a4d", nzl: "#8fc7a0", ant: "#dfe6ee" });
const PLATE_COLOURS = Object.freeze({ PA: "#1f5f8f", NA: "#7a5230", EU: "#3f6b46", AF: "#7c6a24", SO: "#5b4f8a", AN: "#4f6272", AU: "#8a3f36", IN: "#2f6f76", SA: "#4a7a3a", NZ: "#6b3f78", PS: "#8a6a1f", AR: "#8a4a6a", CA: "#2f7a5c", CO: "#35507f", SC: "#7a4a45", JF: "#5a7a2a" });
const SEA = "#12304f";
const LINE = Object.freeze({ d: "#ff9a5c", c: "#ffffff", t: "#ffe45c" });

const vectors = PIECES.map((p) => ({ block: p.block, points: densify(p.ring, 5).map(toVec) }));
const todayRings = [...PIECES, ...TODAY_ONLY].map((p) => densify(p.ring, 5));
const plateRings = Object.fromEntries(PLATE_IDS.map((id) => [id, PLATES[id].map((r) => densify(r, 4))]));

function trace(ctx, path, close = true) {
  path.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (close) ctx.closePath();
}
function base(ctx, view, colour) {
  ctx.clearRect(0, 0, view.width, view.height);
  ctx.save();
  ctx.beginPath();
  trace(ctx, worldOutline(view));
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.clip();
}
function grid(ctx, view) {
  ctx.strokeStyle = "rgba(255, 255, 255, 0.13)";
  ctx.lineWidth = 1;
  const draw = (line) => {
    for (const path of linePaths(view, line)) {
      ctx.beginPath();
      trace(ctx, path, false);
      ctx.stroke();
    }
  };
  for (let lat = -60; lat <= 60; lat += 30) {
    ctx.strokeStyle = lat === 0 ? "rgba(255, 255, 255, 0.45)" : "rgba(255, 255, 255, 0.13)";
    draw(Array.from({ length: 91 }, (_, i) => [view.lon - 180 + i * 4, lat]));
  }
  for (let lon = -180; lon < 180; lon += 30) draw(Array.from({ length: 37 }, (_, i) => [lon, -90 + i * 5]));
}
function finish(ctx, view) {
  ctx.restore();
  ctx.beginPath();
  trace(ctx, worldOutline(view));
  ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
  ctx.lineWidth = 1;
  ctx.stroke();
}
const small = (view) => Math.min(view.width, view.height * 1.6) < 520;
const font = (view, weight = 600, size = small(view) ? 11 : 13) => `${weight} ${size}px system-ui, sans-serif`;
/** Would a name, w wide on each side of s, stick out over the rim of the globe? */
const sticksOut = (view, s, w) => Math.hypot(Math.abs(s.x - view.cx) + w, Math.abs(s.y - view.cy) + 6) > view.scale;

/** The continents at a time. words: { blocks, seas, sweden, equator }. */
export function drawPaleo(ctx, view, { time, future, names, words }) {
  base(ctx, view, SEA);
  grid(ctx, view);
  const turns = {};
  for (const { block, points } of vectors) {
    turns[block] ??= blockRotation(block, time, future);
    const ring = points.map((p) => toLonLat(rotate(turns[block], p)));
    ctx.fillStyle = BLOCK_COLOURS[block];
    ctx.strokeStyle = "rgba(10, 14, 26, 0.75)";
    ctx.lineWidth = 0.9;
    ctx.lineJoin = "round";
    for (const path of ringPaths(view, ring)) {
      ctx.beginPath();
      trace(ctx, path);
      ctx.fill();
      if (path.edge) {
        ctx.beginPath();
        trace(ctx, path.slice(0, path.edge), false);
      }
      ctx.stroke();
    }
  }
  const boxes = [];
  const put = (text, at, style) => {
    const s = project(view, at);
    if (!s.front || (view.kind === "globe" && s.z < 0.25)) return;
    ctx.font = style.font;
    const w = ctx.measureText(text).width / 2 + 3;
    if (view.kind === "globe" && sticksOut(view, s, w)) return;
    const box = [Math.max(w, Math.min(view.width - w, s.x)), s.y, w, 8];
    if (boxes.some((b) => Math.abs(b[0] - box[0]) < b[2] + w && Math.abs(b[1] - box[1]) < b[3] + 8)) return;
    boxes.push(box);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.strokeStyle = style.halo;
    ctx.strokeText(text, box[0], box[1]);
    ctx.fillStyle = style.colour;
    ctx.fillText(text, box[0], box[1]);
  };
  const [slon, slat] = swedenAt(time, future);
  const s = project(view, [slon, slat]);
  if (s.front) boxes.push([s.x, s.y, 8, 8]);
  if (names) {
    for (const block of ["afr", "nam", "sam", "aus", "ant", "ind", "sib", "eur", "nch", "grn", "sea"]) {
      put(words.blocks[block], toLonLat(rotate(turns[block], toVec(CENTRES[block]))), { font: font(view), colour: "#10131f", halo: "rgba(255, 255, 255, 0.75)" });
    }
    for (const { id, at } of namesAt(time)) put(words.seas[id], at, { font: id === "pangaea" ? font(view, 800, small(view) ? 14 : 18) : font(view, 500), colour: "#d8ecff", halo: "rgba(6, 16, 34, 0.85)" });
  }
  finish(ctx, view);
  if (s.front) {
    ctx.fillStyle = "#ffd500";
    ctx.strokeStyle = "#00306b";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 5.5, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
    ctx.font = font(view, 700);
    tag(ctx, words.sweden, s.x + 10, Math.max(11, s.y - 12), { align: "left", bounds: view.width, colour: "#ffe45c" });
  }
}

/** Small triangles along a boundary, on the side of the plate that rides on top. */
function teeth(ctx, path, side) {
  let left = 8;
  for (let i = 1; i < path.length; i += 1) {
    const [[x1, y1], [x2, y2]] = [path[i - 1], path[i]];
    const size = Math.hypot(x2 - x1, y2 - y1);
    if (!size) continue;
    const [ux, uy] = [(x2 - x1) / size, (y2 - y1) / size];
    for (; left < size; left += 15) {
      const [x, y] = [x1 + ux * left, y1 + uy * left];
      ctx.beginPath();
      ctx.moveTo(x - ux * 4, y - uy * 4);
      ctx.lineTo(x + ux * 4, y + uy * 4);
      ctx.lineTo(x + side * -uy * 7, y + side * ux * 7);
      ctx.closePath();
      ctx.fill();
    }
    left -= size;
  }
}
/** Which side of a drawn line [x, y] is a plate on? 1 = right of the direction on the screen (y down), else -1. */
function sideOf(line, id) {
  // Compared in longitude and latitude, half a degree to each side of the middle of the line.
  const i = Math.max(1, Math.floor(line.length / 2));
  const [[a, b], [c, d]] = [line[i - 1], line[i]];
  const size = Math.hypot(c - a, d - b) || 1;
  const [mx, my] = [(a + c) / 2, (b + d) / 2];
  let right = 0;
  for (const k of [0.6, 1.5, 3]) {
    const p = [mx + ((d - b) / size) * k, my - ((c - a) / size) * k];
    if (PLATES[id].some((ring) => inRing(p, ring))) right += 1;
  }
  return right >= 2 ? 1 : -1;
}
const borders = BOUNDARIES.map(([a, b, type, over, line]) => ({ a, b, type, side: over ? sideOf(line, over) : 0, line: densify(line, 3, false) }));

export function drawMark(ctx, kind, x, y, r) {
  ctx.beginPath();
  if (kind === "quake") ctx.arc(x, y, r, 0, 2 * Math.PI);
  else if (kind === "volcano") trace(ctx, [[x, y - r * 1.2], [x + r * 1.15, y + r * 0.85], [x - r * 1.15, y + r * 0.85]]);
  else trace(ctx, [[x, y - r * 1.25], [x + r * 1.25, y], [x, y + r * 1.25], [x - r * 1.25, y]]);
  ctx.fill();
  ctx.stroke();
}

/** The plates of today. show: { arrows, volcanoes, events }. words: { plates }. */
export function drawToday(ctx, view, { plate, event, show, words }) {
  base(ctx, view, SEA);
  for (const id of PLATE_IDS) {
    ctx.fillStyle = ctx.strokeStyle = PLATE_COLOURS[id];
    ctx.lineWidth = 1;
    for (const ring of plateRings[id]) {
      for (const path of ringPaths(view, ring)) {
        ctx.beginPath();
        trace(ctx, path);
        ctx.fill();
        ctx.stroke();
      }
    }
  }
  ctx.fillStyle = "rgba(255, 255, 255, 0.34)";
  for (const ring of todayRings) {
    for (const path of ringPaths(view, ring)) {
      ctx.beginPath();
      trace(ctx, path);
      ctx.fill();
    }
  }
  grid(ctx, view);
  if (plate) {
    for (const ring of plateRings[plate]) {
      for (const path of ringPaths(view, ring)) {
        ctx.beginPath();
        trace(ctx, path);
        ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
        ctx.fill();
      }
    }
  }
  for (const { a, b, type, side, line } of borders) {
    const chosen = plate && (a === plate || b === plate);
    for (const path of linePaths(view, line)) {
      ctx.setLineDash([]);
      ctx.strokeStyle = "rgba(4, 6, 16, 0.9)";
      ctx.lineWidth = (type === "d" ? 5 : 3.6) + (chosen ? 1.5 : 0);
      ctx.beginPath();
      trace(ctx, path, false);
      ctx.stroke();
      ctx.strokeStyle = ctx.fillStyle = LINE[type];
      ctx.lineWidth = (type === "d" ? 3.4 : 1.8) + (chosen ? 1.2 : 0);
      if (type === "t") ctx.setLineDash([4, 3]);
      ctx.beginPath();
      trace(ctx, path, false);
      ctx.stroke();
      ctx.setLineDash([]);
      if (type === "d") {
        // Moving apart: a double line.
        ctx.strokeStyle = "rgba(4, 6, 16, 0.95)";
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      if (type === "c") teeth(ctx, path, side || 1);
    }
  }
  if (show.volcanoes) {
    ctx.fillStyle = "#ff5b3a";
    ctx.strokeStyle = "#200602";
    ctx.lineWidth = 1;
    for (const at of VOLCANOES) {
      const s = project(view, at);
      if (s.front) drawMark(ctx, "volcano", s.x, s.y, small(view) ? 2.8 : 4);
    }
  }
  if (show.arrows) {
    const list = PLATE_IDS.flatMap((id) => [PLATE_AT[id], ...(ARROWS[id] ?? [])].map((at) => ({ id, at })));
    for (const { id, at } of list) {
      const v = plateVelocity(POLES[id], at);
      const s = project(view, at);
      if (!s.front) continue;
      // The direction on the screen: where a short step along the ground ends up.
      const k = 1 / Math.max(v.speed, 1e-6);
      const e = project(view, [at[0] + (v.east * k) / Math.max(0.2, Math.cos((at[1] * Math.PI) / 180)), at[1] + v.north * k]);
      const size = Math.hypot(e.x - s.x, e.y - s.y) || 1;
      const length = (5 + v.speed * 3.4) * (small(view) ? 0.75 : 1.25);
      const [ux, uy] = [(e.x - s.x) / size, (e.y - s.y) / size];
      const oy = PLATE_AT[id] === at ? 12 : 0; // below the name
      for (const [colour, width] of [["rgba(4, 6, 16, 0.85)", 4.5], ["#ffffff", 2]]) {
        ctx.strokeStyle = ctx.fillStyle = colour;
        ctx.lineWidth = width;
        const [x2, y2] = [s.x + (ux * length) / 2, s.y + oy + (uy * length) / 2];
        ctx.beginPath();
        ctx.moveTo(s.x - (ux * length) / 2, s.y + oy - (uy * length) / 2);
        ctx.lineTo(x2, y2);
        ctx.moveTo(x2 - ux * 6 - uy * 4, y2 - uy * 6 + ux * 4);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x2 - ux * 6 + uy * 4, y2 - uy * 6 - ux * 4);
        ctx.stroke();
      }
    }
  }
  if (show.events) {
    for (const e of [...EVENTS.filter((x) => x.id !== event), ...EVENTS.filter((x) => x.id === event)]) {
      const s = project(view, e.at);
      if (!s.front) continue;
      const on = e.id === event;
      ctx.fillStyle = on ? "#ffffff" : e.kind === "quake" ? "#fff06a" : e.kind === "volcano" ? "#ff8a5c" : "#8fe0ff";
      ctx.strokeStyle = on ? "#d4145a" : "#0a0c18";
      ctx.lineWidth = on ? 3.5 : 1.6;
      drawMark(ctx, e.kind, s.x, s.y, (small(view) ? 4 : 5.5) + (on ? 3 : 0));
    }
  }
  const labels = [];
  for (const id of PLATE_IDS) {
    const s = project(view, PLATE_AT[id]);
    if (!s.front || (view.kind === "globe" && s.z < 0.2)) continue;
    ctx.font = font(view, id === plate ? 800 : 600);
    const text = words.plates[id];
    const w = ctx.measureText(text).width / 2 + 2;
    // On the globe a name that would stick out over the rim is left out.
    if (view.kind === "globe" && sticksOut(view, s, w)) continue;
    const x = Math.max(w, Math.min(view.width - w, s.x));
    if (id !== plate && labels.some((b) => Math.abs(b[0] - x) < b[2] + w && Math.abs(b[1] - s.y) < 13)) continue;
    labels.push([x, s.y, w]);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "rgba(4, 6, 16, 0.9)";
    ctx.strokeText(text, x, s.y);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, x, s.y);
  }
  finish(ctx, view);
}

/** The event under a point on the screen (nearest within `reach` px), or null. */
export function eventAt(view, x, y, reach) {
  let best = null;
  let gap = reach;
  for (const e of EVENTS) {
    const s = project(view, e.at);
    const d = Math.hypot(s.x - x, s.y - y);
    if (s.front && d < gap) [best, gap] = [e.id, d];
  }
  return best;
}
