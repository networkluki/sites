// DOM, input and the render loop for the car configurator.
// three.js (scene.js) is only loaded when WebGL 2 is available.
import { DIMENSIONS, RIM_STYLES } from "./car-geometry.js";
import {
  clampSteer,
  ackermann,
  bootAngle,
  createToggle,
  doorAngle,
  eased,
  phaseOf,
  stepToggle,
  stepTurntable,
  stepWheelSpin,
  toggle,
} from "./animation.js";
import { DEFAULT_PAINT, FINISHES, PAINT_PRESETS, normaliseHex } from "./colour.js";
import { createOrbit, dampOrbit, orbitDrag, orbitKey, orbitZoom, pinchDistance, wheelFactor } from "./orbit.js";

const $ = (id) => document.getElementById(id);
const body = document.body;
const canvas = $("view");
const ui = {
  panel: $("panel"),
  fallback: $("fallback"),
  swatches: $("swatches"),
  custom: $("paint-custom"),
  paintName: $("paint-name"),
  doors: $("doors"),
  boot: $("boot"),
  lights: $("lights"),
  explode: $("explode"),
  drive: $("drive"),
  steer: $("steer"),
  steerValue: $("steer-value"),
  turntable: $("turntable"),
  turntableNote: $("turntable-note"),
  wireframe: $("wireframe"),
  reset: $("reset-view"),
};

const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

const state = {
  paint: DEFAULT_PAINT,
  finish: "gloss",
  rims: "five",
  env: "studio",
  lights: false,
  wireframe: false,
  driving: false,
  turntable: !motionQuery.matches,
  reducedMotion: motionQuery.matches,
  steer: 0,
  spin: 0,
  yaw: 0,
  doors: createToggle({ duration: 1.1 }),
  boot: createToggle({ duration: 1 }),
  explode: createToggle({ duration: 1.3 }),
};

let scene = null;
let orbitGoal = createOrbit();
let orbit = { ...orbitGoal };
let dirty = true;
let lastTime = performance.now();
let lastInfo = "";
let lastInfoTime = 0;
let renderedLastFrame = false;
let qualityWarmupUntil = 0;
const frameTimes = [];

// ---------- UI state ----------

function setPressed(button, on, onText, offText) {
  button.setAttribute("aria-pressed", String(on));
  button.textContent = on ? onText : offText;
}

function presetName(hex) {
  return PAINT_PRESETS.find((p) => p.hex === hex)?.name ?? `Custom ${hex}`;
}

function renderSwatches() {
  for (const preset of PAINT_PRESETS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "swatch";
    button.dataset.hex = preset.hex;
    button.setAttribute("aria-label", preset.name);
    button.title = preset.name;
    button.style.setProperty("--swatch", preset.hex);
    button.addEventListener("click", () => setPaint(preset.hex));
    ui.swatches.append(button);
  }
}

function setPaint(hex) {
  const clean = normaliseHex(hex);
  if (!clean) return;
  state.paint = clean;
  scene?.setPaint(clean);
  ui.custom.value = clean;
  ui.paintName.textContent = presetName(clean);
  for (const b of ui.swatches.querySelectorAll(".swatch")) b.setAttribute("aria-pressed", String(b.dataset.hex === clean));
  body.dataset.paint = clean;
  dirty = true;
}

function setFinish(finish) {
  if (!FINISHES.includes(finish)) return;
  state.finish = finish;
  scene?.setFinish(finish);
  body.dataset.finish = finish;
  dirty = true;
}

function setRims(style) {
  if (!RIM_STYLES.includes(style)) return;
  state.rims = style;
  scene?.setRims(style);
  body.dataset.rims = style;
  dirty = true;
}

function setEnv(name) {
  if (name !== "studio" && name !== "night") return;
  state.env = name;
  scene?.setEnvironment(name);
  body.dataset.env = name;
  dirty = true;
}

function steerText(deg) {
  if (deg === 0) return "straight";
  const { left, right } = ackermann(deg, DIMENSIONS.frontAxle - DIMENSIONS.rearAxle, DIMENSIONS.track);
  return `${Math.abs(deg)}° ${deg > 0 ? "left" : "right"} (L ${Math.abs(left).toFixed(1)}°, R ${Math.abs(right).toFixed(1)}°)`;
}

function syncButtons() {
  const doorsOpen = state.doors.target === 1;
  const bootOpen = state.boot.target === 1;
  const exploded = state.explode.target === 1;
  setPressed(ui.doors, doorsOpen, "Close doors", "Open doors");
  setPressed(ui.boot, bootOpen, "Close boot", "Open boot");
  setPressed(ui.lights, state.lights, "Lights off", "Lights on");
  setPressed(ui.explode, exploded, "Assemble", "Exploded view");
  setPressed(ui.drive, state.driving, "Stop", "Drive");
  body.dataset.lights = state.lights ? "on" : "off";
  body.dataset.drive = state.driving ? "on" : "off";
  body.dataset.wireframe = state.wireframe ? "on" : "off";
  body.dataset.turntable = state.turntable ? "on" : "off";
}

function syncPhases() {
  body.dataset.doors = phaseOf(state.doors);
  body.dataset.boot = phaseOf(state.boot);
  body.dataset.exploded = phaseOf(state.explode);
}

function setMotion() {
  state.reducedMotion = motionQuery.matches;
  body.dataset.motion = state.reducedMotion ? "reduced" : "full";
  if (state.reducedMotion) state.turntable = false;
  ui.turntable.disabled = state.reducedMotion;
  ui.turntable.checked = state.turntable;
  ui.turntableNote.hidden = !state.reducedMotion;
  syncButtons();
}

// ---------- Controls ----------

function bindControls() {
  renderSwatches();
  ui.custom.addEventListener("input", () => setPaint(ui.custom.value));
  for (const input of document.querySelectorAll('input[name="finish"]')) input.addEventListener("change", () => input.checked && setFinish(input.value));
  for (const input of document.querySelectorAll('input[name="rims"]')) input.addEventListener("change", () => input.checked && setRims(input.value));
  for (const input of document.querySelectorAll('input[name="env"]')) input.addEventListener("change", () => input.checked && setEnv(input.value));

  ui.doors.addEventListener("click", () => {
    state.doors = toggle(state.doors);
    syncButtons();
    dirty = true;
  });
  ui.boot.addEventListener("click", () => {
    state.boot = toggle(state.boot);
    syncButtons();
    dirty = true;
  });
  ui.explode.addEventListener("click", () => {
    state.explode = toggle(state.explode);
    syncButtons();
    dirty = true;
  });
  ui.lights.addEventListener("click", () => {
    state.lights = !state.lights;
    scene?.setLights(state.lights);
    syncButtons();
    dirty = true;
  });
  ui.drive.addEventListener("click", () => {
    state.driving = !state.driving;
    syncButtons();
    dirty = true;
  });
  ui.steer.addEventListener("input", () => {
    state.steer = clampSteer(ui.steer.value);
    ui.steerValue.textContent = steerText(state.steer);
    body.dataset.steer = String(state.steer);
    dirty = true;
  });
  ui.turntable.addEventListener("change", () => {
    state.turntable = ui.turntable.checked && !state.reducedMotion;
    syncButtons();
    dirty = true;
  });
  ui.wireframe.addEventListener("change", () => {
    state.wireframe = ui.wireframe.checked;
    scene?.setWireframe(state.wireframe);
    syncButtons();
    dirty = true;
  });
  ui.reset.addEventListener("click", () => {
    orbitGoal = createOrbit();
    state.yaw = 0;
    dirty = true;
  });
  motionQuery.addEventListener("change", () => {
    setMotion();
    dirty = true;
  });
}

function bindOrbit() {
  const pointers = new Map();
  let pinchStart = 0;
  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture?.(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchStart = pinchDistance(a, b);
    }
  });
  canvas.addEventListener("pointermove", (event) => {
    const prev = pointers.get(event.pointerId);
    if (!prev) return;
    const next = { x: event.clientX, y: event.clientY };
    pointers.set(event.pointerId, next);
    if (pointers.size === 1) {
      orbitGoal = orbitDrag(orbitGoal, next.x - prev.x, next.y - prev.y);
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = pinchDistance(a, b);
      if (pinchStart > 0 && d > 0) orbitGoal = orbitZoom(orbitGoal, pinchStart / d);
      pinchStart = d;
    }
    dirty = true;
  });
  const end = (event) => {
    pointers.delete(event.pointerId);
    pinchStart = 0;
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      orbitGoal = orbitZoom(orbitGoal, wheelFactor(event.deltaY));
      dirty = true;
    },
    { passive: false },
  );
  canvas.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = orbitKey(orbitGoal, event.key);
    if (!next) return;
    event.preventDefault();
    orbitGoal = next;
    if (event.key === "Home") state.yaw = 0;
    dirty = true;
  });
}

// ---------- Loop ----------

function resize() {
  if (!scene) return;
  const rect = canvas.getBoundingClientRect();
  scene.resize(rect.width, rect.height, window.devicePixelRatio || 1);
  dirty = true;
}

function publish(now) {
  if (now - lastInfoTime < 80) return;
  lastInfoTime = now;
  const info = {
    ...scene.info(),
    cameraYaw: Math.round((orbit.yaw * 180) / Math.PI),
    cameraPitch: Math.round((orbit.pitch * 180) / Math.PI),
    cameraDistance: Math.round(orbit.distance * 100) / 100,
  };
  const text = JSON.stringify(info);
  if (text === lastInfo) return;
  lastInfo = text;
  for (const [key, value] of Object.entries(info)) canvas.dataset[key] = String(value);
}

/**
 * Adaptive quality: while frames render back to back, look at the last few
 * frame times. Slow devices (or software rendering) drop to a lower pixel
 * ratio and finally lose the floor reflection, so the controls stay responsive.
 */
function adaptQuality(dt, now) {
  // Ignore the first seconds: shader compilation makes early frames slow on every device.
  if (!(dt > 0) || scene.quality === 0 || now < qualityWarmupUntil) return;
  frameTimes.push(dt);
  if (frameTimes.length < 6) return;
  const sorted = [...frameTimes].sort((a, b) => a - b);
  const median = (sorted[2] + sorted[3]) / 2;
  frameTimes.length = 0;
  if (median > 0.09) scene.setQuality(0);
  else if (median > 0.045) scene.setQuality(scene.quality - 1);
  else return;
  qualityWarmupUntil = now + 500;
  resize();
}

function frame(now) {
  const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  const instant = state.reducedMotion;
  const before = [state.doors, state.boot, state.explode];
  state.doors = stepToggle(state.doors, dt, { instant });
  state.boot = stepToggle(state.boot, dt, { instant });
  state.explode = stepToggle(state.explode, dt, { instant });
  const animating = before[0] !== state.doors || before[1] !== state.boot || before[2] !== state.explode;
  if (state.driving) state.spin = stepWheelSpin(state.spin, { dt, radius: DIMENSIONS.wheelRadius });
  if (state.turntable) state.yaw = stepTurntable(state.yaw, dt, true);
  const nextOrbit = dampOrbit(orbit, orbitGoal, dt, { instant });
  const moving = nextOrbit.yaw !== orbit.yaw || nextOrbit.pitch !== orbit.pitch || nextOrbit.distance !== orbit.distance;
  orbit = nextOrbit;
  syncPhases();

  const render = dirty || animating || moving || state.driving || state.turntable;
  if (render && renderedLastFrame) adaptQuality(dt, now);
  renderedLastFrame = render;
  if (render) {
    scene.setPose({
      doors: doorAngle(state.doors),
      boot: bootAngle(state.boot),
      explode: eased(state.explode),
      spin: state.spin,
      steer: state.steer,
      yaw: state.yaw,
    });
    scene.render(orbit);
    dirty = false;
  }
  publish(now);
  requestAnimationFrame(frame);
}

// ---------- Boot ----------

function hasWebGL2() {
  try {
    if (typeof window.WebGL2RenderingContext === "undefined") return false;
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function showFallback() {
  body.dataset.state = "unsupported";
  ui.panel.hidden = true;
  ui.fallback.hidden = false;
}

async function boot() {
  bindControls();
  setMotion();
  syncButtons();
  syncPhases();
  body.dataset.env = state.env;
  body.dataset.steer = "0";
  if (!hasWebGL2()) {
    showFallback();
    return;
  }
  try {
    const { createCarScene } = await import("./scene.js");
    scene = createCarScene(canvas, { rimStyle: state.rims });
  } catch {
    showFallback();
    return;
  }
  setPaint(state.paint);
  setFinish(state.finish);
  setRims(state.rims);
  setEnv(state.env);
  scene.setLights(state.lights);
  scene.setWireframe(state.wireframe);
  bindOrbit();
  canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
  new ResizeObserver(resize).observe(canvas);
  resize();
  ui.panel.hidden = false;
  body.dataset.state = "ready";
  lastTime = performance.now();
  qualityWarmupUntil = lastTime + 2000;
  requestAnimationFrame(frame);
}

boot();
