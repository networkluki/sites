// Code snippets: DOM wiring. Snippet text is turned into text nodes and <span> elements with
// textContent only, never parsed as HTML. The page loads its own data files and makes no other
// requests; favourites and the UI language are the only things it stores.
import { buildIndex, parseSnippetFile, readVerified } from "./data.js?v=a3bd692390";
import { UI, pickUiLang } from "./i18n.js?v=a3bd692390";
import { LANGUAGES, LANGUAGE_BY_ID, LANGUAGE_IDS, REQUIREMENTS } from "./languages.js?v=a3bd692390";
import { exportFileName, topicToMarkdown } from "./markdown.js?v=a3bd692390";
import { buildSearchIndex, excerpt, search } from "./search.js?v=a3bd692390";
import { KEYS, parseFavourites, serialiseFavourites, toggleFavourite } from "./storage.js?v=a3bd692390";
import { tokenize } from "./tokenizer.js?v=a3bd692390";
import { GROUPS, TOPICS, TOPIC_BY_ID, TOPIC_IDS } from "./topics.js?v=a3bd692390";
import { MAX_COMPARE, formatHash, parseHash } from "./urlstate.js?v=a3bd692390";

const $ = (id) => document.getElementById(id);

// Data files, one per topic group. Literal paths so tests/version.mjs can stamp them.
const DATA_URLS = Object.freeze({
  start: "./data/start.txt?v=a3bd692390",
  values: "./data/values.txt?v=a3bd692390",
  text: "./data/text.txt?v=a3bd692390",
  control: "./data/control.txt?v=a3bd692390",
  functions: "./data/functions.txt?v=a3bd692390",
  collections: "./data/collections.txt?v=a3bd692390",
  types: "./data/types.txt?v=a3bd692390",
  errors: "./data/errors.txt?v=a3bd692390",
  io: "./data/io.txt?v=a3bd692390",
  organisation: "./data/organisation.txt?v=a3bd692390",
  further: "./data/further.txt?v=a3bd692390",
});
const VERIFIED_URL = "./data/verified.json?v=a3bd692390";
const FETCH_TIMEOUT_MS = 15_000;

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

// --- Small DOM helpers -------------------------------------------------------------------------

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "text") node.textContent = value;
    else if (key === "className") node.className = value;
    else if (key === "dataset") Object.assign(node.dataset, value);
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children) if (child !== null && child !== undefined && child !== false) node.append(child);
  return node;
}

// --- State -------------------------------------------------------------------------------------

const state = {
  uiLang: pickUiLang(read(KEYS.uiLang), navigator.languages),
  view: "topics",
  topic: TOPIC_IDS[0],
  langs: ["python", "javascript"],
  lang: LANGUAGE_IDS[0],
  q: "",
  wrap: read(KEYS.wrap) === "1",
  favourites: [],
  verified: readVerified(null),
  entries: new Map(), // id -> entry
  byTopic: new Map(TOPIC_IDS.map((t) => [t, new Map()])), // topic -> lang -> entry
  groups: new Map(), // group file -> Promise
  allLoaded: false,
  records: null, // search records, built once everything is loaded
  notice: null, // [key, ...args]
};

const T = () => UI[state.uiLang];
const topicTitle = (id) => TOPIC_BY_ID[id].title[state.uiLang];
const groupOf = (topicId) => GROUPS.find((g) => g.id === TOPIC_BY_ID[topicId].group);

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

// --- Loading -----------------------------------------------------------------------------------

async function fetchText(url) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal, credentials: "same-origin" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.text();
  } finally {
    window.clearTimeout(timer);
  }
}

function loadGroup(file) {
  if (!state.groups.has(file)) {
    const promise = fetchText(DATA_URLS[file]).then((text) => {
      const { entries } = parseSnippetFile(text, `${file}.txt`);
      const { byId } = buildIndex(entries);
      for (const [id, entry] of byId) {
        if (state.entries.has(id)) continue;
        state.entries.set(id, entry);
        state.byTopic.get(entry.topic).set(entry.lang, entry);
      }
    });
    promise.catch(() => {
      state.groups.delete(file); // allow a retry on the next render
    });
    state.groups.set(file, promise);
  }
  return state.groups.get(file);
}

async function loadVerified() {
  try {
    state.verified = readVerified(JSON.parse(await fetchText(VERIFIED_URL)));
  } catch {
    state.verified = readVerified(null); // fail closed: nothing counts as verified
  }
}

let verifiedReady = Promise.resolve();
let allPromise = null;
function loadAll() {
  if (!allPromise) {
    allPromise = Promise.all(GROUPS.map((g) => loadGroup(g.file))).then(() => {
      state.allLoaded = true;
      state.records = buildSearchIndex([...state.entries.values()]);
      document.documentElement.dataset.loaded = "all";
      renderSummary();
    });
    allPromise.catch(() => {
      allPromise = null;
    });
  }
  return allPromise;
}

// --- Highlighted code ----------------------------------------------------------------------------

function codeNodes(code, langId) {
  const out = document.createDocumentFragment();
  for (const token of tokenize(code, langId)) {
    if (token.kind === "plain") out.append(document.createTextNode(token.text));
    else out.append(el("span", { className: `tok-${token.kind}`, text: token.text }));
  }
  return out;
}

function codeBlock(entry, fileName, code, index) {
  const lang = LANGUAGE_BY_ID[entry.lang];
  const codeEl = el("code", { className: `lang-${entry.lang}` }, [codeNodes(code, entry.lang)]);
  return el("figure", { className: "code" }, [
    el("figcaption", {}, [
      el("span", { className: "file", text: fileName }),
      el("button", {
        type: "button",
        className: "btn small copy",
        text: T().copy,
        "aria-label": T().copyLabel(fileName, lang.name),
        dataset: { action: "copy", id: entry.id, file: String(index), key: `copy:${entry.id}:${index}` },
      }),
    ]),
    el("pre", { tabindex: "0", "aria-label": T().codeLabel(fileName, lang.name), translate: "no" }, [codeEl]),
  ]);
}

// --- Cards -------------------------------------------------------------------------------------

function favButton(entry) {
  const on = state.favourites.includes(entry.id);
  const topic = topicTitle(entry.topic);
  const lang = LANGUAGE_BY_ID[entry.lang].name;
  return el("button", {
    type: "button",
    className: "btn small fav",
    "aria-pressed": on ? "true" : "false",
    "aria-label": on ? T().favRemove(topic, lang) : T().favAdd(topic, lang),
    text: on ? "★" : "☆",
    dataset: { action: "fav", id: entry.id, key: `fav:${entry.id}` },
  });
}

function howToRun(langId, extra = []) {
  const lang = LANGUAGE_BY_ID[langId];
  const t = T();
  return el("details", { className: "howto" }, [
    el("summary", { text: t.howToRun(lang.name) }),
    el("dl", {}, [
      el("dt", { text: t.minVersionLabel }),
      el("dd", { text: lang.minVersion[state.uiLang] }),
      el("dt", { text: t.fileLabel }),
      el("dd", {}, [el("code", { text: lang.file, translate: "no" })]),
      el("dt", { text: t.installLabel }),
      el("dd", { text: lang.install[state.uiLang] }),
      el("dt", { text: t.runLabel }),
      el("dd", {}, [el("pre", { className: "cmd", tabindex: "0", translate: "no" }, [el("code", { text: lang.run.join("\n") })])]),
      el("dt", { text: t.packagesLabel }),
      el("dd", {}, [el("pre", { className: "cmd", tabindex: "0", translate: "no" }, [el("code", { text: lang.packages.join("\n") })])]),
      ...extra,
    ]),
  ]);
}

function statusLine(entry) {
  const tool = state.verified.status(entry);
  return el("p", { className: tool ? "check ok" : "check no" }, [
    el("span", { className: "check-icon", "aria-hidden": "true", text: tool ? "✓" : "!" }),
    document.createTextNode(` ${tool ? T().verifiedOk(tool, state.verified.date) : T().verifiedNo}`),
  ]);
}

/** One snippet (or "not applicable") as a card. title: the visible heading text. */
function card(entry, title, headingLevel = 3, { howto = true } = {}) {
  const t = T();
  const lang = LANGUAGE_BY_ID[entry.lang];
  const heading = el(`h${headingLevel}`, { text: title });
  if (entry.na) {
    return el("article", { className: "card na", dataset: { id: entry.id, lang: entry.lang } }, [
      el("header", { className: "card-head" }, [heading]),
      el("p", { className: "na-label", text: t.notApplicable }),
      el("p", { text: entry.reason[state.uiLang] }),
    ]);
  }
  const badges = el("p", { className: "badges" }, [entry.version ? el("span", { className: "badge", text: entry.version }) : null]);
  const files = entry.files.map((f, i) => codeBlock(entry, f.name, f.code, i + 1));
  const inputs = [];
  if (entry.args.length) inputs.push(el("p", { className: "io-line" }, [`${t.argsLabel} `, el("code", { text: entry.args.join(" "), translate: "no" })]));
  if (entry.stdin) inputs.push(el("p", { className: "io-line" }, [`${t.stdinLabel} `, el("code", { text: entry.stdin, translate: "no" })]));
  const needs = entry.requires.length
    ? el("p", { className: "needs" }, [`${t.needsLabel}: `, entry.requires.map((r) => REQUIREMENTS[r]?.[state.uiLang] ?? r).join("; ")])
    : null;
  return el("article", { className: "card", dataset: { id: entry.id, lang: entry.lang } }, [
    el("header", { className: "card-head" }, [heading, favButton(entry)]),
    entry.version ? badges : null,
    ...files,
    codeBlock(entry, lang.file, entry.code, 0),
    needs,
    ...inputs,
    el("div", { className: "output" }, [
      el("p", { className: "output-label", text: t.outputLabel }),
      el("pre", { tabindex: "0", "aria-label": t.outputLabel, translate: "no" }, [el("code", { text: entry.out })]),
      entry.outre ? el("p", { className: "hint", text: t.outputVaries }) : null,
    ]),
    entry.note ? el("p", { className: "note", text: entry.note[state.uiLang] }) : null,
    statusLine(entry),
    howto ? howToRun(entry.lang) : null,
  ]);
}

// --- Views -------------------------------------------------------------------------------------

function viewHeading(text) {
  return el("h2", { id: "view-title", tabindex: "-1", text });
}

function topicLink(topicId, text, extra = {}) {
  const href = formatHash({ view: "topics", topic: topicId, langs: state.langs, q: "" });
  return el("a", { href, ...extra, dataset: { key: extra.key ?? `topic:${topicId}` } }, [text]);
}

function renderTopic(content) {
  const t = T();
  const topic = TOPIC_BY_ID[state.topic];
  const index = TOPIC_IDS.indexOf(state.topic);
  const group = groupOf(state.topic);

  const chips = el("div", { className: "chips", role: "group", "aria-labelledby": "compare-label" },
    LANGUAGES.map((lang) =>
      el("button", {
        type: "button",
        className: "chip",
        "aria-pressed": state.langs.includes(lang.id) ? "true" : "false",
        text: lang.name,
        dataset: { action: "toggle-lang", lang: lang.id, key: `chip:${lang.id}` },
      }),
    ),
  );

  const entries = state.langs.map((id) => state.byTopic.get(state.topic).get(id)).filter(Boolean);
  const cards = el("div", { className: "cards", dataset: { count: String(entries.length) } },
    entries.map((entry) => card(entry, LANGUAGE_BY_ID[entry.lang].name)),
  );

  const prev = index > 0 ? topicLink(TOPIC_IDS[index - 1], `← ${topicTitle(TOPIC_IDS[index - 1])}`, { className: "btn pager prev", key: "prev", "aria-label": `${t.prevTopic}: ${topicTitle(TOPIC_IDS[index - 1])}` }) : null;
  const next = index < TOPIC_IDS.length - 1 ? topicLink(TOPIC_IDS[index + 1], `${topicTitle(TOPIC_IDS[index + 1])} →`, { className: "btn pager next", key: "next", "aria-label": `${t.nextTopic}: ${topicTitle(TOPIC_IDS[index + 1])}` }) : null;

  content.replaceChildren(
    el("div", { className: "view-head" }, [
      el("p", { className: "group-label", text: group.title[state.uiLang] }),
      viewHeading(topic.title[state.uiLang]),
      el("p", { className: "explain", text: topic.text[state.uiLang] }),
    ]),
    el("div", { className: "compare" }, [
      el("p", { id: "compare-label", className: "compare-label", text: t.compareLabel }),
      chips,
      el("div", { className: "compare-actions" }, [
        el("button", { type: "button", className: "btn", text: t.exportTopic, dataset: { action: "export", key: "export" } }),
      ]),
    ]),
    cards,
    el("nav", { className: "pager-row", "aria-label": `${t.prevTopic} / ${t.nextTopic}` }, [prev, next]),
  );
}

function renderLanguages(content) {
  const t = T();
  const tools = state.verified.toolchains;
  const items = LANGUAGES.map((lang) =>
    el("article", { className: "lang-card", dataset: { lang: lang.id } }, [
      el("h3", { text: lang.name }),
      el("dl", {}, [
        el("dt", { text: t.paradigmLabel }),
        el("dd", { text: lang.paradigm[state.uiLang] }),
        el("dt", { text: t.typingLabel }),
        el("dd", { text: lang.typing[state.uiLang] }),
        el("dt", { text: t.memoryLabel }),
        el("dd", { text: lang.memory[state.uiLang] }),
        el("dt", { text: t.useLabel }),
        el("dd", { text: lang.use[state.uiLang] }),
        el("dt", { text: t.checkedWithLabel }),
        el("dd", { text: tools[lang.id] ?? t.checkedByReading }),
      ]),
      howToRun(lang.id),
      el("div", { className: "lang-links" }, [
        el("a", { href: lang.docs, rel: "noopener", className: "btn", text: t.docsLink(lang.name), dataset: { key: `docs:${lang.id}` } }),
        el("a", { href: formatHash({ view: "language", lang: lang.id, q: "" }), className: "btn", text: t.showAllSnippets(lang.name), dataset: { key: `all:${lang.id}` } }),
      ]),
    ]),
  );
  content.replaceChildren(
    el("div", { className: "view-head" }, [viewHeading(t.overviewTitle), el("p", { className: "explain", text: t.overviewLead })]),
    el("div", { className: "lang-grid" }, items),
  );
}

function renderLanguage(content) {
  const t = T();
  const lang = LANGUAGE_BY_ID[state.lang];
  const sections = GROUPS.map((group) => {
    const topics = TOPICS.filter((topic) => topic.group === group.id);
    return el("section", { className: "lang-group", "aria-labelledby": `group-${group.id}` }, [
      el("h3", { id: `group-${group.id}`, text: group.title[state.uiLang] }),
      el("div", { className: "cards", dataset: { count: "1" } },
        topics.map((topic) => {
          const entry = state.byTopic.get(topic.id).get(lang.id);
          return entry ? card(entry, topic.title[state.uiLang], 4, { howto: false }) : null;
        }),
      ),
    ]);
  });
  content.replaceChildren(
    el("div", { className: "view-head" }, [
      el("p", {}, [el("a", { href: "#view=languages", className: "btn small", text: `← ${t.backToOverview}`, dataset: { key: "back-overview" } })]),
      viewHeading(t.languageTitle(lang.name)),
      el("p", { className: "explain", text: t.languageLead(lang.name, TOPIC_IDS.length) }),
      howToRun(lang.id),
    ]),
    ...sections,
  );
}

function renderFavourites(content) {
  const t = T();
  const entries = state.favourites.map((id) => state.entries.get(id)).filter(Boolean);
  entries.sort((a, b) => TOPIC_IDS.indexOf(a.topic) - TOPIC_IDS.indexOf(b.topic) || LANGUAGE_IDS.indexOf(a.lang) - LANGUAGE_IDS.indexOf(b.lang));
  content.replaceChildren(
    el("div", { className: "view-head" }, [viewHeading(t.favouritesTitle), el("p", { className: "explain", text: t.favouritesLead })]),
    entries.length
      ? el("div", { className: "cards", dataset: { count: "1" } }, entries.map((e) => card(e, `${topicTitle(e.topic)} · ${LANGUAGE_BY_ID[e.lang].name}`)))
      : el("p", { className: "empty", text: t.favouritesEmpty }),
  );
}

function highlighted(text, ranges) {
  const out = document.createDocumentFragment();
  let at = 0;
  for (const [s, e] of ranges) {
    if (s > at) out.append(document.createTextNode(text.slice(at, s)));
    out.append(el("mark", { text: text.slice(s, e) }));
    at = e;
  }
  if (at < text.length) out.append(document.createTextNode(text.slice(at)));
  return out;
}

/** The first non-empty line of code, shortened to 90 characters. */
function firstLine(code) {
  const line = code.split("\n").find((l) => l.trim()) ?? "";
  return line.length > 90 ? `${line.slice(0, 89)}…` : line;
}

function renderSearch(content) {
  const t = T();
  if (!state.records) {
    content.replaceChildren(viewHeading(t.searchTitle), el("p", { className: "loading", text: t.searchWaiting }));
    return;
  }
  const { words, results, topics } = search(state.records, state.q);
  const groups = new Map();
  for (const r of results) {
    if (!groups.has(r.topic)) groups.set(r.topic, []);
    groups.get(r.topic).push(r);
  }
  const list = el("ol", { className: "results" },
    [...groups].map(([topicId, hits]) => {
      const langs = hits.map((h) => h.lang).slice(0, MAX_COMPARE);
      return el("li", { className: "result-group" }, [
        el("h3", {}, [
          el("a", { href: formatHash({ view: "topics", topic: topicId, langs, q: "" }), text: topicTitle(topicId), "aria-label": t.showTopic(topicTitle(topicId)), dataset: { key: `result:${topicId}` } }),
        ]),
        el("ul", { className: "result-langs" },
          hits.map((hit) => {
            const entry = state.entries.get(hit.id);
            const code = entry.na ? "" : [entry.code, ...entry.files.map((f) => f.code)].join("\n");
            const prose = entry.na ? entry.reason[state.uiLang] : entry.note?.[state.uiLang] ?? "";
            // Show where the words were found: a line of code, else the note, else the first line.
            const inCode = excerpt(code, words);
            const inProse = inCode ? null : excerpt(prose, words);
            const langName = LANGUAGE_BY_ID[hit.lang].name;
            let detail;
            if (inCode) detail = el("code", { className: "result-code", translate: "no" }, [highlighted(inCode.text, inCode.ranges)]);
            else if (inProse) detail = el("span", { className: "result-text" }, [highlighted(inProse.text, inProse.ranges)]);
            else detail = el("span", { className: "result-text muted", text: entry.na ? t.notApplicable : firstLine(code) });
            return el("li", {}, [
              el("a", { className: "result", href: formatHash({ view: "topics", topic: topicId, langs: [hit.lang], q: "" }), "aria-label": t.openIn(topicTitle(topicId), langName), dataset: { key: `result:${hit.id}` } }, [
                el("span", { className: "result-lang", text: langName }),
                detail,
              ]),
            ]);
          }),
        ),
      ]);
    }),
  );
  content.replaceChildren(
    el("div", { className: "view-head" }, [
      viewHeading(t.searchTitle),
      el("p", { className: "explain", id: "search-count", text: results.length ? t.searchCount(results.length, topics) : t.searchNone(state.q.trim()) }),
    ]),
    results.length ? list : null,
  );
}

/**
 * The verification summary under the title. It comes from the verification record, which is
 * loaded before the first view is drawn, so the text does not push the page down later. Once
 * every data file is in, snippets changed since the run (which the unit tests forbid) are counted.
 */
function renderSummary() {
  const box = $("verify-summary");
  const v = state.verified;
  if (!v.ok || !v.total) {
    box.textContent = "";
    return;
  }
  const t = T();
  const missing = LANGUAGES.filter((l) => !v.toolchains[l.id]).map((l) => l.name);
  const parts = [t.verifySummary(v.count, v.total, v.date)];
  if (missing.length) parts.push(t.verifyMissing(missing));
  if (state.allLoaded) {
    const stale = [...state.entries.values()].filter((e) => !e.na && v.toolchains[e.lang] && !v.status(e)).length;
    if (stale) parts.push(t.verifyStale(stale));
  }
  box.textContent = parts.join(" ");
}

// --- Navigation and the static parts -----------------------------------------------------------

function buildNav() {
  const list = $("topic-list");
  const select = $("topic-select");
  list.replaceChildren(
    ...GROUPS.map((group) =>
      el("div", { className: "nav-group" }, [
        el("h3", { className: "nav-group-title", dataset: { group: group.id } }),
        el("ul", {}, TOPICS.filter((t) => t.group === group.id).map((topic) => el("li", {}, [el("a", { dataset: { topic: topic.id, key: `nav:${topic.id}` } })]))),
      ]),
    ),
  );
  select.replaceChildren(
    ...GROUPS.map((group) =>
      el("optgroup", { dataset: { group: group.id } }, TOPICS.filter((t) => t.group === group.id).map((topic) => el("option", { value: topic.id }))),
    ),
  );
}

function updateNav() {
  for (const h of document.querySelectorAll(".nav-group-title")) h.textContent = GROUPS.find((g) => g.id === h.dataset.group).title[state.uiLang];
  for (const a of document.querySelectorAll("#topic-list a[data-topic]")) {
    const id = a.dataset.topic;
    a.textContent = topicTitle(id);
    a.href = formatHash({ view: "topics", topic: id, langs: state.langs, q: "" });
    if (state.view === "topics" && !state.q && id === state.topic) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  const select = $("topic-select");
  for (const g of select.querySelectorAll("optgroup")) g.label = GROUPS.find((x) => x.id === g.dataset.group).title[state.uiLang];
  for (const o of select.options) o.textContent = topicTitle(o.value);
  select.value = state.topic;
  $("topic-nav").hidden = state.view !== "topics" || Boolean(state.q);
  $("layout").classList.toggle("no-nav", state.view !== "topics" || Boolean(state.q));
}

function applyUiText() {
  const t = T();
  document.documentElement.lang = state.uiLang;
  document.title = t.docTitle;
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t[node.dataset.i18n];
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", t[node.dataset.i18nLabel]);
  for (const node of document.querySelectorAll("[data-i18n-placeholder]")) node.setAttribute("placeholder", t[node.dataset.i18nPlaceholder]);
  for (const b of document.querySelectorAll("[data-ui-lang]")) b.setAttribute("aria-pressed", b.dataset.uiLang === state.uiLang ? "true" : "false");
  $("view-favourites").textContent = t.viewFavourites(state.favourites.length);
  $("wrap-toggle").setAttribute("aria-pressed", state.wrap ? "true" : "false");
  for (const b of document.querySelectorAll(".views [data-view]")) {
    const active = !state.q && (b.dataset.view === state.view || (b.dataset.view === "languages" && state.view === "language"));
    b.setAttribute("aria-pressed", active ? "true" : "false");
  }
  const search = $("search");
  if (search.value !== state.q) search.value = state.q;
  $("search-clear").hidden = !state.q;
}

// --- Rendering ---------------------------------------------------------------------------------

let renderCount = 0;

/** Draws the current state. moveFocus: put focus on the new view's heading (after navigation). */
async function render({ moveFocus = false } = {}) {
  const ticket = ++renderCount;
  applyUiText();
  updateNav();
  renderNotice();
  renderSummary();
  const content = $("content");
  // Only focus inside the content is restored; focus elsewhere (the search field) is left alone.
  const focusKey = content.contains(document.activeElement) ? document.activeElement.dataset?.key ?? "" : null;

  try {
    if (state.q || state.view !== "topics") {
      if (state.q && !state.records) renderSearch(content);
      await Promise.all([verifiedReady, loadAll()]);
    } else {
      await Promise.all([verifiedReady, loadGroup(groupOf(state.topic).file)]);
    }
  } catch {
    if (ticket !== renderCount) return;
    content.replaceChildren(el("p", { className: "error", role: "alert", text: T().loadError }));
    document.documentElement.dataset.ready = "true";
    return;
  }
  if (ticket !== renderCount) return; // a newer render has started

  renderSummary();
  if (state.q) renderSearch(content);
  else if (state.view === "languages") renderLanguages(content);
  else if (state.view === "language") renderLanguage(content);
  else if (state.view === "favourites") renderFavourites(content);
  else renderTopic(content);
  content.classList.toggle("wrap", state.wrap);

  if (moveFocus) {
    const heading = $("view-title");
    heading?.focus({ preventScroll: true });
    if (heading && heading.getBoundingClientRect().top < 0) heading.scrollIntoView({ block: "start" });
  } else if (focusKey !== null && !content.contains(document.activeElement)) {
    // Put focus back on the same control after the redraw; if it is gone (an unstarred
    // favourite), on the view's heading rather than nowhere.
    const again = content.querySelector(`[data-key="${CSS.escape(focusKey)}"]`) ?? $("view-title");
    again?.focus({ preventScroll: true });
  }
  document.documentElement.dataset.ready = "true";
  document.documentElement.dataset.view = state.q ? "search" : state.view;
}

/** Changes the state, updates the address and draws again. push: a new history entry. */
function navigate(changes, { push = false, moveFocus = false } = {}) {
  Object.assign(state, changes);
  const hash = formatHash(state);
  if (hash !== window.location.hash && !(hash === "#" && !window.location.hash)) {
    const url = `${window.location.pathname}${window.location.search}${hash === "#" ? "" : hash}`;
    if (push) window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  }
  return render({ moveFocus });
}

function readHash({ report }) {
  const { state: parsed, invalid } = parseHash(window.location.hash);
  Object.assign(state, { view: parsed.view, topic: parsed.topic, langs: parsed.langs, lang: parsed.lang, q: parsed.q });
  if (report && invalid.length) showNotice(["hashIgnored", invalid.join(", ")]);
}

// --- Actions -------------------------------------------------------------------------------------

async function copyCode(entry, fileIndex, button) {
  const lang = LANGUAGE_BY_ID[entry.lang];
  const fileName = fileIndex === 0 ? lang.file : entry.files[fileIndex - 1].name;
  const code = fileIndex === 0 ? entry.code : entry.files[fileIndex - 1].code;
  try {
    if (!navigator.clipboard?.writeText) throw new Error("no clipboard");
    await navigator.clipboard.writeText(code);
    say(T().copied(fileName));
  } catch {
    // Fallback: select the code so the visitor can copy it with the keyboard.
    const pre = button.closest("figure")?.querySelector("pre");
    if (pre) {
      const range = document.createRange();
      range.selectNodeContents(pre);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      pre.focus({ preventScroll: true });
    }
    say(T().copyFallback);
  }
}

function setFavourites(ids) {
  state.favourites = ids;
  write(KEYS.favourites, serialiseFavourites(ids));
}

function toggleFav(id) {
  const entry = state.entries.get(id);
  if (!entry) return;
  const was = state.favourites.includes(id);
  setFavourites(toggleFavourite(state.favourites, id));
  const topic = topicTitle(entry.topic);
  const lang = LANGUAGE_BY_ID[entry.lang].name;
  say(was ? T().favRemoved(topic, lang) : T().favAdded(topic, lang));
  if (!storageWorks) showNotice(["storageBlocked"]);
  render();
}

function toggleLang(id) {
  const t = T();
  const name = LANGUAGE_BY_ID[id].name;
  if (state.langs.includes(id)) {
    if (state.langs.length === 1) {
      say(t.minLangs);
      return;
    }
    navigate({ langs: state.langs.filter((x) => x !== id) });
    say(t.langHidden(name));
  } else {
    if (state.langs.length >= MAX_COMPARE) {
      say(t.maxLangs);
      return;
    }
    navigate({ langs: [...state.langs, id] });
    say(t.langShown(name));
  }
}

function exportTopic() {
  const entries = state.byTopic.get(state.topic);
  const text = topicToMarkdown({
    topicId: state.topic,
    langs: state.langs,
    entries,
    status: (entry) => state.verified.status(entry),
    date: state.verified.date,
    ui: T(),
    uiLang: state.uiLang,
  });
  const name = exportFileName(state.topic);
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const a = el("a", { href: url, download: name, hidden: true });
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
  say(T().exported(name));
}

// --- Events --------------------------------------------------------------------------------------

function onContentClick(event) {
  const target = event.target.closest("[data-action]");
  if (!target) return;
  const { action, id } = target.dataset;
  if (action === "copy") {
    const entry = state.entries.get(id);
    if (entry) copyCode(entry, Number(target.dataset.file), target);
  } else if (action === "fav") {
    toggleFav(id);
  } else if (action === "toggle-lang") {
    toggleLang(target.dataset.lang);
  } else if (action === "export") {
    exportTopic();
  }
}

function isTyping(node) {
  return Boolean(node && (node.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(node.tagName)));
}

function setup() {
  buildNav();

  for (const b of document.querySelectorAll("[data-ui-lang]")) {
    b.addEventListener("click", () => {
      state.uiLang = b.dataset.uiLang;
      write(KEYS.uiLang, state.uiLang);
      render();
    });
  }
  for (const b of document.querySelectorAll(".views [data-view]")) {
    b.addEventListener("click", () => navigate({ view: b.dataset.view, q: "" }, { push: true, moveFocus: false }));
  }
  $("content").addEventListener("click", onContentClick);
  $("wrap-toggle").addEventListener("click", () => {
    state.wrap = !state.wrap;
    write(KEYS.wrap, state.wrap ? "1" : "0");
    $("wrap-toggle").setAttribute("aria-pressed", state.wrap ? "true" : "false");
    $("content").classList.toggle("wrap", state.wrap);
  });
  $("notice-close").addEventListener("click", () => {
    state.notice = null;
    renderNotice();
  });

  const searchInput = $("search");
  searchInput.addEventListener("input", () => navigate({ q: searchInput.value.slice(0, 100) }));
  searchInput.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && searchInput.value) {
      event.preventDefault();
      navigate({ q: "" });
    }
  });
  $("search-form").addEventListener("submit", (event) => {
    event.preventDefault();
    $("view-title")?.focus();
  });
  $("search-clear").addEventListener("click", () => {
    navigate({ q: "" });
    searchInput.focus();
  });
  $("topic-select").addEventListener("change", (event) => navigate({ view: "topics", topic: event.target.value, q: "" }, { push: true }));

  document.addEventListener("keydown", (event) => {
    if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey || isTyping(document.activeElement)) return;
    event.preventDefault();
    searchInput.focus();
    searchInput.select();
  });

  // Links inside the page change the hash; reading it back keeps one source of truth. A plain
  // fragment such as "#main" (the skip link) is not page state and changes nothing.
  const isState = () => window.location.hash.includes("=");
  window.addEventListener("hashchange", () => {
    if (!isState()) return;
    readHash({ report: true });
    render({ moveFocus: true });
  });
  window.addEventListener("popstate", () => {
    if (!isState() && window.location.hash) return;
    readHash({ report: false });
    render({ moveFocus: true });
  });
}

function start() {
  const favRaw = read(KEYS.favourites);
  const fav = parseFavourites(favRaw);
  if (fav.status === "corrupt") {
    write(KEYS.backup(Date.now()), favRaw); // keep the unreadable data instead of overwriting it
    write(KEYS.favourites, serialiseFavourites([]));
    showNotice(["storageCorrupt"]);
  }
  state.favourites = fav.ids;
  readHash({ report: true });
  if (!storageWorks && !state.notice) showNotice(["storageBlocked"]);
  setup();
  verifiedReady = loadVerified(); // never rejects: a missing record verifies nothing
  render().then(() => loadAll().catch(() => {}));
}

start();
