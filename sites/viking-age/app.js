// The page: holds the state, wires the parts together and keeps what the reader has done.
import { $ } from "./dom.js?v=655997b2db";
import { fill } from "./format.js?v=655997b2db";
import { UI, UI_LANGS, pickUiLang } from "./i18n.js?v=655997b2db";
import { makeMap } from "./map-ui.js?v=655997b2db";
import { MISSIONS } from "./missions.js?v=655997b2db";
import { QUESTIONS_ASKED } from "./questions.js?v=655997b2db";
import { makeRunes } from "./runes-ui.js?v=655997b2db";
import { answerQuestion, buildBorders, buildLegend, buildLife, buildLinks, buildMyths, buildQuiz, buildSources, filterNotes, quizScore, showBoard, showGlossary, showMissions, showSeason, showTimeline, showYear } from "./sections.js?v=655997b2db";
import { drawShips, makeBuilder } from "./ships-ui.js?v=655997b2db";
import { makeScales } from "./silver-ui.js?v=655997b2db";
import { KEYS, emptyProgress, formatProgress, formatRunesSaved, parseProgress, parseRunesSaved } from "./storage.js?v=655997b2db";
import { defaultState, formatHash, parseHash, plainTarget } from "./urlstate.js?v=655997b2db";
import { choices } from "./view.js?v=655997b2db";
import { voyage } from "./voyage.js?v=655997b2db";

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
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
const state = { ...defaultState(), lang: "en", side: "all", year: 845, season: "spring", query: "", progress: emptyProgress(), runes: null };
const notices = [];
const t = () => UI[state.lang];

// --- Small things -----------------------------------------------------------------------------------------
function notice(text) {
  if (text) notices.push(text);
  $("notice").hidden = !notices.length;
  $("notice-text").textContent = notices.join(" ");
}
let speaking = 0;
function say(text) {
  $("live").textContent = "";
  clearTimeout(speaking);
  speaking = setTimeout(() => ($("live").textContent = text), 60);
}
/** The address follows the state, without filling the history. */
function writeHash() {
  const hash = formatHash(state);
  if (hash === window.location.hash || (!hash && plainTarget(window.location.hash))) return;
  try {
    window.history.replaceState(null, "", hash || window.location.pathname + window.location.search);
  } catch {
    // Some browsers limit how often this may be done; the link is then one step behind.
  }
}
const saveProgress = () => store.set(KEYS.progress, formatProgress(state.progress));

// --- Missions: the parts report what happened, and this decides whether a mission is done ------------------
const winds = new Map(); // route → the winds that have been tried
function done(id) {
  if (state.progress.missions.includes(id)) return;
  state.progress.missions = MISSIONS.map((m) => m.id).filter((x) => x === id || state.progress.missions.includes(x));
  saveProgress();
  showMissions(state);
  say(fill(t().missionNow, { name: MISSIONS.find((m) => m.id === id)[state.lang][0] }));
}
function changed(what, info) {
  if (what === "voyage") {
    const { route, wind } = state.voyage;
    if (info.key === "route") filterNotes(state, () => setOnly(false));
    if (!winds.has(route)) winds.set(route, new Set());
    winds.get(route).add(wind);
    if (winds.get(route).has("fair") && winds.get(route).has("against")) done("winds");
    const trip = voyage(state.voyage);
    if (route === "wulfstan" && state.voyage.night === "through" && trip.days[0] <= 7 && trip.days[1] >= 7) done("seven");
    writeHash();
  }
  if (what === "stop" && info.route === "atlantic" && info.index === info.last) done("newfoundland");
  if (what === "build" && info.last) done("build");
  if (what === "stone") {
    if (info.id === "u112") done("greece");
    writeHash();
  }
  if (what === "runes") {
    store.set(KEYS.runes, formatRunesSaved(state.runes));
    if (state.runes.direction === "to" && info.ways >= 100) done("ways");
  }
  if (what === "silver" && info.state === "even") done("scales");
}

const map = makeMap({ state, changed, reduced: () => calm.matches });
const builder = makeBuilder({ state, changed });
let runes = null; // made when the saved words have been read
const scales = makeScales({ state, changed });

// --- The filter and the question ---------------------------------------------------------------------------
function applyFilter() {
  showBoard(state);
  map.claims();
  drawShips(state);
  runes.claims();
  buildLife(state);
  scales.claims();
  showTimeline(state);
  showYear(state);
  filterNotes(state, () => setOnly(false));
  document.documentElement.dataset.only = state.only ? "1" : "0";
}
function setOnly(value) {
  state.only = value;
  applyFilter();
  writeHash();
  if (value) done("filter");
}
function setQuestion(id) {
  state.question = id;
  showBoard(state);
  writeHash();
}

// --- Language: builds everything that holds words ------------------------------------------------------------
function applyLanguage() {
  const text = t();
  document.documentElement.lang = state.lang;
  document.title = text.htmlTitle;
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = text[el.dataset.i18n];
  for (const el of document.querySelectorAll("[data-i18n-label]")) el.setAttribute("aria-label", text[el.dataset.i18nLabel]);
  for (const button of document.querySelectorAll("[data-ui-lang]")) button.setAttribute("aria-pressed", String(button.dataset.uiLang === state.lang));
  choices($("questions"), QUESTIONS_ASKED.map((q) => ({ id: q.id, text: q[state.lang].title })), state.question, setQuestion, "data-question");
  choices($("seasons"), Object.entries(text.seasons).map(([id, [name]]) => ({ id, text: name })), state.season, (id) => {
    state.season = id;
    showSeason(state);
  }, "data-season");
  choices($("sides"), Object.entries(text.sides).map(([id, name]) => ({ id, text: name })), state.side, (id) => {
    state.side = id;
    showTimeline(state);
    filterNotes(state, () => setOnly(false));
  }, "data-side");
  buildLinks(state);
  buildLegend(state);
  map.build();
  builder.draw();
  runes.build();
  scales.build();
  showSeason(state);
  buildBorders(state);
  buildMyths(state);
  showMissions(state);
  buildQuiz(state, (id, choice) => {
    state.progress.answers[id] = choice;
    saveProgress();
    answerQuestion(state, id);
  });
  showGlossary(state);
  buildSources(state);
  applyFilter();
}

// --- Links ----------------------------------------------------------------------------------------------------
function readHash() {
  const { state: linked, invalid, plain } = parseHash(window.location.hash);
  if (plain) return false;
  if (invalid.length) notice(fill(t().linkIgnored, { parts: invalid.join(", ") }));
  if (linked) Object.assign(state, linked);
  return Boolean(linked);
}

function wire() {
  for (const button of document.querySelectorAll("[data-ui-lang]")) {
    button.addEventListener("click", () => {
      if (!UI_LANGS.includes(button.dataset.uiLang)) return;
      state.lang = button.dataset.uiLang;
      store.set(KEYS.lang, state.lang);
      applyLanguage();
    });
  }
  $("only").addEventListener("change", () => setOnly($("only").checked));
  $("notice-close").addEventListener("click", () => {
    notices.length = 0;
    notice();
    $("evidence").focus({ preventScroll: true });
  });
  $("share").addEventListener("click", async () => {
    const url = window.location.origin + window.location.pathname + formatHash(state);
    try {
      await navigator.clipboard.writeText(url);
      say(t().copied);
      $("share").textContent = t().copied;
      setTimeout(() => ($("share").textContent = t().share), 2500);
    } catch {
      notice(t().copyFailed);
    }
  });
  $("year").addEventListener("input", () => {
    const year = Number($("year").value);
    state.year = Number.isInteger(year) && year >= 700 && year <= 1100 ? year : 845;
    showYear(state);
  });
  $("glossary-q").addEventListener("input", () => {
    state.query = $("glossary-q").value;
    showGlossary(state);
  });
  $("quiz-reset").addEventListener("click", () => {
    state.progress.answers = {};
    saveProgress();
    for (const input of $("quiz-list").querySelectorAll("input")) input.checked = false;
    for (const host of $("quiz-list").querySelectorAll(".feedback")) host.replaceChildren();
    quizScore(state);
  });
  $("missions-reset").addEventListener("click", () => {
    state.progress.missions = [];
    winds.clear();
    saveProgress();
    showMissions(state);
  });
  window.addEventListener("hashchange", () => {
    if (readHash()) applyLanguage();
  });
}

function init() {
  state.lang = pickUiLang(store.get(KEYS.lang), navigator.languages);
  const rawProgress = store.get(KEYS.progress);
  const progress = parseProgress(rawProgress);
  state.progress = progress.value;
  if (progress.status === "corrupt") {
    store.set(KEYS.backup, rawProgress);
    saveProgress();
    notice(t().progressCorrupt);
  }
  const rawRunes = store.get(KEYS.runes);
  const saved = parseRunesSaved(rawRunes);
  state.runes = saved.value;
  if (saved.status === "corrupt") {
    store.set(KEYS.runesBackup, rawRunes);
    store.set(KEYS.runes, formatRunesSaved(state.runes));
    notice(t().runesCorrupt);
  }
  runes = makeRunes({ state, changed });
  readHash();
  winds.set(state.voyage.route, new Set([state.voyage.wind]));
  applyLanguage();
  wire();
  // The page was empty when the browser looked for the place that a plain link points to.
  const target = plainTarget(window.location.hash);
  if (target) document.getElementById(target)?.scrollIntoView();
  document.documentElement.dataset.ready = "true";
}
init();
