// Player movement and collision for "Digital world 3D".
// Pure module: no DOM, no WebGL, so it can be unit-tested in Node.
//
// Coordinates: x to the east, z to the south, y up. Yaw 0 looks north (-z);
// positive yaw turns left (three.js convention for camera.rotation.y).

export const PLAYER = Object.freeze({
  radius: 0.4,
  eye: 1.7,
  walkSpeed: 6,
  runSpeed: 11,
  groundAccel: 10,
  airAccel: 2.5,
  gravity: 22,
  jumpSpeed: 8,
  maxDt: 0.1,
  edgeMargin: 1,
});

const STEP_EPSILON = 0.02;

export function createPlayer(overrides = {}) {
  return { x: 0, y: 0, z: 6, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, onGround: true, bobPhase: 0, ...overrides };
}

/** Forward and right unit vectors on the ground plane for a yaw angle. */
export function basis(yaw) {
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  return { forward: { x: -s, z: -c }, right: { x: c, z: -s } };
}

function blocksHorizontally(box, feetY) {
  return feetY < box.h - STEP_EPSILON;
}

/**
 * Push a circle (x, z, radius) out of every box it overlaps.
 * Boxes are { x, z, hw, hd, h }; a box only blocks when the feet are below its top.
 */
export function resolveCollisions(x, z, feetY, radius, boxes) {
  let hit = false;
  for (let pass = 0; pass < 3; pass += 1) {
    let moved = false;
    for (const box of boxes) {
      if (!blocksHorizontally(box, feetY)) continue;
      const dx = x - box.x;
      const dz = z - box.z;
      if (Math.abs(dx) >= box.hw + radius || Math.abs(dz) >= box.hd + radius) continue;
      const cx = Math.max(-box.hw, Math.min(box.hw, dx));
      const cz = Math.max(-box.hd, Math.min(box.hd, dz));
      const ox = dx - cx;
      const oz = dz - cz;
      const dist2 = ox * ox + oz * oz;
      if (dist2 >= radius * radius) continue;
      if (dist2 > 1e-12) {
        const dist = Math.sqrt(dist2);
        const push = radius - dist;
        x += (ox / dist) * push;
        z += (oz / dist) * push;
      } else {
        // Centre is inside the box: leave by the shortest way out.
        const outX = box.hw + radius - Math.abs(dx);
        const outZ = box.hd + radius - Math.abs(dz);
        if (outX < outZ) x += (dx < 0 ? -1 : 1) * outX;
        else z += (dz < 0 ? -1 : 1) * outZ;
      }
      hit = true;
      moved = true;
    }
    if (!moved) break;
  }
  return { x, z, hit };
}

/** Highest box top under the circle that the feet are at or above (with tolerance), else 0. */
export function supportHeight(x, z, feetY, radius, boxes) {
  let ground = 0;
  const r = radius * 0.7;
  for (const box of boxes) {
    if (box.h > ground && feetY >= box.h - 0.05 && Math.abs(x - box.x) < box.hw + r && Math.abs(z - box.z) < box.hd + r) {
      ground = box.h;
    }
  }
  return ground;
}

function approach(current, target, rate, dt) {
  return target + (current - target) * Math.exp(-rate * dt);
}

/**
 * Advance the player by dt seconds.
 * input: { moveX: -1..1 (right), moveZ: -1..1 (forward), run: bool, jump: bool }
 * world: { half, colliders }
 * Returns a new state object; the input state is not mutated.
 */
export function step(state, input, dt, world, options = {}) {
  const p = { ...PLAYER, ...options };
  const next = { ...state };
  if (!(dt > 0)) return next;
  dt = Math.min(dt, p.maxDt);

  let mx = Number(input.moveX) || 0;
  let mz = Number(input.moveZ) || 0;
  const length = Math.hypot(mx, mz);
  if (length > 1) {
    mx /= length;
    mz /= length;
  }
  const speed = input.run ? p.runSpeed : p.walkSpeed;
  const { forward, right } = basis(next.yaw);
  const wishX = (forward.x * mz + right.x * mx) * speed;
  const wishZ = (forward.z * mz + right.z * mx) * speed;
  const accel = next.onGround ? p.groundAccel : p.airAccel;
  next.vx = approach(next.vx, wishX, accel, dt);
  next.vz = approach(next.vz, wishZ, accel, dt);

  if (input.jump && next.onGround) {
    next.vy = p.jumpSpeed;
    next.onGround = false;
  }

  const colliders = world?.colliders ?? [];
  const half = world?.half ?? Infinity;

  // Substeps keep each horizontal move shorter than half the radius: no tunnelling.
  const travel = Math.hypot(next.vx, next.vz) * dt;
  const steps = Math.max(1, Math.ceil(travel / (p.radius * 0.5)));
  const h = dt / steps;
  for (let i = 0; i < steps; i += 1) {
    const prevY = next.y;
    next.vy -= p.gravity * h;
    next.y += next.vy * h;

    let x = next.x + next.vx * h;
    let z = next.z + next.vz * h;
    const resolved = resolveCollisions(x, z, Math.max(next.y, prevY), p.radius, colliders);
    x = resolved.x;
    z = resolved.z;

    const limit = half - p.radius - p.edgeMargin;
    if (x > limit || x < -limit) {
      x = Math.max(-limit, Math.min(limit, x));
      next.vx = 0;
    }
    if (z > limit || z < -limit) {
      z = Math.max(-limit, Math.min(limit, z));
      next.vz = 0;
    }
    if (resolved.hit) {
      // Remove the velocity component that points into the obstacle.
      const nx = x - (next.x + next.vx * h);
      const nz = z - (next.z + next.vz * h);
      const n = Math.hypot(nx, nz);
      if (n > 1e-9) {
        const ux = nx / n;
        const uz = nz / n;
        const into = next.vx * ux + next.vz * uz;
        if (into < 0) {
          next.vx -= into * ux;
          next.vz -= into * uz;
        }
      }
    }
    next.x = x;
    next.z = z;

    const ground = supportHeight(next.x, next.z, prevY, p.radius, colliders);
    if (next.y <= ground) {
      next.y = ground;
      next.vy = 0;
      next.onGround = true;
    } else {
      next.onGround = false;
    }
  }

  const groundSpeed = Math.hypot(next.vx, next.vz);
  next.bobPhase = next.onGround ? (state.bobPhase + groundSpeed * dt * 1.6) % (Math.PI * 2) : state.bobPhase;
  return next;
}

/** Vertical camera offset for walking; zero when reduced motion is requested. */
export function headBob(state, reducedMotion) {
  if (reducedMotion || !state.onGround) return 0;
  const speed = Math.min(1, Math.hypot(state.vx, state.vz) / PLAYER.runSpeed);
  return Math.sin(state.bobPhase * 2) * 0.06 * speed;
}

/** Compass heading in whole degrees, clockwise from north, 0-359. */
export function headingDegrees(yaw) {
  const deg = Math.round((-yaw * 180) / Math.PI);
  return ((deg % 360) + 360) % 360;
}

const POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

export function compassPoint(degrees) {
  return POINTS[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];
}

export function formatPosition(state) {
  const f = (v) => {
    const r = Math.round(v * 10) / 10;
    return (Object.is(r, -0) ? 0 : r).toFixed(1);
  };
  return `X ${f(state.x)}  Z ${f(state.z)}  Y ${f(state.y)}`;
}

export function formatHeading(yaw) {
  const deg = headingDegrees(yaw);
  return `${String(deg).padStart(3, "0")}° ${compassPoint(deg)}`;
}
