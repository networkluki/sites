// Pure orbit camera maths: yaw/pitch/distance around a target with limits,
// pointer drag, wheel/pinch zoom, keyboard steps and frame-rate independent
// damping. app.js binds the DOM events; scene.js only reads the position.

export const ORBIT_LIMITS = Object.freeze({
  minPitch: (4 * Math.PI) / 180,
  maxPitch: (72 * Math.PI) / 180,
  minDistance: 3.4,
  maxDistance: 11,
});

export const DEFAULT_ORBIT = Object.freeze({
  yaw: (38 * Math.PI) / 180,
  pitch: (14 * Math.PI) / 180,
  distance: 6.6,
});

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function wrapAngle(a) {
  let x = a % (Math.PI * 2);
  if (x > Math.PI) x -= Math.PI * 2;
  if (x <= -Math.PI) x += Math.PI * 2;
  return x;
}

export function createOrbit(overrides = {}) {
  return clampOrbit({ ...DEFAULT_ORBIT, ...overrides });
}

export function clampOrbit(o) {
  const yaw = Number.isFinite(o.yaw) ? wrapAngle(o.yaw) : DEFAULT_ORBIT.yaw;
  const pitch = clamp(Number.isFinite(o.pitch) ? o.pitch : DEFAULT_ORBIT.pitch, ORBIT_LIMITS.minPitch, ORBIT_LIMITS.maxPitch);
  const distance = clamp(Number.isFinite(o.distance) ? o.distance : DEFAULT_ORBIT.distance, ORBIT_LIMITS.minDistance, ORBIT_LIMITS.maxDistance);
  return { yaw, pitch, distance };
}

/** Pointer drag in CSS pixels. Dragging right turns the camera to the left around the car. */
export function orbitDrag(o, dx, dy, sensitivity = 0.0065) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return o;
  return clampOrbit({ ...o, yaw: o.yaw - dx * sensitivity, pitch: o.pitch + dy * sensitivity });
}

/** Zoom by a factor (> 1 moves away). */
export function orbitZoom(o, factor) {
  if (!(Number.isFinite(factor) && factor > 0)) return o;
  return clampOrbit({ ...o, distance: o.distance * factor });
}

/** Wheel delta (pixels) to a zoom factor. */
export function wheelFactor(deltaY) {
  if (!Number.isFinite(deltaY)) return 1;
  return Math.exp(clamp(deltaY, -400, 400) * 0.0012);
}

const KEY_STEP = (8 * Math.PI) / 180;

/** Keyboard control of the camera. Returns a new orbit, or null if the key is not handled. */
export function orbitKey(o, key) {
  switch (key) {
    case "ArrowLeft":
      return clampOrbit({ ...o, yaw: o.yaw + KEY_STEP });
    case "ArrowRight":
      return clampOrbit({ ...o, yaw: o.yaw - KEY_STEP });
    case "ArrowUp":
      return clampOrbit({ ...o, pitch: o.pitch + KEY_STEP / 2 });
    case "ArrowDown":
      return clampOrbit({ ...o, pitch: o.pitch - KEY_STEP / 2 });
    case "+":
    case "=":
    case "PageUp":
      return orbitZoom(o, 1 / 1.12);
    case "-":
    case "_":
    case "PageDown":
      return orbitZoom(o, 1.12);
    case "Home":
      return createOrbit();
    default:
      return null;
  }
}

/** Camera position for an orbit around target [x, y, z]. */
export function orbitPosition(o, target = [0, 0.6, 0]) {
  const cp = Math.cos(o.pitch);
  return [
    target[0] + o.distance * cp * Math.cos(o.yaw),
    target[1] + o.distance * Math.sin(o.pitch),
    target[2] + o.distance * cp * Math.sin(o.yaw),
  ];
}

/**
 * Move the current orbit towards the goal. rate is the fraction of the gap
 * closed per 1/60 s, applied frame-rate independently. With instant, it jumps.
 */
export function dampOrbit(current, goal, dt, { rate = 0.18, instant = false } = {}) {
  if (instant || !(Number.isFinite(dt) && dt > 0)) return instant ? { ...goal } : current;
  const k = 1 - Math.pow(1 - rate, Math.min(dt, 0.25) * 60);
  const dyaw = wrapAngle(goal.yaw - current.yaw);
  const next = {
    yaw: wrapAngle(current.yaw + dyaw * k),
    pitch: current.pitch + (goal.pitch - current.pitch) * k,
    distance: current.distance + (goal.distance - current.distance) * k,
  };
  const close = Math.abs(dyaw) < 1e-4 && Math.abs(goal.pitch - next.pitch) < 1e-4 && Math.abs(goal.distance - next.distance) < 1e-4;
  return close ? { ...goal } : next;
}

/** Distance between two pointers, for pinch zoom. */
export function pinchDistance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
