// DOM for the year-by-year world history: year picker, year and timeline views, filters, tables,
// the overview chart, "on this day" and sources. State lives in the URL hash; language, view and
// filters are remembered in localStorage. No dynamic data is ever inserted as HTML.
import { CATEGORIES, EVENTS, FIRST_YEAR, LAST_DATA_YEAR, REGIONS, UPDATED } from "./data/index.js?v=aa0b3af35e";
import { formatDate, formatDayMonth, formatNumber } from "./format.js?v=aa0b3af35e";
import { UI, fill, pickUiLang } from "./i18n.js?v=aa0b3af35e";
import { clampYear, countsByDecade, currentYear, decadeList, decadeOf, defaultYear, eventsOfYear, filterEvents, lastYear, onThisDay, sortForYear, yearStatus } from "./logic.js?v=aa0b3af35e";
import { SOURCES, getSource, isSafeUrl } from "./sources.js?v=aa0b3af35e";
import { DEFAULT_FILTERS, KEYS, parseFilters, parseView, serialiseFilters } from "./storage.js?v=aa0b3af35e";
import { formatHash, parseHash } from "./urlstate.js?v=aa0b3af35e";

const $ = (id) => document.getElementById(id);
const SVG_NS = "http://www.w3.org/2000/svg";

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "text") node.textContent = v;
    else node.setAttribute(k, v === true ? "" : String(v));
  }
  for (const child of children) if (child !== null && child !== undefined) node.append(child);
  return node;
}
function svg(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

// Storage that never throws; falls back to memory for this visit when blocked.
const memory = new Map();
const store = {
  get(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return memory.has(key) ? memory.get(key) : null;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      memory.set(key, value);
    }
  },
};

const now = () => new Date();
let lang = "en";
let t = UI.en;
const state = { year: LAST_DATA_YEAR, view: "year", filters: { ...DEFAULT_FILTERS, cats: [] } };
const openDecades = new Set();
let tableOpen = false;

const catName = (c) => t[`cat.${c}`];
const regionName = (r) => t[`region.${r}`];
const num = (n) => formatNumber(n, lang);

function say(text) {
  $("status").textContent = "";
  window.setTimeout(() => {
    $("status").textContent = text;
  }, 30);
}
function showNotice(text) {
  $("notice-text").textContent = text;
  $("notice").hidden = false;
}

// ----- static text and language -----
function applyStaticText() {
  document.documentElement.lang = lang;
  document.title = t.title;
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t[node.dataset.i18n];
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", t[node.dataset.i18nLabel]);
  for (const node of document.querySelectorAll("[data-i18n-placeholder]")) node.setAttribute("placeholder", t[node.dataset.i18nPlaceholder]);
  for (const b of document.querySelectorAll("[data-ui-lang]")) b.setAttribute("aria-pressed", String(b.dataset.uiLang === lang));
  $("updated").textContent = fill(t.updated, { date: formatDate(UPDATED, lang) });
  $("today").textContent = fill(t.today, { year: currentYear(now()) });
  $("table-toggle").textContent = tableOpen ? t.hideTable : t.showTable;
}

function setLang(next) {
  lang = next;
  t = UI[lang];
  store.set(KEYS.lang, lang);
  renderFilterControls();
  renderAll();
}

// ----- filters -----
function renderFilterControls() {
  const list = $("cat-list");
  list.replaceChildren(
    ...CATEGORIES.map((c) => {
      const id = `f-c-${c}`;
      const input = el("input", { type: "checkbox", id, value: c, class: `swatch-${c}` });
      input.checked = state.filters.cats.includes(c);
      return el("div", { class: "check cat" }, input, el("label", { for: id }, el("span", { class: `dot c-${c}`, "aria-hidden": "true" }), el("span", { text: catName(c) })));
    }),
  );
  $("f-r").replaceChildren(el("option", { value: "all", text: t.allRegions }), ...REGIONS.map((r) => el("option", { value: r, text: regionName(r) })));
  $("f-r").value = state.filters.region;
  $("f-hl").checked = state.filters.hl === 1;
  if ($("f-q").value !== state.filters.q) $("f-q").value = state.filters.q;
}

function readFilters() {
  const cats = CATEGORIES.filter((c) => $(`f-c-${c}`).checked);
  const region = REGIONS.includes($("f-r").value) ? $("f-r").value : "all";
  const q = $("f-q").value.slice(0, 60).replace(/[\u0000-\u001f\u007f<>]/g, "");
  return { cats, region, hl: $("f-hl").checked ? 1 : 0, q };
}
const filtersActive = () => state.filters.cats.length > 0 || state.filters.region !== "all" || state.filters.hl === 1 || state.filters.q.trim() !== "";

// ----- URL hash -----
function writeHash() {
  const hash = formatHash({ y: state.year, v: state.view, c: state.filters.cats, r: state.filters.region, hl: state.filters.hl, q: state.filters.q }, now());
  const url = `${window.location.pathname}${window.location.search}${hash}`;
  if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== url) window.history.replaceState(null, "", url || window.location.pathname);
}

function persist() {
  store.set(KEYS.filters, serialiseFilters(state.filters));
  store.set(KEYS.view, state.view);
}

function update({ hash = true, save = true } = {}) {
  if (hash) writeHash();
  if (save) persist();
  renderPicker();
  renderMain();
}

// ----- the year picker -----
function setYear(year, { focus = false } = {}) {
  state.year = clampYear(year, now());
  if (state.view === "timeline") openDecades.add(decadeOf(state.year));
  update();
  if (focus) $(`yb-${state.year}`)?.focus();
  if (state.view === "timeline") {
    const target = $(`ty-${state.year}`);
    if (target) target.scrollIntoView({ block: "start" });
  }
}

function renderPicker() {
  const n = now();
  const decade = decadeOf(state.year);
  $("decades").replaceChildren(
    ...decadeList(n).map((d) => {
      const b = el("button", { type: "button", class: `btn decade-btn${d === decadeOf(currentYear(n)) ? " this-decade" : ""}`, "data-decade": d, "aria-pressed": String(d === decade), text: fill(t.decadeName, { decade: d }) });
      return b;
    }),
  );
  const years = [];
  for (let y = decade; y < decade + 10; y += 1) {
    if (y < FIRST_YEAR || y > lastYear(n)) continue;
    const status = yearStatus(y, n);
    const label = status === "missing" ? `${y}, ${t.statusMissing}` : status === "ongoing" ? `${y}, ${t.statusOngoing}` : String(y);
    years.push(el("button", { type: "button", class: `year-btn ${status}`, id: `yb-${y}`, "data-year": y, "aria-pressed": String(y === state.year), "aria-label": label === String(y) ? null : label, tabindex: y === state.year ? "0" : "-1", text: String(y) }));
  }
  $("year-buttons").replaceChildren(...years);
  $("year-buttons").setAttribute("aria-label", fill(t.yearsLabel, { decade }));
  $("prev").disabled = state.year <= FIRST_YEAR;
  $("next").disabled = state.year >= lastYear(n);
  for (const b of document.querySelectorAll("[data-view]")) b.setAttribute("aria-pressed", String(b.dataset.view === state.view));
}

// ----- event cards -----
function eventNode(e, { headline = false } = {}) {
  const s = getSource(e.src);
  const when = el("p", { class: "when" }, el("span", { class: "date", text: formatDate(e.date, lang) }), " ", el("span", { class: `badge c-${e.cat}`, text: catName(e.cat) }), " ", el("span", { class: "region", text: regionName(e.region) }));
  const src = s ? el("p", { class: "src" }, el("span", { text: `${t.sourceLabel}: ` }), el("a", { href: `#src-${s.id}`, "data-src": s.id, text: `${s.publisher}: ${s.title}` })) : null;
  return el(
    "li",
    { class: `event imp${e.importance}${headline ? " headline" : ""} b-${e.cat}`, "data-id": e.id, id: `e-${e.id}` },
    headline ? el("p", { class: "headline-label", text: t.headline }) : null,
    when,
    el("h4", { text: e[lang].title }),
    el("p", { class: "text", text: e[lang].text }),
    src,
  );
}

// ----- the year view -----
function renderYearView() {
  const n = now();
  const y = state.year;
  const status = yearStatus(y, n);
  $("year-title").textContent = String(y);
  const badge = $("year-badge");
  badge.hidden = status !== "missing" && status !== "ongoing";
  badge.textContent = status === "missing" ? t.statusMissing : t.statusOngoing;
  badge.className = `year-badge ${status}`;
  $("year-status").hidden = status !== "ongoing";
  $("year-status").textContent = fill(t.statusOngoingLong, { year: y });
  const all = eventsOfYear(y);
  const shown = sortForYear(filterEvents(all, state.filters));
  $("missing").hidden = status !== "missing";
  if (status === "missing") {
    const latest = defaultYear(n);
    $("missing-text").textContent = fill(t.missingText, { year: y });
    $("missing-latest").textContent = fill(t.latestData, { year: latest });
    $("go-latest").textContent = fill(t.showLatest, { year: latest });
    $("go-latest").dataset.year = String(latest);
    $("count").textContent = "";
    $("year-events").replaceChildren();
    return [];
  }
  const top = shown[0]?.importance === 3 ? shown[0].id : null;
  $("year-events").replaceChildren(...shown.map((e) => eventNode(e, { headline: e.id === top })));
  $("count").textContent = shown.length ? fill(t.countYear, { shown: num(shown.length), total: num(all.length), year: y }) : fill(t.noneYear, { year: y });
  return shown;
}

// ----- the timeline view (lazily rendered per decade) -----
function renderTimelineView() {
  const n = now();
  const shown = filterEvents(EVENTS, state.filters);
  const byDecade = new Map();
  for (const e of shown) byDecade.set(e.decade, [...(byDecade.get(e.decade) ?? []), e]);
  const sections = decadeList(n).map((d) => {
    const list = byDecade.get(d) ?? [];
    const open = openDecades.has(d);
    const bodyId = `td-${d}`;
    const head = el(
      "div",
      { class: "decade-head" },
      el("h3", { text: fill(t.decadeName, { decade: d }) }),
      el("span", { class: "decade-count", text: fill(t.decadeCount, { n: num(list.length) }) }),
      el("button", { type: "button", class: "btn decade-toggle", "data-decade": d, "aria-expanded": String(open), "aria-controls": bodyId, text: fill(open ? t.hideDecade : t.showDecade, { decade: d }) }),
    );
    const body = el("div", { class: "decade-body", id: bodyId });
    body.hidden = !open;
    if (open) {
      for (let y = d; y < d + 10; y += 1) {
        if (y < FIRST_YEAR || y > lastYear(n)) continue;
        const events = list.filter((e) => e.year === y);
        const status = yearStatus(y, n);
        if (!events.length && !(status === "missing" && !filtersActive())) continue;
        const h = el("h4", { class: "t-year", id: `ty-${y}`, tabindex: "-1" }, el("span", { text: String(y) }));
        if (status === "missing" || status === "ongoing") h.append(" ", el("span", { class: `year-badge ${status}`, text: status === "missing" ? t.statusMissing : t.statusOngoing }));
        body.append(h, events.length ? el("ol", { class: "events" }, ...sortForYear(events).map((e) => eventNode(e))) : el("p", { class: "missing-line", text: fill(t.missingText, { year: y }) }));
      }
    }
    return el("section", { class: `decade${list.length ? "" : " empty"}`, "data-decade": d }, head, body);
  });
  $("decade-list").replaceChildren(...sections);
  $("count").textContent = shown.length ? fill(t.countAll, { shown: num(shown.length), total: num(EVENTS.length) }) : t.none;
  return shown;
}

// ----- table of what is shown -----
function renderTable(events, caption) {
  const wrap = $("table-wrap");
  wrap.hidden = !tableOpen;
  $("table-toggle").setAttribute("aria-expanded", String(tableOpen));
  $("table-toggle").textContent = tableOpen ? t.hideTable : t.showTable;
  if (!tableOpen) {
    wrap.replaceChildren();
    return;
  }
  const head = el("tr", {}, ...[t.tableDate, t.tableEvent, t.tableCat, t.tableRegion].map((h) => el("th", { scope: "col", text: h })));
  const rows = [...events].sort((a, b) => a.year - b.year || (a.month ?? 13) - (b.month ?? 13) || (a.day ?? 32) - (b.day ?? 32)).map((e) => el("tr", { "data-id": e.id }, el("td", { text: formatDate(e.date, lang) }), el("th", { scope: "row", text: e[lang].title }), el("td", { text: catName(e.cat) }), el("td", { text: regionName(e.region) })));
  wrap.replaceChildren(el("table", { class: "data" }, el("caption", { text: caption }), el("thead", {}, head), el("tbody", {}, ...rows)));
}

function renderMain() {
  const isYear = state.view === "year";
  $("year-view").hidden = !isYear;
  $("timeline-view").hidden = isYear;
  const shown = isYear ? renderYearView() : renderTimelineView();
  renderTable(shown, isYear ? fill(t.tableCaptionYear, { year: state.year }) : t.tableCaptionAll);
  $("table-toggle").hidden = shown.length === 0;
}

// ----- overview chart -----
function renderOverview() {
  const counts = countsByDecade(EVENTS);
  const decades = [...counts.keys()].sort((a, b) => a - b);
  const max = Math.max(...decades.map((d) => counts.get(d).total));
  $("overview-summary").textContent = fill(t.overviewSummary, { n: num(EVENTS.length), first: FIRST_YEAR, last: LAST_DATA_YEAR });
  $("legend").replaceChildren(...CATEGORIES.map((c) => el("li", {}, el("span", { class: `dot c-${c}`, "aria-hidden": "true" }), el("span", { text: catName(c) }))));
  const chart = $("chart");
  chart.setAttribute("aria-label", t.chartLabel);
  chart.replaceChildren(
    ...decades.map((d) => {
      const row = counts.get(d);
      const bar = svg("svg", { viewBox: "0 0 100 10", preserveAspectRatio: "none", class: "bar", "aria-hidden": "true", focusable: "false" });
      let x = 0;
      for (const c of CATEGORIES) {
        const w = (row.byCat[c] / max) * 100;
        if (w > 0) bar.append(svg("rect", { x: x.toFixed(3), y: 0, width: w.toFixed(3), height: 10, class: `c-${c}` }));
        x += w;
      }
      return el("div", { class: "chart-row" }, el("span", { class: "chart-label", text: fill(t.decadeName, { decade: d }) }), bar, el("span", { class: "chart-total", text: num(row.total) }));
    }),
  );
  const open = $("chart-toggle").getAttribute("aria-expanded") === "true";
  $("chart-toggle").textContent = open ? t.hideTable : t.showTable;
  const head = el("tr", {}, el("th", { scope: "col", text: t.decadeCol }), ...CATEGORIES.map((c) => el("th", { scope: "col", text: catName(c) })), el("th", { scope: "col", text: "Σ" }));
  const rows = decades.map((d) => el("tr", {}, el("th", { scope: "row", text: fill(t.decadeName, { decade: d }) }), ...CATEGORIES.map((c) => el("td", { text: num(counts.get(d).byCat[c]) })), el("td", { text: num(counts.get(d).total) })));
  $("chart-table").replaceChildren(el("table", { class: "data" }, el("caption", { text: t.overviewTitle }), el("thead", {}, head), el("tbody", {}, ...rows)));
}

// ----- on this day -----
function renderOnThisDay() {
  const n = now();
  const list = onThisDay(n);
  $("otd").hidden = list.length === 0;
  if (!list.length) return;
  $("otd-title").textContent = fill(t.onThisDay, { date: formatDayMonth(n.getMonth() + 1, n.getDate(), lang) });
  $("otd-list").replaceChildren(...list.map((e) => el("li", {}, el("button", { type: "button", class: "linkish", "data-goto": e.year, "data-id": e.id, text: `${e.year}: ${e[lang].title}` }))));
}

// ----- sources -----
function renderSources() {
  const used = new Set(EVENTS.map((e) => e.src));
  $("source-list").replaceChildren(
    ...SOURCES.filter((s) => used.has(s.id)).map((s) => {
      const link = isSafeUrl(s.url) ? el("a", { href: s.url, rel: "noopener noreferrer", text: s.title }) : el("span", { text: s.title });
      return el("li", { id: `src-${s.id}`, tabindex: "-1" }, link, el("span", { text: ` – ${s.publisher}, ${s.year}.` }));
    }),
  );
}

function renderAll() {
  applyStaticText();
  renderPicker();
  renderMain();
  renderOverview();
  renderOnThisDay();
  renderSources();
}

// ----- hash -----
function applyHash({ first = false } = {}) {
  const parsed = parseHash(window.location.hash, now());
  if (parsed.plain) return false;
  if (parsed.invalid.length) showNotice(fill(t.badHash, { keys: parsed.invalid.join(", ") }));
  const s = parsed.state;
  if (parsed.given.includes("y")) state.year = s.y;
  if (parsed.given.includes("v")) state.view = s.v;
  const filterKeys = ["c", "r", "hl", "q"];
  if (filterKeys.some((k) => parsed.given.includes(k)) || !first) state.filters = { cats: s.c, region: s.r, hl: s.hl, q: s.q };
  return true;
}

// ----- events -----
function moveYear(delta) {
  setYear(state.year + delta, { focus: true });
}

function bind() {
  for (const b of document.querySelectorAll("[data-ui-lang]")) b.addEventListener("click", () => setLang(b.dataset.uiLang));
  $("notice-close").addEventListener("click", () => {
    $("notice").hidden = true;
  });
  $("decades").addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-decade]");
    if (!b) return;
    const d = Number(b.dataset.decade);
    const target = d === decadeOf(state.year) ? state.year : Math.max(d, FIRST_YEAR);
    setYear(target);
    b.focus();
  });
  $("year-buttons").addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-year]");
    if (b) setYear(Number(b.dataset.year), { focus: true });
  });
  $("year-buttons").addEventListener("keydown", (ev) => {
    const keys = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1, PageUp: -10, PageDown: 10 };
    if (Object.hasOwn(keys, ev.key)) {
      ev.preventDefault();
      moveYear(keys[ev.key]);
    } else if (ev.key === "Home" || ev.key === "End") {
      ev.preventDefault();
      const d = decadeOf(state.year);
      setYear(ev.key === "Home" ? Math.max(d, FIRST_YEAR) : Math.min(d + 9, lastYear(now())), { focus: true });
    }
  });
  $("prev").addEventListener("click", () => setYear(state.year - 1));
  $("next").addEventListener("click", () => setYear(state.year + 1));
  $("today").addEventListener("click", () => setYear(currentYear(now())));
  $("go-latest").addEventListener("click", () => setYear(Number($("go-latest").dataset.year)));
  for (const b of document.querySelectorAll("[data-view]")) {
    b.addEventListener("click", () => {
      state.view = b.dataset.view;
      if (state.view === "timeline") openDecades.add(decadeOf(state.year));
      update();
    });
  }
  const onFilter = () => {
    state.filters = readFilters();
    update();
  };
  $("filters").addEventListener("change", onFilter);
  $("f-q").addEventListener("input", onFilter);
  $("filters").addEventListener("submit", (ev) => ev.preventDefault());
  $("reset").addEventListener("click", () => {
    state.filters = { ...DEFAULT_FILTERS, cats: [] };
    renderFilterControls();
    update();
    say(t.reset);
  });
  $("decade-list").addEventListener("click", (ev) => {
    const b = ev.target.closest("button.decade-toggle");
    if (!b) return;
    const d = Number(b.dataset.decade);
    if (openDecades.has(d)) openDecades.delete(d);
    else openDecades.add(d);
    renderMain();
    document.querySelector(`button.decade-toggle[data-decade="${d}"]`)?.focus();
  });
  $("open-all").addEventListener("click", () => {
    for (const d of decadeList(now())) openDecades.add(d);
    renderMain();
  });
  $("close-all").addEventListener("click", () => {
    openDecades.clear();
    renderMain();
  });
  $("table-toggle").addEventListener("click", () => {
    tableOpen = !tableOpen;
    renderMain();
  });
  $("chart-toggle").addEventListener("click", () => {
    const open = $("chart-toggle").getAttribute("aria-expanded") !== "true";
    $("chart-toggle").setAttribute("aria-expanded", String(open));
    $("chart-table").hidden = !open;
    $("chart-toggle").textContent = open ? t.hideTable : t.showTable;
  });
  $("otd-list").addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-goto]");
    if (!b) return;
    state.view = "year";
    setYear(Number(b.dataset.goto));
    $(`e-${b.dataset.id}`)?.scrollIntoView({ block: "center" });
  });
  // A source link in an event moves focus to the source in the list.
  document.addEventListener("click", (ev) => {
    const a = ev.target.closest("a[data-src]");
    if (!a) return;
    const target = $(`src-${a.dataset.src}`);
    if (!target) return;
    ev.preventDefault();
    target.scrollIntoView({ block: "center" });
    target.focus();
  });
  window.addEventListener("hashchange", () => {
    if (applyHash()) {
      renderFilterControls();
      update({ hash: false });
    }
  });
}

function start() {
  lang = pickUiLang(store.get(KEYS.lang), navigator.languages);
  t = UI[lang];
  const stored = parseFilters(store.get(KEYS.filters));
  if (stored.status === "corrupt") {
    store.set(KEYS.backup, String(store.get(KEYS.filters)).slice(0, 5000));
    store.set(KEYS.filters, serialiseFilters(DEFAULT_FILTERS));
  }
  state.filters = stored.filters;
  state.view = parseView(store.get(KEYS.view));
  state.year = defaultYear(now());
  const fromHash = applyHash({ first: true });
  state.year = clampYear(state.year, now());
  openDecades.add(decadeOf(state.year));
  renderFilterControls();
  bind();
  renderAll();
  if (fromHash) writeHash();
  if (stored.status === "corrupt") showNotice(t.storageReset);
  document.documentElement.dataset.ready = "true";
}

start();
