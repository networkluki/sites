// Procedural world generation for "Digital world 3D".
// Pure module: no DOM, no WebGL. Everything is derived from a 32-bit seed, so
// the same seed always produces the same world.

export const DEFAULT_SEED = 20261212;
export const WORLD_SIZE = 320; // metres, square, centred on the origin
export const CELL = 12; // block grid used to place towers
export const SPAWN_CLEAR_RADIUS = 16; // empty plaza around the spawn point
export const AVENUE_EVERY = 5; // every n-th row/column of blocks stays empty

/** mulberry32: small, fast, deterministic PRNG returning floats in [0, 1). */
export function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Parse a seed from untrusted text (URL hash). Returns null when invalid. */
export function parseSeed(text) {
  if (typeof text !== "string" || !/^\d{1,10}$/.test(text)) return null;
  const value = Number(text);
  return Number.isSafeInteger(value) && value <= 0xffffffff ? value : null;
}

const HUES = [
  [0.1, 0.95, 1.0], // cyan
  [0.95, 0.25, 0.85], // magenta
  [0.55, 0.4, 1.0], // violet
  [0.2, 1.0, 0.65], // mint
  [1.0, 0.7, 0.2], // amber (rare accent)
];

function pickHue(rng) {
  const r = rng();
  if (r < 0.34) return HUES[0];
  if (r < 0.62) return HUES[1];
  if (r < 0.84) return HUES[2];
  if (r < 0.95) return HUES[3];
  return HUES[4];
}

function overlaps(a, b, gap) {
  return Math.abs(a.x - b.x) < a.hw + b.hw + gap && Math.abs(a.z - b.z) < a.hd + b.hd + gap;
}

/**
 * Generate the world.
 * Towers are axis-aligned boxes: centre (x, z), half extents (hw, hd), height h.
 * Returns plain data only, so it can be unit-tested and rendered separately.
 */
export function generateWorld(seed = DEFAULT_SEED, options = {}) {
  const size = options.size ?? WORLD_SIZE;
  const half = size / 2;
  const rng = createRng(seed);
  const towers = [];
  const cells = Math.floor(size / CELL);
  const margin = 6;

  for (let i = 0; i < cells; i += 1) {
    for (let j = 0; j < cells; j += 1) {
      const gi = i - Math.floor(cells / 2);
      const gj = j - Math.floor(cells / 2);
      // Consume random numbers in a fixed order, whatever we decide below.
      const rPlace = rng();
      const rW = rng();
      const rD = rng();
      const rJx = rng();
      const rJz = rng();
      const rH = rng();
      const rTall = rng();
      if (gi % AVENUE_EVERY === 0 || gj % AVENUE_EVERY === 0) continue;
      if (rPlace > 0.62) continue;
      const hw = 1.2 + rW * 2.6;
      const hd = 1.2 + rD * 2.6;
      const cx = gi * CELL + CELL / 2;
      const cz = gj * CELL + CELL / 2;
      const slackX = CELL / 2 - hw - 0.8;
      const slackZ = CELL / 2 - hd - 0.8;
      const x = cx + (rJx * 2 - 1) * Math.max(0, slackX);
      const z = cz + (rJz * 2 - 1) * Math.max(0, slackZ);
      if (Math.abs(x) + hw > half - margin || Math.abs(z) + hd > half - margin) continue;
      if (Math.hypot(x, z) < SPAWN_CLEAR_RADIUS + Math.max(hw, hd)) continue;
      const distance = Math.hypot(x, z) / half;
      let h = 5 + rH * rH * 30 + distance * 12;
      if (rTall > 0.965) h = 60 + rH * 50; // rare monoliths
      towers.push({ x, z, hw, hd, h, color: pickHue(rng), phase: rng() });
    }
  }

  // Low "data crates" around the plaza: short enough to jump onto.
  const crates = [];
  for (let n = 0; n < 14; n += 1) {
    const angle = rng() * Math.PI * 2;
    const radius = 7 + rng() * 7;
    const crate = {
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius,
      hw: 0.6 + rng() * 0.5,
      hd: 0.6 + rng() * 0.5,
      h: 0.5 + rng() * 0.6,
      color: pickHue(rng),
      phase: rng(),
    };
    if (Math.hypot(crate.x, crate.z) < 4) continue;
    if (crates.some((c) => overlaps(c, crate, 0.8))) continue;
    crates.push(crate);
  }

  // Floating data motes: x, y, z, speed.
  const motes = [];
  for (let n = 0; n < 1800; n += 1) {
    motes.push({
      x: (rng() * 2 - 1) * half,
      y: 0.5 + rng() * 40,
      z: (rng() * 2 - 1) * half,
      speed: 0.3 + rng() * 1.2,
    });
  }

  // Vertical data streams rising from some towers.
  const tall = towers.filter((t) => t.h > 18);
  const streams = [];
  for (const tower of tall) {
    if (rng() < 0.35) streams.push({ x: tower.x, z: tower.z, base: tower.h, speed: 4 + rng() * 6, color: tower.color });
  }

  // Packets travelling along the grid lines of the ground.
  const packets = [];
  for (let n = 0; n < 90; n += 1) {
    const alongX = rng() < 0.5;
    const line = Math.round(((rng() * 2 - 1) * half) / 4) * 4;
    packets.push({ alongX, line, offset: rng() * size, speed: (rng() < 0.5 ? -1 : 1) * (8 + rng() * 16), color: pickHue(rng) });
  }

  // Distant monoliths on the horizon (outside the walkable area, no collision).
  const horizon = [];
  for (let n = 0; n < 28; n += 1) {
    const angle = (n / 28) * Math.PI * 2 + rng() * 0.15;
    const radius = half + 60 + rng() * 120;
    horizon.push({
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius,
      hw: 4 + rng() * 8,
      hd: 4 + rng() * 8,
      h: 50 + rng() * 140,
      color: pickHue(rng),
      phase: rng(),
    });
  }

  return { seed: seed >>> 0, size, half, towers, crates, motes, streams, packets, horizon, colliders: [...towers, ...crates] };
}
