// Entry point: the state, the language, the address bar, storage, the notices and the entry dialog.
// The timeline is drawn by timeline.js and the other sections by sections.js.
import { ENTRIES, getEntry, getExtinction } from "./data/index.js?v=f7e941184f";
import { unitPath } from "./data/units.js?v=f7e941184f";
import { getSource, isSafeUrl } from "./sources.js?v=f7e941184f";
import { $, h, icon } from "./dom.js?v=f7e941184f";
import { expand, EARTH_AGE } from "./facts.js?v=f7e941184f";
import { age, ageRange, ago, clock, duration, num } from "./format.js?v=f7e941184f";
import { UI, fill, pickUiLang } from "./i18n.js?v=f7e941184f";
import { filterEntries } from "./logic.js?v=f7e941184f";
import { KEYS, emptyProgress, formatProgress, parseProgress } from "./storage.js?v=f7e941184f";
import { around, clockParts, secondOfDay, secondsLeft } from "./time.js?v=f7e941184f";
import { defaultState, formatHash, parseHash, plainTarget } from "./urlstate.js?v=f7e941184f";
import { CATEGORY_ICONS, createTimeline } from "./timeline.js?v=f7e941184f";
import { createSections } from "./sections.js?v=f7e941184f";

// ---- Storage: falls back to memory when the browser says no -------------------------------------
const memory = new Map();
const load = (key) => { try { return window.localStorage.getItem(key); } catch { return memory.get(key) ?? null; } };
const save = (key, value) => { memory.set(key, value); try { window.localStorage.setItem(key, value); } catch { /* kept in memory */ } };

const app = { state: defaultState(), lang: pickUiLang(load(KEYS.lang), navigator.languages), progress: emptyProgress() };
app.t = () => UI[app.lang];
app.text = (template, values) => fill(expand(template, app.lang), values);
app.visible = () => filterEntries(ENTRIES, app.state, app.lang);
app.saveProgress = () => save(KEYS.progress, formatProgress(app.progress));

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
app.calm = () => reduced.matches;

// ---- Messages ----------------------------------------------------------------------------------
app.say = (text) => { $("status").textContent = text; };
let notices = [];
function showNotices() {
  const t = app.t();
  $("notice").hidden = notices.length === 0;
  $("notice-text").textContent = notices.map(({ key, values }) => fill(t[key], values)).join(" ");
}
function notify(key, values = {}) { notices = [...notices.filter((n) => n.key !== key), { key, values }]; showNotices(); }
$("notice-close").addEventListener("click", () => { notices = []; showNotices(); $("main").focus({ preventScroll: true }); });

// ---- The address bar ---------------------------------------------------------------------------
let written = null;
let writing = 0;
function writeHash() {
  // A plain link such as #sources stays in the address bar until something is changed.
  const hash = formatHash(app.state);
  if (hash === written) return;
  written = hash;
  try { history.replaceState(null, "", hash || location.pathname + location.search); } catch { /* too many changes at once: the next one gets through */ }
}
/** Call after a change of state. Waits a moment, so that dragging does not flood the browser. */
app.changed = () => { window.clearTimeout(writing); writing = window.setTimeout(writeHash, 150); };

function readHash() {
  const { state, invalid, plain } = parseHash(location.hash);
  if (plain) return false;
  app.state = state;
  written = null;
  if (invalid.length) notify("badLink", { parts: invalid.join(", ") });
  return true;
}

// ---- Entry dialog ------------------------------------------------------------------------------
app.badge = (certainty) => h("span", { class: `badge ${certainty}` }, h("span", { class: `mark ${certainty}` }), ` ${app.t().certs[certainty]}`);

/** One source as a line: what it is, a link if it has one, and how it was checked. */
app.sourceLine = (id) => {
  const t = app.t();
  const source = getSource(id);
  const title = id === "memory" ? t.memorySource : source.title;
  const label = [source.by, title, source.where, source.year].filter(Boolean).join(". ");
  return h("span", {}, isSafeUrl(source.url) ? h("a", { href: source.url, text: label, rel: "noreferrer" }) : label, " ", h("span", { class: "check-tag", text: `(${t.checkShort[source.check]})` }));
};
app.sourceList = (ids) => h("ul", { class: "source-list" }, ...ids.map((id) => h("li", {}, app.sourceLine(id))));
app.fact = (term, ...content) => h("div", {}, h("dt", { text: term }), h("dd", {}, ...content));

const dialog = $("detail");
let opener = null;
function drawDetail() {
  const t = app.t();
  const { lang } = app;
  const entry = getEntry(app.state.entry);
  if (!entry) return;
  const all = app.visible();
  const list = all.includes(entry) ? all : ENTRIES;
  const at = list.indexOf(entry);
  $("detail-older").disabled = at <= 0;
  $("detail-younger").disabled = at >= list.length - 1;
  $("detail-title").textContent = entry[lang].title;
  const extinction = getExtinction(entry.id);
  const facts = h("dl", { class: "facts" },
    app.fact(t.detail.age, h("strong", { text: ago(entry.ma, lang, true) })),
    app.fact(t.detail.limits[entry.limits], ageRange(entry.older, entry.younger, lang), entry.middle ? `. ${t.detail.middle}` : ""),
    app.fact(t.detail.when, unitPath(entry.ma).map((unit) => unit[lang]).join(" › ") || "–"),
    app.fact(t.detail.clock, fill(t.detail.clockText, { clock: clock(clockParts(secondOfDay(entry.ma, EARTH_AGE))), left: duration(secondsLeft(entry.ma, EARTH_AGE), lang) })),
    app.fact(t.detail.subject, icon(CATEGORY_ICONS[entry.cat]), ` ${t.cats[entry.cat]}`),
    app.fact(t.detail.certainty, app.badge(entry.certainty), " ", t.certMeans[entry.certainty]));
  if (extinction) {
    facts.append(app.fact(t.detail.loss, `${fill(t.detail.lossText, { loss: `${num(extinction.lossFrom, lang)}–${num(extinction.lossTo, lang)}` })}. ${extinction[lang].note}`),
      app.fact(t.detail.cause, extinction[lang].cause), app.fact(t.detail.causeCert, app.badge(extinction.cause)));
  }
  $("detail-body").replaceChildren(h("p", { text: entry[lang].text }), facts, h("h3", { text: t.detail.sources }), app.sourceList([...new Set([...entry.sources, ...(extinction?.sources ?? [])])]));
}
app.open = (id, { from = null } = {}) => {
  app.state.entry = id;
  if (from) opener = from;
  drawDetail();
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  $("detail-title").focus();
  app.changed();
};
dialog.addEventListener("close", () => {
  app.state.entry = null;
  app.changed();
  const back = opener?.isConnected ? opener : opener ? document.querySelector(`[data-entry="${opener.dataset.entry}"]`) ?? $("stage") : null;
  back?.focus({ preventScroll: true });
  opener = null;
});
dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
$("detail-close").addEventListener("click", () => dialog.close());
function stepDetail(by) {
  const all = app.visible();
  const entry = getEntry(app.state.entry);
  const list = all.includes(entry) ? all : ENTRIES;
  const next = list[list.indexOf(entry) + by];
  if (next) app.open(next.id);
}
$("detail-older").addEventListener("click", () => stepDetail(-1));
$("detail-younger").addEventListener("click", () => stepDetail(1));
$("detail-show").addEventListener("click", () => {
  const entry = getEntry(app.state.entry);
  opener = null;
  dialog.close();
  // Close enough to see the entry on its own: its limits, or a small part of its age.
  const half = Math.max((entry.older - entry.younger) / 2, entry.ma * 0.08, 0.0005);
  Object.assign(app.state, { table: false, view: around(entry.ma + half, Math.max(0, entry.ma - half), app.state.scale, 0.5) });
  if (!app.visible().includes(entry)) Object.assign(app.state, { q: "", cats: [], cert: "all" });
  timeline.draw();
  $("timeline").scrollIntoView();
  $("stage").focus({ preventScroll: true });
  app.changed();
});
$("detail-scene").addEventListener("click", () => {
  app.state.then = getEntry(app.state.entry).ma;
  opener = null;
  dialog.close();
  sections.drawThen();
  $("then").scrollIntoView();
  $("then-slider").focus({ preventScroll: true });
  app.changed();
});

$("copy").addEventListener("click", async () => {
  writeHash();
  const t = app.t();
  try { await navigator.clipboard.writeText(location.href); app.say(t.copied); $("copy").textContent = t.copied; } catch { app.say(t.copyFailed); $("copy").textContent = t.copyFailed; }
  window.setTimeout(() => { $("copy").textContent = app.t().copyLink; }, 4000);
});

// ---- Language and drawing ----------------------------------------------------------------------
const timeline = createTimeline(app);
const sections = createSections(app);
app.timeline = timeline;

function translate() {
  const t = app.t();
  document.documentElement.lang = app.lang;
  document.title = t.docTitle;
  const word = (key) => key.split(".").reduce((o, part) => o[part], t);
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = word(el.dataset.i18n);
  for (const el of document.querySelectorAll("[data-i18n-label]")) el.setAttribute("aria-label", word(el.dataset.i18nLabel));
  for (const button of document.querySelectorAll("[data-ui-lang]")) button.setAttribute("aria-pressed", String(button.dataset.uiLang === app.lang));
  showNotices();
}
function drawAll() {
  translate();
  timeline.setup();
  sections.setup();
  timeline.draw();
  sections.draw();
  if (dialog.open) drawDetail();
}
for (const button of document.querySelectorAll("[data-ui-lang]")) {
  button.addEventListener("click", () => { app.lang = button.dataset.uiLang; save(KEYS.lang, app.lang); $("status").textContent = ""; drawAll(); });
}
window.addEventListener("hashchange", () => {
  if (!readHash()) return;
  if (dialog.open && !app.state.entry) dialog.close();
  drawAll();
  if (app.state.entry) app.open(app.state.entry);
});
document.addEventListener("click", (event) => {
  const button = event.target.closest?.("[data-entry]");
  if (button) app.open(button.dataset.entry, { from: button });
});

// ---- Start -------------------------------------------------------------------------------------
readHash();
const saved = parseProgress(load(KEYS.progress));
if (saved.status === "corrupt") { save(KEYS.backup, String(load(KEYS.progress)).slice(0, 4000)); notify("corrupt"); }
app.progress = saved.progress;
if (saved.status === "corrupt") app.saveProgress();
drawAll();
if (app.state.entry) app.open(app.state.entry);
else {
  const target = plainTarget(location.hash);
  if (target) document.getElementById(target)?.scrollIntoView();
}
document.documentElement.dataset.ready = "true";
