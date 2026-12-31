// A small forest: plants on a grid, and animals that eat, breed, flee and starve. One step is one week.
import { dice } from "./paint.js?v=df09eb2d81";

export const W = 48;
export const H = 30;
export const YEAR = 52;
export const KEYS = Object.freeze(["grass", "trees", "hare", "deer", "fox", "wolf"]);
/**
 * eat: energy needed per week. full: the most it can store. birth: what it needs before it has young, young: how many,
 * age: weeks it can live, go: squares per week, see: how far it notices prey, room and far: how many of its own kind it
 * stands within that distance before it stops breeding.
 */
export const KINDS = Object.freeze({
  hare: { eat: 0.04, full: 1, birth: 0.7, young: 2, chance: 0.096, age: 170, go: 1.1, see: 1, room: 16, far: 4, most: 900 },
  deer: { eat: 0.045, full: 1.6, birth: 1.1, young: 1, chance: 0.035, age: 520, go: 1.2, see: 1, room: 29, far: 7, most: 500 },
  fox: { eat: 0.033, full: 1.6, birth: 1, young: 2, chance: 0.03, age: 300, go: 2, see: 5, room: 1.6, far: 7, prey: { hare: [0.19, 0.55] }, most: 90 },
  wolf: { eat: 0.035, full: 4, birth: 2.4, young: 2, chance: 0.02, age: 420, go: 2.6, see: 8, room: 4.8, far: 12, prey: { deer: [0.18, 2.2], hare: [0.03, 0.4] }, most: 60 },
});
export const ANIMALS = Object.freeze(Object.keys(KINDS));
/** What the forest begins with. */
export const STARTS = Object.freeze({
  whole: { hare: 130, deer: 60, fox: 12, wolf: 9 },
  noWolf: { hare: 130, deer: 60, fox: 12, wolf: 0 },
  plants: { hare: 0, deer: 0, fox: 0, wolf: 0 },
  hares: { hare: 60, deer: 0, fox: 0, wolf: 0 },
  hunters: { hare: 0, deer: 0, fox: 14, wolf: 10 },
});
const BROWSE = 0.1; // how much of the young trees a deer takes in a week where they are dense
const cell = (x, y) => Math.floor(y) * W + Math.floor(x);
/** The lake, where nothing grows and nobody walks. */
export const wet = (x, y) => ((x - 34) / 7) ** 2 + ((y - 9) / 3.6) ** 2 < 1 || ((x - 29) / 3.4) ** 2 + ((y - 11.5) / 2.2) ** 2 < 1;
const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !wet(Math.floor(x) + 0.5, Math.floor(y) + 0.5);
/** How well plants grow: nothing in the middle of winter, most in the middle of summer. */
export const summer = (week) => Math.max(0, Math.sin(((week % YEAR) / YEAR - 0.18) * 2 * Math.PI) * 0.75 + 0.35);

export function makeForest({ start = STARTS.whole, seed = 1, winter = false } = {}) {
  const random = dice(seed);
  const land = [];
  for (let i = 0; i < W * H; i += 1) if (!wet((i % W) + 0.5, Math.floor(i / W) + 0.5)) land.push(i);
  const f = { week: 14, grass: new Float32Array(W * H), trees: new Float32Array(W * H), animals: [], winter, dry: 0, log: [], events: [], eaten: 0, land: land.length };
  for (const i of land) {
    f.grass[i] = 0.35 + random() * 0.4;
    f.trees[i] = 0.25 + random() * 0.5;
  }
  let ids = 0;
  const put = (kind, x, y, energy, age) => {
    ids += 1;
    f.animals.push({ id: ids, kind, x, y, px: x, py: y, e: energy, age, turn: random() * 6.283 });
  };
  /** Lets n animals of a kind into the forest, near a place or anywhere. */
  f.add = (kind, n, at = null) => {
    const k = KINDS[kind];
    let left = Math.min(n, k.most - f.count(kind));
    for (let tries = 0; left > 0 && tries < 4000; tries += 1) {
      const [x, y] = at ? [at[0] + (random() - 0.5) * 5, at[1] + (random() - 0.5) * 5] : [random() * W, random() * H];
      if (!inside(x, y)) continue;
      put(kind, x, y, k.full * (0.5 + random() * 0.3), random() * k.age * 0.5);
      left -= 1;
    }
  };
  f.count = (kind) => {
    let n = 0;
    for (const a of f.animals) if (a.kind === kind) n += 1;
    return n;
  };
  f.remove = (kind) => {
    f.animals = f.animals.filter((a) => a.kind !== kind);
  };
  const cover = (plants) => land.reduce((s, i) => s + plants[i], 0) / land.length;
  f.now = () => ({ grass: cover(f.grass) * 100, trees: cover(f.trees) * 100, hare: f.count("hare"), deer: f.count("deer"), fox: f.count("fox"), wolf: f.count("wolf") });
  /** Plants young trees or grass around a place, or clears everything there. */
  f.plant = (what, [x, y], r = 3) => {
    for (const i of land) if (Math.hypot((i % W) + 0.5 - x, Math.floor(i / W) + 0.5 - y) < r) {
      if (what === "fire") f.trees[i] = f.grass[i] = 0.02;
      else f[what][i] = Math.max(f[what][i], 0.8);
    }
  };
  for (const [kind, n] of Object.entries(start)) f.add(kind, n);
  const walk = (a, dx, dy, go) => {
    const d = Math.hypot(dx, dy) || 1;
    const [x, y] = [a.x + (dx / d) * go, a.y + (dy / d) * go];
    if (inside(x, y)) [a.x, a.y] = [x, y];
    else a.turn = random() * 6.283;
  };
  const roam = (a, go) => {
    a.turn += (random() - 0.5) * 1.6;
    walk(a, Math.cos(a.turn), Math.sin(a.turn), go);
  };
  const graze = (a, k) => {
    // Looks at a few squares nearby and goes to the best food.
    let best = -1;
    let to = null;
    for (let n = 0; n < 5; n += 1) {
      const [x, y] = n ? [a.x + (random() - 0.5) * 4, a.y + (random() - 0.5) * 4] : [a.x, a.y];
      if (!inside(x, y)) continue;
      const i = cell(x, y);
      const food = a.kind === "deer" ? f.trees[i] * 0.7 + f.grass[i] : f.grass[i] + f.trees[i] * 0.5;
      if (food > best) [best, to] = [food, [x, y]];
    }
    if (to && (to[0] !== a.x || to[1] !== a.y)) walk(a, to[0] - a.x, to[1] - a.y, Math.min(k.go, Math.hypot(to[0] - a.x, to[1] - a.y)));
    else roam(a, k.go * 0.3);
    const i = cell(a.x, a.y);
    const want = Math.min(k.full - a.e, a.kind === "deer" ? 0.13 : 0.1);
    if (want <= 0) return;
    if (a.kind === "deer") {
      // The fewer young trees there are, the harder they are to find.
      const leaves = Math.min(want, BROWSE * f.trees[i] ** 1.6);
      f.trees[i] -= leaves * 1.6;
      const straw = Math.min(want - leaves, Math.max(0, f.grass[i] - 0.05) * 0.4);
      f.grass[i] -= straw;
      a.e += leaves + straw * 0.8;
    } else {
      const straw = Math.min(want, Math.max(0, f.grass[i] - 0.05) * 0.5);
      f.grass[i] -= straw * 0.7;
      a.e += straw;
    }
  };
  const hunt = (a, k, near) => {
    if (a.e > k.full * 0.8) {
      roam(a, k.go * 0.4);
      return;
    }
    let prey = null;
    let close = k.see;
    near(a.x, a.y, k.see, (b) => {
      if (!k.prey[b.kind] || b.dead) return;
      const d = Math.hypot(b.x - a.x, b.y - a.y) * (b.kind === "hare" && a.kind === "wolf" ? 2 : 1);
      if (d < close) [close, prey] = [d, b];
    });
    if (!prey) {
      roam(a, k.go);
      return;
    }
    const d = Math.hypot(prey.x - a.x, prey.y - a.y);
    walk(a, prey.x - a.x, prey.y - a.y, Math.min(k.go, d));
    if (d > k.go + 0.5) return;
    const [chance, food] = k.prey[prey.kind];
    const i = cell(prey.x, prey.y);
    const hidden = prey.kind === "hare" ? 1 - 0.9 * Math.max(f.trees[i], f.grass[i] * 0.7) : 1 - 0.4 * f.trees[i];
    if (random() < chance * hidden) {
      prey.dead = "eaten";
      a.e = Math.min(k.full, a.e + food);
    }
  };
  f.step = () => {
    const grow = summer(f.week) * (f.dry > 0 ? 0.25 : 1);
    if (f.dry > 0) f.dry -= 1;
    for (const i of land) {
      const cap = 1 - 0.55 * f.trees[i];
      f.grass[i] += grow * (0.16 * f.grass[i] * (1 - f.grass[i] / cap) + 0.008);
      f.trees[i] = Math.min(1, f.trees[i] + grow * (0.03 * f.trees[i] * (1 - f.trees[i]) + 0.0015));
    }
    const cold = Math.max(0, 0.35 - summer(f.week)) * (f.winter ? 2.6 : 0.6);
    // Buckets of 6 x 6 squares, so that a hunter only looks at animals nearby.
    const size = 6;
    const wide = Math.ceil(W / size);
    const buckets = Array.from({ length: wide * Math.ceil(H / size) }, () => []);
    for (const a of f.animals) buckets[Math.floor(a.y / size) * wide + Math.floor(a.x / size)].push(a);
    const near = (x, y, r, fn) => {
      for (let v = Math.max(0, Math.floor((y - r) / size)); v <= Math.min(Math.ceil(H / size) - 1, Math.floor((y + r) / size)); v += 1) for (let u = Math.max(0, Math.floor((x - r) / size)); u <= Math.min(wide - 1, Math.floor((x + r) / size)); u += 1) for (const b of buckets[v * wide + u]) fn(b);
    };
    const born = [];
    const total = Object.fromEntries(ANIMALS.map((kind) => [kind, f.count(kind)]));
    for (const a of f.animals) {
      if (a.dead) continue;
      const k = KINDS[a.kind];
      [a.px, a.py] = [a.x, a.y];
      a.age += 1;
      a.e -= k.eat * (1 + cold);
      if (k.prey) hunt(a, k, near);
      else graze(a, k);
      if (a.e <= 0) a.dead = "hunger";
      else if (a.age > k.age * (0.8 + (a.id % 7) / 15)) a.dead = "age";
      else if (a.e > k.birth && a.age > k.age * 0.1 && random() < k.chance * (0.3 + summer(f.week)) && total[a.kind] + born.length < k.most) {
        let same = 0;
        let mate = false;
        near(a.x, a.y, k.far, (b) => {
          if (b === a || b.dead || b.kind !== a.kind || Math.hypot(b.x - a.x, b.y - a.y) > (k.far)) return;
          same += 1;
          mate = true;
        });
        // The more of its own kind there are around it, the less it breeds.
        if ((mate || total[a.kind] > 1) && random() < 1 - same / k.room) {
          a.e -= k.birth * 0.45;
          for (let n = 0; n < k.young; n += 1) born.push([a.kind, a.x, a.y, k.birth * 0.4, 0]);
        }
      }
    }
    f.dead = f.animals.filter((a) => a.dead);
    f.animals = f.animals.filter((a) => !a.dead);
    for (const b of born) put(...b);
    for (const kind of ANIMALS) if (total[kind] && !f.count(kind)) f.events.push(kind);
    f.week += 1;
    if (f.week % 4 === 0) {
      f.log.push([f.week, f.now()]);
      if (f.log.length > 1000) f.log.shift();
    }
  };
  f.log.push([f.week, f.now()]);
  return f;
}

/**
 * Experiments: the forest is left alone for a while, one kind is taken away, and what the visitor believed is compared
 * with what happened.
 */
export const TESTS = Object.freeze([
  { id: "wolf", gone: "wolf", ask: ["deer", "trees", "hare", "fox"] },
  { id: "fox", gone: "fox", ask: ["hare", "deer", "trees", "wolf"] },
  { id: "deer", gone: "deer", ask: ["trees", "wolf", "hare", "fox"] },
  { id: "hare", gone: "hare", ask: ["fox", "deer", "trees", "wolf"] },
]);
export const CUT = 14 + 6 * YEAR; // the week when the kind disappears
export const END = CUT + 16 * YEAR;
const mean = (log, key, from, to) => {
  const rows = log.filter(([w]) => w > from && w <= to);
  return rows.reduce((s, [, n]) => s + n[key], 0) / Math.max(1, rows.length);
};
/** Whether there are more, fewer or about as many as before, from three years on each side. */
export function outcome(log, key) {
  const [before, after] = [mean(log, key, CUT - 3 * YEAR, CUT), mean(log, key, END - 3 * YEAR, END)];
  const ratio = after / Math.max(before, 0.01);
  return { before, after, what: ratio > 1.35 ? "more" : ratio < 0.72 ? "fewer" : "same" };
}
