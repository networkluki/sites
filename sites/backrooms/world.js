// Infinite, deterministic labyrinth made of square chunks.
// Pure: no DOM. Everything is derived from the seed and chunk coordinates,
// so a chunk looks the same no matter when or in which order it is generated.
//
// Layout: the world is a grid of tiles. Every CELL x CELL block of tiles is a
// "cell": its first row and column are wall lines, the rest is open floor.
// Each chunk owns its west and north wall lines, so no tile belongs to two
// chunks and borders always agree. Inside a chunk a random spanning tree opens
// a passage between every pair of cells it links, which keeps every cell
// reachable. Every west and north chunk border gets at least one opening, so
// each chunk is joined to all four neighbours and the whole world is connected.

import { hashInts, hashString, mulberry32 } from "./rng.js";

export const CELL = 4;
export const CHUNK_CELLS = 8;
export const CHUNK = CELL * CHUNK_CELLS;

export const FLOOR = 0;
export const WALL = 1;
export const PILLAR = 2;

export const LIGHT_ON = 1;
export const LIGHT_OFF = 2;
export const LIGHT_FLICKER = 3;

export const LIGHT_RADIUS = 7;
export const AMBIENT = 0.1;
const LIGHT_PEAK = 1.3;
const LIGHT_MAX = 1.6;

// Spawn in the middle of chunk (0, 0); generateChunk keeps a lit room open here.
export const SPAWN = Object.freeze({ x: 16.5, y: 16.5, angle: 0 });

const SALT_LAYOUT = 101;
const SALT_WEST = 102;
const SALT_NORTH = 103;
const SALT_VARIANT = 104;
const SALT_FLICKER = 105;

const EXTRA_OPENING = 0.42;
const BORDER_OPENING = 0.4;
const HALL_CHANCE = 0.18;
const MAX_CACHED_CHUNKS = 160;

const FULL = [1, 2, 3];

function pickOpening(r) {
  if (r < 0.5) return FULL;
  if (r < 0.8) return [2];
  if (r < 0.9) return [1, 2];
  return [2, 3];
}

function lightState(r, hall) {
  if (hall) return r < 0.93 ? LIGHT_ON : r < 0.97 ? LIGHT_OFF : LIGHT_FLICKER;
  return r < 0.8 ? LIGHT_ON : r < 0.93 ? LIGHT_OFF : LIGHT_FLICKER;
}

// Generates the layout of one chunk. Returns
// { cx, cy, tiles: Uint8Array(CHUNK*CHUNK), variant: Uint8Array, lights: [{x, y, state, seed}], hall }.
export function generateChunk(seedHash, cx, cy) {
  const rand = mulberry32(hashInts(seedHash, cx, cy, SALT_LAYOUT));
  const tiles = new Uint8Array(CHUNK * CHUNK);
  for (let ly = 0; ly < CHUNK; ly += 1) {
    for (let lx = 0; lx < CHUNK; lx += 1) {
      tiles[ly * CHUNK + lx] = lx % CELL === 0 || ly % CELL === 0 ? WALL : FLOOR;
    }
  }

  // Wall line at local x = lineX, beside cell row `row`.
  const openVertical = (lineX, row, ks) => {
    for (const k of ks) tiles[(row * CELL + k) * CHUNK + lineX] = FLOOR;
  };
  // Wall line at local y = lineY, beside cell column `col`.
  const openHorizontal = (lineY, col, ks) => {
    for (const k of ks) tiles[lineY * CHUNK + col * CELL + k] = FLOOR;
  };
  const openEdge = (edge, ks) => {
    if (edge.vertical) openVertical((edge.i + 1) * CELL, edge.j, ks);
    else openHorizontal((edge.j + 1) * CELL, edge.i, ks);
  };

  // 1. Spanning tree over the cells (randomised Kruskal) plus extra openings.
  const edges = [];
  for (let j = 0; j < CHUNK_CELLS; j += 1) {
    for (let i = 0; i < CHUNK_CELLS; i += 1) {
      if (i + 1 < CHUNK_CELLS) edges.push({ vertical: true, i, j, a: j * CHUNK_CELLS + i, b: j * CHUNK_CELLS + i + 1 });
      if (j + 1 < CHUNK_CELLS) edges.push({ vertical: false, i, j, a: j * CHUNK_CELLS + i, b: (j + 1) * CHUNK_CELLS + i });
    }
  }
  for (let n = edges.length - 1; n > 0; n -= 1) {
    const m = Math.floor(rand() * (n + 1));
    [edges[n], edges[m]] = [edges[m], edges[n]];
  }
  const parent = Array.from({ length: CHUNK_CELLS * CHUNK_CELLS }, (_, n) => n);
  const find = (n) => {
    while (parent[n] !== n) {
      parent[n] = parent[parent[n]];
      n = parent[n];
    }
    return n;
  };
  for (const edge of edges) {
    const ra = find(edge.a);
    const rb = find(edge.b);
    const style = rand();
    const extra = rand();
    if (ra !== rb) {
      parent[ra] = rb;
      openEdge(edge, pickOpening(style));
    } else if (extra < EXTRA_OPENING) {
      openEdge(edge, pickOpening(style));
    }
  }

  // 2. Openings in the west and north borders. They depend only on this chunk's
  //    coordinates, and the tiles belong to this chunk alone.
  for (const [salt, open] of [
    [SALT_WEST, (row, ks) => openVertical(0, row, ks)],
    [SALT_NORTH, (col, ks) => openHorizontal(0, col, ks)],
  ]) {
    const borderRand = mulberry32(hashInts(seedHash, cx, cy, salt));
    let opened = 0;
    for (let n = 0; n < CHUNK_CELLS; n += 1) {
      const style = borderRand();
      if (borderRand() < BORDER_OPENING) {
        open(n, pickOpening(style));
        opened += 1;
      }
    }
    if (opened === 0) open(Math.floor(borderRand() * CHUNK_CELLS), FULL);
  }

  const cellFlags = new Uint8Array(CHUNK_CELLS * CHUNK_CELLS); // 1 = hall
  const setCorner = (ci, cj, value) => {
    tiles[cj * CELL * CHUNK + ci * CELL] = value;
  };

  // Opens every edge inside a block of cells. Corners strictly inside become
  // floor, or pillars when keepPillar(ci, cj) says so.
  const openBlock = (i0, j0, w, h, keepPillar) => {
    for (let j = j0; j < j0 + h; j += 1) {
      for (let i = i0; i < i0 + w; i += 1) {
        if (i + 1 < i0 + w) openVertical((i + 1) * CELL, j, FULL);
        if (j + 1 < j0 + h) openHorizontal((j + 1) * CELL, i, FULL);
      }
    }
    for (let cj = j0 + 1; cj < j0 + h; cj += 1) {
      for (let ci = i0 + 1; ci < i0 + w; ci += 1) setCorner(ci, cj, keepPillar(ci, cj) ? WALL : FLOOR);
    }
  };

  // 3. Rooms: a few 2x2 blocks of cells merged together.
  const rooms = 2 + Math.floor(rand() * 3);
  for (let n = 0; n < rooms; n += 1) {
    const i = Math.floor(rand() * (CHUNK_CELLS - 1));
    const j = Math.floor(rand() * (CHUNK_CELLS - 1));
    const pillar = rand() < 0.5;
    openBlock(i, j, 2, 2, () => pillar);
  }

  // 4. Occasionally a large open hall with a regular grid of pillars.
  let hall = false;
  if (rand() < HALL_CHANCE) {
    hall = true;
    const w = 4 + Math.floor(rand() * 3);
    const h = 4 + Math.floor(rand() * 3);
    const i0 = Math.floor(rand() * (CHUNK_CELLS - w + 1));
    const j0 = Math.floor(rand() * (CHUNK_CELLS - h + 1));
    openBlock(i0, j0, w, h, (ci, cj) => ci % 2 === 0 && cj % 2 === 0);
    for (let j = j0; j < j0 + h; j += 1) for (let i = i0; i < i0 + w; i += 1) cellFlags[j * CHUNK_CELLS + i] = 1;
  }

  // 5. The spawn room: four cells around the spawn point, fully open and lit.
  const spawnChunk = cx === 0 && cy === 0;
  if (spawnChunk) openBlock(3, 3, 2, 2, () => false);

  // 6. Freestanding wall corners become pillars (drawn with a different texture).
  //    Tiles just outside the chunk next to a wall line are always cell floor.
  const floorAt = (lx, ly) => lx < 0 || ly < 0 || lx >= CHUNK || ly >= CHUNK || tiles[ly * CHUNK + lx] === FLOOR;
  for (let ly = 0; ly < CHUNK; ly += CELL) {
    for (let lx = 0; lx < CHUNK; lx += CELL) {
      const index = ly * CHUNK + lx;
      if (tiles[index] !== FLOOR && floorAt(lx - 1, ly) && floorAt(lx + 1, ly) && floorAt(lx, ly - 1) && floorAt(lx, ly + 1)) {
        tiles[index] = PILLAR;
      }
    }
  }

  // 7. Ceiling lights at cell centres.
  const lights = [];
  const baseX = cx * CHUNK;
  const baseY = cy * CHUNK;
  for (let j = 0; j < CHUNK_CELLS; j += 1) {
    for (let i = 0; i < CHUNK_CELLS; i += 1) {
      const isHall = cellFlags[j * CHUNK_CELLS + i] === 1;
      const inSpawn = spawnChunk && i >= 3 && i <= 4 && j >= 3 && j <= 4;
      const chance = rand();
      const state = lightState(rand(), isHall);
      if (inSpawn || isHall || chance < 0.5) {
        const x = baseX + i * CELL + 2;
        const y = baseY + j * CELL + 2;
        lights.push({ x, y, state: inSpawn ? LIGHT_ON : state, seed: hashInts(seedHash, x, y, SALT_FLICKER) });
      }
    }
  }

  // 8. Texture variants per tile (wallpaper stains, damp carpet).
  const variant = new Uint8Array(CHUNK * CHUNK);
  for (let ly = 0; ly < CHUNK; ly += 1) {
    for (let lx = 0; lx < CHUNK; lx += 1) {
      const r = hashInts(seedHash, baseX + lx, baseY + ly, SALT_VARIANT) % 100;
      variant[ly * CHUNK + lx] = r < 78 ? 0 : r < 92 ? 1 : 2;
    }
  }

  return { cx, cy, tiles, variant, lights, hall, light: null };
}

// Contribution of one ceiling light at distance d (in tiles).
export function lightFalloff(d) {
  if (d >= LIGHT_RADIUS) return 0;
  const t = 1 - d / LIGHT_RADIUS;
  return LIGHT_PEAK * t * t;
}

// Light level multiplier for a flickering tube at a time in seconds.
// Time is split into 1.5 s windows; in some windows the tube dims once,
// starting within the first 0.4 s. Two dips therefore start at least 1.1 s
// apart: never more than one flash in any one-second period, far below the
// limit of three. With flicker disabled the light is steady.
export const FLICKER_WINDOW = 1.5;
const FLICKER_START_SPAN = 0.4;
export function flickerValue(time, seed, enabled = true) {
  if (!enabled || !Number.isFinite(time)) return 1;
  const slot = Math.floor(time / FLICKER_WINDOW);
  const h = hashInts(seed, slot, 0, 77);
  if (h % 100 >= 35) return 1;
  const start = (((h >>> 8) & 0xff) / 255) * FLICKER_START_SPAN;
  const duration = 0.1 + (((h >>> 16) & 0xff) / 255) * 0.25;
  const local = time - slot * FLICKER_WINDOW;
  return local >= start && local < start + duration ? 0.3 : 1;
}

// Counts how often the light dims within [from, to) sampled every `step` seconds.
export function countFlashes(seed, from, to, step = 0.01, enabled = true) {
  let flashes = 0;
  let previous = flickerValue(from, seed, enabled);
  for (let t = from + step; t < to; t += step) {
    const value = flickerValue(t, seed, enabled);
    if (value < 1 && previous === 1) flashes += 1;
    previous = value;
  }
  return flashes;
}

export function createWorld(seedText) {
  const seed = String(seedText);
  const seedHash = hashString(seed);
  const chunks = new Map();

  function chunk(cx, cy) {
    const key = `${cx},${cy}`;
    let found = chunks.get(key);
    if (found) {
      chunks.delete(key);
      chunks.set(key, found);
      return found;
    }
    found = generateChunk(seedHash, cx, cy);
    chunks.set(key, found);
    if (chunks.size > MAX_CACHED_CHUNKS) chunks.delete(chunks.keys().next().value);
    return found;
  }

  // Lazily computed light map of a chunk, using lights from the 3x3 neighbourhood.
  function lighting(c) {
    if (c.light) return c.light;
    const size = CHUNK * CHUNK;
    const base = new Float32Array(size).fill(AMBIENT);
    const flick = new Float32Array(size);
    const flickSeed = new Uint32Array(size);
    const panel = new Uint8Array(size);
    const panelSeed = new Uint32Array(size);
    const x0 = c.cx * CHUNK;
    const y0 = c.cy * CHUNK;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const other = dx === 0 && dy === 0 ? c : chunk(c.cx + dx, c.cy + dy);
        for (const lamp of other.lights) {
          const lx = lamp.x - x0;
          const ly = lamp.y - y0;
          if (lx >= 0 && ly >= 0 && lx < CHUNK && ly < CHUNK) {
            panel[ly * CHUNK + lx] = lamp.state;
            panelSeed[ly * CHUNK + lx] = lamp.seed;
          }
          if (lamp.state === LIGHT_OFF) continue;
          const minX = Math.max(0, Math.floor(lx - LIGHT_RADIUS));
          const maxX = Math.min(CHUNK - 1, Math.ceil(lx + LIGHT_RADIUS));
          const minY = Math.max(0, Math.floor(ly - LIGHT_RADIUS));
          const maxY = Math.min(CHUNK - 1, Math.ceil(ly + LIGHT_RADIUS));
          for (let ty = minY; ty <= maxY; ty += 1) {
            for (let tx = minX; tx <= maxX; tx += 1) {
              const amount = lightFalloff(Math.hypot(tx - lx, ty - ly));
              if (amount <= 0) continue;
              const index = ty * CHUNK + tx;
              if (lamp.state === LIGHT_ON) {
                base[index] += amount;
              } else if (amount > flick[index]) {
                flick[index] = amount;
                flickSeed[index] = lamp.seed;
              }
            }
          }
        }
      }
    }
    for (let i = 0; i < size; i += 1) {
      base[i] = Math.min(LIGHT_MAX, base[i]);
      flick[i] = Math.min(LIGHT_MAX - base[i], flick[i]);
    }
    c.light = { base, flick, flickSeed, panel, panelSeed };
    return c.light;
  }

  function locate(x, y) {
    const cx = Math.floor(x / CHUNK);
    const cy = Math.floor(y / CHUNK);
    return { c: chunk(cx, cy), index: (y - cy * CHUNK) * CHUNK + (x - cx * CHUNK) };
  }

  function tileAt(x, y) {
    const { c, index } = locate(Math.floor(x), Math.floor(y));
    return c.tiles[index];
  }

  function isSolid(x, y) {
    return tileAt(x, y) !== FLOOR;
  }

  // Static light level of a tile (flickering lights counted at full strength).
  function lightAt(x, y) {
    const { c, index } = locate(Math.floor(x), Math.floor(y));
    const light = lighting(c);
    return light.base[index] + light.flick[index];
  }

  return { seed, seedHash, chunk, lighting, tileAt, isSolid, lightAt, spawn: SPAWN, cachedChunks: () => chunks.size };
}
