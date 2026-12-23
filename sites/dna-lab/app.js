// The page: wires the scenes (view-*.js) to the pictures, the controls, the address and the storage.
// One animation loop, running only while something moves, the page is visible and the lab is on screen.
import { DEFAULT_SPEED, SPEEDS, advance, nextStep, parseSpeed } from "./clock.js?v=a922cbabc8";
import { $, h } from "./dom.js?v=a922cbabc8";
import { DEFAULT_EXAMPLE, EXAMPLES, EXAMPLE_IDS } from "./examples.js?v=a922cbabc8";
import { fill } from "./format.js?v=a922cbabc8";
import { MAX_BASES, parseDna } from "./gene.js?v=a922cbabc8";
import { UI, UI_LANGS, pickUiLang } from "./i18n.js?v=a922cbabc8";
import { MISSIONS, solvedBy } from "./missions.js?v=a922cbabc8";
import { answerQuestion, buildBelow, buildGlossary, buildMissions, buildQuiz, markSolved, refs } from "./sections.js?v=a922cbabc8";
import { DEFAULT_SCENE, GROUPS, GROUP_IDS, SCENES, TIMED, USES_DNA, defaults, groupOf, settle } from "./settings.js?v=a922cbabc8";
import { SCENE_SOURCES } from "./sources.js?v=a922cbabc8";
import { KEYS, MAX_OWN, emptyProgress, formatFlag, formatOwn, formatProgress, parseFlag, parseOwn, parseProgress, putOwn } from "./storage.js?v=a922cbabc8";
import { formatHash, parseHash, plainTarget } from "./urlstate.js?v=a922cbabc8";
import { copy, meiosisScene, mitosisScene } from "./view-cell.js?v=a922cbabc8";
import { abo, cross, many, pedigree } from "./view-family.js?v=a922cbabc8";
import * as gene from "./view-gene.js?v=a922cbabc8";
import * as mutate from "./view-mutate.js?v=a922cbabc8";
import { compare, crispr, gel, pcr, reads } from "./view-tools.js?v=a922cbabc8";

const VIEWS = { gene, mutate, copy, mitosis: mitosisScene, meiosis: meiosisScene, cross, abo, pedigree, many, pcr, gel, reads, crispr, compare };

// --- Storage: every access can fail (blocked, full); then things last for the visit only --------------------
const store = {
  works: true,
  get(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      store.works = false;
      return null;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      store.works = false;
      return false;
    }
  },
};

const TOAST_MS = 6000;
const TURN = 0.5; // radians per second for the helix
const RANDOM_LENGTH = 150;
const media = (query) => (typeof window.matchMedia === "function" ? window.matchMedia(query) : null);
const reducedQuery = media("(prefers-reduced-motion: reduce)");

const state = {
  scene: DEFAULT_SCENE,
  settings: Object.fromEntries(SCENES.map((scene) => [scene, defaults(scene)])),
  worlds: {}, // what is on every bench; kept when another scene is opened
  dna: { key: `ex:${DEFAULT_EXAMPLE}`, kind: "example", example: DEFAULT_EXAMPLE, seq: EXAMPLES[DEFAULT_EXAMPLE] },
  own: [], // the reader's own sequences: [{ id, seq }]
  loose: [], // from a link, by chance, or own ones that did not fit: [{ id, kind, seq }], for this visit
  draft: null, // text in the field that is not a valid sequence
  lang: pickUiLang(store.get(KEYS.lang), navigator.languages),
  speed: parseSpeed(store.get(KEYS.speed)) ?? DEFAULT_SPEED,
  shortcuts: parseFlag(store.get(KEYS.shortcuts), true),
  playing: false,
  spinning: false,
  turn: 0.4,
  progress: emptyProgress(),
};
let t = UI[state.lang];
let frame = null;
let lastFrame = null;
let shownStep = -1;
let onScreen = true;
let toastTimer = null;
let trackers = [];
const outputs = {};

const main = { canvas: $("view"), box: $("stage"), w: 0, h: 0, ratio: 1 };
const side = { canvas: $("side"), box: $("stage-side"), w: 0, h: 0, ratio: 1 };
for (const c of [main, side]) c.ctx = c.canvas.getContext("2d");

const view = () => VIEWS[state.scene];
const world = () => state.worlds[state.scene];
const timed = () => TIMED.includes(state.scene);
const calm = () => Boolean(reducedQuery?.matches);
const dnaName = () => {
  const { kind, example, key } = state.dna;
  if (kind === "example") return t.examples[example][0];
  if (kind === "own") return fill(t.dna.own, { n: state.own.findIndex((e) => `own:${e.id}` === key) + 1 });
  return t.dna[kind];
};
/** Everything a scene needs to draw and to describe itself. */
const now = () => ({ scene: state.scene, world: world(), settings: state.settings[state.scene], dna: state.dna, dnaName: dnaName(), limits: world().limits, t, lang: state.lang, calm: calm(), turn: state.turn });

// --- The pictures -------------------------------------------------------------------------------------------------

function measure() {
  let changed = false;
  for (const c of [main, side]) {
    if (c.box.hidden) continue;
    const area = c.box.getBoundingClientRect();
    const w = Math.max(1, Math.round(area.width));
    const height = Math.max(1, Math.round(area.height));
    const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    if (w === c.w && height === c.h && ratio === c.ratio) continue;
    Object.assign(c, { w, h: height, ratio });
    c.canvas.width = Math.round(w * ratio);
    c.canvas.height = Math.round(height * ratio);
    changed = true;
  }
  return changed;
}
function paint(c, draw) {
  c.ctx.setTransform(c.ratio, 0, 0, c.ratio, 0, 0);
  draw(c, now());
}
function drawAll() {
  paint(main, view().draw);
  if (view().drawSide) paint(side, view().drawSide);
}
/** Redraws on the next frame (once), for changes made while nothing runs. */
function requestDraw() {
  if (running() || frame !== null) return;
  frame = window.requestAnimationFrame(() => {
    frame = null;
    drawAll();
  });
}

// --- Words and numbers -----------------------------------------------------------------------------------------------

function setText(node, words) {
  if (node.textContent !== words) node.textContent = words;
}
/** Puts new cards in place, and keeps what the reader had open, scrolled to or focused. */
function swapCards(nodes) {
  const root = $("cards");
  const open = new Set([...root.querySelectorAll("details[open]")].map((d) => d.id));
  const places = new Map([...root.querySelectorAll(".table-wrap, .scroll-box")].map((n) => [n.id, [n.scrollLeft, n.scrollTop]]));
  const focused = root.contains(document.activeElement) ? document.activeElement : null;
  const focusId = focused?.id || (focused?.tagName === "SUMMARY" ? focused.parentElement.id : "");
  root.replaceChildren(...nodes);
  for (const id of open) if ($(id)) $(id).open = true;
  for (const [id, [x, y]] of places) if ((x || y) && $(id)) [$(id).scrollLeft, $(id).scrollTop] = [x, y];
  if (focusId) {
    const node = $(focusId);
    (node?.tagName === "DETAILS" ? node.querySelector("summary") : node)?.focus({ preventScroll: true });
  }
}
function updateTexts() {
  shownStep = timed() ? Math.floor(world().pos + 1e-9) : -1;
  const s = now();
  const [lead, words] = view().look(s);
  if ($("look").textContent !== `${lead} ${words}`) $("look").replaceChildren(h("strong", { text: lead }), ` ${words}`);
  const rows = view().readings(s);
  if (rows.map(([key]) => key).join() !== Object.keys(outputs).join()) buildReadouts(rows);
  for (const [key, value] of rows) setText(outputs[key], value);
  $("lab").dataset.step = timed() ? String(shownStep) : "";
  $("lab").dataset.count = timed() ? String(world().count) : "";
}
function buildReadouts(rows) {
  for (const key of Object.keys(outputs)) delete outputs[key];
  $("readouts").replaceChildren(...rows.map(([key]) => {
    outputs[key] = h("dd", { id: `out-${key}` });
    return h("div", {}, h("dt", { text: t.r[key] }), outputs[key]);
  }));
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
  $("spin").setAttribute("aria-pressed", String(state.spinning));
  $("spin").setAttribute("aria-label", t.gene.spin);
  document.documentElement.dataset.playing = String(state.playing && timed());
}

// --- The address --------------------------------------------------------------------------------------------------------

function writeHash() {
  const hash = formatHash(state.scene, state.settings[state.scene], state.dna);
  if (hash === window.location.hash) return;
  try {
    window.history.replaceState(null, "", hash || window.location.pathname + window.location.search);
  } catch {
    // Some embedded views refuse history changes; the page works without them.
  }
}

// --- Time -----------------------------------------------------------------------------------------------------------------

const spins = () => state.spinning && state.scene === "gene";
const running = () => ((timed() && state.playing) || spins()) && onScreen && !document.hidden;

function tick(time) {
  frame = null;
  if (!running()) return;
  const passed = lastFrame === null ? 0 : time - lastFrame;
  lastFrame = time;
  if (spins()) state.turn = (state.turn + (Math.min(100, Math.max(0, passed)) / 1000) * TURN) % (2 * Math.PI);
  if (state.playing && timed()) {
    const w = world();
    w.pos = advance(w.pos, passed, state.speed, view().rate, w.count);
    if (Math.floor(w.pos + 1e-9) !== shownStep) onStep();
    if (w.pos >= w.count) setPlaying(false);
    else paint(main, view().draw);
  }
  if (view().drawSide) paint(side, view().drawSide);
  if (running() && frame === null) frame = window.requestAnimationFrame(tick);
}
/** What follows from being at another step. */
function onStep() {
  updateTexts();
  if (view().live) swapCards(view().cards(now()));
  checkMissions();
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
  const w = world();
  if (on && w.pos >= w.count) goTo(0);
  state.playing = on;
  updatePlayUi();
  drawAll();
  syncLoop();
  say(on ? t.playing : `${t.paused}. ${$("look").textContent}`);
}
function goTo(step) {
  world().pos = Math.max(0, Math.min(world().count, step));
  onStep();
  requestDraw();
}
/** A press of Step, Back or a jump: stands still at a whole step and reads it out. */
function moveTo(step) {
  if (!timed()) return;
  state.playing = false;
  updatePlayUi();
  goTo(step);
  syncLoop();
  say($("look").textContent);
}

function checkMissions() {
  for (const id of solvedBy({ scene: state.scene, settings: state.settings[state.scene], dna: state.dna, world: world() })) {
    if (state.progress.solved.includes(id)) continue;
    state.progress.solved = [...state.progress.solved, id];
    store.set(KEYS.progress, formatProgress(state.progress));
    markSolved(id, state.progress.solved, t);
    const words = fill(t.solvedNow, { name: t.missions[id].name });
    $("toast").textContent = `✓ ${words}`;
    $("toast").hidden = false;
    say(words);
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => ($("toast").hidden = true), TOAST_MS);
  }
}

// --- Changes made by the reader --------------------------------------------------------------------------------------------

/** Everything on the page that follows from the state. */
function refresh() {
  const s = now();
  for (const track of trackers) track(s);
  updateTexts();
  swapCards(view().cards(s));
  requestDraw();
  writeHash();
}
function remake() {
  const old = world();
  const next = view().make(state.settings[state.scene], state.dna);
  if (timed() && old && !view().keepPlace) next.pos = Math.min(next.count, Math.floor(old.pos));
  if (timed()) state.playing = false;
  state.worlds[state.scene] = next;
}
/** Changes settings: an object, or a function that makes one from the present settings and world. */
function set(change) {
  const old = state.settings[state.scene];
  const changed = typeof change === "function" ? change(old, world()) : change;
  state.settings[state.scene] = settle(state.scene, { ...old, ...changed });
  remake();
  updatePlayUi();
  checkMissions();
  refresh();
}
/** Changes what is on the bench without making it anew: action(world). */
function act(action) {
  action(world());
  checkMissions();
  refresh();
  say($("look").textContent);
}

// --- The sequence ------------------------------------------------------------------------------------------------------------

function useDna(dna) {
  state.dna = dna;
  state.draft = null;
  for (const scene of USES_DNA) delete state.worlds[scene];
}
function dnaByKey(key) {
  const [kind, id] = key.split(":");
  if (kind === "ex" && EXAMPLES[id]) return { key, kind: "example", example: id, seq: EXAMPLES[id] };
  const found = (kind === "own" ? state.own : state.loose).find((e) => e.id === id);
  return found ? { key, kind: kind === "own" ? "own" : found.kind, seq: found.seq } : null;
}
let looseCount = 0;
function addLoose(kind, seq) {
  looseCount += 1;
  const entry = { id: String(looseCount), kind, seq };
  state.loose = [...state.loose.filter((e) => e.kind === "unsaved"), ...state.loose.filter((e) => e.kind !== "unsaved").slice(-3), entry];
  return dnaByKey(`tmp:${entry.id}`);
}
/** A sequence from a link: a known one is recognised; anything else is shown without being stored over anything. */
function dnaFromLink(dna) {
  if (dna.example) return dnaByKey(`ex:${dna.example}`);
  const mine = state.own.find((e) => e.seq === dna.seq);
  if (mine) return dnaByKey(`own:${mine.id}`);
  const loose = state.loose.find((e) => e.seq === dna.seq);
  return loose ? dnaByKey(`tmp:${loose.id}`) : addLoose("link", dna.seq);
}
/** Reads the stored list again before it is changed, so that another tab's sequences are not lost. */
function changeOwn(change) {
  const { status, list } = parseOwn(store.get(KEYS.own));
  const next = change(status === "ok" ? list : state.own);
  if (!next) return false;
  if (status === "corrupt") store.set(KEYS.ownBackup, String(store.get(KEYS.own)).slice(0, 40000));
  state.own = next;
  store.set(KEYS.own, formatOwn(next));
  return true;
}
function newId() {
  const bytes = window.crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => (b % 36).toString(36)).join("");
}
function onDnaInput() {
  const parsed = parseDna($("dna").value);
  if (!parsed.ok) {
    state.draft = $("dna").value;
    showDnaState();
    return;
  }
  state.draft = null;
  if (parsed.seq !== state.dna.seq) {
    // An own sequence is changed where it is. Anything else becomes a new own one; nothing is written over.
    let key = state.dna.kind === "own" ? state.dna.key : `own:${newId()}`;
    if (!changeOwn((list) => putOwn(list, key.slice(4), parsed.seq))) {
      const loose = state.dna.kind === "unsaved" ? state.loose.find((e) => `tmp:${e.id}` === state.dna.key) : null;
      if (loose) {
        loose.seq = parsed.seq;
        key = state.dna.key;
      } else key = addLoose("unsaved", parsed.seq).key;
    }
    const raw = $("dna").value;
    useDna(dnaByKey(key));
    remake();
    checkMissions();
    updatePlayUi();
    refresh();
    if ($("dna").value !== raw) $("dna").value = raw; // the text stays as it was typed
  }
  showDnaState(parsed);
}
/** Says how the text in the field was read. */
function showDnaState(parsed = parseDna(state.draft ?? state.dna.seq)) {
  const node = $("dna-state");
  if (!node) return;
  const d = t.dna;
  $("dna").setAttribute("aria-invalid", String(!parsed.ok));
  node.classList.toggle("bad", !parsed.ok);
  if (parsed.ok) {
    const parts = [fill(d.ok, { n: parsed.seq.length, max: MAX_BASES })];
    if (parsed.wasLower) parts.push(d.wasLower);
    if (state.dna.kind === "own") parts.push(store.works ? d.kept : d.keptVisit);
    if (state.dna.kind === "unsaved") parts.push(fill(d.full, { n: MAX_OWN }));
    if (state.dna.kind === "link") parts.push(d.fromLink);
    setText(node, parts.join(" "));
    return;
  }
  const errors = parsed.errors.map((e) => fill(d.errorAt, { char: e.char, at: e.at })).join(", ");
  const rna = parsed.errors.some((e) => "Uu".includes(e.char)) ? ` ${d.rna}` : "";
  const text = parsed.reason === "letters" ? `${fill(parsed.bad === 1 ? d.badOne : d.bad, { n: parsed.bad })} ${errors}${parsed.bad > parsed.errors.length ? " …" : ""}.${rna}` : parsed.reason === "long" ? fill(d.long, { max: MAX_BASES }) : d.empty;
  setText(node, `${text} ${d.stillShows}`);
}
function dnaEditor() {
  const d = t.dna;
  const pick = h("select", { id: "dna-pick" });
  pick.addEventListener("change", () => {
    const dna = dnaByKey(pick.value);
    if (!dna) return;
    useDna(dna);
    remake();
    checkMissions();
    updatePlayUi();
    refresh();
    say(`${dnaName()}. ${$("look").textContent}`);
  });
  const field = h("textarea", { id: "dna", rows: 3, spellcheck: false, attrs: { autocapitalize: "off", autocomplete: "off", autocorrect: "off", "aria-describedby": "dna-state dna-help" } });
  field.addEventListener("input", onDnaInput);
  const about = h("p", { class: "note", id: "dna-about" });
  const chance = h("button", { type: "button", class: "btn", id: "dna-random", text: d.randomButton });
  chance.addEventListener("click", () => {
    const bytes = window.crypto.getRandomValues(new Uint8Array(RANDOM_LENGTH));
    useDna(addLoose("random", Array.from(bytes, (b) => "ACGT"[b & 3]).join("")));
    remake();
    checkMissions();
    updatePlayUi();
    refresh();
    say($("look").textContent);
  });
  const remove = h("button", { type: "button", class: "btn", id: "dna-delete", text: d.remove });
  remove.addEventListener("click", () => {
    const id = state.dna.key.slice(4);
    changeOwn((list) => list.filter((e) => e.id !== id));
    useDna(dnaByKey(`ex:${DEFAULT_EXAMPLE}`));
    remake();
    refresh();
    pick.focus();
    say(d.removed);
  });
  trackers.push(() => {
    const rows = [
      ...EXAMPLE_IDS.map((id) => [`ex:${id}`, t.examples[id][0]]),
      ...state.own.map((e, i) => [`own:${e.id}`, `${fill(d.own, { n: i + 1 })}: ${e.seq.slice(0, 10)}…`]),
      ...state.loose.map((e) => [`tmp:${e.id}`, `${d[e.kind]}: ${e.seq.slice(0, 10)}…`]),
    ];
    pick.replaceChildren(...rows.map(([value, text]) => h("option", { value, text })));
    pick.value = state.dna.key;
    if (state.draft === null && parseDna(field.value).seq !== state.dna.seq) field.value = state.dna.seq;
    about.textContent = state.dna.kind === "example" ? t.examples[state.dna.example][1] : "";
    about.hidden = state.dna.kind !== "example";
    remove.disabled = state.dna.kind !== "own";
    showDnaState();
  });
  field.value = state.draft ?? state.dna.seq;
  return h("div", { class: "dna" },
    h("label", { class: "field wide", htmlFor: "dna-pick" }, h("span", { text: d.pick }), pick), about,
    h("label", { class: "field wide", htmlFor: "dna" }, h("span", { text: d.label }), field),
    h("p", { class: "note", id: "dna-state", attrs: { role: "status" } }),
    h("p", { class: "note", id: "dna-help", text: d.help }),
    h("div", { class: "row" }, chance, remove));
}

// --- Scenes -------------------------------------------------------------------------------------------------------------------

function openScene(id, settings = null) {
  state.scene = id;
  state.playing = false;
  if (settings) state.settings[id] = settings;
  if (settings || !world()) state.worlds[id] = VIEWS[id].make(state.settings[id], state.dna);
  buildScene();
  checkMissions();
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
  const group = groupOf(id);
  for (const button of document.querySelectorAll("[data-group-id]")) button.setAttribute("aria-pressed", String(button.dataset.groupId === group));
  $("subs").hidden = GROUPS[group].length < 2;
  $("subs").dataset.count = String(GROUPS[group].length);
  $("subs").setAttribute("aria-label", t.groupNames[group]);
  $("subs").replaceChildren(...GROUPS[group].map((sub) => h("button", { type: "button", class: "btn", text: t.scenes[sub].name, attrs: { "data-scene": sub, "aria-pressed": String(sub === id) } })));
  $("lab-core").dataset.scene = id;
  $("lab-core").dataset.wide = String(!view().drawSide);
  $("view-label").textContent = `${t.scenes[id].name}: ${t.scenes[id].label}`;
  $("stage-side").hidden = !view().drawSide;
  $("side-label").textContent = t.scenes[id].side ?? "";
  $("spin").hidden = id !== "gene";
  $("transport").hidden = !timed();
  trackers = [];
  const api = {
    scene: id, t, set, act, dnaEditor,
    track: (fn) => trackers.push(fn),
    world,
    jump: moveTo,
    open: (scene) => {
      openScene(scene);
      $("lab").focus({ preventScroll: true });
    },
    openExample: (example, settings) => {
      if (state.dna.example !== example) useDna(dnaByKey(`ex:${example}`));
      openMutation(settings);
    },
  };
  $("panel").replaceChildren(...view().panel(api));
  view().wire?.(api);
  buildReadouts(view().readings(now()));
  $("model").replaceChildren(h("strong", { text: t.modelWord }), ` ${t.model[id]} `, refs(SCENE_SOURCES[id], t));
  updatePlayUi();
  measure();
}
/** A ready-made mutation: the settings change, and the list keeps the focus. */
function openMutation(settings) {
  state.settings.mutate = { ...state.settings.mutate, ...settings };
  state.worlds.mutate = mutate.make(state.settings.mutate, state.dna);
  checkMissions();
  refresh();
  say($("look").textContent);
}

function applyLanguage() {
  t = UI[state.lang];
  document.documentElement.lang = state.lang;
  document.title = t.title;
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t[node.dataset.i18n];
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", t[node.dataset.i18nLabel]);
  for (const button of document.querySelectorAll("[data-ui-lang]")) button.setAttribute("aria-pressed", String(button.dataset.uiLang === state.lang));
  const number = new Intl.NumberFormat(state.lang === "sv" ? "sv-SE" : "en-GB");
  $("speed").replaceChildren(...SPEEDS.map((speed) => h("option", { value: String(speed), text: `${number.format(speed)}×` })));
  $("speed").value = String(state.speed);
  $("scenes").replaceChildren(...GROUP_IDS.map((id) => h("button", { type: "button", class: "btn", text: t.groupNames[id], attrs: { "data-group-id": id } })));
  $("keys").replaceChildren(
    h("thead", {}, h("tr", {}, h("th", { text: t.key, attrs: { scope: "col" } }), h("th", { text: t.action, attrs: { scope: "col" } }))),
    h("tbody", {}, ...t.keys.map(([key, action]) => h("tr", {}, h("th", { attrs: { scope: "row" } }, h("kbd", { text: key })), h("td", { text: action })))),
  );
  buildBelow(state.lang, t);
  buildMissions(state.progress.solved, t);
  buildQuiz(state.progress.answers, state.lang, t);
  buildGlossary($("glossary-q").value, state.lang, t);
}

// --- Events --------------------------------------------------------------------------------------------------------------------------

function onKey(event) {
  if (!state.shortcuts || !timed() || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest("input, select, textarea")) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  // Space on a button, link or summary activates it, as everywhere else.
  if (key === " " && target?.closest("button, a[href], summary")) return;
  const here = Math.floor(world().pos + 1e-9);
  const actions = { " ": () => setPlaying(!state.playing), ".": () => moveTo(here + 1), ",": () => moveTo(Math.ceil(world().pos - 1e-9) - 1), r: () => moveTo(0) };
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
  $("step").addEventListener("click", () => moveTo(nextStep(world().pos, world().count)));
  $("reset").addEventListener("click", () => moveTo(0));
  $("spin").addEventListener("click", () => {
    state.spinning = !state.spinning;
    updatePlayUi();
    syncLoop();
  });
  $("speed").addEventListener("change", () => {
    state.speed = parseSpeed($("speed").value) ?? DEFAULT_SPEED;
    store.set(KEYS.speed, String(state.speed));
  });
  onClick("scenes", "group-id", (button) => {
    if (groupOf(state.scene) !== button.dataset.groupId) openScene(GROUPS[button.dataset.groupId][0]);
  });
  onClick("subs", "scene", (button) => {
    if (button.dataset.scene === state.scene) return;
    openScene(button.dataset.scene);
    document.querySelector(`#subs [data-scene="${state.scene}"]`).focus({ preventScroll: true });
  });
  $("shortcuts").addEventListener("change", () => {
    state.shortcuts = $("shortcuts").checked;
    store.set(KEYS.shortcuts, formatFlag(state.shortcuts));
  });
  $("share").addEventListener("click", share);
  $("notice-close").addEventListener("click", () => {
    $("notice").hidden = true;
    $("lab").focus({ preventScroll: true });
  });
  onClick("mission-list", "go", (button) => openFromBelow(MISSIONS.find((m) => m.id === button.dataset.go).scene));
  $("quiz-list").addEventListener("change", (event) => {
    const { name, value } = event.target;
    state.progress.answers = { ...state.progress.answers, [name]: Number(value) };
    store.set(KEYS.progress, formatProgress(state.progress));
    answerQuestion(name, state.progress.answers, state.lang, t);
  });
  $("quiz-reset").addEventListener("click", () => {
    state.progress.answers = {};
    store.set(KEYS.progress, formatProgress(state.progress));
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
  document.addEventListener("keydown", onKey);
  window.addEventListener("hashchange", () => readHash());
  window.addEventListener("storage", (event) => {
    // Another tab has saved a sequence: show it in the list here too.
    if (event.key !== KEYS.own) return;
    const { status, list } = parseOwn(event.newValue);
    if (status !== "ok") return;
    const mine = state.dna.kind === "own" ? state.own.find((e) => `own:${e.id}` === state.dna.key) : null;
    state.own = mine && !list.some((e) => e.id === mine.id) ? [...list, mine] : list.map((e) => (mine && e.id === mine.id ? mine : e));
    if (state.scene === "gene") refresh();
  });
  document.addEventListener("visibilitychange", syncLoop);
  reducedQuery?.addEventListener("change", () => {
    $("reduced-note").hidden = !reducedQuery.matches;
    if (!reducedQuery.matches) return;
    state.spinning = false;
    setPlaying(false);
    updatePlayUi();
    syncLoop();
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
      if (measure()) drawAll();
    });
    observer.observe($("stage"));
    observer.observe($("stage-side"));
  }
}

/** Reads the address. Returns true when it held a state for the lab. */
function readHash() {
  const { scene: id, settings, dna, invalid, plain } = parseHash(window.location.hash);
  if (plain) return false;
  if (invalid.length) showNotice(fill(t.noticeInvalid, { keys: invalid.join(", ") }));
  if (!id) return false;
  if (USES_DNA.includes(id)) useDna(dnaFromLink(dna ?? { example: DEFAULT_EXAMPLE }));
  openScene(id, settings);
  return true;
}

function init() {
  const target = plainTarget(window.location.hash); // before the lab writes its own address
  const saved = store.get(KEYS.progress);
  const { status, progress } = parseProgress(saved);
  state.progress = progress;
  if (status === "corrupt") {
    store.set(KEYS.progressBackup, String(saved).slice(0, 40000));
    store.set(KEYS.progress, formatProgress(progress));
  }
  const rawOwn = store.get(KEYS.own);
  const own = parseOwn(rawOwn);
  state.own = own.list;
  if (own.status === "corrupt") {
    store.set(KEYS.ownBackup, String(rawOwn).slice(0, 40000));
    store.set(KEYS.own, formatOwn(own.list));
  }
  $("shortcuts").checked = state.shortcuts;
  $("reduced-note").hidden = !calm();
  state.spinning = !calm();
  applyLanguage();
  if (status === "corrupt" || own.status === "corrupt") showNotice(t.storageCorrupt);
  else if (!store.works) showNotice(t.storageOff);
  if (!readHash()) {
    openScene(DEFAULT_SCENE);
    if (!calm() && !target) setPlaying(true); // the first gene is read once, gently
  }
  wire();
  measure();
  drawAll();
  // A plain link such as #quiz: the sections were empty when the browser looked for it.
  if (target) document.getElementById(target)?.scrollIntoView();
  syncLoop();
  document.documentElement.dataset.ready = "true";
}

init();
