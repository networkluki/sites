// Seeded 2D gradient noise (Perlin style) and fractal sums. Pure module.
import { createRng } from "./rng.js";

/**
 * Create a noise source. The same seed always gives the same field, on any
 * thread, because only integer maths and basic arithmetic are used.
 */
export function createNoise2D(seed) {
  const rng = createRng(seed);
  const perm = new Uint8Array(512);
  const order = rng.shuffle(Array.from({ length: 256 }, (_, i) => i));
  for (let i = 0; i < 512; i += 1) perm[i] = order[i & 255];
  const gx = new Float64Array(256);
  const gy = new Float64Array(256);
  for (let i = 0; i < 256; i += 1) {
    const angle = rng.next() * Math.PI * 2;
    gx[i] = Math.cos(angle);
    gy[i] = Math.sin(angle);
  }

  /** Gradient noise in roughly [-1, 1]. */
  function noise(x, y) {
    const xf = Math.floor(x);
    const yf = Math.floor(y);
    const X = xf & 255;
    const Y = yf & 255;
    const fx = x - xf;
    const fy = y - yf;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = perm[X] + Y;
    const b = perm[X + 1] + Y;
    const aa = perm[a];
    const ab = perm[a + 1];
    const ba = perm[b];
    const bb = perm[b + 1];
    const n00 = gx[aa] * fx + gy[aa] * fy;
    const n10 = gx[ba] * (fx - 1) + gy[ba] * fy;
    const n01 = gx[ab] * fx + gy[ab] * (fy - 1);
    const n11 = gx[bb] * (fx - 1) + gy[bb] * (fy - 1);
    const x1 = n00 + u * (n10 - n00);
    const x2 = n01 + u * (n11 - n01);
    return (x1 + v * (x2 - x1)) * 1.4142;
  }

  /** Fractal Brownian motion: octaves of noise, normalised to about [-1, 1]. */
  function fbm(x, y, octaves = 5, lacunarity = 2, gain = 0.5) {
    let sum = 0;
    let amp = 1;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i += 1) {
      sum += amp * noise(x * freq + i * 19.19, y * freq - i * 7.73);
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm;
  }

  /** Ridged multifractal: sharp crests, in [0, 1]. */
  function ridged(x, y, octaves = 5, lacunarity = 2, gain = 0.5) {
    let sum = 0;
    let amp = 1;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i += 1) {
      const n = 1 - Math.abs(noise(x * freq + i * 31.7, y * freq + i * 11.3));
      sum += amp * n * n;
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm;
  }

  return { noise, fbm, ridged };
}
