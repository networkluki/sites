// Procedural planet textures painted on canvas: our own artistic impressions, not maps.
// Every texture samples seeded 3D noise on the unit sphere, so there are no seams.
// Needs a DOM (canvas); the noise itself lives in noise.js.
import { SATURN_RINGS } from "./bodies.js";
import { createNoise3, fbm, mulberry32, seedFrom } from "./noise.js";

const TAU = Math.PI * 2;
const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** Paint every pixel from a function of the point on the unit sphere. */
function paintSphere(width, height, shade) {
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(width, height);
  const data = image.data;
  const cosLon = new Float32Array(width);
  const sinLon = new Float32Array(width);
  for (let x = 0; x < width; x += 1) {
    const lon = ((x + 0.5) / width) * TAU - Math.PI;
    cosLon[x] = Math.cos(lon);
    sinLon[x] = Math.sin(lon);
  }
  for (let y = 0; y < height; y += 1) {
    const lat = Math.PI / 2 - ((y + 0.5) / height) * Math.PI;
    const cl = Math.cos(lat);
    const sl = Math.sin(lat);
    for (let x = 0; x < width; x += 1) {
      const px = cl * cosLon[x];
      const pz = cl * sinLon[x];
      const c = shade(px, sl, pz, lat, x / width);
      const i = (y * width + x) * 4;
      data[i] = c[0];
      data[i + 1] = c[1];
      data[i + 2] = c[2];
      data[i + 3] = c.length > 3 ? c[3] : 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Draw circular craters (in equirectangular space, widened towards the poles). */
function drawCraters(canvas, seed, { count, minR, maxR, maxLat = 80, floor = "rgba(0,0,0,0.25)", rim = "rgba(255,255,255,0.18)", bright = 0 }) {
  const ctx = canvas.getContext("2d");
  const rand = mulberry32(seed);
  const { width: w, height: h } = canvas;
  for (let k = 0; k < count; k += 1) {
    const lat = (rand() * 2 - 1) * maxLat;
    const lon = rand() * 360;
    const r = minR + (maxR - minR) * rand() ** 3; // many small, few large (degrees)
    const x = (lon / 360) * w;
    const y = ((90 - lat) / 180) * h;
    const ry = (r / 180) * h;
    const rx = ry / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    const isBright = rand() < bright;
    for (const dx of [0, -w, w]) {
      if (x + dx + rx < 0 || x + dx - rx > w) continue;
      ctx.save();
      ctx.translate(x + dx, y);
      ctx.scale(rx / ry, 1);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, ry);
      if (isBright) {
        g.addColorStop(0, "rgba(255,255,255,0.55)");
        g.addColorStop(0.6, "rgba(255,255,255,0.18)");
        g.addColorStop(1, "rgba(255,255,255,0)");
      } else {
        g.addColorStop(0, floor);
        g.addColorStop(0.72, floor);
        g.addColorStop(0.86, rim);
        g.addColorStop(1, "rgba(0,0,0,0)");
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, ry, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }
  return canvas;
}

function rocky(id, width, height, base, dark, { scale = 2.5, contrast = 1, maria = 0 } = {}) {
  const n = createNoise3(seedFrom(id));
  const m = createNoise3(seedFrom(`${id}-maria`));
  const a = hex(base);
  const b = hex(dark);
  return paintSphere(width, height, (x, y, z) => {
    let t = fbm(n, x * scale + 10, y * scale + 10, z * scale + 10, 5);
    t = clamp(0.5 + (t - 0.5) * 1.8 * contrast);
    if (maria) t = clamp(t + maria * smooth(0.55, 0.62, fbm(m, x * 1.3 + 3, y * 1.3 + 3, z * 1.3 + 3, 3)));
    return mix(a, b, t);
  });
}

/** Banded gas giant: colour bands by latitude, bent by turbulence. */
function banded(id, width, height, bands, { turbulence = 0.06, streaks = 0.08, storm = null, ovals = 0 } = {}) {
  const n = createNoise3(seedFrom(id));
  const s = createNoise3(seedFrom(`${id}-s`));
  const cols = bands.map(([lat, c]) => [lat, hex(c)]);
  const sample = (latDeg) => {
    if (latDeg >= cols[0][0]) return cols[0][1];
    for (let i = 1; i < cols.length; i += 1) {
      if (latDeg >= cols[i][0]) {
        const [l0, c0] = cols[i - 1];
        const [l1, c1] = cols[i];
        return mix(c1, c0, smooth(0, 1, (latDeg - l1) / (l0 - l1)));
      }
    }
    return cols[cols.length - 1][1];
  };
  const rand = mulberry32(seedFrom(`${id}-ovals`));
  const spots = [];
  for (let k = 0; k < ovals; k += 1) spots.push({ lat: (rand() * 2 - 1) * 45, lon: rand() * TAU - Math.PI, r: 0.025 + rand() * 0.03 });
  return paintSphere(width, height, (x, y, z, lat) => {
    const warp = (fbm(n, x * 3 + 7, y * 9 + 7, z * 3 + 7, 4) - 0.5) * turbulence;
    let latDeg = ((lat + warp) * 180) / Math.PI;
    let c = sample(latDeg);
    const streak = (fbm(s, x * 2, y * 40, z * 2, 3) - 0.5) * streaks * 255;
    c = [c[0] + streak, c[1] + streak, c[2] + streak * 0.9];
    const lon = Math.atan2(z, x);
    if (storm) {
      const dLon = Math.atan2(Math.sin(lon - storm.lon), Math.cos(lon - storm.lon));
      const dLat = lat - storm.lat;
      const d = Math.hypot(dLon / storm.rx, dLat / storm.ry);
      if (d < 1.6) {
        const swirl = fbm(s, dLon * 8, dLat * 8, d * 3, 3);
        const core = smooth(1.15, 0.2, d) * (0.75 + swirl * 0.5);
        const ring = smooth(1.6, 1.15, d) * smooth(0.95, 1.2, d) * 0.5;
        c = mix(c, hex(storm.color), clamp(core));
        c = mix(c, hex(storm.rim), clamp(ring));
      }
    }
    for (const o of spots) {
      const dLon = Math.atan2(Math.sin(lon - o.lon), Math.cos(lon - o.lon)) * Math.cos(lat);
      const d = Math.hypot(dLon / 1.6, lat - (o.lat * Math.PI) / 180) / o.r;
      if (d < 1) c = mix(c, [245, 240, 230], smooth(1, 0.3, d) * 0.85);
    }
    return [clamp(c[0], 0, 255), clamp(c[1], 0, 255), clamp(c[2], 0, 255)];
  });
}

function earth(width, height) {
  const n = createNoise3(seedFrom("earth-land"));
  const h = createNoise3(seedFrom("earth-moist"));
  const deep = hex("#0b2a5c");
  const shallow = hex("#1d5fa3");
  const green = hex("#3f7a3a");
  const dry = hex("#b79b63");
  const tundra = hex("#7c7f68");
  const ice = hex("#eef4f8");
  return paintSphere(width, height, (x, y, z, lat) => {
    const latDeg = Math.abs((lat * 180) / Math.PI);
    const e = fbm(n, x * 1.7 + 4, y * 1.7 + 4, z * 1.7 + 4, 6);
    const coast = 0.53;
    if (latDeg > 72 + (e - 0.5) * 20) return ice;
    if (e < coast) return mix(deep, shallow, smooth(coast - 0.12, coast, e));
    const moist = fbm(h, x * 3 + 1, y * 3 + 1, z * 3 + 1, 4);
    const desertBelt = smooth(12, 22, latDeg) * smooth(38, 28, latDeg);
    let c = mix(green, dry, clamp(desertBelt * 1.2 - (moist - 0.5) * 1.5));
    c = mix(c, tundra, smooth(50, 65, latDeg));
    const height2 = smooth(coast + 0.12, coast + 0.25, e);
    return mix(c, [120, 110, 100], height2 * 0.5);
  });
}

function earthClouds(width, height) {
  const n = createNoise3(seedFrom("earth-clouds"));
  const w = createNoise3(seedFrom("earth-clouds-warp"));
  return paintSphere(width, height, (x, y, z, lat) => {
    const warp = fbm(w, x * 2, y * 2, z * 2, 3) * 1.5;
    const c = fbm(n, x * 3 + warp, y * 6 + warp, z * 3 + warp, 5);
    const band = 0.85 + 0.15 * Math.cos(lat * 6);
    const a = clamp(smooth(0.5, 0.72, c) * band) * 235;
    return [255, 255, 255, a];
  });
}

function sun(width, height) {
  const n = createNoise3(seedFrom("sun"));
  const spots = createNoise3(seedFrom("sun-spots"));
  return paintSphere(width, height, (x, y, z, lat) => {
    const g = fbm(n, x * 18, y * 18, z * 18, 4);
    const big = fbm(n, x * 4 + 9, y * 4 + 9, z * 4 + 9, 3);
    let c = mix([255, 170, 40], [255, 236, 160], clamp(g * 0.9 + big * 0.4));
    const latDeg = Math.abs((lat * 180) / Math.PI);
    const s = fbm(spots, x * 9, y * 9, z * 9, 3);
    if (latDeg > 5 && latDeg < 32 && s > 0.74) c = mix(c, [90, 40, 10], smooth(0.74, 0.8, s));
    return c;
  });
}

function mars(width, height) {
  const base = rocky("mars", width, height, "#d1784a", "#6e3420", { scale: 2.2, contrast: 1.1 });
  const ctx = base.getContext("2d");
  // Polar caps.
  const capN = ctx.createLinearGradient(0, 0, 0, height * 0.1);
  capN.addColorStop(0, "rgba(250,248,245,0.95)");
  capN.addColorStop(1, "rgba(250,248,245,0)");
  ctx.fillStyle = capN;
  ctx.fillRect(0, 0, width, height * 0.1);
  const capS = ctx.createLinearGradient(0, height, 0, height * 0.88);
  capS.addColorStop(0, "rgba(250,248,245,0.95)");
  capS.addColorStop(1, "rgba(250,248,245,0)");
  ctx.fillStyle = capS;
  ctx.fillRect(0, height * 0.88, width, height * 0.12);
  return drawCraters(base, seedFrom("mars-c"), { count: 120, minR: 0.6, maxR: 5, floor: "rgba(60,25,10,0.18)", rim: "rgba(255,210,170,0.12)" });
}

function io(width, height) {
  const n = createNoise3(seedFrom("io"));
  const canvas = paintSphere(width, height, (x, y, z) => {
    const t = fbm(n, x * 3, y * 3, z * 3, 5);
    return mix(mix([238, 214, 92], [230, 160, 60], smooth(0.4, 0.65, t)), [250, 245, 210], smooth(0.62, 0.75, t));
  });
  return drawCraters(canvas, seedFrom("io-v"), { count: 70, minR: 0.8, maxR: 4, floor: "rgba(40,20,10,0.75)", rim: "rgba(190,60,20,0.45)" });
}

function europa(width, height) {
  const canvas = rocky("europa", width, height, "#ece4d6", "#b89f84", { scale: 2, contrast: 0.5 });
  const ctx = canvas.getContext("2d");
  const rand = mulberry32(seedFrom("europa-lines"));
  ctx.lineCap = "round";
  for (let k = 0; k < 90; k += 1) {
    ctx.strokeStyle = `rgba(${120 + rand() * 40},${70 + rand() * 30},${40 + rand() * 20},${0.35 + rand() * 0.35})`;
    ctx.lineWidth = 0.6 + rand() * 1.6;
    ctx.beginPath();
    let x = rand() * canvas.width;
    let y = canvas.height * (0.15 + rand() * 0.7);
    let angle = rand() * TAU;
    ctx.moveTo(x, y);
    for (let s = 0; s < 14; s += 1) {
      angle += (rand() - 0.5) * 0.35;
      x += Math.cos(angle) * canvas.width * 0.025;
      y += Math.sin(angle) * canvas.height * 0.02;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  return canvas;
}

function pluto(width, height) {
  const canvas = rocky("pluto", width, height, "#d9c2a3", "#8c5d3f", { scale: 2.2, contrast: 0.9 });
  const ctx = canvas.getContext("2d");
  // A dark equatorial band and a bright, heart-like region of our own drawing.
  const band = ctx.createLinearGradient(0, height * 0.45, 0, height * 0.7);
  band.addColorStop(0, "rgba(70,30,20,0)");
  band.addColorStop(0.5, "rgba(70,30,20,0.55)");
  band.addColorStop(1, "rgba(70,30,20,0)");
  ctx.fillStyle = band;
  ctx.fillRect(0, height * 0.45, width * 0.55, height * 0.25);
  const cx = width * 0.72;
  const cy = height * 0.5;
  const r = height * 0.12;
  ctx.fillStyle = "rgba(250,240,228,0.85)";
  ctx.beginPath();
  ctx.arc(cx - r * 0.55, cy - r * 0.3, r * 0.7, 0, TAU);
  ctx.arc(cx + r * 0.55, cy - r * 0.3, r * 0.7, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - r * 1.22, cy - r * 0.1);
  ctx.lineTo(cx + r * 1.22, cy - r * 0.1);
  ctx.lineTo(cx, cy + r * 1.3);
  ctx.closePath();
  ctx.fill();
  return canvas;
}

function charon(width, height) {
  const canvas = rocky("charon", width, height, "#a7a29c", "#5f5a55", { scale: 2.4, contrast: 0.8 });
  const ctx = canvas.getContext("2d");
  const cap = ctx.createLinearGradient(0, 0, 0, height * 0.18);
  cap.addColorStop(0, "rgba(120,50,35,0.85)");
  cap.addColorStop(1, "rgba(120,50,35,0)");
  ctx.fillStyle = cap;
  ctx.fillRect(0, 0, width, height * 0.18);
  return drawCraters(canvas, seedFrom("charon-c"), { count: 80, minR: 0.6, maxR: 5 });
}

function triton(width, height) {
  const n = createNoise3(seedFrom("triton"));
  return paintSphere(width, height, (x, y, z, lat) => {
    const t = fbm(n, x * 7, y * 7, z * 7, 4);
    const cell = Math.abs(Math.sin(t * 30)) * 0.15;
    let c = mix([226, 205, 196], [160, 130, 125], clamp(t + cell - 0.2));
    if (lat < -0.2) c = mix(c, [246, 236, 230], smooth(-0.2, -0.6, lat));
    return c;
  });
}

function ceres(width, height) {
  const canvas = rocky("ceres", width, height, "#9d978f", "#5e5a55", { scale: 3, contrast: 0.8 });
  drawCraters(canvas, seedFrom("ceres-c"), { count: 220, minR: 0.5, maxR: 7 });
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.beginPath();
  ctx.arc(width * 0.66, height * 0.39, height * 0.008, 0, TAU);
  ctx.arc(width * 0.667, height * 0.395, height * 0.005, 0, TAU);
  ctx.fill();
  return canvas;
}

const PAINTERS = {
  sun: (s) => sun(s, s / 2),
  mercury: (s) => drawCraters(rocky("mercury", s, s / 2, "#a79e95", "#55504a", { scale: 3 }), seedFrom("mercury-c"), { count: 420, minR: 0.4, maxR: 9, bright: 0.12 }),
  venus: (s) => banded("venus", s, s / 2, [[90, "#e9d8a6"], [45, "#e3c88c"], [15, "#eedca8"], [-15, "#dcc285"], [-45, "#e8d49d"], [-90, "#e9d8a6"]], { turbulence: 0.5, streaks: 0.12 }),
  earth: (s) => earth(s, s / 2),
  moon: (s) => drawCraters(rocky("moon", s, s / 2, "#bdbab5", "#77746f", { scale: 2.5, maria: 0.45 }), seedFrom("moon-c"), { count: 320, minR: 0.4, maxR: 8, bright: 0.08 }),
  mars: (s) => mars(s, s / 2),
  phobos: (s) => drawCraters(rocky("phobos", s, s / 2, "#7a7068", "#433c36", { scale: 3 }), seedFrom("phobos-c"), { count: 90, minR: 1, maxR: 14 }),
  deimos: (s) => drawCraters(rocky("deimos", s, s / 2, "#8e847b", "#5a524b", { scale: 3 }), seedFrom("deimos-c"), { count: 60, minR: 1, maxR: 9 }),
  ceres: (s) => ceres(s, s / 2),
  jupiter: (s) =>
    banded(
      "jupiter",
      s,
      s / 2,
      [[90, "#a9a093"], [60, "#bcae98"], [40, "#d8c6a6"], [30, "#b68b62"], [22, "#e8dcc4"], [14, "#c9946a"], [6, "#efe6d4"], [-4, "#e2d2b4"], [-8, "#b07d58"], [-16, "#e9dcc2"], [-26, "#c28e66"], [-34, "#e1d3b6"], [-50, "#bfae94"], [-90, "#a49b8e"]],
      { turbulence: 0.07, streaks: 0.1, ovals: 9, storm: { lat: (-22 * Math.PI) / 180, lon: 0.9, rx: 0.2, ry: 0.07, color: "#c8573a", rim: "#f0e3cf" } },
    ),
  io: (s) => io(s, s / 2),
  europa: (s) => europa(s, s / 2),
  ganymede: (s) => drawCraters(rocky("ganymede", s, s / 2, "#a59a8b", "#5e554a", { scale: 2, contrast: 1.3 }), seedFrom("ganymede-c"), { count: 200, minR: 0.4, maxR: 4, bright: 0.5 }),
  callisto: (s) => drawCraters(rocky("callisto", s, s / 2, "#6e6458", "#3c352d", { scale: 3 }), seedFrom("callisto-c"), { count: 500, minR: 0.3, maxR: 4, bright: 0.6 }),
  saturn: (s) => banded("saturn", s, s / 2, [[90, "#b9ab84"], [60, "#cdbb8c"], [35, "#e3d2a2"], [20, "#d8c18e"], [8, "#efe0b5"], [-8, "#e6d3a1"], [-20, "#d5bd88"], [-40, "#e2cf9d"], [-70, "#c3b083"], [-90, "#b4a47f"]], { turbulence: 0.04, streaks: 0.05 }),
  titan: (s) => banded("titan", s, s / 2, [[90, "#c98a3c"], [40, "#e0a24f"], [-40, "#dc9c48"], [-90, "#c4863a"]], { turbulence: 0.2, streaks: 0.04 }),
  uranus: (s) => banded("uranus", s, s / 2, [[90, "#b8ecef"], [40, "#a3e1e7"], [0, "#99dbe3"], [-40, "#a1dfe6"], [-90, "#aee6ec"]], { turbulence: 0.03, streaks: 0.03 }),
  neptune: (s) =>
    banded("neptune", s, s / 2, [[90, "#3d63d6"], [50, "#4c74e4"], [20, "#3a62d2"], [-10, "#4672e2"], [-30, "#3557c4"], [-60, "#4a70de"], [-90, "#3e62d0"]], {
      turbulence: 0.08,
      streaks: 0.12,
      ovals: 3,
      storm: { lat: (-20 * Math.PI) / 180, lon: -1.2, rx: 0.16, ry: 0.06, color: "#1e2f86", rim: "#8fa8f2" },
    }),
  triton: (s) => triton(s, s / 2),
  pluto: (s) => pluto(s, s / 2),
  charon: (s) => charon(s, s / 2),
};

/** Texture width (px) per body: larger for the big, close-up favourites. */
export const TEXTURE_SIZES = { sun: 512, earth: 768, jupiter: 768, saturn: 768, mars: 768, moon: 512 };

export function paintBody(id) {
  const painter = PAINTERS[id];
  if (!painter) return null;
  return painter(TEXTURE_SIZES[id] ?? 512);
}

export function paintEarthClouds() {
  return earthClouds(512, 256);
}

/** Saturn's rings as a radial strip (u = 0 at the C ring's inner edge, 1 at the F ring). */
export function paintSaturnRings(width = 1024) {
  const R = SATURN_RINGS;
  const inner = R.cInner;
  const outer = R.fRing + 600;
  const canvas = makeCanvas(width, 4);
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(width, 4);
  const n = createNoise3(seedFrom("rings"));
  for (let x = 0; x < width; x += 1) {
    const r = inner + ((x + 0.5) / width) * (outer - inner);
    let a = 0;
    let c = [210, 195, 165];
    if (r < R.bInner) {
      a = 0.22 + 0.1 * smooth(R.cInner, R.bInner, r);
      c = [150, 140, 125];
    } else if (r < R.bOuter) {
      a = 0.85;
      c = [228, 214, 182];
    } else if (r < R.aInner) {
      a = 0.08; // Cassini Division
      c = [120, 110, 100];
    } else if (r < R.aOuter) {
      a = 0.62;
      c = [212, 198, 170];
      if (Math.abs(r - (R.encke + 160)) < 170) a = 0.04; // Encke Gap (about 325 km wide)
      if (Math.abs(r - (R.keeler + 20)) < 40) a = 0.15; // Keeler Gap
    } else if (Math.abs(r - R.fRing) < 300) {
      a = 0.45;
      c = [220, 210, 190];
    }
    const ripple = 0.75 + 0.5 * n(r / 900, 0.5, 0.5);
    a = clamp(a * ripple);
    for (let y = 0; y < 4; y += 1) {
      const i = (y * width + x) * 4;
      image.data[i] = c[0];
      image.data[i + 1] = c[1];
      image.data[i + 2] = c[2];
      image.data[i + 3] = a * 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return { canvas, inner: inner / R.equatorialRadius, outer: outer / R.equatorialRadius };
}

/** A soft radial glow (white, alpha falls off), for the Sun, comets and the probe. */
export function paintGlow(size = 128, stops = [[0, 1], [0.25, 0.55], [1, 0]]) {
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, alpha] of stops) g.addColorStop(at, `rgba(255,255,255,${alpha})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}
