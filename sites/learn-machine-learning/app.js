// The page: navigation, language, URL hash, progress and the module views. The maths lives in
// the pure modules; the demos in demos-a.js and demos-b.js. Only the current page is built, and
// it is rebuilt when the page or the language changes. Markup is never built from strings: all
// text goes in through textContent.
import { dataDemo, gdDemo, introDemo, knnDemo, logisticDemo } from "./demos-a.js?v=e2ef7af342";
import { evalDemo, nnDemo, regularisationDemo, treesDemo, unsupervisedDemo } from "./demos-b.js?v=e2ef7af342";
import { EXAMPLES } from "./examples.js?v=e2ef7af342";
import { GLOSSARY, searchGlossary, sortGlossary } from "./glossary.js?v=e2ef7af342";
import { tokenize } from "./highlight.js?v=e2ef7af342";
import { CONTENT, pickUiLang, UI, UI_LANGS } from "./i18n.js?v=e2ef7af342";
import { CHECKLIST, LINKS, MODULES, PAGES, QUIZ, WITH_DEMO, WITH_EXAMPLE } from "./modules.js?v=e2ef7af342";
import { emptyProgress, KEYS, parseProgress, quizScore, serialiseProgress, summarise } from "./storage.js?v=e2ef7af342";
import { button, fill, h, makeFormat, uid } from "./ui.js?v=e2ef7af342";
import { formatHash, MAX_QUERY, parseHash, parseQuery } from "./urlstate.js?v=e2ef7af342";

const DEMOS = { intro: introDemo, data: dataDemo, gd: gdDemo, logistic: logisticDemo, knn: knnDemo, trees: treesDemo, eval: evalDemo, regularisation: regularisationDemo, nn: nnDemo, unsupervised: unsupervisedDemo };
const $ = (id) => document.getElementById(id);

// --- storage (may be blocked; then everything stays in memory) --------------------------------
let storageWorks = true;
function readStored(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    storageWorks = false;
    return null;
  }
}
function writeStored(key, value) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    storageWorks = false;
    return false;
  }
}
function removeStored(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    storageWorks = false;
  }
}

// --- state ------------------------------------------------------------------------------------
const state = {
  lang: "en",
  page: "intro",
  settings: {},
  q: "",
  progress: emptyProgress(),
  notices: [],
};
let cleanup = null;
const reducedMotion = () => (typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)").matches : false);
const ui = () => UI[state.lang];
const content = () => CONTENT[state.lang];
const pageTitle = (id) => (id === "glossary" ? ui().pageGlossary : id === "progress" ? ui().pageProgress : content()[id].nav);

function saveProgress() {
  const ok = writeStored(KEYS.progress, serialiseProgress(state.progress));
  if (!ok) notify("storageBlocked");
  renderNav();
}

/** Shows a notice once per kind; `extra` fills {parts}. */
function notify(kind, extra = {}) {
  const text = fill(ui()[kind], extra);
  state.notices = state.notices.filter((n) => n.kind !== kind);
  state.notices.push({ kind, extra });
  $("notice-text").textContent = state.notices.map((n) => fill(ui()[n.kind], n.extra)).join(" ");
  $("notice").hidden = false;
  return text;
}

function syncHash() {
  const hash = `#${formatHash(state)}`;
  if (window.location.hash !== hash) {
    try {
      window.history.replaceState(null, "", hash);
    } catch {
      // Without history access the link in the address bar is simply not updated.
    }
  }
}

// --- shell ------------------------------------------------------------------------------------
function applyShellText() {
  const t = ui();
  document.documentElement.lang = state.lang;
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t[node.dataset.i18n];
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", t[node.dataset.i18nLabel]);
  for (const node of document.querySelectorAll("[data-ui-lang]")) node.setAttribute("aria-pressed", String(node.dataset.uiLang === state.lang));
  if (state.notices.length) $("notice-text").textContent = state.notices.map((n) => fill(t[n.kind], n.extra)).join(" ");
}

function renderNav() {
  const t = ui();
  const list = $("nav-list");
  const select = $("page-select");
  const items = [];
  const options = [];
  PAGES.forEach((id, index) => {
    const number = index < MODULES.length ? `${index + 1}. ` : "";
    const done = state.progress.done.includes(id);
    const link = h("a", { attrs: { href: `#m=${id}`, "aria-current": id === state.page ? "page" : null, "data-page": id } },
      h("span", { text: `${number}${pageTitle(id)}` }),
      done ? h("span", { class: "nav-done", text: ` ✓ ${t.done}` }) : null);
    items.push(h("li", { class: index === MODULES.length ? "nav-gap" : "" }, link));
    options.push(h("option", { text: `${number}${pageTitle(id)}${done ? ` ✓` : ""}`, attrs: { value: id } }));
  });
  list.replaceChildren(...items);
  select.replaceChildren(...options);
  select.value = state.page;
  const at = PAGES.indexOf(state.page);
  for (const [id, target] of [["prev", PAGES[at - 1]], ["next", PAGES[at + 1]]]) {
    const link = $(`pager-${id}`);
    link.hidden = !target;
    if (target) {
      link.setAttribute("href", `#m=${target}`);
      $(`pager-${id}-name`).textContent = pageTitle(target);
    }
  }
}

// --- building blocks of a module --------------------------------------------------------------
function block([kind, value]) {
  if (kind === "p") return h("p", { text: value });
  if (kind === "f") return h("p", { class: "formula", text: value });
  if (kind === "ul" || kind === "ol") return h(kind, {}, value.map((text) => h("li", { text })));
  return null;
}

function codeBlock(id) {
  const t = ui();
  const example = EXAMPLES.examples[id];
  const code = h("code", { attrs: { lang: "en" } }, tokenize(example.code).map((tok) => (tok.kind === "plain" ? document.createTextNode(tok.text) : h("span", { class: `tok-${tok.kind}`, text: tok.text }))));
  const pre = h("pre", { class: "code", attrs: { tabindex: "0", "aria-label": t.exampleTitle } }, code);
  const status = h("span", { class: "copy-status", attrs: { role: "status" } });
  const copy = button(t.copy, async () => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(example.code);
      ok = true;
    } catch {
      // Fallback for browsers or contexts without the clipboard API: select and copy.
      try {
        const range = document.createRange();
        range.selectNodeContents(code);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
    }
    status.textContent = ok ? t.copied : t.copyFailed;
  }, "btn small");
  copy.dataset.control = "copy";
  const v = EXAMPLES.versions;
  return h("section", { class: "example" },
    h("h3", { text: t.exampleTitle }),
    h("p", { text: content()[id].exampleIntro }),
    h("div", { class: "code-bar" }, copy, status),
    pre,
    h("h4", { text: t.exampleOutput }),
    h("pre", { class: "code output", attrs: { tabindex: "0", "aria-label": t.exampleOutput } }, h("code", { text: example.output, attrs: { lang: "en" } })),
    h("p", { class: "small-print", text: fill(t.exampleVersions, { python: v.python, numpy: v.numpy, sklearn: v["scikit-learn"] }) }));
}

function quizBlock(id) {
  const t = ui();
  const questions = content()[id].quiz;
  const key = QUIZ[id];
  const saved = state.progress.quiz[id] ?? key.map(() => null);
  const root = h("section", { class: "quiz" }, h("h3", { text: t.quizTitle }));
  questions.forEach((question, qi) => {
    const name = uid("quiz");
    const feedback = h("p", { class: "quiz-feedback", attrs: { role: "status", "data-question": qi } });
    const show = (choice) => {
      const right = choice === key[qi][0];
      feedback.textContent = `${right ? t.right : fill(t.wrong, { answer: question.options[key[qi][0]].replace(/\.$/, "") })} ${question.explain}`;
      feedback.className = `quiz-feedback ${right ? "is-right" : "is-wrong"}`;
      feedback.dataset.result = right ? "right" : "wrong";
    };
    const radios = question.options.map((text, oi) => {
      const rid = `${name}-${oi}`;
      const input = h("input", { attrs: { type: "radio", name, id: rid, value: oi } });
      input.checked = saved[qi] === oi;
      return { input, label: h("label", { class: "option", attrs: { for: rid } }, input, h("span", { text })) };
    });
    const check = button(t.check, () => {
      const chosen = radios.findIndex((r) => r.input.checked);
      if (chosen < 0) {
        feedback.textContent = t.chooseFirst;
        feedback.className = "quiz-feedback";
        delete feedback.dataset.result;
        return;
      }
      const answers = [...(state.progress.quiz[id] ?? key.map(() => null))];
      answers[qi] = chosen;
      state.progress.quiz[id] = answers;
      saveProgress();
      show(chosen);
    });
    if (saved[qi] !== null && saved[qi] !== undefined) show(saved[qi]);
    root.append(h("fieldset", { class: "question" }, h("legend", { text: `${fill(t.quizQuestion, { n: qi + 1 })}: ${question.q}` }), radios.map((r) => r.label), h("div", { class: "buttons" }, check), feedback));
  });
  return root;
}

function nextExtras() {
  const c = content().next;
  const boxes = CHECKLIST.map((id) => {
    const cid = `road-${id}`;
    const input = h("input", { attrs: { type: "checkbox", id: cid, "data-item": id } });
    input.checked = state.progress.checklist.includes(id);
    input.addEventListener("change", () => {
      const set = new Set(state.progress.checklist);
      if (input.checked) set.add(id);
      else set.delete(id);
      state.progress.checklist = CHECKLIST.filter((x) => set.has(x));
      saveProgress();
    });
    return h("li", {}, h("label", { class: "option", attrs: { for: cid } }, input, h("span", { text: c.roadmap.items[id] })));
  });
  return [
    h("section", { class: "roadmap" }, h("h3", { text: c.roadmap.title }), h("p", { text: c.roadmap.intro }), h("ul", { class: "checklist" }, boxes)),
    h("section", {}, h("h3", { text: c.projects.title }), h("ul", {}, c.projects.items.map((text) => h("li", { text })))),
    h("section", {}, h("h3", { text: c.links.title }), h("p", { text: c.links.intro }),
      h("ul", { class: "links" }, LINKS.map(({ id, url }) => h("li", {}, h("a", { class: "doc-link", text: c.links.items[id].name, attrs: { href: url, rel: "noopener noreferrer" } }), h("span", { text: ` – ${c.links.items[id].note}` }))))),
  ];
}

function renderModule(root, id) {
  const t = ui();
  const c = content()[id];
  const index = MODULES.indexOf(id);
  root.append(
    h("p", { class: "kicker", text: fill(t.moduleOf, { n: index + 1, total: MODULES.length }) }),
    h("h2", { text: c.title, attrs: { id: "page-title", tabindex: "-1" } }),
    h("p", { class: "lead", text: c.lead }),
    ...c.sections.map((section) => h("section", {}, h("h3", { text: section.h }), section.b.map(block))),
  );
  if (WITH_DEMO.includes(id)) {
    const host = h("div", { class: "demo-body" });
    root.append(h("section", { class: "demo", attrs: { "data-demo": id } }, h("h3", { text: c.demo.title }), h("p", { text: c.demo.intro }), host));
    const ctx = {
      root: host,
      t: c.demo,
      ui: t,
      fmt: makeFormat(state.lang),
      settings: { ...state.settings },
      reducedMotion,
      setSetting(key, value) {
        if (value === null) delete state.settings[key];
        else state.settings[key] = value;
        syncHash();
      },
    };
    cleanup = DEMOS[id](ctx);
  }
  if (id === "next") root.append(...nextExtras());
  if (WITH_EXAMPLE.includes(id)) root.append(codeBlock(id));
  root.append(h("section", { class: "mistakes" }, h("h3", { text: t.mistakesTitle }), h("ul", {}, c.mistakes.map((text) => h("li", { text })))));
  root.append(quizBlock(id));
  const done = () => state.progress.done.includes(id);
  const mark = button(done() ? t.undoDone : t.markDone, () => {
    const set = new Set(state.progress.done);
    if (done()) set.delete(id);
    else set.add(id);
    state.progress.done = MODULES.filter((x) => set.has(x));
    saveProgress();
    mark.textContent = done() ? t.undoDone : t.markDone;
    mark.setAttribute("aria-pressed", String(done()));
  }, "btn primary");
  mark.setAttribute("aria-pressed", String(done()));
  mark.dataset.control = "done";
  root.append(h("div", { class: "done-row" }, mark));
}

function renderGlossary(root) {
  const t = ui().glossary;
  const other = state.lang === "sv" ? "en" : "sv";
  const all = sortGlossary(GLOSSARY, state.lang);
  const id = "glossary-search";
  const input = h("input", { attrs: { type: "search", id, maxlength: MAX_QUERY, autocomplete: "off", spellcheck: "false", value: state.q } });
  const count = h("p", { class: "small-print", attrs: { role: "status", id: "glossary-count" } });
  const list = h("dl", { class: "glossary", attrs: { id: "glossary-list" } });
  const draw = () => {
    const query = parseQuery(input.value) ?? "";
    const found = searchGlossary(all, query);
    list.replaceChildren(...found.flatMap((entry) => [
      h("dt", { attrs: { "data-term": entry.id } }, h("span", { class: "term", text: entry[state.lang][0] }), h("span", { class: "term-other", text: ` · ${t.other}: `, attrs: {} }), h("span", { class: "term-other", text: entry[other][0], attrs: { lang: other } })),
      h("dd", { text: entry[state.lang][1] }),
    ]));
    count.textContent = found.length ? fill(t.count, { n: found.length, total: all.length }) : t.none;
    state.q = query;
    syncHash();
  };
  input.addEventListener("input", draw);
  root.append(
    h("h2", { text: t.title, attrs: { id: "page-title", tabindex: "-1" } }),
    h("p", { text: fill(t.intro, { total: all.length }) }),
    h("div", { class: "field search-field", attrs: { role: "search" } }, h("label", { text: t.search, attrs: { for: id } }), input),
    count,
    list,
  );
  draw();
}

function renderProgress(root) {
  const t = ui().progress;
  const sum = summarise(state.progress);
  const status = h("p", { class: "demo-status", attrs: { role: "status", id: "progress-status" } });
  const barId = "progress-bar";
  const confirmBox = h("div", { class: "confirm", attrs: { hidden: true, role: "group", "aria-label": t.clear } });
  const clear = button(t.clear, () => {
    confirmBox.hidden = false;
    confirmBox.querySelector("button").focus();
  }, "btn danger");
  clear.dataset.control = "clear";
  const yes = button(t.confirmYes, () => {
    state.progress = emptyProgress();
    removeStored(KEYS.progress);
    saveProgress();
    render();
    const line = $("progress-status");
    if (line) line.textContent = t.cleared;
    $("page-title")?.focus();
  }, "btn danger");
  yes.dataset.control = "clear-yes";
  const no = button(t.confirmNo, () => {
    confirmBox.hidden = true;
    clear.focus();
  });
  no.dataset.control = "clear-no";
  confirmBox.append(h("p", { text: t.confirm }), h("div", { class: "buttons" }, no, yes));
  const rows = MODULES.map((id, i) => {
    const score = quizScore(state.progress, id);
    const done = state.progress.done.includes(id);
    return h("tr", { attrs: { "data-module": id } },
      h("th", { attrs: { scope: "row" } }, h("a", { text: `${i + 1}. ${content()[id].nav}`, attrs: { href: `#m=${id}` } })),
      h("td", { text: done ? `✓ ${t.statusDone}` : t.statusOpen, class: done ? "is-done" : "" }),
      h("td", { text: fill(t.quizCell, { right: score.right, total: score.total }) }));
  });
  root.append(
    h("h2", { text: t.title, attrs: { id: "page-title", tabindex: "-1" } }),
    h("p", { text: t.intro }),
    h("div", { class: "progress-bar" }, h("label", { text: t.barLabel, attrs: { for: barId } }), h("progress", { attrs: { id: barId, max: sum.modules, value: sum.done } })),
    h("ul", { class: "progress-summary" },
      h("li", { text: fill(t.modules, { done: sum.done, total: sum.modules }), attrs: { "data-sum": "modules" } }),
      h("li", { text: fill(t.quiz, { right: sum.right, total: sum.total }), attrs: { "data-sum": "quiz" } }),
      h("li", { text: fill(t.checklist, { done: sum.checklist, total: sum.checklistTotal }), attrs: { "data-sum": "checklist" } })),
    h("div", { class: "table-scroll tall", attrs: { tabindex: "0", role: "region", "aria-label": t.title } },
      h("table", { class: "progress-table" }, h("thead", {}, h("tr", {}, [t.colModule, t.colStatus, t.colQuiz].map((text) => h("th", { text, attrs: { scope: "col" } })))), h("tbody", {}, rows))),
    status,
    h("div", { class: "done-row" }, clear),
    confirmBox,
  );
}

// --- render -----------------------------------------------------------------------------------
function render({ focus = false } = {}) {
  if (cleanup) {
    try {
      cleanup();
    } finally {
      cleanup = null;
    }
  }
  applyShellText();
  renderNav();
  const root = $("content");
  const fresh = h("article", { attrs: { id: "content", "data-page": state.page } });
  if (state.page === "glossary") renderGlossary(fresh);
  else if (state.page === "progress") renderProgress(fresh);
  else renderModule(fresh, state.page);
  root.replaceWith(fresh);
  // Charts measure their container, so they are drawn again now that they are in the page.
  document.title = `${pageTitle(state.page)} – ${ui().title}`;
  document.documentElement.dataset.page = state.page;
  if (focus) {
    window.scrollTo(0, 0);
    $("page-title")?.focus({ preventScroll: true });
  }
}

function applyHash({ focus = false } = {}) {
  const { state: parsed, ignored } = parseHash(window.location.hash);
  const samePage = parsed.page === state.page;
  state.page = parsed.page;
  state.settings = parsed.settings;
  state.q = parsed.q;
  state.notices = state.notices.filter((n) => n.kind !== "hashIgnored");
  if (ignored.length) notify("hashIgnored", { parts: ignored.join(", ") });
  else if (!state.notices.length) $("notice").hidden = true;
  render({ focus: focus && !samePage });
  syncHash();
}

function start() {
  const storedLang = readStored(KEYS.lang);
  state.lang = pickUiLang(storedLang, navigator.languages ?? [navigator.language]);
  const raw = readStored(KEYS.progress);
  const parsed = parseProgress(raw);
  state.progress = parsed.progress;
  if (parsed.status === "corrupt") {
    // Keep the unreadable text once, so that nothing the visitor had is silently destroyed.
    if (readStored(KEYS.backup) === null && typeof raw === "string") writeStored(KEYS.backup, raw.slice(0, 20000));
    removeStored(KEYS.progress);
    notify("storageCorrupt");
  }
  if (!storageWorks) notify("storageBlocked");

  for (const node of document.querySelectorAll("[data-ui-lang]")) {
    node.addEventListener("click", () => {
      const lang = node.dataset.uiLang;
      if (!UI_LANGS.includes(lang) || lang === state.lang) return;
      state.lang = lang;
      if (!writeStored(KEYS.lang, lang)) notify("storageBlocked");
      render();
    });
  }
  $("notice-close").addEventListener("click", () => {
    state.notices = [];
    $("notice").hidden = true;
  });
  $("page-select").addEventListener("change", (event) => {
    const id = event.target.value;
    if (PAGES.includes(id)) window.location.hash = `#m=${id}`;
  });
  window.addEventListener("hashchange", () => applyHash({ focus: true }));
  applyHash();
  document.documentElement.dataset.ready = "true";
}

start();
