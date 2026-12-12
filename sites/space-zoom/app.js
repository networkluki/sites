// DOM, input and animation for "Zoom out to infinity".
import { MAX_ZOOM, bandAt, clampZoom, parseZoom, readout, scaleBar, superscript } from "./scale.js";
import { IMAGINED_FROM, IMAGINED_JUMPS, MILESTONES, bracket, findMilestone, milestoneAt, neighbours } from "./milestones.js";
import { createRenderer } from "./render.js";

const $ = (id) => document.getElementById(id);
const canvas = $("sky");
const ui = {
  primary: $("readout-primary"),
  metres: $("readout-metres"),
  bar: $("bar"),
  barLabel: $("bar-label"),
  badges: $("info-badges"),
  title: $("info-title"),
  value: $("info-value"),
  detail: $("info-detail"),
  sources: $("info-sources"),
  toggle: $("info-toggle"),
  infoBody: $("info-body"),
  zoomIn: $("zoom-in"),
  zoomOut: $("zoom-out"),
  play: $("play"),
  prev: $("prev"),
  next: $("next"),
  jump: $("jump"),
  motionNote: $("motion-note"),
  live: $("live"),
};

const AUTO_SPEED = 0.35; // powers of ten per second
const STEP = 0.1;
const START = findMilestone("earth").frame;
const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
let reduced = motionQuery.matches;

const renderer = createRenderer(canvas, { reducedMotion: reduced });

const state = {
  z: START,
  target: START,
  playing: false,
  dirty: true,
  lastDraw: 0,
  infoKey: "",
};

// ---------- Info panel ----------
function setBadges(list) {
  ui.badges.replaceChildren(
    ...list.map(([text, kind]) => {
      const span = document.createElement("span");
      span.className = `badge badge-${kind}`;
      span.textContent = text;
      return span;
    }),
  );
}

function setSources(sources) {
  ui.sources.replaceChildren(
    ...sources.map((s) => {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = s.url;
      a.textContent = s.label;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      li.append("Source: ", a);
      return li;
    }),
  );
}

const STYLE_NAMES = {
  foam: "bubble foam",
  lattice: "a glowing lattice",
  spiral: "spiral arms of light",
  shells: "nested shells",
  strands: "drifting strands",
};

function updateInfo(z) {
  if (z >= IMAGINED_FROM) {
    const band = bandAt(z);
    const key = `band-${band}`;
    if (key === state.infoKey) return;
    state.infoKey = key;
    setBadges([["Imagined", "imagined"]]);
    ui.title.textContent = "Beyond what we can observe";
    ui.value.textContent = `Scale band 10${superscript(band)} m: ${STYLE_NAMES[renderer.bandStyle(band)] ?? "imagined structure"}`;
    ui.detail.textContent =
      "Nothing here is real data. The observable universe is about 93 billion light-years across, and whatever lies beyond it cannot be seen, even in principle. This structure is generated from a seed for each power of ten, so it looks the same when you come back. The zoom never ends.";
    setSources([]);
    announce(`Beyond what we can observe. Imagined scale band 10 to the power of ${band} metres.`);
    return;
  }
  const m = milestoneAt(z);
  if (m) {
    if (m.id === state.infoKey) return;
    state.infoKey = m.id;
    const badges = [];
    if (m.estimate) badges.push(["Estimate", "estimate"]);
    else if (m.approx) badges.push(["Approximate", "approx"]);
    else badges.push(["Measured", "fact"]);
    setBadges(badges);
    ui.title.textContent = m.name;
    ui.value.textContent = m.value;
    ui.detail.textContent = m.detail;
    setSources(m.sources);
    announce(`${m.name}. ${m.value}.`);
    return;
  }
  const { below, above } = bracket(z);
  const key = `between-${below?.id}-${above?.id}`;
  if (key === state.infoKey) return;
  state.infoKey = key;
  setBadges([["Between milestones", "between"]]);
  ui.title.textContent = below && above ? `Between ${lowerFirst(below.name)} and ${lowerFirst(above.name)}` : above ? `Closer than ${lowerFirst(above.name)}` : "Zooming on";
  ui.value.textContent = "";
  ui.detail.textContent = above ? `Keep zooming out to reach ${lowerFirst(above.name)}, or use the list to jump.` : "Keep zooming out.";
  setSources([]);
}

function lowerFirst(text) {
  return text.startsWith("The ") ? `the ${text.slice(4)}` : text;
}

let announceTimer = 0;
function announce(text) {
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => {
    ui.live.textContent = text;
  }, 400);
}

// ---------- Readout and controls ----------
function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

function updateReadout(z) {
  const r = readout(z);
  setText(ui.primary, r.primary.text);
  ui.primary.setAttribute("aria-label", r.primary.speech);
  setText(ui.metres, r.metres.text);
  ui.metres.setAttribute("aria-label", r.metres.speech);
  const bar = scaleBar(z, window.innerWidth);
  ui.bar.style.setProperty("--bar", `${Math.max(1, Math.min(bar.px, 400)).toFixed(1)}px`);
  setText(ui.barLabel, bar.label);
}

function updateControls(z) {
  const { previous } = neighbours(z);
  ui.prev.disabled = !previous;
  ui.zoomIn.disabled = z <= 6 + 1e-9 && state.target <= 6 + 1e-9;
  ui.zoomOut.disabled = state.target >= MAX_ZOOM;
  const current = milestoneAt(z, 0.05);
  const imagined = IMAGINED_JUMPS.find((j) => Math.abs(j.frame - z) < 0.05);
  const value = current?.id ?? imagined?.id ?? "";
  if (ui.jump.value !== value) ui.jump.value = value;
}

function updateAll() {
  updateReadout(state.z);
  updateInfo(state.z);
  updateControls(state.z);
}

let hashTimer = 0;
function scheduleHash() {
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => {
    const text = `#z=${Number(state.z.toFixed(3))}`;
    if (window.location.hash !== text) history.replaceState(null, "", text);
  }, 350);
}

function setTarget(z, { instant = false } = {}) {
  state.target = clampZoom(z, state.target);
  if (instant || reduced) {
    state.z = state.target;
    draw(performance.now());
    updateAll();
    scheduleHash();
  }
  state.dirty = true;
}

function zoomBy(delta) {
  setTarget(state.target + delta);
}

function setPlaying(on) {
  state.playing = Boolean(on) && !reduced;
  ui.play.setAttribute("aria-pressed", String(state.playing));
  ui.play.textContent = state.playing ? "Pause auto-zoom" : "Play auto-zoom";
  if (!state.playing) state.target = state.z;
  state.dirty = true;
}

function jumpTo(frame) {
  setPlaying(false);
  setTarget(frame);
}

function step(direction) {
  const { previous, next } = neighbours(state.target);
  if (direction < 0 && previous) jumpTo(previous.frame);
  else if (direction > 0) jumpTo(next ? next.frame : state.target + 5);
}

// Jump list.
function buildJumpList() {
  const placeholder = new Option("Jump to a milestone…", "");
  placeholder.disabled = true;
  const real = document.createElement("optgroup");
  real.label = "Measured and estimated";
  for (const m of MILESTONES) real.append(new Option(m.name, m.id));
  const imagined = document.createElement("optgroup");
  imagined.label = "Beyond what we can observe";
  for (const j of IMAGINED_JUMPS) imagined.append(new Option(j.name, j.id));
  ui.jump.replaceChildren(placeholder, real, imagined);
}
buildJumpList();

ui.jump.addEventListener("change", () => {
  const target = findMilestone(ui.jump.value);
  if (target) jumpTo(target.frame);
});
ui.zoomIn.addEventListener("click", () => zoomBy(-STEP * 3));
ui.zoomOut.addEventListener("click", () => zoomBy(STEP * 3));
ui.play.addEventListener("click", () => setPlaying(!state.playing));
ui.prev.addEventListener("click", () => step(-1));
ui.next.addEventListener("click", () => step(1));
ui.toggle.addEventListener("click", () => setInfoOpen(ui.toggle.getAttribute("aria-expanded") !== "true"));

function setInfoOpen(open) {
  ui.toggle.setAttribute("aria-expanded", String(open));
  ui.toggle.textContent = open ? "Hide details" : "Show details";
  ui.infoBody.hidden = !open;
}
if (window.matchMedia("(max-width: 640px)").matches) setInfoOpen(false);

// ---------- Keyboard ----------
document.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const tag = event.target?.tagName;
  const inField = tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA";
  const onButton = tag === "BUTTON" || tag === "A";
  const big = event.shiftKey ? 10 : 1;
  switch (event.key) {
    case "+":
    case "=":
      zoomBy(-STEP * big);
      break;
    case "-":
    case "_":
      zoomBy(STEP * big);
      break;
    case "ArrowUp":
      if (inField) return;
      zoomBy(-STEP * big);
      break;
    case "ArrowDown":
      if (inField) return;
      zoomBy(STEP * big);
      break;
    case "PageUp":
      step(-1);
      break;
    case "PageDown":
      step(1);
      break;
    case "Home":
      if (inField) return;
      jumpTo(START);
      break;
    case "End":
      if (inField) return;
      jumpTo(findMilestone("observable").frame);
      break;
    case " ":
      if (inField || onButton) return;
      setPlaying(!state.playing);
      break;
    case "p":
    case "P":
      if (inField) return;
      setPlaying(!state.playing);
      break;
    default:
      return;
  }
  event.preventDefault();
});

// ---------- Wheel, trackpad and pinch ----------
canvas.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    let dy = event.deltaY;
    if (event.deltaMode === 1) dy *= 33;
    else if (event.deltaMode === 2) dy *= window.innerHeight;
    const factor = event.ctrlKey ? 0.01 : 0.0018; // ctrlKey: trackpad pinch
    const delta = Math.max(-1, Math.min(1, dy * factor));
    if (Number.isFinite(delta)) {
      if (state.playing) setPlaying(false);
      zoomBy(delta);
    }
  },
  { passive: false },
);

const pointers = new Map();
let pinch = null;
canvas.addEventListener("pointerdown", (event) => {
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  try {
    canvas.setPointerCapture(event.pointerId);
  } catch {
    // Pointer already gone; the gesture still works without capture.
  }
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    if (state.playing) setPlaying(false);
    pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y), z: state.target };
  }
});
canvas.addEventListener("pointermove", (event) => {
  if (!pointers.has(event.pointerId)) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const distance = Math.hypot(a.x - b.x, a.y - b.y);
    if (distance > 10 && pinch.distance > 10) setTarget(pinch.z - Math.log10(distance / pinch.distance) * 1.5);
  }
});
const endPointer = (event) => {
  pointers.delete(event.pointerId);
  if (pointers.size < 2) pinch = null;
};
canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);

// ---------- Hash ----------
function zoomFromHash() {
  const match = /^#z=(.+)$/.exec(window.location.hash);
  return match ? parseZoom(decodeURIComponent(match[1])) : null;
}
window.addEventListener("hashchange", () => {
  const z = zoomFromHash();
  if (z !== null) jumpTo(z);
});

// ---------- Motion preference ----------
function applyMotion() {
  document.body.dataset.motion = reduced ? "reduced" : "full";
  renderer.setReducedMotion(reduced);
  ui.play.disabled = reduced;
  ui.motionNote.hidden = !reduced;
  if (reduced) {
    setPlaying(false);
    state.z = state.target;
  }
  state.dirty = true;
}
motionQuery.addEventListener("change", () => {
  reduced = motionQuery.matches;
  applyMotion();
  updateAll();
});

// ---------- Loop ----------
function resize() {
  renderer.resize(window.innerWidth, window.innerHeight, Math.min(window.devicePixelRatio || 1, 2));
  state.dirty = true;
  updateReadout(state.z);
}
window.addEventListener("resize", resize);

function draw(now) {
  renderer.draw(state.z, now / 1000);
  state.lastDraw = now;
  state.dirty = false;
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  if (state.playing) {
    state.target = clampZoom(state.target + AUTO_SPEED * dt, state.target);
    if (state.target >= MAX_ZOOM) setPlaying(false);
  }
  const before = state.z;
  if (state.z !== state.target) {
    const diff = state.target - state.z;
    state.z = reduced || Math.abs(diff) < 1e-4 ? state.target : state.z + diff * (1 - Math.exp(-dt * 7));
  }
  const moved = state.z !== before;
  const wasDirty = state.dirty;
  if (moved || wasDirty || (!reduced && now - state.lastDraw > 100)) draw(now);
  if (moved || wasDirty) {
    updateAll();
    scheduleHash();
  }
}

// ---------- Boot ----------
const initial = zoomFromHash();
state.z = state.target = initial ?? START;
resize();
applyMotion();
updateAll();
draw(performance.now());
document.body.dataset.ready = "true";
requestAnimationFrame(frame);
