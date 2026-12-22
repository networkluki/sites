// The charges: positive and negative particles in a box. Pure and deterministic, no DOM.
//
// Units: a pair of opposite charges rests at distance 1. Potential energy of a pair:
//   U(r) = ± s/r + 1/(8 r⁸)
// The first part is Coulomb's law (s: strength), the second a short-range repulsion that stands in
// for the Pauli principle and keeps the particles from sitting on top of each other. It stays when
// the electric force is off. One second of playback is two units of time. Integrator: leapfrog.
import { STEP } from "./clock.js?v=37965fda08";
import { gaussianPair, makeRandom } from "./prng.js?v=37965fda08";

export const FIELD = Object.freeze({ width: 24, height: 15 });
export const RADIUS = 0.42; // drawn, and the distance kept to the walls
export const UNITS_PER_SECOND = 2;
export const DT = STEP * UNITS_PER_SECOND;
export const MAX_CHARGES = 40;
export const MIN_DISTANCE = 0.45; // closer than this the force no longer grows
const MAX_V = 12;
const COOLING = 0.25; // per unit of time, only in the "soup": the energy is radiated away
const PUSH_V = 0.8;
export const SETUPS = Object.freeze(["crystal", "atom", "soup", "empty"]);

function put(world, q, x, y, vx = 0, vy = 0, m = 1) {
  const p = { id: world.nextId, q, m, x, y, vx, vy };
  world.nextId += 1;
  world.objects.push(p);
  return p;
}

export function create(setup = "crystal", seed = 3) {
  const world = { scene: "charges", setup: SETUPS.includes(setup) ? setup : "crystal", t: 0, objects: [], nextId: 1, heat: 0, base: 0, strength: 1, sign: 1, bounces: 0, startSpread: 0, grab: null, cooling: 0 };
  const random = makeRandom(seed);
  if (world.setup === "crystal") {
    const a = 1.13;
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 6; col += 1) {
        const [vx, vy] = gaussianPair(random);
        put(world, (row + col) % 2 ? -1 : 1, FIELD.width / 2 + (col - 2.5) * a, FIELD.height / 2 + (row - 1.5) * a, vx * 0.1, vy * 0.1);
      }
    }
    // The crystal as a whole stands still.
    const mx = world.objects.reduce((s, p) => s + p.vx, 0) / world.objects.length;
    const my = world.objects.reduce((s, p) => s + p.vy, 0) / world.objects.length;
    for (const p of world.objects) {
      p.vx -= mx;
      p.vy -= my;
    }
  } else if (world.setup === "atom") {
    // A light negative particle round a heavy positive one, with the circular speed for r = 2.
    const m = 12;
    const r = 2;
    const v = Math.sqrt(((1 / r ** 2 - 1 / r ** 9) * r * m) / (m + 1)); // relative speed (reduced mass)
    put(world, 1, FIELD.width / 2, FIELD.height / 2, 0, -v / (m + 1), m);
    put(world, -1, FIELD.width / 2 + r, FIELD.height / 2, 0, (v * m) / (m + 1), 1);
  } else if (world.setup === "soup") {
    world.cooling = COOLING;
    for (let i = 0; i < 24; i += 1) {
      const [vx, vy] = gaussianPair(random);
      put(world, i % 2 ? -1 : 1, 2.5 + (i % 6) * 3.8 + (random() - 0.5), 2 + Math.floor(i / 6) * 3.6 + (random() - 0.5), vx * 0.4, vy * 0.4);
    }
  }
  world.startSpread = spread(world);
  world.base = totals(world).total;
  return world;
}

/** Mean distance from the centre of the group. */
export function spread(world) {
  const n = world.objects.length;
  if (!n) return 0;
  const cx = world.objects.reduce((s, p) => s + p.x, 0) / n;
  const cy = world.objects.reduce((s, p) => s + p.y, 0) / n;
  return world.objects.reduce((s, p) => s + Math.hypot(p.x - cx, p.y - cy), 0) / n;
}

/** Potential energy of a pair; k = s·qa·qb (negative: they attract). Linear inside MIN_DISTANCE. */
export function pairEnergy(r, k) {
  const d = Math.max(r, MIN_DISTANCE);
  return k / d + 1 / (8 * d ** 8) + pairForce(d, k) * (d - Math.min(r, d));
}
/** The force between them, positive when it pushes them apart. */
export function pairForce(r, k) {
  const d = Math.max(r, MIN_DISTANCE);
  const inv = 1 / d;
  const inv2 = inv * inv;
  const inv4 = inv2 * inv2;
  return k * inv2 + inv4 * inv4 * inv;
}

export function totals(world) {
  let kinetic = 0;
  let potential = 0;
  let px = 0;
  let py = 0;
  const { objects } = world;
  for (let i = 0; i < objects.length; i += 1) {
    const a = objects[i];
    kinetic += 0.5 * a.m * (a.vx * a.vx + a.vy * a.vy);
    px += a.m * a.vx;
    py += a.m * a.vy;
    for (let j = i + 1; j < objects.length; j += 1) {
      const b = objects[j];
      potential += pairEnergy(Math.hypot(a.x - b.x, a.y - b.y), world.strength * world.sign * a.q * b.q);
    }
  }
  const total = kinetic + potential + world.heat;
  return { kinetic, potential, heat: world.heat, total, created: total - world.base, px, py };
}

function kick(world, dt) {
  const { objects } = world;
  const k = world.strength * world.sign;
  for (let i = 0; i < objects.length; i += 1) {
    const a = objects[i];
    for (let j = i + 1; j < objects.length; j += 1) {
      const b = objects[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const r = Math.hypot(dx, dy) || 1e-6;
      const f = (pairForce(r, k * a.q * b.q) / r) * dt;
      a.vx += (f * dx) / a.m;
      a.vy += (f * dy) / a.m;
      b.vx -= (f * dx) / b.m;
      b.vy -= (f * dy) / b.m;
    }
  }
}

function book(world, change) {
  const before = totals(world).total;
  const result = change();
  world.base += totals(world).total - before;
  return result;
}

export function step(world, laws) {
  const strength = laws.electric.on ? laws.electric.value : 0;
  const sign = laws.opposites.on ? 1 : -1;
  if (strength !== world.strength || sign !== world.sign) {
    book(world, () => {
      world.strength = strength;
      world.sign = sign;
    });
  }
  const held = world.grab;
  const move = () => {
    kick(world, DT / 2);
    for (const p of world.objects) {
      if (held && held.id === p.id) {
        p.vx = Math.max(-MAX_V, Math.min(MAX_V, ((held.x - p.x) * 18) / UNITS_PER_SECOND));
        p.vy = Math.max(-MAX_V, Math.min(MAX_V, ((held.y - p.y) * 18) / UNITS_PER_SECOND));
      }
      p.x += p.vx * DT;
      p.y += p.vy * DT;
    }
    kick(world, DT / 2);
  };
  if (held) book(world, move);
  else move();
  if (world.cooling) {
    const f = Math.exp(-world.cooling * DT);
    for (const p of world.objects) {
      world.heat += 0.5 * p.m * (p.vx * p.vx + p.vy * p.vy) * (1 - f * f);
      p.vx *= f;
      p.vy *= f;
    }
  }
  for (const p of world.objects) {
    if (!Number.isFinite(p.x + p.y + p.vx + p.vy)) Object.assign(p, { x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0 });
    const v = Math.hypot(p.vx, p.vy);
    if (v > MAX_V) {
      p.vx *= MAX_V / v;
      p.vy *= MAX_V / v;
    }
    for (const [axis, speed, max] of [["x", "vx", FIELD.width], ["y", "vy", FIELD.height]]) {
      if (p[axis] < RADIUS && p[speed] < 0) {
        p[speed] = -p[speed];
        world.bounces += 1;
      } else if (p[axis] > max - RADIUS && p[speed] > 0) {
        p[speed] = -p[speed];
        world.bounces += 1;
      }
      if (p[axis] < 0 || p[axis] > max) book(world, () => (p[axis] = Math.min(max, Math.max(0, p[axis]))));
    }
  }
  world.t += STEP;
}

/** The size of the largest group of equal charges, each closer than `reach` to another of the group. */
export function largestLikeGroup(world, reach = 1.5) {
  const { objects } = world;
  const seen = new Set();
  let best = 0;
  for (const first of objects) {
    if (seen.has(first.id)) continue;
    const queue = [first];
    seen.add(first.id);
    let size = 0;
    while (queue.length) {
      const a = queue.pop();
      size += 1;
      for (const b of objects) {
        if (!seen.has(b.id) && b.q === first.q && Math.hypot(a.x - b.x, a.y - b.y) < reach) {
          seen.add(b.id);
          queue.push(b);
        }
      }
    }
    best = Math.max(best, size);
  }
  return best;
}

// --- What the visitor's hand does ---------------------------------------------------------------------------

export const find = (world, id) => world.objects.find((p) => p.id === id) ?? null;
const inside = (v, max) => Math.min(max - RADIUS, Math.max(RADIUS, v));

export function add(world, name, x = FIELD.width / 2, y = FIELD.height * 0.2) {
  if ((name !== "plus" && name !== "minus") || world.objects.length >= MAX_CHARGES) return null;
  const spots = [];
  // The wanted spot, rings of growing size around it, then the whole box.
  for (let i = 0; i < 48; i += 1) {
    const radius = i === 0 ? 0 : 1.4 * Math.ceil(i / 8);
    spots.push([x + radius * Math.cos(i * 0.785), y + radius * Math.sin(i * 0.785)]);
  }
  for (let gy = 1; gy < FIELD.height; gy += 1.7) for (let gx = 1; gx < FIELD.width; gx += 1.7) spots.push([gx, gy]);
  let best = { x, y, free: -Infinity };
  for (const [sx, sy] of spots) {
    const spot = { x: inside(sx, FIELD.width), y: inside(sy, FIELD.height) };
    spot.free = Math.min(3, ...world.objects.map((p) => Math.hypot(p.x - spot.x, p.y - spot.y)));
    if (spot.free > best.free) best = spot;
    if (spot.free > 1.6) break;
  }
  return book(world, () => put(world, name === "plus" ? 1 : -1, best.x, best.y));
}
export function remove(world, id) {
  if (!find(world, id)) return false;
  book(world, () => {
    world.objects = world.objects.filter((p) => p.id !== id);
  });
  if (world.grab?.id === id) world.grab = null;
  return true;
}
export function clear(world) {
  book(world, () => {
    world.objects = [];
  });
  world.grab = null;
}
export function push(world, id, dx, dy) {
  const p = find(world, id);
  if (!p) return false;
  book(world, () => {
    p.vx += dx * PUSH_V;
    p.vy += dy * PUSH_V;
  });
  return true;
}
export function grab(world, id, x, y) {
  if (!find(world, id) || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  world.grab = { id, x: inside(x, FIELD.width), y: inside(y, FIELD.height) };
  return true;
}
export function place(world, id, x, y) {
  if (!grab(world, id, x, y)) return false;
  const p = find(world, id);
  book(world, () => Object.assign(p, { x: world.grab.x, y: world.grab.y, vx: 0, vy: 0 }));
  return true;
}
/** Lets go; (vx, vy) in units of length per second of playback. */
export function release(world, vx = null, vy = null) {
  const p = world.grab ? find(world, world.grab.id) : null;
  world.grab = null;
  if (!p || vx === null || vy === null || !Number.isFinite(vx) || !Number.isFinite(vy)) return;
  book(world, () => {
    p.vx = Math.max(-6, Math.min(6, vx / UNITS_PER_SECOND));
    p.vy = Math.max(-6, Math.min(6, vy / UNITS_PER_SECOND));
  });
}
