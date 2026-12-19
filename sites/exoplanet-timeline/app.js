// The page: builds every section from the pure modules with DOM calls (never HTML strings with data),
// keeps the filter state in the URL hash and quiz answers in localStorage.
import { CATEGORIES, COUNT_MILESTONES, ENTRIES, NUM_KEYS, UPDATED } from "./entries.js?v=1f8c5b05c1";
import { formatDate, formatNumber } from "./format.js?v=1f8c5b05c1";
import { GLOSSARY, searchGlossary } from "./glossary.js?v=1f8c5b05c1";
import { UI, fill, pickUiLang } from "./i18n.js?v=1f8c5b05c1";
import { DECADES, MAX_QUERY, countsByYear, decadeOf, entriesByMethod, filterEntries, yearOf } from "./logic.js?v=1f8c5b05c1";
import { DIAGRAMS, METHOD_ORDER } from "./methods.js?v=1f8c5b05c1";
import { QUESTIONS } from "./quiz.js?v=1f8c5b05c1";
import { SOURCES, getSource, isSafeUrl } from "./sources.js?v=1f8c5b05c1";
import { KEYS, parseProgress, score, serialiseProgress } from "./storage.js?v=1f8c5b05c1";
import { PARAMS, defaultState, formatHash, parseHash, plainTarget } from "./urlstate.js?v=1f8c5b05c1";

const $ = (id) => document.getElementById(id);
const SVG_NS = "http://www.w3.org/2000/svg";

/** Builds an element: el("p", { class: "x" }, "text", child). */
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === false || value === null || value === undefined) continue;
    if (key === "text") node.textContent = value;
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children) if (child !== null && child !== undefined) node.append(child);
  return node;
}
function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "text") node.textContent = value;
    else node.setAttribute(key, String(value));
  }
  for (const child of children) if (child) node.append(child);
  return node;
}

// ---- storage (all access wrapped: storage may be missing or full) ----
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
      return true;
    } catch {
      return false;
    }
  },
  remove(key) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Nothing to do.
    }
  },
};

const app = {
  lang: pickUiLang(store.get(KEYS.lang), navigator.languages),
  state: defaultState(),
  answers: {},
  notices: [],
  confirming: false,
};
const t = () => UI[app.lang];

// ---- notices ----
function showNotice(text) {
  $("notice-text").textContent = text;
  $("notice").hidden = false;
}
function say(text) {
  $("status").textContent = "";
  window.setTimeout(() => ($("status").textContent = text), 30);
}

// ---- static text ----
function applyStaticText() {
  const ui = t();
  document.documentElement.lang = app.lang;
  document.title = ui.docTitle;
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = ui[node.dataset.i18n];
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", ui[node.dataset.i18nLabel]);
  for (const node of document.querySelectorAll("[data-i18n-placeholder]")) node.setAttribute("placeholder", ui[node.dataset.i18nPlaceholder]);
  for (const button of document.querySelectorAll("[data-ui-lang]")) button.setAttribute("aria-pressed", String(button.dataset.uiLang === app.lang));
  $("updated").textContent = fill(ui.updated, { date: formatDate(UPDATED, app.lang) });
  $("checked").textContent = fill(ui.checked, { date: formatDate(UPDATED, app.lang) });
  for (const id of ["overview", "counts"]) {
    const open = $(`${id}-toggle`).getAttribute("aria-expanded") === "true";
    $(`${id}-toggle`).textContent = open ? ui.hideTable : ui.showTable;
  }
}

// ---- filters ----
function fillSelect(select, options, value) {
  select.replaceChildren(...options.map(([v, label]) => el("option", { value: v, text: label })));
  select.value = String(value);
}
function renderFilterControls() {
  const ui = t();
  const s = app.state;
  fillSelect($("f-cat"), [["all", ui.all], ...CATEGORIES.map((c) => [c, ui.cat[c]])], s.cat);
  fillSelect($("f-m"), [["all", ui.all], ...METHOD_ORDER.map((m) => [m, ui.methodName[m]])], s.m);
  fillSelect($("f-d"), [["0", ui.allDecades], ...DECADES.map((d) => [String(d), `${d}s`.replace(/s$/, app.lang === "sv" ? "-talet" : "s")])], s.d);
  fillSelect($("f-sort"), [["asc", ui.sortAsc], ["desc", ui.sortDesc]], s.sort);
  $("f-hl").checked = Boolean(s.hl);
  if ($("f-q").value !== s.q) $("f-q").value = s.q;
}

function readControls() {
  const next = { ...app.state };
  next.cat = PARAMS.cat.parse($("f-cat").value) ?? "all";
  next.m = PARAMS.m.parse($("f-m").value) ?? "all";
  next.d = $("f-d").value === "0" ? 0 : (PARAMS.d.parse($("f-d").value) ?? 0);
  next.sort = PARAMS.sort.parse($("f-sort").value) ?? "asc";
  next.hl = $("f-hl").checked ? 1 : 0;
  // Typed text: control characters and angle brackets become spaces, so it is always safe for the hash.
  next.q = $("f-q").value.replace(/[\u0000-\u001f\u007f<>]/g, " ").slice(0, MAX_QUERY);
  return next;
}

function writeHash() {
  const hash = formatHash(app.state);
  // Default filters and a plain link such as "#sources": leave the link alone.
  if (!hash && parseHash(window.location.hash).plain) return;
  const url = `${window.location.pathname}${window.location.search}${hash}`;
  if (`${window.location.hash}` !== hash) window.history.replaceState(null, "", url);
}

function setState(next, { render = true } = {}) {
  app.state = next;
  writeHash();
  if (render) {
    renderFilterControls();
    renderEntries();
  }
}

// ---- timeline ----
function numberRows(entry) {
  const ui = t();
  const rows = [];
  const n = (v, d = 2) => formatNumber(v, app.lang, d);
  if (entry.star) rows.push([ui.star, ui.starName[entry.star]]);
  for (const key of NUM_KEYS) {
    if (!Object.hasOwn(entry.nums, key)) continue;
    const v = entry.nums[key];
    if (key === "dist") rows.push([ui.dist, `${ui.about} ${n(v, 1)} ${ui.unitLy}`]);
    if (key === "rE") rows.push([ui.rE, `${ui.about} ${n(v, 1)} ${ui.unitRE}`]);
    if (key === "mE") rows.push([entry.method === "rv" ? ui.mEmin : ui.mE, `${ui.about} ${n(v, 2)} ${ui.unitME}`]);
    if (key === "mJ") rows.push([ui.mJ, `${ui.about} ${n(v, 1)} ${ui.unitMJ}`]);
    if (key === "period") rows.push([ui.period, `${n(v, 2)} ${ui.unitDays}`]);
  }
  return rows;
}

function entryNode(entry) {
  const ui = t();
  const text = entry[app.lang];
  const dl = el("dl", { class: "meta" });
  const add = (term, value) => dl.append(el("dt", { text: term }), el("dd", { text: value }));
  add(ui.mission, entry.mission);
  if (entry.method !== "none") add(ui.methodLabel, ui.methodName[entry.method]);
  add(ui.categoriesLabel, entry.cats.map((c) => ui.cat[c]).join(", "));
  for (const [term, value] of numberRows(entry)) add(term, value);
  const srcList = el("ul", { class: "entry-src" });
  for (const id of entry.src) {
    const src = getSource(id);
    if (src) srcList.append(el("li", {}, el("a", { href: `#src-${id}`, "data-src": id, text: src.short })));
  }
  const details = el("details", { class: "more" }, el("summary", { text: ui.details }), dl, el("p", { class: "src-label", text: ui.sourcesFor }), srcList);
  const badges = el("p", { class: "badges" });
  if (entry.status !== "event") badges.append(el("span", { class: `badge status-${entry.status}`, text: ui.statusName[entry.status] }));
  badges.append(el("span", { class: `badge cat cat-${entry.cats[0]}`, text: ui.cat[entry.cats[0]] }));
  if (entry.highlight) badges.append(el("span", { class: "badge hl", text: `★ ${ui.highlight}` }));
  return el(
    "li",
    { class: "entry", id: `e-${entry.id}`, "data-id": entry.id, "data-year": yearOf(entry), "data-decade": decadeOf(entry), tabindex: "-1" },
    el("article", { "aria-labelledby": `t-${entry.id}` },
      el("p", { class: "when" }, el("time", { datetime: entry.date, text: formatDate(entry.date, app.lang) })),
      el("h3", { id: `t-${entry.id}`, text: text.title }),
      badges,
      el("p", { class: "text", text: text.text }),
      details),
  );
}

function renderEntries() {
  const ui = t();
  const open = new Set([...document.querySelectorAll("#entries details[open]")].map((d) => d.closest(".entry").dataset.id));
  const list = filterEntries(app.state);
  const nodes = list.map((entry) => {
    const node = entryNode(entry);
    if (open.has(entry.id)) node.querySelector("details").open = true;
    return node;
  });
  $("entries").replaceChildren(...nodes);
  $("shown").textContent = list.length === 0 ? ui.none : list.length === 1 ? fill(ui.shownOne, { total: ENTRIES.length }) : fill(ui.shown, { n: list.length, total: ENTRIES.length });
  // Decade jump bar: one link per decade with visible entries.
  const decades = DECADES.filter((d) => list.some((e) => decadeOf(e) === d));
  $("jump").replaceChildren(
    ...decades.map((d) => {
      const first = list.find((e) => decadeOf(e) === d);
      return el("a", { href: `#e-${first.id}`, class: "jump-link", "data-decade": d, text: app.lang === "sv" ? `${d}-talet` : `${d}s` });
    }),
  );
}

function focusEntry(node) {
  if (!node) return;
  node.scrollIntoView({ block: "start", behavior: "auto" });
  node.focus({ preventScroll: true });
}

// ---- overview strip ----
function renderOverview() {
  const ui = t();
  const years = countsByYear();
  const max = Math.max(...years.map((y) => y.total));
  const busiest = years.find((y) => y.total === max);
  $("overview-summary").textContent = fill(ui.overviewSummary, { n: ENTRIES.length, first: years[0].year, last: years.at(-1).year, year: busiest.year, count: max });
  $("legend").replaceChildren(...CATEGORIES.map((c) => el("li", {}, el("span", { class: `swatch cat-${c}`, "aria-hidden": "true" }), el("span", { text: ui.cat[c] }))));
  const strip = $("strip");
  strip.setAttribute("aria-label", fill(ui.overviewChart, { first: years[0].year, last: years.at(-1).year }));
  strip.replaceChildren(
    ...years.map((y) => {
      if (!y.total) return el("span", { class: "year empty", "aria-hidden": "true" });
      const bar = el("span", { class: "bar", "aria-hidden": "true" });
      for (const c of CATEGORIES) {
        for (let i = 0; i < y.counts[c]; i++) bar.append(el("span", { class: `seg cat-${c}` }));
      }
      const parts = CATEGORIES.filter((c) => y.counts[c]).map((c) => `${ui.cat[c]} ${y.counts[c]}`).join(", ");
      return el("button", { type: "button", class: "year", "data-year": y.year, "aria-label": `${fill(ui.yearButton, { year: y.year, n: y.total })} (${parts})`, title: `${y.year}: ${parts}` },
        el("span", { class: "n", "aria-hidden": "true", text: String(y.total) }), bar, el("span", { class: "y", "aria-hidden": "true", text: `’${String(y.year).slice(2)}` }));
    }),
  );
  // Table view.
  const head = el("tr", {}, el("th", { scope: "col", text: ui.year }), ...CATEGORIES.map((c) => el("th", { scope: "col", text: ui.cat[c] })), el("th", { scope: "col", text: ui.total }));
  const rows = years.filter((y) => y.total).map((y) => el("tr", {}, el("th", { scope: "row", text: String(y.year) }), ...CATEGORIES.map((c) => el("td", { text: String(y.counts[c]) })), el("td", { text: String(y.total) })));
  $("overview-table").replaceChildren(el("table", {}, el("caption", { text: ui.overviewTitle }), el("thead", {}, head), el("tbody", {}, ...rows)));
}

function jumpToYear(year) {
  const decade = Math.floor(year / 10) * 10;
  let next = { ...app.state, d: decade };
  if (!filterEntries(next).some((e) => yearOf(e) === year)) next = { ...defaultState(), sort: app.state.sort, d: decade };
  setState(next);
  focusEntry(document.querySelector(`#entries .entry[data-year="${year}"]`));
  say(fill(t().jumpedTo, { year }));
}

// ---- count chart ----
function renderCounts() {
  const ui = t();
  const W = 640;
  const H = 300;
  const pad = { l: 64, r: 20, t: 20, b: 44 };
  const t0 = Date.UTC(1990, 0, 1);
  const t1 = Date.UTC(2027, 0, 1);
  const x = (date) => pad.l + ((Date.parse(`${date}T00:00:00Z`) - t0) / (t1 - t0)) * (W - pad.l - pad.r);
  const y = (n) => H - pad.b - (n / 7000) * (H - pad.t - pad.b);
  const chart = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${ui.countsChart}. ${ui.countsSummary}`, class: "count-svg" });
  for (const n of [0, 2000, 4000, 6000]) {
    chart.append(svg("line", { x1: pad.l, x2: W - pad.r, y1: y(n), y2: y(n), class: "grid" }));
    chart.append(svg("text", { x: pad.l - 8, y: y(n) + 5, class: "axis", "text-anchor": "end", text: formatNumber(n, app.lang, 0) }));
  }
  for (const yr of [1990, 2000, 2010, 2020]) chart.append(svg("text", { x: x(`${yr}-01-01`), y: H - pad.b + 22, class: "axis", "text-anchor": "middle", text: String(yr) }));
  // Separate stems, no connecting line: nothing is known here about the years in between.
  for (const m of COUNT_MILESTONES) {
    chart.append(svg("line", { x1: x(m.date), x2: x(m.date), y1: y(0), y2: y(m.count), class: "count-line" }));
    const label = m.atLeast ? `>${formatNumber(m.count, app.lang, 0)}` : formatNumber(m.count, app.lang, 0);
    chart.append(svg("circle", { cx: x(m.date), cy: y(m.count), r: 5, class: "count-dot" }));
    chart.append(svg("text", { x: x(m.date) - 8, y: y(m.count) - 10, class: "count-label", "text-anchor": "end", text: label }));
  }
  $("count-chart").replaceChildren(chart);
  const head = el("tr", {}, el("th", { scope: "col", text: ui.date }), el("th", { scope: "col", text: ui.count }), el("th", { scope: "col", text: ui.source }));
  const rows = COUNT_MILESTONES.map((m) =>
    el("tr", {},
      el("th", { scope: "row", text: formatDate(m.date, app.lang) }),
      el("td", { text: m.atLeast ? fill(ui.moreThan, { n: formatNumber(m.count, app.lang, 0) }) : formatNumber(m.count, app.lang, 0) }),
      el("td", {}, el("a", { href: `#src-${m.src}`, text: getSource(m.src).short }))));
  $("counts-table").replaceChildren(el("table", {}, el("caption", { text: ui.countsTitle }), el("thead", {}, head), el("tbody", {}, ...rows)));
}

// ---- methods ----
function renderMethods() {
  const ui = t();
  $("method-list").replaceChildren(
    ...METHOD_ORDER.map((m) => {
      const pic = svg("svg", { viewBox: "0 0 120 60", class: "diagram", "aria-hidden": "true", focusable: "false" });
      for (const shape of DIAGRAMS[m]) pic.append(svg(shape.tag, shape.attrs));
      const links = el("ul", { class: "method-entries" },
        ...entriesByMethod(m).map((id) => {
          const entry = ENTRIES.find((e) => e.id === id);
          return el("li", {}, el("a", { href: `#e-${id}`, "data-entry": id, text: `${yearOf(entry)}: ${entry[app.lang].title}` }));
        }));
      return el("article", { class: "method", id: `method-${m}` },
        pic,
        el("h3", { text: ui.methodName[m] }),
        el("p", { text: ui.methodText[m] }),
        el("p", { class: "src-label", text: ui.usedBy }),
        links,
        el("button", { type: "button", class: "btn", "data-method": m, text: ui.showMethod }));
    }),
  );
}

// ---- quiz ----
function saveAnswers() {
  if (!store.set(KEYS.quiz, serialiseProgress(app.answers)) && !app.notices.includes("unavailable")) {
    app.notices.push("unavailable");
    showNotice(t().storageUnavailable);
  }
}
function renderQuiz() {
  const ui = t();
  const sc = score(app.answers);
  $("quiz-score").textContent = fill(ui.quizScore, sc);
  $("quiz-list").replaceChildren(
    ...QUESTIONS.map((question, qi) => {
      const text = question[app.lang];
      const chosen = Object.hasOwn(app.answers, question.id) ? app.answers[question.id] : null;
      const fs = el("fieldset", { class: "question", id: `quiz-${question.id}` }, el("legend", { text: `${qi + 1}. ${text.q}` }));
      text.options.forEach((option, i) => {
        const id = `${question.id}-${i}`;
        const input = el("input", { type: "radio", name: question.id, id, value: String(i), checked: chosen === i });
        fs.append(el("div", { class: "option" }, input, el("label", { for: id, text: option })));
      });
      if (chosen !== null) {
        const ok = chosen === question.answer;
        fs.append(el("p", { class: `feedback ${ok ? "ok" : "bad"}` },
          el("strong", { text: ok ? ui.correct : ui.wrong }), " ",
          ok ? "" : `${fill(ui.answerWas, { answer: text.options[question.answer] })} `,
          text.explain, " ",
          el("a", { href: `#e-${question.entry}`, "data-entry": question.entry, text: ui.readEntry })));
      }
      return fs;
    }),
  );
  $("quiz-confirm").hidden = !app.confirming;
}

// ---- glossary and sources ----
function renderGlossary() {
  const ui = t();
  const found = searchGlossary($("g-q").value);
  $("glossary-count").textContent = found.length ? fill(ui.glossaryCount, { n: found.length }) : ui.glossaryNone;
  const other = app.lang === "sv" ? "en" : "sv";
  $("glossary-list").replaceChildren(
    ...found.flatMap((term) => [
      el("dt", { id: `g-${term.id}` }, el("span", { text: term[app.lang].term }), el("span", { class: "other", lang: other, text: ` (${term[other].term})` })),
      el("dd", { text: term[app.lang].def }),
    ]),
  );
}
function renderSources() {
  $("source-list").replaceChildren(
    ...SOURCES.map((s) =>
      el("li", { id: `src-${s.id}`, tabindex: "-1" },
        isSafeUrl(s.url) ? el("a", { href: s.url, rel: "noopener noreferrer", text: s.title }) : el("span", { text: s.title }),
        `. ${s.publisher}, ${s.year}.`)),
  );
}

function renderAll() {
  applyStaticText();
  renderFilterControls();
  renderEntries();
  renderOverview();
  renderCounts();
  renderMethods();
  renderQuiz();
  renderGlossary();
  renderSources();
}

// ---- hash ----
function applyHash() {
  const { state, invalid, plain } = parseHash(window.location.hash);
  if (plain) return false;
  app.state = state;
  if (invalid.length) showNotice(fill(t().hashIgnored, { keys: invalid.join(", ") }));
  return true;
}

// ---- events ----
function bind() {
  for (const button of document.querySelectorAll("[data-ui-lang]")) {
    button.addEventListener("click", () => {
      app.lang = button.dataset.uiLang === "sv" ? "sv" : "en";
      store.set(KEYS.lang, app.lang);
      renderAll();
    });
  }
  $("notice-close").addEventListener("click", () => ($("notice").hidden = true));
  $("filters").addEventListener("submit", (event) => event.preventDefault());
  for (const id of ["f-cat", "f-m", "f-d", "f-sort", "f-hl"]) $(id).addEventListener("change", () => setState(readControls()));
  $("f-q").addEventListener("input", () => setState(readControls()));
  $("reset").addEventListener("click", () => setState(defaultState()));
  $("expand").addEventListener("click", () => document.querySelectorAll("#entries details").forEach((d) => (d.open = true)));
  $("collapse").addEventListener("click", () => document.querySelectorAll("#entries details").forEach((d) => (d.open = false)));
  $("copy").addEventListener("click", async () => {
    writeHash();
    try {
      await navigator.clipboard.writeText(window.location.href);
      say(t().linkCopied);
    } catch {
      say(t().linkInBar);
    }
  });
  $("jump").addEventListener("click", (event) => {
    const link = event.target.closest("a.jump-link");
    if (!link) return;
    event.preventDefault();
    focusEntry(document.getElementById(link.getAttribute("href").slice(1)));
  });
  $("strip").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-year]");
    if (button) jumpToYear(Number(button.dataset.year));
  });
  for (const id of ["overview", "counts"]) {
    $(`${id}-toggle`).addEventListener("click", () => {
      const open = $(`${id}-toggle`).getAttribute("aria-expanded") !== "true";
      $(`${id}-toggle`).setAttribute("aria-expanded", String(open));
      $(`${id}-table`).hidden = !open;
      $(`${id}-toggle`).textContent = open ? t().hideTable : t().showTable;
    });
  }
  // Links to an entry: make sure it is visible under the current filters, then go there.
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-entry]");
    if (!link) return;
    event.preventDefault();
    const id = link.dataset.entry;
    if (!filterEntries(app.state).some((e) => e.id === id)) setState({ ...defaultState(), sort: app.state.sort });
    focusEntry($(`e-${id}`));
  });
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-src]");
    if (!link) return;
    event.preventDefault();
    focusEntry($(`src-${link.dataset.src}`));
  });
  $("method-list").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-method]");
    if (!button) return;
    setState({ ...defaultState(), sort: app.state.sort, m: button.dataset.method });
    focusEntry($("timeline"));
  });
  $("quiz-list").addEventListener("change", (event) => {
    const input = event.target;
    if (input.type !== "radio") return;
    const question = QUESTIONS.find((q) => q.id === input.name);
    if (!question) return;
    app.answers = { ...app.answers, [question.id]: Number(input.value) };
    saveAnswers();
    renderQuiz();
    $(`${question.id}-${input.value}`)?.focus();
  });
  $("quiz-clear").addEventListener("click", () => {
    app.confirming = true;
    $("quiz-confirm").hidden = false;
    $("quiz-no").focus();
  });
  $("quiz-no").addEventListener("click", () => {
    app.confirming = false;
    $("quiz-confirm").hidden = true;
    $("quiz-clear").focus();
  });
  $("quiz-yes").addEventListener("click", () => {
    app.confirming = false;
    app.answers = {};
    store.remove(KEYS.quiz);
    renderQuiz();
    $("quiz-clear").focus();
    say(t().cleared);
  });
  $("g-q").addEventListener("input", renderGlossary);
  window.addEventListener("hashchange", () => {
    if (applyHash()) {
      renderFilterControls();
      renderEntries();
    } else {
      const id = plainTarget(window.location.hash);
      const target = id ? document.getElementById(id) : null;
      if (target?.matches(".entry, #sources li")) target.focus({ preventScroll: true });
    }
  });
}

function start() {
  const stored = store.get(KEYS.quiz);
  const progress = parseProgress(stored);
  app.answers = progress.answers;
  if (progress.status === "corrupt") {
    store.set(KEYS.backup, String(stored).slice(0, 20000));
    store.remove(KEYS.quiz);
    app.notices.push("corrupt");
  }
  applyHash();
  renderAll();
  if (app.notices.includes("corrupt")) showNotice(t().storageCorrupt);
  bind();
  writeHash();
  document.documentElement.dataset.ready = "true";
}

start();
