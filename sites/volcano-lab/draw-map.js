// The map: an invented landscape from above, with ash, lava, hot avalanches and mudflows on top.
import { LINES } from "./hazards.js?v=6739e8b288";
import { COLS, LAND, PLACES, RIVERS, ROADS, ROWS, VOLCANO, land } from "./terrain.js?v=6739e8b288";

const STEP = 2; // ash is worked out in every second cell
const N = COLS / STEP + 1;
const M = ROWS / STEP + 1;
let base = null;

/** Land and sea with light from the north-west, painted once. */
function baseImage() {
  if (base) return base;
  const { heights } = land();
  base = document.createElement("canvas");
  base.width = COLS;
  base.height = ROWS;
  const ctx = base.getContext("2d");
  const image = ctx.createImageData(COLS, ROWS);
  const ramp = [[0, 150, 172, 128], [250, 171, 182, 134], [600, 190, 178, 138], [1200, 168, 148, 124], [1900, 150, 140, 136], [2400, 226, 226, 230]];
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const i = row * COLS + col;
      const z = heights[i];
      const zx = heights[row * COLS + Math.min(COLS - 1, col + 1)] - heights[row * COLS + Math.max(0, col - 1)];
      const zy = heights[Math.min(ROWS - 1, row + 1) * COLS + col] - heights[Math.max(0, row - 1) * COLS + col];
      let colour;
      if (z < 0) colour = [96, 142, 178];
      else {
        const k = Math.max(0, ramp.findLastIndex((r) => r[0] <= z));
        const a = ramp[k];
        const b = ramp[Math.min(ramp.length - 1, k + 1)];
        const f = b === a ? 0 : Math.min(1, (z - a[0]) / (b[0] - a[0]));
        const light = Math.min(1.28, Math.max(0.55, 1 + (zx + zy) / 420));
        colour = [1, 2, 3].map((c) => (a[c] + f * (b[c] - a[c])) * light);
      }
      image.data.set([...colour.map((c) => Math.min(255, c)), 255], i * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
  return base;
}

/** Ash thickness in mm at the corners of a coarse grid. */
export function ashGrid(ashAt) {
  const grid = new Float64Array(N * M);
  for (let r = 0; r < M; r += 1) for (let c = 0; c < N; c += 1) grid[r * N + c] = ashAt(LAND.x0 + c * STEP * LAND.cell, LAND.y0 + r * STEP * LAND.cell);
  return grid;
}

/** The line where the grid has a value: pieces [x1, y1, x2, y2] in km (marching squares, on logarithms). */
function contour(grid, value) {
  const level = Math.log(value);
  const out = [];
  const at = (c, r) => Math.log(Math.max(1e-9, grid[r * N + c])) - level;
  const size = STEP * LAND.cell;
  for (let r = 0; r < M - 1; r += 1) {
    for (let c = 0; c < N - 1; c += 1) {
      const corner = [at(c, r), at(c + 1, r), at(c + 1, r + 1), at(c, r + 1)];
      const cuts = [];
      const places = [[0, 0], [1, 0], [1, 1], [0, 1]];
      for (let k = 0; k < 4; k += 1) {
        const [a, b] = [corner[k], corner[(k + 1) % 4]];
        if (a >= 0 === b >= 0) continue;
        const f = a / (a - b);
        const [p, q] = [places[k], places[(k + 1) % 4]];
        cuts.push([LAND.x0 + (c + p[0] + f * (q[0] - p[0])) * size, LAND.y0 + (r + p[1] + f * (q[1] - p[1])) * size]);
      }
      for (let k = 0; k + 1 < cuts.length; k += 2) out.push([...cuts[k], ...cuts[k + 1]]);
    }
  }
  return out;
}

function ashShade(grid) {
  const canvas = document.createElement("canvas");
  canvas.width = N;
  canvas.height = M;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(N, M);
  for (let i = 0; i < grid.length; i += 1) {
    const k = LINES.filter((mm) => grid[i] >= mm).length;
    image.data.set([72, 66, 74, [0, 60, 110, 160, 205][k]], i * 4);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function trace(ctx, points, px, py) {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(px(x), py(y));
}
function text(ctx, words, x, y, { size = 12, align = "center", width }) {
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  const w = ctx.measureText(words).width;
  const left = Math.min(width - w - 5, Math.max(5, align === "center" ? x - w / 2 : x));
  ctx.fillStyle = "rgba(255,255,255,0.86)";
  ctx.fillRect(left - 3, y - size / 2 - 2, w + 6, size + 4);
  ctx.fillStyle = "#15171d";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(words, left, y + 0.5);
}

/** show: { ash, lava, hot, mud }; at: the chosen point { x, y }; words: { mm(n), wind, north }. */
export function drawMap(ctx, width, height, s, grid, { show, at, wind, words }) {
  const px = (x) => ((x - LAND.x0) / LAND.width) * width;
  const py = (y) => ((y - LAND.y0) / LAND.height) * height;
  const km = width / LAND.width;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(baseImage(), 0, 0, width, height);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const points of Object.values(RIVERS)) {
    trace(ctx, points, px, py);
    ctx.strokeStyle = "rgba(60,110,160,0.75)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  for (const points of ROADS) {
    trace(ctx, points, px, py);
    ctx.strokeStyle = "rgba(70,50,40,0.6)";
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (show.ash && s.heaps.length) ctx.drawImage(ashShade(grid), -km * 0.25, -km * 0.25, width + km * 0.5, height + km * 0.5);
  if (show.hot && s.avalanche) {
    const { reach } = s.avalanche;
    trace(ctx, reach.map((r, i) => [VOLCANO.x + r * Math.cos((2 * Math.PI * i) / reach.length), VOLCANO.y + r * Math.sin((2 * Math.PI * i) / reach.length)]), px, py);
    ctx.closePath();
    ctx.fillStyle = "rgba(226,92,20,0.3)";
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "rgba(140,40,0,0.75)";
    ctx.lineWidth = 1;
    for (let x = -height; x < width; x += 9) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + height, height);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = "#8c2800";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (show.mud) {
    for (const { reaches } of s.lahars) {
      if (reaches.length < 2) continue;
      for (const [colour, extra] of [["#2b1240", 2.6], ["#b48ae0", 0]]) {
        ctx.strokeStyle = colour;
        for (let i = 1; i < reaches.length; i += 1) {
          ctx.lineWidth = Math.max(2.4, reaches[i].width * km) + extra;
          ctx.beginPath();
          ctx.moveTo(px(reaches[i - 1].x), py(reaches[i - 1].y));
          ctx.lineTo(px(reaches[i].x), py(reaches[i].y));
          ctx.stroke();
        }
      }
    }
  }
  if (show.lava) {
    for (const [colour, w] of [["#4d0d00", 5], ["#ff6a2a", 2.4]]) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = w;
      for (const { path } of s.lava) {
        trace(ctx, path, px, py);
        ctx.stroke();
      }
    }
  }
  const small = width < 480;
  const size = small ? 11 : 13;
  if (show.ash) {
    // The names of the places, the crater, the wind and the scale are drawn on top, so their spots are taken.
    const taken = [...PLACES.map((p) => [px(p.x), py(p.y) + (p.y > 14 ? -17 : 17)]), [px(VOLCANO.x), py(VOLCANO.y)], [56, 20], [width - 50, height - 16]];
    LINES.forEach((mm, k) => {
      const pieces = contour(grid, mm);
      if (!pieces.length) return;
      ctx.beginPath();
      for (const [x1, y1, x2, y2] of pieces) {
        ctx.moveTo(px(x1), py(y1));
        ctx.lineTo(px(x2), py(y2));
      }
      ctx.strokeStyle = "#17141c";
      ctx.lineWidth = 1 + k * 0.5;
      ctx.stroke();
      // The number where the line is lowest on the map and there is room.
      const spot = [...pieces].sort((a, b) => b[1] - a[1]).find((p) => {
        const [x, y] = [px(p[0]), py(p[1])];
        return y < height - 12 && y > 12 && x > 24 && x < width - 24 && taken.every((q) => Math.hypot((q[0] - x) / 3, q[1] - y) > size + 4);
      });
      if (!spot) return;
      taken.push([px(spot[0]), py(spot[1])]);
      text(ctx, words.mm(mm), px(spot[0]), py(spot[1]), { size, width });
    });
  }
  // The crater, the places and the chosen point.
  ctx.fillStyle = "#15171d";
  ctx.beginPath();
  ctx.moveTo(px(VOLCANO.x), py(VOLCANO.y) - 7);
  ctx.lineTo(px(VOLCANO.x) + 7, py(VOLCANO.y) + 5);
  ctx.lineTo(px(VOLCANO.x) - 7, py(VOLCANO.y) + 5);
  ctx.fill();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  for (const p of PLACES) {
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "#15171d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (p.kind === "airport") ctx.rect(px(p.x) - 4, py(p.y) - 4, 8, 8);
    else ctx.arc(px(p.x), py(p.y), 4, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
    text(ctx, p.name, px(p.x), py(p.y) + (p.y > 14 ? -17 : 17), { size, width });
  }
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 5;
  for (const [colour, w] of [["#ffffff", 5], ["#0b4f8a", 2.4]]) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(px(at.x), py(at.y), 9, 0, 2 * Math.PI);
    ctx.stroke();
  }
  // Wind arrow and scale
  const [ax, ay] = [28, 30];
  const angle = (wind * Math.PI) / 180;
  ctx.fillStyle = "rgba(255,255,255,0.86)";
  ctx.beginPath();
  ctx.arc(ax, ay, 21, 0, 2 * Math.PI);
  ctx.fill();
  ctx.strokeStyle = "#15171d";
  ctx.lineWidth = 2.4;
  const [dx, dy] = [Math.sin(angle), -Math.cos(angle)];
  ctx.beginPath();
  ctx.moveTo(ax - dx * 13, ay - dy * 13);
  ctx.lineTo(ax + dx * 13, ay + dy * 13);
  ctx.lineTo(ax + dx * 5 - dy * 6, ay + dy * 5 + dx * 6);
  ctx.moveTo(ax + dx * 13, ay + dy * 13);
  ctx.lineTo(ax + dx * 5 + dy * 6, ay + dy * 5 - dx * 6);
  ctx.stroke();
  text(ctx, words.wind, 56, 14, { size: 11, align: "left", width });
  const bar = 10 * km;
  ctx.fillStyle = "rgba(255,255,255,0.86)";
  ctx.fillRect(width - bar - 14, height - 27, bar + 10, 23);
  ctx.fillStyle = "#15171d";
  ctx.fillRect(width - bar - 9, height - 10, bar, 3);
  ctx.font = "600 11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("10 km", width - bar / 2 - 9, height - 14);
  ctx.restore();
}
/** Place in km under a pixel. */
export const toLand = (width, height, x, y) => ({ x: LAND.x0 + (Math.min(width, Math.max(0, x)) / width) * LAND.width, y: LAND.y0 + (Math.min(height, Math.max(0, y)) / height) * LAND.height });
