// The sandbox: discs in a room, seen from the side. Pure and deterministic, no DOM.
//
// Units: metres, seconds, kilograms, joules. The room is 12 m × 7.5 m, y points up. Masses and air
// resistance are those of real things (drag area = drag coefficient × cross-section of the real
// object); only the drawn size is larger, so that the things can be seen and grabbed.
//
// Each step: (1) free flight, with constant acceleration integrated exactly and air resistance split
// into two exact halves around it; (2) contacts, solved with sequential impulses (restitution,
// Coulomb friction, rolling resistance); (3) a small position correction for resting contacts.
//
// Energy book-keeping: total = kinetic + potential + heat. Whatever air resistance, friction and
// soft bounces take from the motion becomes heat, so with all laws on the total stays the same.
// `base` is the total there should be (it follows what the visitor's hand does), so
// total − base is energy that came from nothing (or vanished) because a law is off.
import { STEP } from "./clock.js?v=37965fda08";
import { makeRandom } from "./prng.js?v=37965fda08";

export const ROOM = Object.freeze({ width: 12, height: 7.5 });
export const AIR_DENSITY = 1.2; // kg/m³, about sea level at 20 °C
export const MAX_SPEED = 40; // m/s: a cap, so nothing can explode or tunnel
export const MAX_OBJECTS = 40;
export const ARISTOTLE_TIME = 0.25; // s: without inertia, speed = acceleration × this, only while something pulls
export const PUSH_SPEED = 2; // m/s added by one push
const PUSH_TIME = 0.2; // s: without inertia a push moves the object for this long
const GRAB_GAIN = 18; // 1/s: how firmly a held object follows the hand
const GRAB_MAX = 18; // m/s
const ITERATIONS = 12;
const SLOP = 0.002; // m of overlap that is left alone
const ONE_SIDED_BOUNCE = 0.2;
const OUTSIDE = 1.3; // m: how far out of the room an object may go before it is brought back

const kind = (r, m, cda, e, mu, crr, spins) => Object.freeze({ r, m, cda, e, mu, crr, spins });
// r drawn radius, m mass, cda drag area (m²), e bounciness, mu friction, crr rolling resistance.
export const KINDS = Object.freeze({
  ball: kind(0.35, 0.6, 0.0213, 0.85, 0.6, 0.01, true),
  heavy: kind(0.4, 7, 0.0172, 0.5, 0.4, 0.004, true),
  beach: kind(0.55, 0.12, 0.059, 0.7, 0.5, 0.02, true),
  bouncy: kind(0.28, 0.05, 0.00075, 0.95, 0.6, 0.01, true),
  stone: kind(0.4, 19, 0.03, 0.6, 0.3, 0, false),
  pin: kind(0.24, 1.5, 0.006, 0.5, 0.4, 0.02, true),
  feather: kind(0.3, 0.003, 0.02, 0.1, 0.5, 0, false),
  hammer: kind(0.36, 1.32, 0.01, 0.2, 0.5, 0, false),
});
export const ADDABLE = Object.freeze(["ball", "heavy", "beach", "bouncy", "stone", "feather", "hammer"]);
export const SETUPS = Object.freeze(["play", "feather", "pile", "bowling", "bouncy", "slide", "empty"]);

const inverseInertia = (o) => (o.spins ? 1 / (0.4 * o.m * o.r * o.r) : 0); // solid balls

function put(world, name, x, y, vx = 0, vy = 0) {
  const k = KINDS[name];
  const object = { id: world.nextId, kind: name, ...k, x, y, vx, vy, angle: 0, w: 0, invI: 0, landed: null, dropY: y, run: 0, runV: Math.hypot(vx, vy), push: null, preVx: 0, preVy: 0, hit: false, touched: false };
  object.invI = inverseInertia(object);
  world.nextId += 1;
  world.objects.push(object);
  return object;
}

function pyramid(world, name, x, rows) {
  const { r } = KINDS[name];
  for (let row = 0; row < rows; row += 1) {
    for (let i = 0; i < rows - row; i += 1) put(world, name, x + (i - (rows - row - 1) / 2) * 2 * r, r + row * r * Math.sqrt(3));
  }
}

export function create(setup = "play", seed = 1) {
  const world = { scene: "sandbox", setup: SETUPS.includes(setup) ? setup : "play", t: 0, objects: [], nextId: 1, heat: 0, base: 0, g: 9.8, createdP: 0, createdPx: 0, createdPy: 0, returned: 0, bounces: 0, maxKinetic: 0, peak: 0, start: 0, grab: null, wasSolid: true, heal: 0, contacts: new Map() };
  const random = makeRandom(seed);
  if (world.setup === "play") {
    pyramid(world, "stone", 9.2, 3);
    put(world, "ball", 1.6, 5.2, 1.4, 0);
    put(world, "beach", 3.4, 6.4);
    put(world, "bouncy", 4.6, 4.2, 0.6, 0);
    put(world, "heavy", 5.6, 2.4);
  } else if (world.setup === "feather") {
    put(world, "feather", 4.4, 6 + KINDS.feather.r);
    put(world, "hammer", 7.6, 6 + KINDS.hammer.r);
  } else if (world.setup === "pile") {
    put(world, "heavy", 1.2, KINDS.heavy.r);
    pyramid(world, "stone", 7.6, 4);
  } else if (world.setup === "bowling") {
    put(world, "heavy", 1, KINDS.heavy.r, 8, 0).w = -8 / KINDS.heavy.r;
    pyramid(world, "pin", 9, 4);
  } else if (world.setup === "bouncy") {
    for (let i = 0; i < 6; i += 1) put(world, "bouncy", 1.5 + i * 1.8, 2.2 + i * 0.7, (random() - 0.5) * 0.6, 0);
  } else if (world.setup === "slide") {
    put(world, "stone", 1, KINDS.stone.r, 5, 0);
    put(world, "ball", 2.6, KINDS.ball.r, 5, 0).w = -5 / KINDS.ball.r;
  }
  world.start = totals(world).total;
  world.base = world.start;
  world.peak = world.start;
  return world;
}

const speedOf = (o) => Math.hypot(o.vx, o.vy);
const kineticOf = (o) => 0.5 * o.m * (o.vx * o.vx + o.vy * o.vy) + (o.invI ? (0.5 * o.w * o.w) / o.invI : 0);
/** Height energy, counted from the side the things fall towards, so it is never negative in the room. */
const potentialOf = (o, g) => (g >= 0 ? o.m * g * (o.y - o.r) : o.m * -g * (ROOM.height - o.r - o.y));
const energyOf = (o, g) => kineticOf(o) + potentialOf(o, g);

/** { kinetic, potential, heat, total, created, px, py, createdP } of the whole room. */
export function totals(world) {
  let kinetic = 0;
  let potential = 0;
  let px = 0;
  let py = 0;
  for (const o of world.objects) {
    kinetic += kineticOf(o);
    potential += potentialOf(o, world.g);
    px += o.m * o.vx;
    py += o.m * o.vy;
  }
  const total = kinetic + potential + world.heat;
  return { kinetic, potential, heat: world.heat, total, created: total - world.base, px, py, createdP: Math.hypot(world.createdPx, world.createdPy) };
}

/** What the physics step needs to know about the laws. */
function rules(laws) {
  return {
    g: laws.gravity.on ? laws.gravity.value : 0,
    mu: laws.friction.on ? laws.friction.value : 0,
    air: laws.air.on ? laws.air.value : 0,
    inertia: laws.inertia.on,
    reaction: laws.reaction.on,
    bounce: laws.energy.on ? null : laws.energy.value,
    solid: laws.solid.on,
  };
}

/** Changing gravity changes every object's height energy: that is not energy from nothing. */
function setGravity(world, g) {
  if (g === world.g) return;
  let before = 0;
  let after = 0;
  for (const o of world.objects) {
    before += potentialOf(o, world.g);
    after += potentialOf(o, g);
  }
  world.g = g;
  world.base += after - before;
}

/** Exact solution of dv/dt = −k|v|v over dt. Returns the kinetic energy lost. */
function drag(o, k, dt) {
  const speed = speedOf(o);
  if (k === 0 || speed === 0) return 0;
  const f = 1 / (1 + k * speed * dt);
  o.vx *= f;
  o.vy *= f;
  return 0.5 * o.m * speed * speed * (1 - f * f);
}

function flight(world, o, rule, dt) {
  if (world.grab && world.grab.id === o.id) {
    // Held by the hand: it follows, and what the hand gives it is not energy from nothing.
    const before = energyOf(o, rule.g);
    const gain = Math.min(GRAB_GAIN, 1 / dt);
    let vx = (world.grab.x - o.x) * gain;
    let vy = (world.grab.y - o.y) * gain;
    const speed = Math.hypot(vx, vy);
    if (speed > GRAB_MAX) {
      vx *= GRAB_MAX / speed;
      vy *= GRAB_MAX / speed;
    }
    o.vx = vx;
    o.vy = vy;
    o.w = 0;
    o.x += vx * dt;
    o.y += vy * dt;
    o.landed = null;
    o.dropY = o.y;
    o.run = 0;
    o.runV = Math.hypot(vx, vy);
    world.base += energyOf(o, rule.g) - before;
    return;
  }
  if (!rule.inertia) {
    // As Aristotle thought: motion only while something pulls or pushes. Nothing is remembered.
    o.vx = 0;
    o.vy = -rule.g * ARISTOTLE_TIME;
    o.w = 0;
    if (o.push) {
      o.vx += o.push.x * PUSH_SPEED;
      o.vy += o.push.y * PUSH_SPEED + (o.push.y > 0 ? rule.g * ARISTOTLE_TIME : 0);
    }
    o.x += o.vx * dt;
    o.y += o.vy * dt;
  } else {
    const k = (0.5 * AIR_DENSITY * o.cda * rule.air) / o.m;
    world.heat += drag(o, k, dt / 2);
    o.x += o.vx * dt;
    o.y += o.vy * dt - 0.5 * rule.g * dt * dt;
    o.vy -= rule.g * dt;
    world.heat += drag(o, k, dt / 2);
    o.angle += o.w * dt;
  }
  if (o.push) {
    o.push.left -= dt;
    if (o.push.left <= 0) o.push = null;
  }
}

const WALLS = Object.freeze([
  { nx: 0, ny: 1, gap: (o) => o.y - o.r, name: "floor" },
  { nx: 0, ny: -1, gap: (o) => ROOM.height - o.r - o.y, name: "ceiling" },
  { nx: 1, ny: 0, gap: (o) => o.x - o.r, name: "side" },
  { nx: -1, ny: 0, gap: (o) => ROOM.width - o.r - o.x, name: "side" },
]);

/** Everything that touches. n points from b (or the wall) to a. */
function findContacts(world) {
  const list = [];
  const { objects } = world;
  for (const a of objects) {
    for (const wall of WALLS) {
      const gap = wall.gap(a);
      if (gap < 0) list.push({ a, b: null, wall, nx: wall.nx, ny: wall.ny, depth: -gap, e: a.e, mu: a.mu });
    }
  }
  for (let i = 0; i < objects.length; i += 1) {
    const a = objects[i];
    for (let j = i + 1; j < objects.length; j += 1) {
      const b = objects[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const reach = a.r + b.r;
      if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 >= reach * reach) continue;
      const d = Math.sqrt(d2);
      const nx = d > 1e-9 ? dx / d : 0;
      const ny = d > 1e-9 ? dy / d : 1;
      list.push({ a, b, wall: null, nx, ny, depth: reach - d, e: Math.sqrt(a.e * b.e), mu: Math.sqrt(a.mu * b.mu) });
    }
  }
  return list;
}

/** Speed of the contact points along (x, y): a relative to b. */
function relative(c, x, y) {
  const { a, b, nx, ny } = c;
  // The contact point is at −r·n from a's centre; its velocity from the spin is w × that arm.
  let vx = a.vx + a.w * a.r * ny;
  let vy = a.vy - a.w * a.r * nx;
  if (b) {
    vx -= b.vx - b.w * b.r * ny;
    vy -= b.vy + b.w * b.r * nx;
  }
  return vx * x + vy * y;
}

/** Applies the impulse j·(x, y) to a and the opposite to b, as far as each of them reacts. */
function impulse(world, c, j, x, y) {
  const { a, b, nx, ny } = c;
  const cross = -a.r * (nx * y - ny * x); // (−r·n) × (x, y)
  a.vx += j * x * c.ma;
  a.vy += j * y * c.ma;
  a.w += j * cross * c.ia;
  if (!b) return;
  b.vx -= j * x * c.mb;
  b.vy -= j * y * c.mb;
  b.w += j * -b.r * (nx * y - ny * x) * c.ib;
  // Momentum from nothing: what one body got and the other did not give. A body in the hand is
  // held by the visitor, who gives or takes the rest.
  if (c.oneSided) {
    const sign = c.ma > 0 ? 1 : -1;
    world.createdPx += sign * j * x;
    world.createdPy += sign * j * y;
  }
}

function contacts(world, rule, dt) {
  const list = findContacts(world);
  if (!list.length) {
    world.contacts.clear();
    return;
  }
  let before = 0;
  for (const o of world.objects) {
    before += energyOf(o, rule.g);
    o.preVx = o.vx;
    o.preVy = o.vy;
    o.hit = false;
  }
  const held = world.grab ? world.grab.id : null;
  const slow = 0.02 + 4 * Math.abs(rule.g) * dt; // below this approach speed things rest instead of bouncing

  for (const c of list) {
    const { a, b } = c;
    c.ma = a.id === held ? 0 : 1 / a.m;
    c.ia = a.id === held ? 0 : a.invI;
    c.mb = b && b.id !== held ? 1 / b.m : 0;
    c.ib = b && b.id !== held ? b.invI : 0;
    const vn = relative(c, c.nx, c.ny);
    // Without inertia nothing bounces: a body does not remember the speed it came with.
    c.hit = vn < -slow && rule.inertia;
    if (b && !rule.reaction && a.id !== held && b.id !== held) {
      // Only one of the two reacts: in a hit the one that was struck (the slower one along the
      // line of the hit), at rest the one on top (so that things can still lie on each other).
      const va = Math.abs(a.vx * c.nx + a.vy * c.ny);
      const vb = Math.abs(b.vx * c.nx + b.vy * c.ny);
      const aReacts = c.hit ? va <= vb : (a.y >= b.y) === (rule.g >= 0);
      if (aReacts) c.mb = c.ib = 0;
      else c.ma = c.ia = 0;
      c.oneSided = true;
    }
    // A one-sided hit is kept nearly dead: with a full bounce the speeds would run away at once.
    c.target = c.hit ? -vn * (rule.bounce ?? (c.oneSided ? Math.min(c.e, ONE_SIDED_BOUNCE) : c.e)) : 0;
    c.kn = 1 / (c.ma + c.mb || 1);
    c.kt = 1 / (c.ma + c.mb + a.r * a.r * c.ia + (b ? b.r * b.r * c.ib : 0) || 1);
    c.jn = 0;
    c.jt = 0;
    if (c.hit) {
      world.bounces += 1;
      a.hit = true;
      if (b) b.hit = true;
    }
    if (c.wall?.name === "floor" && a.landed === null) a.landed = world.t;
    if (!c.wall || c.wall.name === "side" || c.hit) {
      for (const o of [a, b]) if (o) o.touched = true;
    }
  }

  const tangentScale = rule.mu;
  // Resting contacts start from what held them up in the last step; without that a pile creeps.
  const known = rule.inertia && rule.reaction ? world.contacts : null;
  for (const c of list) {
    c.key = c.b ? `${c.a.id}/${c.b.id}` : `${c.a.id}/${c.nx},${c.ny}`;
    const last = c.hit || !known ? null : known.get(c.key);
    if (!last) continue;
    c.jn = last.jn;
    c.jt = tangentScale > 0 ? Math.min(tangentScale * c.mu * c.jn, Math.max(-tangentScale * c.mu * c.jn, last.jt)) : 0;
    impulse(world, c, c.jn, c.nx, c.ny);
    if (c.jt !== 0) impulse(world, c, c.jt, -c.ny, c.nx);
  }
  for (let i = 0; i < ITERATIONS; i += 1) {
    for (const c of list) {
      const dn = (c.target - relative(c, c.nx, c.ny)) * c.kn;
      const jn = Math.max(0, c.jn + dn);
      if (jn !== c.jn) impulse(world, c, jn - c.jn, c.nx, c.ny);
      c.jn = jn;
      if (tangentScale > 0) {
        const tx = -c.ny;
        const ty = c.nx;
        const limit = tangentScale * c.mu * c.jn;
        const jt = Math.min(limit, Math.max(-limit, c.jt - relative(c, tx, ty) * c.kt));
        if (jt !== c.jt) impulse(world, c, jt - c.jt, tx, ty);
        c.jt = jt;
      }
    }
  }
  // The flight above moved things as if nothing held them. Those that only rest get the mean of the
  // speeds before and after instead, so that a thing at rest does not sink a little in every step.
  for (const o of world.objects) {
    if (rule.inertia && !o.hit) {
      o.x += 0.5 * (o.vx - o.preVx) * dt;
      o.y += 0.5 * (o.vy - o.preVy) * dt;
    }
  }
  world.contacts = new Map(list.filter((c) => !c.hit).map((c) => [c.key, { jn: c.jn, jt: c.jt }]));
  for (const c of list) {
    if (tangentScale > 0) {
      for (const [o, i] of [[c.a, c.ia], [c.b, c.ib]]) {
        if (!o || !i || o.w === 0) continue;
        const brake = Math.min(Math.abs(o.w), tangentScale * o.crr * o.r * c.jn * i);
        o.w -= Math.sign(o.w) * brake;
      }
    }
    // Resting contacts are eased apart; a bouncing pair leaves by itself.
    const out = relative(c, c.nx, c.ny);
    const healing = world.heal > 0;
    if (c.depth > SLOP && (out * dt < c.depth - SLOP) && (out < slow || healing)) {
      const move = Math.min(0.05, (rule.inertia ? 0.3 : 0.8) * (c.depth - SLOP)) * c.kn;
      if (c.ma + c.mb > 0) {
        c.a.x += c.nx * move * c.ma;
        c.a.y += c.ny * move * c.ma;
        if (c.b) {
          c.b.x -= c.nx * move * c.mb;
          c.b.y -= c.ny * move * c.mb;
        }
      }
    }
  }
  let after = 0;
  for (const o of world.objects) after += energyOf(o, rule.g);
  const lost = before - after;
  // Where the difference goes: into heat when the books must balance; to the hand or to the repair
  // of overlaps when those did the work; and nowhere at all when a law is off.
  if (world.heal > 0 || (held !== null && lost < 0)) world.base -= lost;
  else if (rule.bounce === null && rule.inertia && (rule.reaction || lost > 0)) world.heat += lost;
}

/** Objects that left the room (solidity off) are brought back to the side they fall from. */
function bringBack(world, rule) {
  for (const o of world.objects) {
    const sideways = o.x < -OUTSIDE || o.x > ROOM.width + OUTSIDE;
    const updown = o.y < -OUTSIDE || o.y > ROOM.height + OUTSIDE;
    if (!sideways && !updown) continue;
    const before = energyOf(o, rule.g);
    if (sideways) o.x = o.x < 0 ? ROOM.width + OUTSIDE * 0.9 : -OUTSIDE * 0.9;
    if (updown) {
      o.x = Math.min(ROOM.width - 1, Math.max(1, o.x));
      o.y = rule.g >= 0 ? ROOM.height - o.r - 0.05 : o.r + 0.05;
      o.vx = 0;
      o.vy = 0;
      o.w = 0;
      world.returned += 1;
      o.landed = null;
      o.dropY = o.y;
    }
    world.base += energyOf(o, rule.g) - before;
  }
}

/** Solidity is back: everything is put inside the room again, and overlaps are eased apart. */
function heal(world, rule) {
  world.heal = 1;
  for (const o of world.objects) {
    const before = energyOf(o, rule.g);
    o.x = Math.min(ROOM.width - o.r, Math.max(o.r, o.x));
    o.y = Math.min(ROOM.height - o.r, Math.max(o.r, o.y));
    world.base += energyOf(o, rule.g) - before;
  }
}

function limit(o) {
  for (const key of ["x", "y", "vx", "vy", "w", "angle"]) if (!Number.isFinite(o[key])) o[key] = key === "x" || key === "y" ? 1 : 0;
  const speed = speedOf(o);
  if (speed > MAX_SPEED) {
    o.vx *= MAX_SPEED / speed;
    o.vy *= MAX_SPEED / speed;
  }
  const spin = MAX_SPEED / o.r;
  if (Math.abs(o.w) > spin) o.w = Math.sign(o.w) * spin;
  if (Math.abs(o.angle) > 1e4) o.angle %= 2 * Math.PI;
}

/** One physics step (STEP seconds), in place. */
export function step(world, laws) {
  const rule = rules(laws);
  setGravity(world, rule.g);
  for (const o of world.objects) {
    o.touched = false;
    flight(world, o, rule, STEP);
  }
  world.t += STEP;
  if (rule.solid) {
    if (!world.wasSolid) heal(world, rule);
    contacts(world, rule, STEP);
    if (world.heal > 0) world.heal = Math.max(0, world.heal - STEP);
  } else {
    bringBack(world, rule);
  }
  world.wasSolid = rule.solid;
  let kinetic = 0;
  for (const o of world.objects) {
    limit(o);
    kinetic += kineticOf(o);
    if (o.touched) {
      o.run = 0;
      o.runV = speedOf(o);
    } else o.run += speedOf(o) * STEP;
  }
  world.maxKinetic = Math.max(world.maxKinetic, kinetic);
}

// --- What the visitor's hand does -------------------------------------------------------------------------

/** Runs `change` and books the energy it adds or removes as the hand's work. */
function byHand(world, change) {
  const before = totals(world).total;
  const result = change();
  world.base += totals(world).total - before;
  return result;
}
export const find = (world, id) => world.objects.find((o) => o.id === id) ?? null;

/** Adds an object in a free spot near (x, y). Returns it, or null when the room is full. */
export function add(world, name, x = ROOM.width / 2, y = ROOM.height * 0.7) {
  if (!ADDABLE.includes(name) || world.objects.length >= MAX_OBJECTS) return null;
  const { r } = KINDS[name];
  const inside = (v, max) => Math.min(max - r, Math.max(r, Number.isFinite(v) ? v : max / 2));
  const cx = inside(x, ROOM.width);
  const cy = inside(y, ROOM.height);
  const spots = [];
  // The wanted spot, rings of growing size around it, then the whole room from the top.
  for (let i = 0; i < 32; i += 1) {
    const radius = i === 0 ? 0 : 0.7 * Math.ceil(i / 8);
    spots.push([cx + radius * Math.cos(i * 0.785), cy + radius * Math.sin(i * 0.785)]);
  }
  for (let gy = ROOM.height - r; gy > 0; gy -= 2 * r + 0.05) for (let gx = r; gx < ROOM.width; gx += 2 * r + 0.05) spots.push([gx, gy]);
  let best = { x: cx, y: cy, free: -Infinity };
  for (const [sx, sy] of spots) {
    const spot = { x: inside(sx, ROOM.width), y: inside(sy, ROOM.height) };
    spot.free = Math.min(1, ...world.objects.map((o) => Math.hypot(o.x - spot.x, o.y - spot.y) - o.r - r));
    if (spot.free > best.free) best = spot;
    if (spot.free > 0.02) break;
  }
  return byHand(world, () => put(world, name, best.x, best.y));
}

export function remove(world, id) {
  if (!find(world, id)) return false;
  byHand(world, () => {
    world.objects = world.objects.filter((o) => o.id !== id);
  });
  if (world.grab?.id === id) world.grab = null;
  return true;
}

export function clear(world) {
  byHand(world, () => {
    world.objects = [];
  });
  world.grab = null;
}

/** A push in direction (dx, dy), each −1, 0 or 1. */
export function push(world, id, dx, dy) {
  const o = find(world, id);
  if (!o) return false;
  byHand(world, () => {
    o.vx += dx * PUSH_SPEED;
    o.vy += dy * PUSH_SPEED;
    limit(o);
  });
  o.push = { x: dx, y: dy, left: PUSH_TIME };
  o.run = 0;
  o.runV = speedOf(o);
  return true;
}

/** Takes hold of an object, or moves the hand that holds it. */
export function grab(world, id, x, y) {
  const o = find(world, id);
  if (!o || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  world.grab = { id, x: Math.min(ROOM.width - o.r, Math.max(o.r, x)), y: Math.min(ROOM.height - o.r, Math.max(o.r, y)) };
  return true;
}

/** While paused the held object is simply put where the hand is. */
export function place(world, id, x, y) {
  if (!grab(world, id, x, y)) return false;
  const o = find(world, id);
  byHand(world, () => {
    o.x = world.grab.x;
    o.y = world.grab.y;
    o.vx = 0;
    o.vy = 0;
    o.w = 0;
  });
  o.landed = null;
  o.dropY = o.y;
  return true;
}

/** Lets go. With (vx, vy) the object gets that speed (a throw while paused). */
export function release(world, vx = null, vy = null) {
  const o = world.grab ? find(world, world.grab.id) : null;
  world.grab = null;
  if (!o || !Number.isFinite(vx) || !Number.isFinite(vy) || vx === null || vy === null) return;
  byHand(world, () => {
    const speed = Math.hypot(vx, vy);
    const f = speed > GRAB_MAX ? GRAB_MAX / speed : 1;
    o.vx = vx * f;
    o.vy = vy * f;
  });
  o.runV = speedOf(o);
  o.run = 0;
}
