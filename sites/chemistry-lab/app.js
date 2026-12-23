// The page: wires the scenes (scene-*.js) to the two pictures, the controls, the address and the storage.
// One animation loop, running only while something moves, the page is visible and the lab is on screen.
import { CHALLENGES } from "./challenges.js?v=40013b9cc0";
import { DEFAULT_SPEED, SINGLE_STEP, SPEEDS, advance, parseSpeed } from "./clock.js?v=40013b9cc0";
import { $, h } from "./dom.js?v=40013b9cc0";
import { fill } from "./format.js?v=40013b9cc0";
import { UI, UI_LANGS, pickUiLang } from "./i18n.js?v=40013b9cc0";
import * as balance from "./scene-balance.js?v=40013b9cc0";
import * as build from "./scene-build.js?v=40013b9cc0";
import * as heat from "./scene-heat.js?v=40013b9cc0";
import * as ph from "./scene-ph.js?v=40013b9cc0";
import * as rate from "./scene-rate.js?v=40013b9cc0";
import * as soda from "./scene-soda.js?v=40013b9cc0";
import { answerQuestion, buildChallenges, buildGlossary, buildQuiz, buildSafety, buildSources, markSolved, refs } from "./sections.js?v=40013b9cc0";
import { SCENES, TIMED, defaultSettings } from "./settings.js?v=40013b9cc0";
import { SCENE_SOURCES } from "./sources.js?v=40013b9cc0";
import { KEYS, emptyProgress, formatFlag, formatProgress, parseFlag, parseProgress } from "./storage.js?v=40013b9cc0";
import { DEFAULT_SCENE, formatHash, parseHash, plainTarget } from "./urlstate.js?v=40013b9cc0";

const MODULES = { build, balance, ph, rate, soda, heat };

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

const TEXT_INTERVAL_MS = 200; // the readings are rewritten this often while playing
const SUMMARY_INTERVAL_MS = 1500;
const TOAST_MS = 6000;
const TURN = 0.6; // radians per second for the shape in space
const media = (query) => (typeof window.matchMedia === "function" ? window.matchMedia(query) : null);
const reducedQuery = media("(prefers-reduced-motion: reduce)");

const state = {
  scene: DEFAULT_SCENE,
  settings: Object.fromEntries(SCENES.map((scene) => [scene, defaultSettings(scene)])),
  worlds: {}, // what goes on in every scene; kept when another scene is opened
  lang: pickUiLang(store.get(KEYS.lang), navigator.languages),
  speed: parseSpeed(store.get(KEYS.speed)) ?? DEFAULT_SPEED,
  shortcuts: parseFlag(store.get(KEYS.shortcuts), true),
  playing: false, // what the visitor wants; the loop also stops while the page is hidden or off screen
  spinning: false,
  progress: emptyProgress(),
};
let t = UI[state.lang];
let frame = null;
let lastFrame = null;
let rest = 0;
let lastText = 0;
let lastSummary = 0;
let onScreen = true;
let toastTimer = null;
const outputs = {};

const view = { canvas: $("view"), box: $("stage"), w: 0, h: 0, ratio: 1 };
const side = { canvas: $("side"), box: $("stage-side"), w: 0, h: 0, ratio: 1 };
for (const c of [view, side]) c.ctx = c.canvas.getContext("2d");

const timed = () => TIMED.includes(state.scene);
const world = () => state.worlds[state.scene];
/** Everything a scene needs to draw and to describe itself. */
const now = () => ({ world: world(), settings: state.settings[state.scene], t, lang: state.lang, playing: state.playing });
const scene = () => MODULES[state.scene];

// --- The pictures ----------------------------------------------------------------------------------------

function measure() {
  let changed = false;
  for (const c of [view, side]) {
    const box = c.box.getBoundingClientRect();
    const w = Math.max(1, Math.round(box.width));
    const height = Math.max(1, Math.round(box.height));
    const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    if (w === c.w && height === c.h && ratio === c.ratio) continue;
    Object.assign(c, { w, h: height, ratio });
    c.canvas.width = Math.round(w * ratio);
    c.canvas.height = Math.round(height * ratio);
    changed = true;
  }
  return changed;
}
function draw() {
  for (const [c, paint] of [[view, scene().draw], [side, scene().drawSide]]) {
    c.ctx.setTransform(c.ratio, 0, 0, c.ratio, 0, 0);
    paint(c, now());
  }
}
/** Redraws on the next frame (once), for changes made while nothing runs. */
function requestDraw() {
  if (running() || frame !== null) return;
  frame = window.requestAnimationFrame(() => {
    frame = null;
    draw();
  });
}

// --- Words and numbers -------------------------------------------------------------------------------------

function setText(node, words) {
  if (node.textContent !== words) node.textContent = words;
}
function updateLook() {
  const [lead, words] = scene().look(now());
  if ($("look").textContent !== `${lead} ${words}`) $("look").replaceChildren(h("strong", { text: lead }), ` ${words}`);
}
function buildTable() {
  const { caption, head, rows } = scene().table(now());
  setText($("table-caption"), caption);
  $("table").replaceChildren(
    $("table-caption"),
    h("thead", {}, h("tr", {}, ...head.map((words) => h("th", { text: words, attrs: { scope: "col" } })))),
    h("tbody", {}, ...rows.map(([first, ...others]) => h("tr", {}, h("th", { text: first, attrs: { scope: "row" } }), ...others.map((words) => h("td", { text: words }))))),
  );
}
function updateTexts({ all = true } = {}) {
  for (const [key, words] of scene().readings(now())) setText(outputs[key], words);
  $("lab").dataset.time = (world().t ?? 0).toFixed(2);
  updateLook();
  if (!all) return;
  setText($("view-summary"), scene().summary(now()));
  buildTable();
}
const say = (words) => {
  $("live").textContent = words;
};
function showNotice(words) {
  $("notice-text").textContent = words;
  $("notice").hidden = false;
}
function updatePlayUi() {
  $("play-label").textContent = state.playing ? t.pause : t.play;
  $("play").classList.toggle("is-playing", state.playing);
  $("spin")?.setAttribute("aria-pressed", String(state.spinning));
  document.documentElement.dataset.playing = String(state.playing && timed());
}

// --- The address ----------------------------------------------------------------------------------------------

function writeHash() {
  // The builder and the equations keep their settings in what the visitor has made.
  if (scene().settingsOf) state.settings[state.scene] = scene().settingsOf(world());
  const hash = formatHash(state.scene, state.settings[state.scene]);
  if (hash === window.location.hash) return;
  try {
    window.history.replaceState(null, "", hash || window.location.pathname + window.location.search);
  } catch {
    // Some embedded views refuse history changes; the page works without them.
  }
}

// --- Time -------------------------------------------------------------------------------------------------------

const running = () => (timed() ? state.playing : state.scene === "build" && state.spinning) && onScreen && !document.hidden;

function runSteps(count) {
  const { world: w, settings } = now();
  for (let i = 0; i < count; i += 1) scene().step(w, settings);
  if (count) checkChallenges();
}
function tick(time) {
  frame = null;
  if (!running()) return;
  const passed = lastFrame === null ? 0 : time - lastFrame;
  lastFrame = time;
  if (timed()) {
    const result = advance(rest, passed, state.speed);
    rest = result.rest;
    runSteps(result.steps);
    if (time - lastText >= TEXT_INTERVAL_MS) {
      lastText = time;
      const all = time - lastSummary >= SUMMARY_INTERVAL_MS;
      if (all) lastSummary = time;
      updateTexts({ all });
    }
  } else build.turnBy(world(), (Math.min(100, Math.max(0, passed)) / 1000) * TURN, 0);
  draw();
  frame = window.requestAnimationFrame(tick);
}
/** Starts or stops the loop after a change of what it depends on. */
function syncLoop() {
  window.cancelAnimationFrame(frame);
  frame = null;
  lastFrame = null;
  if (running()) frame = window.requestAnimationFrame(tick);
  else requestDraw();
}
function setPlaying(on) {
  if (state.playing === on || !timed()) return;
  state.playing = on;
  if (!on) checkChallenges();
  updatePlayUi();
  updateTexts();
  syncLoop();
  say(on ? t.playing : `${t.paused}. ${$("view-summary").textContent}`);
}
function setSpin(on) {
  state.spinning = on;
  updatePlayUi();
  syncLoop();
}
function singleStep() {
  if (!timed()) return;
  state.playing = false;
  updatePlayUi();
  runSteps(SINGLE_STEP);
  updateTexts();
  syncLoop();
  say(`${t.stepped} ${$("view-summary").textContent}`);
}
/** The scene from its start, with the settings as they are. */
function restart() {
  if (!timed()) return;
  state.worlds[state.scene] = scene().make(state.settings[state.scene]);
  rest = 0;
  refresh();
}

function checkChallenges() {
  for (const id of scene().solved(now())) {
    if (state.progress.solved.includes(id)) continue;
    state.progress.solved = [...state.progress.solved, id];
    saveProgress();
    markSolved(id, state.progress.solved, t);
    const words = fill(t.solvedNow, { name: t.challenges[id].name });
    $("toast").textContent = `✓ ${words}`;
    $("toast").hidden = false;
    say(words);
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => ($("toast").hidden = true), TOAST_MS);
  }
}
const saveProgress = () => store.set(KEYS.progress, formatProgress(state.progress));

// --- Changes made by the visitor --------------------------------------------------------------------------------------

/** Everything on the page that follows from the state. */
function refresh() {
  scene().refresh(now());
  updateTexts();
  requestDraw();
  writeHash();
}
/** Changes settings: an object, or a function that makes one from the present settings. */
function set(change) {
  const old = state.settings[state.scene];
  const changed = typeof change === "function" ? change(old) : change;
  state.settings[state.scene] = { ...old, ...changed };
  if (scene().apply) state.worlds[state.scene] = scene().apply(world(), state.settings[state.scene], changed);
  checkChallenges();
  refresh();
}
/** Changes what goes on in the scene: action(world, settings). */
function act(action) {
  const focused = document.activeElement;
  action(world(), state.settings[state.scene]);
  if (scene().settingsOf) state.settings[state.scene] = scene().settingsOf(world());
  checkChallenges();
  refresh();
  say($("look").textContent);
  // A button that was just switched off must not take the focus with it.
  if (focused instanceof HTMLButtonElement && focused.disabled) (focused.closest(".row, .specie, .panel")?.querySelector("button:not(:disabled), select:not(:disabled)") ?? $("lab")).focus();
}

function openScene(id, settings = null) {
  state.scene = id;
  if (settings) state.settings[id] = settings;
  if (settings || !state.worlds[id]) state.worlds[id] = MODULES[id].make(state.settings[id]);
  rest = 0;
  buildScene();
  refresh();
  syncLoop();
}
/** Opens a scene from further down the page and brings it into view. */
function openFromBelow(id) {
  if (id !== state.scene) openScene(id);
  $("lab").scrollIntoView();
  $("lab").focus({ preventScroll: true });
}

function buildScene() {
  const id = state.scene;
  for (const button of document.querySelectorAll("[data-scene]")) button.setAttribute("aria-pressed", String(button.dataset.scene === id));
  $("lab-core").dataset.scene = id;
  $("view-label").textContent = `${t.scenes[id].name}: ${t.scenes[id].label}`;
  $("side-label").textContent = t.scenes[id].side;
  const drawing = id === "build";
  for (const canvas of [view.canvas, side.canvas]) {
    canvas.setAttribute("role", drawing ? "application" : "img");
    if (drawing) canvas.tabIndex = 0;
    else canvas.removeAttribute("tabindex");
  }
  view.canvas.setAttribute("aria-describedby", drawing ? "view-summary view-help" : "view-summary");
  $("transport").hidden = !timed();
  $("panel").replaceChildren(...scene().panel({ s: now(), set, act, setSpin }));
  for (const key of Object.keys(outputs)) delete outputs[key];
  $("readouts").replaceChildren(...scene().readings(now()).map(([key]) => {
    outputs[key] = h("dd", { id: `out-${key}` });
    return h("div", {}, h("dt", { text: t.r[key] }), outputs[key]);
  }));
  $("model").replaceChildren(`${t.model[id]} `, refs(SCENE_SOURCES[id], t));
  updatePlayUi();
  measure();
}

function applyLanguage() {
  t = UI[state.lang];
  document.documentElement.lang = state.lang;
  document.title = t.title;
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t[node.dataset.i18n];
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", t[node.dataset.i18nLabel]);
  for (const button of document.querySelectorAll("[data-ui-lang]")) button.setAttribute("aria-pressed", String(button.dataset.uiLang === state.lang));
  $("speed").replaceChildren(...SPEEDS.map((speed) => h("option", { value: String(speed), text: `${new Intl.NumberFormat(state.lang === "sv" ? "sv-SE" : "en-GB").format(speed)}×` })));
  $("speed").value = String(state.speed);
  $("scenes").replaceChildren(...SCENES.map((id) => h("button", { type: "button", class: "btn", text: t.scenes[id].name, attrs: { "data-scene": id } })));
  $("keys").replaceChildren(
    h("thead", {}, h("tr", {}, h("th", { text: t.key, attrs: { scope: "col" } }), h("th", { text: t.action, attrs: { scope: "col" } }))),
    h("tbody", {}, ...t.keys.map(([key, action]) => h("tr", {}, h("th", { attrs: { scope: "row" } }, h("kbd", { text: key })), h("td", { text: action })))),
  );
  buildSafety(t);
  buildChallenges(state.progress.solved, t);
  buildQuiz(state.progress.answers, state.lang, t);
  buildGlossary($("glossary-q").value, state.lang, t);
  buildSources(t);
}

// --- Drawing with the hand (the builder) ---------------------------------------------------------------------------------

const inBuilder = () => state.scene === "build";
const place = (canvas, event) => {
  const box = canvas.getBoundingClientRect();
  return [event.clientX - box.left, event.clientY - box.top];
};
function wireDrawing() {
  const { canvas } = view;
  let pointer = null;
  canvas.addEventListener("pointerdown", (event) => {
    if (!inBuilder() || event.button !== 0 || !event.isPrimary) return;
    canvas.focus({ preventScroll: true });
    pointer = event.pointerId;
    if (build.pointerDown(world(), view, ...place(canvas, event))) canvas.setPointerCapture(pointer);
    refresh();
  });
  canvas.addEventListener("pointermove", (event) => {
    if (inBuilder() && pointer === event.pointerId && build.pointerMove(world(), ...place(canvas, event))) requestDraw();
  });
  canvas.addEventListener("pointerup", (event) => {
    if (!inBuilder() || pointer !== event.pointerId) return;
    pointer = null;
    act((w) => build.pointerUp(w, view, ...place(canvas, event)));
  });
  const cancel = () => {
    if (pointer === null || !inBuilder()) return;
    pointer = null;
    world().drag = null;
    requestDraw();
  };
  canvas.addEventListener("pointercancel", cancel);
  // A finger on an atom draws a bond; a finger anywhere else scrolls the page as usual.
  canvas.addEventListener("touchstart", (event) => {
    const touch = event.changedTouches[0];
    if (inBuilder() && touch && build.pick(world(), view.w, view.h, ...place(canvas, touch)).atom !== undefined) event.preventDefault();
  }, { passive: false });
  canvas.addEventListener("keydown", (event) => {
    if (!inBuilder() || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (!build.key(world(), event.key)) return;
    event.preventDefault();
    act(() => {});
  });
  // The shape in space is turned by dragging sideways or with the arrow keys.
  let last = null;
  side.canvas.addEventListener("pointerdown", (event) => {
    if (!inBuilder() || !event.isPrimary) return;
    last = place(side.canvas, event);
    side.canvas.setPointerCapture(event.pointerId);
    if (state.spinning) setSpin(false);
  });
  side.canvas.addEventListener("pointermove", (event) => {
    if (!last || !inBuilder()) return;
    const next = place(side.canvas, event);
    build.turnBy(world(), (next[0] - last[0]) / 80, event.pointerType === "touch" ? 0 : (last[1] - next[1]) / 80);
    last = next;
    requestDraw();
  });
  for (const type of ["pointerup", "pointercancel"]) side.canvas.addEventListener(type, () => (last = null));
  side.canvas.addEventListener("keydown", (event) => {
    const turns = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, 0.2], ArrowDown: [0, -0.2] };
    if (!inBuilder() || !Object.hasOwn(turns, event.key)) return;
    event.preventDefault();
    build.turnBy(world(), ...turns[event.key]);
    requestDraw();
  });
}

// --- Events ---------------------------------------------------------------------------------------------------------------------

function onKey(event) {
  if (!state.shortcuts || !timed() || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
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

function wire() {
  $("play").addEventListener("click", () => setPlaying(!state.playing));
  $("step").addEventListener("click", singleStep);
  $("reset").addEventListener("click", restart);
  $("speed").addEventListener("change", () => {
    state.speed = parseSpeed($("speed").value) ?? DEFAULT_SPEED;
    store.set(KEYS.speed, String(state.speed));
  });
  onClick("scenes", "scene", (button) => button.dataset.scene !== state.scene && openScene(button.dataset.scene));
  $("shortcuts").addEventListener("change", () => {
    state.shortcuts = $("shortcuts").checked;
    store.set(KEYS.shortcuts, formatFlag(state.shortcuts));
  });
  $("share").addEventListener("click", share);
  $("notice-close").addEventListener("click", () => ($("notice").hidden = true));
  onClick("challenge-list", "go", (button) => openFromBelow(CHALLENGES.find((c) => c.id === button.dataset.go).scene));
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
    say(t.quizCleared);
  });
  $("glossary-q").addEventListener("input", () => buildGlossary($("glossary-q").value, state.lang, t));
  for (const button of document.querySelectorAll("[data-ui-lang]")) {
    button.addEventListener("click", () => {
      if (!UI_LANGS.includes(button.dataset.uiLang) || button.dataset.uiLang === state.lang) return;
      state.lang = button.dataset.uiLang;
      store.set(KEYS.lang, state.lang);
      applyLanguage();
      buildScene();
      refresh();
      say(t.langChanged);
    });
  }
  wireDrawing();
  document.addEventListener("keydown", onKey);
  window.addEventListener("hashchange", () => readHash());
  document.addEventListener("visibilitychange", syncLoop);
  reducedQuery?.addEventListener("change", () => {
    $("reduced-note").hidden = !reducedQuery.matches;
    if (!reducedQuery.matches) return;
    setSpin(false);
    setPlaying(false);
  });
  if (typeof IntersectionObserver === "function") {
    new IntersectionObserver((entries) => {
      const visible = entries[entries.length - 1].isIntersecting;
      if (visible === onScreen) return;
      onScreen = visible;
      syncLoop();
    }).observe($("stages"));
  }
  if (typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(() => {
      if (measure()) draw();
    });
    observer.observe($("stage"));
    observer.observe($("stage-side"));
  }
}

/** Reads the address. Returns true when it held a state for the lab. */
function readHash() {
  const { scene: id, settings, invalid, plain } = parseHash(window.location.hash);
  if (plain) return false;
  if (invalid.length) showNotice(fill(t.noticeInvalid, { keys: invalid.join(", ") }));
  if (!id) return false;
  openScene(id, settings);
  return true;
}

function init() {
  const target = plainTarget(window.location.hash); // before the lab writes its own address
  const saved = store.get(KEYS.progress);
  const { status, progress } = parseProgress(saved);
  state.progress = progress;
  if (status === "corrupt") {
    store.set(KEYS.backup, String(saved).slice(0, 20000));
    saveProgress();
  }
  $("shortcuts").checked = state.shortcuts;
  const calm = Boolean(reducedQuery?.matches);
  $("reduced-note").hidden = !calm;
  state.playing = !calm; // the scenes with a clock start by themselves, gently
  state.spinning = !calm;
  applyLanguage();
  if (status === "corrupt") showNotice(t.storageCorrupt);
  if (!readHash()) openScene(DEFAULT_SCENE);
  wire();
  measure();
  draw();
  // A plain link such as #quiz: the sections were empty when the browser looked for it.
  if (target) document.getElementById(target)?.scrollIntoView();
  syncLoop();
  document.documentElement.dataset.ready = "true";
}

init();
