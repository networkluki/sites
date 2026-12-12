// A small orbit camera: yaw/pitch/distance around a target. Pure functions so the
// maths can be unit-tested without a browser; the DOM wiring lives in viewer.js.

export const ORBIT_DEFAULTS = Object.freeze({
  yaw: 0.75, // radians around the vertical axis; 0 looks from +z
  pitch: 0.32, // radians above the horizon
  distance: 9.2,
  minDistance: 4,
  maxDistance: 20,
  minPitch: -1.2,
  maxPitch: 1.35,
});

export const ROTATE_PER_PIXEL = 0.008;
export const KEY_STEP = 0.12;
export const ZOOM_STEP = 1.15;

const finiteOr = (v, fallback) => (Number.isFinite(v) ? v : fallback);

export function createOrbit(overrides = {}) {
  return clampOrbit({ ...ORBIT_DEFAULTS, ...overrides });
}

function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

export function clampOrbit(state) {
  const pitch = Math.min(state.maxPitch, Math.max(state.minPitch, finiteOr(state.pitch, ORBIT_DEFAULTS.pitch)));
  const distance = Math.min(state.maxDistance, Math.max(state.minDistance, finiteOr(state.distance, ORBIT_DEFAULTS.distance)));
  return { ...state, yaw: wrapAngle(finiteOr(state.yaw, ORBIT_DEFAULTS.yaw)), pitch, distance };
}

export function rotate(state, dYaw, dPitch) {
  return clampOrbit({ ...state, yaw: state.yaw + finiteOr(dYaw, 0), pitch: state.pitch + finiteOr(dPitch, 0) });
}

/** factor > 1 moves away, factor < 1 moves closer. */
export function zoom(state, factor) {
  const f = Number.isFinite(factor) && factor > 0 ? factor : 1;
  return clampOrbit({ ...state, distance: state.distance * f });
}

/** Drag by a number of CSS pixels: right turns the model right, down tilts the view up. */
export function drag(state, dx, dy) {
  return rotate(state, -finiteOr(dx, 0) * ROTATE_PER_PIXEL, finiteOr(dy, 0) * ROTATE_PER_PIXEL);
}

/** Pinch: ratio of the new to the old distance between two fingers. */
export function pinch(state, ratio) {
  return Number.isFinite(ratio) && ratio > 0 ? zoom(state, 1 / ratio) : state;
}

/** Camera position for the state, looking at target. */
export function cameraPosition(state, target = [0, 0, 0]) {
  const { yaw, pitch, distance } = state;
  return [
    target[0] + distance * Math.cos(pitch) * Math.sin(yaw),
    target[1] + distance * Math.sin(pitch),
    target[2] + distance * Math.cos(pitch) * Math.cos(yaw),
  ];
}

/** Keyboard handling: returns the new state, or null when the key is not ours. */
export function applyKey(state, key) {
  switch (key) {
    case "ArrowLeft":
      return rotate(state, KEY_STEP, 0);
    case "ArrowRight":
      return rotate(state, -KEY_STEP, 0);
    case "ArrowUp":
      return rotate(state, 0, KEY_STEP);
    case "ArrowDown":
      return rotate(state, 0, -KEY_STEP);
    case "+":
    case "=":
      return zoom(state, 1 / ZOOM_STEP);
    case "-":
    case "_":
      return zoom(state, ZOOM_STEP);
    case "0":
    case "Home":
      return createOrbit();
    default:
      return null;
  }
}
