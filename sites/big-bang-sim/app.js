// The page: wires the pure modules (clock, epochs, readout, urlstate, storage, scene) to the DOM.
// One animation loop, running only while the simulation plays; while paused the picture is redrawn
// only when something changes.
import { DEFAULT_SPEED, FINE_STEP, PAGE_STEP, SPEEDS, advance, clampLog, faster, frameTime, makeClock, sliderRange, sliderValue, slower, step, toPosition } from "./clock.js?v=018340d604";
import { EPOCHS, STOP_TOLERANCE, epochAt, nextStop, previousStop, stopOf, stops } from "./epochs.js?v=018340d604";
import { formatSig } from "./format.js?v=018340d604";
import { UI, UI_LANGS, pickUiLang } from "./i18n.js?v=018340d604";
import { READOUT_KEYS, READOUT_SOURCES, formatSpeed, readings, tableRows, valueText } from "./readout.js?v=018340d604";
import { drawKind, drawScene } from "./render.js?v=018340d604";
import { makeScene } from "./scene.js?v=018340d604";
import { SOURCES, getSource, isSafeUrl } from "./sources.js?v=018340d604";
import { KEYS, formatFlag, parseFlag, parseStoredSpeed } from "./storage.js?v=018340d604";
import { MIN_LOG_TIME, maxLogTime } from "./thermal.js?v=018340d604";
import { formatHash, parseHash } from "./urlstate.js?v=018340d604";

const $ = (id) => document.getElementById(id);

/** Creates an element: h("p", { class: "x", id: "y", text: "…", attrs: {…} }, ...children). */
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined) continue;
    if (key === "class") el.className = value;
    else if (key === "text") el.textContent = value;
    else if (key === "attrs") for (const [name, v] of Object.entries(value)) el.setAttribute(name, v);
    else el[key] = value;
  }
  el.append(...children.filter((child) => child !== null && child !== undefined));
  return el;
}

// --- Storage: every access can fail (blocked, full); then the setting lasts for the visit only ---------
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
      // Nothing to do: the setting stays in memory.
    }
  },
};

const clock = makeClock(MIN_LOG_TIME, maxLogTime());
const STOPS = stops(clock.max);
const READOUT_INTERVAL_MS = 120; // the numbers are rewritten this often while playing
const reducedQuery = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

const state = {
  lang: pickUiLang(store.get(KEYS.lang), navigator.languages),
  logT: clock.min,
  speed: DEFAULT_SPEED,
  playing: false,
  started: false, // false until the first Play, and again after Restart
  pauseAtEpoch: parseFlag(store.get(KEYS.pauseAtEpoch), false),
  shortcuts: parseFlag(store.get(KEYS.shortcuts), true),
  allowMotion: false,
  motion: 0, // seconds of animation shown so far (drives the jitter of the particles)
  epochId: null,
};
let t = UI[state.lang];

const el = {
  canvas: $("view"),
  stage: $("stage"),
  time: $("time"),
  play: $("play"),
  playLabel: $("play-label"),
  playState: $("play-state"),
  speed: $("speed"),
  speedNow: $("speed-now"),
  live: $("live"),
  status: $("status"),
};
const ctx = el.canvas.getContext("2d");
let scene = null;
let view = { width: 0, height: 0, ratio: 1 };
let frame = null; // the pending animation frame, playing or not
let lastFrame = null;
let lastReadout = 0;
let onScreen = true;
const outputs = {}; // readout key → its <dd>

// --- The picture ----------------------------------------------------------------------------------------

function measure() {
  const box = el.stage.getBoundingClientRect();
  const width = Math.max(1, Math.round(box.width));
  const height = Math.max(1, Math.round(box.height));
  const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  if (width === view.width && height === view.height && ratio === view.ratio) return false;
  view = { width, height, ratio };
  el.canvas.width = Math.round(width * ratio);
  el.canvas.height = Math.round(height * ratio);
  // Fewer things on a small picture: easier to read, and less work for a slow phone.
  const small = width * height < 150_000;
  const groups = small ? 3 : 5;
  if (!scene || scene.groups !== groups) scene = makeScene({ groups, specks: small ? 300 : 560 });
  return true;
}

function draw() {
  if (!scene) return;
  ctx.setTransform(view.ratio, 0, 0, view.ratio, 0, 0);
  drawScene(ctx, view.width, view.height, scene, state.logT, state.motion);
}

/** Redraws on the next frame (once), for changes made while paused. */
function requestDraw() {
  if (state.playing || frame !== null) return;
  frame = window.requestAnimationFrame(() => {
    frame = null;
    draw();
  });
}

// --- Text that follows the clock -------------------------------------------------------------------------

function updateReadouts() {
  const r = readings(state.logT, state.lang, t);
  for (const key of READOUT_KEYS) outputs[key].textContent = r[key];
  el.time.setAttribute("aria-valuetext", valueText(state.logT, state.lang, t));
  return r;
}

function showEpoch(epoch, announce) {
  state.epochId = epoch.id;
  const words = t.epochs[epoch.id];
  $("hud-epoch").textContent = words.short;
  const status = $("hud-status");
  status.textContent = t.status[epoch.status].label;
  status.dataset.status = epoch.status;
  const badge = $("stage-badge");
  badge.textContent = words.badge;
  badge.hidden = words.badge === "";
  for (const card of document.querySelectorAll("[data-epoch-card]")) card.classList.toggle("off", card.dataset.epochCard !== epoch.id);
  for (const legend of document.querySelectorAll("[data-legend]")) legend.classList.toggle("off", legend.dataset.legend !== epoch.id);
  for (const button of document.querySelectorAll("[data-jump]")) {
    if (button.dataset.jump === epoch.id) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  }
  $("view-summary").textContent = t.canvasSummary(words.name, words.when, words.picture);
  if (announce) el.live.textContent = t.announceEpoch(words.name, words.when);
}

function updatePlayUi() {
  const atEnd = state.logT >= clock.max;
  const label = state.playing ? t.pause : atEnd ? t.replay : state.started || state.logT > clock.min ? t.play : t.start;
  el.playLabel.textContent = label;
  el.play.classList.toggle("is-playing", state.playing);
  el.playState.textContent = state.playing ? t.statePlaying : atEnd ? t.stateEnded : state.started || state.logT > clock.min ? t.statePaused : t.stateReady;
  document.documentElement.dataset.playing = String(state.playing);
}

function updateSpeedUi() {
  el.speed.value = String(state.speed);
  el.speedNow.textContent = t.speedNow(formatSpeed(state.speed, state.lang));
  $("slower").disabled = state.speed === SPEEDS[0];
  $("faster").disabled = state.speed === SPEEDS[SPEEDS.length - 1];
}

/** Everything that depends on the time. full: also the numbers (throttled while playing). */
function updateTime({ full = true, announce = true } = {}) {
  el.time.value = sliderValue(clock, state.logT);
  el.time.style.setProperty("--fill", `${(toPosition(clock, state.logT) * 100).toFixed(2)}%`);
  const epoch = epochAt(state.logT);
  if (epoch.id !== state.epochId) showEpoch(epoch, announce);
  if (full) updateReadouts();
}

// --- The address -----------------------------------------------------------------------------------------

let hashTimer = null;
function writeHash() {
  window.clearTimeout(hashTimer);
  hashTimer = null;
  const hash = formatHash(state, clock);
  if (hash === window.location.hash) return;
  try {
    window.history.replaceState(null, "", hash || window.location.pathname + window.location.search);
  } catch {
    // Some embedded views refuse history changes; the page works without them.
  }
}
function scheduleHash() {
  window.clearTimeout(hashTimer);
  hashTimer = window.setTimeout(writeHash, 250);
}

function showNotice(text) {
  $("notice-text").textContent = text;
  $("notice").hidden = false;
}

// --- Playback --------------------------------------------------------------------------------------------

const motionAllowed = () => !(reducedQuery && reducedQuery.matches) || state.allowMotion;

function tick(now) {
  frame = null;
  if (!state.playing) return;
  const dt = lastFrame === null ? 0 : now - lastFrame;
  lastFrame = now;
  const result = advance(clock, state.logT, state.speed, dt, state.pauseAtEpoch ? STOPS : [], STOP_TOLERANCE);
  state.logT = result.logT;
  // The particles move with the speed too, but less than in proportion, so 8× stays readable.
  state.motion += (frameTime(dt) / 1000) * state.speed ** 0.6;
  const stop = result.ended || result.stoppedAt !== null;
  const full = stop || now - lastReadout >= READOUT_INTERVAL_MS;
  if (full) lastReadout = now;
  updateTime({ full });
  draw();
  if (stop) pause();
  else frame = window.requestAnimationFrame(tick);
}

function play() {
  if (state.playing) return;
  if (!motionAllowed()) {
    $("reduced-note").hidden = false;
    return;
  }
  if (document.hidden) return;
  // Started from the keyboard further down the page: bring the picture into view first.
  if (!onScreen) el.stage.scrollIntoView({ block: "nearest" });
  if (state.logT >= clock.max) state.logT = clock.min;
  state.playing = true;
  state.started = true;
  lastFrame = null;
  window.cancelAnimationFrame(frame);
  updateTime();
  updatePlayUi();
  frame = window.requestAnimationFrame(tick);
}

function pause() {
  if (!state.playing) return;
  state.playing = false;
  window.cancelAnimationFrame(frame);
  frame = null;
  lastFrame = null;
  updateTime();
  updatePlayUi();
  draw();
  writeHash();
}

const toggle = () => (state.playing ? pause() : play());

/** Moves the clock by hand (slider, steps, jumps): playback stops there. */
function seek(logT, { restart = false } = {}) {
  pause();
  state.logT = clampLog(clock, logT);
  if (restart) state.started = false;
  updateTime();
  updatePlayUi();
  requestDraw();
  scheduleHash();
}

function setSpeed(speed) {
  if (!SPEEDS.includes(speed)) return;
  state.speed = speed;
  store.set(KEYS.speed, String(speed));
  updateSpeedUi();
  if (state.playing) scheduleHash();
  else writeHash();
}

// --- Building the parts that depend on the language ------------------------------------------------------

function refs(ids) {
  const span = h("span", { class: "refs" });
  for (const id of ids) {
    const source = getSource(id);
    if (!source) continue;
    const number = SOURCES.indexOf(source) + 1;
    span.append(h("a", { class: "ref", href: `#src-${id}`, text: String(number), attrs: { "aria-label": t.sourceLabel(source.short) } }));
  }
  return span;
}

function buildReadouts() {
  const labels = { time: t.rTime, temperature: t.rTemperature, energy: t.rEnergy, scale: t.rScale, redshift: t.rRedshift };
  const list = $("readouts");
  list.replaceChildren();
  for (const key of READOUT_KEYS) {
    const dd = h("dd", { id: `out-${key}` });
    outputs[key] = dd;
    list.append(h("div", { class: `readout readout-${key}` }, h("dt", {}, h("span", { text: labels[key] }), " ", refs(READOUT_SOURCES[key])), dd));
  }
}

function buildEpochs() {
  const cards = $("epoch-cards");
  const legends = $("legends");
  const jump = $("jump");
  const ticks = $("ticks");
  cards.replaceChildren();
  legends.replaceChildren();
  jump.replaceChildren();
  ticks.replaceChildren();
  const iconSize = 28;
  const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  for (const epoch of EPOCHS) {
    const words = t.epochs[epoch.id];
    const status = t.status[epoch.status];
    cards.append(
      h("article", { class: "epoch-card off", attrs: { "data-epoch-card": epoch.id } },
        h("h3", { text: words.name }),
        h("p", { class: "epoch-meta" }, h("span", { class: "badge", text: status.label, attrs: { "data-status": epoch.status } }), " ", h("span", { text: words.when })),
        h("p", { class: "status-text", text: status.text }),
        h("p", { text: words.what }),
        h("p", {}, h("strong", { text: `${t.existsLabel}: ` }), words.exists),
        h("p", { class: "epoch-sources" }, h("span", { text: `${t.sourcesShort}: ` }), refs(epoch.sources)),
      ),
    );
    const items = epoch.kinds.map((kind) => {
      const icon = h("canvas", { class: "kind", width: iconSize * ratio, height: iconSize * ratio, attrs: { "aria-hidden": "true", "data-kind": kind } });
      const iconCtx = icon.getContext("2d");
      iconCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
      drawKind(iconCtx, kind, iconSize);
      return h("li", {}, icon, h("span", { text: t.kinds[kind] }));
    });
    legends.append(h("ul", { class: "legend off", attrs: { "data-legend": epoch.id } }, ...items));
    jump.append(h("li", {}, h("button", { type: "button", class: "btn chip", text: words.short, attrs: { "data-jump": epoch.id } })));
    const tick = h("span", { class: `tick tick-${epoch.id}` }, h("span", { class: "tick-label", text: words.short }));
    tick.style.setProperty("--pos", toPosition(clock, epoch.from).toFixed(4));
    ticks.append(tick);
  }
}

function buildTable() {
  const head = [t.thEpoch, t.thWhen, t.thStop, t.thStatus, t.thTemperature, t.thEnergy, t.thScale, t.thRedshift, t.thExists];
  const body = tableRows(state.lang, t).map((row) => {
    const words = t.epochs[row.epoch.id];
    const cells = [words.when, row.time, t.status[row.epoch.status].label, row.temperature, row.energy, row.scale, row.redshift, words.exists];
    return h("tr", { attrs: { "data-row": row.epoch.id } }, h("th", { text: words.name, attrs: { scope: "row" } }), ...cells.map((text) => h("td", { text })));
  });
  $("table").replaceChildren(
    h("caption", { id: "table-caption", text: t.tableCaption }),
    h("thead", {}, h("tr", {}, ...head.map((text) => h("th", { text, attrs: { scope: "col" } })))),
    h("tbody", {}, ...body),
  );
  $("keys").replaceChildren(
    h("thead", {}, h("tr", {}, h("th", { text: t.thKey, attrs: { scope: "col" } }), h("th", { text: t.thAction, attrs: { scope: "col" } }))),
    h("tbody", {}, ...t.shortcuts.map(([keys, action]) => h("tr", {}, h("th", { attrs: { scope: "row" } }, h("kbd", { text: keys })), h("td", { text: action })))),
  );
}

function buildProse() {
  $("how").replaceChildren(...t.how.map((text) => h("p", { text })));
  $("known").replaceChildren(...t.known.flatMap(([term, text]) => [h("dt", { text: term }), h("dd", { text })]));
  $("sources").replaceChildren(
    ...SOURCES.map((source) => {
      const title = isSafeUrl(source.url) ? h("a", { href: source.url, text: source.title, attrs: { rel: "noopener noreferrer" } }) : h("span", { text: source.title });
      return h("li", { id: `src-${source.id}`, tabIndex: -1 }, h("strong", { text: `${source.short}. ` }), title, `. ${source.publisher}, ${source.year}.`);
    }),
  );
  $("clock-note").textContent = t.clockNote(formatSig(10 ** clock.rate, state.lang, 1), "90");
}

function applyLanguage() {
  t = UI[state.lang];
  document.documentElement.lang = state.lang;
  document.title = t.title;
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t[node.dataset.i18n];
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", t[node.dataset.i18nLabel]);
  for (const button of document.querySelectorAll("[data-ui-lang]")) button.setAttribute("aria-pressed", String(button.dataset.uiLang === state.lang));
  el.speed.replaceChildren(...SPEEDS.map((speed) => h("option", { value: String(speed), text: formatSpeed(speed, state.lang) })));
  buildReadouts();
  buildEpochs();
  buildTable();
  buildProse();
  state.epochId = null;
  updateTime({ announce: false });
  updatePlayUi();
  updateSpeedUi();
}

// --- Events ----------------------------------------------------------------------------------------------

function readHash({ initial }) {
  const parsed = parseHash(window.location.hash, clock);
  if (parsed.plain) return;
  if (!initial) pause();
  if (parsed.logT !== null) state.logT = parsed.logT;
  if (parsed.speed !== null) state.speed = parsed.speed;
  if (parsed.invalid.length) showNotice(t.noticeInvalid(parsed.invalid));
  if (!initial) {
    updateTime();
    updatePlayUi();
    updateSpeedUi();
    requestDraw();
  }
}

function onKey(event) {
  if (!state.shortcuts || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  const target = event.target instanceof Element ? event.target : null;
  // Never while typing or choosing in a control: those keys belong to the control.
  if (target && (target.closest("input, select, textarea") || target.isContentEditable)) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  // Space on a button, link or summary activates it, as everywhere else.
  if (key === " " && target && target.closest("button, a[href], summary")) return;
  const actions = {
    " ": toggle,
    k: toggle,
    "-": () => setSpeed(slower(state.speed)),
    ",": () => setSpeed(slower(state.speed)),
    "+": () => setSpeed(faster(state.speed)),
    "=": () => setSpeed(faster(state.speed)),
    ".": () => setSpeed(faster(state.speed)),
    j: () => seek(step(clock, state.logT, -FINE_STEP)),
    l: () => seek(step(clock, state.logT, FINE_STEP)),
    p: () => seek(previousStop(state.logT, clock.max)),
    n: () => seek(nextStop(state.logT, clock.max)),
    r: () => seek(clock.min, { restart: true }),
    "?": () => {
      $("help").open = true;
      $("help").querySelector("summary").focus();
    },
  };
  if (!Object.hasOwn(actions, key)) return;
  event.preventDefault();
  actions[key]();
}

// The slider's own keys: a small step for the arrows and a decade for Page Up and Page Down
// (its native step is a hundredth of a decade, for the pointer). Home and End work natively.
function onSliderKey(event) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const deltas = { ArrowLeft: -FINE_STEP, ArrowDown: -FINE_STEP, ArrowRight: FINE_STEP, ArrowUp: FINE_STEP, PageDown: -PAGE_STEP, PageUp: PAGE_STEP };
  if (!Object.hasOwn(deltas, event.key)) return;
  event.preventDefault();
  seek(step(clock, state.logT, deltas[event.key]));
}

function wire() {
  el.play.addEventListener("click", toggle);
  $("restart").addEventListener("click", () => seek(clock.min, { restart: true }));
  $("prev-epoch").addEventListener("click", () => seek(previousStop(state.logT, clock.max)));
  $("next-epoch").addEventListener("click", () => seek(nextStop(state.logT, clock.max)));
  $("step-back").addEventListener("click", () => seek(step(clock, state.logT, -FINE_STEP)));
  $("step-forward").addEventListener("click", () => seek(step(clock, state.logT, FINE_STEP)));
  $("slower").addEventListener("click", () => setSpeed(slower(state.speed)));
  $("faster").addEventListener("click", () => setSpeed(faster(state.speed)));
  el.speed.addEventListener("change", () => setSpeed(Number(el.speed.value)));
  el.time.addEventListener("input", () => seek(Number(el.time.value)));
  el.time.addEventListener("keydown", onSliderKey);
  $("jump").addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("[data-jump]") : null;
    if (button) seek(stopOf(button.dataset.jump, clock.max));
  });
  $("opt-pause").addEventListener("change", (event) => {
    state.pauseAtEpoch = event.target.checked;
    store.set(KEYS.pauseAtEpoch, formatFlag(state.pauseAtEpoch));
  });
  $("opt-keys").addEventListener("change", (event) => {
    state.shortcuts = event.target.checked;
    store.set(KEYS.shortcuts, formatFlag(state.shortcuts));
  });
  $("opt-motion").addEventListener("change", (event) => {
    state.allowMotion = event.target.checked;
    if (state.allowMotion) $("reduced-note").hidden = true;
    else pause();
  });
  $("notice-close").addEventListener("click", () => {
    $("notice").hidden = true;
  });
  for (const button of document.querySelectorAll("[data-ui-lang]")) {
    button.addEventListener("click", () => {
      if (!UI_LANGS.includes(button.dataset.uiLang) || button.dataset.uiLang === state.lang) return;
      state.lang = button.dataset.uiLang;
      store.set(KEYS.lang, state.lang);
      applyLanguage();
      el.status.textContent = t.langChanged;
    });
  }
  document.addEventListener("keydown", onKey);
  window.addEventListener("hashchange", () => readHash({ initial: false }));
  window.addEventListener("pagehide", writeHash);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  if (reducedQuery) {
    const onReduced = () => {
      $("opt-motion-row").hidden = !reducedQuery.matches;
      if (!reducedQuery.matches) $("reduced-note").hidden = true;
      if (!motionAllowed()) pause();
    };
    reducedQuery.addEventListener("change", onReduced);
    onReduced();
  }
  if (typeof IntersectionObserver === "function") {
    new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting;
      if (!onScreen) pause();
    }).observe(el.stage);
  }
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(() => {
      if (!measure()) return;
      if (state.playing) draw();
      else requestDraw();
    }).observe(el.stage);
  }
}

function init() {
  const range = sliderRange(clock);
  el.time.min = String(range.min);
  el.time.max = range.max.toFixed(2);
  el.time.step = String(range.step);
  state.speed = parseStoredSpeed(store.get(KEYS.speed)) ?? DEFAULT_SPEED;
  $("opt-pause").checked = state.pauseAtEpoch;
  $("opt-keys").checked = state.shortcuts;
  applyLanguage();
  readHash({ initial: true });
  updateTime({ announce: false });
  updatePlayUi();
  updateSpeedUi();
  wire();
  measure();
  draw();
  document.documentElement.dataset.ready = "true";
}

init();
