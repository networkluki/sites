// The smaller pictures: the epicentre map and its seismograms, the island chain, the rising shore and
// Sweden's latitude. Only drawing.
import { quakeMark, tag } from "./draw-lab.js?v=7074266cf0";
import { HAWAII, drifted, islandHeight } from "./hotspot.js?v=7074266cf0";
import { AREA, STATIONS, TRACE_SECONDS, arrivals, dist, distanceFromGap, wiggle } from "./waves.js?v=7074266cf0";

const BACK = "#0b1a30";
const TEXT = "#f1f4fb";
const DIM = "rgba(255, 255, 255, 0.72)";
export const STATION_COLOURS = Object.freeze(["#6fc3ff", "#ffb454", "#8fe39a"]);
const DASHES = Object.freeze([[], [9, 5], [3, 4]]);
const font = (size, weight = 400) => `${weight} ${size}px system-ui, sans-serif`;
function back(ctx, width, height, colour = BACK) {
  ctx.clearRect(0, 0, width, height);
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, width, height);
}
function label(ctx, text, x, y, { align = "left", colour = TEXT, size = 12, weight = 400 } = {}) {
  ctx.font = font(size, weight);
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}
function line(ctx, points) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

/** The scale of the epicentre map: the whole area fits in the picture. */
export function quakeView(width, height) {
  const scale = Math.min(width / AREA.width, height / AREA.height);
  const [ox, oy] = [(width - AREA.width * scale) / 2, (height - AREA.height * scale) / 2];
  return { scale, x: (km) => ox + km * scale, y: (km) => oy + km * scale, km: (px, py) => ({ x: (px - ox) / scale, y: (py - oy) / scale }) };
}
function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
}
/** what: { gaps, guess, computed, quake, shown, wave (seconds or null), words, distance } */
export function drawQuakeMap(ctx, width, height, what) {
  back(ctx, width, height, "#173a2c");
  const v = quakeView(width, height);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
  ctx.lineWidth = 1;
  for (let km = 0; km <= AREA.width; km += 50) line(ctx, [[v.x(km), 0], [v.x(km), height]]);
  for (let km = 0; km <= AREA.height; km += 50) line(ctx, [[0, v.y(km)], [width, v.y(km)]]);
  if (what.wave !== null) {
    for (const [slowness, colour, dash] of [[arrivals(1).p, "#ffffff", []], [arrivals(1).s, "#ff9d6b", [7, 5]]]) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = 2.5;
      ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.arc(v.x(what.quake.x), v.y(what.quake.y), (what.wave / slowness) * v.scale, 0, 2 * Math.PI);
      ctx.stroke();
    }
  }
  STATIONS.forEach((s, i) => {
    ctx.strokeStyle = STATION_COLOURS[i];
    ctx.setLineDash(DASHES[i]);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(v.x(s.x), v.y(s.y), distanceFromGap(what.gaps[i]) * v.scale, 0, 2 * Math.PI);
    ctx.stroke();
  });
  ctx.setLineDash([]);
  STATIONS.forEach((s, i) => {
    ctx.fillStyle = STATION_COLOURS[i];
    ctx.strokeStyle = "#06101c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(v.x(s.x), v.y(s.y) + 10);
    ctx.lineTo(v.x(s.x) - 11, v.y(s.y) - 9);
    ctx.lineTo(v.x(s.x) + 11, v.y(s.y) - 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    label(ctx, s.id, v.x(s.x), v.y(s.y) - 3, { align: "center", colour: "#06101c", size: 12, weight: 800 });
  });
  ctx.font = font(12, 600);
  if (what.computed) {
    const [x, y] = [v.x(what.computed.x), v.y(what.computed.y)];
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 7, y - 7, 14, 14);
    tag(ctx, what.words.computed, x, Math.min(height - 12, y + 22), { bounds: width });
  }
  if (what.shown) {
    const [x, y] = [v.x(what.quake.x), v.y(what.quake.y)];
    ctx.fillStyle = "#fff06a";
    ctx.strokeStyle = "#1b1200";
    ctx.lineWidth = 2;
    star(ctx, x, y, 13);
    ctx.fill();
    ctx.stroke();
    tag(ctx, what.words.epicentre, x, Math.max(12, y - 25), { bounds: width });
  }
  if (what.guess) {
    const [x, y] = [v.x(what.guess.x), v.y(what.guess.y)];
    for (const [colour, w] of [["#06101c", 5], ["#ff6b9d", 2.5]]) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = w;
      line(ctx, [[x - 11, y], [x + 11, y]]);
      line(ctx, [[x, y - 11], [x, y + 11]]);
    }
  }
  // 100 km
  ctx.strokeStyle = TEXT;
  ctx.lineWidth = 2;
  const x0 = width - 12 - 100 * v.scale;
  line(ctx, [[x0, height - 9], [width - 12, height - 9]]);
  label(ctx, "100 km", x0 + 50 * v.scale, height - 20, { align: "center" });
}
/** Three curves with the P arrival and the S marker that the visitor moves. */
export function drawTraces(ctx, width, height, { gaps, quake, wave, words }) {
  back(ctx, width, height);
  const left = 26;
  const bottom = 30;
  const X = (s) => left + (s / TRACE_SECONDS) * (width - left - 8);
  const row = (height - bottom) / 3;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 1;
  for (let s = 0; s <= TRACE_SECONDS; s += 20) {
    line(ctx, [[X(s), 0], [X(s), height - bottom]]);
    label(ctx, String(s), X(s), height - 21, { align: s === TRACE_SECONDS ? "right" : "center", colour: DIM, size: 11 });
  }
  label(ctx, words.secondsAfter, width / 2, height - 7, { align: "center", colour: DIM, size: 11 });
  STATIONS.forEach((s, i) => {
    const mid = row * (i + 0.5);
    const km = dist(s, quake);
    const end = wave === null ? TRACE_SECONDS : Math.min(TRACE_SECONDS, wave);
    ctx.strokeStyle = STATION_COLOURS[i];
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let px = left; px <= X(end); px += 0.75) {
      const y = mid - wiggle(((px - left) / (width - left - 8)) * TRACE_SECONDS, km, i) * row * 0.46;
      if (px === left) ctx.moveTo(px, y);
      else ctx.lineTo(px, y);
    }
    ctx.stroke();
    label(ctx, s.id, 13, mid, { align: "center", colour: STATION_COLOURS[i], size: 15, weight: 800 });
    const p = arrivals(km).p;
    if (p <= end) {
      for (const [at, name, colour] of [[p, "P", "#ffffff"], [p + gaps[i], "S", "#ff9d6b"]]) {
        ctx.strokeStyle = colour;
        ctx.lineWidth = 2;
        ctx.setLineDash(name === "P" ? [] : [6, 3]);
        line(ctx, [[X(at), mid - row * 0.46], [X(at), mid + row * 0.46]]);
        ctx.setLineDash([]);
        label(ctx, name, X(at) + 4, mid - row * 0.36, { colour, size: 12, weight: 800 });
      }
    }
  });
}

/** The island chain above, and ages against distances below. */
export function drawHotspot(ctx, width, height, { speed, time, words }) {
  back(ctx, width, height, "#10213f");
  const top = Math.round(height * 0.42);
  const sea = top * 0.52;
  const kmWide = 2700;
  const pad = 14;
  const hot = width - Math.max(40, width * 0.08);
  const X = (km) => hot - (km / kmWide) * (hot - pad);
  const k = top * 0.075; // px per km of height
  ctx.fillStyle = "#235f95";
  ctx.fillRect(0, sea, width, top - sea);
  // Mantle and the hot rock that rises.
  ctx.fillStyle = "#7d3222";
  ctx.fillRect(0, sea + 5 * k + 12, width, top);
  const glow = ctx.createLinearGradient(0, sea + 5 * k, 0, top);
  glow.addColorStop(0, "#ffb347");
  glow.addColorStop(1, "#c4502c");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.moveTo(hot - 5, sea + 5 * k + 4);
  ctx.lineTo(hot + 5, sea + 5 * k + 4);
  ctx.lineTo(hot + 20, top);
  ctx.lineTo(hot - 20, top);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#3d4657";
  ctx.fillRect(0, sea + 5 * k, width, 12);
  // A new volcano every 1.4 million years.
  for (let born = 0; born <= time + 1e-9; born += 1.4) {
    const age = time - born;
    const x = X(drifted(speed, age));
    if (x < -30) continue;
    const y = sea - islandHeight(age) * k;
    const base = sea + 5 * k;
    const half = 8 + (base - y) * 0.5;
    ctx.fillStyle = y < sea ? "#6f9a52" : "#56657c";
    ctx.beginPath();
    ctx.moveTo(x - half, base);
    ctx.quadraticCurveTo(x - 4, y, x, y);
    ctx.quadraticCurveTo(x + 4, y, x + half, base);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "rgba(60, 140, 210, 0.45)";
  ctx.fillRect(0, sea, width, 5 * k);
  ctx.strokeStyle = "#9fd4ff";
  ctx.lineWidth = 1.5;
  line(ctx, [[0, sea], [width, sea]]);
  ctx.font = font(12, 600);
  tag(ctx, words.hot, hot, top - 14, { bounds: width });
  tag(ctx, `← ${words.plate}`, 6, 13, { align: "left" });
  // The chart.
  ctx.fillStyle = BACK;
  ctx.fillRect(0, top, width, height - top);
  const box = { left: 46, right: width - 12, top: top + 26, bottom: height - 34 };
  const CX = (age) => box.left + (age / 30) * (box.right - box.left);
  const CY = (km) => box.bottom - (km / kmWide) * (box.bottom - box.top);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
  ctx.lineWidth = 1;
  for (let km = 0; km <= 2500; km += 500) {
    line(ctx, [[box.left, CY(km)], [box.right, CY(km)]]);
    label(ctx, String(km), box.left - 5, CY(km), { align: "right", colour: DIM, size: 11 });
  }
  for (let age = 0; age <= 30; age += 5) label(ctx, String(age), CX(age), box.bottom + 11, { align: "center", colour: DIM, size: 11 });
  label(ctx, words.km, 6, top + 13, { colour: DIM });
  label(ctx, words.age, (box.left + box.right) / 2, height - 9, { align: "center", colour: DIM });
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.left, box.top - 8, box.right - box.left, box.bottom - box.top + 8);
  ctx.clip();
  ctx.strokeStyle = "#ffb454";
  ctx.lineWidth = 3;
  line(ctx, [[CX(0), CY(0)], [CX(30), CY(drifted(speed, 30))]]);
  ctx.restore();
  for (const p of HAWAII) {
    ctx.fillStyle = "#6fc3ff";
    ctx.strokeStyle = "#06101c";
    ctx.lineWidth = 1.5;
    quakeMark(ctx, CX(p.age), CY(p.km), 5, "shallow");
  }
  label(ctx, "Midway", CX(27.7), CY(2432) + 15, { align: "center", weight: 600 });
  label(ctx, "Kaua‘i", CX(5.1), CY(519) - 13, { align: "center", weight: 600 });
}

/** A gentle slope down to the sea: the shoreline today, and after the land has risen `rise` metres. */
export function drawShore(ctx, width, height, { rise, words, number }) {
  back(ctx, width, height, "#35557f");
  const metre = (height * 0.5) / 5;
  const sea = height * 0.62;
  const slope = (height * 0.62) / width; // px per px
  const land = (x, up) => sea - (width * 0.42 - x) * slope - up * metre;
  const at = (up) => width * 0.42 + (up * metre) / slope;
  ctx.fillStyle = "#235f95";
  ctx.fillRect(0, sea, width, height);
  ctx.fillStyle = "#6f9a52";
  ctx.beginPath();
  ctx.moveTo(0, land(0, rise));
  ctx.lineTo(width, land(width, rise));
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#235f95";
  ctx.beginPath();
  ctx.moveTo(at(rise), sea);
  ctx.lineTo(width, sea);
  ctx.lineTo(width, land(width, rise));
  ctx.closePath();
  ctx.fill();
  // A hut that stood at the water's edge, and a post at the new shore.
  const x0 = at(0);
  const y0 = land(x0, rise);
  ctx.fillStyle = "#a33327";
  ctx.fillRect(x0 - 20, y0 - 18, 20, 20);
  ctx.fillStyle = "#26180f";
  ctx.beginPath();
  ctx.moveTo(x0 - 24, y0 - 18);
  ctx.lineTo(x0 - 10, y0 - 29);
  ctx.lineTo(x0 + 4, y0 - 18);
  ctx.closePath();
  ctx.fill();
  ctx.font = font(12, 600);
  tag(ctx, words.shoreNow, x0 - 10, y0 - 42, { bounds: width });
  if (rise > 0.3) {
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    line(ctx, [[at(rise), sea - 20], [at(rise), sea]]);
    tag(ctx, `${words.shoreThen}: +${number} m`, at(rise), Math.min(height - 12, sea + 24), { bounds: width });
  }
}

/** Latitude against time, with a mark at the time that is shown on the map. rows: [[time, latitude], …] */
export function drawLatitude(ctx, width, height, { rows, time, words }) {
  back(ctx, width, height);
  const box = { left: 44, right: width - 14, top: 14, bottom: height - 32 };
  const X = (t) => box.left + ((t + 540) / 540) * (box.right - box.left);
  const Y = (lat) => box.top + ((75 - lat) / 135) * (box.bottom - box.top);
  for (let lat = -60; lat <= 60; lat += 30) {
    ctx.strokeStyle = lat === 0 ? "rgba(255, 255, 255, 0.6)" : "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 1;
    line(ctx, [[box.left, Y(lat)], [box.right, Y(lat)]]);
    label(ctx, lat === 0 ? "0°" : `${Math.abs(lat)}° ${lat > 0 ? "N" : "S"}`, box.left - 5, Y(lat), { align: "right", colour: DIM, size: 11 });
  }
  label(ctx, words.equator, box.right, Y(0) + 10, { align: "right", colour: DIM, size: 11 });
  for (let t = -500; t <= 0; t += 100) label(ctx, String(-t), X(t), box.bottom + 11, { align: "center", colour: DIM, size: 11 });
  label(ctx, words.latAge, (box.left + box.right) / 2, height - 8, { align: "center", colour: DIM, size: 11 });
  ctx.strokeStyle = "#ffe45c";
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  line(ctx, rows.map(([t, lat]) => [X(t), Y(lat)]));
  if (time <= 0) {
    const i = Math.max(1, rows.findIndex(([t]) => t >= time));
    const [[t0, a], [t1, b]] = [rows[i - 1], rows[i]];
    const lat = a + ((b - a) * (time - t0)) / (t1 - t0);
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#00306b";
    ctx.lineWidth = 2;
    quakeMark(ctx, X(time), Y(lat), 6, "shallow");
  }
}
