// DOM, input and the game loop. Generation, collision and ray casting live in
// pure modules (world.js, collision.js, raycast.js) that are tested in Node.

import { createHum } from "./audio.js";
import { moveWithCollision } from "./collision.js";
import { createMinimap, createRenderer } from "./render.js";
import { hashForSeed, parseSeedFromHash, randomSeed } from "./rng.js";
import { createTextures } from "./textures.js";
import { createWorld } from "./world.js";

const PREFS_KEY = "sites.backrooms.prefs.v1";
const WALK_SPEED = 2.4; // tiles per second
const RUN_SPEED = 4.4;
const TURN_SPEED = 2.2; // radians per second, arrow keys
const MOUSE_YAW = 0.0024;
const MOUSE_PITCH = 0.0012;
const TOUCH_YAW = 0.006;
const TOUCH_PITCH = 0.003;
const MAX_PITCH = 0.3;
const STICK_RADIUS = 48;
const HUD_INTERVAL_MS = 100;

const $ = (id) => document.getElementById(id);
const els = {
  body: document.body,
  stage: $("stage"),
  view: $("view"),
  minimap: $("minimap"),
  overlay: $("overlay"),
  overlayTitle: $("overlay-title"),
  overlayIntro: $("overlay-intro"),
  overlaySeed: $("overlay-seed"),
  start: $("btn-start"),
  pause: $("btn-pause"),
  map: $("btn-map"),
  hum: $("btn-hum"),
  seedButtons: [$("btn-seed"), $("btn-seed-2")],
  hudSeed: $("hud-seed"),
  hudPos: $("hud-pos"),
  hudDist: $("hud-dist"),
  status: $("status"),
  touch: $("touch"),
  stick: $("stick"),
  knob: $("knob"),
  flicker: $("opt-flicker"),
  sens: $("opt-sens"),
};

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const coarsePointer = window.matchMedia("(pointer: coarse)");

const renderer = createRenderer(els.view, createTextures());
const minimap = createMinimap(els.minimap);
const hum = createHum();

let state = "intro";
let seed = "";
let world = null;
const player = { x: 0, y: 0, angle: 0, pitch: 0, bob: 0, bobPhase: 0, walked: 0 };
const keys = new Set();
const prefs = loadPrefs();
let flicker = !reducedMotion.matches;
let touchMode = coarsePointer.matches;
let rafId = 0;
let lastFrame = 0;
let lastHud = 0;
let clock = 0;
let lockWarnedAt = -Infinity;

// --- Preferences --------------------------------------------------------

function loadPrefs() {
  const fallback = { minimap: false, sensitivity: 1 };
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return fallback;
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data)) return fallback;
    const sensitivity = Number(data.sensitivity);
    return {
      minimap: data.minimap === true,
      sensitivity: Number.isFinite(sensitivity) && sensitivity >= 0.3 && sensitivity <= 3 ? sensitivity : 1,
    };
  } catch {
    return fallback;
  }
}

function savePrefs() {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Storage may be full or disabled; preferences then last for this visit only.
  }
}

// --- Status, HUD, overlay -------------------------------------------------

let statusTimer = 0;
function say(message) {
  els.status.textContent = message;
  clearTimeout(statusTimer);
  statusTimer = window.setTimeout(() => {
    els.status.textContent = "";
  }, 6000);
}

function updateHud() {
  els.hudPos.textContent = `x ${player.x.toFixed(1)}, y ${player.y.toFixed(1)}`;
  els.hudDist.textContent = `${Math.floor(player.walked)} m`;
}

function setState(next) {
  state = next;
  els.body.dataset.state = next;
  const running = next === "running";
  els.overlay.hidden = running;
  els.touch.hidden = !(running && touchMode);
  els.pause.textContent = running ? "Pause" : next === "intro" ? "Start" : "Resume";
  if (next === "paused") {
    els.overlayTitle.textContent = "Paused";
    els.overlayIntro.textContent = "The lights keep humming. Resume when you are ready.";
    els.start.textContent = "Resume";
  } else if (next === "intro") {
    els.overlayTitle.textContent = "Enter the labyrinth";
    els.start.textContent = touchMode ? "Tap to start" : "Click to start";
  }
}

// --- Seeds and the world ----------------------------------------------------

function loadSeed(nextSeed) {
  seed = nextSeed;
  world = createWorld(seed);
  player.x = world.spawn.x;
  player.y = world.spawn.y;
  player.angle = world.spawn.angle;
  player.pitch = 0;
  player.walked = 0;
  els.hudSeed.textContent = seed;
  els.overlaySeed.textContent = seed;
  updateHud();
  drawFrame();
}

function seedFromLocation() {
  const parsed = parseSeedFromHash(window.location.hash);
  if (parsed) return parsed;
  const hadSeed = /(^#|&)seed=/.test(window.location.hash);
  const fresh = randomSeed();
  history.replaceState(null, "", hashForSeed(fresh));
  if (hadSeed) say("The seed in the address was not valid (letters, digits, - and _, up to 32), so a new one was made.");
  return fresh;
}

function newSeed() {
  const fresh = randomSeed();
  history.pushState(null, "", hashForSeed(fresh));
  loadSeed(fresh);
  say(`New seed ${fresh}. You are back at the start.`);
}

window.addEventListener("hashchange", () => {
  const parsed = parseSeedFromHash(window.location.hash);
  if (!parsed) {
    history.replaceState(null, "", hashForSeed(seed));
    say("Ignored an invalid seed in the address.");
    return;
  }
  if (parsed !== seed) {
    loadSeed(parsed);
    say(`Loaded seed ${parsed}.`);
  }
});

// --- Rendering --------------------------------------------------------------

function fitCanvas() {
  const rect = els.stage.getBoundingClientRect();
  const cssW = Math.max(1, rect.width);
  const cssH = Math.max(1, rect.height);
  const width = cssW >= 900 ? 400 : cssW >= 560 ? 320 : 240;
  const height = Math.round(Math.min(480, Math.max(120, (width * cssH) / cssW)));
  renderer.resize(width, height);
}

function drawFrame() {
  if (!world) return;
  const { height } = renderer.size();
  const camera = { x: player.x, y: player.y, angle: player.angle, pitch: player.pitch, bob: player.bob * height };
  renderer.render(world, camera, clock, flicker);
  if (!els.minimap.hidden) minimap.draw(world, player.x, player.y, player.angle);
}

function update(dt) {
  let turn = 0;
  if (keys.has("ArrowLeft")) turn -= 1;
  if (keys.has("ArrowRight")) turn += 1;
  player.angle += turn * TURN_SPEED * dt;

  let forward = 0;
  let strafe = 0;
  if (keys.has("KeyW") || keys.has("ArrowUp")) forward += 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) forward -= 1;
  if (keys.has("KeyD")) strafe += 1;
  if (keys.has("KeyA")) strafe -= 1;
  forward -= stick.y;
  strafe += stick.x;
  const length = Math.hypot(forward, strafe);
  if (length > 1) {
    forward /= length;
    strafe /= length;
  }
  const running = keys.has("ShiftLeft") || keys.has("ShiftRight");
  const speed = (running ? RUN_SPEED : WALK_SPEED) * dt;
  const cos = Math.cos(player.angle);
  const sin = Math.sin(player.angle);
  const dx = (cos * forward - sin * strafe) * speed;
  const dy = (sin * forward + cos * strafe) * speed;
  if (dx !== 0 || dy !== 0) {
    const moved = moveWithCollision(world.isSolid, player.x, player.y, dx, dy);
    const step = Math.hypot(moved.x - player.x, moved.y - player.y);
    player.x = moved.x;
    player.y = moved.y;
    player.walked += step;
    if (!reducedMotion.matches) {
      player.bobPhase += step * 8;
      player.bob = Math.sin(player.bobPhase) * 0.006;
    }
  } else {
    player.bob *= 0.85;
  }
}

function frame(now) {
  rafId = 0;
  if (state !== "running") return;
  const dt = Math.min(0.1, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  clock += dt;
  update(dt);
  drawFrame();
  if (now - lastHud > HUD_INTERVAL_MS) {
    lastHud = now;
    updateHud();
  }
  rafId = window.requestAnimationFrame(frame);
}

function startLoop() {
  if (rafId) return;
  lastFrame = performance.now();
  rafId = window.requestAnimationFrame(frame);
}

// --- Pause, resume, pointer lock ---------------------------------------------

function lockUnavailable() {
  const now = performance.now();
  if (now - lockWarnedAt < 10_000) return;
  lockWarnedAt = now;
  say("Could not capture the mouse. Click the view to try again, or drag with the mouse to look around.");
}

function requestLock() {
  if (touchMode || typeof els.view.requestPointerLock !== "function") return;
  if (document.pointerLockElement === els.view) return;
  try {
    const result = els.view.requestPointerLock();
    if (result && typeof result.catch === "function") result.catch(lockUnavailable);
  } catch {
    lockUnavailable();
  }
}

function releaseLock() {
  if (document.pointerLockElement && typeof document.exitPointerLock === "function") document.exitPointerLock();
}

function resume() {
  if (state === "running") return;
  setState("running");
  keys.clear();
  requestLock();
  startLoop();
  els.view.focus({ preventScroll: true });
}

function pause() {
  if (state !== "running") return;
  setState("paused");
  keys.clear();
  resetStick();
  releaseLock();
  drawFrame();
  els.start.focus({ preventScroll: true });
}

document.addEventListener("pointerlockchange", () => {
  const locked = document.pointerLockElement === els.view;
  if (locked) lockedAt = performance.now();
  els.body.classList.toggle("locked", locked);
  if (!locked && state === "running") pause();
});
document.addEventListener("pointerlockerror", lockUnavailable);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    pause();
    hum.setPaused(true).catch(() => {});
  } else {
    hum.setPaused(false).catch(() => {});
  }
});

window.addEventListener("blur", () => keys.clear());

// --- Keyboard ------------------------------------------------------------------

const GAME_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight"]);

function isFormField(target) {
  return target instanceof Element && Boolean(target.closest("input, select, textarea"));
}

window.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === "Escape") {
    if (state === "running") {
      event.preventDefault();
      pause();
    }
    return;
  }
  if (isFormField(event.target)) return;
  if (event.key === "m" || event.key === "M") {
    if (!event.repeat) toggleMinimap();
    return;
  }
  if (state === "running" && GAME_KEYS.has(event.code)) {
    keys.add(event.code);
    event.preventDefault();
  }
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.code);
});

// --- Mouse and touch -------------------------------------------------------------

function look(dx, dy, yawScale, pitchScale) {
  player.angle += dx * yawScale * prefs.sensitivity;
  player.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, player.pitch - dy * pitchScale * prefs.sensitivity));
}

// Some browsers report one large jump right after the pointer is captured;
// ignore movement for a moment after locking and drop implausible spikes.
const LOCK_SETTLE_MS = 150;
const MAX_MOUSE_STEP = 250;
let lockedAt = 0;

document.addEventListener("mousemove", (event) => {
  if (state !== "running" || document.pointerLockElement !== els.view) return;
  if (performance.now() - lockedAt < LOCK_SETTLE_MS) return;
  if (Math.abs(event.movementX) > MAX_MOUSE_STEP || Math.abs(event.movementY) > MAX_MOUSE_STEP) return;
  look(event.movementX, event.movementY, MOUSE_YAW, MOUSE_PITCH);
});

const stick = { x: 0, y: 0, pointer: null, cx: 0, cy: 0 };
let lookPointer = null;
let dragPointer = null;
const lastPoint = new Map();

function resetStick() {
  stick.x = 0;
  stick.y = 0;
  stick.pointer = null;
  lookPointer = null;
  dragPointer = null;
  lastPoint.clear();
  els.knob.style.setProperty("--kx", "0px");
  els.knob.style.setProperty("--ky", "0px");
}

function enableTouchMode() {
  if (touchMode) return;
  touchMode = true;
  els.body.classList.add("touch-mode");
  if (state === "running") els.touch.hidden = false;
  else if (state === "intro") els.start.textContent = "Tap to start";
}

els.stage.addEventListener("pointerdown", (event) => {
  if (event.pointerType === "touch") enableTouchMode();
  if (state !== "running") return;
  if (event.target instanceof Element && event.target.closest("button, input, .overlay")) return;
  if (event.pointerType === "touch" || event.pointerType === "pen") {
    const rect = els.stick.getBoundingClientRect();
    const onStick = event.clientX <= rect.right + 24 && event.clientY >= rect.top - 24;
    if (onStick && stick.pointer === null) {
      stick.pointer = event.pointerId;
      stick.cx = rect.left + rect.width / 2;
      stick.cy = rect.top + rect.height / 2;
      moveStick(event);
    } else if (lookPointer === null) {
      lookPointer = event.pointerId;
    }
    lastPoint.set(event.pointerId, { x: event.clientX, y: event.clientY });
    els.stage.setPointerCapture(event.pointerId);
    event.preventDefault();
  } else if (event.button === 0) {
    if (document.pointerLockElement !== els.view) {
      requestLock();
      dragPointer = event.pointerId;
      lastPoint.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }
  }
});

function moveStick(event) {
  let dx = event.clientX - stick.cx;
  let dy = event.clientY - stick.cy;
  const length = Math.hypot(dx, dy);
  if (length > STICK_RADIUS) {
    dx = (dx / length) * STICK_RADIUS;
    dy = (dy / length) * STICK_RADIUS;
  }
  stick.x = dx / STICK_RADIUS;
  stick.y = dy / STICK_RADIUS;
  els.knob.style.setProperty("--kx", `${dx.toFixed(1)}px`);
  els.knob.style.setProperty("--ky", `${dy.toFixed(1)}px`);
}

els.stage.addEventListener("pointermove", (event) => {
  if (state !== "running") return;
  if (event.pointerId === stick.pointer) {
    moveStick(event);
    return;
  }
  const previous = lastPoint.get(event.pointerId);
  if (!previous) return;
  const dx = event.clientX - previous.x;
  const dy = event.clientY - previous.y;
  lastPoint.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (event.pointerId === lookPointer) look(dx, dy, TOUCH_YAW, TOUCH_PITCH);
  else if (event.pointerId === dragPointer && document.pointerLockElement !== els.view) look(dx, dy, TOUCH_YAW * 0.6, TOUCH_PITCH * 0.6);
});

function endPointer(event) {
  lastPoint.delete(event.pointerId);
  if (event.pointerId === stick.pointer) {
    stick.pointer = null;
    stick.x = 0;
    stick.y = 0;
    els.knob.style.setProperty("--kx", "0px");
    els.knob.style.setProperty("--ky", "0px");
  }
  if (event.pointerId === lookPointer) lookPointer = null;
  if (event.pointerId === dragPointer) dragPointer = null;
}
els.stage.addEventListener("pointerup", endPointer);
els.stage.addEventListener("pointercancel", endPointer);

// --- Buttons and settings -----------------------------------------------------------

function toggleMinimap(force) {
  const show = typeof force === "boolean" ? force : els.minimap.hidden;
  els.minimap.hidden = !show;
  els.map.setAttribute("aria-pressed", String(show));
  prefs.minimap = show;
  savePrefs();
  if (show && world) minimap.draw(world, player.x, player.y, player.angle);
}

els.start.addEventListener("click", resume);
els.pause.addEventListener("click", () => (state === "running" ? pause() : resume()));
els.map.addEventListener("click", () => toggleMinimap());
for (const button of els.seedButtons) button.addEventListener("click", newSeed);

els.hum.addEventListener("click", async () => {
  const next = !hum.isOn();
  try {
    await hum.setOn(next);
    els.hum.setAttribute("aria-pressed", String(next));
    els.hum.textContent = next ? "Hum on" : "Hum off";
  } catch {
    els.hum.setAttribute("aria-pressed", "false");
    els.hum.textContent = "Hum off";
    say("Sound is not available in this browser.");
  }
});

function applyFlicker(on) {
  flicker = on;
  els.flicker.checked = on;
  els.body.dataset.flicker = on ? "on" : "off";
  drawFrame();
}
els.flicker.addEventListener("change", () => applyFlicker(els.flicker.checked));
reducedMotion.addEventListener("change", () => applyFlicker(!reducedMotion.matches));

els.sens.value = String(prefs.sensitivity);
els.sens.addEventListener("input", () => {
  const value = Number(els.sens.value);
  if (Number.isFinite(value) && value >= 0.3 && value <= 3) {
    prefs.sensitivity = value;
    savePrefs();
  }
});

// --- Start -----------------------------------------------------------------------------

new ResizeObserver(() => {
  fitCanvas();
  drawFrame();
}).observe(els.stage);

if (touchMode) els.body.classList.add("touch-mode");
fitCanvas();
applyFlicker(flicker);
loadSeed(seedFromLocation());
toggleMinimap(prefs.minimap);
setState("intro");
