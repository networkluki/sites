// Black holes: the page shell. Language, navigation, the story sections, quizzes, glossary,
// sources and progress live here; the drawings and demos are built by figures.js and demos.js.
// All text reaches the DOM through textContent; the page makes no network requests.
import { installVisibilityPause, stopAllLoops } from "./anim.js?v=4fe26551bd";
import { buildHawking, buildOrbit, buildSize, buildTidal, buildTime } from "./demos.js?v=4fe26551bd";
import { buildAnatomy, buildEscape, buildHero, buildKinds, buildLensing, buildSpin } from "./figures.js?v=4fe26551bd";
import { formatDuration, formatFixed, formatLength, formatQuantity, formatSci, formatSig, trimZeros } from "./format.js?v=4fe26551bd";
import { MAX_GLOSSARY_QUERY, searchGlossary } from "./glossary.js?v=4fe26551bd";
import { CONTENT, UI, UI_LANGS, pickUiLang } from "./i18n.js?v=4fe26551bd";
import { EVIDENCE, EXTRA_IDS, FIGURE_SOURCES, MILESTONES, MYTH_IDS, MYTH_SOURCES, SECTION_IDS, SECTION_SOURCES, VIEW_IDS } from "./sections.js?v=4fe26551bd";
import { SOURCES, SOURCE_IDS, sourceNumber } from "./sources.js?v=4fe26551bd";
import { KEYS, emptyProgress, isDone, parseProgress, quizScore, serialiseProgress, setAnswer, summary } from "./storage.js?v=4fe26551bd";
import { button, el, fill, table } from "./ui.js?v=4fe26551bd";
import { formatHash, parseHash } from "./urlstate.js?v=4fe26551bd";

const $ = (id) => document.getElementById(id);

const FIGURES = Object.freeze({
  escape: buildEscape,
  anatomy: buildAnatomy,
  spin: buildSpin,
  size: buildSize,
  kinds: buildKinds,
  time: buildTime,
  lensing: buildLensing,
  tidal: buildTidal,
  orbit: buildOrbit,
  hawking: buildHawking,
});

// --- Storage (every call may throw in a locked-down browser) -----------------------------------

let storageWorks = true;

function read(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    storageWorks = false;
    return null;
  }
}

function write(key, value) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    storageWorks = false;
    return false;
  }
}

function remove(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    storageWorks = false;
  }
}

// --- State -------------------------------------------------------------------------------------

const state = {
  lang: pickUiLang(read(KEYS.uiLang), navigator.languages),
  hash: parseHash(window.location.hash).state,
  current: VIEW_IDS[0],
  progress: emptyProgress(),
  notice: null, // [key, ...args]
  glossaryQuery: "",
  confirmClear: false,
};
const demoStates = new Map(); // figure id -> state object that survives re-rendering
let cleanups = [];
let motionListeners = [];
let rendering = false;
let spy = null;

const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const T = () => UI[state.lang];

function say(message) {
  const status = $("status");
  status.textContent = "";
  // Clearing first and setting the text a moment later makes screen readers announce a message
  // even when it is the same as the previous one.
  window.setTimeout(() => {
    status.textContent = message;
  }, 30);
}

function showNotice(parts) {
  state.notice = parts;
  renderNotice();
}

function renderNotice() {
  const box = $("notice");
  if (!state.notice) {
    box.hidden = true;
    return;
  }
  const [key, ...args] = state.notice;
  const value = T()[key];
  $("notice-text").textContent = typeof value === "function" ? value(...args) : value;
  box.hidden = false;
}

function saveProgress(next) {
  state.progress = next;
  const ok = write(KEYS.progress, serialiseProgress(next));
  if (!ok && !state.notice) showNotice(["storageBlocked"]);
  renderNav();
  renderProgress();
}

function loadProgress() {
  const raw = read(KEYS.progress);
  const { status, progress } = parseProgress(raw);
  state.progress = progress;
  if (status === "corrupt") {
    // Keep what was there under another key, once, instead of overwriting it.
    const saved = write(KEYS.backup(Date.now()), String(raw).slice(0, 20_000));
    if (saved) remove(KEYS.progress);
    showNotice(["progressCorrupt"]);
  } else if (!storageWorks) {
    showNotice(["storageBlocked"]);
  }
}

// --- Formatting bound to the language ------------------------------------------------------------

function formatters() {
  const lang = state.lang;
  const t = T();
  const qty = (value, sig = 3) => formatQuantity(value, lang, sig);
  const space = lang === "sv" ? "\u00a0" : "";
  return {
    sig: (value, sig = 3) => formatSig(value, sig, lang),
    sci: (value, sig = 3) => formatSci(value, sig, lang),
    fixed: (value, digits = 2) => formatFixed(value, digits, lang),
    qty,
    len: (metres, sig = 3) => formatLength(metres, lang, sig),
    dur: (seconds, sig = 3) => formatDuration(seconds, lang, sig),
    /** A fraction as a percentage: whole per cent, or `sig` significant digits when given. */
    pct: (fraction, sig = null) => `${sig === null ? formatFixed(100 * fraction, 0, lang) : formatSig(100 * fraction, sig, lang)}${space}%`,
    /** Without zeros at the end of the decimals: "4.3 million", "16.05", "1". */
    trim: (text) => trimZeros(text, lang),
    solar: (massSolar, sig = 3) => t.units.solar(trimZeros(qty(massSolar, sig), lang), Number(massSolar.toPrecision(sig)) === 1),
    density: (value) => `${qty(value)}\u00a0kg/m³`,
    wavelength: (metres) => {
      if (metres < 1e-6) return `${qty(metres * 1e9)}\u00a0nm`;
      if (metres < 1e-3) return `${qty(metres * 1e6)}\u00a0µm`;
      if (metres < 1) return `${qty(metres * 1e3)}\u00a0mm`;
      return `${qty(metres)}\u00a0m`;
    },
    /** A number for a text field: up to six significant digits, decimal comma in Swedish. */
    plain: (value) => {
      const text = String(Number(value.toPrecision(6)));
      return lang === "sv" ? text.replace(".", ",") : text;
    },
  };
}

// --- Sources -------------------------------------------------------------------------------------

/** "Sources: [1] [5]": links into the sources list at the end of the page. */
function sourceLine(ids, labelText = T().sourcesLabel) {
  const t = T();
  const known = ids.filter((id) => SOURCE_IDS.includes(id));
  return el("p", { className: "src-line" }, [
    el("span", { className: "src-label", text: `${labelText} ` }),
    ...known.map((id) => el("a", { className: "src-ref", href: `#src-${id}`, "aria-label": t.sourceRef(sourceNumber(id), SOURCES[id].title), dataset: { source: id }, text: `[${sourceNumber(id)}]` })),
  ]);
}

// --- Hash ----------------------------------------------------------------------------------------

/** Called by the demos when a setting changes: keeps the address in step with what is shown. */
function setHash(section, partial) {
  Object.assign(state.hash, partial);
  if (rendering) return; // the first drawing of a demo is not a change made by the visitor
  state.hash.s = section;
  const next = formatHash(state.hash);
  if (next !== window.location.hash) window.history.replaceState(null, "", next);
}

const viewHref = (view) => formatHash({ ...state.hash, s: view });
const viewTitle = (view) => (SECTION_IDS.includes(view) ? CONTENT[state.lang][view].nav : T().views[view]);

function scrollToView(view, focus) {
  const section = $(`sec-${view}`);
  if (!section) return;
  section.scrollIntoView({ block: "start" });
  if (focus) $(`h-${view}`)?.focus({ preventScroll: true });
}

function goTo(view, { focus = true, push = true } = {}) {
  if (!VIEW_IDS.includes(view)) return;
  state.hash.s = view;
  state.current = view;
  const next = formatHash(state.hash);
  if (push && next !== window.location.hash) window.history.pushState(null, "", next);
  renderNav();
  scrollToView(view, focus);
}

// --- Navigation ----------------------------------------------------------------------------------

function renderNav() {
  const t = T();
  const link = (id, number) => {
    const done = SECTION_IDS.includes(id) && isDone(state.progress, id);
    return el("li", {}, [
      el("a", { href: viewHref(id), "aria-current": id === state.current ? "location" : null, dataset: { view: id } }, [
        number ? el("span", { className: "nav-number", text: `${number}.` }) : null,
        el("span", { className: "nav-title", text: viewTitle(id) }),
        done ? el("span", { className: "nav-done", text: `✓ ${t.doneShort}` }) : null,
      ]),
    ]);
  };
  fill($("nav-list"), [...SECTION_IDS.map((id, i) => link(id, i + 1)), ...EXTRA_IDS.map((id) => link(id, 0))]);
  const select = $("section-select");
  fill(select, [
    ...SECTION_IDS.map((id, i) => el("option", { value: id, text: `${i + 1}. ${viewTitle(id)}${isDone(state.progress, id) ? " ✓" : ""}` })),
    ...EXTRA_IDS.map((id) => el("option", { value: id, text: viewTitle(id) })),
  ]);
  select.value = state.current;
  const s = summary(state.progress);
  $("nav-progress").textContent = t.navProgress(s.quizCorrect, s.quizTotal);
}

function markCurrent(view) {
  if (state.current === view) return;
  state.current = view;
  for (const a of document.querySelectorAll("#nav-list a")) {
    if (a.dataset.view === view) a.setAttribute("aria-current", "location");
    else a.removeAttribute("aria-current");
  }
  $("section-select").value = view;
}

/** Marks the section that is at the top of the window in the navigation, as the page scrolls. */
function installSpy() {
  if (spy) spy.disconnect();
  if (typeof IntersectionObserver !== "function") return;
  spy = new IntersectionObserver((entries) => {
    for (const entry of entries) if (entry.isIntersecting) markCurrent(entry.target.dataset.section);
  }, { rootMargin: "-15% 0px -75% 0px" });
  for (const section of document.querySelectorAll("#content > section")) spy.observe(section);
}

// --- Blocks of a section -------------------------------------------------------------------------

function figureNode(id, context) {
  if (!demoStates.has(id)) demoStates.set(id, {});
  try {
    return FIGURES[id]({ ...context, state: demoStates.get(id), refs: (figureId) => sourceLine(FIGURE_SOURCES[figureId]) });
  } catch (error) {
    console.error(error);
    return el("p", { className: "error", text: T().errors.generic });
  }
}

function evidenceBlock(sectionId) {
  const t = T();
  const texts = CONTENT[state.lang][sectionId].evidence;
  return el("div", { className: "cards" }, EVIDENCE.map((item) => el("article", { className: "card", dataset: { evidence: item.id } }, [
    el("h4", { text: texts[item.id].title }),
    el("p", {}, [el("strong", { text: `${t.predicted} ` }), el("span", { rich: texts[item.id].predicted })]),
    el("p", {}, [el("strong", { text: `${t.measured} ` }), el("span", { rich: texts[item.id].measured })]),
    sourceLine(item.sources),
  ])));
}

function mythsBlock(sectionId) {
  const t = T();
  const texts = CONTENT[state.lang][sectionId].myths;
  return el("div", { className: "myths" }, MYTH_IDS.map((id) => el("details", { className: "myth", dataset: { myth: id } }, [
    el("summary", {}, [el("span", { className: "myth-claim", text: texts[id].claim })]),
    el("div", { className: "myth-body" }, [el("p", {}, [el("strong", { text: `${texts[id].verdict} ` }), el("span", { rich: texts[id].text })]), sourceLine(MYTH_SOURCES[id])]),
  ])));
}

function milestonesBlock(sectionId) {
  const texts = CONTENT[state.lang][sectionId].milestones;
  return el("ol", { className: "milestones" }, MILESTONES.map((item) => el("li", { dataset: { milestone: item.id } }, [
    el("span", { className: "year", text: item.year }),
    el("div", { className: "milestone-body" }, [el("p", { rich: texts[item.id] }), sourceLine(item.sources)]),
  ])));
}

function renderBlock(block, sectionId, context) {
  const [type, value] = block;
  if (type === "p") return el("p", { rich: value });
  if (type === "h") return el("h3", { text: value });
  if (type === "ul") return el("ul", {}, value.map((item) => el("li", { rich: item })));
  if (type === "f") return el("p", { className: "formula", rich: value });
  if (type === "note") return el("p", { className: "note" }, [el("strong", { text: `${T().noteLabel} ` }), el("span", { rich: value })]);
  if (type === "fig") return figureNode(value, context);
  if (type === "evidence") return evidenceBlock(sectionId);
  if (type === "myths") return mythsBlock(sectionId);
  if (type === "milestones") return milestonesBlock(sectionId);
  if (type === "seealso") return el("p", { className: "see-also" }, [el("strong", { text: `${T().seeAlso} ` }), el("a", { href: "../black-hole-sim/", text: value.link }), el("span", { text: ` ${value.text}` })]);
  return null;
}

// --- Quiz ------------------------------------------------------------------------------------------

function quizSection(sectionId) {
  const t = T();
  const questions = CONTENT[state.lang][sectionId].quiz;
  const titleId = `quiz-title-${sectionId}`;
  const score = el("p", { className: "hint quiz-score", dataset: { score: sectionId } });
  const showScore = () => {
    const s = quizScore(state.progress, sectionId);
    score.textContent = t.quiz.score(s.correct, s.total, s.answered);
  };
  const items = questions.map((question, index) => {
    const name = `quiz-${sectionId}-${index}`;
    const stored = state.progress.quiz[`${sectionId}.${index}`];
    const feedback = el("p", { className: "feedback", id: `${name}-feedback`, role: "status", "aria-live": "polite" });
    const show = (choice) => {
      const right = choice === question.correct;
      feedback.className = `feedback ${right ? "right" : "wrong"}`;
      feedback.dataset.result = right ? "right" : "wrong";
      fill(feedback, [el("strong", { text: right ? t.quiz.right : t.quiz.wrong }), el("span", { rich: ` ${question.why}` })]);
    };
    const radios = question.a.map((answer, k) => {
      const input = el("input", { type: "radio", name, id: `${name}-${k}`, value: k, checked: stored === k });
      return el("label", { className: "choice", for: `${name}-${k}` }, [input, el("span", { rich: answer })]);
    });
    const check = button(t.quiz.check, () => {
      const picked = radios.findIndex((item) => item.firstChild.checked);
      if (picked < 0) {
        feedback.className = "feedback";
        delete feedback.dataset.result;
        feedback.textContent = t.quiz.choose;
        return;
      }
      saveProgress(setAnswer(state.progress, sectionId, index, picked));
      show(picked);
      showScore();
    });
    if (stored !== undefined) show(stored);
    return el("fieldset", { className: "question" }, [el("legend", { rich: `${index + 1}. ${question.q}` }), ...radios, check, feedback]);
  });
  showScore();
  return el("section", { className: "quiz", "aria-labelledby": titleId }, [el("h3", { id: titleId, text: t.quiz.title }), ...items, score]);
}

// --- Sections --------------------------------------------------------------------------------------

function storySection(id, index, context) {
  const t = T();
  const section = CONTENT[state.lang][id];
  const next = VIEW_IDS[VIEW_IDS.indexOf(id) + 1];
  const previous = VIEW_IDS[VIEW_IDS.indexOf(id) - 1];
  const pagerLink = (target, text, cls) => el("a", { className: `btn ${cls}`, href: viewHref(target), dataset: { view: target } }, [el("span", { className: "pager-label", text: `${text} ` }), el("span", { className: "pager-title", text: viewTitle(target) })]);
  return el("section", { className: "story", id: `sec-${id}`, "aria-labelledby": `h-${id}`, dataset: { section: id } }, [
    el("header", { className: "view-header" }, [
      el("p", { className: "kicker", text: t.partOf(index + 1, SECTION_IDS.length) }),
      el("h2", { id: `h-${id}`, tabindex: "-1", text: section.title }),
      el("p", { className: "lead", rich: section.lead }),
    ]),
    ...section.blocks.map((block) => renderBlock(block, id, context)),
    el("aside", { className: "how", "aria-labelledby": `how-${id}` }, [el("h3", { id: `how-${id}`, text: t.howTitle }), ...section.how.map((text) => el("p", { rich: text }))]),
    el("div", { className: "certainty", role: "group", "aria-labelledby": `cert-${id}` }, [
      el("h3", { id: `cert-${id}`, text: t.certaintyTitle }),
      el("dl", {}, ["known", "inferred", "unknown"].map((key) => el("div", { className: `cert-${key}` }, [el("dt", { text: t.certainty[key] }), el("dd", { rich: section.status[key] })]))),
    ]),
    sourceLine(SECTION_SOURCES[id], t.sectionSources),
    quizSection(id),
    el("nav", { className: "pager", "aria-label": `${t.pagerLabel}: ${section.nav}` }, [previous ? pagerLink(previous, t.previous, "prev") : null, next ? pagerLink(next, t.next, "next") : null]),
  ]);
}

function extraSection(id, children) {
  return el("section", { className: `story extra extra-${id}`, id: `sec-${id}`, "aria-labelledby": `h-${id}`, dataset: { section: id } }, [
    el("header", { className: "view-header" }, [el("h2", { id: `h-${id}`, tabindex: "-1", text: T().views[id] }), el("p", { className: "lead", text: T()[id].lead })]),
    ...children,
  ]);
}

function glossarySection() {
  const t = T();
  const other = UI_LANGS.find((l) => l !== state.lang);
  const list = el("dl", { className: "glossary", id: "glossary-list" });
  const count = el("p", { className: "hint", id: "glossary-count", role: "status", "aria-live": "polite" });
  const paint = () => {
    const found = searchGlossary(state.glossaryQuery, state.lang);
    count.textContent = found.length === 0 ? t.glossary.none : t.glossary.count(found.length);
    fill(list, found.map((entry) => el("div", { className: "term", dataset: { term: entry.id } }, [
      el("dt", {}, [el("span", { text: entry[state.lang].term }), el("span", { className: "other", lang: other, text: entry[other].term })]),
      el("dd", {}, [el("span", { rich: `${entry[state.lang].def} ` }), el("a", { href: viewHref(entry.section), dataset: { view: entry.section }, text: t.glossary.seeSection(SECTION_IDS.indexOf(entry.section) + 1, viewTitle(entry.section)) })]),
    ])));
  };
  const input = el("input", { type: "search", id: "glossary-search", maxlength: MAX_GLOSSARY_QUERY, autocomplete: "off", spellcheck: "false", value: state.glossaryQuery });
  input.addEventListener("input", () => {
    state.glossaryQuery = input.value.slice(0, MAX_GLOSSARY_QUERY);
    paint();
  });
  paint();
  return extraSection("glossary", [el("form", { className: "glossary-search", role: "search", on: { submit: (event) => event.preventDefault() } }, [el("label", { for: "glossary-search", text: t.glossary.searchLabel }), input]), count, list]);
}

function sourcesSection() {
  const t = T();
  return extraSection("sources", [
    el("ol", { className: "sources", id: "sources-list" }, SOURCE_IDS.map((id) => {
      const source = SOURCES[id];
      return el("li", { id: `src-${id}`, tabindex: "-1", dataset: { source: id } }, [
        el("span", { className: "src-text", text: `${source.authors} (${source.year}): ${source.title}. ${source.publisher}. ` }),
        source.url ? el("a", { href: source.url, rel: "noopener", text: new URL(source.url).host }) : el("span", { className: "muted", text: t.sources.noLink }),
      ]);
    })),
    el("p", { className: "hint", text: t.sources.note }),
  ]);
}

function progressBody() {
  const t = T();
  const s = summary(state.progress);
  const meter = (id, text, value, max) => el("div", { className: "meter" }, [el("label", { for: id, text }), el("progress", { id, value, max }), el("span", { className: "meter-value", text: t.progress.of(value, max) })]);
  const rows = SECTION_IDS.map((id, i) => {
    const score = quizScore(state.progress, id);
    return {
      dataset: { section: id, done: String(isDone(state.progress, id)) },
      cells: [{ th: true, node: el("a", { href: viewHref(id), dataset: { view: id }, text: `${i + 1}. ${viewTitle(id)}` }) }, t.progress.quizCell(score.correct, score.total, score.answered)],
    };
  });
  const clearBox = el("div", { className: "clear-box", id: "clear-box" });
  const paintClear = () => {
    if (!state.confirmClear) {
      fill(clearBox, [button(t.progress.clear, () => {
        state.confirmClear = true;
        paintClear();
        $("clear-yes").focus();
      }, { id: "clear-progress" })]);
      return;
    }
    fill(clearBox, [
      el("p", { className: "confirm-text", id: "clear-question", text: t.progress.confirm }),
      el("div", { className: "button-row", role: "group", "aria-labelledby": "clear-question" }, [
        button(t.progress.yes, () => {
          state.confirmClear = false;
          remove(KEYS.progress);
          state.progress = emptyProgress();
          renderContent(false);
          renderNav();
          scrollToView("progress", false);
          say(t.progress.cleared);
          $("clear-progress").focus();
        }, { id: "clear-yes", className: "btn danger" }),
        button(t.progress.no, () => {
          state.confirmClear = false;
          paintClear();
          $("clear-progress").focus();
        }, { id: "clear-no" }),
      ]),
    ]);
  };
  paintClear();
  return [
    el("div", { className: "meters" }, [meter("meter-quiz", t.progress.quiz, s.quizCorrect, s.quizTotal), meter("meter-sections", t.progress.sections, s.sectionsDone, s.sections)]),
    el("div", { className: "table-wrap", tabindex: "0" }, [table({ caption: t.progress.tableCaption, head: [t.progress.colSection, t.progress.colQuiz], rows, className: "data progress-table" })]),
    el("p", { className: "hint", id: "storage-note", text: storageWorks ? t.progress.stored : t.storageBlocked }),
    clearBox,
  ];
}

function renderProgress() {
  const body = $("progress-body");
  if (body) fill(body, progressBody());
}

/** Builds every section. `applyHash`: read the demo settings from the address (first load, or a new address). */
function renderContent(applyHash) {
  stopAllLoops();
  for (const fn of cleanups) fn();
  cleanups = [];
  motionListeners = [];
  rendering = true;
  try {
    const t = T();
    const context = {
      t,
      lang: state.lang,
      fmt: formatters(),
      hash: applyHash ? state.hash : {},
      setHash,
      say,
      reducedMotion: () => motionQuery.matches,
      onMotionChange: (fn) => motionListeners.push(fn),
      onCleanup: (fn) => cleanups.push(fn),
    };
    fill($("hero"), [buildHero({ ...context, refs: (figureId) => sourceLine(FIGURE_SOURCES[figureId]) })]);
    fill($("content"), [
      ...SECTION_IDS.map((id, index) => storySection(id, index, context)),
      glossarySection(),
      sourcesSection(),
      extraSection("progress", [el("div", { id: "progress-body" }, progressBody())]),
    ]);
  } finally {
    rendering = false;
  }
  installSpy();
}

// --- Static text and wiring ----------------------------------------------------------------------

function renderStatic() {
  const t = T();
  document.documentElement.lang = state.lang;
  document.title = t.title;
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t[node.dataset.i18n];
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", t[node.dataset.i18nLabel]);
  for (const btn of document.querySelectorAll("[data-ui-lang]")) btn.setAttribute("aria-pressed", String(btn.dataset.uiLang === state.lang));
  renderNotice();
}

function renderAll(applyHash) {
  renderStatic();
  renderNav();
  renderContent(applyHash);
}

function onHashChange() {
  if (!window.location.hash.includes("=")) return; // a plain fragment such as #main or #src-…
  const { state: next, invalid, given } = parseHash(window.location.hash);
  state.hash = next;
  if (invalid.length > 0) showNotice(["badLink", invalid.join(", ")]);
  renderContent(true);
  state.current = next.s;
  renderNav();
  if (given.includes("s")) scrollToView(next.s, true);
}

/** Opens every closed <details> for printing and closes them again afterwards. */
function installPrint() {
  let opened = [];
  window.addEventListener("beforeprint", () => {
    opened = [...document.querySelectorAll("details:not([open])")];
    for (const node of opened) node.open = true;
  });
  window.addEventListener("afterprint", () => {
    for (const node of opened) node.open = false;
    opened = [];
  });
}

function init() {
  installVisibilityPause();
  installPrint();
  loadProgress();
  const first = parseHash(window.location.hash);
  if (first.invalid.length > 0) showNotice(["badLink", first.invalid.join(", ")]);
  state.current = first.state.s;

  for (const btn of document.querySelectorAll("[data-ui-lang]")) {
    btn.addEventListener("click", () => {
      if (!UI_LANGS.includes(btn.dataset.uiLang) || btn.dataset.uiLang === state.lang) return;
      // Keep the section the visitor is reading where it is while the text changes length.
      const anchor = $(`sec-${state.current}`);
      const before = anchor ? anchor.getBoundingClientRect().top : 0;
      state.lang = btn.dataset.uiLang;
      write(KEYS.uiLang, state.lang);
      renderAll(false);
      const after = $(`sec-${state.current}`);
      if (after && window.scrollY > 0) window.scrollBy(0, after.getBoundingClientRect().top - before);
      say(T().langChanged);
    });
  }
  $("notice-close").addEventListener("click", () => {
    state.notice = null;
    renderNotice();
  });
  $("section-select").addEventListener("change", (event) => goTo(event.target.value));
  // In-page links to a section: scroll there and move focus to its heading.
  document.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest("a[data-view]") : null;
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    goTo(link.dataset.view);
  });
  // A link to a source moves focus to it, so that keyboard and screen-reader users land there too.
  document.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest("a.src-ref") : null;
    if (!link) return;
    window.setTimeout(() => $(`src-${link.dataset.source}`)?.focus({ preventScroll: true }), 0);
  });
  window.addEventListener("hashchange", onHashChange);
  motionQuery.addEventListener("change", () => {
    if (motionQuery.matches) stopAllLoops();
    for (const fn of motionListeners) fn();
  });

  renderAll(true);
  if (first.given.includes("s")) scrollToView(first.state.s, false);
  document.documentElement.dataset.ready = "true";
}

init();
