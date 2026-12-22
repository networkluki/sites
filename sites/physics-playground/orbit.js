// The orbit: one planet around a star that stays in place. Pure and deterministic, no DOM.
//
// Units: astronomical units and years, so the star's pull is GM = 4π² (Kepler's third law for the
// Sun). One second of playback is an eighth of a year. The pull is a = GM / rⁿ with r in AU, so at
// 1 AU it is the same for every exponent n. Integrator: velocity Verlet (symplectic).
import { STEP } from "./clock.js?v=37965fda08";

export const GM = 4 * Math.PI ** 2; // AU³/yr²
export const YEARS_PER_SECOND = 1 / 8;
export const DT = STEP * YEARS_PER_SECOND;
export const KMS = 4.740470; // 1 AU/yr in km/s
export const STAR_RADIUS = 0.06; // AU, drawn and used for "fell into the star" (the real Sun: 0.0047)
export const AWAY = 3; // AU: further out than this the planet counts as gone
const FAR = 60; // AU: here the planet is no longer followed
const MAX_V = 60; // AU/yr
const ARISTOTLE_TIME = 0.02; // yr
const PUSH_V = 0.3; // AU/yr per push
const MAX_TRAIL = 1500;
export const SETUPS = Object.freeze(["ellipse", "circle", "fast"]);
const START_SPEED = Object.freeze({ ellipse: 0.8, circle: 1, fast: 1.2 }); // times the circular speed

export function create(setup = "ellipse") {
  const name = SETUPS.includes(setup) ? setup : "ellipse";
  const world = { scene: "orbit", setup: name, t: 0, x: 1, y: 0, vx: 0, vy: 2 * Math.PI * START_SPEED[name], status: "flying", trail: [1, 0], sinceTrail: 0, base: 0, gm: GM, n: 2, peri: [], turned: 0, far: 1, grab: null, push: null };
  world.base = totals(world).total;
  return world;
}

/** The size of the pull at distance r. */
export const pull = (r, gm, n) => gm / r ** n;
/** Potential energy per kilogram, with the pull's work as its slope. */
export const potential = (r, gm, n) => (gm === 0 ? 0 : Math.abs(n - 1) < 1e-9 ? gm * Math.log(r) : -gm / ((n - 1) * r ** (n - 1)));

/** Energies per kilogram in MJ/kg, the angular momentum in AU²/yr, speed and distance. */
export function totals(world) {
  const MJ = (KMS * KMS) / 2; // ½v² in (km/s)² is MJ/kg
  const r = Math.hypot(world.x, world.y);
  const v = Math.hypot(world.vx, world.vy);
  const kinetic = v * v * MJ;
  const pot = potential(Math.max(r, 1e-6), world.gm, world.n) * 2 * MJ;
  return { kinetic, potential: pot, total: kinetic + pot, created: kinetic + pot - world.base, momentum: world.x * world.vy - world.y * world.vx, r, speed: v * KMS };
}

function rules(laws) {
  return { gm: laws.gravity.on ? GM * laws.gravity.value : 0, inertia: laws.inertia.on, n: laws.inverse.on ? 2 : laws.inverse.value };
}

function book(world, change) {
  const before = totals(world).total;
  change();
  world.base += totals(world).total - before;
}

export function step(world, laws) {
  const rule = rules(laws);
  if (rule.gm !== world.gm || rule.n !== world.n) {
    book(world, () => {
      world.gm = rule.gm;
      world.n = rule.n;
    });
    world.peri = []; // the turns are counted afresh for the new law
  }
  world.t += DT;
  if (world.status === "crashed") return;
  if (world.grab) {
    book(world, () => {
      const vx = Math.max(-MAX_V, Math.min(MAX_V, (world.grab.x - world.x) * 18 * (1 / YEARS_PER_SECOND)));
      const vy = Math.max(-MAX_V, Math.min(MAX_V, (world.grab.y - world.y) * 18 * (1 / YEARS_PER_SECOND)));
      world.vx = vx;
      world.vy = vy;
      world.x += vx * DT;
      world.y += vy * DT;
    });
    world.peri = [];
    world.trail = [world.x, world.y];
    return;
  }
  const { x, y, vx, vy } = world;
  const r = Math.hypot(x, y);
  if (r > FAR) {
    world.status = "away";
    return;
  }
  const a = pull(r, rule.gm, rule.n) / r;
  if (!rule.inertia) {
    // Nothing is remembered: the planet moves only the way it is pulled (or pushed).
    world.vx = -a * x * ARISTOTLE_TIME + (world.push ? world.push.x * PUSH_V * 4 : 0);
    world.vy = -a * y * ARISTOTLE_TIME + (world.push ? world.push.y * PUSH_V * 4 : 0);
    const v = Math.hypot(world.vx, world.vy);
    // Never past the star in one step.
    const f = v * DT > r ? r / (v * DT) : 1;
    world.x += world.vx * DT * f;
    world.y += world.vy * DT * f;
  } else {
    world.x = x + vx * DT - 0.5 * a * x * DT * DT;
    world.y = y + vy * DT - 0.5 * a * y * DT * DT;
    const r1 = Math.max(1e-3, Math.hypot(world.x, world.y));
    const a1 = pull(r1, rule.gm, rule.n) / r1;
    world.vx = vx - 0.5 * (a * x + a1 * world.x) * DT;
    world.vy = vy - 0.5 * (a * y + a1 * world.y) * DT;
  }
  if (world.push) {
    world.push.left -= STEP;
    if (world.push.left <= 0) world.push = null;
  }
  const v = Math.hypot(world.vx, world.vy);
  if (!(v <= MAX_V)) {
    const f = Number.isFinite(v) ? MAX_V / v : 0;
    world.vx = Number.isFinite(v) ? world.vx * f : 0;
    world.vy = Number.isFinite(v) ? world.vy * f : 0;
  }
  if (!Number.isFinite(world.x) || !Number.isFinite(world.y)) Object.assign(world, { x, y });

  // Closest approaches: where the motion in or out changes from in to out.
  const before = x * vx + y * vy;
  const after = world.x * world.vx + world.y * world.vy;
  if (before < 0 && after >= 0) {
    const part = before / (before - after);
    const angle = Math.atan2(y, x);
    let turn = Math.atan2(world.y, world.x) - angle;
    if (turn > Math.PI) turn -= 2 * Math.PI;
    if (turn < -Math.PI) turn += 2 * Math.PI;
    world.peri.push(angle + part * turn);
    if (world.peri.length > 12) world.peri.shift();
  }
  let turn = Math.atan2(world.y, world.x) - Math.atan2(y, x);
  if (turn > Math.PI) turn -= 2 * Math.PI;
  if (turn < -Math.PI) turn += 2 * Math.PI;
  world.turned += turn;

  const now = Math.hypot(world.x, world.y);
  world.far = Math.max(world.far, now);
  if (now < STAR_RADIUS) world.status = "crashed";
  else world.status = now > AWAY ? "away" : "flying";
  world.sinceTrail += 1;
  if (world.sinceTrail >= 4 || world.status === "crashed") {
    world.sinceTrail = 0;
    world.trail.push(world.x, world.y);
    if (world.trail.length > MAX_TRAIL * 2) world.trail.splice(0, 2);
  }
}

/** How far the point of closest approach turns per lap, in degrees (−180 to 180), or null before two passes. */
export function precession(world) {
  const { peri } = world;
  if (peri.length < 2) return null;
  let d = peri[peri.length - 1] - peri[peri.length - 2];
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return (d * 180) / Math.PI;
}

export function push(world, dx, dy) {
  if (world.status === "crashed") return false;
  book(world, () => {
    world.vx += dx * PUSH_V;
    world.vy += dy * PUSH_V;
  });
  world.push = { x: dx, y: dy, left: 0.2 };
  world.peri = [];
  return true;
}

export function grab(world, x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  // The hand cannot put the planet inside the star.
  const r = Math.hypot(x, y);
  const f = r < 0.15 ? 0.15 / (r || 1) : r > AWAY ? AWAY / r : 1;
  world.grab = { x: r === 0 ? 0.15 : x * f, y: y * f };
  world.status = "flying";
  return true;
}
export function place(world, x, y) {
  if (!grab(world, x, y)) return false;
  book(world, () => {
    world.x = world.grab.x;
    world.y = world.grab.y;
    world.vx = 0;
    world.vy = 0;
  });
  world.trail = [world.x, world.y];
  world.peri = [];
  return true;
}
/** Lets go; (vx, vy) in AU per second of playback gives it that speed. */
export function release(world, vx = null, vy = null) {
  world.grab = null;
  world.peri = [];
  if (vx === null || vy === null || !Number.isFinite(vx) || !Number.isFinite(vy)) return;
  book(world, () => {
    const f = 1 / YEARS_PER_SECOND;
    world.vx = Math.max(-MAX_V / 2, Math.min(MAX_V / 2, vx * f));
    world.vy = Math.max(-MAX_V / 2, Math.min(MAX_V / 2, vy * f));
  });
}
