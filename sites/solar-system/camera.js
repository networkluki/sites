// Orbit camera maths: yaw/pitch around a focus point, zoom as a multiple of the focus
// scale (a body's display radius, or the system size for the overview), keyboard
// steps and fly-to easing. Pure functions; the DOM wiring is in controls.js.

export const CAMERA_DEFAULTS = Object.freeze({ yaw: 0.55, pitch: 0.62, zoom: 1.9 });
export const BODY_ZOOM = 5; // default distance in display radii when a body is selected
export const ROTATE_PER_PIXEL = 0.006;
export const KEY_STEP = 0.1;
export const ZOOM_STEP = 1.25;
export const PITCH_LIMIT = 1.52;

const finiteOr = (v, fallback) => (Number.isFinite(v) ? v : fallback);

export function clampCamera(state, { minZoom = 0.02, maxZoom = 1e9 } = {}) {
  const yaw = Math.atan2(Math.sin(finiteOr(state.yaw, CAMERA_DEFAULTS.yaw)), Math.cos(finiteOr(state.yaw, CAMERA_DEFAULTS.yaw)));
  const pitch = Math.min(PITCH_LIMIT, Math.max(-PITCH_LIMIT, finiteOr(state.pitch, CAMERA_DEFAULTS.pitch)));
  const zoom = Math.min(maxZoom, Math.max(minZoom, finiteOr(state.zoom, CAMERA_DEFAULTS.zoom)));
  return { ...state, yaw, pitch, zoom };
}

export function rotateCamera(state, dYaw, dPitch, limits) {
  return clampCamera({ ...state, yaw: state.yaw + finiteOr(dYaw, 0), pitch: state.pitch + finiteOr(dPitch, 0) }, limits);
}

/** factor > 1 moves away. */
export function zoomCamera(state, factor, limits) {
  const f = Number.isFinite(factor) && factor > 0 ? factor : 1;
  return clampCamera({ ...state, zoom: state.zoom * f }, limits);
}

/** Dragging by CSS pixels: right turns the view right, down tilts it up. */
export function dragCamera(state, dx, dy, limits) {
  return rotateCamera(state, -finiteOr(dx, 0) * ROTATE_PER_PIXEL, finiteOr(dy, 0) * ROTATE_PER_PIXEL, limits);
}

/** Pinch: ratio of the new to the old finger distance. */
export function pinchCamera(state, ratio, limits) {
  return Number.isFinite(ratio) && ratio > 0 ? zoomCamera(state, 1 / ratio, limits) : state;
}

/** Wheel delta (pixels) to a zoom factor, limited per event. */
export function wheelFactor(deltaY) {
  return Math.exp(Math.max(-1, Math.min(1, finiteOr(deltaY, 0) / 300)));
}

/** Keyboard: returns the new state, or null when the key is not a camera key. */
export function cameraKey(state, key, limits) {
  switch (key) {
    case "ArrowLeft":
      return rotateCamera(state, KEY_STEP, 0, limits);
    case "ArrowRight":
      return rotateCamera(state, -KEY_STEP, 0, limits);
    case "ArrowUp":
      return rotateCamera(state, 0, KEY_STEP, limits);
    case "ArrowDown":
      return rotateCamera(state, 0, -KEY_STEP, limits);
    case "+":
    case "=":
      return zoomCamera(state, 1 / ZOOM_STEP, limits);
    case "-":
    case "_":
      return zoomCamera(state, ZOOM_STEP, limits);
    default:
      return null;
  }
}

/** Camera offset from the focus point (scene axes, Y up). */
export function cameraOffset(yaw, pitch, distance) {
  return [distance * Math.cos(pitch) * Math.sin(yaw), distance * Math.sin(pitch), distance * Math.cos(pitch) * Math.cos(yaw)];
}

/** Look direction for the "view from Earth" mode (unit vector, scene axes). */
export function lookDirection(yaw, pitch) {
  return [-Math.cos(pitch) * Math.sin(yaw), -Math.sin(pitch), -Math.cos(pitch) * Math.cos(yaw)];
}

/** Eased progress of a camera flight, 0..1. Duration 0 jumps at once. */
export function flightProgress(elapsedMs, durationMs) {
  if (!(durationMs > 0)) return 1;
  const t = Math.min(1, Math.max(0, elapsedMs / durationMs));
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}
