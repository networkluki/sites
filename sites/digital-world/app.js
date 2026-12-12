// DOM, input and game loop for "Digital world 3D".
// Rendering lives in scene.js (three.js), which is only loaded when WebGL 2 works.
import { DEFAULT_SEED, generateWorld, parseSeed } from "./world.js";
import { createPlayer, formatHeading, formatPosition, headBob, step } from "./physics.js";
import {
  DEFAULT_SETTINGS,
  SETTINGS_KEY,
  actionsToInput,
  applyLook,
  joystickVector,
  keyToAction,
  mergeInput,
  parseSettings,
  serializeSettings,
} from "./input.js";
import { cyclePhase, paletteAt } from "./palette.js";

const $ = (id) => document.getElementById(id);
const body = document.body;
const canvas = $("view");
const ui = {
  hud: $("hud"),
  pos: $("hud-pos"),
  heading: $("hud-heading"),
  cycle: $("hud-cycle"),
  fps: $("hud-fps"),
  fpsRow: $("hud-fps-row"),
  status: $("status"),
  start: $("start"),
  enter: $("enter"),
  pause: $("pause"),
  resume: $("resume"),
  fallback: $("fallback"),
  sens: $("sens"),
  sensValue: $("sens-value"),
  invert: $("invert"),
  showFps: $("fps"),
  seed: $("seed-value"),
  newWorld: $("new-world"),
  touch: $("touch"),
  stick: $("stick"),
  knob: $("knob"),
  lookZone: $("look-zone"),
  touchJump: $("touch-jump"),
  touchRun: $("touch-run"),
  touchPause: $("touch-pause"),
};

const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const coarseQuery = window.matchMedia("(pointer: coarse)");
let reducedMotion = motionQuery.matches;

// ---------- Settings ----------
function loadSettings() {
  try {
    return parseSettings(localStorage.getItem(SETTINGS_KEY));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, serializeSettings(settings));
  } catch {
    // Storage can be full or blocked; settings then last for this visit only.
  }
}

const settings = loadSettings();

function applySettingsToForm() {
  ui.sens.value = String(settings.sensitivity);
  ui.sensValue.textContent = settings.sensitivity.toFixed(1);
  ui.invert.checked = settings.invertY;
  ui.showFps.checked = settings.showFps;
  ui.fpsRow.hidden = !settings.showFps;
}

ui.sens.addEventListener("input", () => {
  const value = Number(ui.sens.value);
  if (Number.isFinite(value)) settings.sensitivity = Math.min(3, Math.max(0.2, value));
  ui.sensValue.textContent = settings.sensitivity.toFixed(1);
  saveSettings();
});
ui.invert.addEventListener("change", () => {
  settings.invertY = ui.invert.checked;
  saveSettings();
});
ui.showFps.addEventListener("change", () => {
  settings.showFps = ui.showFps.checked;
  ui.fpsRow.hidden = !settings.showFps;
  saveSettings();
});
applySettingsToForm();

// ---------- State ----------
let state = "loading";
let scene = null;
let world = null;
let player = createPlayer();
let seed = DEFAULT_SEED;
let elapsed = 0;
let touchMode = coarseQuery.matches;
const held = new Set();
const stick = { x: 0, y: 0, magnitude: 0 };
const touchFlags = { jump: false, run: false };
let pendingJump = false;
let lastTime = performance.now();

function setState(next) {
  state = next;
  body.dataset.state = next;
}

function setMotion() {
  body.dataset.motion = reducedMotion ? "reduced" : "full";
  scene?.setReducedMotion(reducedMotion);
}

function setTouchMode(on) {
  touchMode = on;
  body.classList.toggle("touch-mode", on);
  ui.touch.hidden = !(on && state === "playing");
}

function seedFromHash() {
  const match = /^#seed=(.*)$/.exec(window.location.hash);
  if (!match) return DEFAULT_SEED;
  const parsed = parseSeed(match[1]);
  return parsed ?? DEFAULT_SEED;
}

function buildWorld(nextSeed) {
  seed = nextSeed;
  world = generateWorld(seed);
  scene.setWorld(world);
  player = createPlayer();
  ui.seed.textContent = String(seed);
}

// ---------- Pointer lock ----------
function isLocked() {
  return document.pointerLockElement === canvas;
}

let hadLock = false;

function lockPointer() {
  if (touchMode || typeof canvas.requestPointerLock !== "function") return;
  try {
    const result = canvas.requestPointerLock();
    if (result && typeof result.catch === "function") result.catch(() => {});
  } catch {
    // Pointer lock refused: dragging with the mouse still turns the view.
  }
}

function unlockPointer() {
  if (isLocked() && typeof document.exitPointerLock === "function") document.exitPointerLock();
}

document.addEventListener("pointerlockchange", () => {
  if (isLocked()) {
    hadLock = true;
    return;
  }
  if (hadLock && state === "playing") pause();
  hadLock = false;
});
document.addEventListener("pointerlockerror", () => {
  // Nothing to do: the drag-to-look fallback stays active.
});

// ---------- Game flow ----------
function start() {
  if (state !== "intro") return;
  ui.start.hidden = true;
  ui.hud.hidden = false;
  setState("playing");
  ui.touch.hidden = !touchMode;
  lockPointer();
  canvas.focus({ preventScroll: true });
}

function pause() {
  if (state !== "playing") return;
  setState("paused");
  held.clear();
  resetStick();
  touchFlags.jump = false;
  unlockPointer();
  ui.touch.hidden = true;
  ui.pause.hidden = false;
  ui.resume.focus({ preventScroll: true });
}

function resume() {
  if (state !== "paused") return;
  ui.pause.hidden = true;
  setState("playing");
  ui.touch.hidden = !touchMode;
  lockPointer();
  canvas.focus({ preventScroll: true });
  lastTime = performance.now();
}

ui.enter.addEventListener("click", start);
ui.resume.addEventListener("click", resume);
ui.newWorld.addEventListener("click", () => {
  const values = new Uint32Array(1);
  window.crypto.getRandomValues(values);
  window.location.hash = `seed=${values[0]}`;
});
window.addEventListener("hashchange", () => {
  if (!scene) return;
  buildWorld(seedFromHash());
  updateHud(true);
});

// ---------- Keyboard ----------
window.addEventListener("keydown", (event) => {
  if (state === "playing") {
    if (event.code === "Escape" || event.code === "KeyP") {
      event.preventDefault();
      pause();
      return;
    }
    const action = keyToAction(event.code);
    if (action) {
      event.preventDefault();
      held.add(action);
    }
  } else if (state === "paused" && event.code === "KeyP") {
    event.preventDefault();
    resume();
  }
});
window.addEventListener("keyup", (event) => {
  const action = keyToAction(event.code);
  if (action) held.delete(action);
});
window.addEventListener("blur", () => {
  held.clear();
  if (state === "playing") pause();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state === "playing") pause();
});

// ---------- Mouse look ----------
function look(dx, dy, scale = 1) {
  const next = applyLook(player.yaw, player.pitch, dx * scale, dy * scale, settings.sensitivity, settings.invertY);
  player = { ...player, yaw: next.yaw, pitch: next.pitch };
}

document.addEventListener("mousemove", (event) => {
  if (state === "playing" && isLocked()) look(event.movementX, event.movementY);
});

let drag = null;
canvas.addEventListener("pointerdown", (event) => {
  if (state !== "playing" || event.pointerType === "touch") return;
  if (!isLocked()) {
    lockPointer();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  }
});
canvas.addEventListener("pointermove", (event) => {
  if (!drag || drag.id !== event.pointerId || isLocked()) return;
  look(event.clientX - drag.x, event.clientY - drag.y);
  drag.x = event.clientX;
  drag.y = event.clientY;
});
const endDrag = (event) => {
  if (drag && drag.id === event.pointerId) drag = null;
};
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);

// ---------- Touch controls ----------
window.addEventListener(
  "touchstart",
  () => {
    if (!touchMode) setTouchMode(true);
  },
  { passive: true },
);

let stickPointer = null;
function resetStick() {
  stickPointer = null;
  stick.x = 0;
  stick.y = 0;
  stick.magnitude = 0;
  ui.knob.style.setProperty("--kx", "0px");
  ui.knob.style.setProperty("--ky", "0px");
}

function updateStick(event) {
  const rect = ui.stick.getBoundingClientRect();
  const radius = rect.width / 2;
  const v = joystickVector(event.clientX - (rect.left + radius), event.clientY - (rect.top + radius), radius * 0.8);
  stick.x = v.x;
  stick.y = v.y;
  stick.magnitude = v.magnitude;
  ui.knob.style.setProperty("--kx", `${v.knobX.toFixed(1)}px`);
  ui.knob.style.setProperty("--ky", `${v.knobY.toFixed(1)}px`);
}

ui.stick.addEventListener("pointerdown", (event) => {
  if (state !== "playing") return;
  event.preventDefault();
  stickPointer = event.pointerId;
  ui.stick.setPointerCapture(event.pointerId);
  updateStick(event);
});
ui.stick.addEventListener("pointermove", (event) => {
  if (event.pointerId === stickPointer) updateStick(event);
});
const endStick = (event) => {
  if (event.pointerId === stickPointer) resetStick();
};
ui.stick.addEventListener("pointerup", endStick);
ui.stick.addEventListener("pointercancel", endStick);

let lookPointer = null;
ui.lookZone.addEventListener("pointerdown", (event) => {
  if (state !== "playing") return;
  lookPointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  ui.lookZone.setPointerCapture(event.pointerId);
});
ui.lookZone.addEventListener("pointermove", (event) => {
  if (!lookPointer || lookPointer.id !== event.pointerId) return;
  look(event.clientX - lookPointer.x, event.clientY - lookPointer.y, 1.4);
  lookPointer.x = event.clientX;
  lookPointer.y = event.clientY;
});
const endLook = (event) => {
  if (lookPointer && lookPointer.id === event.pointerId) lookPointer = null;
};
ui.lookZone.addEventListener("pointerup", endLook);
ui.lookZone.addEventListener("pointercancel", endLook);

ui.touchJump.addEventListener("pointerdown", () => {
  touchFlags.jump = true;
});
const releaseJump = () => {
  touchFlags.jump = false;
};
ui.touchJump.addEventListener("pointerup", releaseJump);
ui.touchJump.addEventListener("pointercancel", releaseJump);
ui.touchJump.addEventListener("pointerleave", releaseJump);
ui.touchJump.addEventListener("click", (event) => {
  // Keyboard activation (detail 0): a single jump.
  if (event.detail === 0) pendingJump = true;
});
ui.touchRun.addEventListener("click", () => {
  touchFlags.run = !touchFlags.run;
  ui.touchRun.setAttribute("aria-pressed", String(touchFlags.run));
});
ui.touchPause.addEventListener("click", pause);

// ---------- Loop ----------
let fpsFrames = 0;
let fpsTime = 0;
let slowTime = 0;
let qualityScale = 1;
let hudTimer = 0;
let lastHud = "";

function pixelRatio() {
  return Math.min(window.devicePixelRatio || 1, 1.5) * qualityScale;
}

function resize() {
  if (!scene) return;
  scene.resize(window.innerWidth, window.innerHeight, pixelRatio());
}
window.addEventListener("resize", resize);

function updateHud(force = false) {
  const text = `${formatPosition(player)}|${formatHeading(player.yaw)}`;
  if (!force && text === lastHud) return;
  lastHud = text;
  ui.pos.textContent = formatPosition(player);
  ui.heading.textContent = formatHeading(player.yaw);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  if (!scene) return;

  if (state === "playing") {
    elapsed += dt;
    const keys = actionsToInput(held);
    const input = mergeInput(keys, stick, { jump: touchFlags.jump || pendingJump, run: touchFlags.run });
    pendingJump = false;
    player = step(player, input, dt, world);
  } else if (state === "intro") {
    elapsed += dt;
    if (!reducedMotion) player = { ...player, yaw: player.yaw - dt * 0.05 };
  } else {
    return; // paused: keep the last frame on screen
  }

  const phase = cyclePhase(elapsed + 30);
  const palette = paletteAt(phase);
  scene.setPalette(palette, phase);
  const running = Math.hypot(player.vx, player.vz) > 8;
  const fov = !reducedMotion && running ? 76 : 70;
  scene.render(player, elapsed, { bob: headBob(player, reducedMotion), fov });

  // FPS and adaptive resolution.
  fpsFrames += 1;
  fpsTime += dt;
  if (fpsTime >= 0.5) {
    const fps = fpsFrames / fpsTime;
    if (settings.showFps) ui.fps.textContent = String(Math.round(fps));
    slowTime = fps < 35 ? slowTime + fpsTime : 0;
    if (slowTime > 3 && qualityScale > 0.55) {
      qualityScale = Math.max(0.5, qualityScale - 0.2);
      slowTime = 0;
      resize();
    }
    fpsFrames = 0;
    fpsTime = 0;
  }

  hudTimer += dt;
  if (hudTimer > 0.1) {
    hudTimer = 0;
    updateHud();
    if (ui.cycle.textContent !== palette.name) ui.cycle.textContent = palette.name;
  }
}

// ---------- Boot ----------
function hasWebGL2() {
  try {
    if (typeof window.WebGL2RenderingContext === "undefined") return false;
    const probe = document.createElement("canvas");
    return Boolean(probe.getContext("webgl2"));
  } catch {
    return false;
  }
}

function showFallback() {
  setState("unsupported");
  ui.start.hidden = true;
  ui.pause.hidden = true;
  ui.hud.hidden = true;
  ui.touch.hidden = true;
  ui.fallback.hidden = false;
}

async function boot() {
  setMotion();
  setTouchMode(touchMode);
  if (!hasWebGL2()) {
    showFallback();
    return;
  }
  try {
    const { createScene } = await import("./scene.js");
    scene = createScene(canvas, { reducedMotion });
  } catch {
    showFallback();
    return;
  }
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    ui.status.textContent = "The graphics context was lost. Trying to restore it…";
  });
  canvas.addEventListener("webglcontextrestored", () => {
    ui.status.textContent = "";
  });
  buildWorld(seedFromHash());
  setMotion();
  resize();
  updateHud(true);
  setState("intro");
  ui.enter.disabled = false;
  ui.enter.textContent = "Enter";
  if (touchMode) $("start-hint").textContent = "Use the stick on the left to move and drag anywhere else to look around.";
  lastTime = performance.now();
  requestAnimationFrame(frame);
}

motionQuery.addEventListener("change", () => {
  reducedMotion = motionQuery.matches;
  setMotion();
});
coarseQuery.addEventListener("change", () => setTouchMode(coarseQuery.matches || touchMode));

boot();
