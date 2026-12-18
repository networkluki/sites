// Learn deep learning: the page shell. Navigation, language, progress, quizzes, glossary and the
// code examples live here; the demos are built by the demos-*.js modules when a module is opened.
// All text reaches the DOM through textContent; the page makes no network requests.
import { installVisibilityPause, stopAllLoops } from "./anim.js?v=3b202b7b35";
import { buildActivations, buildBackprop, buildLoss, buildNeuron } from "./demos-basic.js?v=3b202b7b35";
import { buildAttention, buildConv, buildOutSize, buildSampling } from "./demos-seq.js?v=3b202b7b35";
import { buildRace, buildTrainer } from "./demos-train.js?v=3b202b7b35";
import { EXAMPLES } from "./examples.js?v=3b202b7b35";
import { formatNumber, formatPercent, formatSci } from "./format.js?v=3b202b7b35";
import { MAX_GLOSSARY_QUERY, searchGlossary } from "./glossary.js?v=3b202b7b35";
import { tokenizePython } from "./highlight.js?v=3b202b7b35";
import { CONTENT, ROADMAP, UI, UI_LANGS, pickUiLang } from "./i18n.js?v=3b202b7b35";
import { EXTRA_VIEWS, LINKS, MODULE_IDS, ROADMAP_IDS } from "./modules.js?v=3b202b7b35";
import { KEYS, emptyProgress, parseProgress, quizScore, serialiseProgress, setAnswer, setDone, setRoadmap, summary } from "./storage.js?v=3b202b7b35";
import { button, el, fill, table } from "./ui.js?v=3b202b7b35";
import { formatHash, parseHash } from "./urlstate.js?v=3b202b7b35";

const $ = (id) => document.getElementById(id);

const DEMOS = Object.freeze({
  neuron: buildNeuron,
  activations: buildActivations,
  loss: buildLoss,
  backprop: buildBackprop,
  race: buildRace,
  train: (ctx) => buildTrainer(ctx, "train"),
  reg: (ctx) => buildTrainer(ctx, "reg"),
  conv: buildConv,
  outsize: buildOutSize,
  attention: buildAttention,
  sampling: buildSampling,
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
  progress: emptyProgress(),
  notice: null, // [key, ...args]
  glossaryQuery: "",
  confirmClear: false,
};
const demoStates = new Map(); // demo id -> state object that survives re-rendering
let leaveHandlers = [];

const T = () => UI[state.lang];
const num = (value, digits = 3) => formatNumber(value, digits, state.lang);
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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

function errorText(error) {
  const messages = T().errors;
  if (error && error.name === "InputError" && typeof messages[error.code] === "string") return messages[error.code];
  console.error(error);
  return messages.generic;
}

// --- Hash --------------------------------------------------------------------------------------

function setHash(partial) {
  Object.assign(state.hash, partial);
  const next = formatHash(state.hash);
  if (next !== window.location.hash) window.history.replaceState(null, "", next);
}

function goTo(view, { focus = true } = {}) {
  state.hash = { ...parseHash("").state, m: view };
  const next = formatHash(state.hash);
  if (next !== window.location.hash) window.history.pushState(null, "", next);
  renderView();
  renderNav();
  if (focus) focusTitle();
}

function focusTitle() {
  const title = $("view-title");
  if (title) title.focus({ preventScroll: true });
  $("content").scrollIntoView({ block: "start" });
}

const viewTitle = (view) => (MODULE_IDS.includes(view) ? CONTENT[state.lang][view].title : T().views[view]);
const viewHref = (view) => formatHash({ ...parseHash("").state, m: view });

// --- Navigation ----------------------------------------------------------------------------------

function renderNav() {
  const t = T();
  const current = state.hash.m;
  const done = new Set(state.progress.done);
  fill($("nav-list"), MODULE_IDS.map((id, i) => el("li", {}, [
    el("a", { href: viewHref(id), "aria-current": id === current ? "page" : null, className: done.has(id) ? "done" : null, dataset: { view: id } }, [
      el("span", { className: "nav-number", text: `${i + 1}.` }),
      el("span", { className: "nav-title", text: viewTitle(id) }),
      done.has(id) ? el("span", { className: "nav-done", text: `✓ ${t.doneShort}` }) : null,
    ]),
  ])));
  fill($("nav-extra"), EXTRA_VIEWS.map((id) => el("li", {}, [el("a", { href: viewHref(id), "aria-current": id === current ? "page" : null, dataset: { view: id }, text: t.views[id] })])));
  const select = $("module-select");
  fill(select, [
    ...MODULE_IDS.map((id, i) => el("option", { value: id, text: `${i + 1}. ${viewTitle(id)}${done.has(id) ? ` ✓` : ""}` })),
    ...EXTRA_VIEWS.map((id) => el("option", { value: id, text: t.views[id] })),
  ]);
  select.value = current;
  $("nav-progress").textContent = t.navProgress(done.size, MODULE_IDS.length);
}

// --- Blocks of a module --------------------------------------------------------------------------

function codeFigure(moduleId) {
  const t = T();
  const item = EXAMPLES.items[moduleId];
  const v = EXAMPLES.verified;
  if (!item) return el("p", { className: "notice-inline", text: t.code.missing });
  const code = el("code", { lang: "en" }, tokenizePython(item.code).map(({ type, text }) => (type === "plain" ? document.createTextNode(text) : el("span", { className: `tok-${type}`, text }))));
  const pre = el("pre", { className: "code", tabindex: "0", "aria-label": t.code.codeLabel }, [code]);
  const copy = button(t.code.copy, async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("no clipboard");
      await navigator.clipboard.writeText(item.code);
      say(t.code.copied);
      copy.textContent = t.code.copiedShort;
      window.setTimeout(() => {
        copy.textContent = t.code.copy;
      }, 2000);
    } catch {
      // No clipboard access: select the code so that Ctrl+C copies it.
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      pre.focus();
      say(t.code.copyFallback);
      status.textContent = t.code.copyFallback;
    }
  }, { className: "btn small copy" });
  const status = el("p", { className: "hint copy-status" });
  return el("figure", { className: "example", dataset: { example: moduleId } }, [
    el("figcaption", {}, [el("span", { className: "example-title", text: t.code.title }), copy]),
    pre,
    status,
    el("p", { className: "output-label", text: t.code.output }),
    el("pre", { className: "output", tabindex: "0", "aria-label": t.code.outputLabel }, [el("samp", { lang: "en", text: item.output })]),
    el("p", { className: "verified", text: t.code.verified(v.python, v.torch, v.numpy, v.date) }),
  ]);
}

function roadmapBlock() {
  const t = T();
  const texts = ROADMAP[state.lang];
  const count = el("p", { className: "hint", id: "roadmap-count", text: t.roadmapCount(state.progress.roadmap.length, ROADMAP_IDS.length) });
  const items = ROADMAP_IDS.map((id) => {
    const input = el("input", { type: "checkbox", id: `roadmap-${id}`, checked: state.progress.roadmap.includes(id) });
    input.addEventListener("change", () => {
      saveProgress(setRoadmap(state.progress, id, input.checked));
      count.textContent = t.roadmapCount(state.progress.roadmap.length, ROADMAP_IDS.length);
    });
    return el("li", {}, [el("label", { className: "choice", for: `roadmap-${id}` }, [input, el("span", { text: texts[id] })])]);
  });
  return el("div", { className: "roadmap" }, [el("ol", { className: "checklist" }, items), count]);
}

function linksBlock() {
  return el("ul", { className: "links" }, LINKS.map((link) => el("li", {}, [el("a", { href: link.url, rel: "noopener", text: link.name }), el("span", { className: "host", text: ` – ${new URL(link.url).host}` })])));
}

function demoSection(id, context) {
  const t = T();
  if (!demoStates.has(id)) demoStates.set(id, {});
  const headingId = `demo-${id}-title`;
  let body;
  try {
    body = DEMOS[id]({ ...context, state: demoStates.get(id) });
  } catch (error) {
    body = el("p", { className: "error", text: errorText(error) });
  }
  return el("section", { className: "demo", id: `demo-${id}`, "aria-labelledby": headingId }, [
    el("h3", { id: headingId }, [el("span", { className: "demo-kicker", text: t.demoKicker }), el("span", { text: t.demoTitles[id] })]),
    el("p", { className: "demo-help", text: t.demoHelp[id] }),
    body,
  ]);
}

function renderBlock(block, moduleId, context) {
  const [type, value] = block;
  if (type === "p") return el("p", { text: value });
  if (type === "h") return el("h3", { text: value });
  if (type === "ul") return el("ul", {}, value.map((item) => el("li", { text: item })));
  if (type === "ideas") return el("ul", { className: "ideas" }, value.map((item) => el("li", { text: item })));
  if (type === "f") return el("p", { className: "formula", text: value });
  if (type === "note") return el("p", { className: "note" }, [el("strong", { text: `${T().noteLabel} ` }), el("span", { text: value })]);
  if (type === "demo") return demoSection(value, context);
  if (type === "code") return codeFigure(moduleId);
  if (type === "roadmap") return roadmapBlock();
  if (type === "links") return linksBlock();
  return null;
}

// --- Quiz ------------------------------------------------------------------------------------------

function quizSection(moduleId) {
  const t = T();
  const questions = CONTENT[state.lang][moduleId].quiz;
  const score = el("p", { className: "hint", id: "quiz-score" });
  const showScore = () => {
    const s = quizScore(state.progress, moduleId);
    score.textContent = t.quiz.score(s.correct, s.total, s.answered);
  };
  const items = questions.map((question, index) => {
    const name = `quiz-${moduleId}-${index}`;
    const stored = state.progress.quiz[`${moduleId}.${index}`];
    const feedback = el("p", { className: "feedback", id: `${name}-feedback`, role: "status", "aria-live": "polite" });
    const show = (choice) => {
      const right = choice === question.correct;
      feedback.className = `feedback ${right ? "right" : "wrong"}`;
      feedback.dataset.result = right ? "right" : "wrong";
      fill(feedback, [el("strong", { text: right ? t.quiz.right : t.quiz.wrong }), el("span", { text: ` ${question.why}` })]);
    };
    const radios = question.a.map((answer, k) => {
      const input = el("input", { type: "radio", name, id: `${name}-${k}`, value: k, checked: stored === k });
      return el("label", { className: "choice", for: `${name}-${k}` }, [input, el("span", { text: answer })]);
    });
    const check = button(t.quiz.check, () => {
      const picked = radios.findIndex((label) => label.firstChild.checked);
      if (picked < 0) {
        feedback.className = "feedback";
        delete feedback.dataset.result;
        feedback.textContent = t.quiz.choose;
        return;
      }
      saveProgress(setAnswer(state.progress, moduleId, index, picked));
      show(picked);
      showScore();
    });
    if (stored !== undefined) show(stored);
    return el("fieldset", { className: "question" }, [el("legend", { text: `${index + 1}. ${question.q}` }), ...radios, check, feedback]);
  });
  showScore();
  return el("section", { className: "quiz", "aria-labelledby": "quiz-title" }, [el("h3", { id: "quiz-title", text: t.quiz.title }), ...items, score]);
}

// --- Views -----------------------------------------------------------------------------------------

function pager(view) {
  const t = T();
  const index = MODULE_IDS.indexOf(view);
  const link = (target, label, cls) => (target ? el("a", { className: `btn ${cls}`, href: viewHref(target), dataset: { view: target } }, [el("span", { className: "pager-label", text: label }), el("span", { className: "pager-title", text: viewTitle(target) })]) : el("span", {}));
  return el("nav", { className: "pager", "aria-label": t.pagerLabel }, [link(MODULE_IDS[index - 1], t.prev, "prev"), link(MODULE_IDS[index + 1] ?? "progress", index === MODULE_IDS.length - 1 ? t.toProgress : t.next, "next")]);
}

function renderModule(view) {
  const t = T();
  const module = CONTENT[state.lang][view];
  const index = MODULE_IDS.indexOf(view);
  const context = {
    t,
    lang: state.lang,
    hash: state.hash,
    num,
    sci: (value) => formatSci(value, state.lang),
    pct: (value) => formatPercent(value, state.lang),
    say,
    errorText,
    reducedMotion,
    setHash,
    onLeave: (fn) => leaveHandlers.push(fn),
  };
  const isDone = () => state.progress.done.includes(view);
  const doneBtn = button("", () => {
    saveProgress(setDone(state.progress, view, !isDone()));
    paintDone();
    say(isDone() ? t.markedDone(module.title) : t.markedNotDone(module.title));
  }, { className: "btn primary", id: "mark-done" });
  const paintDone = () => {
    doneBtn.textContent = isDone() ? `✓ ${t.doneUndo}` : t.markDone;
    doneBtn.setAttribute("aria-pressed", String(isDone()));
  };
  paintDone();
  return [
    el("header", { className: "view-header" }, [
      el("p", { className: "kicker", text: t.moduleOf(index + 1, MODULE_IDS.length) }),
      el("h2", { id: "view-title", tabindex: "-1", text: module.title }),
      el("p", { className: "lead", text: module.lead }),
    ]),
    ...module.blocks.map((block) => renderBlock(block, view, context)),
    el("section", { className: "mistakes", "aria-labelledby": "mistakes-title" }, [el("h3", { id: "mistakes-title", text: t.mistakesTitle }), el("ul", {}, module.mistakes.map((m) => el("li", { text: m })))]),
    quizSection(view),
    el("div", { className: "module-end" }, [doneBtn]),
    pager(view),
  ];
}

function renderGlossary() {
  const t = T();
  const other = UI_LANGS.find((l) => l !== state.lang);
  const list = el("dl", { className: "glossary", id: "glossary-list" });
  const count = el("p", { className: "hint", id: "glossary-count", role: "status", "aria-live": "polite" });
  const paint = () => {
    const found = searchGlossary(state.glossaryQuery, state.lang);
    count.textContent = found.length === 0 ? t.glossary.none : t.glossary.count(found.length);
    fill(list, found.map((entry) => el("div", { className: "term", dataset: { term: entry.id } }, [
      el("dt", {}, [el("span", { text: entry[state.lang].term }), el("span", { className: "other", lang: other, text: entry[other].term })]),
      el("dd", {}, [el("span", { text: `${entry[state.lang].def} ` }), el("a", { href: viewHref(entry.module), dataset: { view: entry.module }, text: t.glossary.seeModule(MODULE_IDS.indexOf(entry.module) + 1, viewTitle(entry.module)) })]),
    ])));
  };
  const input = el("input", { type: "search", id: "glossary-search", maxlength: MAX_GLOSSARY_QUERY, autocomplete: "off", spellcheck: "false", value: state.glossaryQuery });
  input.addEventListener("input", () => {
    state.glossaryQuery = input.value.slice(0, MAX_GLOSSARY_QUERY);
    paint();
  });
  paint();
  return [
    el("header", { className: "view-header" }, [el("h2", { id: "view-title", tabindex: "-1", text: t.views.glossary }), el("p", { className: "lead", text: t.glossary.lead })]),
    el("form", { className: "glossary-search", role: "search", on: { submit: (event) => event.preventDefault() } }, [el("label", { for: "glossary-search", text: t.glossary.searchLabel }), input]),
    count,
    list,
  ];
}

function renderProgress() {
  const t = T();
  const s = summary(state.progress);
  const meter = (id, label, value, max) => el("div", { className: "meter" }, [
    el("label", { for: id, text: label }),
    el("progress", { id, value, max }),
    el("span", { className: "meter-value", text: t.progress.of(value, max) }),
  ]);
  const rows = MODULE_IDS.map((id, i) => {
    const score = quizScore(state.progress, id);
    const done = state.progress.done.includes(id);
    return {
      dataset: { module: id, done: String(done) },
      cells: [{ th: true, node: el("a", { href: viewHref(id), dataset: { view: id }, text: `${i + 1}. ${viewTitle(id)}` }) }, done ? `✓ ${t.progress.done}` : t.progress.notDone, t.progress.quizCell(score.correct, score.total, score.answered)],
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
          saveProgress(emptyProgress());
          renderView();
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
    el("header", { className: "view-header" }, [el("h2", { id: "view-title", tabindex: "-1", text: t.views.progress }), el("p", { className: "lead", text: t.progress.lead })]),
    el("div", { className: "meters" }, [
      meter("meter-modules", t.progress.modules, s.modulesDone, s.modules),
      meter("meter-quiz", t.progress.quiz, s.quizCorrect, s.quizTotal),
      meter("meter-roadmap", t.progress.roadmap, s.roadmapDone, s.roadmap),
    ]),
    el("div", { className: "table-wrap" }, [table({ caption: t.progress.tableCaption, head: [t.progress.colModule, t.progress.colStatus, t.progress.colQuiz], rows, className: "data progress-table" })]),
    el("p", { className: "hint", text: storageWorks ? t.progress.stored : t.storageBlocked }),
    clearBox,
  ];
}

function renderView() {
  stopAllLoops();
  for (const fn of leaveHandlers) fn();
  leaveHandlers = [];
  const view = state.hash.m;
  const content = $("content");
  content.dataset.view = view;
  let nodes;
  if (view === "glossary") nodes = renderGlossary();
  else if (view === "progress") nodes = renderProgress();
  else nodes = renderModule(view);
  fill(content, nodes);
  document.title = `${viewTitle(view)} – ${T().title}`;
}

// --- Static text and wiring ----------------------------------------------------------------------

function renderStatic() {
  const t = T();
  document.documentElement.lang = state.lang;
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t[node.dataset.i18n];
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", t[node.dataset.i18nLabel]);
  for (const btn of document.querySelectorAll("[data-ui-lang]")) btn.setAttribute("aria-pressed", String(btn.dataset.uiLang === state.lang));
  renderNotice();
}

function renderAll() {
  renderStatic();
  renderNav();
  renderView();
}

function onHashChange() {
  const { state: next, invalid } = parseHash(window.location.hash);
  if (!window.location.hash.includes("=")) return; // a plain fragment such as #main
  state.hash = next;
  if (invalid.length > 0) showNotice(["badLink", invalid.join(", ")]);
  renderNav();
  renderView();
}

function init() {
  installVisibilityPause();
  loadProgress();
  const first = parseHash(window.location.hash);
  if (first.invalid.length > 0) showNotice(["badLink", first.invalid.join(", ")]);

  for (const btn of document.querySelectorAll("[data-ui-lang]")) {
    btn.addEventListener("click", () => {
      if (!UI_LANGS.includes(btn.dataset.uiLang) || btn.dataset.uiLang === state.lang) return;
      state.lang = btn.dataset.uiLang;
      write(KEYS.uiLang, state.lang);
      renderAll();
      say(T().langChanged);
    });
  }
  $("notice-close").addEventListener("click", () => {
    state.notice = null;
    renderNotice();
  });
  $("module-select").addEventListener("change", (event) => {
    const view = event.target.value;
    if ([...MODULE_IDS, ...EXTRA_VIEWS].includes(view)) goTo(view);
  });
  // In-page links to a view: switch without a full hash round trip, then move focus to the title.
  document.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest("a[data-view]") : null;
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    goTo(link.dataset.view);
  });
  window.addEventListener("hashchange", onHashChange);

  renderAll();
  document.documentElement.dataset.ready = "true";
}

init();
