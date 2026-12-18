// The page: navigation, language, progress and the rendering of every view. All text comes from
// text-*.js and content-*.js; all maths from the pure modules. Nothing here builds HTML from
// strings, and nothing runs on a timer: the page only works when the visitor does something (a
// redraw after a resize waits for the next animation frame, which never comes in a hidden tab).
import { button, dataTable, h, inline } from "./charts.js?v=ccb688fcc4";
import { buildAxisDemo } from "./demo-axis.js?v=ccb688fcc4";
import { buildCltDemo } from "./demo-clt.js?v=ccb688fcc4";
import { buildKmeansDemo } from "./demo-kmeans.js?v=ccb688fcc4";
import { buildOverfitDemo } from "./demo-overfit.js?v=ccb688fcc4";
import { buildRegressionDemo } from "./demo-regression.js?v=ccb688fcc4";
import { buildStatsDemo } from "./demo-stats.js?v=ccb688fcc4";
import { buildThresholdDemo } from "./demo-threshold.js?v=ccb688fcc4";
import { EXAMPLES, VERIFIED } from "./examples.js?v=ccb688fcc4";
import { MAX_GLOSSARY_QUERY, searchGlossary } from "./glossary.js?v=ccb688fcc4";
import { CONTENT, UI, formatNumber, pickUiLang } from "./i18n.js?v=ccb688fcc4";
import { LINKS, MODULES, MODULE_IDS, ROADMAP_IDS, VIEW_IDS, getModule } from "./modules.js?v=ccb688fcc4";
import { KEYS, emptyProgress, parseProgress, serialiseProgress, summarise, summariseModule, toggle } from "./storage.js?v=ccb688fcc4";
import { tokenize } from "./tokenizer.js?v=ccb688fcc4";
import { defaultState, formatHash, parseHash } from "./urlstate.js?v=ccb688fcc4";

const DEMOS = { stats: buildStatsDemo, axis: buildAxisDemo, clt: buildCltDemo, regression: buildRegressionDemo, overfit: buildOverfitDemo, threshold: buildThresholdDemo, kmeans: buildKmeansDemo };
const EXAMPLE_BY_ID = new Map(EXAMPLES.map((e) => [e.id, e]));

const $ = (selector) => document.querySelector(selector);
const content = $("#content");
const statusLine = $("#status");

const app = {
  state: defaultState(),
  lang: "en",
  progress: emptyProgress(),
  storageBlocked: false,
  models: {},
  redraws: [],
  notices: [],
  glossaryQuery: "",
};
const T = () => UI[app.lang];
const C = () => CONTENT[app.lang];

// --- Storage (always wrapped: it may be blocked, full or hold anything) ---------------------------

function read(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    app.storageBlocked = true;
    return null;
  }
}

function write(key, value) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    app.storageBlocked = true;
    return false;
  }
}

function remove(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    app.storageBlocked = true;
  }
}

function loadProgress() {
  const raw = read(KEYS.progress);
  const parsed = parseProgress(raw);
  app.progress = parsed.progress;
  if (parsed.status === "corrupt") {
    // Keep the unreadable data once, under its own key, instead of silently overwriting it.
    if (read(KEYS.backup) === null) write(KEYS.backup, String(raw).slice(0, 20_000));
    write(KEYS.progress, serialiseProgress(app.progress));
    app.notices.push("corrupt");
  }
}

function saveProgress() {
  const ok = write(KEYS.progress, serialiseProgress(app.progress));
  if (!ok && !app.notices.includes("blocked")) {
    app.notices.push("blocked");
    showNotices();
  }
}

// --- Small helpers ----------------------------------------------------------------------------------

function say(text) {
  statusLine.textContent = "";
  statusLine.textContent = text;
}

const fmt = (value, decimals = 2) => formatNumber(value, app.lang, decimals);
const viewTitle = (id) => (MODULE_IDS.includes(id) ? C()[id].title : id === "glossary" ? T().glossaryTitle : T().progressTitle);
const linkTo = (id) => formatHash({ ...defaultState(), m: id });

function showNotices(invalid = []) {
  const t = T();
  const lines = [];
  if (invalid.length) lines.push(t.noticeInvalid(invalid));
  if (app.notices.includes("corrupt")) lines.push(t.noticeCorrupt);
  if (app.notices.includes("blocked") || app.storageBlocked) lines.push(t.noticeBlocked);
  const box = $("#notice");
  $("#notice-text").replaceChildren(...lines.map((line) => h("p", { text: line })));
  box.hidden = lines.length === 0;
}

function blocks(list) {
  return list.map((block) => {
    if (block.p) return h("p", {}, inline(block.p));
    if (block.h) return h("h3", { text: block.h });
    if (block.ul) return h("ul", {}, block.ul.map((item) => h("li", {}, inline(item))));
    if (block.ol) return h("ol", {}, block.ol.map((item) => h("li", {}, inline(item))));
    if (block.f) return h("p", { class: "formula", text: block.f });
    if (block.note) return h("p", { class: "note" }, inline(block.note));
    if (block.table) return dataTable(block.table);
    return null;
  });
}

// --- Code examples ----------------------------------------------------------------------------------

function highlighted(code, lang) {
  const node = h("code", {});
  for (const token of tokenize(code, lang)) {
    node.append(token.kind === "plain" ? document.createTextNode(token.text) : h("span", { class: `tok-${token.kind}`, text: token.text }));
  }
  return node;
}

async function copyCode(example, pre) {
  const t = T();
  try {
    if (!navigator.clipboard?.writeText) throw new Error("no clipboard");
    await navigator.clipboard.writeText(example.code);
    say(t.copied(example.file));
  } catch {
    // Fallback: select the code so that the visitor can copy it with the keyboard.
    const range = document.createRange();
    range.selectNodeContents(pre);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    pre.focus({ preventScroll: true });
    say(t.copyFallback);
  }
}

function codeFigure(example, text) {
  const t = T();
  const pre = h("pre", { class: "code", tabIndex: 0, attrs: { role: "region", "aria-label": t.codeLabel(example.file) } }, [highlighted(example.code, example.lang)]);
  const copy = button(t.copy, () => copyCode(example, pre), "btn small copy");
  copy.setAttribute("aria-label", t.copyLabel(example.file));
  const v = VERIFIED.versions;
  const tools = example.lang === "sql" ? `SQLite ${v.SQLite}` : Object.entries(v).filter(([name]) => name !== "SQLite").map(([name, version]) => `${name} ${version}`).join(", ");
  return h("section", { class: "example", dataset: { example: example.id } }, [
    h("h4", { text: text.title }),
    h("p", {}, inline(text.lead)),
    h("figure", { class: "code-figure" }, [
      h("div", { class: "code-head" }, [h("span", { class: "file", text: example.file }), copy]),
      pre,
      h("figcaption", { class: "output" }, [
        h("p", { class: "output-label", text: example.lang === "sql" ? t.resultLabel : t.outputLabel }),
        h("pre", { class: "out", tabIndex: 0, text: example.output, attrs: { role: "region", "aria-label": t.outputOf(example.file) } }),
        h("p", { class: example.ran ? "verify ok" : "verify no", text: example.ran ? t.verified(VERIFIED.date, tools) : t.notRun }),
      ]),
    ]),
  ]);
}

// --- Quiz and progress ------------------------------------------------------------------------------

function quizQuestion(mod, index) {
  const t = T();
  const q = C()[mod.id].quiz[index];
  const id = `${mod.id}.${index}`;
  const answer = mod.answers[index][0];
  const feedback = h("p", { class: "feedback", id: `fb-${mod.id}-${index}`, attrs: { role: "status" } });
  const radios = q.options.map((option, i) => {
    const input = h("input", { type: "radio", name: `q-${id}`, id: `q-${mod.id}-${index}-${i}`, value: String(i), checked: app.progress.quiz[id] === i });
    return h("label", { class: "choice", htmlFor: input.id }, [input, h("span", { text: option })]);
  });
  const show = (choice) => {
    const right = choice === answer;
    feedback.className = `feedback ${right ? "right" : "wrong"}`;
    feedback.replaceChildren(h("strong", { text: right ? t.quizRight : t.quizWrong(q.options[answer]) }), ` ${q.explain}`);
  };
  if (Object.hasOwn(app.progress.quiz, id)) show(app.progress.quiz[id]);
  const form = h("form", { class: "question", dataset: { question: id }, noValidate: true }, [
    h("fieldset", {}, [h("legend", { text: `${index + 1}. ${q.q}` }), ...radios]),
    h("button", { type: "submit", class: "btn", text: t.quizCheck }),
    feedback,
  ]);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const picked = form.querySelector("input:checked");
    if (!picked) {
      feedback.className = "feedback none";
      feedback.textContent = t.quizChoose;
      return;
    }
    const choice = Number(picked.value);
    app.progress.quiz[id] = choice;
    saveProgress();
    show(choice);
    renderNav();
  });
  return form;
}

function doneToggle(mod) {
  const t = T();
  const input = h("input", { type: "checkbox", id: "module-done", checked: app.progress.done.includes(mod.id) });
  input.addEventListener("change", () => {
    app.progress.done = toggle(app.progress.done, mod.id, input.checked);
    saveProgress();
    renderNav();
    say(input.checked ? t.doneSaid(C()[mod.id].title) : t.undoneSaid(C()[mod.id].title));
  });
  return h("p", { class: "done-row" }, [h("label", { class: "choice", htmlFor: "module-done" }, [input, h("span", { text: t.markDone })])]);
}

function roadmap(text) {
  const t = T();
  const count = h("p", { class: "hint", id: "roadmap-count", attrs: { role: "status" } });
  const update = () => {
    count.textContent = t.roadmapCount(app.progress.roadmap.length, ROADMAP_IDS.length);
  };
  update();
  const items = ROADMAP_IDS.map((id) => {
    const input = h("input", { type: "checkbox", id: `road-${id}`, checked: app.progress.roadmap.includes(id) });
    input.addEventListener("change", () => {
      app.progress.roadmap = toggle(app.progress.roadmap, id, input.checked);
      saveProgress();
      update();
    });
    return h("li", {}, [h("label", { class: "choice", htmlFor: input.id }, [input, h("span", {}, [h("strong", { text: text.roadmap[id].title }), ` ${text.roadmap[id].text}`])])]);
  });
  return h("section", { class: "roadmap", id: "roadmap" }, [
    h("h3", { text: text.roadmapTitle }),
    h("ul", { class: "checklist" }, items),
    count,
    h("h3", { text: text.projectsTitle }),
    h("ul", {}, text.projects.map((p) => h("li", { text: p }))),
    h("h3", { text: text.linksTitle }),
    h("p", { text: text.linksLead }),
    h("ul", { class: "links" }, LINKS.map((link) => h("li", {}, [h("a", { href: link.url, rel: "noopener", text: text.links[link.id] }), h("span", { class: "host", text: ` ${new URL(link.url).hostname}` })]))),
  ]);
}

// --- Views --------------------------------------------------------------------------------------------

function pager(id) {
  const t = T();
  const index = VIEW_IDS.indexOf(id);
  const link = (target, cls, label) => (target ? h("a", { class: `pager ${cls}`, href: linkTo(target) }, [h("span", { class: "pager-label", text: label }), h("span", { text: viewTitle(target) })]) : h("span", {}));
  return h("nav", { class: "pagers", attrs: { "aria-label": t.pagerLabel } }, [link(VIEW_IDS[index - 1], "prev", t.previous), link(VIEW_IDS[index + 1], "next", t.next)]);
}

function moduleView(mod) {
  const t = T();
  const text = C()[mod.id];
  const index = MODULE_IDS.indexOf(mod.id);
  const parts = [
    h("p", { class: "kicker", text: t.moduleOf(index + 1, MODULE_IDS.length) }),
    h("h2", { id: "view-title", tabIndex: -1, text: text.title }),
    h("p", { class: "lead", text: text.lead }),
    h("section", { class: "explain" }, blocks(text.explain)),
    h("section", { class: "worked" }, [h("h3", { text: t.workedExample }), ...blocks(text.example)]),
  ];
  let demo = null;
  if (mod.demo) {
    const ctx = {
      t,
      lang: app.lang,
      fmt,
      state: app.state,
      say,
      set(patch) {
        Object.assign(app.state, patch);
        window.history.replaceState(null, "", formatHash(app.state));
      },
      model(key, init) {
        app.models[key] ??= init();
        return app.models[key];
      },
    };
    demo = DEMOS[mod.demo](ctx);
    parts.push(h("section", { class: "try", attrs: { "aria-labelledby": "try-title" } }, [h("h3", { id: "try-title", text: t.tryIt }), h("p", { text: t.demoLead[mod.demo] }), demo.node]));
  }
  if (mod.id === "next") parts.push(roadmap(text));
  parts.push(h("section", { class: "examples" }, [h("h3", { text: t.codeExamples(mod.examples.length) }), ...mod.examples.map((id, i) => codeFigure(EXAMPLE_BY_ID.get(id), text.code[i]))]));
  parts.push(h("section", { class: "mistakes" }, [h("h3", { text: t.mistakes }), h("ul", {}, text.mistakes.map((m) => h("li", {}, inline(m))))]));
  parts.push(h("section", { class: "quiz", id: "quiz" }, [h("h3", { text: t.quizTitle }), h("p", { class: "hint", text: t.quizHint }), ...text.quiz.map((_, i) => quizQuestion(mod, i))]));
  parts.push(doneToggle(mod), pager(mod.id));
  return { node: h("article", { class: "view module", dataset: { view: mod.id } }, parts), draw: demo?.draw ?? null };
}

function glossaryView() {
  const t = T();
  const list = h("dl", { class: "glossary", id: "glossary-list" });
  const count = h("p", { class: "hint", id: "glossary-count", attrs: { role: "status" } });
  const input = h("input", { type: "search", id: "glossary-search", value: app.glossaryQuery, maxLength: MAX_GLOSSARY_QUERY, autocomplete: "off", spellcheck: false, attrs: { "aria-describedby": "glossary-count" } });
  const other = app.lang === "sv" ? "en" : "sv";
  const fill = () => {
    const found = searchGlossary(app.glossaryQuery, app.lang);
    list.replaceChildren(
      ...found.map((entry) =>
        h("div", { class: "term", dataset: { term: entry.id } }, [h("dt", {}, [h("span", { text: entry[app.lang].term }), h("span", { class: "other", lang: other, text: ` ${entry[other].term}` })]), h("dd", { text: entry[app.lang].def })]),
      ),
    );
    count.textContent = app.glossaryQuery.trim() ? t.glossaryFound(found.length, app.glossaryQuery.trim()) : t.glossaryAll(found.length);
  };
  input.addEventListener("input", () => {
    app.glossaryQuery = input.value.slice(0, MAX_GLOSSARY_QUERY);
    fill();
  });
  fill();
  const node = h("article", { class: "view", dataset: { view: "glossary" } }, [
    h("h2", { id: "view-title", tabIndex: -1, text: t.glossaryTitle }),
    h("p", { class: "lead", text: t.glossaryLead }),
    h("div", { class: "field wide" }, [h("label", { htmlFor: "glossary-search", text: t.glossarySearch }), input]),
    count,
    list,
    pager("glossary"),
  ]);
  return { node, draw: null };
}

function progressView() {
  const t = T();
  const total = summarise(app.progress);
  const rows = MODULES.map((mod, i) => {
    const sum = summariseModule(app.progress, mod.id);
    return [h("a", { href: linkTo(mod.id), text: `${i + 1}. ${C()[mod.id].title}` }), sum.done ? t.progressDone : t.progressNotDone, t.progressQuiz(sum.correct, sum.questions, sum.answered)];
  });
  const table = h("div", { class: "table-scroll", tabIndex: 0, attrs: { role: "region", "aria-label": t.progressTable } }, [
    h("table", { class: "data-table progress-table" }, [
      h("caption", { text: t.progressTable }),
      h("thead", {}, [h("tr", {}, [t.progressModule, t.progressStatus, t.progressAnswers].map((text) => h("th", { text, attrs: { scope: "col" } })))]),
      h("tbody", {}, rows.map(([link, status, quiz], i) => h("tr", { dataset: { module: MODULES[i].id } }, [h("th", { attrs: { scope: "row" } }, [link]), h("td", { text: status }), h("td", { text: quiz })]))),
    ]),
  ]);
  const confirmBox = h("div", { class: "confirm", id: "clear-confirm", hidden: true, attrs: { role: "group", "aria-labelledby": "clear-question" } });
  const clear = button(t.clearProgress, () => {
    confirmBox.hidden = false;
    clear.setAttribute("aria-expanded", "true");
    cancel.focus();
  });
  clear.id = "clear-progress";
  clear.setAttribute("aria-expanded", "false");
  clear.setAttribute("aria-controls", "clear-confirm");
  const cancel = button(t.clearNo, () => {
    confirmBox.hidden = true;
    clear.setAttribute("aria-expanded", "false");
    clear.focus();
  });
  cancel.id = "clear-no";
  const yes = button(
    t.clearYes,
    () => {
      app.progress = emptyProgress();
      remove(KEYS.progress);
      render();
      $("#clear-progress")?.focus();
      say(t.cleared);
    },
    "btn danger",
  );
  yes.id = "clear-yes";
  confirmBox.append(h("p", { id: "clear-question", text: t.clearQuestion }), h("div", { class: "field" }, [cancel, yes]));
  const node = h("article", { class: "view", dataset: { view: "progress" } }, [
    h("h2", { id: "view-title", tabIndex: -1, text: t.progressTitle }),
    h("p", { class: "lead", text: t.progressLead }),
    h("dl", { class: "measures" }, [
      h("div", {}, [h("dt", { text: t.progressModules }), h("dd", { text: t.outOf(total.modulesDone, total.modulesTotal), dataset: { out: "modules" } })]),
      h("div", {}, [h("dt", { text: t.progressCorrect }), h("dd", { text: t.outOf(total.correct, total.questions), dataset: { out: "correct" } })]),
      h("div", {}, [h("dt", { text: t.progressAnswered }), h("dd", { text: t.outOf(total.answered, total.questions), dataset: { out: "answered" } })]),
      h("div", {}, [h("dt", { text: t.progressRoadmap }), h("dd", { text: t.outOf(total.roadmapDone, total.roadmapTotal), dataset: { out: "roadmap" } })]),
    ]),
    table,
    h("p", { class: "hint", text: app.storageBlocked ? t.noticeBlocked : t.progressStored }),
    h("p", {}, [clear]),
    confirmBox,
    pager("progress"),
  ]);
  return { node, draw: null };
}

// --- Navigation and rendering -----------------------------------------------------------------------

function renderNav() {
  const t = T();
  const current = app.state.m;
  const label = (id, i) => (MODULE_IDS.includes(id) ? `${i + 1}. ${viewTitle(id)}` : viewTitle(id));
  $("#nav-list").replaceChildren(
    ...VIEW_IDS.map((id, i) => {
      const done = app.progress.done.includes(id);
      const link = h("a", { href: linkTo(id), dataset: { view: id } }, [h("span", { text: label(id, i) }), done ? h("span", { class: "done-mark", text: " ✓", attrs: { "aria-hidden": "true" } }) : null, done ? h("span", { class: "sr-only", text: ` (${t.progressDone})` }) : null]);
      if (id === current) link.setAttribute("aria-current", "page");
      return h("li", { class: MODULE_IDS.includes(id) ? "" : "extra" }, [link]);
    }),
  );
  const select = $("#nav-select");
  select.replaceChildren(...VIEW_IDS.map((id, i) => h("option", { value: id, text: label(id, i) + (app.progress.done.includes(id) ? " ✓" : "") })));
  select.value = current;
}

function render({ focus = false } = {}) {
  const id = app.state.m;
  const mod = getModule(id);
  const view = mod ? moduleView(mod) : id === "glossary" ? glossaryView() : progressView();
  app.redraws = [];
  content.replaceChildren(view.node);
  if (view.draw) {
    view.draw();
    app.redraws.push(view.draw);
  }
  renderNav();
  document.title = `${viewTitle(id)} – ${T().title}`;
  if (focus) $("#view-title").focus();
}

function applyStaticText() {
  const t = T();
  document.documentElement.lang = app.lang;
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t[node.dataset.i18n];
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", t[node.dataset.i18nLabel]);
  for (const node of document.querySelectorAll("[data-ui-lang]")) node.setAttribute("aria-pressed", String(node.dataset.uiLang === app.lang));
}

function readHash({ focus = false } = {}) {
  const parsed = parseHash(window.location.hash);
  app.state = parsed.state;
  showNotices(parsed.invalid);
  render({ focus });
  if (focus) window.scrollTo(0, 0);
}

function start() {
  app.lang = pickUiLang(read(KEYS.lang), navigator.languages);
  loadProgress();
  applyStaticText();
  readHash();

  window.addEventListener("hashchange", () => {
    // "#main" and other plain fragments are ordinary in-page links, not state.
    if (window.location.hash && !window.location.hash.includes("=")) return;
    readHash({ focus: true });
  });
  $("#nav-select").addEventListener("change", (event) => {
    window.location.hash = linkTo(event.target.value);
  });
  for (const node of document.querySelectorAll("[data-ui-lang]")) {
    node.addEventListener("click", () => {
      if (app.lang === node.dataset.uiLang) return;
      app.lang = node.dataset.uiLang;
      write(KEYS.lang, app.lang);
      applyStaticText();
      showNotices();
      render();
      say(T().langChanged);
    });
  }
  $("#notice-close").addEventListener("click", () => {
    app.notices = [];
    $("#notice").hidden = true;
  });

  // Charts are drawn in real pixels: redraw them when the width of the content changes.
  if (typeof ResizeObserver === "function") {
    let width = content.clientWidth;
    let waiting = false;
    new ResizeObserver(() => {
      if (content.clientWidth === width || waiting) return;
      waiting = true;
      window.requestAnimationFrame(() => {
        waiting = false;
        width = content.clientWidth;
        for (const draw of app.redraws) draw();
      });
    }).observe(content);
  }
  // Printing uses another width; draw for it, and again afterwards.
  window.addEventListener("beforeprint", () => app.redraws.forEach((draw) => draw()));
  window.addEventListener("afterprint", () => app.redraws.forEach((draw) => draw()));

  document.documentElement.dataset.ready = "true";
}

start();
