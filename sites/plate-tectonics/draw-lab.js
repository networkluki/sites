// The picture of the lab: a strip seen from above, and the same place cut open and seen from the side.
// Only drawing; all numbers come from tectonics.js.
import { CRUST, arcGrowth, depthClass, floorAge, floorWidth, ground, orogen, ridgeX, situation, slabLength, slabPoint, trenchX, viewRange, ARC_X, MELT_DEPTH, MELT_LENGTH } from "./tectonics.js?v=7074266cf0";

const QUAKE_SHOWN = 5; // million years until a quake has faded away
const TOP = 9.5; // km above the sea that fit in the picture
const NEAR = 11; // down to this depth the scale is stretched
export const DEPTHS = Object.freeze({ near: 200, deep: 740 });

/** The scales: x in km to px, and depth in km to px, stretched near the surface so that hills are seen. */
export function layout(width, height, range, deep) {
  const strip = Math.round(height * 0.24);
  const box = { top: strip, height: height - strip };
  const near = (box.height * 0.5) / (TOP + NEAR + 1.5);
  const sea = box.top + (TOP + 1.5) * near;
  const max = deep ? DEPTHS.deep : DEPTHS.near;
  const far = (height - sea - NEAR * near) / (max - NEAR);
  const sx = width / (range[1] - range[0]);
  return {
    width, height, strip, sea, max, sx, range,
    x: (km) => (km - range[0]) * sx,
    km: (px) => range[0] + px / sx,
    y: (z) => (z <= NEAR ? sea + z * near : sea + NEAR * near + (z - NEAR) * far),
  };
}

const C = Object.freeze({
  sky1: "#10213f", sky2: "#35557f", water: "rgba(44, 120, 190, 0.62)", waterTop: "#9fd4ff",
  mantle1: "#6b2b1f", mantle2: "#a8442a", mantle3: "#c75f33", stiff: "#4d5650", stiffEdge: "#2d3431",
  land: "#c39a63", landTop: "#7fa65a", snow: "#ffffff", rock: "#3d4657", light: "#8b97ad", magma: "#ffb347", hot: "#ff7b3a",
  text: "#ffffff", tag: "rgba(5, 8, 20, 0.86)", quake: "#fff06a", quakeEdge: "#1b1200", line: "#ffffff",
});

/** A made-up barcode: the direction of the magnetic field for floor born at a time. True = as today. */
export function normalField(born) {
  let x = Math.sin(born * 0.9) + Math.sin(born * 0.37 + 1.3) + 0.6 * Math.sin(born * 1.7 + 0.4);
  if (born > 1e5) x = 1;
  return x > 0;
}

function area(ctx, points, colour) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = colour;
  ctx.fill();
}
function arrow(ctx, x1, y1, x2, y2, size = 9) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - Math.cos(a) * size * 0.6, y2 - Math.sin(a) * size * 0.6);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - size * Math.cos(a - 0.45), y2 - size * Math.sin(a - 0.45));
  ctx.lineTo(x2 - size * Math.cos(a + 0.45), y2 - size * Math.sin(a + 0.45));
  ctx.closePath();
  ctx.fill();
}
/** Text on a dark plate; returns its box. */
export function tag(ctx, text, x, y, { align = "center", bounds = null, colour = C.text } = {}) {
  const w = ctx.measureText(text).width + 10;
  let left = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  if (bounds) left = Math.max(2, Math.min(bounds - w - 2, left));
  ctx.fillStyle = C.tag;
  ctx.beginPath();
  ctx.roundRect(left, y - 9, w, 18, 4);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, left + 5, y + 0.5);
  return { left, right: left + w };
}
export function quakeMark(ctx, x, y, r, kind) {
  ctx.beginPath();
  if (kind === "shallow") ctx.arc(x, y, r, 0, 2 * Math.PI);
  else if (kind === "middle") {
    ctx.moveTo(x, y - r * 1.2);
    ctx.lineTo(x + r * 1.15, y + r * 0.8);
    ctx.lineTo(x - r * 1.15, y + r * 0.8);
    ctx.closePath();
  } else ctx.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
  ctx.fill();
  ctx.stroke();
}
const quakeSize = (m) => 2.2 + (m - 5) * 1.9;

export function drawLab(ctx, width, height, world, options) {
  const { motion, deep, words, showQuakes = true, range = viewRange(world, deep), names = true } = options;
  const l = layout(width, height, range, deep);
  ctx.clearRect(0, 0, width, height);
  drawSection(ctx, l, world, motion, showQuakes);
  drawStrip(ctx, l, world, motion, showQuakes);
  drawWords(ctx, l, world, motion, words, names);
  return l;
}

function drawSection(ctx, l, world, motion, showQuakes) {
  const { width, height, strip, x: X, y: Y } = l;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, strip, width, height - strip);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, strip, 0, l.sea);
  sky.addColorStop(0, C.sky1);
  sky.addColorStop(1, C.sky2);
  ctx.fillStyle = sky;
  ctx.fillRect(0, strip, width, l.sea - strip + 60);
  const mantle = ctx.createLinearGradient(0, Y(8), 0, height);
  mantle.addColorStop(0, C.mantle3);
  mantle.addColorStop(0.5, C.mantle2);
  mantle.addColorStop(1, C.mantle1);

  // The ground, column by column.
  const step = 2;
  const cols = [];
  for (let px = -step; px <= width + step; px += step) cols.push({ px, ...ground(world, l.km(px)) });
  area(ctx, [[-step, height], ...cols.map((c) => [c.px, Y(-c.top)]), [width + step, height]], mantle);
  // The sinking plate first, so that the upper plate covers it.
  for (const relic of world.relics) {
    ctx.globalAlpha = Math.max(0, 1 - relic.sunk / 900);
    drawSlab(ctx, l, relic.x, relic.from, relic.length, 60, 8 + relic.sunk, 100, null);
    ctx.globalAlpha = 1;
  }
  if (world.slab) {
    const at = trenchX(world);
    const edge = ground(world, at + (world.slab.from === "left" ? -0.5 : 0.5));
    drawSlab(ctx, l, at, world.slab.from, world.slab.length, edge.plate, -edge.top, 0, world);
  }
  // Stiff plates.
  const upper = world.slab ? (km) => (world.slab.from === "left" ? km - trenchX(world) : trenchX(world) - km) : null;
  const bottom = (c) => {
    let z = -c.top + c.plate;
    if (upper) {
      const d = upper(l.km(c.px));
      if (d > 0) z = Math.min(z, Math.max(-c.top + 2, slabTopAt(d) + 3)); // the upper plate ends where the sinking one begins
    }
    return z;
  };
  area(ctx, [...cols.map((c) => [c.px, Y(-c.top)]), ...cols.toReversed().map((c) => [c.px, Y(bottom(c))])], C.stiff);
  // Heat under a rift or a ridge.
  const ridge = ridgeX(world);
  if (motion === "apart" && (ridge !== null || world.stretch > 0)) {
    const at = X(ridge ?? 0);
    const top = Y(-ground(world, ridge ?? 0).top + (ridge === null ? ground(world, 0).crust + 3 : 1.5));
    const half = Math.max(16, 45 * l.sx);
    const glow = ctx.createLinearGradient(0, top, 0, Y(90));
    glow.addColorStop(0, C.magma);
    glow.addColorStop(1, "rgba(255, 123, 58, 0)");
    area(ctx, [[at, top], [at + half, Y(90)], [at - half, Y(90)]], glow);
  }
  // Crust, with the stripes in the ocean floor.
  for (let i = 1; i < cols.length; i += 1) {
    const [a, b] = [cols[i - 1], cols[i]];
    const mid = l.km((a.px + b.px) / 2);
    const g = a.kind === b.kind ? a : ground(world, mid);
    let colour = C.land;
    if (g.kind === "ocean") {
      const age = floorAge(world, mid);
      colour = age === null || !normalField(world.t - age) ? C.rock : C.light;
    }
    const under = (c) => Math.min(-c.top + c.crust, bottom(c));
    area(ctx, [[a.px - 0.4, Y(-a.top)], [b.px + 0.4, Y(-b.top)], [b.px + 0.4, Y(under(b))], [a.px - 0.4, Y(under(a))]], colour);
  }
  // Melted rock on its way up from the sinking plate.
  if (world.slab && world.arc > 0) {
    const sign = world.slab.from === "left" ? 1 : -1;
    const at = X(trenchX(world) + sign * ARC_X);
    const topZ = -ground(world, trenchX(world) + sign * ARC_X).top;
    ctx.fillStyle = C.magma;
    for (let i = 0; i < 9; i += 1) {
      const f = (i / 9 + world.t * 0.35) % 1;
      const z = MELT_DEPTH - (MELT_DEPTH - Math.max(0, topZ)) * f;
      ctx.beginPath();
      ctx.ellipse(at + Math.sin(i * 2.4) * 5 * (1 - f), Y(z), 2.4 + 2 * (1 - f), 3.4 + 3 * (1 - f), 0, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
  // Sea.
  let run = [];
  const flood = () => {
    if (run.length > 1) {
      area(ctx, [[run[0].px, l.sea], ...run.map((c) => [c.px, Y(-c.top)]), [run[run.length - 1].px, l.sea]], C.water);
      ctx.fillStyle = C.waterTop;
      ctx.fillRect(run[0].px, l.sea - 0.75, run[run.length - 1].px - run[0].px, 1.5);
    }
    run = [];
  };
  for (const c of cols) {
    if (c.top < 0) run.push(c);
    else flood();
  }
  flood();
  // Grass and snow on the ground above the sea.
  for (let i = 1; i < cols.length; i += 1) {
    const [a, b] = [cols[i - 1], cols[i]];
    if (a.top <= 0 && b.top <= 0) continue;
    ctx.strokeStyle = Math.max(a.top, b.top) > 4 ? C.snow : C.landTop;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(a.px, Y(-a.top));
    ctx.lineTo(b.px, Y(-b.top));
    ctx.stroke();
  }
  // Volcanoes.
  if (world.arc > 0 && arcGrowth(world) > 0.05) {
    const sign = world.arcSide === "right" ? 1 : -1;
    const at = (world.arcSide === "right" ? 0 : -floorWidth(world)) + sign * ARC_X;
    const top = ground(world, at).top;
    const [cx, cy] = [X(at), Y(-top)];
    area(ctx, [[cx - 9, cy + 9], [cx - 2.5, cy - 4], [cx + 2.5, cy - 4], [cx + 9, cy + 9]], "#5a3a34");
    area(ctx, [[cx - 2.5, cy - 4], [cx + 2.5, cy - 4], [cx + 1, cy + 3], [cx - 1, cy + 3]], C.hot);
    if (top > 0 && world.slab) {
      ctx.fillStyle = "rgba(225, 225, 235, 0.55)";
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath();
        ctx.arc(cx + 3 + i * 5, cy - 9 - i * 5, 3 + i * 1.6, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
  }
  // Depth marks at the left edge.
  ctx.font = "11px system-ui, sans-serif";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  for (const z of l.max > 300 ? [100, 300, 500, 700] : [50, 100, 150]) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.fillRect(0, Y(z), 8, 1);
    ctx.fillText(`${z} km`, 11, Y(z));
  }
  if (showQuakes) {
    for (const q of world.quakes) {
      const fade = 1 - (world.t - q.t) / QUAKE_SHOWN;
      if (fade <= 0) continue;
      ctx.globalAlpha = 0.25 + 0.75 * fade;
      ctx.fillStyle = C.quake;
      ctx.strokeStyle = C.quakeEdge;
      ctx.lineWidth = 1.2;
      quakeMark(ctx, X(q.x), Y(q.z), quakeSize(q.m), depthClass(q.z));
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
/** Depth of the top of the sinking plate `d` km from the trench. */
const slabTopAt = (d) => {
  const end = 2000;
  let [lo, hi] = [0, end];
  for (let i = 0; i < 24; i += 1) {
    const mid = (lo + hi) / 2;
    if (slabPoint(mid).x < d) lo = mid;
    else hi = mid;
  }
  return slabPoint(lo).z + 6;
};
function drawSlab(ctx, l, at, from, length, plate, z0, startAt, world) {
  const sign = from === "left" ? 1 : -1;
  const end = Math.min(length, slabLength(l.max + 80));
  const top = [];
  const crust = [];
  const low = [];
  if (startAt === 0) {
    // A flat bit in front of the trench, so that no gap shows where the plate begins to bend.
    for (const [list, d] of [[top, 0.5], [crust, CRUST.ocean], [low, plate]]) list.push([l.x(at - sign * 12), l.y(z0 + d)]);
  }
  for (let s = Math.min(startAt, end); ; s = Math.min(end, s + 12)) {
    const p = slabPoint(s);
    const q = slabPoint(s + 1);
    const [nx, nz] = [-(q.z - p.z), q.x - p.x]; // at right angles to the plate, downwards
    const point = (d) => [l.x(at + sign * (p.x + nx * d)), l.y(z0 + p.z + nz * d)];
    top.push(point(0));
    crust.push(point(CRUST.ocean));
    low.push(point(plate));
    if (s >= end) break;
  }
  area(ctx, [...top, ...low.reverse()], C.stiff);
  area(ctx, [...top, ...crust.reverse()], world ? C.rock : "#59606c");
}

function drawStrip(ctx, l, world, motion, showQuakes) {
  const { width, strip, x: X } = l;
  const boundary = motion === "together" && world.slab ? trenchX(world) : (ridgeX(world) ?? (world.slab ? trenchX(world) : 0));
  const deepBlue = "#1d4d7d";
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, strip);
  ctx.clip();
  for (let px = 0; px < width; px += 2) {
    const km = l.km(px + 1);
    const g = ground(world, km);
    let colour;
    if (g.top > 4) colour = "#e8e6df";
    else if (g.top > 1.2) colour = "#a88a5e";
    else if (g.top > 0) colour = "#6f9a52";
    else if (g.kind === "ocean" && floorAge(world, km) !== null) colour = normalField(world.t - floorAge(world, km)) ? "#4f86b8" : "#275a8c";
    else colour = g.top > -1 ? "#4f86b8" : g.top < -7.5 ? "#0d2745" : deepBlue;
    ctx.fillStyle = colour;
    ctx.fillRect(px, 0, 2, strip);
  }
  // A river, or an old ridge on the sea floor, that crosses the boundary: it shows how far things slid.
  const reach = Math.max(120, world.offset * 1.25);
  const shift = (world.offset / 2 / reach) * (strip / 2 - 8);
  const mid = strip / 2;
  const bx = X(boundary);
  for (const [from, to, y] of [[0, bx, mid - shift], [bx, width, mid + shift]]) {
    ctx.strokeStyle = "#0c1a30";
    ctx.lineWidth = 6;
    ctx.beginPath();
    for (let px = from; px <= to; px += 6) ctx.lineTo(px, y + Math.sin(px / 17) * 2.5);
    ctx.stroke();
    ctx.strokeStyle = "#bfe3ff";
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.setLineDash(motion === "past" ? [] : [6, 5]);
  ctx.beginPath();
  ctx.moveTo(bx, 0);
  ctx.lineTo(bx, strip);
  ctx.stroke();
  ctx.setLineDash([]);
  if (world.arc > 0 && arcGrowth(world) > 0.05) {
    const sign = world.arcSide === "right" ? 1 : -1;
    const at = X((world.arcSide === "right" ? 0 : -floorWidth(world)) + sign * ARC_X);
    for (let i = 0; i < 4; i += 1) {
      const y = ((i + 0.5) / 4) * strip;
      area(ctx, [[at - 6, y + 5], [at, y - 6], [at + 6, y + 5]], C.hot);
      ctx.strokeStyle = "#1b0b05";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  if (showQuakes) {
    for (const q of world.quakes) {
      const fade = 1 - (world.t - q.t) / QUAKE_SHOWN;
      if (fade <= 0) continue;
      ctx.globalAlpha = 0.25 + 0.75 * fade;
      ctx.fillStyle = C.quake;
      ctx.strokeStyle = C.quakeEdge;
      ctx.lineWidth = 1;
      quakeMark(ctx, X(q.x), 4 + q.y * (strip - 8), quakeSize(q.m) * 0.8, depthClass(q.z));
    }
    ctx.globalAlpha = 1;
  }
  // How the plates move.
  ctx.fillStyle = ctx.strokeStyle = C.line;
  ctx.lineWidth = 3;
  const dx = Math.min(44, width * 0.1);
  const [lx, rx] = [Math.max(motion === "past" ? 110 : dx + 12, Math.min(bx - 60, width * 0.2)), Math.min(width - dx - 12, Math.max(bx + 60, width * 0.86))];
  if (motion === "past") {
    arrow(ctx, lx, strip - 34, lx, 8); // above the two labels at the bottom of the strip
    arrow(ctx, rx, 8, rx, strip - 34);
  } else {
    const s = motion === "apart" ? 1 : -1;
    const y = strip * 0.24;
    arrow(ctx, lx + (s * dx) / 2, y, lx - (s * dx) / 2, y);
    arrow(ctx, rx - (s * dx) / 2, y, rx + (s * dx) / 2, y);
  }
  ctx.restore();
  ctx.fillStyle = "#05060f";
  ctx.fillRect(0, strip - 1.5, width, 3);
}

/** Names of what has formed, with a line to the place. */
function drawWords(ctx, l, world, motion, words, names) {
  const { x: X, y: Y, width, strip } = l;
  ctx.font = `600 ${width < 500 ? 11 : 12}px system-ui, sans-serif`;
  tag(ctx, words.above, 4, strip - 12, { align: "left" });
  if (!names) return;
  const width0 = floorWidth(world);
  const list = [];
  const now = situation(world, motion);
  const sign = world.arcSide === "right" ? 1 : -1;
  const edge = world.arcSide === "right" ? 0 : -width0;
  if (motion === "apart") {
    if (now === "rift") list.push([0, words.rift]);
    else if (ridgeX(world) !== null) list.push([ridgeX(world), words.ridge]);
  }
  if (world.slab) list.push([trenchX(world), words.trench]);
  if (world.arc > 0 && arcGrowth(world) > 0.05) list.push([edge + sign * ARC_X, words.volcanoes]);
  if (world.shortening > 20) {
    const at = orogen(world.shortening).width / 4;
    list.push([Math.min(at, 200), words.mountains]);
    if (width0 > 400) list.push([-width0 - Math.min(at, 200), words.mountains]);
  }
  if (motion === "past") list.push([world.ridge !== null ? ridgeX(world) : world.slab ? trenchX(world) : 0, words.fault]);
  let row = 0;
  let last = -Infinity;
  for (const [km, text] of list.sort((a, b) => a[0] - b[0])) {
    const px = X(km);
    const w = ctx.measureText(text).width + 10;
    const left = Math.max(2, Math.min(width - w - 2, px - w / 2));
    row = left < last + 4 ? row + 1 : 0;
    const y = strip + 13 + row * 20;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, y + 9);
    ctx.lineTo(px, Math.max(y + 10, Y(-ground(world, km).top) - 6));
    ctx.stroke();
    last = tag(ctx, text, px, y, { bounds: width }).right;
  }
  ctx.font = `${width < 500 ? 11 : 12}px system-ui, sans-serif`;
  tag(ctx, words.mantle, width - 4, l.height - 13, { align: "right" });
  if (world.slab && world.slab.length > 260) {
    const p = slabPoint(Math.min(MELT_LENGTH + (l.max > 300 ? 260 : 0), world.slab.length));
    const s = world.slab.from === "left" ? 1 : -1;
    const at = X(trenchX(world) + s * (p.x - (l.max > 300 ? 190 : 130)));
    tag(ctx, words.sinking, at, Y(p.z + (l.max > 300 ? 60 : 25)), { bounds: width });
  }
}
