// Procedural textures, drawn in code. Pure: returns RGB byte arrays, no DOM.
// Every texture tiles seamlessly because all noise used here is periodic.

import { hashInts, mulberry32 } from "./rng.js";

export const TEX = 64;
const SIZE = TEX * TEX;

function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

// Periodic value noise: `period` lattice cells across the texture, wraps at the edges.
function periodicNoise(seed, period) {
  const rand = mulberry32(seed);
  const grid = Float32Array.from({ length: period * period }, () => rand());
  const cell = TEX / period;
  return (x, y) => {
    const gx = x / cell;
    const gy = y / cell;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const fx = smooth(gx - ix);
    const fy = smooth(gy - iy);
    const x0 = ((ix % period) + period) % period;
    const y0 = ((iy % period) + period) % period;
    const x1 = (x0 + 1) % period;
    const y1 = (y0 + 1) % period;
    const a = grid[y0 * period + x0];
    const b = grid[y0 * period + x1];
    const c = grid[y1 * period + x0];
    const d = grid[y1 * period + x1];
    return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
  };
}

// Per-pixel grain in [-1, 1].
function grain(seed, x, y) {
  return (hashInts(seed, x, y) / 4294967296) * 2 - 1;
}

const WALL_NOISE = periodicNoise(11, 4);
const STAIN_NOISE = periodicNoise(31, 8);
const MOULD_NOISE = periodicNoise(41, 16);
const CARPET_LOW = periodicNoise(51, 4);
const CARPET_MID = periodicNoise(52, 16);
const CEILING_NOISE = periodicNoise(63, 4);

function makeTexture(fn) {
  const data = new Uint8Array(SIZE * 3);
  for (let y = 0; y < TEX; y += 1) {
    for (let x = 0; x < TEX; x += 1) {
      const [r, g, b] = fn(x, y);
      const o = (y * TEX + x) * 3;
      data[o] = clamp255(Math.round(r));
      data[o + 1] = clamp255(Math.round(g));
      data[o + 2] = clamp255(Math.round(b));
    }
  }
  return data;
}

// Yellowed wallpaper: thin vertical stripes, a small diamond motif, paper grain,
// a faint shadow under the ceiling and a brown baseboard.
function wallpaper(x, y, variant) {
  let r = 196;
  let g = 180;
  let b = 104;
  let shade = 1 - 0.1 * (y / TEX);
  const sx = x % 16;
  if (sx === 0) shade *= 0.86;
  else if (sx === 1 || sx === 15) shade *= 0.95;
  else if (sx === 7 || sx === 9) shade *= 1.03;
  const dx = Math.abs(sx - 8);
  const dy = Math.abs((y % 16) - 8);
  const diamond = dx + dy;
  if (diamond === 3 || (diamond === 0 && sx === 8)) shade *= 0.91;
  shade *= 0.96 + 0.08 * WALL_NOISE(x, y);
  shade *= 1 + 0.035 * grain(21, x, y);
  if (y < 2) shade *= 0.8 + 0.1 * y;

  if (variant === 1) {
    // Water stain dripping from the top, fading out towards the left/right edges.
    const edge = Math.sin((Math.PI * x) / TEX);
    const reach = (26 + 18 * STAIN_NOISE(x, 0)) * edge;
    const depth = y - 2;
    if (depth < reach) {
      const t = depth / Math.max(1, reach);
      const strength = edge * (0.55 + 0.45 * t);
      r *= 1 - 0.22 * strength;
      g *= 1 - 0.27 * strength;
      b *= 1 - 0.38 * strength;
      if (reach - depth < 2.2) shade *= 0.85; // tide line
    }
  } else if (variant === 2) {
    // Dark speckles of mould, mostly near the floor.
    const mould = MOULD_NOISE(x, y);
    const low = Math.max(0, (y - 30) / 34);
    if (mould + low * 0.45 > 0.92) shade *= 0.62;
    else if (mould + low * 0.45 > 0.82) shade *= 0.82;
    shade *= 1 - 0.12 * low;
  }

  if (y >= TEX - 6) {
    // Baseboard.
    const top = y === TEX - 6;
    const v = top ? 1.25 : 1 - 0.03 * (y - (TEX - 6));
    return [120 * v * (1 + 0.04 * grain(22, x, y)), 98 * v, 60 * v];
  }
  return [r * shade, g * shade, b * shade];
}

// Matted carpet in a mustard brown with fibre grain and soft blotches.
function carpet(x, y) {
  const low = CARPET_LOW(x, y);
  const mid = CARPET_MID(x, y);
  const fibre = grain(53, x, y);
  const shade = 0.86 + 0.12 * low + 0.08 * mid + 0.09 * fibre;
  return [152 * shade, 128 * shade, 70 * shade];
}

// Off-white acoustic ceiling tile with a grey grid edge and speckles.
function ceilingTile(x, y) {
  let shade = 1 + 0.025 * grain(61, x, y);
  const holes = hashInts(62, x, y) % 100;
  if (holes < 3) shade *= 0.86;
  shade *= 0.95 + 0.06 * CEILING_NOISE(x, y);
  if (x < 2 || y < 2) return [168 * shade, 164 * shade, 140 * shade];
  return [214 * shade, 208 * shade, 180 * shade];
}

// Fluorescent panel: metal frame around a diffuser with faint prism lines.
function panelPixel(x, y) {
  const frame = x < 7 || y < 7 || x > TEX - 8 || y > TEX - 8;
  if (frame) {
    const edge = x < 2 || y < 2;
    const shade = edge ? 0.78 : 1;
    return { rgb: [196 * shade, 194 * shade, 182 * shade], emissive: 0 };
  }
  let shade = 1;
  if (y % 3 === 0) shade *= 0.95;
  // Two tubes glowing through the diffuser.
  const tube = Math.min(Math.abs(y - 24), Math.abs(y - 40));
  shade *= 0.9 + 0.1 * Math.max(0, 1 - tube / 7);
  return { rgb: [255 * shade, 250 * shade, 226 * shade], emissive: 1 };
}

export function createTextures() {
  const walls = [0, 1, 2].map((variant) => makeTexture((x, y) => wallpaper(x, y, variant)));
  const panelMask = new Uint8Array(SIZE);
  const panel = makeTexture((x, y) => {
    const p = panelPixel(x, y);
    panelMask[y * TEX + x] = p.emissive;
    return p.rgb;
  });
  return {
    walls,
    carpet: makeTexture(carpet),
    ceiling: makeTexture(ceilingTile),
    panel,
    panelMask,
  };
}
