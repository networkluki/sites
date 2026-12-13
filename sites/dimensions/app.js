// DOM wiring for the explorer: buttons, keys, hash links, sliders, the animation loop.

import { MAX_DIM, SHAPE_NAMES, alternatingSum, cubeEdges, cubeFaces, cubeVertices, faceCount, FACE_NAMES, isDim, totalElements } from "./ncube.js";
import { planesFor } from "./linalg.js";
import { buildFrame } from "./scene.js";
import { cubeShadowScene, tesseractShadowScene } from "./shadow.js";
import { drawCubeShadow, drawScene, drawTesseractShadow, fitCanvas } from "./render.js";
import { DIM_INFO, canvasLabel, jumpCaption, jumpSentence, planesHint, statusSentence } from "./content.js";
import {
  PREFS_KEY,
  clampAngles,
  formatHash,
  normalizeDegrees,
  parseHash,
  parsePrefs,
  planSteps,
  serializePrefs,
  spinAngles,
  stepSeconds,
  SPIN,
} from "./state.js";

const $ = (id) => document.getElementById(id);
const els = {
  viewer: $("viewer"),
  canvas: $("scene"),
  tag: $("viewer-tag"),
  caption: $("viewer-caption"),
  legend: $("legend"),
  dimButtons: [...document.querySelectorAll(".dim-btn")],
  prev: $("prev"),
  next: $("next"),
  play: $("play"),
  motionNote: $("motion-note"),
  status: $("status"),
  dimTitle: $("dim-title"),
  dimText: $("dim-text"),
  dimJump: $("dim-jump"),
  planesFieldset: document.querySelector(".planes"),
  planesHint: $("planes-hint"),
  sliders: $("plane-sliders"),
  resetAngles: $("reset-angles"),
  projection: $("projection"),
  faces: $("show-faces"),
  vertices: $("show-vertices"),
  shadowToggle: $("shadow-toggle"),
  shadow: $("shadow"),
  shadowCube: $("shadow-cube"),
  shadowTesseract: $("shadow-tesseract"),
  shadowAngle: $("shadow-angle"),
  shadowAngleOut: $("shadow-angle-out"),
  countsTable: $("counts-table"),
  countsVerify: $("counts-verify"),
};

const ctx = els.canvas.getContext("2d");
const shadowCtx = { cube: els.shadowCube.getContext("2d"), tesseract: els.shadowTesseract.getContext("2d") };
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const darkScheme = window.matchMedia("(prefers-color-scheme: dark)");
const reduced = () => reducedMotion.matches;
const SHADOW_SPIN = 16; // degrees per second in the shadow comparison
const SLIDER_SYNC_MS = 120;

// --- storage ------------------------------------------------------------------------

function loadPrefs() {
  let raw = null;
  try {
    raw = window.localStorage.getItem(PREFS_KEY);
  } catch {
    raw = null;
  }
  return parsePrefs(raw).prefs;
}

function savePrefs() {
  try {
    window.localStorage.setItem(PREFS_KEY, serializePrefs(state.prefs));
  } catch {
    // Storage may be full or blocked; the page keeps working with the current settings.
  }
}

// --- state --------------------------------------------------------------------------

const state = {
  dim: 0, // the shape currently settled on screen
  target: 0, // where the queued jumps lead
  step: null, // { from, to, start, duration } while a jump animates
  queue: [],
  angles: {}, // degrees per plane, e.g. { XW: 30 }
  playing: !reduced(),
  prefs: loadPrefs(),
  shadowOpen: false,
  shadowAngle: 0,
  chainLength: 1, // number of steps in the current chain of jumps (sets their speed)
};

let colors = readColors();
let rafId = 0;
let lastTime = 0;
let lastSliderSync = 0;

function readColors() {
  const css = getComputedStyle(document.documentElement);
  const v = (name) => css.getPropertyValue(name).trim();
  return {
    bg: v("--canvas-bg"),
    axes: [0, 1, 2, 3, 4].map((i) => v(`--axis-${i}`)),
    vertex: v("--vertex"),
    halo: v("--halo"),
    face: v("--face"),
    floor: v("--floor"),
    grid: v("--grid"),
    shadow: v("--shadow-fill"),
    shadowEdge: v("--shadow-edge"),
    solid: v("--solid"),
    ray: v("--ray"),
    lamp: v("--lamp"),
    lampGlow: v("--lamp-glow"),
    lightAxis: v("--light-axis"),
  };
}

function stepProgress(step, now) {
  return Math.min(1, Math.max(0, (now - step.start) / step.duration));
}

/** Dimension and extrusion progress of what is on screen right now. */
function currentShape(now) {
  const step = state.step;
  if (!step) return { dim: state.dim, t: 1 };
  const p = stepProgress(step, now);
  return { dim: Math.max(step.from, step.to), t: step.to > step.from ? p : 1 - p };
}

function spinDim() {
  return state.step ? Math.min(state.step.from, state.step.to) : state.dim;
}

function canSpin() {
  return Object.keys(SPIN[spinDim()] ?? {}).length > 0 || state.shadowOpen;
}

// --- animation loop -------------------------------------------------------------------

function requestFrame() {
  if (!rafId) rafId = window.requestAnimationFrame(tick);
}

function tick(now) {
  rafId = 0;
  const dt = lastTime ? (now - lastTime) / 1000 : 0;
  lastTime = now;
  advanceSteps(now);
  const spinning = state.playing && !reduced();
  if (spinning) {
    state.angles = spinAngles(state.angles, spinDim(), dt);
    if (state.shadowOpen) state.shadowAngle = (state.shadowAngle + SHADOW_SPIN * Math.min(dt, 0.1)) % 360;
  }
  draw(now);
  if (spinning && now - lastSliderSync > SLIDER_SYNC_MS) {
    lastSliderSync = now;
    syncSliders();
    syncShadowSlider();
  }
  if (state.step || state.queue.length || (spinning && canSpin())) requestFrame();
  else lastTime = 0;
}

function advanceSteps(now) {
  if (!state.step && state.queue.length) startStep(now);
  while (state.step && stepProgress(state.step, now) >= 1) {
    finishStep();
    if (state.queue.length) startStep(now);
  }
}

function startStep(now) {
  const next = state.queue.shift();
  state.step = { ...next, start: now, duration: stepSeconds(state.chainLength || 1) * 1000 };
  els.viewer.dataset.phase = "jumping";
  els.caption.textContent = jumpCaption(next.from, next.to);
  els.planesFieldset.disabled = true;
  updateLegend(Math.max(next.from, next.to));
}

function finishStep() {
  state.dim = state.step.to;
  state.angles = clampAngles(state.angles, state.dim);
  state.step = null;
  if (!state.queue.length) settle();
}

// --- jumping --------------------------------------------------------------------------

function jumpTo(target, { instant = false } = {}) {
  if (!isDim(target)) return;
  state.target = target;
  markTarget();
  writeHash();
  if (instant || reduced()) {
    state.step = null;
    state.queue = [];
    state.dim = target;
    state.angles = clampAngles(state.angles, target);
    settle();
    requestFrame();
    return;
  }
  const now = performance.now();
  let origin = state.dim;
  if (state.step) {
    const cur = state.step;
    const towardsFrom = (target - cur.from) * (cur.to - cur.from) <= 0;
    if (towardsFrom) {
      // Turn the running jump around instead of finishing it first.
      const p = stepProgress(cur, now);
      state.step = { from: cur.to, to: cur.from, start: now - (1 - p) * cur.duration, duration: cur.duration };
      els.caption.textContent = jumpCaption(cur.to, cur.from);
      origin = cur.from;
    } else {
      origin = cur.to;
    }
  }
  state.queue = planSteps(origin, target);
  state.chainLength = state.queue.length + (state.step ? 1 : 0);
  if (!state.step && !state.queue.length) settle();
  lastTime = 0;
  requestFrame();
}

function markTarget() {
  for (const b of els.dimButtons) b.setAttribute("aria-pressed", String(Number(b.dataset.dim) === state.target));
  els.viewer.dataset.target = String(state.target);
  els.prev.disabled = state.target === 0;
  els.next.disabled = state.target === MAX_DIM;
}

function writeHash() {
  const hash = formatHash(state.target);
  if (window.location.hash === hash) return;
  try {
    window.history.replaceState(null, "", hash);
  } catch {
    // Some embedded contexts forbid history changes; the deep link is optional.
  }
}

/** Updates everything that describes the settled shape. */
function settle() {
  const d = state.dim;
  const info = DIM_INFO[d];
  els.viewer.dataset.dim = String(d);
  els.viewer.dataset.phase = "idle";
  els.tag.textContent = `${d}D · ${SHAPE_NAMES[d]}`;
  els.caption.textContent = info.idle;
  els.dimTitle.textContent = info.title;
  els.dimText.textContent = info.text;
  els.dimJump.textContent = jumpSentence(d);
  els.status.textContent = statusSentence(d);
  els.canvas.setAttribute("aria-label", canvasLabel(d, state.prefs.projection));
  els.planesFieldset.disabled = false;
  for (const row of els.countsTable.tBodies[0].rows) {
    const current = Number(row.dataset.dim) === d;
    row.classList.toggle("current", current);
    if (current) row.setAttribute("aria-current", "true");
    else row.removeAttribute("aria-current");
  }
  updateLegend(d);
  buildSliders(d);
  updatePlayButton();
}

function updateLegend(dim) {
  els.legend.hidden = dim === 0;
  for (const li of els.legend.children) li.hidden = Number(li.dataset.axis) >= dim;
}

// --- sliders ------------------------------------------------------------------------

function buildSliders(dim) {
  els.planesHint.textContent = planesHint(dim);
  const planes = planesFor(dim);
  els.resetAngles.hidden = planes.length === 0;
  const existing = [...els.sliders.querySelectorAll("input")].map((i) => i.dataset.plane).join(",");
  if (existing === planes.map((p) => p.key).join(",")) {
    syncSliders();
    return;
  }
  els.sliders.replaceChildren();
  for (const { key } of planes) {
    const wrap = document.createElement("div");
    wrap.className = "plane";
    const head = document.createElement("div");
    head.className = "plane-head";
    const label = document.createElement("label");
    label.className = "plane-name";
    if (key.includes("V")) label.classList.add("has-v");
    else if (key.includes("W")) label.classList.add("has-w");
    label.htmlFor = `plane-${key}`;
    label.textContent = key;
    const hidden = document.createElement("span");
    hidden.className = "visually-hidden";
    hidden.textContent = " plane";
    label.append(hidden);
    const out = document.createElement("output");
    out.id = `plane-${key}-out`;
    out.htmlFor = `plane-${key}`;
    const input = document.createElement("input");
    input.type = "range";
    input.id = `plane-${key}`;
    input.min = "-180";
    input.max = "180";
    input.step = "1";
    input.dataset.plane = key;
    input.addEventListener("input", () => {
      state.angles[key] = normalizeDegrees(Number(input.value));
      if (state.playing) setPlaying(false);
      writeSlider(input, out, state.angles[key]);
      requestFrame();
    });
    head.append(label, out);
    wrap.append(head, input);
    els.sliders.append(wrap);
  }
  syncSliders();
}

function writeSlider(input, out, deg) {
  const rounded = Math.round(deg);
  if (document.activeElement !== input || !state.playing) input.value = String(rounded);
  input.setAttribute("aria-valuetext", `${rounded} degrees`);
  out.textContent = `${rounded}°`;
}

function syncSliders() {
  for (const input of els.sliders.querySelectorAll("input")) {
    const out = document.getElementById(`${input.id}-out`);
    writeSlider(input, out, state.angles[input.dataset.plane] ?? 0);
  }
}

function syncShadowSlider() {
  if (!state.shadowOpen) return;
  const deg = Math.round(state.shadowAngle) % 360;
  els.shadowAngle.value = String(deg);
  els.shadowAngle.setAttribute("aria-valuetext", `${deg} degrees`);
  els.shadowAngleOut.textContent = `${deg}°`;
}

// --- play / pause -------------------------------------------------------------------

function setPlaying(on) {
  state.playing = Boolean(on) && !reduced();
  updatePlayButton();
  if (!state.playing) syncSliders();
  lastTime = 0;
  requestFrame();
}

function updatePlayButton() {
  const r = reduced();
  els.motionNote.hidden = !r;
  els.play.disabled = r;
  els.play.textContent = r ? "Rotation off (reduced motion)" : state.playing ? "Pause rotation" : "Play rotation";
  els.viewer.dataset.rotating = String(state.playing && !r);
}

// --- drawing ------------------------------------------------------------------------

function draw(now = performance.now()) {
  const { dim, t } = currentShape(now);
  const frame = buildFrame({ dim, t, anglesDeg: state.angles, projection: state.prefs.projection, faces: state.prefs.faces });
  const size = fitCanvas(els.canvas, ctx);
  drawScene(ctx, frame, { ...size, colors, projection: state.prefs.projection, showVertices: state.prefs.vertices });
  if (state.shadowOpen) drawShadows();
}

function drawShadows() {
  const cube = fitCanvas(els.shadowCube, shadowCtx.cube);
  drawCubeShadow(shadowCtx.cube, cubeShadowScene(state.shadowAngle), { ...cube, colors });
  const tess = fitCanvas(els.shadowTesseract, shadowCtx.tesseract);
  drawTesseractShadow(shadowCtx.tesseract, tesseractShadowScene(state.shadowAngle), { ...tess, colors });
}

// --- counts table -------------------------------------------------------------------

function buildCountsTable() {
  const head = document.createElement("tr");
  for (const text of ["Dimension", "Shape", ...FACE_NAMES, "All parts"]) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = text;
    head.append(th);
  }
  els.countsTable.tHead.replaceChildren(head);
  const body = els.countsTable.tBodies[0];
  body.replaceChildren();
  const problems = [];
  for (let n = 0; n <= MAX_DIM; n += 1) {
    const tr = document.createElement("tr");
    tr.dataset.dim = String(n);
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = `${n}D`;
    const name = document.createElement("td");
    name.textContent = SHAPE_NAMES[n];
    tr.append(th, name);
    for (let k = 0; k <= MAX_DIM; k += 1) {
      const td = document.createElement("td");
      const count = faceCount(n, k);
      td.textContent = String(count);
      if (count === 0) td.className = "zero";
      tr.append(td);
    }
    const total = document.createElement("td");
    total.textContent = String(totalElements(n));
    tr.append(total);
    body.append(tr);

    // Cross-check the formula against the shapes that are actually drawn.
    if (cubeVertices(n).length !== faceCount(n, 0)) problems.push(`${n}D vertices`);
    if (cubeEdges(n).length !== faceCount(n, 1)) problems.push(`${n}D edges`);
    for (let k = 0; k <= n; k += 1) {
      const faces = cubeFaces(n, k);
      if (faces.length !== faceCount(n, k) || faces.some((f) => f.vertices.length !== 2 ** k)) problems.push(`${n}D ${k}-faces`);
    }
    if (alternatingSum(n) !== 1 || totalElements(n) !== 3 ** n) problems.push(`${n}D sums`);
  }
  if (problems.length) {
    els.countsVerify.textContent = `Mismatch between formula and generated shapes: ${problems.join(", ")}.`;
    els.countsVerify.classList.add("bad");
  } else {
    els.countsVerify.textContent =
      "Checked in your browser just now: the shapes drawn above have exactly these numbers of vertices, edges and k-faces for every n from 0 to 5. The 1 in each row is the shape itself.";
  }
}

// --- events -------------------------------------------------------------------------

function applyPrefsToControls() {
  els.projection.value = state.prefs.projection;
  els.faces.checked = state.prefs.faces;
  els.vertices.checked = state.prefs.vertices;
}

function setShadowOpen(open) {
  state.shadowOpen = open;
  els.shadow.hidden = !open;
  els.shadowToggle.setAttribute("aria-expanded", String(open));
  els.shadowToggle.textContent = open ? "Hide the shadow comparison" : "Show the shadow comparison";
  if (open) {
    syncShadowSlider();
    els.shadow.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "nearest" });
  }
  lastTime = 0;
  requestFrame();
}

function onKey(event) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  const target = event.target;
  const tag = target?.tagName;
  if (tag === "SELECT" || tag === "TEXTAREA" || (tag === "INPUT" && target.type !== "range" && target.type !== "checkbox")) return;
  if (/^[0-5]$/.test(event.key)) {
    event.preventDefault();
    jumpTo(Number(event.key));
    return;
  }
  if (target !== els.canvas) return;
  if (event.key === "ArrowRight" || event.key === "ArrowUp") {
    event.preventDefault();
    jumpTo(Math.min(MAX_DIM, state.target + 1));
  } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
    event.preventDefault();
    jumpTo(Math.max(0, state.target - 1));
  } else if (event.key === " ") {
    event.preventDefault();
    setPlaying(!state.playing);
  }
}

function init() {
  buildCountsTable();
  applyPrefsToControls();

  for (const b of els.dimButtons) b.addEventListener("click", () => jumpTo(Number(b.dataset.dim)));
  els.prev.addEventListener("click", () => jumpTo(Math.max(0, state.target - 1)));
  els.next.addEventListener("click", () => jumpTo(Math.min(MAX_DIM, state.target + 1)));
  els.play.addEventListener("click", () => setPlaying(!state.playing));
  els.resetAngles.addEventListener("click", () => {
    state.angles = {};
    syncSliders();
    requestFrame();
  });
  els.projection.addEventListener("change", () => {
    state.prefs.projection = els.projection.value === "parallel" ? "parallel" : "perspective";
    els.canvas.setAttribute("aria-label", canvasLabel(state.dim, state.prefs.projection));
    savePrefs();
    requestFrame();
  });
  els.faces.addEventListener("change", () => {
    state.prefs.faces = els.faces.checked;
    savePrefs();
    requestFrame();
  });
  els.vertices.addEventListener("change", () => {
    state.prefs.vertices = els.vertices.checked;
    savePrefs();
    requestFrame();
  });
  els.shadowToggle.addEventListener("click", () => setShadowOpen(!state.shadowOpen));
  els.shadowAngle.addEventListener("input", () => {
    state.shadowAngle = Number(els.shadowAngle.value) || 0;
    if (state.playing) setPlaying(false);
    syncShadowSlider();
    requestFrame();
  });
  document.addEventListener("keydown", onKey);

  window.addEventListener("hashchange", () => {
    const d = parseHash(window.location.hash);
    if (d === null) writeHash();
    else if (d !== state.target) jumpTo(d);
  });
  reducedMotion.addEventListener("change", () => {
    if (reduced()) {
      state.playing = false;
      jumpTo(state.target, { instant: true });
    }
    updatePlayButton();
    requestFrame();
  });
  darkScheme.addEventListener("change", () => {
    colors = readColors();
    requestFrame();
  });
  const resize = new ResizeObserver(() => requestFrame());
  resize.observe(els.canvas);
  resize.observe(els.shadowCube);
  resize.observe(els.shadowTesseract);

  const fromHash = parseHash(window.location.hash);
  if (fromHash !== null) {
    jumpTo(fromHash, { instant: true });
  } else {
    if (window.location.hash) {
      try {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
      } catch {
        // ignore: the invalid hash simply stays in the address bar
      }
    }
    state.target = 0;
    markTarget();
    settle();
  }
  els.viewer.dataset.ready = "true";
  requestFrame();
}

init();
