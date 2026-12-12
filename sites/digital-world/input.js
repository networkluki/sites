// Input mapping for "Digital world 3D". Pure functions, no DOM access.

const KEY_ACTIONS = Object.freeze({
  KeyW: "forward",
  ArrowUp: "forward",
  KeyS: "back",
  ArrowDown: "back",
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
  ShiftLeft: "run",
  ShiftRight: "run",
  Space: "jump",
});

/** Map a KeyboardEvent.code to a movement action, or null. */
export function keyToAction(code) {
  return Object.hasOwn(KEY_ACTIONS, code) ? KEY_ACTIONS[code] : null;
}

/** Turn a set of held actions into movement axes: moveZ forward, moveX right. */
export function actionsToInput(actions) {
  const has = (a) => actions.has(a);
  return {
    moveZ: (has("forward") ? 1 : 0) - (has("back") ? 1 : 0),
    moveX: (has("right") ? 1 : 0) - (has("left") ? 1 : 0),
    run: has("run"),
    jump: has("jump"),
  };
}

/** Combine keyboard and joystick input; the stronger signal wins per axis. */
export function mergeInput(keys, stick, extra = {}) {
  const pick = (a, b) => (Math.abs(b) > Math.abs(a) ? b : a);
  return {
    moveX: pick(keys.moveX, stick.x),
    moveZ: pick(keys.moveZ, stick.y),
    run: Boolean(keys.run || extra.run || stick.magnitude > 0.95),
    jump: Boolean(keys.jump || extra.jump),
  };
}

/**
 * Virtual joystick: convert a drag offset (screen pixels, y down) into a
 * movement vector with a dead zone. y is positive for "forward" (drag up).
 */
export function joystickVector(dx, dy, radius, deadZone = 0.12) {
  if (!(radius > 0) || !Number.isFinite(dx) || !Number.isFinite(dy)) return { x: 0, y: 0, magnitude: 0, knobX: 0, knobY: 0 };
  const length = Math.hypot(dx, dy);
  const clamped = Math.min(length, radius);
  const scale = length > 0 ? clamped / length : 0;
  const knobX = dx * scale;
  const knobY = dy * scale;
  const raw = clamped / radius;
  if (raw < deadZone) return { x: 0, y: 0, magnitude: 0, knobX, knobY };
  const magnitude = (raw - deadZone) / (1 - deadZone);
  return { x: (knobX / clamped) * magnitude, y: (-knobY / clamped) * magnitude, magnitude, knobX, knobY };
}

export const PITCH_LIMIT = Math.PI / 2 - 0.05;

/** Apply a mouse/touch delta (pixels) to yaw and pitch. */
export function applyLook(yaw, pitch, dx, dy, sensitivity, invertY = false) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return { yaw, pitch };
  const k = 0.0022 * sensitivity;
  let nextYaw = yaw - dx * k;
  const nextPitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch - (invertY ? -dy : dy) * k));
  nextYaw = Math.atan2(Math.sin(nextYaw), Math.cos(nextYaw));
  return { yaw: nextYaw, pitch: nextPitch };
}

// ---- Settings (persisted under sites.digital-world.settings) ----

export const SETTINGS_KEY = "sites.digital-world.settings";
export const DEFAULT_SETTINGS = Object.freeze({ sensitivity: 1, invertY: false, showFps: true });

/** Parse stored settings defensively; anything invalid falls back to the default. */
export function parseSettings(text) {
  const settings = { ...DEFAULT_SETTINGS };
  if (typeof text !== "string" || text.length > 1000) return settings;
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return settings;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return settings;
  if (typeof data.sensitivity === "number" && Number.isFinite(data.sensitivity)) {
    settings.sensitivity = Math.min(3, Math.max(0.2, data.sensitivity));
  }
  if (typeof data.invertY === "boolean") settings.invertY = data.invertY;
  if (typeof data.showFps === "boolean") settings.showFps = data.showFps;
  return settings;
}

export function serializeSettings(settings) {
  return JSON.stringify({
    sensitivity: settings.sensitivity,
    invertY: settings.invertY,
    showFps: settings.showFps,
  });
}
