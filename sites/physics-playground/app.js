// The page: wires the pure modules (worlds, laws, challenges, urlstate, storage) to the DOM.
// One animation loop, running only while the playground plays, is visible and is on the screen.
import * as charges from "./charges.js?v=37965fda08";
import { CHALLENGES, solvedBy } from "./challenges.js?v=37965fda08";
import { drawChart } from "./chart.js?v=37965fda08";
import { DEFAULT_SPEED, SINGLE_STEP, SPEEDS, advance, parseSpeed } from "./clock.js?v=37965fda08";
import { $, h } from "./dom.js?v=37965fda08";
import { fill, fixed, reading } from "./format.js?v=37965fda08";
import * as gas from "./gas.js?v=37965fda08";
import { UI, UI_LANGS, pickUiLang } from "./i18n.js?v=37965fda08";
import { GRAVITY_PRESETS, SCENES, SCENE_LAWS, changedLaws, defaultLaws, isNormal, lawOf, offLaws, setValue, switchLaw } from "./laws.js?v=37965fda08";
import * as light from "./light.js?v=37965fda08";
import * as orbit from "./orbit.js?v=37965fda08";
import { readings, summary } from "./readout.js?v=37965fda08";
import { drawWorld } from "./render.js?v=37965fda08";
import * as sandbox from "./sandbox.js?v=37965fda08";
import { answerQuestion, buildCards, buildChallenges, buildGlossary, buildQuiz, buildSources, markSolved, refs } from "./sections.js?v=37965fda08";
import { SCENE_SOURCES } from "./sources.js?v=37965fda08";
import { KEYS, emptyProgress, formatFlag, formatProgress, parseFlag, parseProgress } from "./storage.js?v=37965fda08";
import { defaultState, formatHash, parseHash, plainTarget } from "./urlstate.js?v=37965fda08";
import { fit, pick, toWorld } from "./view.js?v=37965fda08";
import { CARDS } from "./whatif.js?v=37965fda08";
import { COMPARABLE, MODULES, SERIES, makeWorld, markLaw, playTime, setupsOf, stepWorld } from "./worlds.js?v=37965fda08";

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

const TEXT_INTERVAL_MS = 150; // the readings and the chart are redrawn this often while playing
const SUMMARY_INTERVAL_MS = 1000;
const TOAST_MS = 6000;
const CHART_SECONDS = 30;
const reducedQuery = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
const darkQuery = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-color-scheme: dark)") : null;

const state = {
  ...defaultState(),
  lang: pickUiLang(store.get(KEYS.lang), navigator.languages),
  speed: parseSpeed(store.get(KEYS.speed)) ?? DEFAULT_SPEED,
  arrows: parseFlag(store.get(KEYS.arrows), false),
  shortcuts: parseFlag(store.get(KEYS.shortcuts), true),
  playing: false, // what the visitor wants; the loop also stops while the page is hidden or off screen
  selected: null,
  lastLaw: null, // the law touched last: its text is shown first
  progress: emptyProgress(),
};
let t = UI[state.lang];
let own = null; // the world with the visitor's laws
let reference = null; // in compare mode: the same start with every law on
let normal = defaultLaws(state.scene);
let frame = null;
let lastFrame = null;
let rest = 0;
let lastText = 0;
let lastSummary = 0;
let onScreen = true;
let drag = null; // { id, history } while something is held
let toastTimer = null;

const canvases = { own: { canvas: $("view"), box: $("stage") }, reference: { canvas: $("view-ref"), box: $("stage-ref") } };
for (const c of Object.values(canvases)) Object.assign(c, { ctx: c.canvas.getContext("2d"), width: 0, height: 0, ratio: 1 });

/** Does the same to both worlds in compare mode, so that only the laws differ. */
function onWorlds(action) {
  if (reference) action(reference);
  return action(own);
}

// --- The pictures -----------------------------------------------------------------------------------------

function measure() {
  let changed = false;
  for (const c of Object.values(canvases)) {
    if (c.box.hidden) continue;
    const box = c.box.getBoundingClientRect();
    const width = Math.max(1, Math.round(box.width));
    const height = Math.max(1, Math.round(box.height));
    const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    if (width === c.width && height === c.height && ratio === c.ratio) continue;
    Object.assign(c, { width, height, ratio });
    c.canvas.width = Math.round(width * ratio);
    c.canvas.height = Math.round(height * ratio);
    changed = true;
  }
  return changed;
}
function draw() {
  const places = t.places[state.scene === "light" ? state.setup : "moon"];
  const options = { selected: state.selected, arrows: state.arrows, labels: { demon: t.demon, source: t.source, observer: t.observer, places } };
  for (const [c, world, laws] of [[canvases.own, own, state.laws], [canvases.reference, reference, normal]]) {
    if (!world || c.box.hidden) continue;
    c.ctx.setTransform(c.ratio, 0, 0, c.ratio, 0, 0);
    drawWorld(c.ctx, c.width, c.height, world, laws, options);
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

// --- Words and numbers that follow the simulation -----------------------------------------------------------

const outputs = {};
const charts = [];
const seriesName = (key) => t.series[key];

function updateTexts({ all = true } = {}) {
  for (const [key, text] of readings(own, state.laws, state.lang, t)) outputs[key].textContent = text;
  $("sim").dataset.time = playTime(own).toFixed(2);
  drawCharts();
  if (!all) return;
  $("view-summary").textContent = summary(own, state.laws, state.selected, state.lang, t);
  if ($("table-details").open) buildTable();
}

function drawCharts() {
  if (!charts.length) return;
  const style = getComputedStyle(document.documentElement);
  const colour = (name) => style.getPropertyValue(name).trim();
  const colours = { ink: colour("--fg"), muted: colour("--muted"), grid: colour("--chart-grid"), axis: colour("--chart-axis"), surface: colour("--surface") };
  for (const { canvas, keys, hover } of charts) {
    const box = canvas.getBoundingClientRect();
    if (!box.width) continue;
    const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    const width = Math.round(box.width * ratio);
    const height = Math.round(box.height * ratio);
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    const ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawChart(ctx, box.width, box.height, own.samples, {
      series: keys.map((key, i) => ({ key, name: seriesName(key), colour: key === "total" ? colours.ink : colour(`--s${i + 1}`), width: key === "total" ? 3 : 2 })),
      marks: own.marks,
      colours,
      seconds: CHART_SECONDS,
      lang: state.lang,
      hover,
    });
  }
}

/** The chart's numbers as a table: one row for every second, newest first. */
function buildTable() {
  const keys = SERIES[state.scene].flat();
  const rows = own.samples.filter((s) => Math.abs(s.t - Math.round(s.t)) < 0.01).slice(-15).reverse();
  $("table").replaceChildren(
    h("caption", { id: "table-caption", text: t.tableCaption }),
    h("thead", {}, h("tr", {}, h("th", { text: t.time, attrs: { scope: "col" } }), ...keys.map((key) => h("th", { text: seriesName(key), attrs: { scope: "col" } })))),
    h("tbody", {}, ...rows.map((s) => h("tr", {}, h("th", { text: fixed(s.t, state.lang, 0), attrs: { scope: "row" } }), ...keys.map((key) => h("td", { text: s[key] === null ? "–" : reading(s[key], state.lang) }))))),
  );
}

/** What is switched off, and what to look for. */
function lookText() {
  const { scene, laws } = state;
  const off = offLaws(scene, laws);
  const changed = changedLaws(scene, laws);
  const looks = t.looks[scene];
  const name = (id) => t.laws[id].name;
  if (!off.length && !changed.length) return [t.allOn, looks.base];
  const ids = off.length ? off : changed;
  const shown = ids.slice(0, 2).map(name).join(", ");
  const list = ids.length > 2 ? fill(t.offMore, { list: shown, n: ids.length - 2 }) : shown;
  const lead = fill(off.length ? t.offList : t.changedList, { list });
  const about = state.lastLaw && (off.includes(state.lastLaw) || changed.includes(state.lastLaw)) ? state.lastLaw : ids[0];
  return [lead, off.includes(about) ? looks[about] : (looks[`${about}Changed`] ?? looks.base)];
}

function updateLawUi() {
  const { scene, laws } = state;
  for (const button of document.querySelectorAll("[data-law]")) {
    const { on } = laws[button.dataset.law];
    button.setAttribute("aria-checked", String(on));
    button.querySelector(".switch-state").textContent = on ? t.on : t.off;
  }
  for (const input of document.querySelectorAll("[data-slider]")) {
    const id = input.dataset.slider;
    const { slider } = lawOf(scene, id);
    const { on, value } = laws[id];
    input.value = String(value);
    const digits = String(slider.step).split(".")[1]?.length ?? 0;
    const text = id === "gravity" && scene === "sandbox" && value < 0 ? fill(t.gravityUp, { v: fixed(-value, state.lang, digits) }) : fill(t.sliders[scene][id], { v: fixed(value, state.lang, digits) });
    document.querySelector(`label[for="${input.id}"]`).textContent = text;
    input.setAttribute("aria-valuetext", text);
    input.closest(".slider").classList.toggle("idle", on !== (slider.when === "on"));
  }
  for (const button of document.querySelectorAll("[data-gravity]")) button.setAttribute("aria-pressed", String(laws.gravity.on && laws.gravity.value === GRAVITY_PRESETS[button.dataset.gravity]));
  $("restore").disabled = isNormal(scene, laws) && SCENE_LAWS[scene].every((l) => !l.slider || laws[l.id].value === l.slider.def);
  const [lead, text] = lookText();
  if ($("look").textContent !== `${lead} ${text}`) $("look").replaceChildren(h("strong", { text: lead }), ` ${text}`);
}

function updateTools() {
  const { scene } = state;
  for (const el of document.querySelectorAll("[data-scenes]")) el.hidden = !el.dataset.scenes.split(" ").includes(scene);
  $("setup").value = state.setup;
  $("compare").checked = state.compare;
  $("arrows").checked = state.arrows;
  const object = own.objects?.find((o) => o.id === state.selected);
  $("selected-name").textContent = scene === "orbit" ? t.things.planet : object ? t.things[object.kind ?? (object.q > 0 ? "plus" : "minus")] : t.none;
  $("remove").disabled = !object;
  if (scene === "gas") {
    $("wall").textContent = own.wallOpen ? t.wallClose : t.wallOpen;
    $("wall").disabled = !state.laws.second.on; // the demon guards the middle
  }
}
function updatePlayUi() {
  $("play-label").textContent = state.playing ? t.pause : t.play;
  $("play").classList.toggle("is-playing", state.playing);
  document.documentElement.dataset.playing = String(state.playing);
}
const say = (text) => {
  $("live").textContent = text;
};
function showNotice(text) {
  $("notice-text").textContent = text;
  $("notice").hidden = false;
}

// --- The address -----------------------------------------------------------------------------------------------

function writeHash() {
  const hash = formatHash(state);
  if (hash === window.location.hash) return;
  try {
    window.history.replaceState(null, "", hash || window.location.pathname + window.location.search);
  } catch {
    // Some embedded views refuse history changes; the page works without them.
  }
}

// --- Playing ---------------------------------------------------------------------------------------------------

const running = () => state.playing && onScreen && !document.hidden;

function runSteps(count) {
  stepWorld(own, state.laws, count);
  if (reference) stepWorld(reference, normal, count);
  if (count) checkChallenges();
}
function tick(now) {
  frame = null;
  if (!running()) return;
  const result = advance(rest, lastFrame === null ? 0 : now - lastFrame, state.speed);
  lastFrame = now;
  rest = result.rest;
  runSteps(result.steps);
  if (now - lastText >= TEXT_INTERVAL_MS) {
    lastText = now;
    const all = now - lastSummary >= SUMMARY_INTERVAL_MS;
    if (all) lastSummary = now;
    updateTexts({ all });
  }
  draw();
  frame = window.requestAnimationFrame(tick);
}
/** Starts or stops the loop after a change of what it depends on. */
function syncLoop() {
  window.cancelAnimationFrame(frame);
  frame = null;
  lastFrame = null;
  if (running()) frame = window.requestAnimationFrame(tick);
  else {
    updateTexts();
    requestDraw();
  }
}
function setPlaying(on) {
  if (state.playing === on) return;
  state.playing = on;
  updatePlayUi();
  syncLoop();
  say(on ? t.playing : `${t.paused}. ${summary(own, state.laws, state.selected, state.lang, t)}`);
}
function singleStep() {
  state.playing = false;
  updatePlayUi();
  runSteps(SINGLE_STEP);
  syncLoop();
  say(`${t.stepped} ${$("view-summary").textContent}`);
}
/** Everything back to the start of the scene, with the laws as they are. */
function restart() {
  own = makeWorld(state.scene, state.setup);
  reference = state.compare ? makeWorld(state.scene, state.setup) : null;
  normal = defaultLaws(state.scene);
  rest = 0;
  drag = null;
  const first = own.objects?.find((o) => ["ball", "heavy", "feather"].includes(o.kind)) ?? own.objects?.[0];
  state.selected = state.scene === "orbit" ? 1 : (first?.id ?? null);
  updateTools();
  updateTexts();
  requestDraw();
}

function checkChallenges() {
  for (const id of solvedBy(own, state.laws)) {
    if (state.progress.solved.includes(id)) continue;
    state.progress.solved = [...state.progress.solved, id];
    saveProgress();
    markSolved(id, state.progress.solved, t);
    const text = fill(t.solvedNow, { name: t.challenges[id].name });
    $("toast").textContent = `✓ ${text}`;
    $("toast").hidden = false;
    say(text);
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => ($("toast").hidden = true), TOAST_MS);
  }
}
const saveProgress = () => store.set(KEYS.progress, formatProgress(state.progress));

// --- Changing scenes and laws ---------------------------------------------------------------------------------------

/** Shows a scene: { scene, setup, laws, compare }. */
function openState(next) {
  Object.assign(state, next);
  state.lastLaw = null;
  buildScene();
  restart();
  updateLawUi();
  writeHash();
  syncLoop();
}
function changeLaws(laws, id) {
  if (laws === state.laws) return;
  state.laws = laws;
  state.lastLaw = id;
  markLaw(own);
  updateLawUi();
  updateTools();
  updateTexts();
  requestDraw();
  writeHash();
}
function restoreLaws() {
  changeLaws(defaultLaws(state.scene), null);
  say(t.restored);
}
/** Opens a scene from further down the page and brings it into view. */
function openFromBelow(scene, setup, off = null) {
  const next = defaultState(scene);
  next.setup = setup;
  if (off) next.laws = switchLaw(scene, next.laws, off, false);
  openState(next);
  $("sim").scrollIntoView();
  $("sim").focus({ preventScroll: true });
  if (!reducedQuery?.matches) setPlaying(true);
}

function buildScene() {
  const { scene } = state;
  for (const button of document.querySelectorAll("[data-scene]")) button.setAttribute("aria-pressed", String(button.dataset.scene === scene));
  $("view-label").textContent = `${t.scenes[scene].name}: ${t.scenes[scene].label}`;
  $("view").classList.toggle("can-grab", scene === "sandbox" || scene === "orbit" || scene === "charges");
  $("stage-ref").hidden = !state.compare;
  $("own-label").hidden = !state.compare;
  $("stages").classList.toggle("comparing", state.compare);
  $("switches").replaceChildren(
    ...SCENE_LAWS[scene].map(({ id }) =>
      h("button", { type: "button", class: "switch", id: `law-switch-${id}`, attrs: { role: "switch", "aria-checked": "true", "data-law": id, "aria-labelledby": `law-name-${id}`, "aria-describedby": `law-does-${id}` } },
        h("span", { class: "switch-name", id: `law-name-${id}`, text: t.laws[id].name }),
        h("span", { class: "switch-state", attrs: { "aria-hidden": "true" } }),
        h("span", { class: "switch-does", id: `law-does-${id}`, text: t.doesIn[scene]?.[id] ?? t.laws[id].does }))),
  );
  $("sliders").replaceChildren(
    ...SCENE_LAWS[scene].filter((l) => l.slider).map(({ id, slider }) => {
      const input = h("input", { type: "range", id: `slider-${id}`, min: String(slider.min), max: String(slider.max), step: String(slider.step), attrs: { "data-slider": id } });
      const box = h("div", { class: "slider" }, h("label", { htmlFor: input.id }), input);
      if (scene === "sandbox" && id === "gravity") {
        box.append(h("div", { class: "presets", attrs: { role: "group", "aria-label": t.presetsLabel } }, ...Object.keys(GRAVITY_PRESETS).map((key) => h("button", { type: "button", class: "btn", text: t.presets[key], attrs: { "data-gravity": key } }))));
      }
      return box;
    }),
  );
  $("setup").replaceChildren(...setupsOf(scene).map((id) => h("option", { value: id, text: t.setups[scene][id] })));
  const addable = scene === "charges" ? ["plus", "minus"] : sandbox.ADDABLE;
  const chosen = $("add-what").value;
  $("add-what").replaceChildren(...addable.map((id) => h("option", { value: id, text: t.things[id] })));
  if (addable.includes(chosen)) $("add-what").value = chosen;
  $("model").replaceChildren(`${t.model[scene]} `, refs(SCENE_SOURCES[scene], t));
  // The readings, in the order the scene gives them.
  const sample = readings(makeWorld(scene, state.setup), defaultLaws(scene), state.lang, t);
  for (const key of Object.keys(outputs)) delete outputs[key];
  $("readouts").replaceChildren(...sample.map(([key]) => {
    outputs[key] = h("dd", { id: `out-${key}` });
    return h("div", {}, h("dt", { text: t.r[key] }), outputs[key]);
  }));
  charts.length = 0;
  $("chart-card").hidden = SERIES[scene].length === 0;
  $("charts").replaceChildren(...SERIES[scene].map((keys, i) => {
    const title = t.charts[scene][i];
    const canvas = h("canvas", { attrs: { role: "img", "aria-label": `${title}. ${fill(t.chartLabel, { series: keys.map(seriesName).join(", "), n: CHART_SECONDS })}` } });
    const chart = { canvas, keys, hover: null };
    charts.push(chart);
    for (const type of ["pointermove", "pointerdown", "pointerleave"]) {
      canvas.addEventListener(type, (event) => {
        chart.hover = type === "pointerleave" ? null : event.clientX - canvas.getBoundingClientRect().left;
        if (!running()) drawCharts();
      });
    }
    const legend = keys.length > 1 ? h("ul", { class: "legend" }, ...keys.map((key, k) => h("li", {}, h("span", { class: `key${key === "total" ? "" : ` key-${k + 1}`}`, attrs: { "aria-hidden": "true" } }), seriesName(key)))) : null;
    return h("figure", { class: "chart" }, h("figcaption", { text: title }), legend, canvas);
  }));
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
  $("scenes").replaceChildren(...SCENES.map((scene) => h("button", { type: "button", class: "btn", text: t.scenes[scene].name, attrs: { "data-scene": scene } })));
  $("keys").replaceChildren(
    h("thead", {}, h("tr", {}, h("th", { text: t.key, attrs: { scope: "col" } }), h("th", { text: t.action, attrs: { scope: "col" } }))),
    h("tbody", {}, ...t.keys.map(([key, action]) => h("tr", {}, h("th", { attrs: { scope: "row" } }, h("kbd", { text: key })), h("td", { text: action })))),
  );
  buildScene();
  buildChallenges(state.progress.solved, t);
  buildCards(state.lang, t);
  buildQuiz(state.progress.answers, state.lang, t);
  buildGlossary($("glossary-q").value, state.lang, t);
  buildSources(t);
  updatePlayUi();
}

// --- The hand: selecting, pushing, dragging ------------------------------------------------------------------------

function select(id) {
  state.selected = id;
  updateTools();
  updateTexts();
  requestDraw();
}
function selectNext(delta) {
  const list = own.objects ?? [];
  if (!list.length || state.scene === "orbit") return;
  const i = list.findIndex((o) => o.id === state.selected);
  select(list[(i + delta + list.length) % list.length].id);
  say($("view-summary").textContent);
}
function pushSelected(dx, dy) {
  if (state.scene === "orbit") onWorlds((w) => orbit.push(w, dx, dy));
  else if (state.scene === "sandbox") onWorlds((w) => sandbox.push(w, state.selected, dx, dy));
  else if (state.scene === "charges") charges.push(own, state.selected, dx, dy);
  else return;
  updateTexts();
  requestDraw();
}
function addThing() {
  const name = $("add-what").value;
  const { add } = MODULES[state.scene];
  if (!add) return;
  const added = onWorlds((w) => add(w, name));
  if (!added) return say(t.full);
  select(added.id);
  say(fill(t.added, { name: t.things[name] }));
}
function removeSelected() {
  const { remove } = MODULES[state.scene];
  const object = own.objects?.find((o) => o.id === state.selected);
  if (!remove || !object) return;
  const name = $("selected-name").textContent;
  const i = own.objects.indexOf(object);
  onWorlds((w) => remove(w, object.id));
  select((own.objects[i] ?? own.objects.at(-1))?.id ?? null);
  say(fill(t.removed, { name }));
}

/** Where a pointer is, in the units of the scene, and the object under it. */
function locate(event) {
  const c = canvases.own;
  const box = c.canvas.getBoundingClientRect();
  const f = fit(own, c.width, c.height);
  const px = event.clientX - box.left;
  const py = event.clientY - box.top;
  const [x, y] = toWorld(f, px, py);
  return { x, y, id: pick(own, f, px, py, event.pointerType === "mouse" ? 12 : 26) };
}
function hold(id, x, y) {
  const module = MODULES[state.scene];
  // While it plays the thing follows the hand; while paused it is put where the hand is.
  const act = running() ? module.grab : module.place;
  onWorlds((w) => (state.scene === "orbit" ? act(w, x, y) : act(w, id, x, y)));
}
function letGo(throwIt) {
  if (!drag) return;
  const { history } = drag;
  drag = null;
  $("view").classList.remove("is-grabbing");
  let vx = null;
  let vy = null;
  if (throwIt && !running()) {
    // The speed of the hand over the last moment before it let go.
    const end = history[history.length - 1];
    const start = history.find((p) => end.time - p.time <= 100) ?? end;
    const dt = (end.time - start.time) / 1000;
    vx = dt > 0.01 ? (end.x - start.x) / dt : 0;
    vy = dt > 0.01 ? (end.y - start.y) / dt : 0;
  }
  onWorlds((w) => MODULES[state.scene].release(w, vx, vy));
  updateTexts();
  requestDraw();
}
function wireCanvas() {
  const { canvas } = canvases.own;
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !event.isPrimary) return;
    canvas.focus({ preventScroll: true });
    const { x, y, id } = locate(event);
    if (id === null) return;
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("is-grabbing");
    drag = { id, pointer: event.pointerId, history: [{ x, y, time: event.timeStamp }] };
    select(id);
    hold(id, x, y);
    requestDraw();
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!drag || drag.pointer !== event.pointerId) return;
    const { x, y } = locate(event);
    drag.history.push({ x, y, time: event.timeStamp });
    if (drag.history.length > 30) drag.history.shift();
    hold(drag.id, x, y);
    if (!running()) updateTexts();
    requestDraw();
  });
  canvas.addEventListener("pointerup", (event) => {
    if (!drag || drag.pointer !== event.pointerId) return;
    // A hand that stood still before letting go does not throw.
    const { x, y } = locate(event);
    drag.history.push({ x, y, time: event.timeStamp });
    letGo(true);
  });
  canvas.addEventListener("pointercancel", () => letGo(false));
  canvas.addEventListener("lostpointercapture", () => letGo(false));
  // A finger on an object drags it; a finger anywhere else scrolls the page as usual.
  canvas.addEventListener("touchstart", (event) => {
    const touch = event.changedTouches[0];
    if (touch && locate({ clientX: touch.clientX, clientY: touch.clientY, pointerType: "touch" }).id !== null) event.preventDefault();
  }, { passive: false });
  canvas.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const pushes = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (Object.hasOwn(pushes, key)) pushSelected(...pushes[key]);
    else if (key === "n") selectNext(1);
    else if (key === "p") selectNext(-1);
    else if (key === "Delete" || key === "Backspace") removeSelected();
    else return;
    event.preventDefault();
  });
}

// --- Events ----------------------------------------------------------------------------------------------------------------

function onKey(event) {
  if (!state.shortcuts || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest("input, select, textarea")) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  // Space on a button, link or summary activates it, as everywhere else.
  if (key === " " && target?.closest("button, a[href], summary")) return;
  const actions = { " ": () => setPlaying(!state.playing), ".": singleStep, r: restart, l: restoreLaws };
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
  $("restore").addEventListener("click", () => {
    restoreLaws();
    $("switches").querySelector("button").focus(); // the button itself is disabled now
  });
  $("speed").addEventListener("change", () => {
    state.speed = parseSpeed($("speed").value) ?? DEFAULT_SPEED;
    store.set(KEYS.speed, String(state.speed));
  });
  onClick("scenes", "scene", (button) => {
    if (button.dataset.scene !== state.scene) openState(defaultState(button.dataset.scene));
  });
  onClick("switches", "law", (button) => {
    const id = button.dataset.law;
    changeLaws(switchLaw(state.scene, state.laws, id, !state.laws[id].on), id);
  });
  $("sliders").addEventListener("input", (event) => {
    const id = event.target.dataset.slider;
    if (id) changeLaws(setValue(state.scene, state.laws, id, Number(event.target.value)), id);
  });
  onClick("sliders", "gravity", (button) => changeLaws(setValue(state.scene, state.laws, "gravity", GRAVITY_PRESETS[button.dataset.gravity]), "gravity"));
  $("setup").addEventListener("change", () => {
    if (!setupsOf(state.scene).includes($("setup").value)) return;
    state.setup = $("setup").value;
    restart();
    writeHash();
  });
  $("add").addEventListener("click", addThing);
  $("remove").addEventListener("click", removeSelected);
  $("clear").addEventListener("click", () => {
    onWorlds((w) => MODULES[state.scene].clear(w));
    select(null);
  });
  $("next").addEventListener("click", () => selectNext(1));
  $("previous").addEventListener("click", () => selectNext(-1));
  onClick("tools", "push", (button) => pushSelected(...button.dataset.push.split(" ").map(Number)));
  $("wall").addEventListener("click", () => {
    gas.setWall(own, !own.wallOpen);
    updateTools();
    requestDraw();
  });
  $("flash").addEventListener("click", () => {
    light.send(own);
    requestDraw();
  });
  $("compare").addEventListener("change", () => {
    state.compare = $("compare").checked && COMPARABLE.includes(state.scene);
    $("stage-ref").hidden = !state.compare;
    $("own-label").hidden = !state.compare;
    $("stages").classList.toggle("comparing", state.compare);
    measure();
    restart(); // both sides from the same start
    writeHash();
  });
  $("arrows").addEventListener("change", () => {
    state.arrows = $("arrows").checked;
    store.set(KEYS.arrows, formatFlag(state.arrows));
    requestDraw();
  });
  $("shortcuts").addEventListener("change", () => {
    state.shortcuts = $("shortcuts").checked;
    store.set(KEYS.shortcuts, formatFlag(state.shortcuts));
  });
  $("share").addEventListener("click", share);
  $("table-details").addEventListener("toggle", () => updateTexts());
  $("notice-close").addEventListener("click", () => ($("notice").hidden = true));
  onClick("challenge-list", "go", (button) => {
    const challenge = CHALLENGES.find((c) => c.id === button.dataset.go);
    openFromBelow(challenge.scene, challenge.setup);
  });
  onClick("cards", "try", (button) => {
    const { tryIt } = CARDS.find((c) => c.id === button.dataset.try);
    openFromBelow(tryIt.scene, tryIt.setup, tryIt.off);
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
    say(t.quizCleared);
  });
  $("glossary-q").addEventListener("input", () => buildGlossary($("glossary-q").value, state.lang, t));
  for (const button of document.querySelectorAll("[data-ui-lang]")) {
    button.addEventListener("click", () => {
      if (!UI_LANGS.includes(button.dataset.uiLang) || button.dataset.uiLang === state.lang) return;
      state.lang = button.dataset.uiLang;
      store.set(KEYS.lang, state.lang);
      applyLanguage();
      updateLawUi();
      updateTools();
      updateTexts();
      requestDraw();
      say(t.langChanged);
    });
  }
  wireCanvas();
  document.addEventListener("keydown", onKey);
  window.addEventListener("hashchange", () => readHash());
  document.addEventListener("visibilitychange", syncLoop);
  darkQuery?.addEventListener("change", drawCharts);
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
    }).observe($("stages"));
  }
  if (typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(() => {
      if (measure()) draw();
      drawCharts();
    });
    observer.observe($("stage"));
    observer.observe($("stage-ref"));
    observer.observe($("charts"));
  }
}

/** Reads the address. Returns true when it held a state for the playground. */
function readHash() {
  const { state: next, invalid, plain } = parseHash(window.location.hash);
  if (plain) return false;
  if (invalid.length) showNotice(fill(t.noticeInvalid, { keys: invalid.join(", ") }));
  if (!next) return false;
  openState(next);
  return true;
}

function init() {
  const saved = store.get(KEYS.progress);
  const { status, progress } = parseProgress(saved);
  state.progress = progress;
  if (status === "corrupt") {
    store.set(KEYS.backup, String(saved).slice(0, 20000));
    saveProgress();
  }
  $("shortcuts").checked = state.shortcuts;
  own = makeWorld(state.scene, state.setup);
  applyLanguage();
  if (status === "corrupt") showNotice(t.storageCorrupt);
  if (!readHash()) {
    restart();
    updateLawUi();
  }
  wire();
  measure();
  draw();
  // A plain link such as #quiz: the sections were empty when the browser looked for it.
  const target = plainTarget(window.location.hash);
  if (target) document.getElementById(target)?.scrollIntoView();
  if (reducedQuery?.matches) $("reduced-note").hidden = false;
  else state.playing = true; // the first scene starts by itself, gently
  updatePlayUi();
  syncLoop();
  document.documentElement.dataset.ready = "true";
}

init();
