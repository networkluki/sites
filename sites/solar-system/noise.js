// Seeded pseudo-random numbers and 3D value noise for the procedural textures and
// particle belts. Deterministic and pure.

/** mulberry32: a small, fast seeded PRNG returning numbers in [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hash a string to a 32-bit seed. */
export function seedFrom(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 3D value noise in [0, 1], smooth, seeded. */
export function createNoise3(seed = 1) {
  const rand = mulberry32(seed);
  const size = 256;
  const values = new Float32Array(size);
  for (let i = 0; i < size; i += 1) values[i] = rand();
  const perm = new Uint8Array(size * 2);
  const p = Array.from({ length: size }, (_, i) => i);
  for (let i = size - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < size * 2; i += 1) perm[i] = p[i & 255];
  const lattice = (x, y, z) => values[perm[perm[perm[x & 255] + (y & 255)] + (z & 255)]];
  const fade = (t) => t * t * (3 - 2 * t);
  return function noise(x, y, z) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const xf = fade(x - xi);
    const yf = fade(y - yi);
    const zf = fade(z - zi);
    const c000 = lattice(xi, yi, zi);
    const c100 = lattice(xi + 1, yi, zi);
    const c010 = lattice(xi, yi + 1, zi);
    const c110 = lattice(xi + 1, yi + 1, zi);
    const c001 = lattice(xi, yi, zi + 1);
    const c101 = lattice(xi + 1, yi, zi + 1);
    const c011 = lattice(xi, yi + 1, zi + 1);
    const c111 = lattice(xi + 1, yi + 1, zi + 1);
    const x00 = c000 + (c100 - c000) * xf;
    const x10 = c010 + (c110 - c010) * xf;
    const x01 = c001 + (c101 - c001) * xf;
    const x11 = c011 + (c111 - c011) * xf;
    const y0 = x00 + (x10 - x00) * yf;
    const y1 = x01 + (x11 - x01) * yf;
    return y0 + (y1 - y0) * zf;
  };
}

/** Fractal sum of octaves, normalised to [0, 1]. Each octave is rotated so the
 *  lattice of the value noise does not line up into visible squares. */
export function fbm(noise, x, y, z, octaves = 4, lacunarity = 2, gain = 0.5) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let px = x;
  let py = y;
  let pz = z;
  for (let i = 0; i < octaves; i += 1) {
    sum += amp * noise(px, py, pz);
    norm += amp;
    amp *= gain;
    // Rotate (a fixed orthonormal matrix), scale and shift for the next octave.
    const nx = 0.8 * py + 0.6 * pz;
    const ny = -0.8 * px + 0.36 * py - 0.48 * pz;
    const nz = -0.6 * px - 0.48 * py + 0.64 * pz;
    px = nx * lacunarity + 17.3;
    py = ny * lacunarity + 5.1;
    pz = nz * lacunarity + 11.7;
  }
  return sum / norm;
}
