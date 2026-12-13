// Procedural space pictures, computed entirely in JavaScript into an RGBA
// buffer. Pure module: no DOM or canvas APIs, so it runs the same in a worker,
// on the main thread and in Node (unit tests), and the same seed always gives
// exactly the same pixels.
//
// Coordinates: images are laid out in "height units": u = x / height and
// v = y / height, so a composition looks the same at any resolution.
import { gradient, kelvinToRgb } from "./color.js";
import { createNoise2D } from "./noise.js";
import { createRng, deriveSeed } from "./rng.js";
import { isKind, sceneParams } from "./scenes.js";

export const MAX_EDGE = 4096;
const ADD = 0;
const MUL = 1;
const TAU = Math.PI * 2;

// --- small maths helpers ----------------------------------------------------

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sq = (v) => v * v;

/** Smoothstep that also works with edge0 > edge1 (a falling edge). */
function smooth(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function normalize3(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

// --- image buffer -------------------------------------------------------------

function createImage(width, height) {
  return { w: width, h: height, s: height / 720, px: new Float32Array(width * height * 3) };
}

function verticalGradient(img, top, bottom) {
  const { w, h, px } = img;
  for (let y = 0; y < h; y += 1) {
    const t = h > 1 ? y / (h - 1) : 0;
    const r = top[0] + (bottom[0] - top[0]) * t;
    const g = top[1] + (bottom[1] - top[1]) * t;
    const b = top[2] + (bottom[2] - top[2]) * t;
    let p = y * w * 3;
    for (let x = 0; x < w; x += 1, p += 3) {
      px[p] = r;
      px[p + 1] = g;
      px[p + 2] = b;
    }
  }
}

/**
 * Evaluate fn(u, v, out) on a coarse grid (one sample per `factor` pixels).
 * Smooth layers such as gas clouds are computed this way and then upsampled.
 */
function sampleGrid(img, factor, channels, fn) {
  const f = Math.max(1, factor * Math.min(1, img.s * 1.6));
  const gw = Math.max(2, Math.ceil(img.w / f));
  const gh = Math.max(2, Math.ceil(img.h / f));
  const data = new Float32Array(gw * gh * channels);
  const out = new Float64Array(channels);
  const sx = img.w / gw;
  const sy = img.h / gh;
  for (let gy = 0; gy < gh; gy += 1) {
    const v = ((gy + 0.5) * sy) / img.h;
    for (let gx = 0; gx < gw; gx += 1) {
      const u = ((gx + 0.5) * sx) / img.h;
      out.fill(0);
      fn(u, v, out);
      const o = (gy * gw + gx) * channels;
      for (let c = 0; c < channels; c += 1) data[o + c] = out[c];
    }
  }
  return { gw, gh, channels, sx, sy, data };
}

/** Bilinearly upsample three channels of a grid and add or multiply them in. */
function applyGrid(img, grid, offset, mode) {
  const { w, h, px } = img;
  const { gw, gh, channels: nch, sx, sy, data } = grid;
  const x0 = new Int32Array(w);
  const x1 = new Int32Array(w);
  const tx = new Float32Array(w);
  for (let x = 0; x < w; x += 1) {
    const g = Math.min(gw - 1, Math.max(0, (x + 0.5) / sx - 0.5));
    const i0 = Math.floor(g);
    x0[x] = i0;
    x1[x] = Math.min(gw - 1, i0 + 1);
    tx[x] = g - i0;
  }
  for (let y = 0; y < h; y += 1) {
    const g = Math.min(gh - 1, Math.max(0, (y + 0.5) / sy - 0.5));
    const y0 = Math.floor(g);
    const y1 = Math.min(gh - 1, y0 + 1);
    const ty = g - y0;
    const r0 = y0 * gw;
    const r1 = y1 * gw;
    let p = y * w * 3;
    for (let x = 0; x < w; x += 1, p += 3) {
      const a = (r0 + x0[x]) * nch + offset;
      const b = (r0 + x1[x]) * nch + offset;
      const c = (r1 + x0[x]) * nch + offset;
      const d = (r1 + x1[x]) * nch + offset;
      const t = tx[x];
      for (let ch = 0; ch < 3; ch += 1) {
        const top = data[a + ch] + (data[b + ch] - data[a + ch]) * t;
        const bot = data[c + ch] + (data[d + ch] - data[c + ch]) * t;
        const value = top + (bot - top) * ty;
        if (mode === ADD) px[p + ch] += value;
        else px[p + ch] *= value;
      }
    }
  }
}

// --- stars ----------------------------------------------------------------------

/** Add a Gaussian blob with the given peak colour. x, y in pixels. */
function splat(img, x, y, sigma, r, g, b) {
  const { w, h, px } = img;
  const reach = sigma * 3;
  const xa = Math.max(0, Math.floor(x - reach));
  const xb = Math.min(w - 1, Math.ceil(x + reach));
  const ya = Math.max(0, Math.floor(y - reach));
  const yb = Math.min(h - 1, Math.ceil(y + reach));
  if (xa > xb || ya > yb) return;
  const inv = 1 / (2 * sigma * sigma);
  for (let yy = ya; yy <= yb; yy += 1) {
    const dy = yy + 0.5 - y;
    let p = (yy * w + xa) * 3;
    for (let xx = xa; xx <= xb; xx += 1, p += 3) {
      const dx = xx + 0.5 - x;
      const k = Math.exp(-(dx * dx + dy * dy) * inv);
      if (k < 0.002) continue;
      px[p] += r * k;
      px[p + 1] += g * k;
      px[p + 2] += b * k;
    }
  }
}

/** Deposit light at a sub-pixel position, split over the four nearest pixels. */
function deposit(img, x, y, r, g, b) {
  const fx = x - 0.5;
  const fy = y - 0.5;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const { w, h, px } = img;
  const cells = [
    [ix, iy, (1 - tx) * (1 - ty)],
    [ix + 1, iy, tx * (1 - ty)],
    [ix, iy + 1, (1 - tx) * ty],
    [ix + 1, iy + 1, tx * ty],
  ];
  for (const [cx, cy, k] of cells) {
    if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue;
    const p = (cy * w + cx) * 3;
    px[p] += r * k;
    px[p + 1] += g * k;
    px[p + 2] += b * k;
  }
}

/** Four diffraction spikes, like those of a telescope with a cross-shaped support. */
function spikes(img, x, y, length, amp, color, angle) {
  const n = Math.ceil(length);
  for (let k = 0; k < 4; k += 1) {
    const a = angle + (k * Math.PI) / 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    for (let t = 1; t <= n; t += 1) {
      const f = amp * Math.exp((-3.2 * t) / length) * (1 - t / (n + 1));
      deposit(img, x + dx * t, y + dy * t, f * color[0], f * color[1], f * color[2]);
    }
  }
}

/**
 * A star: peak brightness (display units, ~0..3) and size (sigma in pixels at
 * 720 px height). Total light is preserved at low resolution, so thumbnails
 * keep the same overall look.
 */
function addStar(img, x, y, peak, size, color, opts = {}) {
  const full = size * img.s;
  const sigma = Math.max(0.55, full);
  const amp = (peak * (full * full)) / (sigma * sigma);
  splat(img, x, y, sigma, amp * color[0], amp * color[1], amp * color[2]);
  if (peak > 0.9 && !opts.plain) {
    const halo = amp * 0.045 * Math.min(3, peak);
    splat(img, x, y, sigma * 5.5, halo * color[0], halo * color[1], halo * color[2]);
    if (peak > 1.6) {
      const len = Math.min(70, 16 * Math.sqrt(peak)) * img.s;
      if (len > 2) spikes(img, x, y, len, Math.min(1, 0.22 * peak), color, opts.spikeAngle ?? Math.PI / 4);
    }
  }
}

/** Surface temperature of a random field star in kelvin, weighted towards cool stars. */
function starTemperature(rng) {
  const [lo, hi] = rng.weighted([
    [[2600, 3700], 30],
    [[3700, 5200], 30],
    [[5200, 6500], 18],
    [[6500, 9500], 13],
    [[9500, 30000], 9],
  ]);
  return lo + (hi - lo) * rng.next();
}

/**
 * Star brightness from a uniform random number. Faint stars vastly outnumber
 * bright ones: the number of stars brighter than F falls off as F^-1.5, the
 * count expected for stars spread evenly through space.
 */
function starFlux(r) {
  return Math.min(3.2, 0.05 / Math.cbrt(sq(1 - 0.9995 * r)));
}

/**
 * Scatter stars evenly. Every star consumes the same number of random values,
 * whatever the resolution, so compositions match between image sizes.
 */
function scatterStars(img, rng, count, brightness = 1, opts = {}) {
  const aspect = img.w / img.h;
  for (let i = 0; i < count; i += 1) {
    const u = rng.next() * aspect;
    const v = rng.next() * (opts.maxV ?? 1);
    const flux = starFlux(rng.next());
    const kelvin = starTemperature(rng);
    let peak = flux * brightness;
    if (opts.extinction) peak *= opts.extinction(u, v);
    if (peak < 0.01) continue;
    addStar(img, u * img.h, v * img.h, peak, 0.55 + 0.3 * Math.min(3, flux), kelvinToRgb(kelvin), opts);
  }
}

/** Tiny faint background galaxies: soft tilted ellipses. */
function distantGalaxies(img, rng, count) {
  const { w, h, px } = img;
  const aspect = w / h;
  for (let i = 0; i < count; i += 1) {
    const u = rng.next() * aspect;
    const v = rng.next();
    const size = (0.0025 + 0.006 * rng.next()) * h;
    const q = 0.25 + 0.7 * rng.next();
    const angle = rng.next() * Math.PI;
    const warm = rng.next();
    const peak = 0.06 + 0.12 * rng.next();
    const col = [peak * (0.85 + 0.15 * warm), peak * (0.8 + 0.05 * warm), peak * (1 - 0.35 * warm)];
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const reach = Math.max(2, size * 3);
    const cx = u * h;
    const cy = v * h;
    for (let y = Math.max(0, Math.floor(cy - reach)); y <= Math.min(h - 1, Math.ceil(cy + reach)); y += 1) {
      for (let x = Math.max(0, Math.floor(cx - reach)); x <= Math.min(w - 1, Math.ceil(cx + reach)); x += 1) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const a = (dx * ca + dy * sa) / Math.max(0.6, size);
        const b = (-dx * sa + dy * ca) / Math.max(0.6, size * q);
        const k = Math.exp(-(a * a + b * b) * 0.5);
        if (k < 0.01) continue;
        const p = (y * w + x) * 3;
        px[p] += col[0] * k;
        px[p + 1] += col[1] * k;
        px[p + 2] += col[2] * k;
      }
    }
  }
}

// --- nebula ----------------------------------------------------------------------

const BLACK = [0, 0, 0];
const NEBULA_PALETTES = {
  emission: {
    a: [[0, BLACK], [0.25, [0.32, 0.03, 0.08]], [0.55, [0.85, 0.13, 0.26]], [0.8, [1, 0.45, 0.5]], [1, [1, 0.85, 0.82]]],
    b: [[0, BLACK], [0.5, [0.04, 0.32, 0.42]], [1, [0.4, 0.92, 1]]],
    dust: [1, 0.96, 0.94],
  },
  narrowband: {
    a: [[0, BLACK], [0.3, [0.32, 0.16, 0.03]], [0.6, [0.9, 0.6, 0.16]], [1, [1, 0.93, 0.72]]],
    b: [[0, BLACK], [0.5, [0.03, 0.28, 0.42]], [1, [0.35, 0.82, 1]]],
    dust: [1, 0.97, 0.92],
  },
  reflection: {
    a: [[0, BLACK], [0.3, [0.04, 0.09, 0.28]], [0.7, [0.3, 0.5, 0.95]], [1, [0.82, 0.9, 1]]],
    b: [[0, BLACK], [1, [0.5, 0.32, 0.18]]],
    dust: [1, 0.95, 0.9],
  },
  ember: {
    a: [[0, BLACK], [0.3, [0.3, 0.1, 0.03]], [0.7, [0.95, 0.45, 0.15]], [1, [1, 0.86, 0.58]]],
    b: [[0, BLACK], [1, [0.8, 0.25, 0.6]]],
    dust: [1, 0.94, 0.9],
  },
};

function renderNebula({ img, params: P, noise, rng }) {
  verticalGradient(img, [0.013, 0.01, 0.024], [0.006, 0.006, 0.014]);
  scatterStars(img, rng("bg-stars"), 2600, 0.8);
  const pal = NEBULA_PALETTES[P.variant];
  const nw = noise("warp");
  const ng = noise("gas");
  const nd = noise("dust");
  const ca = Math.cos(P.angle);
  const sa = Math.sin(P.angle);
  const c1 = [0, 0, 0];
  const c2 = [0, 0, 0];
  const grid = sampleGrid(img, 3, 6, (u, v, out) => {
    const dx = u - P.cx;
    const dy = v - P.cy;
    const rx = dx * ca + dy * sa;
    const ry = -dx * sa + dy * ca;
    const x = rx * P.freq;
    const y = ry * P.freq;
    const q1 = nw.fbm(x + 1.7, y + 9.2, 4);
    const q2 = nw.fbm(x + 8.3, y + 2.8, 4);
    const d = ng.fbm(x + P.warp * q1, y + P.warp * q2, 6);
    const e = sq(rx / P.ex) + sq(ry / P.ey);
    const env = Math.exp(-e * 1.3 + q1 * 0.9);
    const ga = smooth(-0.35, 0.45, d) * env;
    const d2 = ng.fbm(x * 1.7 - 3.1 + q2, y * 1.7 + 5.4 - q1, 5);
    const gb = smooth(0, 0.6, d2) * env * smooth(-0.15, 0.45, d);
    gradient(pal.a, clamp01(ga), c1);
    gradient(pal.b, clamp01(gb), c2);
    const k = P.glow * 1.35;
    out[0] = (c1[0] * (0.35 + ga) + c2[0] * gb * 0.8) * k;
    out[1] = (c1[1] * (0.35 + ga) + c2[1] * gb * 0.8) * k;
    out[2] = (c1[2] * (0.35 + ga) + c2[2] * gb * 0.8) * k;
    const ridges = nd.ridged(x * 1.4 + q2 * 0.6, y * 1.4 + q1 * 0.6, 5);
    const lanes = smooth(0.5, 0.82, ridges) * P.dust * Math.exp(-e * 0.5);
    const clouds = smooth(0.05, 0.5, nd.fbm(x * 0.7 + 4, y * 0.7 - 2, 3)) * P.dust * 0.55 * Math.exp(-e * 0.35);
    const tr = 1 - Math.min(0.94, lanes + clouds);
    out[3] = tr * pal.dust[0];
    out[4] = tr * pal.dust[1];
    out[5] = tr * pal.dust[2];
  });
  applyGrid(img, grid, 0, ADD);
  applyGrid(img, grid, 3, MUL);
  scatterStars(img, rng("fg-stars"), 450, 1.1);
  if (P.cluster) {
    const cr = rng("cluster");
    const cx = P.cx + cr.range(-0.2, 0.2);
    const cy = P.cy + cr.range(-0.12, 0.12);
    const n = cr.int(25, 55);
    for (let i = 0; i < n; i += 1) {
      const u = cx + cr.gauss() * 0.05;
      const v = cy + cr.gauss() * 0.04;
      const l = cr.next();
      const kelvin = cr.range(9000, 30000);
      addStar(img, u * img.h, v * img.h, 0.25 + 1.9 * l * l * l, 0.7 + l, kelvinToRgb(kelvin));
    }
    splat(img, cx * img.h, cy * img.h, 0.09 * img.h, 0.03, 0.05, 0.1);
  }
}

// --- spiral galaxy -----------------------------------------------------------------

function armWave(r, theta, P, warp) {
  const k = P.twist / Math.tan(P.pitch);
  const phase = P.arms * (theta - k * Math.log(r + 0.03)) + warp * 2.2;
  const c = 0.5 + 0.5 * Math.cos(phase);
  return { arm: c * c * c, phase };
}

function renderSpiral({ img, params: P, noise, rng }) {
  verticalGradient(img, [0.009, 0.009, 0.018], [0.004, 0.004, 0.01]);
  scatterStars(img, rng("bg-stars"), 1700, 0.7);
  distantGalaxies(img, rng("distant"), 16);
  const n = noise("galaxy");
  const nd = noise("dust");
  const ca = Math.cos(P.angle);
  const sa = Math.sin(P.angle);
  const R = P.radius;
  const q = P.q;
  const qb = Math.max(q, 0.62);
  const edgeOn = q < 0.3;
  const tintR = 1 + P.tint;
  const tintB = 1 - P.tint;
  const grid = sampleGrid(img, 2, 6, (u, v, out) => {
    const dx = u - P.cx;
    const dy = v - P.cy;
    const xi = (dx * ca + dy * sa) / R;
    const yi = (-dx * sa + dy * ca) / R;
    const x = xi;
    const y = yi / q;
    const r = Math.sqrt(x * x + y * y);
    const rb = Math.sqrt(x * x + sq(yi / qb));
    const bulge = Math.exp(-rb / 0.045) * 1.5 + Math.exp(-(rb * rb) / 0.02) * 0.55;
    out[3] = 1;
    out[4] = 1;
    out[5] = 1;
    if (r > 1.7) {
      out[0] = bulge;
      out[1] = bulge * 0.8;
      out[2] = bulge * 0.55;
      return;
    }
    const theta = Math.atan2(y, x);
    const warp = n.fbm(x * 2.2, y * 2.2, 4);
    const { arm, phase } = armWave(r, theta, P, warp);
    const disc = Math.exp(-r / 0.3) * (edgeOn ? 1.6 : 1);
    const bar = P.barred ? Math.exp(-sq(x / 0.3) - sq(y / 0.075)) * 0.6 : 0;
    const fine = 0.7 + 0.55 * n.fbm(x * 9, y * 9, 4);
    const armEnv = smooth(0.05, 0.24, r) * smooth(1.3, 0.75, r);
    const armLight = arm * armEnv * disc * (edgeOn ? 0.5 : 2.3) * fine;
    const clump = smooth(0.25, 0.7, n.fbm(x * 16 + 3, y * 16 - 5, 3)) * arm * armEnv * disc * P.clumps * 1.6;
    const diffuse = disc * (edgeOn ? 0.75 : 0.32) * fine;
    out[0] = (bulge + bar + diffuse * 0.85) * tintR + armLight * 0.55 + clump * 1;
    out[1] = (bulge + bar) * 0.8 + diffuse * 0.8 + armLight * 0.7 + clump * 0.36;
    out[2] = (bulge + bar) * 0.56 * tintB + diffuse * 0.76 + armLight * 1.02 + clump * 0.62;
    const lane = sq(sq(0.5 + 0.5 * Math.cos(phase + 0.85)));
    const dustNoise = 0.55 + 0.45 * nd.fbm(x * 6, y * 6, 4);
    let tr = 1 - 0.62 * lane * armEnv * dustNoise * smooth(1.2, 0.2, r);
    if (edgeOn) tr *= 1 - 0.9 * Math.exp(-sq((yi + 0.018) / 0.04)) * smooth(1.2, 0.3, Math.abs(x)) * (0.65 + 0.35 * dustNoise);
    out[3] = tr;
    out[4] = tr;
    out[5] = Math.min(1, tr * 1.03);
  });
  applyGrid(img, grid, 0, ADD);
  applyGrid(img, grid, 3, MUL);

  // Sparkle: resolved hot young stars along the arms.
  const sr = rng("sparkle");
  for (let i = 0; i < 1400; i += 1) {
    const r = Math.min(1.4, -0.3 * Math.log(1 - sr.next() * 0.999));
    const theta = sr.next() * TAU;
    const accept = sr.next();
    const l = sr.next();
    const kelvin = sr.range(7000, 26000);
    const x = r * Math.cos(theta);
    const y = r * Math.sin(theta);
    const { arm } = armWave(r, theta, P, n.fbm(x * 2.2, y * 2.2, 4));
    if (r < 0.08 || accept > arm * 0.85) continue;
    const X = x * R;
    const Y = y * R * q;
    const u = P.cx + X * ca - Y * sa;
    const v = P.cy + X * sa + Y * ca;
    addStar(img, u * img.h, v * img.h, 0.12 + 0.4 * l * l, 0.55, kelvinToRgb(kelvin), { plain: true });
  }
  scatterStars(img, rng("fg-stars"), 220, 1.2);
}

// --- elliptical galaxy ----------------------------------------------------------------

/** de Vaucouleurs (r^1/4) surface brightness, added in a bounding box. */
function ellipticalBlob(img, cx, cy, re, q, angle, scale, warmth) {
  const { w, h, px } = img;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const reach = re * 6;
  const xa = Math.max(0, Math.floor((cx - reach) * h));
  const xb = Math.min(w - 1, Math.ceil((cx + reach) * h));
  const ya = Math.max(0, Math.floor((cy - reach) * h));
  const yb = Math.min(h - 1, Math.ceil((cy + reach) * h));
  for (let y = ya; y <= yb; y += 1) {
    const dy = (y + 0.5) / h - cy;
    let p = (y * w + xa) * 3;
    for (let x = xa; x <= xb; x += 1, p += 3) {
      const dx = (x + 0.5) / h - cx;
      const a = dx * ca + dy * sa;
      const b = (-dx * sa + dy * ca) / q;
      const r = Math.sqrt(a * a + b * b) / re;
      const raw = scale * Math.exp(-7.669 * (Math.sqrt(Math.sqrt(r)) - 1));
      if (raw < 0.0015) continue;
      const I = 1.1 * (1 - Math.exp(-raw));
      const outer = smooth(0.2, 3, r);
      px[p] += I * (1 - 0.02 * outer);
      px[p + 1] += I * (0.9 - (0.1 + 0.06 * warmth) * outer);
      px[p + 2] += I * (0.8 - (0.26 + 0.12 * warmth) * outer);
    }
  }
}

function renderElliptical({ img, params: P, noise, rng }) {
  verticalGradient(img, [0.009, 0.009, 0.017], [0.005, 0.004, 0.009]);
  scatterStars(img, rng("bg-stars"), 1500, 0.7);
  distantGalaxies(img, rng("distant"), 22);
  ellipticalBlob(img, P.cx, P.cy, P.re, P.q, P.angle, 0.6, P.warmth);
  const cr = rng("companions");
  for (let i = 0; i < 2; i += 1) {
    const a = cr.next() * TAU;
    const d = cr.range(0.28, 0.5);
    const re = P.re * cr.range(0.12, 0.25);
    const q = cr.range(0.5, 0.95);
    const angle = cr.next() * Math.PI;
    if (i < P.companions) ellipticalBlob(img, P.cx + Math.cos(a) * d, P.cy + Math.sin(a) * d * 0.7, re, q, angle, 0.45, P.warmth);
  }
  const gr = rng("globulars");
  for (let i = 0; i < P.globulars; i += 1) {
    const r = P.re * (0.6 + 5 * sq(gr.next()));
    const a = gr.next() * TAU;
    const l = gr.next();
    addStar(img, (P.cx + Math.cos(a) * r) * img.h, (P.cy + Math.sin(a) * r * P.q) * img.h, 0.1 + 0.28 * l, 0.6, kelvinToRgb(4300 + 1500 * l), { plain: true });
  }
  if (P.dustLane) {
    const nd = noise("lane");
    const lr = rng("lane");
    const angle = P.angle + Math.PI / 2 + lr.range(-0.4, 0.4);
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const { w, h, px } = img;
    const reach = P.re * 4.5;
    for (let y = Math.max(0, Math.floor((P.cy - reach) * h)); y <= Math.min(h - 1, Math.ceil((P.cy + reach) * h)); y += 1) {
      for (let x = Math.max(0, Math.floor((P.cx - reach) * h)); x <= Math.min(w - 1, Math.ceil((P.cx + reach) * h)); x += 1) {
        const dx = (x + 0.5) / h - P.cx;
        const dy = (y + 0.5) / h - P.cy;
        const along = (dx * ca + dy * sa) / P.re;
        const perp = (-dx * sa + dy * ca) / P.re + 0.25 * nd.fbm(along * 0.8, 3.3, 3);
        const lane = Math.exp(-sq(perp / 0.32)) * smooth(4.2, 1.2, Math.abs(along)) * (0.55 + 0.45 * nd.fbm(along * 3, perp * 6, 4));
        const tr = 1 - 0.9 * clamp01(lane);
        const p = (y * w + x) * 3;
        px[p] *= tr;
        px[p + 1] *= tr * 0.98;
        px[p + 2] *= tr * 0.96;
      }
    }
  }
  scatterStars(img, rng("fg-stars"), 260, 1.2);
}

// --- star field --------------------------------------------------------------------------

function renderStarfield({ img, params: P, noise, rng }) {
  verticalGradient(img, [0.011, 0.013, 0.028], [0.004, 0.005, 0.012]);
  const aspect = img.w / img.h;
  let grid = null;
  if (P.band) {
    const n = noise("band");
    const ca = Math.cos(P.bandAngle);
    const sa = Math.sin(P.bandAngle);
    const cx = aspect / 2;
    const cy = 0.5 + P.bandOffset;
    grid = sampleGrid(img, 3, 6, (u, v, out) => {
      const dx = u - cx;
      const dy = v - cy;
      const along = dx * ca + dy * sa;
      const perp = -dx * sa + dy * ca;
      const d = (perp + n.fbm(along * 2, perp * 2 + 3, 3) * 0.05) / P.bandWidth;
      const core = Math.exp(-d * d);
      const clouds = 0.5 + 0.5 * n.fbm(along * 4.5, perp * 4.5, 6);
      const glow = core * clouds * 0.34;
      const warm = 0.5 + 0.5 * n.fbm(along * 1.2 + 7, 1.3, 2);
      out[0] = glow * (0.85 + 0.15 * warm);
      out[1] = glow * (0.78 + 0.04 * warm);
      out[2] = glow * (0.88 - 0.25 * warm);
      const rift = smooth(0.55, 0.82, n.ridged(along * 3 + 11, perp * 6, 4)) * Math.exp(-sq(d * 1.1));
      const tr = 1 - 0.72 * rift;
      out[3] = tr;
      out[4] = tr;
      out[5] = tr;
    });
    applyGrid(img, grid, 0, ADD);
    const br = rng("band-stars");
    for (let i = 0; i < 5000; i += 1) {
      const along = (br.next() - 0.5) * aspect * 1.3;
      const perp = br.gauss() * P.bandWidth * 0.55;
      const l = br.next();
      const kelvin = starTemperature(br);
      const u = cx + along * ca - perp * sa;
      const v = cy + along * sa + perp * ca;
      if (u < -0.02 || u > aspect + 0.02 || v < -0.02 || v > 1.02) continue;
      const lum = l * l * l * l * l;
      addStar(img, u * img.h, v * img.h, 0.05 + 0.6 * lum, 0.55 + 0.5 * lum, kelvinToRgb(kelvin), { plain: true });
    }
  }
  scatterStars(img, rng("stars"), P.count, 1);
  if (grid) applyGrid(img, grid, 3, MUL);
  if (P.cluster) {
    const cr = rng("cluster");
    const n = cr.int(45, 85);
    for (let i = 0; i < n; i += 1) {
      const u = P.clusterX + cr.gauss() * 0.06;
      const v = P.clusterY + cr.gauss() * 0.05;
      const l = cr.next();
      const kelvin = cr.range(8500, 28000);
      addStar(img, u * img.h, v * img.h, 0.2 + 2.1 * l * l * l, 0.7 + 0.9 * l, kelvinToRgb(kelvin));
    }
    splat(img, P.clusterX * img.h, P.clusterY * img.h, 0.1 * img.h, 0.02, 0.035, 0.08);
  }
  scatterStars(img, rng("bright"), 40, 1.6);
}

// --- ringed planet -----------------------------------------------------------------------

const PLANET_PALETTES = {
  gas: [[0, [0.42, 0.3, 0.18]], [0.35, [0.72, 0.58, 0.4]], [0.65, [0.88, 0.78, 0.6]], [1, [0.97, 0.92, 0.8]]],
  ice: [[0, [0.25, 0.48, 0.58]], [0.45, [0.48, 0.72, 0.8]], [1, [0.78, 0.92, 0.95]]],
  exotic: [[0, [0.3, 0.18, 0.4]], [0.4, [0.55, 0.38, 0.62]], [0.7, [0.35, 0.6, 0.66]], [1, [0.86, 0.82, 0.9]]],
};
const RING_COLOURS = { gas: [0.86, 0.78, 0.64], ice: [0.72, 0.78, 0.82], exotic: [0.82, 0.76, 0.84] };

function ringProfile(rng, n, size) {
  const alpha = new Float32Array(size);
  const shade = new Float32Array(size);
  const base = rng.range(0, 50);
  const gaps = [];
  const gapCount = rng.int(1, 3);
  for (let i = 0; i < gapCount; i += 1) gaps.push([rng.range(0.3, 0.85), rng.range(0.008, 0.035), rng.range(0.7, 1)]);
  const inner = rng.range(0.12, 0.25);
  for (let i = 0; i < size; i += 1) {
    const t = i / (size - 1);
    let a = 0.58 + 0.24 * n.fbm(t * 6 + base, 0.5, 3) + 0.16 * n.noise(t * 70 + base, 1.5) + 0.08 * n.noise(t * 220 + base, 2.5);
    if (t < inner) a *= 0.3 + 0.2 * (t / inner);
    for (const [pos, width, depth] of gaps) a *= 1 - depth * smooth(width, width * 0.4, Math.abs(t - pos));
    a *= smooth(0, 0.03, t) * smooth(1, 0.94, t);
    alpha[i] = clamp01(a) * 0.95;
    shade[i] = 0.78 + 0.22 * n.fbm(t * 18 + 50, 4.5, 3);
  }
  return { alpha, shade };
}

/** Box-blur a 1D profile so fine ringlets do not alias in small images. */
function blurProfile(values, radius) {
  if (radius < 1) return values;
  const out = new Float32Array(values.length);
  for (let i = 0; i < values.length; i += 1) {
    let sum = 0;
    let count = 0;
    for (let k = -radius; k <= radius; k += 1) {
      const j = i + k;
      if (j < 0 || j >= values.length) continue;
      sum += values[j];
      count += 1;
    }
    out[i] = sum / count;
  }
  return out;
}

function shadeSphere(n, L, colour, out) {
  const mu0 = n[0] * L[0] + n[1] * L[1] + n[2] * L[2];
  const lit = mu0 > 0 ? mu0 : 0;
  const limb = 0.55 + 0.45 * Math.sqrt(Math.max(0, n[2]));
  const k = lit * 1.05 * limb + 0.006;
  out[0] = colour[0] * k;
  out[1] = colour[1] * k;
  out[2] = colour[2] * k;
  return out;
}

function smallMoon(img, cx, cy, radius, L, colour) {
  const { w, h, px } = img;
  const R = radius * h;
  const X = cx * h;
  const Y = cy * h;
  const out = [0, 0, 0];
  for (let y = Math.max(0, Math.floor(Y - R - 1)); y <= Math.min(h - 1, Math.ceil(Y + R + 1)); y += 1) {
    for (let x = Math.max(0, Math.floor(X - R - 1)); x <= Math.min(w - 1, Math.ceil(X + R + 1)); x += 1) {
      const dx = (x + 0.5 - X) / R;
      const dy = (y + 0.5 - Y) / R;
      const d = Math.sqrt(dx * dx + dy * dy);
      const cov = clamp01((1 - d) * R + 0.5);
      if (cov <= 0) continue;
      const nz = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy));
      shadeSphere([dx, dy, nz], L, colour, out);
      const p = (y * w + x) * 3;
      px[p] = px[p] * (1 - cov) + out[0] * cov;
      px[p + 1] = px[p + 1] * (1 - cov) + out[1] * cov;
      px[p + 2] = px[p + 2] * (1 - cov) + out[2] * cov;
    }
  }
}

function renderRinged({ img, params: P, noise, rng }) {
  verticalGradient(img, [0.008, 0.009, 0.02], [0.004, 0.004, 0.01]);
  scatterStars(img, rng("bg-stars"), 2300, 0.85);
  const { w, h, px } = img;
  const R = P.radius;
  const rIn = R * P.ringIn;
  const rOut = R * P.ringOut;
  const cb = Math.cos(P.tilt);
  const sb = Math.sin(P.tilt);
  const N = [cb * Math.sin(P.roll), -cb * Math.cos(P.roll), sb];
  const e1len = Math.hypot(N[1], N[0]) || 1;
  const e1 = [N[1] / e1len, -N[0] / e1len, 0];
  const L = normalize3([P.lightSide * Math.cos(P.lightAngle), -0.28, Math.sin(P.lightAngle)]);
  const nb = noise("bands");
  const size = 2048;
  const prof = ringProfile(rng("ring-profile"), noise("rings"), size);
  const pixel = 1 / h;
  const blur = Math.floor(((pixel / Math.max(0.2, N[2])) / (rOut - rIn)) * size * 0.5);
  const alphaTable = blurProfile(prof.alpha, blur);
  const pal = PLANET_PALETTES[P.palette];
  const ice = P.palette === "ice";
  const ringBase = RING_COLOURS[P.palette];
  const NL = N[0] * L[0] + N[1] * L[1] + N[2] * L[2];
  const ringLight = NL > 0 ? 0.22 + 0.85 * NL : 0.12;
  const aa = (pixel * 1.2) / Math.max(0.2, N[2]);
  const surf = [0, 0, 0];
  const sc = [0, 0, 0];
  const ext = rOut * 1.03;
  const xa = Math.max(0, Math.floor((P.cx - ext) * h));
  const xb = Math.min(w - 1, Math.ceil((P.cx + ext) * h));
  const ya = Math.max(0, Math.floor((P.cy - ext) * h));
  const yb = Math.min(h - 1, Math.ceil((P.cy + ext) * h));
  for (let Y = ya; Y <= yb; Y += 1) {
    const y = (Y + 0.5) / h - P.cy;
    for (let X = xa; X <= xb; X += 1) {
      const x = (X + 0.5) / h - P.cx;
      const p = (Y * w + X) * 3;
      const d2 = x * x + y * y;
      const dist = Math.sqrt(d2);
      // Ring plane hit.
      const zr = -(N[0] * x + N[1] * y) / N[2];
      const rho = Math.sqrt(d2 + zr * zr);
      let ringA = 0;
      let rr = 0;
      let rg = 0;
      let rbl = 0;
      if (rho > rIn - aa && rho < rOut + aa) {
        const t = clamp01((rho - rIn) / (rOut - rIn));
        const idx = Math.min(size - 1, Math.floor(t * (size - 1)));
        ringA = alphaTable[idx] * smooth(rIn - aa, rIn + aa, rho) * smooth(rOut + aa, rOut - aa, rho);
        // Planet's shadow on the rings.
        const b = x * L[0] + y * L[1] + zr * L[2];
        let shadow = 1;
        if (b < 0) {
          const closest = Math.sqrt(Math.max(0, rho * rho - b * b));
          shadow = 0.06 + 0.94 * smooth(R * 0.985, R * 1.02, closest);
        }
        const k = prof.shade[idx] * ringLight * shadow;
        rr = ringBase[0] * k;
        rg = ringBase[1] * k;
        rbl = ringBase[2] * k;
      }
      const cov = clamp01((R - dist) / pixel + 0.5);
      let r = px[p];
      let g = px[p + 1];
      let bl = px[p + 2];
      if (cov > 0) {
        const zs = Math.sqrt(Math.max(0, R * R - d2));
        const n = [x / R, y / R, zs / R];
        const s = n[0] * N[0] + n[1] * N[1] + n[2] * N[2];
        const e = n[0] * e1[0] + n[1] * e1[1];
        const turb = P.turbulence * nb.fbm(s * 7, e * 2.5, 5) * (ice ? 0.45 : 1);
        const bandT = s * P.bands + turb * 2.2;
        const bv = ice ? 0.45 + 0.25 * Math.sin(bandT * Math.PI) + 0.3 * smooth(0.55, 0.95, Math.abs(s)) : 0.5 + 0.5 * Math.sin(bandT * Math.PI);
        const fine = 0.5 + 0.5 * nb.noise(s * 42 + 3, e * 6);
        const pv = clamp01(bv * 0.78 + fine * 0.22 + 0.12 * nb.fbm(s * 3 + 9, e + 1, 2));
        gradient(pal, pv, surf);
        const polar = 1 - 0.3 * sq(sq(s));
        surf[0] *= polar;
        surf[1] *= polar;
        surf[2] *= polar;
        shadeSphere(n, L, surf, sc);
        // Rings' shadow on the planet.
        const NLs = NL;
        if (Math.abs(NLs) > 1e-4) {
          const S = [x, y, zs];
          const t = -(S[0] * N[0] + S[1] * N[1] + S[2] * N[2]) / NLs;
          if (t > 0) {
            const hx = S[0] + t * L[0];
            const hy = S[1] + t * L[1];
            const hz = S[2] + t * L[2];
            const hr = Math.sqrt(hx * hx + hy * hy + hz * hz);
            if (hr > rIn && hr < rOut) {
              const idx = Math.min(size - 1, Math.floor(((hr - rIn) / (rOut - rIn)) * (size - 1)));
              const k = 1 - 0.8 * alphaTable[idx];
              sc[0] *= k;
              sc[1] *= k;
              sc[2] *= k;
            }
          }
        }
        let br = r;
        let bg = g;
        let bb = bl;
        if (ringA > 0 && zr <= zs && cov < 1) {
          // Silhouette pixel: the ring behind shows through the uncovered part.
          br = br * (1 - ringA) + rr * ringA;
          bg = bg * (1 - ringA) + rg * ringA;
          bb = bb * (1 - ringA) + rbl * ringA;
        }
        r = br * (1 - cov) + sc[0] * cov;
        g = bg * (1 - cov) + sc[1] * cov;
        bl = bb * (1 - cov) + sc[2] * cov;
        if (ringA > 0 && zr > zs) {
          r = r * (1 - ringA) + rr * ringA;
          g = g * (1 - ringA) + rg * ringA;
          bl = bl * (1 - ringA) + rbl * ringA;
        }
      } else if (ringA > 0) {
        r = r * (1 - ringA) + rr * ringA;
        g = g * (1 - ringA) + rg * ringA;
        bl = bl * (1 - ringA) + rbl * ringA;
      }
      // Thin atmospheric glow along the lit limb.
      if (dist > R * 0.96 && dist < R * 1.08) {
        const limbLit = clamp01((x * L[0] + y * L[1]) / dist + 0.35);
        const glow = Math.exp(-sq((dist - R) / (R * 0.022))) * 0.16 * limbLit;
        const front = ringA > 0 && zr > 0 ? 1 - ringA : 1;
        r += glow * surf[0] * front;
        g += glow * surf[1] * front;
        bl += glow * Math.min(1, surf[2] * 1.2) * front;
      }
      px[p] = r;
      px[p + 1] = g;
      px[p + 2] = bl;
    }
  }
  const mr = rng("moons");
  for (let i = 0; i < 2; i += 1) {
    const a = mr.next() * TAU;
    const d = rOut * mr.range(1.12, 1.45);
    const size = mr.range(0.01, 0.022);
    const tone = mr.range(0.55, 0.85);
    if (i >= P.moons) continue;
    const u = P.cx + Math.cos(a) * d;
    const v = P.cy + Math.sin(a) * d * 0.55;
    if (v < 0.05 || v > 0.95) continue;
    smallMoon(img, u, v, size, L, [tone, tone * 0.96, tone * 0.9]);
  }
}

// --- cratered moon -----------------------------------------------------------------------

const MOON_TINTS = { grey: [1, 0.97, 0.93], icy: [0.86, 0.94, 1.04], rusty: [1.02, 0.78, 0.6] };

function renderMoon({ img, params: P, noise, rng }) {
  verticalGradient(img, [0.008, 0.009, 0.02], [0.004, 0.004, 0.011]);
  scatterStars(img, rng("bg-stars"), 2000, 0.8);
  const { w, h, px } = img;
  const L = normalize3([P.lightSide * Math.sin(P.phaseAngle), -0.12, Math.cos(P.phaseAngle)]);
  if (P.planet) {
    // A large planet in the background corner, lit from the same direction.
    const nb = noise("planet");
    const pr = 0.62;
    const pcx = P.lightSide > 0 ? -0.2 : w / h + 0.2;
    const pcy = 1.18;
    const out = [0, 0, 0];
    const colour = [0, 0, 0];
    const pal = PLANET_PALETTES.ice;
    for (let y = Math.floor((pcy - pr) * h); y < h; y += 1) {
      if (y < 0) continue;
      for (let x = 0; x < w; x += 1) {
        const dx = ((x + 0.5) / h - pcx) / pr;
        const dy = ((y + 0.5) / h - pcy) / pr;
        const d = Math.sqrt(dx * dx + dy * dy);
        const cov = clamp01((1 - d) * pr * h + 0.5);
        if (d > 1.06) continue;
        const p = (y * w + x) * 3;
        if (cov > 0) {
          const nz = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy));
          gradient(pal, clamp01(0.5 + 0.5 * Math.sin(dy * 9 + 1.5 * nb.fbm(dx * 3, dy * 6, 4))), colour);
          shadeSphere([dx, dy, nz], L, colour, out);
          px[p] = px[p] * (1 - cov) + out[0] * cov;
          px[p + 1] = px[p + 1] * (1 - cov) + out[1] * cov;
          px[p + 2] = px[p + 2] * (1 - cov) + out[2] * cov;
        }
        const limbLit = clamp01(dx * L[0] + dy * L[1] + 0.3);
        const glow = Math.exp(-sq((d - 1) / 0.018)) * 0.22 * limbLit;
        px[p] += glow * 0.35;
        px[p + 1] += glow * 0.6;
        px[p + 2] += glow;
      }
    }
  }
  const R = P.radius * h;
  const cx = P.cx * h;
  const cy = P.cy * h;
  const x0 = Math.floor(cx - R) - 2;
  const y0 = Math.floor(cy - R) - 2;
  const bw = Math.ceil(2 * R) + 5;
  const H = new Float32Array(bw * bw);
  const A = new Float32Array(bw * bw);
  const ns = noise("surface");
  const nm = noise("maria");
  for (let j = 0; j < bw; j += 1) {
    for (let i = 0; i < bw; i += 1) {
      const dx = (x0 + i + 0.5 - cx) / R;
      const dy = (y0 + j + 0.5 - cy) / R;
      if (dx * dx + dy * dy > 1.1) continue;
      const maria = smooth(0.05, 0.4, nm.fbm(dx * 1.3 + 5, dy * 1.3, 4)) * P.maria;
      const k = j * bw + i;
      A[k] = (0.66 - 0.36 * maria) * (0.9 + 0.12 * ns.fbm(dx * 10, dy * 10, 4));
      H[k] = 0.006 * ns.fbm(dx * 24, dy * 24, 4) + 0.004 * ns.ridged(dx * 8, dy * 8, 3) - 0.004 * maria;
    }
  }
  const cr = rng("craters");
  for (let c = 0; c < P.craters; c += 1) {
    const z = 0.06 + 0.94 * cr.next();
    const phi = cr.next() * TAU;
    const u = cr.next();
    const fresh = cr.next() < 0.14;
    const survive = cr.next();
    const sinT = Math.sqrt(1 - z * z);
    const ex = Math.cos(phi);
    const ey = Math.sin(phi);
    const ccx = cx + sinT * ex * R;
    const ccy = cy + sinT * ey * R;
    const rc = 0.006 + 0.17 * u * u * u * u * u * u;
    // The smooth lava plains (maria) are younger and carry fewer craters.
    if (P.maria > 0 && survive < 0.75 && smooth(0.05, 0.4, nm.fbm(sinT * ex * 1.3 + 5, sinT * ey * 1.3, 4)) * P.maria > 0.3) continue;
    const depth = rc * 0.26;
    const rim = rc * 0.06;
    const reach = (fresh ? 2.6 : 1.9) * rc * R;
    const ia = Math.max(0, Math.floor(ccx - reach - x0));
    const ib = Math.min(bw - 1, Math.ceil(ccx + reach - x0));
    const ja = Math.max(0, Math.floor(ccy - reach - y0));
    const jb = Math.min(bw - 1, Math.ceil(ccy + reach - y0));
    for (let j = ja; j <= jb; j += 1) {
      for (let i = ia; i <= ib; i += 1) {
        const qx = (x0 + i + 0.5 - ccx) / R;
        const qy = (y0 + j + 0.5 - ccy) / R;
        const ar = (qx * ex + qy * ey) / z;
        const at = -qx * ey + qy * ex;
        const d = Math.sqrt(ar * ar + at * at) / rc;
        if (d > (fresh ? 2.6 : 1.9)) continue;
        let hgt = d < 1 ? Math.max(depth * (d * d - 1), -depth * 0.78) : 0;
        hgt += rim * Math.exp(-sq(d - 1) / 0.06) + (d > 1 ? rim * 0.6 * Math.exp(-(d - 1) * 1.8) : 0);
        if (rc > 0.07 && d < 0.3) hgt += depth * 0.4 * Math.exp(-sq(d / 0.12));
        const k = j * bw + i;
        // A new crater mostly erases the older relief inside it.
        H[k] = H[k] * (1 - 0.7 * smooth(1.15, 0.85, d)) + hgt;
        if (fresh) A[k] *= 1 + 0.22 * Math.exp(-sq(d - 1.05) / 0.25) + (d < 1 ? 0.08 : 0);
      }
    }
  }
  const tint = MOON_TINTS[P.tint];
  for (let j = 1; j < bw - 1; j += 1) {
    const Y = y0 + j;
    if (Y < 0 || Y >= h) continue;
    for (let i = 1; i < bw - 1; i += 1) {
      const X = x0 + i;
      if (X < 0 || X >= w) continue;
      const dx = (X + 0.5 - cx) / R;
      const dy = (Y + 0.5 - cy) / R;
      const r2 = dx * dx + dy * dy;
      const dist = Math.sqrt(r2);
      const cov = clamp01((1 - dist) * R + 0.5);
      if (cov <= 0) continue;
      const k = j * bw + i;
      const nz = Math.sqrt(Math.max(0.0005, 1 - r2));
      const gx = ((H[k + 1] - H[k - 1]) * R) / 2;
      const gy = ((H[k + bw] - H[k - bw]) * R) / 2;
      const n = normalize3([dx - gx * nz, dy - gy * nz, nz]);
      const mu0 = n[0] * L[0] + n[1] * L[1] + n[2] * L[2];
      const albedo = A[k] || 0.6;
      let I = 0.008 * albedo;
      if (mu0 > 0) I += albedo * (0.3 * ((2 * mu0) / (mu0 + nz + 0.05)) + 0.75 * mu0) * 0.85;
      const p = (Y * w + X) * 3;
      px[p] = px[p] * (1 - cov) + I * tint[0] * cov;
      px[p + 1] = px[p + 1] * (1 - cov) + I * tint[1] * cov;
      px[p + 2] = px[p + 2] * (1 - cov) + I * tint[2] * cov;
    }
  }
}

// --- comet -------------------------------------------------------------------------------

function renderComet({ img, params: P, noise, rng }) {
  verticalGradient(img, [0.01, 0.013, 0.03], [0.005, 0.006, 0.015]);
  scatterStars(img, rng("bg-stars"), 3000, 0.9);
  const aspect = img.w / img.h;
  const c = Math.cos(P.tailAngle);
  const s = Math.sin(P.tailAngle);
  const hx = aspect / 2 - c * 0.55;
  const hy = 0.5 - s * 0.34;
  const n = noise("tail");
  const sunX = hx - c * 1.4;
  const sunY = hy - s * 1.4;
  const coma = P.comaGreen ? [0.45, 1, 0.68] : [0.9, 0.95, 1];
  const grid = sampleGrid(img, 2, 3, (u, v, out) => {
    const dx = u - hx;
    const dy = v - hy;
    const a = dx * c + dy * s;
    const p = -dx * s + dy * c;
    const r2 = dx * dx + dy * dy;
    const head = Math.exp(-r2 / (2 * 0.016 * 0.016)) * 0.9 + Math.exp(-Math.sqrt(r2) / 0.055) * 0.22;
    let ion = 0;
    let dust = 0;
    if (a > 0) {
      const wi = 0.004 + 0.022 * a;
      const streamers = 0.45 + 0.9 * Math.max(0, n.fbm(a * 2.5, (p / wi) * 0.7 + 3, 4));
      ion = Math.exp(-sq(p / wi)) * Math.exp(-a / (P.length * 0.7)) * streamers * P.ion * 0.55;
      const pc = p - P.curve * a * a;
      const wd = 0.012 + 0.13 * a;
      const striae = 0.72 + 0.4 * n.fbm(a * 5 + (pc / wd) * 0.4, (pc / wd) * 1.6, 4);
      dust = Math.exp(-sq(pc / wd)) * Math.exp(-a / (P.length * 0.5)) * smooth(0, 0.04, a) * striae * P.dust * 1.05;
    } else {
      dust = Math.exp(a / 0.025) * Math.exp(-sq(p / 0.03)) * 0.25;
    }
    const glare = Math.exp(-Math.hypot(u - sunX, v - sunY) / 0.45) * 0.4;
    out[0] = head * coma[0] + ion * 0.32 + dust * 1 + glare * 1;
    out[1] = head * coma[1] + ion * 0.55 + dust * 0.9 + glare * 0.78;
    out[2] = head * coma[2] + ion * 1.05 + dust * 0.74 + glare * 0.5;
  });
  applyGrid(img, grid, 0, ADD);
  addStar(img, hx * img.h, hy * img.h, 2.4, 1.3, [1, 0.97, 0.9], { plain: true });
  scatterStars(img, rng("fg-stars"), 200, 1.1);
}

// --- aurora ------------------------------------------------------------------------------

function auroraCurtains(rng, P) {
  const list = [];
  for (let i = 0; i < 3; i += 1) {
    list.push({
      base: P.horizon - rng.range(0.1, 0.32),
      amp: rng.range(0.08, 0.18),
      freq: rng.range(0.6, 1.6),
      arc: rng.range(0.08, 0.3),
      uc: rng.range(0.3, 0.7),
      spread: rng.range(0.45, 0.9),
      height: rng.range(0.2, 0.4),
      bright: rng.range(0.75, 1.15),
      off: rng.range(0, 40),
    });
  }
  return list.slice(0, P.curtains);
}

/**
 * Per-column profile of each curtain (lower edge, brightness), sampled once
 * so the per-pixel work stays small. Folds where the curtain turns towards
 * the viewer look brighter, as in real aurora photographs.
 */
function curtainProfiles(curtains, n, aspect, samples) {
  return curtains.map((c) => {
    const base = new Float32Array(samples);
    const bright = new Float32Array(samples);
    for (let i = 0; i < samples; i += 1) {
      const u = (i / (samples - 1)) * aspect;
      base[i] = c.base + c.amp * n.fbm(u * c.freq + c.off, c.off * 0.3, 4) + c.arc * sq(u / aspect - c.uc);
    }
    for (let i = 0; i < samples; i += 1) {
      const u = (i / (samples - 1)) * aspect;
      const j = Math.min(samples - 1, i + 1);
      const k = Math.max(0, i - 1);
      const slope = Math.abs(base[j] - base[k]) / (((j - k) / (samples - 1)) * aspect);
      const along = smooth(-0.3, 0.5, n.fbm(u * 1.3 + c.off * 2, 7.7 + c.off, 3));
      const span = Math.exp(-sq((u / aspect - c.uc) / c.spread));
      bright[i] = (0.1 + 0.9 * along) * span * (1 + Math.min(2, slope * 2.5)) * c.bright;
    }
    return { c, base, bright };
  });
}

function renderAuroraOrbit({ img, params: P, noise, rng }) {
  verticalGradient(img, [0.004, 0.005, 0.012], [0.006, 0.008, 0.02]);
  scatterStars(img, rng("bg-stars"), 2600, 0.9);
  const { w, h, px } = img;
  const aspect = w / h;
  const or = rng("orbit");
  const Rp = or.range(1.7, 2.3);
  const pcx = aspect / 2 + or.range(-0.35, 0.35);
  const limb = or.range(0.6, 0.72);
  const pcy = limb + Rp;
  const nc = noise("clouds");
  for (let y = Math.max(0, Math.floor((limb - 0.01) * h)); y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const dx = (x + 0.5) / h - pcx;
      const dy = (y + 0.5) / h - pcy;
      const d = Math.sqrt(dx * dx + dy * dy);
      const cov = clamp01((Rp - d) * h + 0.5);
      if (cov <= 0) continue;
      const depth = clamp01((Rp - d) / 0.4);
      const cloud = 0.008 * smooth(-0.1, 0.6, nc.fbm(dx * 9, (dy / (0.15 + depth)) * 3, 5));
      const p = (y * w + x) * 3;
      px[p] = px[p] * (1 - cov) + (0.006 + cloud) * cov;
      px[p + 1] = px[p + 1] * (1 - cov) + (0.009 + cloud) * cov;
      px[p + 2] = px[p + 2] * (1 - cov) + (0.018 + cloud * 1.3) * cov;
    }
  }
  // City lights: warm points in clusters, avoiding the limb.
  const lr = rng("lights");
  const nl = noise("lights");
  for (let i = 0; i < 900; i += 1) {
    const u = lr.next() * aspect;
    const v = limb + 0.03 + lr.next() * (1 - limb);
    const keep = lr.next();
    const l = lr.next();
    const dx = u - pcx;
    const dy = v - pcy;
    if (Math.sqrt(dx * dx + dy * dy) > Rp - 0.02) continue;
    if (keep > smooth(0.1, 0.55, nl.fbm(u * 6, v * 14, 3))) continue;
    addStar(img, u * h, v * h, 0.08 + 0.3 * l * l, 0.5, kelvinToRgb(2400 + 600 * l), { plain: true });
  }
  const n = noise("aurora");
  const nr = noise("rays");
  const a0 = or.range(0.01, 0.018);
  const height = or.range(0.08, 0.14);
  const grid = sampleGrid(img, 2, 3, (u, v, out) => {
    const dx = u - pcx;
    const dy = v - pcy;
    const d = Math.sqrt(dx * dx + dy * dy);
    const alt = d - Rp;
    const ang = Math.atan2(dx, -dy);
    const air = Math.exp(-sq((alt - 0.006) / 0.0035)) * 0.3;
    const blue = Math.exp(-sq(alt / 0.005)) * 0.12;
    out[0] = air * 0.55 + blue * 0.2;
    out[1] = air * 0.85 + blue * 0.45;
    out[2] = air * 0.3 + blue;
    if (alt < -0.05 || alt > a0 + height * 2) return;
    const along = smooth(-0.25, 0.5, n.fbm(ang * 6 + 3, 1.1, 3));
    const rays = 0.35 + 0.65 * sq(0.5 + 0.5 * nr.noise(ang * 260, alt * 22));
    const t = (alt - a0) / height;
    let green = alt >= a0 ? Math.exp(-t * 2.4) * smooth(0, 0.004, alt - a0) : Math.exp((alt - a0) / 0.012) * 0.22;
    green *= along * rays;
    const red = Math.exp(-sq((t - 1) / 0.5)) * 0.42 * P.red * along * rays;
    out[0] += green * 0.18 + red * 0.95;
    out[1] += green * 1 + red * 0.18;
    out[2] += green * 0.42 + red * 0.34;
  });
  applyGrid(img, grid, 0, ADD);
}

function renderAurora(env) {
  const { img, params: P, noise, rng } = env;
  if (P.variant === "orbit") return renderAuroraOrbit(env);
  const { w, h, px } = img;
  verticalGradient(img, [0.004, 0.007, 0.022], [0.012, 0.03, 0.06]);
  scatterStars(img, rng("bg-stars"), 2600, 0.85, { maxV: P.horizon + 0.02 });
  const samples = 1024;
  const aspect = w / h;
  const profiles = curtainProfiles(auroraCurtains(rng("curtains"), P), noise("aurora"), aspect, samples);
  const nr = noise("rays");
  const grid = sampleGrid(img, 2, 3, (u, v, out) => {
    if (v > P.horizon + 0.03) return;
    const idx = Math.min(samples - 1, Math.max(0, Math.round((u / aspect) * (samples - 1))));
    for (const { c, base, bright } of profiles) {
      const up = base[idx] - v;
      if (up < -0.012) continue;
      const edge = smooth(-0.004, 0.01, up);
      const t = up / c.height;
      const ray = 0.3 + 0.7 * sq(0.5 + 0.5 * nr.fbm(u * 40 + c.off * 13, v * 1.2 + c.off, 2));
      const shimmer = 0.8 + 0.2 * nr.noise(u * 150 + c.off, v * 3);
      const I = bright[idx] * ray * shimmer;
      const green = Math.exp(-Math.max(0, t) * 2.2) * edge * I * 1.25;
      const red = Math.exp(-sq((t - 1.1) / 0.5)) * 0.4 * P.red * smooth(0, 0.25, t) * I;
      const purple = Math.exp(-sq(up / 0.007)) * 0.45 * P.purple * I;
      out[0] += green * 0.17 + red * 0.95 + purple * 0.55;
      out[1] += green * 0.95 + red * 0.16 + purple * 0.22;
      out[2] += green * 0.4 + red * 0.32 + purple * 0.95;
    }
    // Air near the horizon lit by the aurora.
    const wash = Math.exp(-Math.max(0, P.horizon - v) / 0.09) * 0.05;
    out[0] += wash * 0.25;
    out[1] += wash * 0.75;
    out[2] += wash * 0.65;
  });
  applyGrid(img, grid, 0, ADD);

  // Mountains (far and near ranges) and trees, as silhouettes per column.
  const nm = noise("mountains");
  const tr = rng("trees");
  const trees = [];
  if (P.trees) {
    const count = tr.int(18, 40);
    const start = tr.next() * (w / h);
    for (let i = 0; i < count; i += 1) {
      trees.push({ x: start + tr.gauss() * 0.35, height: tr.range(0.03, 0.09), half: 0 });
      trees[i].half = trees[i].height * tr.range(0.16, 0.24);
    }
  }
  const lake = P.variant === "lake";
  const water = P.horizon + 0.03;
  for (let x = 0; x < w; x += 1) {
    const u = (x + 0.5) / h;
    const far = P.horizon - 0.01 - P.ridge * 0.7 * nm.ridged(u * 2.4 + 10, 0.5, 5) - 0.01 * nm.fbm(u * 14, 3.5, 3);
    let near = P.horizon + 0.035 - P.ridge * 0.8 * nm.ridged(u * 1.1 + 20, 1.5, 5) - 0.012 * nm.fbm(u * 10, 5.5, 3);
    for (const t of trees) {
      const dx = Math.abs(u - t.x);
      if (dx > t.half) continue;
      const k = 1 - dx / t.half;
      const tierJag = 0.85 + 0.15 * Math.abs(Math.sin((k * t.height) / 0.006));
      near = Math.min(near, P.horizon + 0.035 - t.height * k * tierJag);
    }
    const bottom = lake ? water : 1.01;
    for (let y = Math.max(0, Math.floor(far * h)); y < Math.min(h, Math.ceil(bottom * h)); y += 1) {
      const v = (y + 0.5) / h;
      const p = (y * w + x) * 3;
      const covFar = clamp01((v - far) * h + 0.5);
      const covNear = clamp01((v - near) * h + 0.5);
      if (covFar > 0) {
        const haze = 0.5 + 0.5 * smooth(far + 0.12, far, v);
        px[p] = px[p] * (1 - covFar) + 0.012 * haze * covFar;
        px[p + 1] = px[p + 1] * (1 - covFar) + 0.022 * haze * covFar;
        px[p + 2] = px[p + 2] * (1 - covFar) + 0.04 * haze * covFar;
      }
      if (covNear > 0) {
        px[p] = px[p] * (1 - covNear) + 0.003 * covNear;
        px[p + 1] = px[p + 1] * (1 - covNear) + 0.005 * covNear;
        px[p + 2] = px[p + 2] * (1 - covNear) + 0.01 * covNear;
      }
    }
  }
  if (lake) {
    const nw = noise("water");
    const wy = Math.floor(water * h);
    for (let y = wy; y < h; y += 1) {
      const v = (y + 0.5) / h;
      const fade = 0.62 - 0.25 * smooth(water, 1, v);
      for (let x = 0; x < w; x += 1) {
        const u = (x + 0.5) / h;
        const ripple = nw.noise(u * 6, v * 90) * 0.004 + nw.noise(u * 30, v * 200) * 0.0015;
        const sx = Math.min(w - 1, Math.max(0, Math.round((u + ripple) * h - 0.5)));
        const sy = Math.max(0, Math.min(wy - 1, 2 * wy - y - 1));
        const sp = (sy * w + sx) * 3;
        const p = (y * w + x) * 3;
        px[p] = px[sp] * fade * 0.85;
        px[p + 1] = px[sp + 1] * fade * 0.95;
        px[p + 2] = px[sp + 2] * fade * 1.05;
      }
    }
    // Dark rocky shore in the foreground.
    const shore = noise("shore");
    for (let x = 0; x < w; x += 1) {
      const u = (x + 0.5) / h;
      const top = 0.93 - 0.05 * smooth(-0.2, 0.7, shore.fbm(u * 3, 0.5, 4));
      for (let y = Math.max(0, Math.floor(top * h)); y < h; y += 1) {
        const cov = clamp01(((y + 0.5) / h - top) * h + 0.5);
        const p = (y * w + x) * 3;
        px[p] = px[p] * (1 - cov) + 0.002 * cov;
        px[p + 1] = px[p + 1] * (1 - cov) + 0.003 * cov;
        px[p + 2] = px[p + 2] * (1 - cov) + 0.006 * cov;
      }
    }
  }
}

// --- output ------------------------------------------------------------------------------

function softclip(v) {
  if (v <= 0) return 0;
  if (v < 0.8) return v;
  return 0.8 + 0.2 * (1 - Math.exp(-(v - 0.8) / 0.2));
}

/** Tone-map to 8-bit RGBA with a tiny deterministic dither against banding. */
function finish(img) {
  const { w, h, px } = img;
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0, p = 0, o = 0; i < w * h; i += 1, p += 3, o += 4) {
    let z = Math.imul(i ^ 0x5bd1e995, 0x27d4eb2d);
    z ^= z >>> 15;
    z = Math.imul(z, 0x85ebca6b);
    z ^= z >>> 13;
    const d = (z >>> 0) / 4294967296 - 0.5;
    out[o] = Math.floor(softclip(px[p]) * 255 + 0.5 + d);
    out[o + 1] = Math.floor(softclip(px[p + 1]) * 255 + 0.5 + d);
    out[o + 2] = Math.floor(softclip(px[p + 2]) * 255 + 0.5 + d);
    out[o + 3] = 255;
  }
  return out;
}

const SCENES = {
  nebula: renderNebula,
  spiral: renderSpiral,
  elliptical: renderElliptical,
  starfield: renderStarfield,
  ringed: renderRinged,
  moon: renderMoon,
  comet: renderComet,
  aurora: renderAurora,
};

export function validateRequest(kind, seed, width, height) {
  if (!isKind(kind)) return "unknown kind";
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return "invalid seed";
  for (const v of [width, height]) {
    if (!Number.isInteger(v) || v < 16 || v > MAX_EDGE) return "invalid size";
  }
  return null;
}

/** Render one picture. Returns RGBA bytes (alpha is always 255). */
export function renderScene(kind, seed, width, height) {
  const error = validateRequest(kind, seed, width, height);
  if (error) throw new RangeError(error);
  const img = createImage(width, height);
  const env = {
    img,
    params: sceneParams(kind, seed),
    noise: (salt) => createNoise2D(deriveSeed(seed, "noise", salt)),
    rng: (salt) => createRng(deriveSeed(seed, "rng", salt)),
  };
  SCENES[kind](env);
  return finish(img);
}

/** FNV-1a checksum over bytes: a compact fingerprint for tests and the page. */
export function checksum(bytes) {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 1) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
