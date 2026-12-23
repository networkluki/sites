// The page: switches between the labs, keeps language, address and progress, and builds the
// sections below. Each lab is a module with the same few functions: build, show, open, state, stop.
import { $, h } from "./dom.js?v=f84f24b8a6";
import { fill } from "./format.js?v=f84f24b8a6";
import { UI, UI_LANGS, pickUiLang } from "./i18n.js?v=f84f24b8a6";
import { compareLab } from "./lab-compare.js?v=f84f24b8a6";
import { crashLab } from "./lab-crash.js?v=f84f24b8a6";
import { indexLab } from "./lab-index.js?v=f84f24b8a6";
import { pagesLab } from "./lab-pages.js?v=f84f24b8a6";
import { safeLab } from "./lab-safe.js?v=f84f24b8a6";
import { treeLab } from "./lab-tree.js?v=f84f24b8a6";
import { txnLab } from "./lab-txn.js?v=f84f24b8a6";
import { solvedBy } from "./missions.js?v=f84f24b8a6";
import { answerQuestion, buildGlossary, buildMissions, buildQuiz, buildSources, markSolved, refs } from "./sections.js?v=f84f24b8a6";
import { LAB_SOURCES } from "./sources.js?v=f84f24b8a6";
import { KEYS, emptyProgress, formatProgress, parseProgress } from "./storage.js?v=f84f24b8a6";
import { LABS, formatHash, parseHash, plainTarget } from "./urlstate.js?v=f84f24b8a6";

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
const TOAST_MS = 7000;

const state = { lang: pickUiLang(store.get(KEYS.lang), navigator.languages), lab: LABS[0], progress: emptyProgress() };
let t = UI[state.lang];
let toastTimer = null;
let cutTold = false;

const say = (text) => {
  $("live").textContent = text;
};
function showNotice(text) {
  $("notice-text").textContent = text;
  $("notice").hidden = false;
}

const ctx = {
  get t() {
    return t;
  },
  get lang() {
    return state.lang;
  },
  say,
  changed: writeHash,
  report(lab, facts) {
    for (const id of solvedBy(lab, facts)) {
      if (state.progress.solved.includes(id)) continue;
      state.progress.solved = [...state.progress.solved, id];
      saveProgress();
      markSolved(id, state.progress.solved, t);
      $("toast").textContent = `✓ ${fill(t.solvedNow, { name: t.missions[id].name })}`;
      $("toast").hidden = false;
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => ($("toast").hidden = true), TOAST_MS);
    }
  },
};
const labs = { tree: treeLab(ctx), pages: pagesLab(ctx), index: indexLab(ctx), txn: txnLab(ctx), crash: crashLab(ctx), compare: compareLab(ctx), safe: safeLab(ctx) };
const saveProgress = () => store.set(KEYS.progress, formatProgress(state.progress));

// --- The labs --------------------------------------------------------------------------------------------------

function showLab() {
  const lab = labs[state.lab];
  for (const button of $("lab-buttons").children) button.setAttribute("aria-pressed", String(button.dataset.lab === state.lab));
  $("lab-title").textContent = t.labs[state.lab];
  $("lab-lead").textContent = t[state.lab].lead;
  $("lab-body").dataset.lab = state.lab;
  $("lab-body").replaceChildren(lab.build());
  $("lab-sources").replaceChildren(refs(LAB_SOURCES[state.lab], t));
  lab.show();
}
function openLab(id, next = null) {
  labs[state.lab].stop();
  state.lab = id;
  if (next) labs[id].open(next);
  showLab();
}
/** From a link or button further down: opens a lab and goes to it. */
function goToLab(id) {
  if (id !== state.lab) openLab(id);
  writeHash();
  $("lab").scrollIntoView({ block: "start" });
  $("lab-title").focus({ preventScroll: true });
  say(t.labs[id]);
}

// --- The address ---------------------------------------------------------------------------------------------------

function writeHash() {
  const { hash, cut } = formatHash(state.lab, labs[state.lab].state());
  if (cut && !cutTold) showNotice(t.linkCut);
  cutTold = cut;
  if (hash === window.location.hash) return;
  try {
    window.history.replaceState(null, "", hash || window.location.pathname + window.location.search);
  } catch {
    // Some embedded views refuse history changes; the page works without them.
  }
}
/** Reads the address. Returns true when it held a state for a lab. */
function readHash() {
  const { lab, state: next, invalid, plain } = parseHash(window.location.hash);
  if (plain) return false;
  if (invalid.length) showNotice(fill(t.noticeInvalid, { keys: invalid.join(", ") }));
  if (!lab) return false;
  openLab(lab, next);
  return true;
}
async function share() {
  writeHash();
  try {
    await navigator.clipboard.writeText(window.location.href);
    showNotice(t.shared);
  } catch {
    showNotice(t.shareFallback);
  }
}

// --- Language ------------------------------------------------------------------------------------------------------------

function applyLanguage() {
  t = UI[state.lang];
  document.documentElement.lang = state.lang;
  document.title = t.title;
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t[el.dataset.i18n];
  for (const el of document.querySelectorAll("[data-i18n-label]")) el.setAttribute("aria-label", t[el.dataset.i18nLabel]);
  for (const button of document.querySelectorAll("[data-ui-lang]")) button.setAttribute("aria-pressed", String(button.dataset.uiLang === state.lang));
  $("lab-buttons").replaceChildren(...LABS.map((id) => h("button", { type: "button", class: "btn", text: t.labsShort[id], attrs: { "data-lab": id, "aria-pressed": String(id === state.lab) } })));
  $("toast").hidden = true;
  // The lab is built anew in the other language: what the reader had unfolded stays unfolded.
  const unfolded = [...$("lab-body").querySelectorAll("details")].map((el) => el.open);
  showLab();
  $("lab-body").querySelectorAll("details").forEach((el, i) => (el.open = unfolded[i] ?? false));
  buildMissions(state.progress.solved, t);
  buildQuiz(state.progress.answers, state.lang, t);
  buildGlossary($("glossary-q").value, state.lang, t);
  buildSources(t);
}

/** Runs action(element) for clicks on elements with the data attribute inside a container. */
const onClick = (id, name, action) =>
  $(id).addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest(`[data-${name}]`) : null;
    if (button) action(button);
  });

function wire() {
  onClick("lab-buttons", "lab", (button) => {
    const id = button.dataset.lab;
    if (id === state.lab) return;
    openLab(id);
    writeHash();
    say(t.labs[id]);
  });
  $("share").addEventListener("click", share);
  $("notice-close").addEventListener("click", () => {
    $("notice").hidden = true;
    $("lab-title").focus({ preventScroll: true });
  });
  onClick("mission-list", "go", (button) => goToLab(button.dataset.go));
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
      say(t.langChanged);
    });
  }
  window.addEventListener("hashchange", readHash);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) labs[state.lab].stop();
  });
  let width = window.innerWidth;
  window.addEventListener("resize", () => {
    if (window.innerWidth === width) return;
    width = window.innerWidth;
    labs[state.lab].resize();
  });
}

function init() {
  const saved = store.get(KEYS.progress);
  const { status, progress } = parseProgress(saved);
  state.progress = progress;
  if (status === "corrupt") {
    store.set(KEYS.backup, String(saved).slice(0, 20000));
    saveProgress();
  }
  applyLanguage();
  if (status === "corrupt") showNotice(t.storageCorrupt);
  wire();
  if (!readHash()) {
    // The sections were empty while the browser looked for the place: go there now.
    const target = plainTarget(window.location.hash);
    if (target) document.getElementById(target)?.scrollIntoView({ block: "start" });
  }
  document.documentElement.dataset.ready = "true";
}
init();
