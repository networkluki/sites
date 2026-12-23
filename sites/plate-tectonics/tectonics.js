// The plate boundary seen from the side: a simple model in kilometres and millions of years. Pure and
// deterministic. What is computed from formulas: distance = speed × time, the age of new sea floor, its
// depth from its age, crust volume that is kept when mountains fold, and floating crust (isostasy).
// What is only schematic: the shape of the sinking plate, the size of the volcanoes and the earthquakes.
//
// x runs from left to right and is 0 at the edge of the right plate; the left plate ends at -width,
// where width is the floor between them. Depths are positive downwards, heights positive upwards.
import { makeRandom } from "./prng.js?v=7074266cf0";

export const STARTS = Object.freeze({
  rift: Object.freeze({ left: "continent", right: "continent", gap: 0 }),
  sea: Object.freeze({ left: "continent", right: "continent", gap: 600 }),
  margin: Object.freeze({ left: "ocean", right: "continent", gap: 0 }),
  ocean: Object.freeze({ left: "ocean", right: "ocean", gap: 0 }),
});
export const START_IDS = Object.freeze(Object.keys(STARTS));
export const MOTIONS = Object.freeze(["apart", "together", "past"]);
export const SPEED = Object.freeze({ min: 1, max: 18, step: 1, def: 5 }); // cm per year
export const AGE = Object.freeze({ min: 10, max: 180, step: 10, left: 100, right: 40 }); // million years
export const DT = 0.05; // million years per model step
export const T_MAX = 200; // no sea floor today is much older than 180 million years
export const MOVE_MAX = 8000; // km
export const MAX_QUAKES = 90;

export const CRUST = Object.freeze({ ocean: 7, continent: 35, max: 70 }); // km thick
export const DENSITY = Object.freeze({ crust: 2.8, mantle: 3.3 });
export const FREEBOARD = 0.5; // height of normal continental crust above the sea, km
export const RIFT_WIDTH = 100; // the zone that stretches
export const BREAK_AT = 15; // the crust tears when it is stretched this thin, km
export const STRETCH_MAX = (RIFT_WIDTH * CRUST.continent) / BREAK_AT - RIFT_WIDTH;
export const OROGEN_WIDTH = 400; // the zone that folds at first
export const DIP = Math.PI / 4; // 45 degrees
export const BEND = 250; // radius of the bend at the trench, km
export const MELT_DEPTH = 105; // depth of the plate under the volcanoes (world average), km
export const DEEPEST = 700; // no earthquakes below this, km
const RELIEF = 1 - DENSITY.crust / DENSITY.mantle;

/** cm per year × million years → km. */
export const travelled = (cmPerYear, millionYears) => cmPerYear * millionYears * 10;
/** Depth of the sea floor in km from its age in million years (Parsons & Sclater 1977). */
export function floorDepth(age) {
  const t = Math.max(0, age);
  return Math.min(2.5 + 0.35 * Math.sqrt(t), 6.4 - 3.2 * Math.exp(-t / 62.8));
}
/** Thickness of the cooled, stiff plate under the ocean in km: 2.32 √(κt), at most 100 km. */
export const plateThickness = (age) => Math.min(100, Math.max(CRUST.ocean, 2.32 * Math.sqrt(1e-6 * Math.max(0, age) * 3.15576e13) / 1000));
/** Height of floating continental crust above the sea from its thickness, in km (Airy isostasy). */
export const crustHeight = (thickness) => FREEBOARD + (thickness - CRUST.continent) * RELIEF;
/** Thickness and width of a mountain belt after `shortening` km: the crust is folded, none is lost. */
export function orogen(shortening) {
  const s = Math.max(0, shortening);
  const thick = Math.min(CRUST.max, (CRUST.continent * (OROGEN_WIDTH + s)) / OROGEN_WIDTH);
  return { thick, width: (CRUST.continent * (OROGEN_WIDTH + s)) / thick };
}
/** Where the top of the sinking plate is after `s` km along it from the trench: { x, z }. */
export function slabPoint(s) {
  const bend = BEND * DIP;
  if (s <= bend) return { x: BEND * Math.sin(s / BEND), z: BEND * (1 - Math.cos(s / BEND)) };
  return { x: BEND * Math.sin(DIP) + (s - bend) * Math.cos(DIP), z: BEND * (1 - Math.cos(DIP)) + (s - bend) * Math.sin(DIP) };
}
/** Length along the plate down to a depth. */
export function slabLength(depth) {
  const edge = BEND * (1 - Math.cos(DIP));
  return depth <= edge ? BEND * Math.acos(1 - Math.max(0, depth) / BEND) : BEND * DIP + (depth - edge) / Math.sin(DIP);
}
export const MELT_LENGTH = slabLength(MELT_DEPTH);
export const ARC_X = slabPoint(MELT_LENGTH).x; // from the trench to the volcanoes, km
const DEEP_LENGTH = slabLength(DEEPEST);

export const clampSpeed = (v) => (Number.isFinite(v) ? Math.min(SPEED.max, Math.max(SPEED.min, Math.round(v))) : SPEED.def);
export const clampAge = (v, def = AGE.left) => (Number.isFinite(v) ? Math.min(AGE.max, Math.max(AGE.min, Math.round(v / AGE.step) * AGE.step)) : def);

export function makeWorld({ start = "rift", ageLeft = AGE.left, ageRight = AGE.right, seed = 1 } = {}) {
  const set = STARTS[start];
  if (!set) throw new RangeError("unknown start");
  const floor = [];
  let ridge = null;
  if (set.gap) {
    // An ocean that opened earlier, at 6 cm per year: the oldest floor is at the coasts.
    const n = 15;
    const w = set.gap / (2 * n);
    const year = w / travelled(3, 1);
    for (let i = n; i > 0; i -= 1) floor.push({ w, a: -i * year, b: -(i - 1) * year });
    for (let i = 0; i < n; i += 1) floor.push({ w, a: -i * year, b: -(i + 1) * year });
    ridge = n;
  }
  return {
    start, t: 0, moved: 0, offset: 0,
    left: { kind: set.left, age: clampAge(ageLeft) }, right: { kind: set.right, age: clampAge(ageRight, AGE.right) },
    floor, ridge, // cells from left to right { w, a, b }: width, and time of birth at the left and right end
    stretch: 0, // how far a continent has been pulled out before it tears, km
    slab: null, // { from: "left" | "right", length } while a plate sinks
    relics: [], // plates that broke off: { from, x, length, sunk }
    arc: 0, // km that sank after the plate had reached the melting depth
    arcSide: null,
    sunk: 0, shortening: 0,
    quakes: [], quakeId: 0, log: [],
    best: { width: 0, quake: 0, thick: 0, oldest: 0, opened: 0 },
    due: 0, random: makeRandom(seed),
  };
}

/** Width of the floor between the plates, km. */
export const floorWidth = (world) => world.floor.reduce((sum, c) => sum + c.w, 0);
/** Position of the spreading ridge, or null. */
export const ridgeX = (world) => (world.ridge === null ? null : -world.floor.slice(world.ridge).reduce((sum, c) => sum + c.w, 0));
/** Age of the floor between the plates at x (-width … 0), or null outside. */
export function floorAge(world, x) {
  let left = -floorWidth(world);
  if (x < left || x > 0) return null;
  for (const c of world.floor) {
    if (x <= left + c.w) return world.t - (c.a + ((c.b - c.a) * (x - left)) / (c.w || 1));
    left += c.w;
  }
  const last = world.floor[world.floor.length - 1];
  return last ? world.t - last.b : null;
}
/** Which plate sinks: the ocean under the continent, else the older (colder, heavier) one. */
export function sinkingSide(world) {
  if (world.left.kind === "ocean" && world.right.kind === "ocean") return world.right.age > world.left.age ? "right" : "left";
  return "left";
}
export const trenchX = (world) => (world.slab?.from === "right" ? -floorWidth(world) : 0);
export const collides = (world) => world.left.kind === "continent" && world.right.kind === "continent";
/** What the boundary is right now: one of the keys of SITUATIONS. */
export const SITUATIONS = Object.freeze(["rift", "youngSea", "spreading", "oceanOcean", "oceanContinent", "closing", "collision", "sliding"]);
export function situation(world, motion) {
  if (motion === "past") return "sliding";
  const width = floorWidth(world);
  if (motion === "apart") {
    if (collides(world) && width === 0) return "rift";
    return collides(world) && width < 400 ? "youngSea" : "spreading";
  }
  if (!collides(world)) return world.right.kind === "continent" ? "oceanContinent" : "oceanOcean";
  return width > 0 || world.stretch > 0 ? "closing" : "collision";
}

const note = (world, id) => {
  if (!world.log.some((e) => e.id === id)) world.log.push({ id, t: world.t });
};

function pullApart(world, km, dt) {
  if (world.slab) {
    world.relics = [{ from: world.slab.from, length: world.slab.length, x: trenchX(world), sunk: 0 }];
    world.slab = null;
    world.arc = 0;
    note(world, "breakoff");
  }
  if (collides(world) && world.floor.length === 0) {
    note(world, "rift");
    const stretched = Math.min(km, STRETCH_MAX - world.stretch);
    world.stretch += stretched;
    if (crustHeight(stretchedThickness(world.stretch)) < 0) note(world, "sea");
    km -= stretched; // what is left of the step becomes sea floor
    if (km < 1e-9) return;
    world.stretch = STRETCH_MAX;
    note(world, "ocean");
  }
  if (world.ridge === null) {
    world.ridge = world.arcSide === "right" || !world.floor.length || sinkingSide(world) === "left" ? world.floor.length : 0;
  }
  note(world, "ridge");
  const [now, before, half] = [world.t + dt, world.t, km / 2];
  const l = world.floor[world.ridge - 1];
  if (l && l.w < 10 && l.b === before) Object.assign(l, { w: l.w + half, b: now });
  else {
    world.floor.splice(world.ridge, 0, { w: half, a: before, b: now });
    world.ridge += 1;
  }
  const r = world.floor[world.ridge];
  if (r && r.w < 10 && r.a === before) Object.assign(r, { w: r.w + half, a: now });
  else world.floor.splice(world.ridge, 0, { w: half, a: now, b: before });
  world.best.opened += km;
}

/** Takes `km` of floor away at the trench; returns what was not there to take. */
function swallow(world, km, from) {
  let rest = km;
  while (rest > 0 && world.floor.length) {
    const right = from === "left"; // the left plate sinks at its right end
    const cell = right ? world.floor[world.floor.length - 1] : world.floor[0];
    if (cell.w <= rest + 1e-9) {
      rest = Math.max(0, rest - cell.w);
      if (right) world.floor.pop();
      else {
        world.floor.shift();
        if (world.ridge !== null) world.ridge -= 1;
      }
    } else {
      const part = rest / cell.w;
      if (right) cell.b -= (cell.b - cell.a) * part;
      else cell.a += (cell.b - cell.a) * part;
      cell.w -= rest;
      rest = 0;
    }
  }
  if (world.ridge !== null && (world.ridge < 0 || world.ridge > world.floor.length || !world.floor.length)) world.ridge = null;
  return rest;
}

function pushTogether(world, km) {
  let rest = km;
  const from = sinkingSide(world);
  if (world.floor.length || !collides(world)) {
    if (!world.slab) {
      world.slab = { from, length: 0 };
      world.arcSide = from === "left" ? "right" : "left";
      note(world, "trench");
    }
    rest = swallow(world, km, from);
    if (!collides(world)) rest = 0; // the old plate goes on sinking: it is as wide as needed
    const sunk = km - rest;
    const before = world.slab.length;
    world.slab.length += sunk;
    world.sunk += sunk;
    world.arc += Math.max(0, world.slab.length - Math.max(MELT_LENGTH, before));
    if (world.arc > 0) note(world, "arc");
    const over = overridingKind(world);
    if (over === "ocean" && arcTop(world) > 0) note(world, "island");
  }
  if (rest > 0 && world.stretch > 0) {
    const back = Math.min(rest, world.stretch);
    world.stretch -= back;
    rest -= back;
  }
  if (rest > 0) {
    if (world.shortening === 0) note(world, "collision");
    if (world.best.opened >= 300 && world.floor.length === 0) note(world, "cycle");
    world.shortening += rest;
    if (world.slab && world.shortening > 100) {
      world.relics = [{ from: world.slab.from, length: world.slab.length, x: 0, sunk: 0 }];
      world.slab = null;
      world.arc = 0;
      note(world, "breakoff");
    }
    if (orogen(world.shortening).thick >= CRUST.max - 1e-9) note(world, "thickest");
  }
}
export const overridingKind = (world) => (world.arcSide === "left" ? world.left.kind : world.right.kind);

const stretchedThickness = (stretch) => (CRUST.continent * RIFT_WIDTH) / (RIFT_WIDTH + stretch);

// --- Earthquakes: a small, made-up sample with depths and sizes that suit each kind of boundary ---
export const depthClass = (z) => (z < 70 ? "shallow" : z < 300 ? "middle" : "deep");
/** A magnitude from 5 up to `max`, where each step up is ten times rarer. */
export const pickMagnitude = (u, max) => 5 - Math.log10(1 - u * (1 - 10 ** -(max - 5)));
function shake(world, motion) {
  const r = world.random;
  const width = floorWidth(world);
  let quake = null;
  const under = (x) => Math.max(0, -ground(world, x).top); // depths are counted from the sea surface
  const spread = (km) => (r() - 0.5) * 2 * km;
  if (motion === "past") {
    const at = world.ridge !== null ? ridgeX(world) : world.slab ? trenchX(world) : 0;
    quake = { x: at + spread(6), z: Math.min(20, under(at) + 1 + 19 * r()), m: pickMagnitude(r(), 8) };
  } else if (motion === "apart") {
    if (width === 0) quake = { x: spread((RIFT_WIDTH + world.stretch) / 2), z: 2 + 18 * r(), m: pickMagnitude(r(), 7) };
    else quake = { x: ridgeX(world) + spread(12), z: under(ridgeX(world)) + 1 + 8 * r(), m: pickMagnitude(r(), 6.5) };
  } else if (world.slab && (world.shortening === 0 || r() < 0.4)) {
    const s = Math.min(world.slab.length, DEEP_LENGTH - 25) * r() ** 1.4;
    const p = slabPoint(s);
    const z = Math.min(DEEPEST, under(trenchX(world)) + p.z + 1 + 11 * r());
    quake = { x: trenchX(world) + (world.slab.from === "left" ? p.x : -p.x), z, m: pickMagnitude(r(), z < 60 ? 9.5 : 8.3) };
  } else if (world.shortening > 0) {
    quake = { x: spread(orogen(world.shortening).width / 2), z: 4 + 36 * r(), m: pickMagnitude(r(), 8.6) };
  }
  if (!quake) return;
  world.quakeId += 1;
  world.quakes.push({ ...quake, y: r(), t: world.t, id: world.quakeId });
  if (world.quakes.length > MAX_QUAKES) world.quakes.shift();
  world.best.quake = Math.max(world.best.quake, quake.z);
  if (quake.z > 300) note(world, "deepQuake");
}

export const finished = (world) => world.t >= T_MAX - 1e-9 || world.moved >= MOVE_MAX - 1e-9;

/** Moves the plates `count` steps of DT with a speed in cm per year. */
export function stepWorld(world, motion, speed, count = 1) {
  if (!MOTIONS.includes(motion)) throw new RangeError("unknown motion");
  const v = clampSpeed(speed);
  for (let i = 0; i < count && !finished(world); i += 1) {
    const dt = Math.min(DT, T_MAX - world.t);
    const km = Math.min(travelled(v, dt), MOVE_MAX - world.moved);
    const widthBefore = floorWidth(world);
    if (motion === "apart") pullApart(world, km, dt);
    else if (motion === "together") pushTogether(world, km);
    else {
      world.offset += km;
      if (world.offset >= 100) note(world, "slide");
    }
    world.t += dt;
    world.moved += km;
    // Quakes keep their place on the plate they are in; those at the ridge move with the right plate's edge.
    const shift = floorWidth(world) - widthBefore;
    for (const q of world.quakes) if (motion === "apart" && q.x < (ridgeX(world) ?? 0)) q.x -= shift;
    for (const relic of world.relics) relic.sunk += 50 * dt; // 5 cm per year straight down
    world.relics = world.relics.filter((r) => r.sunk < 900);
    world.due += 0.45 * v * dt;
    while (world.due >= 1) {
      world.due -= 1;
      shake(world, motion);
    }
    const { best } = world;
    best.width = Math.max(best.width, floorWidth(world));
    best.thick = Math.max(best.thick, thickestCrust(world));
    best.oldest = Math.max(best.oldest, oldestFloor(world));
  }
  return world;
}

/** Age of the oldest floor that was made during the run (not what was there at the start). */
export function oldestFloor(world) {
  let oldest = 0;
  for (const c of world.floor) for (const born of [c.a, c.b]) if (born >= 0) oldest = Math.max(oldest, world.t - born);
  return oldest;
}

// --- The shape of the ground, for the picture and the readings ---
const ramp = (x, from, to) => Math.min(1, Math.max(0, (x - from) / (to - from)));
const bump = (d, w) => Math.exp(-((d / w) ** 2));
/** How far the volcanoes have grown, 0 … 1. */
export const arcGrowth = (world) => 1 - Math.exp(-world.arc / (overridingKind(world) === "ocean" ? 350 : 1200));
/** Height of the top of an island volcano, km (negative: still under water). */
function arcTop(world) {
  const base = -floorDepth(baseAge(world, world.arcSide ?? "right"));
  return base + (1.8 - base) * arcGrowth(world);
}
const baseAge = (world, side) => world[side].age + world.t;

/** Thickness of continental crust u km in from the edge of a plate. */
export function continentThickness(world, side, u) {
  let thick = CRUST.continent;
  if (world.shortening > 0) {
    // The edge of the belt slopes over 80 km around its middle, so that the volume stays right.
    const { thick: high, width } = orogen(world.shortening);
    thick += (high - thick) * (1 - ramp(u, width / 2 - 40, width / 2 + 40));
  }
  if (world.arcSide === side && world.arc > 0) thick += 30 * arcGrowth(world) * bump(u - ARC_X, 90) * (1 - ramp(thick, 60, 70));
  if (world.stretch > 0) {
    const reach = (RIFT_WIDTH + world.stretch) / 2;
    if (world.floor.length === 0) thick *= 1 + (stretchedThickness(world.stretch) / CRUST.continent - 1) * (1 - ramp(u, reach - 25, reach + 25));
    else thick *= BREAK_AT / CRUST.continent + (1 - BREAK_AT / CRUST.continent) * ramp(u, 0, reach * 2 - RIFT_WIDTH * 0.5);
  }
  return Math.min(CRUST.max + 5, thick);
}
/**
 * The ground at x: { kind: "continent" | "ocean", top (height above the sea, km), crust (thickness, km),
 * plate (thickness of the whole plate, km), age (of ocean floor, else null), side }.
 */
export function ground(world, x) {
  const width = floorWidth(world);
  const side = x >= 0 ? "right" : x <= -width ? "left" : null;
  const trench = world.slab ? trenchX(world) : null;
  const dip = (d) => (world.slab ? Math.min(1, world.slab.length / 80) * d : 0);
  if (side && world[side].kind === "continent") {
    const u = side === "right" ? x : -width - x;
    const crust = continentThickness(world, side, u);
    let top = crustHeight(crust);
    if (world.arcSide === side && world.arc > 0) top += 1.4 * arcGrowth(world) * Math.max(0, 1 - Math.abs(u - ARC_X) / 22);
    // The coast slopes down to the floor next to it.
    const beside = world.floor.length || world[side === "right" ? "left" : "right"].kind === "ocean";
    if (beside && !(world.stretch > 0)) {
      const next = side === "right" ? -floorDepth(world.floor.length ? floorAge(world, 0) : baseAge(world, "left")) : -floorDepth(floorAge(world, -width) ?? 0);
      const low = trench !== null && ((side === "right" && trench === 0) || (side === "left" && trench === -width && world.slab.from === "right")) ? next - dip(3.5) : next;
      top = low + (top - low) * ramp(u, 0, 70);
    } else if (trench === 0 && side === "right" && world.floor.length) top -= dip(3.5) * (1 - ramp(u, 0, 70));
    return { kind: "continent", top, crust, plate: Math.max(120, crust + 50), age: null, side };
  }
  const age = side ? baseAge(world, side) : (floorAge(world, x) ?? 0);
  let top = -floorDepth(age);
  let crust = CRUST.ocean;
  if (side && world.arcSide === side && world.arc > 0) {
    const u = side === "right" ? x : -width - x;
    const g = Math.max(0, 1 - Math.abs(u - ARC_X) / 55);
    top += (arcTop(world) - top) * g ** 1.5;
    crust += 14 * arcGrowth(world) * bump(u - ARC_X, 60);
  }
  if (trench !== null) {
    const d = Math.abs(x - trench);
    const sinking = world.slab.from === "left" ? x <= trench : x >= trench;
    top -= dip(3.5) * Math.exp(-d / (sinking ? 45 : 25));
  }
  return { kind: "ocean", top, crust, plate: plateThickness(age), age, side };
}

export function thickestCrust(world) {
  if (world.left.kind === "ocean" && world.right.kind === "ocean") return CRUST.ocean + (world.arc > 0 ? 14 * arcGrowth(world) : 0);
  let most = 0;
  for (const side of ["left", "right"]) if (world[side].kind === "continent") for (const u of [0, ARC_X, 600]) most = Math.max(most, continentThickness(world, side, u));
  return most;
}
/** How deep the sinking plate reaches, km (0 without one). */
export const slabDepth = (world) => (world.slab ? slabPoint(world.slab.length).z : 0);
/** The part of the world to show, [left, right] in km; the deep view follows the sinking plate. */
export function viewRange(world, deep = false) {
  const width = floorWidth(world);
  const reach = deep && world.slab ? Math.max(450, Math.min(900, slabPoint(world.slab.length).x + 80)) : 450;
  const left = world.slab?.from === "right";
  return [Math.min(-450, -width - 280, left ? -width - reach : 0), left ? 450 : reach];
}
