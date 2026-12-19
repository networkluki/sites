// The page: language, navigation, quiz progress and the rendering of every section. All words
// come from text-*.js and content-*.js; all maths from the pure modules. Nothing here builds HTML
// from strings. The only thing that runs on its own is the expansion animation, after the visitor
// starts it (see anim.js); everything else happens in response to input.
import { installPauses, stopAllLoops } from "./anim.js?v=e6bed3822c";
import { buildBlackbodyDemo } from "./demo-blackbody.js?v=e6bed3822c";
import { buildExpansionDemo, buildRedshiftDemo } from "./demo-expansion.js?v=e6bed3822c";
import { buildLcdmDemo } from "./demo-lcdm.js?v=e6bed3822c";
import { buildTimelineDemo } from "./demo-timeline.js?v=e6bed3822c";
import { blocks, button, h, tidy } from "./dom.js?v=e6bed3822c";
import { cmbFigure, compositionChart, elementsFigure, knowledgeTable, whatFigure } from "./figures.js?v=e6bed3822c";
import { MAX_GLOSSARY_QUERY, searchGlossary } from "./glossary.js?v=e6bed3822c";
import { CONTENT, UI, pickUiLang } from "./i18n.js?v=e6bed3822c";
import { SOURCES, getSource, isSafeUrl } from "./sources.js?v=e6bed3822c";
import { KEYS, emptyProgress, parseProgress, serialiseProgress, summarise } from "./storage.js?v=e6bed3822c";
import { COMPOSITION_SOURCES, MILESTONES, MYTH_IDS, NAV_IDS, OPEN_IDS, SECTIONS, SECTION_IDS } from "./story.js?v=e6bed3822c";
import { PARAMS, defaultState, formatHash, parseHash, plainTarget } from "./urlstate.js?v=e6bed3822c";

// Which chapter each demo belongs to (the chapter whose settings in the address it reads).
const DEMO_SECTION = { timeline: "timeline", expansion: "expansion", redshift: "expansion", blackbody: "evidence", lcdm: "age" };

const $ = (selector) => document.querySelector(selector);
const content = $("#content");
const statusLine = $("#status");

const app = {
  state: defaultState(),
  lang: "en",
  progress: emptyProgress(),
  storageBlocked: false,
  models: {},
  demos: {},
  redraws: [],
  notices: [],
  invalid: [],
  glossaryQuery: "",
  openMyths: new Set(),
  drawing: false,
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
  const raw = read(KEYS.quiz);
  const parsed = parseProgress(raw);
  app.progress = parsed.progress;
  if (parsed.status === "corrupt") {
    // Keep the unreadable data once, under its own key, instead of silently overwriting it.
    if (read(KEYS.backup) === null) write(KEYS.backup, String(raw).slice(0, 5000));
    write(KEYS.quiz, serialiseProgress(app.progress));
    app.notices.push("corrupt");
  }
}

function saveProgress() {
  const ok = write(KEYS.quiz, serialiseProgress(app.progress));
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

const navTitle = (id) => (SECTION_IDS.includes(id) ? C().sections[id].nav : T().extraNav[id]);
const linkTo = (id) => formatHash({ ...defaultState(), s: id });

function showNotices() {
  const t = T();
  const lines = [];
  if (app.invalid.length) lines.push(t.noticeInvalid(app.invalid));
  if (app.notices.includes("corrupt")) lines.push(t.noticeCorrupt);
  if (app.notices.includes("blocked") || app.storageBlocked) lines.push(t.noticeBlocked);
  $("#notice-text").replaceChildren(...lines.map((line) => h("p", { text: line })));
  $("#notice").hidden = lines.length === 0;
}

/** "Sources: …" under a figure: links to the entries of the source list further down the page. */
function sourceLine(ids) {
  const t = T();
  const known = ids.map(getSource).filter(Boolean);
  const links = known.flatMap((source, i) => [i ? ", " : "", h("a", { href: `#src-${source.id}`, text: source.short, dataset: { source: source.id } })]);
  return h("p", { class: "sources-line" }, [h("span", { text: `${known.length === 1 ? t.source : t.sourcesLabel}: ` }), ...links]);
}

function demoContext(section) {
  return {
    t: T(),
    c: C(),
    lang: app.lang,
    state: app.state,
    say,
    sourceLine,
    /** Changes settings of a section's demo and writes them to the address bar (no navigation). */
    set(owner, patch) {
      Object.assign(app.state, patch);
      // While the page itself is drawing (first load, resize, a link being applied) the address
      // stays as it is: only something the visitor does is written to it.
      if (app.drawing) return;
      app.state.s = owner;
      window.history.replaceState(null, "", formatHash(app.state));
    },
    model(key, init) {
      app.models[key] ??= init();
      return app.models[key];
    },
    section,
  };
}

/** Runs the page's own drawing work; demos do not touch the address bar meanwhile. */
function quietly(work) {
  const before = app.drawing;
  app.drawing = true;
  try {
    work();
  } finally {
    app.drawing = before;
  }
}

const redrawAll = () => quietly(() => app.redraws.forEach((draw) => draw()));

function mount(key, demo) {
  app.demos[key] = demo;
  if (demo.draw) app.redraws.push(demo.draw);
  return demo.node;
}

// --- Quiz -------------------------------------------------------------------------------------------

function quizQuestion(section, index) {
  const t = T();
  const q = C().sections[section.id].quiz[index];
  const id = `${section.id}.${index}`;
  const answer = section.answers[index][0];
  const feedback = h("p", { class: "feedback", id: `fb-${section.id}-${index}`, attrs: { role: "status" } });
  const radios = q.options.map((option, i) => {
    const input = h("input", { type: "radio", name: `q-${id}`, id: `q-${section.id}-${index}-${i}`, value: String(i), checked: app.progress.quiz[id] === i });
    return h("label", { class: "choice", htmlFor: input.id }, [input, h("span", { text: tidy(option) })]);
  });
  const show = (choice) => {
    const right = choice === answer;
    feedback.className = `feedback ${right ? "right" : "wrong"}`;
    feedback.replaceChildren(h("strong", { text: right ? t.quizRight : t.quizWrong(tidy(q.options[answer])) }), ` ${tidy(q.explain)}`);
  };
  if (Object.hasOwn(app.progress.quiz, id)) show(app.progress.quiz[id]);
  const form = h("form", { class: "question", dataset: { question: id }, noValidate: true }, [
    h("fieldset", {}, [h("legend", { text: tidy(`${index + 1}. ${q.q}`) }), ...radios]),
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
    renderProgress();
  });
  return form;
}

function quizBlock(section) {
  const t = T();
  return h("section", { class: "quiz", id: `${section.id}-quiz`, attrs: { "aria-labelledby": `${section.id}-quiz-title` } }, [
    h("h3", { id: `${section.id}-quiz-title`, text: t.quizTitle }),
    h("p", { class: "hint", text: t.quizHint }),
    ...section.answers.map((_, i) => quizQuestion(section, i)),
  ]);
}

function howBlock(section) {
  return h("section", { class: "how" }, [h("h3", { text: T().howTitle }), ...blocks(C().sections[section.id].how), sourceLine(section.sources)]);
}

// --- Sections ---------------------------------------------------------------------------------------

function tryBlock(title, lead, node) {
  return h("section", { class: "try" }, [h("h3", { text: title }), lead ? h("p", { text: tidy(lead) }) : null, node]);
}

function prediction(part, t) {
  return h("dl", { class: "prediction" }, [
    h("div", { class: "predicted" }, [h("dt", { text: t.predictedLabel }), h("dd", { text: tidy(part.predicted) })]),
    h("div", { class: "measured" }, [h("dt", { text: t.measuredLabel }), h("dd", { text: tidy(part.measured) })]),
  ]);
}

const BODY = {
  what(section, text) {
    const figure = whatFigure(demoContext(section.id));
    return [...blocks(text.body, "h3"), figure.node];
  },
  timeline(section, text) {
    const t = T();
    return [...blocks(text.body, "h3"), tryBlock(t.tryTimeline, null, mount("timeline", buildTimelineDemo(demoContext(section.id))))];
  },
  expansion(section, text) {
    const t = T();
    return [
      ...blocks(text.body, "h3"),
      tryBlock(t.tryExpansion, t.tryExpansionLead, mount("expansion", buildExpansionDemo(demoContext(section.id)))),
      tryBlock(t.tryRedshift, t.tryRedshiftLead, mount("redshift", buildRedshiftDemo(demoContext(section.id)))),
    ];
  },
  evidence(section, text) {
    const t = T();
    const ctx = demoContext(section.id);
    const part = (id, extra = []) => h("section", { class: "evidence-part", id: `evidence-${id}` }, [h("h3", { text: text.parts[id].title }), prediction(text.parts[id], text), ...extra]);
    const elements = elementsFigure(ctx);
    app.redraws.push(elements.draw);
    return [
      part("recession"),
      part("cmb", [...blocks(text.parts.cmb.body), h("h4", { text: t.tryBlackbody }), mount("blackbody", buildBlackbodyDemo(ctx))]),
      part("elements", [elements.node, h("p", { class: "note", text: tidy(text.parts.elements.problem) })]),
      part("structure", [cmbFigure(ctx).node]),
    ];
  },
  composition(section, text) {
    const chart = compositionChart(demoContext(section.id), COMPOSITION_SOURCES);
    app.redraws.push(chart.draw);
    return [...blocks(text.body, "h3"), chart.node];
  },
  age(section, text) {
    const t = T();
    return [...blocks(text.body, "h3"), tryBlock(t.tryLcdm, t.tryLcdmLead, mount("lcdm", buildLcdmDemo(demoContext(section.id))))];
  },
  open(section, text) {
    return [...OPEN_IDS.flatMap((id) => [h("h3", { text: tidy(text.items[id].title) }), h("p", { text: tidy(text.items[id].text) })]), knowledgeTable(demoContext(section.id)).node];
  },
  myths(section, text) {
    return [
      h("div", { class: "myths", id: "myth-list" }, MYTH_IDS.map((id) => {
        const details = h("details", { class: "myth", open: app.openMyths.has(id), dataset: { myth: id } }, [h("summary", { text: tidy(text.items[id].claim) }), h("p", { text: tidy(text.items[id].text) })]);
        details.addEventListener("toggle", () => {
          if (details.open) app.openMyths.add(id);
          else app.openMyths.delete(id);
        });
        return details;
      })),
    ];
  },
  people(section, text) {
    return [
      h("ol", { class: "milestones", id: "milestone-list" }, MILESTONES.map((m) => h("li", { dataset: { milestone: m.id } }, [h("span", { class: "year", text: m.year }), h("div", {}, [h("p", { text: tidy(text.items[m.id]) }), sourceLine(m.sources)])]))),
    ];
  },
};

/** Links to the chapter before and the chapter after, at the end of every chapter. */
function pager(id) {
  const t = T();
  const index = NAV_IDS.indexOf(id);
  const link = (target, cls, label) => (target ? h("a", { class: `pager ${cls}`, href: linkTo(target), dataset: { pager: target } }, [h("span", { class: "pager-label", text: label }), h("span", { text: navTitle(target) })]) : h("span", {}));
  return h("nav", { class: "pagers", attrs: { "aria-label": t.pagerLabel(navTitle(id)) } }, [link(NAV_IDS[index - 1], "prev", t.previous), link(NAV_IDS[index + 1], "next", t.next)]);
}

function storySection(section, index) {
  const t = T();
  const text = C().sections[section.id];
  return h("section", { class: "story", id: section.id, dataset: { section: section.id }, attrs: { "aria-labelledby": `${section.id}-title` } }, [
    h("p", { class: "kicker", text: t.partOf(index + 1, SECTIONS.length) }),
    h("h2", { id: `${section.id}-title`, tabIndex: -1, text: text.title }),
    h("p", { class: "lead", text: tidy(text.lead) }),
    ...BODY[section.id](section, text),
    howBlock(section),
    quizBlock(section),
    pager(section.id),
  ]);
}

function glossarySection() {
  const t = T();
  const list = h("dl", { class: "glossary", id: "glossary-list" });
  const count = h("p", { class: "hint", id: "glossary-count", attrs: { role: "status" } });
  const input = h("input", { type: "search", id: "glossary-search", value: app.glossaryQuery, maxLength: MAX_GLOSSARY_QUERY, autocomplete: "off", spellcheck: false, attrs: { "aria-describedby": "glossary-count" } });
  const other = app.lang === "sv" ? "en" : "sv";
  const fill = () => {
    const found = searchGlossary(app.glossaryQuery, app.lang);
    list.replaceChildren(
      ...found.map((entry) =>
        h("div", { class: "term", dataset: { term: entry.id } }, [h("dt", {}, [h("span", { text: entry[app.lang].term }), h("span", { class: "other", lang: other, text: ` ${entry[other].term}` })]), h("dd", { text: tidy(entry[app.lang].def) })]),
      ),
    );
    count.textContent = app.glossaryQuery.trim() ? t.glossaryFound(found.length, app.glossaryQuery.trim()) : t.glossaryAll(found.length);
  };
  input.addEventListener("input", () => {
    app.glossaryQuery = input.value.slice(0, MAX_GLOSSARY_QUERY);
    fill();
  });
  fill();
  return h("section", { class: "story extra", id: "glossary", dataset: { section: "glossary" }, attrs: { "aria-labelledby": "glossary-title" } }, [
    h("h2", { id: "glossary-title", tabIndex: -1, text: t.glossaryTitle }),
    h("p", { class: "lead", text: t.glossaryLead }),
    h("div", { class: "field wide" }, [h("label", { htmlFor: "glossary-search", text: t.glossarySearch }), input]),
    count,
    list,
    pager("glossary"),
  ]);
}

function sourcesSection() {
  const t = T();
  const items = SOURCES.map((source) => {
    const title = isSafeUrl(source.url) ? h("a", { href: source.url, rel: "noopener", text: source.title }) : h("span", { text: source.title });
    return h("li", { id: `src-${source.id}`, dataset: { source: source.id } }, [h("span", { class: "source-title" }, [title]), h("span", { class: "source-meta", text: ` ${source.publisher}, ${source.year}.` }), h("span", { class: "host", text: ` ${new URL(source.url).hostname}` })]);
  });
  return h("section", { class: "story extra", id: "sources", dataset: { section: "sources" }, attrs: { "aria-labelledby": "sources-title" } }, [
    h("h2", { id: "sources-title", tabIndex: -1, text: t.sourcesTitle }),
    h("p", { class: "lead", text: t.sourcesLead }),
    h("ul", { class: "source-list", id: "source-list" }, items),
    h("p", { class: "hint", text: t.sourcesNote }),
    pager("sources"),
  ]);
}

function progressBody() {
  const t = T();
  const total = summarise(app.progress);
  const rows = total.sections.map((row, i) =>
    h("tr", { dataset: { section: row.id } }, [h("th", { attrs: { scope: "row" } }, [h("a", { href: linkTo(row.id), text: `${i + 1}. ${C().sections[row.id].nav}` })]), h("td", { text: t.progressQuiz(row.correct, row.questions, row.answered) })]),
  );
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
      remove(KEYS.quiz);
      render({ keepPlace: true });
      $("#clear-progress")?.focus({ preventScroll: true });
      say(t.cleared);
    },
    "btn danger",
  );
  yes.id = "clear-yes";
  confirmBox.append(h("p", { id: "clear-question", text: t.clearQuestion }), h("div", { class: "button-row" }, [cancel, yes]));
  return [
    h("dl", { class: "measures" }, [
      h("div", {}, [h("dt", { text: t.progressAnswered }), h("dd", { text: t.outOf(total.answered, total.questions), dataset: { out: "answered" } })]),
      h("div", {}, [h("dt", { text: t.progressCorrect }), h("dd", { text: t.outOf(total.correct, total.questions), dataset: { out: "correct" } })]),
    ]),
    h("div", { class: "table-scroll", tabIndex: 0, attrs: { role: "region", "aria-label": t.progressTable } }, [
      h("table", { class: "data-table progress-table" }, [
        h("caption", { text: t.progressTable }),
        h("thead", {}, [h("tr", {}, [t.progressSection, t.progressAnswers].map((label) => h("th", { text: label, attrs: { scope: "col" } })))]),
        h("tbody", {}, rows),
      ]),
    ]),
    h("p", { class: "hint", text: app.storageBlocked ? t.noticeBlocked : t.progressStored }),
    h("div", { class: "button-row" }, [clear]),
    confirmBox,
  ];
}

function progressSection() {
  const t = T();
  return h("section", { class: "story extra", id: "progress", dataset: { section: "progress" }, attrs: { "aria-labelledby": "progress-title" } }, [
    h("h2", { id: "progress-title", tabIndex: -1, text: t.progressTitle }),
    h("p", { class: "lead", text: t.progressLead }),
    h("div", { id: "progress-body" }, progressBody()),
    pager("progress"),
  ]);
}

/** Redraws only the progress numbers (after an answer), unless the confirmation is open. */
function renderProgress() {
  const body = $("#progress-body");
  if (body && $("#clear-confirm")?.hidden !== false) body.replaceChildren(...progressBody());
}

// --- Navigation and rendering -----------------------------------------------------------------------

function renderNav(current = app.current ?? app.state.s) {
  const label = (id) => (SECTION_IDS.includes(id) ? `${SECTION_IDS.indexOf(id) + 1}. ${navTitle(id)}` : navTitle(id));
  $("#nav-list").replaceChildren(
    ...NAV_IDS.map((id) => {
      const link = h("a", { href: linkTo(id), text: label(id), dataset: { nav: id } });
      if (id === current) link.setAttribute("aria-current", "location");
      return h("li", { class: SECTION_IDS.includes(id) ? "" : "extra" }, [link]);
    }),
  );
  const select = $("#nav-select");
  select.replaceChildren(...NAV_IDS.map((id) => h("option", { value: id, text: label(id) })));
  select.value = current;
}

function markCurrent(id) {
  if (app.current === id) return;
  app.current = id;
  for (const link of document.querySelectorAll("#nav-list a")) {
    if (link.dataset.nav === id) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
  $("#nav-select").value = id;
}

let spy = null;
function watchSections() {
  spy?.disconnect();
  if (typeof IntersectionObserver !== "function") return;
  const visible = new Set();
  spy = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target.id);
        else visible.delete(entry.target.id);
      }
      // The section that crosses a line a little below the top of the window is the current one.
      const first = NAV_IDS.find((id) => visible.has(id));
      if (first) markCurrent(first);
    },
    { rootMargin: "-25% 0px -70% 0px" },
  );
  for (const node of content.querySelectorAll("section.story")) spy.observe(node);
}

// Where the reader is: the section at the top of the window and how far into it, as a fraction.
function place() {
  const sections = [...content.querySelectorAll("section.story")];
  const section = sections.findLast((node) => node.getBoundingClientRect().top <= 1) ?? null;
  if (!section) return null;
  const box = section.getBoundingClientRect();
  return { id: section.id, fraction: box.height ? -box.top / box.height : 0 };
}

function restore(where) {
  const section = where && document.getElementById(where.id);
  if (!section) return;
  const box = section.getBoundingClientRect();
  window.scrollTo(0, window.scrollY + box.top + where.fraction * box.height);
}

function render({ keepPlace = false } = {}) {
  const where = keepPlace ? place() : null;
  stopAllLoops();
  app.redraws = [];
  app.demos = {};
  quietly(() => {
    content.replaceChildren(...SECTIONS.map(storySection), glossarySection(), sourcesSection(), progressSection());
    for (const draw of app.redraws) draw();
  });
  renderNav();
  watchSections();
  document.title = T().title;
  if (where) restore(where);
}

function goToSection(id, { focus = true } = {}) {
  const heading = document.getElementById(`${id}-title`);
  const section = document.getElementById(id);
  if (!section || !heading) return;
  section.scrollIntoView({ block: "start" });
  if (focus) heading.focus({ preventScroll: true });
  markCurrent(id);
}

function applyStaticText() {
  const t = T();
  document.documentElement.lang = app.lang;
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t[node.dataset.i18n];
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", t[node.dataset.i18nLabel]);
  for (const node of document.querySelectorAll("[data-ui-lang]")) node.setAttribute("aria-pressed", String(node.dataset.uiLang === app.lang));
}

/** Applies a state hash: only the settings that the link names are changed. */
function applyHash({ initial = false } = {}) {
  const parsed = parseHash(window.location.hash);
  if (parsed.plain) {
    // A plain fragment such as "#src-planck2018": the element did not exist when the browser looked
    // for it on load, so go there now. Later clicks on such links are handled by the browser.
    const target = initial ? plainTarget(window.location.hash) : null;
    if (target) document.getElementById(target)?.scrollIntoView({ block: "start" });
    return;
  }
  app.invalid = parsed.invalid;
  const changed = parsed.given.filter((key) => key !== "s");
  for (const key of changed) app.state[key] = parsed.state[key];
  if (parsed.given.includes("s")) app.state.s = parsed.state.s;
  showNotices();
  if (!initial && changed.length) {
    // Only the demos whose settings the link names are set from it; the others stay as they are.
    const sections = new Set(changed.map((key) => PARAMS[key].section));
    quietly(() => {
      for (const [key, demo] of Object.entries(app.demos)) if (sections.has(DEMO_SECTION[key])) demo.sync?.();
    });
  }
  if (parsed.given.includes("s") || changed.length) {
    const target = parsed.given.includes("s") ? parsed.state.s : PARAMS[changed[0]].section;
    goToSection(target, { focus: !initial || parsed.given.includes("s") });
  }
}

function start() {
  app.lang = pickUiLang(read(KEYS.lang), navigator.languages);
  loadProgress();
  applyStaticText();
  // The settings in the link are read before the first drawing, so that the demos start from them.
  const first = parseHash(window.location.hash);
  if (!first.plain) for (const key of first.given) app.state[key] = first.state[key];
  render();
  applyHash({ initial: true });
  showNotices();

  window.addEventListener("hashchange", () => applyHash());
  $("#nav-select").addEventListener("change", (event) => {
    window.location.hash = linkTo(event.target.value);
  });
  // A second click on the link of the section that is already in the address bar changes no hash.
  document.addEventListener("click", (event) => {
    const link = event.target.closest?.("a[data-nav], a[data-pager]");
    if (link && link.getAttribute("href") === window.location.hash) goToSection(link.dataset.nav ?? link.dataset.pager);
  });
  for (const node of document.querySelectorAll("[data-ui-lang]")) {
    node.addEventListener("click", () => {
      if (app.lang === node.dataset.uiLang) return;
      app.lang = node.dataset.uiLang;
      write(KEYS.lang, app.lang);
      applyStaticText();
      showNotices();
      render({ keepPlace: true });
      say(T().langChanged);
    });
  }
  $("#notice-close").addEventListener("click", () => {
    app.notices = [];
    app.invalid = [];
    $("#notice").hidden = true;
  });

  installPauses(() => app.demos.expansion?.motionChanged());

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
        redrawAll();
      });
    }).observe(content);
  }
  // Printing uses another width and shows what is folded away; draw for it, and again afterwards.
  let closed = [];
  window.addEventListener("beforeprint", () => {
    stopAllLoops();
    closed = [...content.querySelectorAll("details:not([open])")];
    for (const details of closed) details.open = true;
    redrawAll();
  });
  window.addEventListener("afterprint", () => {
    for (const details of closed) details.open = false;
    closed = [];
    redrawAll();
  });

  document.documentElement.dataset.ready = "true";
}

start();
