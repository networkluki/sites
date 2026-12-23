// The page: wires the pure modules (eruption, hazards, monitor, urlstate, storage) to the DOM.
// One animation loop, running only while the eruption plays, is visible and is on the screen.
import { CASES } from "./compare.js?v=6739e8b288";
import { DEFAULT_SPEED, RUN, SPEEDS, STILL, advance, parseSpeed, progress, stepOnce } from "./clock.js?v=6739e8b288";
import { $, h } from "./dom.js?v=6739e8b288";
import { drawSide } from "./draw-side.js?v=6739e8b288";
import { CONTROLS, CONTROL_IDS, cleanInput, cleanValue, erupt } from "./eruption.js?v=6739e8b288";
import { fill, sig } from "./format.js?v=6739e8b288";
import { makeGame } from "./game-ui.js?v=6739e8b288";
import { DEFAULT_MAP } from "./hazards.js?v=6739e8b288";
import { UI, UI_LANGS, pickUiLang } from "./i18n.js?v=6739e8b288";
import { makeMap } from "./map-ui.js?v=6739e8b288";
import { PRESETS, PRESET_IDS, presetOf, startInput } from "./presets.js?v=6739e8b288";
import { OUTPUTS, controlText, elapsed, explain, readings, summary } from "./readout.js?v=6739e8b288";
import { answerQuestion, buildAshSteps, buildCheck, buildFacts, buildGlossary, buildModel, buildQuiz, buildScale, buildSources, buildTypes, updateScale, updateWorld, yourVei } from "./sections.js?v=6739e8b288";
import { KEYS, emptyProgress, emptyTally, formatFlag, formatProgress, parseFlag, parseProgress } from "./storage.js?v=6739e8b288";
import { formatHash, parseHash, plainTarget } from "./urlstate.js?v=6739e8b288";
import { getVolcano, nearest } from "./world.js?v=6739e8b288";

// --- Storage: every access can fail (blocked, full); then things last for the visit only ---------------
const store = {
  get(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Nothing to do: it stays in memory.
    }
  },
};

const TEXT_INTERVAL_MS = 200; // the figures are rewritten this often while playing
const SLIDER_STEPS = 1000; // for controls that move on a logarithmic scale
const reducedQuery = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

const state = {
  input: startInput(),
  map: { ...DEFAULT_MAP },
  lang: pickUiLang(store.get(KEYS.lang), navigator.languages),
  speed: parseSpeed(store.get(KEYS.speed)) ?? DEFAULT_SPEED,
  labels: parseFlag(store.get(KEYS.labels), true),
  shortcuts: parseFlag(store.get(KEYS.shortcuts), true),
  playing: false, // what the visitor wants; the loop also stops while the page is hidden or off screen
  time: 0, // seconds of playback
  vei: 5,
  volcano: "sthelens",
  progress: emptyProgress(),
};
let t = UI[state.lang];
let e = erupt(state.input);
let frame = null;
let lastFrame = null;
let lastText = 0;
let onScreen = true;
let hashTimer = null;
let map = null;
let game = null;

const canvas = $("view");
const ctx = canvas.getContext("2d");
let size = { width: 0, height: 0, ratio: 1 };

// --- The picture -----------------------------------------------------------------------------------------

function measure() {
  const box = $("stage").getBoundingClientRect();
  const width = Math.max(1, Math.round(box.width));
  const height = Math.max(1, Math.round(box.height));
  const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  if (width === size.width && height === size.height && ratio === size.ratio) return false;
  size = { width, height, ratio };
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  return true;
}
function draw() {
  ctx.setTransform(size.ratio, 0, 0, size.ratio, 0, 0);
  drawSide(ctx, size.width, size.height, e, state.time, progress(state.time), {
    ...t.picture,
    height: (km) => (km < 1 ? `${sig(km * 1000, state.lang, 2)} m` : `${sig(km, state.lang, 2)} km`),
    depth: (m) => `−${sig(m / 1000, state.lang, 2)} km`,
    showLabels: state.labels,
  });
}
/** Redraws on the next frame (once), for changes made while nothing runs. */
function requestDraw() {
  if (running() || frame !== null) return;
  frame = window.requestAnimationFrame(() => {
    frame = null;
    if (running()) syncLoop(); // Play was pressed while this frame was on its way
    else draw();
  });
}

// --- Words and numbers that follow the eruption -----------------------------------------------------------

const outputs = {};
function writeFigures() {
  const sofar = progress(state.time);
  for (const [key, text] of readings(e, sofar, state.lang, t)) outputs[key].textContent = text;
  $("elapsed").textContent = elapsed(e, sofar, state.lang, t);
  $("view-summary").textContent = summary(e, sofar, state.lang, t);
  $("sim").dataset.time = state.time.toFixed(2);
}
function writeStyle() {
  const { name, why } = explain(e, state.lang, t);
  $("style-name").textContent = name;
  $("look").replaceChildren(h("strong", { text: `${name}. ` }), why);
  $("sim").dataset.style = e.style;
  yourVei(e, t);
}
const live = (text) => ($("live").textContent = text);
function showNotice(text) {
  $("notice-text").textContent = text;
  $("notice").hidden = false;
}

// --- Playback ----------------------------------------------------------------------------------------------

const running = () => state.playing && onScreen && document.visibilityState !== "hidden";
function tick(now) {
  frame = null;
  if (!running()) return;
  state.time = advance(state.time, lastFrame === null ? 0 : now - lastFrame, state.speed);
  lastFrame = now;
  draw();
  if (state.time >= RUN) {
    setPlaying(false);
    return;
  }
  if (now - lastText >= TEXT_INTERVAL_MS) {
    lastText = now;
    writeFigures();
  }
  frame = window.requestAnimationFrame(tick);
}
function syncLoop() {
  if (running()) {
    if (frame !== null) return;
    lastFrame = null;
    frame = window.requestAnimationFrame(tick);
  } else if (frame !== null) {
    window.cancelAnimationFrame(frame);
    frame = null;
    draw();
  }
}
function updatePlayUi() {
  $("play").classList.toggle("is-playing", state.playing);
  $("play-label").textContent = state.playing ? t.pause : state.time >= RUN ? t.again : t.play;
  $("step").disabled = state.time >= RUN;
  document.documentElement.dataset.playing = String(state.playing);
}
function setPlaying(playing) {
  if (playing && state.time >= RUN) state.time = 0;
  state.playing = playing;
  updatePlayUi();
  writeFigures();
  syncLoop();
  requestDraw();
}
function singleStep() {
  if (state.time >= RUN) return;
  state.time = stepOnce(state.time);
  state.playing = false;
  updatePlayUi();
  writeFigures();
  syncLoop();
  requestDraw();
}
function restart() {
  state.time = 0;
  updatePlayUi();
  writeFigures();
  requestDraw();
}

// --- The controls --------------------------------------------------------------------------------------------

const toSlider = (id, value) => {
  const { min, max, log } = CONTROLS[id];
  return log ? Math.round((SLIDER_STEPS * Math.log(value / min)) / Math.log(max / min)) : value;
};
const fromSlider = (id, raw) => {
  const { min, max, log } = CONTROLS[id];
  return cleanValue(id, log ? min * (max / min) ** (raw / SLIDER_STEPS) : raw);
};
const STEP_SIZE = Object.freeze({ silica: 0.5, gas: 0.05, temperature: 5, fissure: 100, water: 0.01, wind: 1 });

function buildControls() {
  $("controls").replaceChildren(...CONTROL_IDS.map((id) => {
    const { min, max, log } = CONTROLS[id];
    return h("div", { class: "control" },
      h("label", { attrs: { for: `c-${id}` } }, h("span", { class: "control-name", text: t.controls[id] }), " ", h("strong", { class: "control-value", id: `v-${id}` })),
      h("input", { type: "range", id: `c-${id}`, min: log ? "0" : String(min), max: log ? String(SLIDER_STEPS) : String(max), step: log ? "5" : String(STEP_SIZE[id]), attrs: { "data-control": id } }));
  }));
  $("presets").replaceChildren(...PRESET_IDS.map((id) => h("button", { type: "button", class: "btn", text: t.presets[id], attrs: { "data-preset": id } })));
  $("readouts").replaceChildren(...OUTPUTS.map((key) => {
    outputs[key] = h("dd", { id: `out-${key}` });
    return h("div", {}, h("dt", { text: t.out[key] }), outputs[key]);
  }));
}
/** The labels and the pressed preset; the sliders themselves only when something else moved them. */
function updateControls(moved = null) {
  for (const id of CONTROL_IDS) {
    const text = controlText(id, state.input[id], state.lang, t);
    const slider = $(`c-${id}`);
    $(`v-${id}`).textContent = text;
    slider.setAttribute("aria-valuetext", text);
    if (id !== moved) slider.value = String(toSlider(id, state.input[id]));
  }
  const preset = presetOf(state.input);
  for (const button of $("presets").children) button.setAttribute("aria-pressed", String(button.dataset.preset === preset));
}
function setInput(input, moved = null) {
  const before = e.style;
  state.input = input;
  e = erupt(input);
  updateControls(moved);
  writeStyle();
  writeFigures();
  map?.refresh();
  requestDraw();
  if (e.style !== before) live(t.styles[e.style].name);
  // The address follows, but not for every small movement of a slider.
  window.clearTimeout(hashTimer);
  hashTimer = window.setTimeout(writeHash, 250);
}
/** Loads an eruption and shows it from the start; under reduced motion as a still picture. */
function openInput(input) {
  state.time = reducedQuery?.matches ? STILL : 0;
  setInput(cleanInput(input));
  if (reducedQuery?.matches) setPlaying(false);
  else setPlaying(true);
}
function writeHash() {
  window.clearTimeout(hashTimer);
  hashTimer = null;
  const hash = formatHash(state);
  // A link to a place in the page is left alone while the eruption is the standard one.
  if (!hash && plainTarget(window.location.hash)) return;
  if (hash !== window.location.hash) window.history.replaceState(null, "", hash || window.location.pathname + window.location.search);
}

// --- Language ------------------------------------------------------------------------------------------------

function applyLanguage() {
  t = UI[state.lang];
  document.documentElement.lang = state.lang;
  document.title = t.title;
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t[node.dataset.i18n];
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", t[node.dataset.i18nLabel]);
  for (const button of document.querySelectorAll("[data-ui-lang]")) button.setAttribute("aria-pressed", String(button.dataset.uiLang === state.lang));
  $("speed").replaceChildren(...SPEEDS.map((speed) => h("option", { value: String(speed), text: `${new Intl.NumberFormat(state.lang === "sv" ? "sv-SE" : "en-GB").format(speed)}×` })));
  $("speed").value = String(state.speed);
  $("page-nav").replaceChildren(...Object.entries(t.nav).map(([id, text]) => h("a", { href: `#${id}`, text })));
  $("keys").replaceChildren(
    h("thead", {}, h("tr", {}, h("th", { text: t.key, attrs: { scope: "col" } }), h("th", { text: t.action, attrs: { scope: "col" } }))),
    h("tbody", {}, ...t.keys.map(([key, action]) => h("tr", {}, h("th", { attrs: { scope: "row" } }, h("kbd", { text: key })), h("td", { text: action })))),
  );
  buildControls();
  buildModel(t);
  buildCheck(state.lang, t);
  buildAshSteps(t);
  buildScale(state.vei, state.lang, t);
  buildTypes(state.volcano, state.lang, t);
  buildFacts(state.lang, t);
  buildQuiz(state.progress.answers, state.lang, t);
  buildGlossary($("glossary-q").value, state.lang, t);
  buildSources(t);
  updateControls();
  writeStyle();
  writeFigures();
  updatePlayUi();
  map?.language();
  game?.language();
}
const saveProgress = () => store.set(KEYS.progress, formatProgress(state.progress));

// --- Events ----------------------------------------------------------------------------------------------------

function onKey(event) {
  if (!state.shortcuts || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest("input, select, textarea")) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  // Space on a button, link or summary activates it, as everywhere else.
  if (key === " " && target?.closest("button, a[href], summary")) return;
  const actions = { " ": () => setPlaying(!state.playing), ".": singleStep, r: restart };
  if (!Object.hasOwn(actions, key)) return;
  event.preventDefault();
  actions[key]();
}
/** Runs action(element) for clicks on elements with the data attribute inside a container. */
const onClick = (id, name, action) =>
  $(id).addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest(`[data-${name}]`) : null;
    if (button) action(button);
  });

async function share() {
  writeHash();
  try {
    await navigator.clipboard.writeText(window.location.href);
    showNotice(t.shared);
  } catch {
    showNotice(t.shareFallback);
  }
}
const pickVolcano = (id) => {
  if (!getVolcano(id)) return;
  state.volcano = id;
  updateWorld(id, state.lang, t);
};

function wire() {
  $("play").addEventListener("click", () => setPlaying(!state.playing));
  $("step").addEventListener("click", singleStep);
  $("reset").addEventListener("click", restart);
  $("speed").addEventListener("change", () => {
    state.speed = parseSpeed($("speed").value) ?? DEFAULT_SPEED;
    store.set(KEYS.speed, String(state.speed));
  });
  onClick("presets", "preset", (button) => openInput(PRESETS[button.dataset.preset]));
  $("controls").addEventListener("input", (event) => {
    const id = event.target.dataset.control;
    if (id) setInput({ ...state.input, [id]: fromSlider(id, Number(event.target.value)) }, id);
  });
  $("labels").addEventListener("change", () => {
    state.labels = $("labels").checked;
    store.set(KEYS.labels, formatFlag(state.labels));
    requestDraw();
  });
  $("shortcuts").addEventListener("change", () => {
    state.shortcuts = $("shortcuts").checked;
    store.set(KEYS.shortcuts, formatFlag(state.shortcuts));
  });
  $("share").addEventListener("click", share);
  $("notice-close").addEventListener("click", () => ($("notice").hidden = true));
  onClick("check-table", "load", (button) => {
    openInput(CASES.find((c) => c.id === button.dataset.load).input);
    $("sim").scrollIntoView();
    $("sim").focus({ preventScroll: true });
  });
  onClick("vei-steps", "vei", (button) => {
    state.vei = Number(button.dataset.vei);
    updateScale(state.vei, state.lang, t);
  });
  $("volcano").addEventListener("change", () => pickVolcano($("volcano").value));
  $("world").addEventListener("click", (event) => {
    const box = $("world").querySelector("svg").getBoundingClientRect();
    // On a small map the finger needs more room than the triangles have.
    const hit = nearest((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height, Math.max(0.03, 24 / box.width));
    if (hit) pickVolcano(hit.id);
  });
  $("tally-reset").addEventListener("click", () => {
    state.progress.tally = emptyTally();
    saveProgress();
    game.tally();
    live(t.tallyCleared);
  });
  $("quiz-list").addEventListener("change", (event) => {
    const { name, value } = event.target;
    state.progress.answers = { ...state.progress.answers, [name]: Number(value) };
    saveProgress();
    answerQuestion(name, state.progress.answers, state.lang, t);
  });
  $("quiz-reset").addEventListener("click", () => {
    state.progress.answers = {};
    saveProgress();
    buildQuiz(state.progress.answers, state.lang, t);
    live(t.quizCleared);
  });
  $("glossary-q").addEventListener("input", () => buildGlossary($("glossary-q").value, state.lang, t));
  for (const button of document.querySelectorAll("[data-ui-lang]")) {
    button.addEventListener("click", () => {
      if (!UI_LANGS.includes(button.dataset.uiLang) || button.dataset.uiLang === state.lang) return;
      state.lang = button.dataset.uiLang;
      store.set(KEYS.lang, state.lang);
      applyLanguage();
      requestDraw();
      live(t.langChanged);
    });
  }
  document.addEventListener("keydown", onKey);
  window.addEventListener("hashchange", () => readHash());
  document.addEventListener("visibilitychange", syncLoop);
  reducedQuery?.addEventListener("change", () => {
    $("reduced-note").hidden = !reducedQuery.matches;
    if (reducedQuery.matches) setPlaying(false);
  });
  if (typeof IntersectionObserver === "function") {
    new IntersectionObserver((entries) => {
      const now = entries[entries.length - 1].isIntersecting;
      if (now === onScreen) return;
      onScreen = now;
      syncLoop();
    }).observe($("stage"));
  }
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(() => {
      if (measure()) draw();
    }).observe($("stage"));
  }
}

/** Reads the address. Returns true when it held an eruption. */
function readHash() {
  const { state: next, invalid, plain } = parseHash(window.location.hash);
  if (plain) return false;
  if (invalid.length) showNotice(fill(t.noticeInvalid, { keys: invalid.join(", ") }));
  if (!next) return false;
  state.map = next.map;
  map?.settings();
  openInput(next.input);
  return true;
}

function init() {
  const saved = store.get(KEYS.progress);
  const { status, progress: kept } = parseProgress(saved);
  state.progress = kept;
  if (status === "corrupt") {
    store.set(KEYS.backup, String(saved).slice(0, 20000));
    saveProgress();
  }
  $("shortcuts").checked = state.shortcuts;
  $("labels").checked = state.labels;
  applyLanguage();
  if (status === "corrupt") showNotice(t.storageCorrupt);
  map = makeMap({
    eruption: () => e,
    map: () => state.map,
    lang: () => state.lang,
    words: () => t,
    changed: (change) => {
      state.map = { ...state.map, ...change };
      map.refresh();
      writeHash();
    },
  });
  map.language();
  game = makeGame({
    lang: () => state.lang,
    words: () => t,
    tally: () => state.progress.tally,
    say: live,
    finished: (result) => {
      state.progress.tally = { ...state.progress.tally, [result]: Math.min(1e6, state.progress.tally[result] + 1) };
      saveProgress();
    },
  });
  game.start(Math.floor(Math.random() * 2 ** 31));
  measure();
  if (!readHash()) openInput(state.input);
  wire();
  draw();
  // A plain link such as #quiz: the sections were empty when the browser looked for it.
  const target = plainTarget(window.location.hash);
  if (target) document.getElementById(target)?.scrollIntoView();
  $("reduced-note").hidden = !reducedQuery?.matches;
  document.documentElement.dataset.ready = "true";
}

init();
