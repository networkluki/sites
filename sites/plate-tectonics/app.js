// The page: language, saved choices, the link in the address bar, and the parts that share them.
import { CHALLENGES } from "./challenges.js?v=7074266cf0";
import { parseSpeed } from "./clock.js?v=7074266cf0";
import { $ } from "./dom.js?v=7074266cf0";
import { fill } from "./format.js?v=7074266cf0";
import { makeHotspot } from "./hotspot-ui.js?v=7074266cf0";
import { UI, UI_LANGS, pickUiLang } from "./i18n.js?v=7074266cf0";
import { makeLab } from "./lab.js?v=7074266cf0";
import { makeQuakes } from "./quake-ui.js?v=7074266cf0";
import { answerQuestion, buildChallenges, buildGlossary, buildQuiz, buildSources, buildTexts, markSolved } from "./sections.js?v=7074266cf0";
import { KEYS, emptyProgress, formatProgress, parseProgress } from "./storage.js?v=7074266cf0";
import { DEFAULTS, formatHash, parseHash, plainTarget } from "./urlstate.js?v=7074266cf0";
import { makeTime, makeToday } from "./world-ui.js?v=7074266cf0";

// --- Storage: never allowed to stop the page ---
const memory = new Map();
let storageWorks = true;
const store = {
  get(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      storageWorks = false;
      return memory.get(key) ?? null;
    }
  },
  set(key, value) {
    memory.set(key, value);
    try {
      window.localStorage.setItem(key, value);
    } catch {
      storageWorks = false;
    }
  },
};

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let lang = pickUiLang(store.get(KEYS.lang), navigator.languages);
const saved = parseProgress(store.get(KEYS.progress));
if (saved.status === "corrupt") store.set(KEYS.backup, String(store.get(KEYS.progress)).slice(0, 20000));
const progress = saved.progress ?? emptyProgress();
const first = parseHash(window.location.hash);
const state = { ...DEFAULTS, ...(first.state ?? {}) };
let ownHash = window.location.hash;
const notices = [];

const t = () => UI[lang];
const saveProgress = () => store.set(KEYS.progress, formatProgress(progress));

// --- The address bar follows the state, but only after the visitor has changed something ---
let hashTimer = 0;
function writeHash() {
  hashTimer = 0;
  const hash = formatHash(state);
  if (hash === window.location.hash) return;
  ownHash = hash;
  window.history.replaceState(null, "", hash || window.location.pathname + window.location.search);
}
let ready = false;
let toastTimer = 0;
const app = {
  state, t, lang: () => lang,
  save: (key, value) => store.set(KEYS[key], value),
  changed() {
    if (ready && !hashTimer) hashTimer = window.setTimeout(writeHash, 250);
  },
  say(text) {
    if (ready) $("live").textContent = text;
  },
  solve(id) {
    if (progress.solved.includes(id)) return;
    progress.solved.push(id);
    saveProgress();
    markSolved(id, progress.solved, t());
    const text = fill(t().solvedToast, { name: t().challenges[id].name });
    $("toast").textContent = `✓ ${text}`;
    $("toast").hidden = false;
    app.say(text);
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      $("toast").hidden = true;
    }, 5000);
  },
};

const lab = makeLab(app);
const time = makeTime(app);
const today = makeToday(app);
const quakes = makeQuakes(app);
const hotspot = makeHotspot(app);

function showNotice() {
  const words = notices.map((n) => (n.key === "badHash" ? fill(t().badHash, { list: n.list }) : t()[n.key]));
  $("notice-text").textContent = words.join(" ");
  $("notice").hidden = words.length === 0;
}
function addNotice(key, list = "") {
  const old = notices.findIndex((n) => n.key === key);
  if (old >= 0) notices.splice(old, 1);
  notices.push({ key, list });
  showNotice();
}

function translate() {
  const words = t();
  document.documentElement.lang = lang;
  document.title = words.title;
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = lookUp(words, el.dataset.i18n);
  for (const el of document.querySelectorAll("[data-i18n-label]")) el.setAttribute("aria-label", lookUp(words, el.dataset.i18nLabel));
  for (const b of document.querySelectorAll("[data-ui-lang]")) b.setAttribute("aria-pressed", String(b.dataset.uiLang === lang));
  buildTexts(words);
  buildChallenges(progress.solved, words);
  buildQuiz(progress.answers, lang, words);
  buildGlossary($("glossary-q").value, lang, words);
  buildSources(words);
  for (const part of [lab, time, today, quakes, hotspot]) part.translate();
  showNotice();
}
const lookUp = (words, path) => path.split(".").reduce((o, key) => o?.[key], words) ?? "";

for (const b of document.querySelectorAll("[data-ui-lang]")) {
  b.addEventListener("click", () => {
    if (!UI_LANGS.includes(b.dataset.uiLang)) return;
    lang = b.dataset.uiLang;
    store.set(KEYS.lang, lang);
    translate();
  });
}
$("notice-close").addEventListener("click", () => {
  notices.length = 0;
  showNotice();
  $("sim").focus({ preventScroll: true });
});
$("quiz-list").addEventListener("change", (event) => {
  const input = event.target.closest("input[type=radio]");
  if (!input) return;
  progress.answers[input.name] = Number(input.value);
  saveProgress();
  answerQuestion(input.name, progress.answers, lang, t());
});
$("quiz-reset").addEventListener("click", () => {
  progress.answers = {};
  saveProgress();
  buildQuiz(progress.answers, lang, t());
});
$("glossary-q").addEventListener("input", () => buildGlossary($("glossary-q").value, lang, t()));
$("challenge-list").addEventListener("click", (event) => {
  const id = event.target.closest("[data-go]")?.dataset.go;
  const c = CHALLENGES.find((x) => x.id === id);
  if (!c) return;
  if (c.start) {
    lab.setPlaying(false);
    lab.setStart(c.start);
  }
  goTo(c.place === "lab" ? "sim" : c.place);
});
function goTo(id) {
  const target = $(id);
  if (!target) return;
  target.scrollIntoView();
  if (target.tabIndex < 0 && !target.hasAttribute("tabindex")) target.tabIndex = -1;
  target.focus({ preventScroll: true });
}

window.addEventListener("hashchange", () => {
  if (window.location.hash === ownHash) return;
  const read = parseHash(window.location.hash);
  if (read.plain) {
    // A link to a place on the page: the state stays, and the browser scrolls.
    const target = plainTarget(window.location.hash);
    if (target?.startsWith("src-")) $(target)?.focus({ preventScroll: true });
    return;
  }
  ownHash = window.location.hash;
  if (read.invalid.length) addNotice("badHash", read.invalid.join(", "));
  if (!read.state) return;
  Object.assign(state, read.state);
  lab.setPlaying(false);
  lab.restart();
  lab.translate();
  time.refresh();
  today.refresh();
  quakes.refresh();
  hotspot.refresh();
});

lab.setPace(parseSpeed(store.get(KEYS.speed)) ?? lab.lab.pace);
translate();
lab.restart();
if (first.invalid.length) addNotice("badHash", first.invalid.join(", "));
if (saved.status === "corrupt") {
  saveProgress();
  addNotice("corrupt");
}
if (!storageWorks) addNotice("noStorage");
$("reduced-note").hidden = !reduced;
time.refresh();
ready = true;
if (!reduced) lab.setPlaying(true);
document.documentElement.dataset.ready = "true";
// The page has grown since the browser looked for the target.
const place = plainTarget(window.location.hash);
if (place && $(place)) goTo(place);
