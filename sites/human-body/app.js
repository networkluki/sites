// The page: language, the six views, keyboard, links and what is remembered. The models and the data
// live in modules of their own; here they are only put together.
import { parseSpeed } from "./clock.js?v=6c142c7041";
import { $, h, setText } from "./dom.js?v=6c142c7041";
import { makeExplorer } from "./explorer.js?v=6c142c7041";
import { makeGame } from "./gameview.js?v=6c142c7041";
import { makeHeart } from "./heartview.js?v=6c142c7041";
import { UI, UI_LANGS, pickUiLang } from "./i18n.js?v=6c142c7041";
import { makeJourneys } from "./journeyview.js?v=6c142c7041";
import { makeNumbers } from "./numbersview.js?v=6c142c7041";
import { QUESTIONS } from "./quiz.js?v=6c142c7041";
import { answerQuestion, buildGlossary, buildMyths, buildQuiz, buildSources } from "./sections.js?v=6c142c7041";
import { makeSenses } from "./sensesview.js?v=6c142c7041";
import { KEYS, formatFlag, formatProgress, parseFlag, parseNumbers, parseProgress } from "./storage.js?v=6c142c7041";
import { VIEWS, defaultState, formatHash, parseHash, plainTarget } from "./urlstate.js?v=6c142c7041";

// Storage may be blocked. Then the choices live in memory for as long as the page is open.
const memory = new Map();
let storageWorks = true;
const store = {
  get(key) {
    try { return window.localStorage.getItem(KEYS[key]); } catch { storageWorks = false; return memory.get(key) ?? null; }
  },
  set(key, value) {
    memory.set(key, value);
    try { window.localStorage.setItem(KEYS[key], value); } catch { storageWorks = false; }
  },
  remove(key) {
    memory.delete(key);
    try { window.localStorage.removeItem(KEYS[key]); } catch { storageWorks = false; }
  },
};

const root = document.documentElement;
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
const state = defaultState();
let ready = false;
let ownHash = null;
const notes = [];
const saved = parseProgress(store.get("progress"));
let answers = saved.answers;
let shortcuts = parseFlag(store.get("shortcuts"), true);

const ctx = {
  state,
  store,
  lang: pickUiLang(store.get("lang"), navigator.languages),
  get t() { return UI[ctx.lang]; },
  /** A short text for screen readers; nothing is said while the page is being built. */
  announce(text) { if (ready) setText($("live"), text); },
  /** The address follows what is shown (never anything personal). */
  changed() {
    if (!ready) return;
    const hash = formatHash(state);
    if (hash === window.location.hash) return;
    ownHash = hash;
    history.replaceState(null, "", hash || window.location.pathname + window.location.search);
  },
  saveSpeed(value) { store.set("speed", String(value)); for (const v of [journeys, heart]) v.player.setSpeed(value); },
  showPlaying() { root.dataset.playing = String(current()?.player.playing ?? false); },
};

function notify(text) {
  $("notice").hidden = !text;
  setText($("notice-text"), text);
}

const explorer = makeExplorer(ctx);
const journeys = makeJourneys(ctx);
const heart = makeHeart(ctx);
const numbers = makeNumbers(ctx);
const senses = makeSenses(ctx);
const game = makeGame(ctx);
/** The view with an animation that is open, if any. */
const current = () => (state.view === "journey" ? journeys : state.view === "heart" ? heart : null);

function showView() {
  for (const id of VIEWS) $(`view-${id}`).hidden = id !== state.view;
  for (const b of $("views").children) b.setAttribute("aria-pressed", String(b.dataset.view === state.view));
  for (const v of [journeys, heart]) if (v !== current()) v.player.set(false);
  if (state.view !== "senses") senses.stop();
  else senses.show();
  if (state.view === "game") game.show();
  for (const v of [journeys, heart]) v.player.sync();
  $("reduced-note").hidden = !(reduced.matches && current());
  ctx.showPlaying();
}
/** Opens a view. An animation starts by itself unless the device asks for less motion. */
function openView(id) {
  if (id === state.view) return;
  state.view = id;
  showView();
  if (current() && !reduced.matches) current().play(true);
  ctx.changed();
}

function applyLanguage() {
  const { t, lang } = ctx;
  root.lang = lang;
  document.title = t.title;
  const read = (key) => key.split(".").reduce((o, k) => o[k], t);
  for (const el of document.querySelectorAll("[data-i18n]")) setText(el, read(el.dataset.i18n));
  for (const el of document.querySelectorAll("[data-i18n-label]")) el.setAttribute("aria-label", read(el.dataset.i18nLabel));
  for (const b of document.querySelectorAll("[data-ui-lang]")) b.setAttribute("aria-pressed", String(b.dataset.uiLang === lang));
  $("views").replaceChildren(...VIEWS.map((id) => h("button", { type: "button", class: "btn", text: t.views[id], attrs: { "data-view": id, "aria-pressed": String(id === state.view) } })));
  $("keys").replaceChildren(h("tbody", {}, ...t.keys.map(([key, what]) => h("tr", {}, h("th", { attrs: { scope: "row" } }, h("kbd", { text: key })), h("td", { text: what })))));
  for (const v of [explorer, journeys, heart, numbers, senses, game]) v.refresh();
  buildMyths(lang, t);
  buildQuiz(answers, lang, t);
  buildGlossary($("glossary-q").value, lang, t);
  buildSources(t);
}

/** Reads the address. Returns whether it held a view. */
function readHash() {
  const { state: found, invalid, plain } = parseHash(window.location.hash);
  if (plain) {
    const id = plainTarget(window.location.hash);
    if (id && ready) document.getElementById(id)?.scrollIntoView();
    return false;
  }
  if (invalid.length) notes.push("badLink");
  if (!found) return false;
  Object.assign(state, found);
  return true;
}
function showNotes() {
  if (notes.length) notify([...new Set(notes)].map((key) => ctx.t[key]).join(" "));
}

document.querySelector(".ui-lang").addEventListener("click", (event) => {
  const lang = event.target.closest("[data-ui-lang]")?.dataset.uiLang;
  if (!UI_LANGS.includes(lang) || lang === ctx.lang) return;
  ctx.lang = lang;
  store.set("lang", lang);
  ready = false;
  applyLanguage();
  ready = true;
  if (!$("notice").hidden) { if (notes.length) showNotes(); else notify(""); }
});
$("views").addEventListener("click", (event) => { const id = event.target.closest("[data-view]")?.dataset.view; if (VIEWS.includes(id)) openView(id); });
$("notice-close").addEventListener("click", () => { notes.length = 0; notify(""); $("lab").focus({ preventScroll: true }); });
$("share").addEventListener("click", async () => {
  ctx.changed();
  try {
    await navigator.clipboard.writeText(window.location.href);
    notify(ctx.t.copied);
  } catch {
    notify(ctx.t.copyFailed);
  }
});
$("quiz-list").addEventListener("change", (event) => {
  const { name, value } = event.target;
  if (!QUESTIONS.some((q) => q.id === name)) return;
  answers = { ...answers, [name]: Number(value) };
  store.set("progress", formatProgress(answers));
  answerQuestion(name, answers, ctx.lang, ctx.t);
});
$("quiz-reset").addEventListener("click", () => { answers = {}; store.remove("progress"); buildQuiz(answers, ctx.lang, ctx.t); });
$("glossary-q").addEventListener("input", () => buildGlossary($("glossary-q").value, ctx.lang, ctx.t));
$("shortcuts").checked = shortcuts;
$("shortcuts").addEventListener("change", () => { shortcuts = $("shortcuts").checked; store.set("shortcuts", formatFlag(shortcuts)); });

document.addEventListener("keydown", (event) => {
  if (!shortcuts || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
  if (event.target.closest("input, select, textarea, summary, a, [contenteditable]")) return;
  const key = event.key.toLowerCase();
  const view = current();
  if (key === " ") {
    if (!view || event.target.closest("button") || event.repeat) return;
    event.preventDefault();
    view.play(!view.player.playing);
  } else if (key === "." && view) view.step(1);
  else if (key === "r" && view) view.reset();
  else if (key === "t" && state.view === "explore") explorer.turn();
});
window.addEventListener("hashchange", () => {
  if (window.location.hash === ownHash) return;
  notes.length = 0;
  ready = false;
  const found = readHash();
  ready = true;
  if (found) {
    explorer.refresh();
    journeys.place();
    journeys.refresh();
    heart.fromState();
    senses.show();
    showView();
    $("lab").scrollIntoView();
  } else {
    const id = plainTarget(window.location.hash);
    if (id) document.getElementById(id)?.scrollIntoView();
  }
  showNotes();
});
reduced.addEventListener("change", () => {
  if (reduced.matches) for (const v of [journeys, heart]) v.play(false);
  $("reduced-note").hidden = !(reduced.matches && current());
});

// --- Start ---
if (saved.status === "corrupt") {
  store.set("backup", String(store.get("progress")).slice(0, 4000));
  store.remove("progress");
  notes.push("corrupt");
}
numbers.restore(parseNumbers(store.get("numbers")));
const speed = parseSpeed(store.get("speed")) ?? 1;
for (const v of [journeys, heart]) v.player.setSpeed(speed);
const linked = readHash();
if (!storageWorks) notes.push("noStorage");
if (linked) journeys.place();
applyLanguage();
if (linked) heart.fromState();
showView();
showNotes();
ready = true;
if (current() && !reduced.matches) current().play(true);
const target = plainTarget(window.location.hash);
if (target) document.getElementById(target)?.scrollIntoView();
root.dataset.ready = "true";
