// The page: wires the pure modules (boot, units, readers, security, missions) to the DOM.
// One animation loop, running only while the boot plays, the page is visible and the console is on
// the screen.
import { STAGES, buildBoot, shownAt, stageAt } from "./boot.js?v=e264f95735";
import { DEFAULT_SPEED, SPEEDS, advance, hurry, parseSpeed } from "./clock.js?v=e264f95735";
import { CMDLINE_SAMPLES } from "./cmdline.js?v=e264f95735";
import { SAMPLES } from "./directives.js?v=e264f95735";
import { $, h } from "./dom.js?v=e264f95735";
import { buildDefences, showCmdline, showFstab, showUnitFile, updateSecurity } from "./explain-ui.js?v=e264f95735";
import { adapt, applies, getFault } from "./faults.js?v=e264f95735";
import { clock, fill } from "./format.js?v=e264f95735";
import { FSTAB_SAMPLES } from "./fstab.js?v=e264f95735";
import { UI, UI_LANGS, pickUiLang } from "./i18n.js?v=e264f95735";
import { FLAGS, OPTIONS, normalize } from "./machine.js?v=e264f95735";
import { checkMission, getMission } from "./missions.js?v=e264f95735";
import { answerQuestion, buildGlossary, buildMissions, buildPanel, buildQuiz, buildSources, refs } from "./sections.js?v=e264f95735";
import { cleanSet } from "./security.js?v=e264f95735";
import { buildFaultCard, buildFaults, buildInfo, buildMachine, buildStrip, cfgNames, resultText, updateConsole, updateMachine, updateStrip } from "./sim-ui.js?v=e264f95735";
import { KEYS, emptyProgress, formatFlag, formatProgress, parseFlag, parseProgress } from "./storage.js?v=e264f95735";
import { getPreset } from "./unit-presets.js?v=e264f95735";
import { addRelation } from "./units.js?v=e264f95735";
import { analyse, buildPresets, drawPicture, showUnit, showUnits } from "./units-ui.js?v=e264f95735";
import { defaultState, formatHash, parseHash, plainTarget } from "./urlstate.js?v=e264f95735";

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

const GOAL = "multi-user.target";
const TYPING_MS = 200; // the readers wait this long after a key
const reducedQuery = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

const state = {
  ...defaultState(),
  lang: pickUiLang(store.get(KEYS.lang), navigator.languages),
  speed: parseSpeed(store.get(KEYS.speed)) ?? DEFAULT_SPEED,
  shortcuts: parseFlag(store.get(KEYS.shortcuts), true),
  playing: false, // what the visitor wants; the loop also stops while the page is hidden or off screen
  t: 0, // boot time in milliseconds
  picked: null, // the stage whose explanation the visitor opened; null follows the boot
  unit: null, // the unit chosen in the dependency explorer
  mission: null, // { id, choice, verdict, before }
  progress: emptyProgress(),
};
let t = UI[state.lang];
let boot = null;
let units = null;
let note = null; // { text key, names } about what was changed for the visitor
let frame = null;
let lastFrame = null;
let onScreen = true;
let typing = null;

const mission = () => (state.mission ? getMission(state.mission.id) : null);
const inSimMission = () => mission()?.kind === "boot";
const hiddenFault = () => (inSimMission() ? mission().fault : state.fault);

// --- The simulator ----------------------------------------------------------------------------------------------

let shownInfo = "";
let shownResult = "";
/** Everything that follows from the boot time. */
function show({ fresh = false } = {}) {
  const stage = stageAt(boot, state.t);
  const info = state.picked ?? stage;
  updateStrip(boot, state.t, info, t);
  updateConsole(boot, state.t, fresh);
  $("time").textContent = clock(state.t, state.lang);
  const result = resultText(boot, state.t, state.lang, t);
  const text = state.playing && hurry(boot.events, state.t) > 1.01 ? `${result.text} (${t.faster})` : result.text;
  if ($("result").textContent !== text) $("result").textContent = text;
  if (result.text !== shownResult) {
    shownResult = result.text;
    $("result").dataset.how = result.how;
    // Told once per stage and at the end, not for every line.
    if (state.t > 0) $("live").textContent = result.text;
  }
  const key = `${info} ${JSON.stringify(state.cfg)} ${state.lang}`;
  if (key !== shownInfo) {
    shownInfo = key;
    buildInfo(info, state.cfg, state.lang, t);
  }
  const over = state.t >= boot.end.t;
  for (const id of ["step", "next-stage", "to-end"]) $(id).setAttribute("aria-disabled", String(over));
}
function updatePlay() {
  $("play").classList.toggle("is-playing", state.playing);
  $("play-label").textContent = state.playing ? t.pause : t.play;
  document.documentElement.dataset.playing = String(state.playing);
}
const running = () => state.playing && onScreen && !document.hidden;
function tick(now) {
  frame = null;
  if (!running()) return;
  if (lastFrame !== null) state.t = advance(boot.events, state.t, now - lastFrame, state.speed);
  lastFrame = now;
  if (state.t >= boot.end.t) setPlaying(false);
  show();
  syncLoop();
}
function syncLoop() {
  if (running()) {
    if (frame === null) frame = window.requestAnimationFrame(tick);
    return;
  }
  if (frame !== null) window.cancelAnimationFrame(frame);
  frame = null;
  lastFrame = null;
}
function setPlaying(on) {
  if (on && state.t >= boot.end.t) seek(0);
  state.playing = on;
  if (on) state.picked = null;
  updatePlay();
  syncLoop();
}
/** Jumps to a time and stays there. */
function seek(time, picked = null) {
  state.t = Math.min(Math.max(0, time), boot.end.t);
  state.picked = picked;
  if (state.playing) setPlaying(false);
  show();
}
function nextLine() {
  const next = boot.events[shownAt(boot, state.t)];
  if (next) seek(next.t);
}
function nextStage() {
  const at = state.t > 0 ? STAGES.indexOf(stageAt(boot, state.t)) : -1;
  const next = STAGES.slice(at + 1).find((s) => Object.hasOwn(boot.starts, s));
  // The last message of the next stage, so that the console shows what happened in it.
  if (next) seek(endOf(next));
  else seek(boot.end.t);
}
const endOf = (stage) => boot.events.findLast((e) => e.stage === stage).t;

/** A new machine or fault: build the boot again and start from the beginning. */
function rebuild({ play = !reducedQuery?.matches } = {}) {
  boot = buildBoot(state.cfg, hiddenFault());
  state.t = 0;
  state.picked = null;
  state.playing = false;
  shownResult = "";
  show({ fresh: true });
  setPlaying(play);
}
function updateSetup() {
  const locked = inSimMission();
  updateMachine(state.cfg, locked);
  $("fault").value = locked ? "" : (state.fault ?? "");
  $("setup").hidden = locked; // the mission takes its place
  $("setup-note").textContent = note && !locked ? fill(t[note.key], { list: cfgNames(note.names, state.cfg, t) }) : "";
  buildFaultCard(locked ? null : state.fault, state.cfg, state.lang, t);
}
function writeHash() {
  if (state.mission) return;
  const hash = formatHash(state);
  if (hash === window.location.hash || (!hash && plainTarget(window.location.hash))) return;
  window.history.replaceState(null, "", hash || window.location.pathname + window.location.search);
}
function changeMachine(key, value) {
  const { cfg, changed } = normalize({ ...state.cfg, [key]: value });
  state.cfg = cfg;
  note = changed.length ? { key: "setupChanged", names: changed } : null;
  if (state.fault && !applies(state.fault, cfg)) {
    state.fault = null;
    note = { key: "setupFaultGone", names: [] };
  }
  updateSetup();
  rebuild();
  writeHash();
}
function changeFault(id) {
  state.fault = getFault(id) ? id : null;
  note = null;
  if (state.fault) {
    const { cfg, changed } = adapt(id, state.cfg);
    const fixed = normalize(cfg);
    state.cfg = fixed.cfg;
    const names = [...new Set([...changed, ...fixed.changed])];
    if (names.length) note = { key: "setupForFault", names };
  }
  updateSetup();
  rebuild();
  writeHash();
}

// --- The dependency explorer --------------------------------------------------------------------------------------

function runUnits() {
  units = analyse($("unit-text").value, GOAL);
  if (!units.units.has(state.unit)) state.unit = null;
  showUnits(units, state.unit, state.lang, t);
}
function loadPreset(id) {
  state.preset = id;
  $("preset").value = id;
  $("unit-text").value = getPreset(id).units;
  $("preset-text").textContent = getPreset(id).text[state.lang];
  state.unit = null;
  runUnits();
}
function selectUnit(name) {
  state.unit = state.unit === name ? null : name;
  for (const row of $("timeline").querySelectorAll("[data-unit]")) row.setAttribute("aria-pressed", String(row.dataset.unit === state.unit));
  showUnit(units, state.unit, t);
  drawPicture(units, state.unit, state.lang, t);
}
/** Runs an update a moment after the last key; flush() does it at once. */
let pending = null;
function later(action) {
  window.clearTimeout(typing);
  if (pending && pending !== action) pending();
  pending = action;
  typing = window.setTimeout(flush, TYPING_MS);
}
function flush() {
  window.clearTimeout(typing);
  const action = pending;
  pending = null;
  action?.();
}

// --- The readers ------------------------------------------------------------------------------------------------------

const readers = {
  fstab: () => showFstab($("fstab-line").value, state.lang, t),
  cmdline: () => showCmdline($("cmdline-line").value, state.lang, t),
  unitfile: () => showUnitFile($("unitfile-text").value, state.lang),
};
function fillSamples(id, words) {
  const old = $(id).value;
  $(id).replaceChildren(...Object.entries(words).map(([value, text]) => h("option", { value, text })));
  if (old) $(id).value = old;
}
function loadUnitFile(id) {
  $("unitfile-text").value = SAMPLES[id];
  $("unitfile-note").textContent = t.unitfileNotes[id];
  readers.unitfile();
}

// --- Security -----------------------------------------------------------------------------------------------------------

function toggleDefence(id, on) {
  state.defences = cleanSet(on ? [...state.defences, id] : state.defences.filter((x) => x !== id));
  updateSecurity(state.defences, state.lang, t);
  writeHash();
}

// --- Missions ------------------------------------------------------------------------------------------------------------

const saveProgress = () => store.set(KEYS.progress, formatProgress(state.progress));
const say = (text) => ($("live").textContent = text);
function drawMission() {
  const m = mission();
  buildPanel(m, state.mission?.choice ?? {}, state.mission?.verdict ?? null, m ? state.progress.solved.includes(m.id) : false, state.lang, t);
}
/** What was there before the mission, so that it can be put back. */
const snapshot = () => ({ cfg: state.cfg, fault: state.fault, preset: state.preset, units: $("unit-text").value, fstab: $("fstab-line").value, cmdline: $("cmdline-line").value });
function restore(before) {
  state.cfg = before.cfg;
  state.fault = before.fault;
  state.preset = before.preset;
  $("preset").value = before.preset;
  $("preset-text").textContent = getPreset(before.preset).text[state.lang];
  $("unit-text").value = before.units;
  $("fstab-line").value = before.fstab;
  $("cmdline-line").value = before.cmdline;
}
function startMission(id) {
  flush();
  const before = state.mission?.before ?? snapshot();
  if (state.mission) restore(before);
  const m = getMission(id);
  state.mission = { id, choice: {}, verdict: null, before };
  note = null;
  if (m.kind === "boot") state.cfg = normalize(m.cfg).cfg;
  if (m.kind === "units") $("unit-text").value = m.start;
  if (m.kind === "fstab") $("fstab-line").value = m.start;
  if (m.kind === "cmdline") $("cmdline-line").value = m.start;
  afterMission();
  if (m.kind === "boot") {
    $("sim-core").scrollIntoView();
    $("play").focus({ preventScroll: true });
  } else {
    $("mission").scrollIntoView();
    $("mission").focus({ preventScroll: true });
  }
  say(fill(t.missionStarted, { name: m.name[state.lang] }));
}
function endMission() {
  const { id, before } = state.mission;
  restore(before);
  state.mission = null;
  afterMission();
  const button = document.querySelector(`[data-start="${id}"]`);
  button?.scrollIntoView({ block: "center" });
  button?.focus({ preventScroll: true });
  say(t.missionEnded);
}
function afterMission() {
  drawMission();
  buildMissions(state.progress.solved, state.mission?.id ?? null, state.lang, t);
  updateSetup();
  rebuild({ play: false });
  runUnits();
  readers.fstab();
  readers.cmdline();
}
function answerMission() {
  flush();
  const m = mission();
  const { choice } = state.mission;
  let verdict;
  if (m.kind !== "boot") verdict = checkMission(m.id, $({ units: "unit-text", fstab: "fstab-line", cmdline: "cmdline-line" }[m.kind]).value);
  else if (!choice.diagnosis || !choice.repair) verdict = { ok: false, text: { en: UI.en.chooseBoth, sv: UI.sv.chooseBoth } };
  else verdict = checkMission(m.id, { diagnosis: choice.diagnosis, repair: Number(choice.repair) });
  state.mission.verdict = verdict;
  if (verdict.ok && !state.progress.solved.includes(m.id)) {
    state.progress.solved = [...state.progress.solved, m.id];
    saveProgress();
    buildMissions(state.progress.solved, m.id, state.lang, t);
  }
  const box = $("mission-verdict");
  box.className = `feedback ${verdict.ok ? "ok" : "bad"}`;
  box.textContent = `${verdict.ok ? "✓" : "✕"} ${verdict.text[state.lang]}`;
}

// --- Language and messages -------------------------------------------------------------------------------------------------

function showNotice(text) {
  $("notice-text").textContent = text;
  $("notice").hidden = false;
}
function applyLanguage() {
  t = UI[state.lang];
  document.documentElement.lang = state.lang;
  document.title = t.title;
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t[el.dataset.i18n];
  for (const el of document.querySelectorAll("[data-i18n-label]")) el.setAttribute("aria-label", t[el.dataset.i18nLabel]);
  for (const el of document.querySelectorAll("[data-ui-lang]")) el.setAttribute("aria-pressed", String(el.dataset.uiLang === state.lang));
  $("speed").replaceChildren(...SPEEDS.map((s) => h("option", { value: String(s), text: `${s.toLocaleString(state.lang === "sv" ? "sv-SE" : "en-GB")}×` })));
  $("speed").value = String(state.speed);
  $("keys").replaceChildren(h("tbody", {}, ...t.keys.map(([key, text]) => h("tr", {}, h("th", { attrs: { scope: "row" } }, h("kbd", { text: key })), h("td", { text })))));
  buildStrip(state.lang);
  buildFaults(state.lang, t);
  buildMachine(t);
  buildPresets(state.lang, t);
  $("preset").value = state.preset;
  $("preset-text").textContent = getPreset(state.preset).text[state.lang];
  fillSamples("fstab-sample", t.fstabSamples);
  fillSamples("cmdline-sample", t.cmdlineSamples);
  fillSamples("unitfile-sample", t.unitfileSamples);
  $("unitfile-note").textContent = t.unitfileNotes[$("unitfile-sample").value];
  $("units-refs").replaceChildren(refs(["unit5", "service5", "special", "transaction-c", "network-online"], t));
  $("readers-refs").replaceChildren(refs(["fstab5", "mount5", "kcl", "kparams", "systemd1", "dracut", "initramfs-tools", "unit5", "service5", "exec5", "analyze"], t));
  buildDefences(t, state.lang);
  updateSecurity(state.defences, state.lang, t);
  buildMissions(state.progress.solved, state.mission?.id ?? null, state.lang, t);
  buildQuiz(state.progress.answers, state.lang, t);
  buildGlossary($("glossary-q").value, state.lang, t);
  buildSources(t);
}
function changeLanguage(lang) {
  if (!UI_LANGS.includes(lang) || lang === state.lang) return;
  flush();
  state.lang = lang;
  store.set(KEYS.lang, lang);
  applyLanguage();
  drawMission();
  updateSetup();
  updatePlay();
  shownResult = "";
  show();
  runUnits();
  for (const read of Object.values(readers)) read();
  say(t.langChanged);
}

// --- Events ------------------------------------------------------------------------------------------------------------------

function onKey(event) {
  if (!state.shortcuts || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest("input, select, textarea")) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  // Space on a button, link or summary activates it, as everywhere else.
  if (key === " " && target?.closest("button, a[href], summary")) return;
  const actions = { " ": () => setPlaying(!state.playing), ".": nextLine, n: nextStage, e: () => seek(boot.end.t), r: () => seek(0) };
  if (!Object.hasOwn(actions, key)) return;
  event.preventDefault();
  actions[key]();
}
/** Runs action(element) for events on elements with the data attribute inside a container. */
const on = (root, type, name, action) =>
  root.addEventListener(type, (event) => {
    const el = event.target instanceof Element ? event.target.closest(`[data-${name}]`) : null;
    if (el) action(el, event);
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
  $("step").addEventListener("click", nextLine);
  $("next-stage").addEventListener("click", nextStage);
  $("to-end").addEventListener("click", () => seek(boot.end.t));
  $("restart").addEventListener("click", () => seek(0));
  $("speed").addEventListener("change", () => {
    state.speed = parseSpeed($("speed").value) ?? DEFAULT_SPEED;
    store.set(KEYS.speed, String(state.speed));
  });
  on($("strip"), "click", "stage", (el) => seek(endOf(el.dataset.stage), el.dataset.stage));
  $("fault").addEventListener("change", () => changeFault($("fault").value));
  on($("machine"), "change", "cfg", (el) => {
    const key = el.dataset.cfg;
    if (FLAGS.includes(key)) changeMachine(key, el.checked);
    else if (OPTIONS[key].includes(el.value)) changeMachine(key, el.value);
  });
  $("share").addEventListener("click", share);
  $("shortcuts").addEventListener("change", () => {
    state.shortcuts = $("shortcuts").checked;
    store.set(KEYS.shortcuts, formatFlag(state.shortcuts));
  });
  $("notice-close").addEventListener("click", () => ($("notice").hidden = true));

  $("preset").addEventListener("change", () => {
    if (!getPreset($("preset").value)) return;
    loadPreset($("preset").value);
    writeHash();
  });
  $("unit-text").addEventListener("input", () => later(runUnits));
  $("dep-add").addEventListener("click", () => {
    flush();
    const [from, kind, to] = ["dep-from", "dep-kind", "dep-to"].map((id) => $(id).value);
    const next = addRelation($("unit-text").value, from, kind, to);
    const added = next !== $("unit-text").value;
    $("unit-text").value = next;
    runUnits();
    say(added ? fill(t.added, { from, kind, to }) : t.notAdded);
  });
  on($("timeline"), "click", "unit", (el) => selectUnit(el.dataset.unit));
  on($("graph"), "click", "unit", (el) => selectUnit(el.dataset.unit));

  $("fstab-line").addEventListener("input", () => later(readers.fstab));
  $("cmdline-line").addEventListener("input", () => later(readers.cmdline));
  $("unitfile-text").addEventListener("input", () => later(readers.unitfile));
  $("fstab-sample").addEventListener("change", () => {
    $("fstab-line").value = FSTAB_SAMPLES[$("fstab-sample").value];
    readers.fstab();
  });
  $("cmdline-sample").addEventListener("change", () => {
    $("cmdline-line").value = CMDLINE_SAMPLES[$("cmdline-sample").value];
    readers.cmdline();
  });
  $("unitfile-sample").addEventListener("change", () => loadUnitFile($("unitfile-sample").value));

  on($("defences"), "change", "defence", (el) => toggleDefence(el.dataset.defence, el.checked));

  on($("mission-list"), "click", "start", (el) => startMission(el.dataset.start));
  $("main").addEventListener("click", (event) => {
    if (event.target.id === "mission-check") answerMission();
    if (event.target.id === "mission-quit") endMission();
  });
  $("main").addEventListener("change", (event) => {
    const name = /^mission-(diagnosis|repair)$/.exec(event.target.name ?? "")?.[1];
    if (name && state.mission) state.mission.choice[name] = event.target.value;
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
  for (const button of document.querySelectorAll("[data-ui-lang]")) button.addEventListener("click", () => changeLanguage(button.dataset.uiLang));

  document.addEventListener("keydown", onKey);
  window.addEventListener("hashchange", () => readHash());
  document.addEventListener("visibilitychange", syncLoop);
  reducedQuery?.addEventListener("change", () => {
    if (reducedQuery.matches) setPlaying(false);
  });
  if (typeof IntersectionObserver === "function") {
    new IntersectionObserver((entries) => {
      const now = entries[entries.length - 1].isIntersecting;
      if (now === onScreen) return;
      onScreen = now;
      syncLoop();
    }).observe($("screen"));
  }
  if (typeof ResizeObserver === "function") {
    let width = 0;
    new ResizeObserver(() => {
      if ($("graph").clientWidth === width) return;
      width = $("graph").clientWidth;
      drawPicture(units, state.unit, state.lang, t);
    }).observe($("graph"));
  }
}

/** Reads the address. Returns true when it held a state for the page. */
function readHash() {
  const { state: next, invalid, plain } = parseHash(window.location.hash);
  if (plain) return false;
  if (invalid.length) showNotice(fill(t.noticeInvalid, { keys: invalid.join(", ") }));
  if (!next) return false;
  state.mission = null;
  drawMission();
  buildMissions(state.progress.solved, null, state.lang, t);
  Object.assign(state, { cfg: next.cfg, fault: next.fault, defences: next.defences });
  note = null;
  updateSetup();
  loadPreset(next.preset);
  updateSecurity(state.defences, state.lang, t);
  rebuild();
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
  applyLanguage();
  $("fstab-line").value = FSTAB_SAMPLES.data;
  $("cmdline-line").value = CMDLINE_SAMPLES.usual;
  loadUnitFile("hardened");
  readers.fstab();
  readers.cmdline();
  if (status === "corrupt") showNotice(t.storageCorrupt);
  if (!readHash()) {
    updateSetup();
    loadPreset(state.preset);
    rebuild();
  }
  wire();
  // A plain link such as #quiz: the sections were empty when the browser looked for it.
  const target = plainTarget(window.location.hash);
  if (target) document.getElementById(target)?.scrollIntoView();
  document.documentElement.dataset.ready = "true";
}

init();
