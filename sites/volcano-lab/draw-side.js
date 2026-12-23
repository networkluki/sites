// The picture: the eruption from the side, with a cut through the ground. Every particle's place is a
// pure function of the playback time, so stepping, pausing and redrawing always give the same picture.
// Heights above the ground and depths below it are to scale, each with its own scale at the side.
import { CHAMBER_DEPTH } from "./eruption.js?v=6739e8b288";

const SCALES = Object.freeze([0.2, 0.5, 1, 2, 5, 10, 20, 30, 40, 60]);
/** Highest value on the scale beside the sky, in km. With lava fountains it is they that should fit. */
const skyScale = (e) => {
  const need = e.fountain ? Math.max(0.1, (e.fountain.high / 1000) * 1.3) : Math.max(e.plume.mid * 1.22, 0.1);
  return SCALES.find((s) => s >= need) ?? 60;
};
/** A fixed "random" number from 0 to 1 for particle i. */
const spread = (i, k = 0) => {
  const v = Math.sin(i * 127.1 + k * 311.7 + 17.3) * 43758.5453;
  return v - Math.floor(v);
};
const part = (v) => v - Math.floor(v);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const TAU = Math.PI * 2;

const SKY = Object.freeze({ top: "#0d1730", low: "#4a5f86" });

/** Where things are, in pixels. Shared with the tests. */
function layout(width, height, e) {
  const ground = height * 0.6;
  const steep = !e.runny;
  const rise = e.crack ? height * 0.025 : height * (steep ? 0.13 : 0.075);
  const x = width * 0.4;
  const summit = ground - rise;
  const top = skyScale(e);
  const roof = 14;
  return {
    width, height, ground, x, summit, top,
    half: e.crack ? width * 0.3 : width * (steep ? 0.19 : 0.32),
    yOf: (km) => summit - (km / top) * (summit - roof),
    depthY: (m) => ground + (m / CHAMBER_DEPTH) * (height * 0.86 - ground),
    pipe: clamp(3 + 3.2 * Math.log10(1 + e.input.vent), 4, 13),
  };
}
/** Height of the ground line (px) at a place. */
function slope(l, e, x) {
  const d = Math.abs(x - l.x) / l.half;
  if (d >= 1) return l.ground;
  const rise = l.ground - l.summit;
  return l.ground - rise * (e.runny ? 1 - d * d * (3 - 2 * d) : (1 - d) ** 1.35);
}

function sky(ctx, l) {
  const g = ctx.createLinearGradient(0, 0, 0, l.ground);
  g.addColorStop(0, SKY.top);
  g.addColorStop(1, SKY.low);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, l.width, l.ground + 2);
  // Far hills
  ctx.fillStyle = "#2c3a58";
  ctx.beginPath();
  ctx.moveTo(0, l.ground);
  for (let x = 0; x <= l.width + 12; x += 12) ctx.lineTo(x, l.ground - 9 - 6 * Math.sin(x / 47) - 4 * Math.sin(x / 19 + 2));
  ctx.lineTo(l.width, l.ground);
  ctx.fill();
}

function earth(ctx, l, e) {
  ctx.fillStyle = "#3b2f2c";
  ctx.beginPath();
  ctx.moveTo(0, l.height);
  ctx.lineTo(0, l.ground);
  for (let x = 0; x <= l.width; x += 3) ctx.lineTo(x, slope(l, e, x));
  ctx.lineTo(l.width, l.height);
  ctx.fill();
  // Layers of rock
  for (let i = 1; i < 6; i += 1) {
    ctx.strokeStyle = i % 2 ? "rgba(255,225,195,0.09)" : "rgba(0,0,0,0.25)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let x = 0; x <= l.width + 10; x += 10) ctx.lineTo(x, l.ground + (i * (l.height - l.ground)) / 6 + 4 * Math.sin(x / 60 + i * 1.7));
    ctx.stroke();
  }
  ctx.strokeStyle = e.input.silica < 57 ? "#6b7a4f" : "#7d8571";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= l.width; x += 3) ctx.lineTo(x, slope(l, e, x));
  ctx.stroke();
}

/** Colour of magma from its temperature: dull red to bright orange. */
function magmaColour(celsius, alpha = 1) {
  const f = clamp((celsius - 700) / 550, 0, 1);
  return `rgba(${Math.round(196 + 59 * f)},${Math.round(56 + 100 * f)},${Math.round(34 + 22 * f)},${alpha})`;
}

function plumbing(ctx, l, e, time) {
  const colour = magmaColour(e.input.temperature);
  const chamberY = l.depthY(CHAMBER_DEPTH);
  const deepest = l.height;
  ctx.fillStyle = "rgba(255,120,60,0.14)";
  ctx.beginPath();
  ctx.ellipse(l.x, chamberY + (deepest - chamberY) * 0.45, l.width * 0.235, (deepest - chamberY) * 0.86, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(l.x, chamberY + (deepest - chamberY) * 0.45, l.width * 0.2, (deepest - chamberY) * 0.62, 0, 0, TAU);
  ctx.fill();
  // The conduit; a crack is drawn from its long side, so it fans out.
  const mouth = e.crack ? Math.min(l.half * 0.72, 12 + l.width * 0.05 * Math.log10(1 + e.input.fissure)) : l.pipe / 2;
  if (e.crack) ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.moveTo(l.x - l.pipe / 2, chamberY + 6);
  ctx.lineTo(l.x - mouth, l.summit);
  ctx.lineTo(l.x + mouth, l.summit);
  ctx.lineTo(l.x + l.pipe / 2, chamberY + 6);
  ctx.fill();
  ctx.globalAlpha = 1;
  const pathY = (depth) => (depth <= 0 ? l.summit : l.depthY(depth) - (l.ground - l.summit) * (1 - depth / CHAMBER_DEPTH));
  const widthAt = (y) => {
    const f = clamp((chamberY - y) / (chamberY - l.summit), 0, 1);
    return l.pipe / 2 + (mouth - l.pipe / 2) * f;
  };
  // Above the level where froth breaks the conduit holds gas with ash in it.
  const breaks = foams(e);
  if (breaks) {
    const y = pathY(e.foamDepth);
    ctx.fillStyle = "#b7a79c";
    ctx.beginPath();
    ctx.moveTo(l.x - widthAt(y), y);
    ctx.lineTo(l.x - widthAt(l.summit) * 1.25, l.summit);
    ctx.lineTo(l.x + widthAt(l.summit) * 1.25, l.summit);
    ctx.lineTo(l.x + widthAt(y), y);
    ctx.fill();
  }
  // Bubbles: they appear where the water no longer fits in the melt, and grow on the way up.
  const start = e.bubblesFrom;
  const n = 54;
  const speed = 0.1 + 0.05 * clamp(Math.log10(e.rise * 1000 + 1), 0, 5);
  for (let i = 0; i < n; i += 1) {
    const p = part(spread(i) + time * speed * (0.7 + 0.6 * spread(i, 1)));
    const depth = start * (1 - p) ** 1.3;
    const y = pathY(depth);
    const inAsh = breaks && depth < e.foamDepth;
    const r = inAsh ? 1.1 : 0.5 + (l.pipe / 3.4) * p ** 2 * (e.style === "strombolian" ? 1.5 : 1);
    ctx.fillStyle = inAsh ? "#51443f" : "rgba(255,246,225,0.92)";
    ctx.beginPath();
    ctx.arc(l.x + (spread(i, 2) - 0.5) * 1.5 * Math.max(1, widthAt(y) - r), y, r, 0, TAU);
    ctx.fill();
  }
  // Slow bubbles in the chamber when the magma already holds more water than it can dissolve.
  if (e.input.gas > e.holds) {
    ctx.fillStyle = "rgba(255,246,225,0.75)";
    for (let i = 0; i < 26; i += 1) {
      const a = spread(i, 5) * TAU;
      const d = Math.sqrt(spread(i, 6));
      ctx.beginPath();
      ctx.arc(l.x + Math.cos(a) * d * l.width * 0.17, chamberY + (deepest - chamberY) * (0.45 + 0.5 * Math.sin(a) * d), 1.3, 0, TAU);
      ctx.fill();
    }
  }
  return pathY;
}
/** The magma's own gas tears it apart in the conduit (outside water does it at the vent). */
const foams = (e) => ["vulcanian", "subplinian", "plinian"].includes(e.style) && e.foamDepth > 0;
const isExplosive = (e) => ["vulcanian", "subplinian", "plinian", "phreatomagmatic"].includes(e.style);

function puff(ctx, x, y, r, tone, alpha) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = tone[0];
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.fillStyle = tone[1];
  ctx.beginPath();
  ctx.arc(x - r * 0.25, y - r * 0.28, r * 0.66, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
}
const ASH = Object.freeze(["#6f6b6b", "#8d8888"]);
const STEAM = Object.freeze(["#c4cbd6", "#e3e8ef"]);
const GAS = Object.freeze(["#8790a6", "#a3abbd"]);
const DARK = Object.freeze(["#3f3b3d", "#5a5557"]);

/** A steady column with a cloud that the wind draws out. `grown` 0–1: how far it has come. */
function column(ctx, l, e, time, grown, tone, alpha = 0.8) {
  const height = e.plume.mid * grown;
  if (height <= 0) return;
  const lean = (l.width * 0.0042 * e.input.wind) / Math.max(1, Math.sqrt(e.plume.mid / 6));
  const size = clamp((l.summit - l.yOf(e.plume.mid)) * 0.15, 4, l.width * 0.09);
  // Ash rain under the cloud
  if (isExplosive(e) && grown > 0.5) {
    ctx.fillStyle = "#a8a19d";
    for (let i = 0; i < 70; i += 1) {
      const p = part(spread(i, 3) + time * (0.06 + 0.1 * spread(i, 4)));
      const x = l.x + lean * 1.2 + spread(i, 5) * (l.width * 0.62) * clamp(0.25 + e.input.wind / 25, 0.25, 1) + p * e.input.wind * 1.3 - size;
      const y0 = l.yOf(height * 0.9);
      const y = y0 + p * (slope(l, e, clamp(x, 0, l.width)) - y0);
      ctx.globalAlpha = 0.65 * (1 - p * 0.4);
      ctx.fillRect(x, y, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
  }
  const cloud = 80;
  for (let i = 0; i < cloud; i += 1) {
    const p = part(spread(i, 13) + time * 0.045);
    const x = l.x + lean + (p * 1.25 - 0.12) * l.width * 0.68 * clamp(0.3 + e.input.wind / 22, 0.3, 1.15);
    const y = l.yOf(height) + size * (0.25 + 1.1 * spread(i, 7)) * (0.6 + p);
    puff(ctx, x, y, size * (0.45 + 0.75 * spread(i, 14)) * (0.8 + 0.5 * p), shade(tone, i), alpha * (1 - p) * clamp(grown * 2 - 0.9, 0, 1));
  }
  const n = 60;
  for (let i = 0; i < n; i += 1) {
    const p = part(i / n + time * 0.11);
    const f = 1 - (1 - p) ** 1.6;
    const r = 2 + size * (0.2 + 0.85 * f ** 0.8) * (0.75 + 0.45 * spread(i, 15));
    const wobble = (spread(i, 16) - 0.5) * r * 1.1;
    puff(ctx, l.x + lean * f ** 1.6 + wobble, Math.max(l.yOf(height) + r * 0.7, l.yOf(height * f)), r, shade(tone, i), alpha);
  }
}
/** Every third puff turned round, so that the cloud looks uneven. */
const shade = (tone, i) => (i % 3 ? tone : [tone[1], tone[0]]);

/** Glowing pieces thrown in arcs. `at` is the middle, `width` how far apart they start. */
function fountain(ctx, l, e, time, grown, { at = l.x, width = 0, seed = 0, count = 60, share = 1 } = {}) {
  const km = ((e.fountain.high * 0.6) / 1000) * share;
  const px = (l.summit - l.yOf(km)) * grown;
  for (let i = 0; i < count; i += 1) {
    const p = part(spread(i, seed) + time * (0.42 + 0.12 * spread(i, seed + 1)));
    const strong = 0.55 + 0.45 * spread(i, seed + 2);
    const x = at + (spread(i, seed + 3) - 0.5) * width + (spread(i, seed + 4) - 0.5) * px * 0.75 * p + e.input.wind * 0.25 * p;
    const y = Math.min(l.summit - 4 * p * (1 - p) * px * strong, slope(l, e, x));
    const hot = 1 - p * 0.55;
    ctx.fillStyle = `rgba(255,${Math.round(110 + 120 * hot * hot)},${Math.round(40 + 60 * hot)},${0.95 - 0.25 * p})`;
    ctx.beginPath();
    ctx.arc(x, y, 1.1 + 1.7 * strong * (1 - 0.4 * p), 0, TAU);
    ctx.fill();
  }
}

/** Bursts with a pause between: a cloud that rises, and lava clots for the runny kind. */
function bursts(ctx, l, e, time, period, tone) {
  const phase = part(time / period);
  const lap = Math.floor(time / period);
  const strength = 0.75 + 0.25 * spread(lap, 9);
  if (e.fountain) {
    const px = l.summit - l.yOf((e.fountain.high * 0.6) / 1000);
    for (let i = 0; i < 46; i += 1) {
      const p = phase * period * (0.55 + 0.25 * spread(i, 1)) - 0.12 * spread(i, 2);
      if (p <= 0 || p >= 1) continue;
      const x = l.x + (spread(i, 3 + lap) - 0.5) * px * 1.3 * p;
      const y = Math.min(l.summit - 4 * p * (1 - p) * px * strength * (0.5 + 0.5 * spread(i, 4)), slope(l, e, x));
      ctx.fillStyle = `rgba(255,${Math.round(200 - 90 * p)},${Math.round(90 - 40 * p)},${0.95 - 0.5 * p})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.2 + 1.6 * spread(i, 5), 0, TAU);
      ctx.fill();
    }
  }
  const height = e.plume.mid * strength;
  const size = clamp((l.summit - l.yOf(e.plume.mid)) * 0.13, 4, l.width * 0.08);
  for (const back of [1, 0]) {
    const p = (phase + back) / 1.7;
    if (lap - back < 0) continue;
    for (let i = 0; i < 26; i += 1) {
      const f = 0.25 + 0.75 * spread(i, 6 + lap - back);
      const h = height * (1 - (1 - Math.min(1, p * 2.1)) ** 2) * f;
      const x = l.x + p * p * e.input.wind * l.width * 0.02 + (spread(i, 8) - 0.5) * size * 3 * Math.sqrt(p) * f;
      puff(ctx, x, l.yOf(h), 2 + size * (0.3 + 1.1 * p) * (0.6 + 0.4 * f), tone, 0.8 * clamp(1.15 - p * 1.1, 0, 1));
    }
  }
}

/** Hot avalanches that hug the ground on both sides. */
function avalanches(ctx, l, e, time, grown) {
  const long = e.collapse === "full" ? 1 : 0.6;
  for (let i = 0; i < 54; i += 1) {
    const side = i % 2 ? 1 : -1;
    const p = part(spread(i, 11) + time * 0.16);
    const x = l.x + side * (6 + p * l.half * 1.55 * long * grown);
    const r = 4 + 11 * p * long;
    puff(ctx, x, slope(l, e, x) - r * 0.45 - 5 * spread(i, 12) * p, r, i % 3 ? ASH : DARK, 0.85 * (1 - p * p));
  }
}

function lavaFlows(ctx, l, e, time, sofar) {
  if (!e.lava || e.lava.mid < 20 || e.style === "pillow") return;
  const km = (e.lava.mid / 1000) * Math.sqrt(sofar);
  const reach = clamp(0.18 + 0.5 * Math.log10(1 + km), 0.12, 1) * (l.width - l.x) * 0.93;
  for (const [side, share] of e.crack ? [[1, 1], [-1, 0.62]] : [[1, 1], [-1, 0.35]]) {
    const end = l.x + side * reach * share;
    ctx.beginPath();
    for (let x = l.x + side * 3; side > 0 ? x <= end : x >= end; x += side * 3) ctx.lineTo(x, slope(l, e, x) - 1.5);
    ctx.lineWidth = e.runny ? 4.5 : 7;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#5b1f12";
    ctx.stroke();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = magmaColour(e.input.temperature);
    ctx.setLineDash([9, 5]);
    ctx.lineDashOffset = -time * (e.runny ? 11 : 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function dome(ctx, l, e, time, sofar) {
  const r = l.half * (0.1 + 0.17 * Math.cbrt(sofar));
  ctx.fillStyle = "#5c4a45";
  ctx.beginPath();
  ctx.ellipse(l.x, l.summit + r * 0.35, r * 1.35, r * 1.05, 0, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = magmaColour(e.input.temperature, 0.9);
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 5; i += 1) {
    const x = l.x + (i - 2) * r * 0.45;
    ctx.beginPath();
    ctx.moveTo(x, l.summit + r * 0.3);
    ctx.lineTo(x + r * 0.1 * Math.sin(i * 5), l.summit - r * 0.15);
    ctx.lineTo(x - r * 0.08, l.summit - r * (0.55 - 0.13 * Math.abs(i - 2)));
    ctx.stroke();
  }
  for (let i = 0; i < 12; i += 1) {
    const p = part(i / 12 + time * 0.08);
    puff(ctx, l.x + (spread(i) - 0.5) * r + p * p * e.input.wind * 3, l.summit - r * 0.5 - p * l.height * 0.12, 2 + 8 * p, STEAM, 0.5 * (1 - p));
  }
}

function water(ctx, l, e, time) {
  const deep = e.style === "pillow";
  const level = deep ? l.summit - l.height * 0.2 : l.summit + (l.ground - l.summit) * 0.35;
  ctx.fillStyle = "rgba(46,120,176,0.55)";
  ctx.beginPath();
  ctx.moveTo(0, level);
  for (let x = 0; x <= l.width + 8; x += 8) ctx.lineTo(x, level + 1.6 * Math.sin(x / 17 + time * 1.4));
  ctx.lineTo(l.width, l.ground);
  for (let x = l.width; x >= 0; x -= 4) ctx.lineTo(x, Math.max(level, slope(l, e, x)));
  ctx.fill();
  if (!deep) return;
  // Pillows of lava on the sea floor, and steam bubbles that shrink away.
  for (let i = 0; i < 26; i += 1) {
    const x = l.x + (spread(i, 21) - 0.5) * l.half * 1.2;
    const y = slope(l, e, x) - 2;
    ctx.fillStyle = i % 4 ? "#4a3d3b" : "#8a3a22";
    ctx.beginPath();
    ctx.ellipse(x, y, 6 + 3 * spread(i, 22), 4, 0, 0, TAU);
    ctx.fill();
  }
  for (let i = 0; i < 20; i += 1) {
    const p = part(spread(i, 23) + time * 0.3);
    ctx.fillStyle = `rgba(225,240,250,${0.7 * (1 - p)})`;
    ctx.beginPath();
    ctx.arc(l.x + (spread(i, 24) - 0.5) * 34, l.summit - p * l.height * 0.12, 2.4 * (1 - p) + 0.4, 0, TAU);
    ctx.fill();
  }
}

/** Black jets like cocks' tails, for magma in shallow water. */
function jets(ctx, l, time, grown) {
  for (let k = 0; k < 7; k += 1) {
    const p = part(time * 0.22 + k / 7);
    const side = (spread(k, 31) - 0.5) * 2;
    const high = l.height * (0.12 + 0.12 * spread(k, 32)) * grown;
    ctx.strokeStyle = `rgba(48,44,46,${0.9 * (1 - p)})`;
    ctx.lineWidth = 3.5 * (1 - p) + 1;
    ctx.beginPath();
    for (let s = 0; s <= 1; s += 0.1) {
      const q = Math.min(1, p * 1.6) * s;
      ctx.lineTo(l.x + side * high * 0.8 * q, l.summit - 4 * q * (1 - q * 0.62) * high * 0.62);
    }
    ctx.stroke();
  }
}

function label(ctx, l, text, x, y, { align = "left", size = 12 } = {}) {
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  const w = ctx.measureText(text).width + 8;
  const left = clamp(align === "left" ? x : align === "right" ? x - w : x - w / 2, 2, Math.max(2, l.width - w - 2));
  const topY = clamp(y - size / 2 - 3, 2, l.height - size - 8);
  ctx.fillStyle = "rgba(6,9,20,0.78)";
  ctx.fillRect(left, topY, w, size + 6);
  ctx.fillStyle = "#f3f1ec";
  ctx.textBaseline = "top";
  ctx.fillText(text, left + 4, topY + 3);
  return { left, top: topY, right: left + w, bottom: topY + size + 6 };
}

/** Marks at the left for height and depth. */
function scales(ctx, l, words) {
  ctx.font = "11px system-ui, sans-serif";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 1;
  ctx.textAlign = "left";
  const tick = (x, y, text) => {
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 6, y);
    ctx.stroke();
    ctx.fillStyle = "#e9edf6";
    ctx.fillText(text, x + 9, y);
  };
  for (const f of [0.5, 1]) tick(0, l.yOf(l.top * f), words.height(l.top * f));
  for (const m of [2000, 4000, 6000]) tick(0, l.depthY(m), words.depth(m));
}

/**
 * Draws everything. time: seconds of playback. sofar: share of the eruption that has passed (0–1).
 * words: { height(km), depth(m), bubbles, breaks, chamber, water, showLabels }.
 */
export function drawSide(ctx, width, height, e, time, sofar, words) {
  const l = layout(width, height, e);
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  sky(ctx, l);
  const grown = clamp(time / 5, 0, 1);
  const started = time > 0;
  const { style } = e;
  if (started) {
    if (style === "plinian" || style === "subplinian") column(ctx, l, e, time, grown, ASH, 0.92);
    else if (style === "phreatomagmatic") column(ctx, l, e, time, grown, [ASH[1], STEAM[0]], 0.85);
    else if (style === "hawaiian" || style === "fissure" || style === "effusive") column(ctx, l, { ...e, plume: { mid: Math.max(0.1, e.plume.mid) } }, time, grown, GAS, 0.28);
    if (style === "vulcanian") bursts(ctx, l, e, time, 9, ASH);
    if (style === "strombolian") bursts(ctx, l, e, time, 4.5, GAS);
  }
  earth(ctx, l, e);
  const pathY = plumbing(ctx, l, e, time);
  if (started) {
    if (style === "dome" || style === "vulcanian") dome(ctx, l, e, time, sofar);
    lavaFlows(ctx, l, e, time, Math.max(0.03, sofar));
    if (style === "phreatomagmatic") jets(ctx, l, time, grown);
    if (e.fountain && style === "hawaiian") fountain(ctx, l, e, time, grown, { count: 90 });
    if (style === "fissure" && e.fountain?.high > 1) for (const [k, dx] of [-0.8, -0.45, -0.1, 0.25, 0.62].entries()) fountain(ctx, l, e, time, grown, { at: l.x + dx * l.half * 0.72, width: 12, seed: k * 7, count: 22, share: 0.55 + 0.45 * spread(k, 41) });
    if (e.collapse !== "none") avalanches(ctx, l, e, time, grown);
  }
  if (style === "phreatomagmatic" || style === "pillow") water(ctx, l, e, time);
  scales(ctx, l, words);
  if (words.showLabels) {
    const size = width < 480 ? 11 : 12;
    const at = l.x + l.pipe + 14;
    // Labels keep below the ground line and apart; a thin line points to the right depth.
    let free = l.ground + 13;
    const point = (text, y) => {
      const box = label(ctx, l, text, at, Math.max(y, free), { size });
      ctx.strokeStyle = "#f3f1ec";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(l.x + l.pipe / 2, y);
      ctx.lineTo(box.left, (box.top + box.bottom) / 2);
      ctx.stroke();
      free = box.bottom + size / 2 + 5;
    };
    if (foams(e)) point(words.breaks, pathY(e.foamDepth));
    point(words.bubbles, pathY(Math.min(e.bubblesFrom, CHAMBER_DEPTH * 0.95)));
    label(ctx, l, words.chamber, at, l.height - 10, { size });
  }
  ctx.restore();
  return l;
}
