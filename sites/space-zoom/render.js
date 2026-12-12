// Canvas renderer for "Zoom out to infinity".
// Everything is procedural. Real distances come from milestones.js; shapes,
// colours and the positions of unnamed objects are illustrative.
import { LOG_AU, LOG_LY, M_PER_AU, bandAt, bandSeed, createRng, smoothstep, superscript, windowAlpha } from "./scale.js";
import { IMAGINED_FROM, OBSERVABLE_LOG } from "./milestones.js";

const TAU = Math.PI * 2;
const AU_KM = M_PER_AU / 1000;
const AU_GM = M_PER_AU / 1e9;
const LOG_GM = 9;
const LOG_MLY = LOG_LY + 6;
const LOG_GLY = LOG_LY + 9;

// Orbits from the NASA Planetary Fact Sheet (semi-major axis, million km); radii in km.
const PLANETS = [
  { name: "Mercury", a: 57.9, r: 2439.7, angle: 2.2, color: "#b9b2a8" },
  { name: "Venus", a: 108.2, r: 6051.8, angle: 0.9, color: "#e8c98a" },
  { name: "Earth", a: AU_GM, r: 6371, angle: 0, color: "#5fa8ff" },
  { name: "Mars", a: 228.0, r: 3389.5, angle: 2.6, color: "#e0754f" },
  { name: "Jupiter", a: 778.5, r: 69911, angle: 1.0, color: "#d9b38c" },
  { name: "Saturn", a: 1432.0, r: 58232, angle: 2.9, color: "#e6d29c" },
  { name: "Uranus", a: 2867.0, r: 25362, angle: 4.4, color: "#9fe3e8" },
  { name: "Neptune", a: 4515.0, r: 24622, angle: 5.6, color: "#6f8fff" },
];

function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

function hsl(h, s, l, a = 1) {
  return `hsla(${h.toFixed(1)}, ${s}%, ${l}%, ${a})`;
}

// ---------- Procedural sprites ----------

function valueNoise(seed) {
  const rng = createRng(seed);
  const size = 64;
  const grid = new Float32Array(size * size).map(() => rng());
  const at = (x, y) => grid[(((y % size) + size) % size) * size + (((x % size) + size) % size)];
  const smooth = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = smooth(x - xi);
    const fy = smooth(y - yi);
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * fx;
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * fx;
    return a + (b - a) * fy;
  };
}

function makeCanvas(size) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  return c;
}

/** A stylised planet (not a real map): oceans, noise continents, ice caps, clouds, night side. */
function earthSprite() {
  const size = 512;
  const c = makeCanvas(size);
  const g = c.getContext("2d");
  const img = g.createImageData(size, size);
  const n1 = valueNoise(7);
  const n2 = valueNoise(11);
  const fbm = (n, x, y) => n(x, y) * 0.55 + n(x * 2.03, y * 2.03) * 0.28 + n(x * 4.1, y * 4.1) * 0.17;
  const r = size / 2 - 3;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x - size / 2) / r;
      const dy = (y - size / 2) / r;
      const d2 = dx * dx + dy * dy;
      if (d2 > 1) continue;
      const i = (y * size + x) * 4;
      const dz = Math.sqrt(1 - d2);
      // Sphere-ish texture coordinates.
      const u = Math.atan2(dx, dz) * 3.2 + 20;
      const v = Math.asin(Math.max(-1, Math.min(1, dy))) * 3.2 + 20;
      const land = fbm(n1, u, v);
      const cloud = fbm(n2, u * 1.7 + 3, v * 3.2);
      let rC = 16;
      let gC = 64;
      let bC = 146;
      if (land > 0.53) {
        const t = Math.min(1, (land - 0.53) * 5);
        rC = 54 + 90 * t;
        gC = 118 + 30 * t;
        bC = 64 + 26 * t;
      } else if (land > 0.5) {
        bC += 24;
        gC += 22;
      }
      const ice = smoothstep(0.8, 0.9, Math.abs(dy) + (land - 0.5) * 0.25);
      rC += (236 - rC) * ice;
      gC += (243 - gC) * ice;
      bC += (250 - bC) * ice;
      const cl = smoothstep(0.56, 0.75, cloud) * 0.85;
      rC += (246 - rC) * cl;
      gC += (248 - gC) * cl;
      bC += (255 - bC) * cl;
      // Sunlight from the left (the Sun is in the -x direction).
      const light = Math.max(0.07, Math.min(1, 0.3 - dx * 0.95 + dz * 0.45));
      img.data[i] = rC * light;
      img.data[i + 1] = gC * light;
      img.data[i + 2] = bC * light;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const rim = g.createRadialGradient(size / 2, size / 2, r * 0.86, size / 2, size / 2, r * 1.01);
  rim.addColorStop(0, "rgba(120, 190, 255, 0)");
  rim.addColorStop(1, "rgba(120, 190, 255, 0.55)");
  g.fillStyle = rim;
  g.beginPath();
  g.arc(size / 2, size / 2, r, 0, TAU);
  g.fill();
  return c;
}

const GALAXY = { a: 13_500, b: 0.3, arms: [0, Math.PI, Math.PI / 2, (3 * Math.PI) / 2], major: [true, true, false, false] };

/** Angle (radians) of an arm at radius r (light-years) in the galaxy sprite. */
function armAngle(r, arm) {
  return Math.log(r / GALAXY.a) / GALAXY.b + GALAXY.arms[arm];
}

/** Stylised barred spiral: 100,000 light-years mapped onto the sprite width. */
function galaxySprite(seed, tint) {
  const size = 768;
  const c = makeCanvas(size);
  const g = c.getContext("2d");
  const rng = createRng(seed);
  const scale = size / 100_000; // px per light-year
  const cx = size / 2;
  g.globalCompositeOperation = "lighter";
  const core = g.createRadialGradient(cx, cx, 0, cx, cx, 9000 * scale);
  core.addColorStop(0, "rgba(255, 236, 200, 0.95)");
  core.addColorStop(0.4, "rgba(255, 200, 140, 0.35)");
  core.addColorStop(1, "rgba(255, 180, 120, 0)");
  g.fillStyle = core;
  g.fillRect(0, 0, size, size);
  const dot = (x, y, s, color) => {
    g.fillStyle = color;
    g.fillRect(cx + x * scale - s / 2, cx + y * scale - s / 2, s, s);
  };
  // Bar.
  for (let i = 0; i < 2500; i += 1) {
    const t = (rng() * 2 - 1) * 13_500;
    const w = (rng() + rng() - 1) * 2200;
    dot(t, w, 1.4, "rgba(255, 215, 160, 0.35)");
  }
  // Arms.
  for (let arm = 0; arm < GALAXY.arms.length; arm += 1) {
    const count = GALAXY.major[arm] ? 9000 : 5000;
    for (let i = 0; i < count; i += 1) {
      const r = 13_500 + Math.pow(rng(), 0.9) * 36_500;
      const spread = (rng() + rng() + rng() - 1.5) * (GALAXY.major[arm] ? 0.28 : 0.2);
      const th = armAngle(r, arm) + spread;
      const blue = rng() < 0.6;
      const color = blue ? `rgba(${tint[0]}, ${tint[1]}, 255, 0.32)` : "rgba(255, 220, 190, 0.28)";
      dot(Math.cos(th) * r, Math.sin(th) * r, rng() < 0.05 ? 2.4 : 1.2, color);
      if (rng() < 0.25) dot(Math.cos(th) * r, Math.sin(th) * r, 5, "rgba(120, 150, 255, 0.05)");
      if (rng() < 0.015) dot(Math.cos(th) * r, Math.sin(th) * r, 3.2, "rgba(255, 120, 200, 0.35)");
    }
  }
  // Diffuse disc.
  for (let i = 0; i < 9000; i += 1) {
    const r = Math.pow(rng(), 0.6) * 50_000;
    const th = rng() * TAU;
    dot(Math.cos(th) * r, Math.sin(th) * r, 1, "rgba(200, 210, 255, 0.12)");
  }
  return c;
}

// ---------- Renderer ----------

export function createRenderer(canvas, { reducedMotion = false } = {}) {
  const ctx = canvas.getContext("2d", { alpha: false });
  let W = 1;
  let H = 1;
  let dpr = 1;
  let reduced = reducedMotion;

  const sprites = { earth: earthSprite(), galaxy: galaxySprite(3, [150, 190]), andromeda: galaxySprite(9, [170, 170]) };

  // Seeded background and object data (stable across frames).
  const rng = createRng(20261212);
  const bgStars = Array.from({ length: 3 }, () => Array.from({ length: 140 }, () => ({ x: rng() * 2 - 1, y: rng() * 2 - 1, b: 0.3 + rng() * 0.7, t: rng() * TAU })));
  const kuiper = Array.from({ length: 1600 }, () => {
    const dense = rng() < 0.55;
    const r = dense ? 42 + rng() * 6 : 30 + rng() * 20;
    const th = rng() * TAU;
    return { x: Math.cos(th) * r, y: Math.sin(th) * r * 0.97 };
  });
  const oort = Array.from({ length: 2200 }, () => {
    const r = 10 ** (Math.log10(2000) + rng() * (5 - Math.log10(2000)));
    const cos = rng() * 2 - 1;
    const rp = r * Math.sqrt(1 - cos * cos);
    const th = rng() * TAU;
    return { x: Math.cos(th) * rp, y: Math.sin(th) * rp, a: 0.25 + rng() * 0.5 };
  });
  const nearby = Array.from({ length: 900 }, () => {
    const r = 330 * Math.cbrt(rng());
    const cos = rng() * 2 - 1;
    const rp = r * Math.sqrt(1 - cos * cos);
    const th = rng() * TAU;
    const k = rng();
    const color = k < 0.7 ? "#ff9b73" : k < 0.9 ? "#ffe9b0" : k < 0.97 ? "#f4f6ff" : "#9fc3ff";
    return { x: Math.cos(th) * rp, y: Math.sin(th) * rp, color, s: k < 0.7 ? 1 : 1.6 };
  });
  const dwarfs = Array.from({ length: 42 }, () => {
    const host = rng() < 0.5 ? [0, 0] : [2.5 * Math.cos(0.45), 2.5 * Math.sin(0.45)];
    const near = rng() < 0.7;
    const r = near ? 0.05 + rng() * 0.5 : 0.5 + rng() * 3.6;
    const th = rng() * TAU;
    return { x: host[0] + Math.cos(th) * r, y: host[1] + Math.sin(th) * r, s: 0.004 + rng() * 0.012 };
  });
  const VIRGO = { x: 53 * Math.cos(-0.7), y: 53 * Math.sin(-0.7) };
  const ATTRACTOR = { x: -150, y: 90 };
  const clusters = [];
  clusters.push({ x: VIRGO.x, y: VIRGO.y, r: 6, n: 260 });
  for (let i = 0; i < 46; i += 1) {
    const r = 40 + rng() * 520;
    const th = rng() * TAU;
    clusters.push({ x: Math.cos(th) * r, y: Math.sin(th) * r, r: 2 + rng() * 6, n: 20 + Math.floor(rng() * 90) });
  }
  const clusterPoints = [];
  for (const cl of clusters) {
    for (let i = 0; i < cl.n; i += 1) {
      const r = cl.r * Math.sqrt(-Math.log(1 - rng() * 0.98)) * 0.6;
      const th = rng() * TAU;
      clusterPoints.push({ x: cl.x + Math.cos(th) * r, y: cl.y + Math.sin(th) * r });
    }
  }
  for (let i = 0; i < 1400; i += 1) {
    const r = Math.sqrt(rng()) * 650;
    const th = rng() * TAU;
    clusterPoints.push({ x: Math.cos(th) * r, y: Math.sin(th) * r, faint: true });
  }
  // Laniakea outline and flow lines (illustrative).
  const laniakea = Array.from({ length: 64 }, (_, i) => {
    const th = (i / 64) * TAU;
    const r = 260 * (0.82 + 0.18 * Math.sin(th * 3 + 1) + 0.08 * Math.sin(th * 7));
    return { x: ATTRACTOR.x * 0.55 + Math.cos(th) * r, y: ATTRACTOR.y * 0.55 + Math.sin(th) * r };
  });
  const flows = Array.from({ length: 40 }, () => {
    const th = rng() * TAU;
    const r = 60 + rng() * 200;
    let x = ATTRACTOR.x * 0.55 + Math.cos(th) * r;
    let y = ATTRACTOR.y * 0.55 + Math.sin(th) * r;
    const pts = [];
    for (let k = 0; k < 14; k += 1) {
      pts.push({ x, y });
      const dx = ATTRACTOR.x - x;
      const dy = ATTRACTOR.y - y;
      const d = Math.hypot(dx, dy) || 1;
      const swirl = 0.35;
      x += (dx / d - (dy / d) * swirl) * Math.min(22, d * 0.3);
      y += (dy / d + (dx / d) * swirl) * Math.min(22, d * 0.3);
    }
    return pts;
  });
  // Cosmic web inside the observable universe (radius 46.5 Gly): nodes, filaments and galaxies.
  const webNodes = Array.from({ length: 150 }, () => {
    const r = 46 * Math.sqrt(rng());
    const th = rng() * TAU;
    return { x: Math.cos(th) * r, y: Math.sin(th) * r, m: rng() };
  });
  const webEdges = [];
  webNodes.forEach((a, i) => {
    const near = webNodes
      .map((b, j) => ({ j, d: Math.hypot(a.x - b.x, a.y - b.y) }))
      .filter((e) => e.j !== i)
      .sort((p, q) => p.d - q.d)
      .slice(0, 3);
    for (const e of near) if (e.j > i || !webEdges.some((w) => w[0] === e.j && w[1] === i)) webEdges.push([i, e.j]);
  });
  const webGalaxies = [];
  for (const [i, j] of webEdges) {
    const a = webNodes[i];
    const b = webNodes[j];
    for (let k = 0; k < 9; k += 1) {
      const t = rng();
      webGalaxies.push({ x: a.x + (b.x - a.x) * t + (rng() - 0.5) * 0.9, y: a.y + (b.y - a.y) * t + (rng() - 0.5) * 0.9 });
    }
  }
  const cmb = Array.from({ length: 360 }, (_, i) => {
    const th = (i / 360) * TAU;
    const v = 0.5 + 0.22 * Math.sin(3 * th + 1) * Math.sin(7 * th) + 0.14 * Math.sin(17 * th + 2) + 0.08 * Math.sin(41 * th);
    return { th, a: Math.min(1, Math.max(0, v)) };
  });

  const bandCache = new Map();

  // ---------- helpers ----------
  function resize(cssW, cssH, ratio) {
    W = Math.max(1, cssW);
    H = Math.max(1, cssH);
    dpr = ratio;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }

  const ppu = (z, unitLog) => W * 10 ** (unitLog - z);

  function circle(x, y, r, stroke, width = 1, dash = null) {
    if (r < 0.5 || r > 1e6) return;
    ctx.beginPath();
    ctx.setLineDash(dash ?? []);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function disc(x, y, r, fill) {
    ctx.beginPath();
    ctx.fillStyle = fill;
    ctx.arc(x, y, Math.max(0.6, r), 0, TAU);
    ctx.fill();
  }

  function glow(x, y, r, color, alpha) {
    if (r < 0.5 || alpha <= 0.002) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(color, alpha));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function label(text, x, y, alpha, opts = {}) {
    if (alpha < 0.05 || x < -200 || x > W + 200 || y < -40 || y > H + 40) return;
    ctx.font = `${opts.size ?? 12}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = opts.align ?? "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = `rgba(4, 6, 20, ${0.65 * alpha})`;
    const w = ctx.measureText(text).width;
    const left = opts.align === "center" ? x - w / 2 : x;
    ctx.fillRect(left - 4, y - 9, w + 8, 18);
    ctx.fillStyle = opts.color ? rgba(opts.color, alpha) : `rgba(230, 236, 255, ${alpha})`;
    ctx.fillText(text, x, y);
  }

  /** Label a circle at an angle (radians, screen y down), kept inside the free area of the screen. */
  function ringLabel(text, cx, cy, r, angle, alpha, opts = {}) {
    const x = Math.min(W - 90, Math.max(90, cx + Math.cos(angle) * r));
    const y = Math.min(H - 130, Math.max(80, cy + Math.sin(angle) * r));
    label(text, x, y, alpha, { align: "center", ...opts });
  }

  const onScreen = (x, y, pad = 50) => x > -pad && x < W + pad && y > -pad && y < H + pad;

  // View centre in heliocentric metres: Earth at first, then the Sun.
  function centreMetres(z) {
    const s = smoothstep(11.0, 12.3, z);
    return { x: M_PER_AU * (1 - s), y: 0 };
  }

  // ---------- layers ----------
  function background(z, time) {
    const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2);
    g.addColorStop(0, "#0b0f2a");
    g.addColorStop(1, "#02030a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const span = Math.max(W, H) * 0.75;
    for (let layer = 0; layer < bgStars.length; layer += 1) {
      const phase = (((z + layer / bgStars.length) % 1) + 1) % 1;
      const scale = 3 * 10 ** -phase;
      const fade = Math.sin(Math.PI * phase);
      for (const s of bgStars[layer]) {
        const x = W / 2 + s.x * span * scale;
        const y = H / 2 + s.y * span * scale;
        if (!onScreen(x, y, 2)) continue;
        const tw = reduced ? 1 : 0.75 + 0.25 * Math.sin(time * 1.3 + s.t);
        ctx.fillStyle = `rgba(220, 230, 255, ${0.55 * fade * s.b * tw})`;
        ctx.fillRect(x, y, 1.3, 1.3);
      }
    }
  }

  function earthLayer(z) {
    const a = windowAlpha(z, -Infinity, -Infinity, 10.3, 11.1);
    if (a <= 0) return;
    const k = ppu(z, 3); // px per km
    const c = centreMetres(z);
    const ex = W / 2 + (AU_KM - c.x / 1000) * k;
    const ey = H / 2 - (c.y / 1000) * k;
    const er = 6371 * k;
    ctx.globalAlpha = a;
    glow(ex, ey, Math.max(er * 1.25, 6), "#5fa8ff", 0.35);
    if (er > 1.5) ctx.drawImage(sprites.earth, ex - er, ey - er, er * 2, er * 2);
    else disc(ex, ey, 1.5, "#7fb8ff");
    // The Moon and its orbit.
    const mo = 384_400 * k;
    circle(ex, ey, mo, `rgba(170, 190, 255, ${0.35 * a})`, 1);
    const ma = -0.6;
    const mx = ex + Math.cos(ma) * mo;
    const my = ey + Math.sin(ma) * mo;
    disc(mx, my, Math.max(1737.4 * k, 1.5), "#cfd3dc");
    // Size of the Sun, for comparison.
    const sa = windowAlpha(z, 8.7, 9.1, 9.9, 10.5);
    if (sa > 0) {
      circle(ex, ey, 695_700 * k, `rgba(255, 196, 92, ${0.9 * sa})`, 2, [8, 6]);
      label("Size of the Sun, for comparison", ex, ey - 695_700 * k - 14, sa * a, { align: "center", color: "#ffc45c" });
    }
    ctx.globalAlpha = 1;
    label("Earth", ex + Math.max(er, 4) + 8, ey, a * (er < 120 ? 1 : 0));
    if (mo > 30) label("Moon", mx + 8, my, a);
    if (mo > 60 && mo < W) label("Moon's orbit · 384,400 km", ex, ey + mo + 14, a * windowAlpha(z, 8.2, 8.6, 9.6, 10), { align: "center" });
  }

  function sun(x, y, rPx, alpha) {
    glow(x, y, Math.max(rPx * 4, 14), "#ffb347", 0.55 * alpha);
    disc(x, y, Math.max(rPx, 2.2), `rgba(255, 236, 170, ${alpha})`);
  }

  function solarLayer(z) {
    const inner = windowAlpha(z, 10.0, 10.7, 13.4, 14.1);
    const outer = windowAlpha(z, 11.9, 12.6, 14.7, 15.5);
    const a = Math.max(inner, outer);
    if (a <= 0) return;
    const k = ppu(z, LOG_GM); // px per Gm
    const c = centreMetres(z);
    const sx = W / 2 - (c.x / 1e9) * k;
    const sy = H / 2;
    for (const p of PLANETS) {
      const outerPlanet = p.a > 500;
      const pa = outerPlanet ? outer : inner;
      if (pa <= 0) continue;
      const r = p.a * k;
      circle(sx, sy, r, `rgba(150, 170, 230, ${0.4 * pa})`, 1);
      const px = sx + Math.cos(p.angle) * r;
      const py = sy - Math.sin(p.angle) * r;
      disc(px, py, Math.max((p.r / 1e6) * k, 2), rgba(p.color, pa));
      if (r > 26 && r < W * 2) label(p.name, px + 7, py, pa * 0.95);
    }
    sun(sx, sy, 0.6957 * k, a);
    if (0.6957 * k * 4 > 3) label("Sun", sx + Math.max(0.6957 * k, 4) + 10, sy + 16, inner);
    // Kuiper belt (30-50 au) and the heliopause (~120 au).
    if (outer > 0) {
      const au = AU_GM * k;
      ctx.fillStyle = `rgba(180, 200, 255, ${0.5 * outer})`;
      for (const p of kuiper) ctx.fillRect(sx + p.x * au, sy + p.y * au, 1.2, 1.2);
      if (50 * au > 40) label("Kuiper belt", sx + 50 * au * 0.72, sy - 50 * au * 0.72, outer);
      const hp = 120 * au;
      const hg = ctx.createRadialGradient(sx, sy, hp * 0.92, sx, sy, hp * 1.08);
      hg.addColorStop(0, "rgba(120, 220, 255, 0)");
      hg.addColorStop(0.5, `rgba(120, 220, 255, ${0.28 * outer})`);
      hg.addColorStop(1, "rgba(120, 220, 255, 0)");
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(sx, sy, hp * 1.08, 0, TAU);
      ctx.fill();
      const ha = outer * windowAlpha(z, 12.9, 13.3, 15, 15.5);
      ringLabel("Heliopause ≈ 120 au (shape simplified)", sx, sy, hp, -1.35, ha, { color: "#78dcff" });
      for (const v of [
        { name: "Voyager 1 · 2012", r: 122, th: 0.62 },
        { name: "Voyager 2 · 2018", r: 119, th: -0.95 },
      ]) {
        const vx = sx + Math.cos(v.th) * v.r * au;
        const vy = sy - Math.sin(v.th) * v.r * au;
        disc(vx, vy, 2.4, `rgba(255, 255, 255, ${ha})`);
        label(v.name, vx + 8, vy, ha * 0.9);
      }
    }
  }

  function oortLayer(z) {
    const a = windowAlpha(z, 14.6, 15.4, 17.2, 17.9);
    if (a <= 0) return;
    const k = ppu(z, LOG_AU);
    const cx = W / 2;
    const cy = H / 2;
    for (const p of oort) {
      ctx.fillStyle = `rgba(170, 200, 255, ${p.a * a * 0.8})`;
      ctx.fillRect(cx + p.x * k, cy + p.y * k, 1.2, 1.2);
    }
    circle(cx, cy, 2000 * k, `rgba(140, 200, 255, ${0.35 * a})`, 1, [3, 5]);
    circle(cx, cy, 100_000 * k, `rgba(140, 200, 255, ${0.45 * a})`, 1, [6, 6]);
    const la = a * windowAlpha(z, 15.4, 15.8, 16.8, 17.1);
    ringLabel("Oort cloud: estimated outer edge ≈ 100,000 au", cx, cy, 100_000 * k, 0.5, la, { color: "#a8ccff" });
    if (2000 * k > 40) label("estimated inner edge ≈ 2,000–5,000 au", cx, cy + 3500 * k + 14, la, { align: "center", color: "#a8ccff" });
    sun(cx, cy, 1, a);
  }

  function neighbourhoodLayer(z, time) {
    const a = windowAlpha(z, 16.4, 17.0, 19.7, 20.4);
    if (a <= 0) return;
    const k = ppu(z, LOG_LY);
    const cx = W / 2;
    const cy = H / 2;
    for (const s of nearby) {
      const x = cx + s.x * k;
      const y = cy + s.y * k;
      if (!onScreen(x, y, 2)) continue;
      ctx.fillStyle = rgba(s.color, a * 0.85);
      ctx.fillRect(x, y, s.s, s.s);
    }
    sun(cx, cy, 1.2, a);
    label("Sun", cx + 10, cy - 10, a * windowAlpha(z, 16.4, 16.8, 19.2, 19.8));
    const pth = 3.6;
    const px = cx + Math.cos(pth) * 4.24 * k;
    const py = cy + Math.sin(pth) * 4.24 * k;
    const pa = a * windowAlpha(z, 16.3, 16.7, 18.0, 18.6);
    disc(px, py, 2.6, `rgba(255, 140, 110, ${pa})`);
    glow(px, py, 10, "#ff8c6e", 0.5 * pa * (reduced ? 1 : 0.85 + 0.15 * Math.sin(time * 2)));
    label("Proxima Centauri · 4.24 ly", px + 10, py, pa, { color: "#ffb39e" });
    const ring = 326.16 * k;
    circle(cx, cy, ring, `rgba(160, 200, 255, ${0.45 * a})`, 1, [5, 6]);
    ringLabel("100 parsecs ≈ 326 light-years", cx, cy, ring, 0.45, a * windowAlpha(z, 17.8, 18.3, 19.8, 20.3));
  }

  function galaxyLayer(z) {
    const a = windowAlpha(z, 19.4, 20.2, 22.6, 23.3);
    if (a <= 0) return;
    const k = ppu(z, LOG_LY);
    const gc = { x: -22_500, y: -13_000 }; // galactic centre ~26,000 ly from the Sun
    const gx = W / 2 + gc.x * k;
    const gy = H / 2 + gc.y * k;
    const sunAngle = Math.atan2(-gc.y, -gc.x);
    const rotation = sunAngle - armAngle(26_000, 2);
    const size = 100_000 * k;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(gx, gy);
    ctx.rotate(rotation);
    ctx.drawImage(sprites.galaxy, -size / 2, -size / 2, size, size);
    ctx.restore();
    const ya = a * windowAlpha(z, 19.6, 20.2, 22.0, 22.6);
    disc(W / 2, H / 2, 3, `rgba(255, 240, 120, ${ya})`);
    circle(W / 2, H / 2, 9, `rgba(255, 240, 120, ${ya})`, 1.5);
    label("You are here (Orion Spur)", W / 2 + 14, H / 2, ya, { color: "#fff078" });
    label("Galactic centre · ≈26,000 ly from the Sun", gx, gy + 20, ya * 0.9, { align: "center" });
    ringLabel("Milky Way ≈ 100,000 light-years", gx, gy, size / 2 + 16, -Math.PI / 2, a * windowAlpha(z, 20.4, 20.9, 22.2, 22.8));
  }

  function localGroupLayer(z) {
    const a = windowAlpha(z, 21.9, 22.5, 23.9, 24.6);
    if (a <= 0) return;
    const k = ppu(z, LOG_MLY);
    const cx = W / 2;
    const cy = H / 2;
    const mwSize = Math.max(0.1 * k, 3);
    const ax = cx + 2.5 * Math.cos(0.45) * k;
    const ay = cy - 2.5 * Math.sin(0.45) * k;
    const anSize = Math.max(0.14 * k, 4);
    glow(cx, cy, Math.max(mwSize * 0.8, 12), "#c8d4ff", 0.55 * a);
    glow(ax, ay, Math.max(anSize * 0.8, 14), "#d8d0ff", 0.55 * a);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.drawImage(sprites.galaxy, cx - mwSize / 2, cy - mwSize / 2, mwSize, mwSize);
    ctx.translate(ax, ay);
    ctx.rotate(-0.6);
    ctx.scale(1, 0.32);
    ctx.drawImage(sprites.andromeda, -anSize / 2, -anSize / 2, anSize, anSize);
    ctx.restore();
    for (const d of dwarfs) {
      const x = cx + d.x * k;
      const y = cy - d.y * k;
      glow(x, y, Math.max(d.s * k, 3), "#cfd8ff", 0.7 * a);
    }
    label("Milky Way", cx, cy + mwSize / 2 + 14, a, { align: "center" });
    label("Andromeda · 2.5 million ly", ax, ay - Math.max(anSize * 0.3, 8) - 12, a, { align: "center" });
    const bx = cx + 1.25 * Math.cos(0.45) * k;
    const by = cy - 1.25 * Math.sin(0.45) * k;
    circle(bx, by, 5 * k, `rgba(170, 190, 255, ${0.4 * a})`, 1, [6, 6]);
    ringLabel("Local Group ≈ 10 million light-years", bx, by, 5 * k, 0.55, a * windowAlpha(z, 22.7, 23.0, 23.9, 24.4));
  }

  function superclusterLayer(z) {
    const a = windowAlpha(z, 23.3, 23.9, 25.5, 26.2);
    if (a <= 0) return;
    const k = ppu(z, LOG_MLY);
    const cx = W / 2;
    const cy = H / 2;
    // Flow lines towards the region the galaxies stream to (illustrative).
    const fa = a * windowAlpha(z, 24.2, 24.7, 25.6, 26.2);
    if (fa > 0) {
      ctx.strokeStyle = `rgba(255, 170, 90, ${0.22 * fa})`;
      ctx.lineWidth = 1;
      for (const line of flows) {
        ctx.beginPath();
        line.forEach((p, i) => (i ? ctx.lineTo(cx + p.x * k, cy + p.y * k) : ctx.moveTo(cx + p.x * k, cy + p.y * k)));
        ctx.stroke();
      }
      ctx.beginPath();
      laniakea.forEach((p, i) => (i ? ctx.lineTo(cx + p.x * k, cy + p.y * k) : ctx.moveTo(cx + p.x * k, cy + p.y * k)));
      ctx.closePath();
      ctx.setLineDash([7, 6]);
      ctx.strokeStyle = `rgba(255, 190, 110, ${0.7 * fa})`;
      ctx.stroke();
      ctx.setLineDash([]);
      const top = laniakea.reduce((m, p) => (p.y < m.y ? p : m), laniakea[0]);
      label("Laniakea ≈ 520 million light-years (outline illustrative)", cx + top.x * k, cy + top.y * k - 14, fa, { align: "center", color: "#ffc27a" });
    }
    for (const p of clusterPoints) {
      const x = cx + p.x * k;
      const y = cy + p.y * k;
      if (!onScreen(x, y, 2)) continue;
      ctx.fillStyle = p.faint ? `rgba(170, 180, 255, ${0.35 * a})` : `rgba(220, 225, 255, ${0.8 * a})`;
      ctx.fillRect(x, y, 1.3, 1.3);
    }
    const va = a * windowAlpha(z, 23.3, 23.7, 24.8, 25.3);
    const vx = cx + VIRGO.x * k;
    const vy = cy + VIRGO.y * k;
    circle(vx, vy, 57 * k, `rgba(170, 200, 255, ${0.55 * va})`, 1, [5, 5]);
    label("Virgo Cluster · ≈54 million ly", vx + 12, vy + 16, va);
    ringLabel("Virgo Supercluster ≈ 110 million ly (approx.)", vx, vy, 57 * k + 14, -Math.PI / 2, va);
    disc(cx, cy, 2.2, `rgba(255, 240, 120, ${a})`);
    label("Local Group", cx + 8, cy - 10, va, { color: "#fff078" });
  }

  function webLayer(z) {
    const a = windowAlpha(z, 25.2, 25.9, 27.5, 28.2);
    const ringA = windowAlpha(z, 25.6, 26.2, 30.5, 31.5);
    if (a <= 0 && ringA <= 0) return;
    const k = ppu(z, LOG_GLY);
    const cx = W / 2;
    const cy = H / 2;
    if (a > 0) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgba(140, 120, 255, ${0.28 * a})`;
      ctx.beginPath();
      for (const [i, j] of webEdges) {
        ctx.moveTo(cx + webNodes[i].x * k, cy + webNodes[i].y * k);
        ctx.lineTo(cx + webNodes[j].x * k, cy + webNodes[j].y * k);
      }
      ctx.stroke();
      ctx.fillStyle = `rgba(210, 200, 255, ${0.6 * a})`;
      for (const g of webGalaxies) ctx.fillRect(cx + g.x * k, cy + g.y * k, 1.2, 1.2);
      for (const n of webNodes) glow(cx + n.x * k, cy + n.y * k, Math.max(0.5 + n.m * 1.2, 0.02) * k * 0.8, "#b9a8ff", 0.4 * a);
      label("Cosmic web (illustration)", cx, cy + 12 * k, a * windowAlpha(z, 25.6, 26, 26.9, 27.3), { align: "center", color: "#c9bcff" });
    }
    if (ringA > 0) {
      const r = 46.5 * k;
      if (r > 2) {
        const band = ctx.createRadialGradient(cx, cy, r * 0.95, cx, cy, r * 1.03);
        band.addColorStop(0, "rgba(255, 170, 110, 0)");
        band.addColorStop(0.7, `rgba(255, 170, 110, ${0.35 * ringA})`);
        band.addColorStop(1, "rgba(255, 170, 110, 0)");
        ctx.fillStyle = band;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 1.03, 0, TAU);
        ctx.fill();
        ctx.lineWidth = Math.max(1, r * 0.018);
        for (const s of cmb) {
          ctx.beginPath();
          ctx.strokeStyle = `rgba(255, ${150 + s.a * 70}, ${100 + s.a * 50}, ${(0.15 + 0.55 * s.a) * ringA})`;
          ctx.arc(cx, cy, r * 0.995, s.th, s.th + TAU / 340);
          ctx.stroke();
        }
      } else {
        disc(cx, cy, 2, `rgba(255, 190, 130, ${ringA})`);
      }
      const la = ringA * (z < 27.6 ? windowAlpha(z, 26.1, 26.5, 99, 100) : windowAlpha(z, 0, 0, 29.5, 31));
      if (r > 2) ringLabel("Edge of the observable universe · ≈46 billion ly away", cx, cy, r + 18, 0.42, la, { color: "#ffbe82" });
      else label("Observable universe", cx + 10, cy, la, { color: "#ffbe82" });
    }
  }

  // ---------- imagined bands ----------
  const STYLES = ["foam", "lattice", "spiral", "shells", "strands"];

  function bandData(band) {
    if (bandCache.has(band)) return bandCache.get(band);
    const seed = bandSeed(band);
    const r = createRng(seed);
    const style = STYLES[seed % STYLES.length];
    const hue = r() * 360;
    const items = [];
    if (style === "foam") {
      for (let i = 0; i < 90; i += 1) {
        const rr = 2.6 * Math.sqrt(r());
        const th = r() * TAU;
        items.push({ x: Math.cos(th) * rr, y: Math.sin(th) * rr, s: 0.04 + r() * 0.22, h: hue + (r() - 0.5) * 60 });
      }
    } else if (style === "lattice") {
      const step = 0.42;
      for (let i = -6; i <= 6; i += 1) {
        for (let j = -6; j <= 6; j += 1) {
          const x = (i + (j % 2) * 0.5) * step + (r() - 0.5) * 0.12;
          const y = j * step * 0.87 + (r() - 0.5) * 0.12;
          if (Math.hypot(x, y) < 2.7) items.push({ x, y, s: 0.02 + r() * 0.05, h: hue + (r() - 0.5) * 40 });
        }
      }
    } else if (style === "spiral") {
      const arms = 2 + Math.floor(r() * 4);
      for (let i = 0; i < 420; i += 1) {
        const arm = i % arms;
        const t = r();
        const rr = 0.1 + t * 2.6;
        const th = Math.log(rr + 0.2) * 2.4 + (arm / arms) * TAU + (r() - 0.5) * 0.35;
        items.push({ x: Math.cos(th) * rr, y: Math.sin(th) * rr, s: 0.01 + r() * 0.03, h: hue + t * 50 });
      }
    } else if (style === "shells") {
      for (let i = 0; i < 7; i += 1) items.push({ ring: 0.35 + i * 0.36 + (r() - 0.5) * 0.1, gap: r() * TAU, h: hue + i * 12 });
      for (let i = 0; i < 160; i += 1) {
        const rr = 2.6 * Math.sqrt(r());
        const th = r() * TAU;
        items.push({ x: Math.cos(th) * rr, y: Math.sin(th) * rr, s: 0.01 + r() * 0.02, h: hue });
      }
    } else {
      for (let i = 0; i < 26; i += 1) {
        const th = r() * TAU;
        const rr = 0.3 + r() * 2.2;
        const pts = [{ x: Math.cos(th) * rr, y: Math.sin(th) * rr }];
        let dir = r() * TAU;
        for (let k = 0; k < 6; k += 1) {
          dir += (r() - 0.5) * 1.2;
          const last = pts[pts.length - 1];
          pts.push({ x: last.x + Math.cos(dir) * 0.35, y: last.y + Math.sin(dir) * 0.35 });
        }
        items.push({ strand: pts, h: hue + (r() - 0.5) * 70 });
      }
    }
    // Keep imagined structure outside the observable universe (radius ~4.4 × 10^26 m).
    const inside = 1.2 * 10 ** (OBSERVABLE_LOG - Math.log10(2) - band);
    const outside = items.filter((it) => (it.x === undefined ? (it.ring ?? 1) > inside : Math.hypot(it.x, it.y) > inside));
    const data = { band, seed, style, hue, items: outside };
    bandCache.set(band, data);
    if (bandCache.size > 12) bandCache.delete(bandCache.keys().next().value);
    return data;
  }

  function imaginedLayer(z, time) {
    const start = smoothstep(IMAGINED_FROM - 0.4, IMAGINED_FROM + 0.3, z);
    if (start <= 0) return;
    const base = bandAt(z);
    for (let band = base - 1; band <= base + 1; band += 1) {
      if (band < 27) continue;
      const a = start * windowAlpha(z, band - 0.2, band + 0.35, band + 1.15, band + 1.8);
      if (a <= 0.01) continue;
      const d = bandData(band);
      const k = W * 10 ** (band - z);
      const cx = W / 2;
      const cy = H / 2;
      const spin = reduced ? 0 : time * 0.01;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(((d.seed % 360) * Math.PI) / 180 + spin);
      for (const it of d.items) {
        if (it.ring !== undefined) {
          ctx.beginPath();
          ctx.strokeStyle = hsl(it.h, 80, 70, 0.45 * a);
          ctx.lineWidth = 1.2;
          ctx.arc(0, 0, it.ring * k, it.gap, it.gap + TAU * 0.86);
          ctx.stroke();
        } else if (it.strand) {
          ctx.beginPath();
          ctx.strokeStyle = hsl(it.h, 85, 68, 0.5 * a);
          ctx.lineWidth = 1.2;
          it.strand.forEach((p, i) => (i ? ctx.lineTo(p.x * k, p.y * k) : ctx.moveTo(p.x * k, p.y * k)));
          ctx.stroke();
        } else if (d.style === "foam") {
          ctx.beginPath();
          ctx.strokeStyle = hsl(it.h, 80, 72, 0.55 * a);
          ctx.lineWidth = 1;
          ctx.arc(it.x * k, it.y * k, Math.max(it.s * k, 0.6), 0, TAU);
          ctx.stroke();
          if (it.s * k > 6) {
            ctx.fillStyle = hsl(it.h, 90, 80, 0.5 * a);
            ctx.fillRect(it.x * k - 1, it.y * k - 1, 2, 2);
          }
        } else {
          const s = Math.min(Math.max(it.s * k * 0.5, 0.8), 5);
          ctx.beginPath();
          ctx.fillStyle = hsl(it.h, 85, 72, 0.75 * a);
          ctx.arc(it.x * k, it.y * k, s, 0, TAU);
          ctx.fill();
          if (s >= 3) {
            ctx.beginPath();
            ctx.fillStyle = hsl(it.h, 90, 70, 0.12 * a);
            ctx.arc(it.x * k, it.y * k, s * 3, 0, TAU);
            ctx.fill();
          }
        }
      }
      if (d.style === "lattice") {
        ctx.strokeStyle = hsl(d.hue, 70, 65, 0.2 * a);
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < d.items.length; i += 1) {
          for (let j = i + 1; j < d.items.length; j += 1) {
            const p = d.items[i];
            const q = d.items[j];
            if (Math.abs(p.x - q.x) + Math.abs(p.y - q.y) < 0.62) {
              ctx.moveTo(p.x * k, p.y * k);
              ctx.lineTo(q.x * k, q.y * k);
            }
          }
        }
        ctx.stroke();
      }
      ctx.restore();
      if (band === base) {
        label(`Imagined · scale band 10${superscript(band)} m`, W / 2, bannerY() + 24, start * 0.9, { align: "center", color: "#d9b8ff" });
      }
    }
  }

  // Below the top bar on wide screens, below the readout panel on narrow ones.
  const bannerY = () => (W < 700 ? 150 : 70);

  function banner(z) {
    const a = smoothstep(IMAGINED_FROM - 0.3, IMAGINED_FROM + 0.1, z);
    if (a <= 0) return;
    const text = W < 520 ? "Imagined: beyond what we can observe" : "Beyond what we can observe: everything here is imagined";
    label(text, W / 2, bannerY(), a, { align: "center", color: "#e6c8ff", size: 13 });
  }

  function draw(z, time = 0) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    background(z, time);
    earthLayer(z);
    solarLayer(z);
    oortLayer(z);
    neighbourhoodLayer(z, time);
    galaxyLayer(z);
    localGroupLayer(z);
    superclusterLayer(z);
    webLayer(z);
    imaginedLayer(z, time);
    banner(z);
    ctx.globalAlpha = 1;
  }

  return {
    resize,
    draw,
    setReducedMotion(value) {
      reduced = value;
    },
    bandStyle: (band) => bandData(band).style,
  };
}
