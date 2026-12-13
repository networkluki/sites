// Pure animation state for the car: open/close state machines for the doors
// and the boot, the exploded view, wheel spin, steering and the turntable.
// Every function returns a new object; nothing here touches three.js.

export const PHASES = Object.freeze(["closed", "opening", "open", "closing"]);

export const DOOR_OPEN_DEG = 64;
export const BOOT_OPEN_DEG = 58;
export const MAX_STEER_DEG = 35;
export const STEERING_RATIO = 10;
export const DRIVE_SPEED = 2.2; // metres per second at the tread
export const TURNTABLE_SPEED = 0.3; // radians per second

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function easeInOutCubic(t) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * A two-state animation (closed <-> open). progress runs from 0 (closed) to 1
 * (open); target is where it is heading. duration is in seconds.
 */
export function createToggle({ duration = 1, open = false } = {}) {
  const d = Number.isFinite(duration) && duration > 0 ? duration : 1;
  return { duration: d, progress: open ? 1 : 0, target: open ? 1 : 0 };
}

export function phaseOf(anim) {
  if (anim.target === 1) return anim.progress >= 1 ? "open" : "opening";
  return anim.progress <= 0 ? "closed" : "closing";
}

/** Reverse the direction; a half-open door turns round from where it is. */
export function toggle(anim) {
  return { ...anim, target: anim.target === 1 ? 0 : 1 };
}

export function setTarget(anim, open) {
  return { ...anim, target: open ? 1 : 0 };
}

/** Advance by dt seconds. With instant (reduced motion) it jumps to the target. */
export function stepToggle(anim, dt, { instant = false } = {}) {
  if (instant) return { ...anim, progress: anim.target };
  if (!(Number.isFinite(dt) && dt > 0)) return anim;
  const delta = Math.min(dt, 0.25) / anim.duration;
  const progress = anim.target === 1 ? Math.min(1, anim.progress + delta) : Math.max(0, anim.progress - delta);
  return progress === anim.progress ? anim : { ...anim, progress };
}

/** Eased 0..1 value for rendering. */
export function eased(anim) {
  return easeInOutCubic(anim.progress);
}

/** Door hinge angle in degrees for the current progress. */
export function doorAngle(anim) {
  return eased(anim) * DOOR_OPEN_DEG;
}

export function bootAngle(anim) {
  return eased(anim) * BOOT_OPEN_DEG;
}

/** Wheel rotation in radians after dt seconds at the given road speed. */
export function stepWheelSpin(angle, { speed = DRIVE_SPEED, radius = 0.34, dt = 0 } = {}) {
  if (!(Number.isFinite(dt) && dt > 0) || !(radius > 0)) return angle;
  const next = angle + (speed / radius) * Math.min(dt, 0.25);
  // Keep the number small so precision does not drift over a long session.
  return next % (Math.PI * 2);
}

/** Clamp and sanitise a steering input in degrees. */
export function clampSteer(deg) {
  const v = Number(deg);
  if (!Number.isFinite(v)) return 0;
  return clamp(v, -MAX_STEER_DEG, MAX_STEER_DEG);
}

/**
 * Ackermann steering: for a turn the inner wheel steers more than the outer
 * one so both roll around the same centre. steerDeg is the angle of a virtual
 * wheel in the middle of the front axle; positive steers left.
 * Returns { left, right } wheel angles in degrees.
 */
export function ackermann(steerDeg, wheelbase, track) {
  const s = clampSteer(steerDeg);
  if (s === 0) return { left: 0, right: 0 };
  const radius = wheelbase / Math.tan((Math.abs(s) * Math.PI) / 180);
  const inner = (Math.atan(wheelbase / (radius - track / 2)) * 180) / Math.PI;
  const outer = (Math.atan(wheelbase / (radius + track / 2)) * 180) / Math.PI;
  const sign = Math.sign(s);
  // Turning left (positive), the left wheel is on the inside.
  return sign > 0 ? { left: inner, right: outer } : { left: -outer, right: -inner };
}

/** Steering wheel rotation in degrees for a road-wheel angle. */
export function steeringWheelAngle(steerDeg) {
  return clampSteer(steerDeg) * STEERING_RATIO;
}

/** Turntable yaw in radians after dt seconds; it only turns when enabled. */
export function stepTurntable(yaw, dt, enabled, speed = TURNTABLE_SPEED) {
  if (!enabled || !(Number.isFinite(dt) && dt > 0)) return yaw;
  let next = yaw + speed * Math.min(dt, 0.25);
  if (next > Math.PI) next -= Math.PI * 2;
  return next;
}
