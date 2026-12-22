// The gas: equal discs in a box with a wall in the middle. Pure and deterministic, no DOM.
//
// Units: the box is 2 × 1; a mean square speed of V300² is called 300 K. In two dimensions the
// temperature is proportional to the mean kinetic energy per particle (kT = ½m⟨v²⟩).
import { STEP } from "./clock.js?v=37965fda08";
import { gaussianPair, makeRandom } from "./prng.js?v=37965fda08";

export const BOX = Object.freeze({ width: 2, height: 1 });
export const COUNT = 120;
export const RADIUS = 0.013;
export const V300 = 0.5;
const MAX_V = 3; // about 10 800 K
export const SETUPS = Object.freeze(["hotcold", "same"]);
const START = Object.freeze({ hotcold: [600, 150], same: [300, 300] });

export const temperatureOf = (meanSquare) => (300 * meanSquare) / (V300 * V300);

export function create(setup = "hotcold", seed = 7) {
  const name = SETUPS.includes(setup) ? setup : "hotcold";
  const random = makeRandom(seed);
  const particles = [];
  const half = COUNT / 2;
  for (let side = 0; side < 2; side += 1) {
    const group = [];
    // A 10 × 6 grid with a little disorder, so that nobody starts inside a neighbour.
    for (let i = 0; i < half; i += 1) {
      const [vx, vy] = gaussianPair(random);
      group.push({ x: side + 0.07 + (i % 10) * 0.0956 + (random() - 0.5) * 0.04, y: 0.1 + Math.floor(i / 10) * 0.16 + (random() - 0.5) * 0.06, vx, vy, from: side });
    }
    // No net drift, and exactly the temperature asked for.
    const mx = group.reduce((s, p) => s + p.vx, 0) / half;
    const my = group.reduce((s, p) => s + p.vy, 0) / half;
    for (const p of group) {
      p.vx -= mx;
      p.vy -= my;
    }
    const square = group.reduce((s, p) => s + p.vx * p.vx + p.vy * p.vy, 0) / half;
    const f = Math.sqrt((START[name][side] / 300) * V300 * V300 / square);
    for (const p of group) {
      p.vx *= f;
      p.vy *= f;
    }
    particles.push(...group);
  }
  const world = { scene: "gas", setup: name, t: 0, particles, wallOpen: false, passed: 0, hits: 0, startEntropy: 0, startGap: 0, startEnergy: 0 };
  const m = measure(world);
  world.startEntropy = m.entropyRaw;
  world.startGap = m.left - m.right;
  world.startEnergy = m.mean;
  return world;
}

/** Temperatures left and right (null for an empty side), counts, entropy change and mixing. */
export function measure(world) {
  const n = [0, 0];
  const sum = [0, 0];
  const stayed = [0, 0]; // of those that started on each side, how many are on the left now
  for (const p of world.particles) {
    const side = p.x < 1 ? 0 : 1;
    n[side] += 1;
    sum[side] += p.vx * p.vx + p.vy * p.vy;
    if (side === 0) stayed[p.from] += 1;
  }
  const left = n[0] ? temperatureOf(sum[0] / n[0]) : null;
  const right = n[1] ? temperatureOf(sum[1] / n[1]) : null;
  // Entropy of two chambers of a two-dimensional ideal gas, in units of Boltzmann's constant and
  // without the constant part: Σ N ln(T/N). It is largest when both halves are alike.
  let entropyRaw = 0;
  for (const [count, t] of [[n[0], left], [n[1], right]]) if (count && t > 0) entropyRaw += count * Math.log(t / count);
  const half = world.particles.length / 2;
  return {
    left,
    right,
    nLeft: n[0],
    nRight: n[1],
    mean: temperatureOf((sum[0] + sum[1]) / world.particles.length),
    entropyRaw,
    entropy: entropyRaw - world.startEntropy,
    mixing: 1 - Math.abs(stayed[0] - stayed[1]) / half,
  };
}

/** May this particle go through the middle? `toLeft`: it is on its way to the left half. */
function passes(world, p, toLeft, demon, meanSquare) {
  if (!demon) return world.wallOpen;
  // The demon lets the fast ones into the left half and the slow ones into the right half.
  const fast = p.vx * p.vx + p.vy * p.vy > meanSquare;
  return fast === toLeft;
}

export function step(world, laws) {
  const demon = !laws.second.on;
  const { particles } = world;
  let square = 0;
  for (const p of particles) square += p.vx * p.vx + p.vy * p.vy;
  square /= particles.length;
  for (const p of particles) {
    const side = p.x < 1;
    p.x += p.vx * STEP;
    p.y += p.vy * STEP;
    if (p.x < RADIUS && p.vx < 0) {
      p.x = 2 * RADIUS - p.x;
      p.vx = -p.vx;
    } else if (p.x > BOX.width - RADIUS && p.vx > 0) {
      p.x = 2 * (BOX.width - RADIUS) - p.x;
      p.vx = -p.vx;
    }
    if (p.y < RADIUS && p.vy < 0) {
      p.y = 2 * RADIUS - p.y;
      p.vy = -p.vy;
    } else if (p.y > BOX.height - RADIUS && p.vy > 0) {
      p.y = 2 * (BOX.height - RADIUS) - p.y;
      p.vy = -p.vy;
    }
    // The middle: the edge of the disc meets the wall, coming from its own side.
    const edge = side ? 1 - RADIUS : 1 + RADIUS;
    if (side ? p.vx > 0 && p.x > edge : p.vx < 0 && p.x < edge) {
      if (passes(world, p, !side, demon, square)) {
        if (demon && side !== p.x < 1) world.passed += 1;
      } else {
        p.x = 2 * edge - p.x;
        p.vx = -p.vx;
      }
    }
  }
  if (laws.collisions.on) collide(world, laws.energy.on ? 1 : laws.energy.value);
  world.t += STEP;
  for (const p of particles) {
    const v = Math.hypot(p.vx, p.vy);
    if (!(v <= MAX_V)) {
      p.vx = Number.isFinite(v) ? (p.vx * MAX_V) / v : 0;
      p.vy = Number.isFinite(v) ? (p.vy * MAX_V) / v : 0;
    }
    p.x = Math.min(BOX.width - RADIUS, Math.max(RADIUS, Number.isFinite(p.x) ? p.x : 1));
    p.y = Math.min(BOX.height - RADIUS, Math.max(RADIUS, Number.isFinite(p.y) ? p.y : 0.5));
  }
}

/** Equal masses: a hit swaps the parts of the velocities along the line between the centres. */
function collide(world, factor) {
  const { particles } = world;
  const reach = 2 * RADIUS;
  // Sorted by x, only close neighbours need to be compared.
  const order = world.order ?? (world.order = [...particles]);
  for (let i = 1; i < order.length; i += 1) {
    const p = order[i];
    let j = i - 1;
    while (j >= 0 && order[j].x > p.x) {
      order[j + 1] = order[j];
      j -= 1;
    }
    order[j + 1] = p;
  }
  for (let i = 0; i < order.length; i += 1) {
    const a = order[i];
    for (let j = i + 1; j < order.length; j += 1) {
      const b = order[j];
      const dx = b.x - a.x;
      if (dx >= reach) break;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= reach * reach || d2 === 0) continue;
      const approach = (a.vx - b.vx) * dx + (a.vy - b.vy) * dy;
      if (approach <= 0) continue;
      // factor 1: the parts are swapped and the energy is unchanged.
      const j2 = ((1 + factor) / 2) * (approach / d2);
      a.vx -= j2 * dx;
      a.vy -= j2 * dy;
      b.vx += j2 * dx;
      b.vy += j2 * dy;
      world.hits += 1;
    }
  }
}

export function setWall(world, open) {
  world.wallOpen = Boolean(open);
}
