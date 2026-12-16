// Network documentation: renders the content in Swedish or English and wires up the
// category filter, search, table of contents with scroll-spy, theme, copy buttons and the
// mobile drawer. All text goes into the DOM as text nodes.
import { ALL, ALL_ICON, CATEGORIES, isCategory, parseCat, urlWithCat } from "./categories.js";
import { CONTENT, UI } from "./i18n.js";
import { LANGS, LANG_KEY, THEME_KEY, effectiveTheme, pickLang, pickTheme, readStored, writeStored } from "./prefs.js";
import { renderSection } from "./render.js";
import { WORDS_PER_MINUTE, countWords, readingMinutes, sectionText } from "./richtext.js";
import { buildIndex, search, splitByRanges } from "./search.js";

const $ = (id) => document.getElementById(id);
const root = document.documentElement;

const els = {
  skip: document.querySelector(".skip"),
  topbar: $("topbar"),
  menuBtn: $("menu-btn"),
  closeBtn: $("close-btn"),
  sidebar: $("sidebar"),
  overlay: $("overlay"),
  main: $("main"),
  toc: $("toc"),
  sections: $("sections"),
  catList: $("cat-list"),
  quickList: $("quick-list"),
  catLabel: $("cat-label"),
  bannerIcon: $("banner-icon"),
  bannerMeta: $("banner-meta"),
  tocList: $("toc-list"),
  tocCount: $("toc-count"),
  readTime: $("read-time"),
  readNote: $("read-note"),
  input: $("search-input"),
  panel: $("search-panel"),
  results: $("search-results"),
  status: $("search-status"),
  live: $("search-live"),
  themeBtn: $("theme-btn"),
  themeLabel: $("theme-label"),
  langButtons: [...document.querySelectorAll("[data-lang]")],
};

const storage = (() => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
})();

const media = {
  reducedMotion: matchMedia("(prefers-reduced-motion: reduce)"),
  wide: matchMedia("(min-width: 860px)"),
  dark: matchMedia("(prefers-color-scheme: dark)"),
};

const state = {
  lang: pickLang(readStored(storage, LANG_KEY), navigator.languages),
  theme: pickTheme(readStored(storage, THEME_KEY)),
  cat: parseCat(location.search),
  activeId: null,
  pendingTarget: null,
  results: [],
  activeIndex: -1,
  drawerOpen: false,
};

/** id -> { node, section } for the current language. */
const sections = new Map();
/** copy button -> { status, pre, text, timer } */
const copyTargets = new WeakMap();
const indexByLang = {};
const wordsByLang = {};

const ui = () => UI[state.lang];

// --- static text ------------------------------------------------------------------------
function applyStaticText() {
  const text = ui();
  root.lang = state.lang;
  document.title = text.docTitle;
  for (const node of document.querySelectorAll("[data-i18n]")) {
    const value = text[node.dataset.i18n];
    if (typeof value === "string") node.textContent = value;
  }
  for (const node of document.querySelectorAll("[data-i18n-label]")) {
    const value = text[node.dataset.i18nLabel];
    if (typeof value === "string") node.setAttribute("aria-label", value);
  }
  for (const node of document.querySelectorAll("[data-i18n-placeholder]")) {
    const value = text[node.dataset.i18nPlaceholder];
    if (typeof value === "string") node.placeholder = value;
  }
  for (const button of els.langButtons) button.setAttribute("aria-pressed", String(button.dataset.lang === state.lang));
  els.readNote.textContent = text.readTimeNote(WORDS_PER_MINUTE);
  updateThemeButton();
}

// --- sidebar ------------------------------------------------------------------------------
function counts() {
  const map = new Map();
  for (const section of CONTENT[state.lang]) map.set(section.cat, (map.get(section.cat) ?? 0) + 1);
  return map;
}

function renderCategories() {
  const text = ui();
  const perCat = counts();
  const items = [{ key: ALL, icon: ALL_ICON, label: text.allSections, count: CONTENT[state.lang].length }];
  for (const cat of CATEGORIES) items.push({ key: cat.key, icon: cat.icon, label: text.cats[cat.key], count: perCat.get(cat.key) ?? 0 });
  const nodes = items.map((item) => {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cat-btn";
    button.dataset.cat = item.key;
    const icon = document.createElement("span");
    icon.className = "cat-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = item.icon;
    const label = document.createElement("span");
    label.className = "cat-label";
    label.textContent = item.label;
    const count = document.createElement("span");
    count.className = "cat-count";
    count.textContent = `(${item.count})`;
    button.append(icon, label, " ", count);
    li.append(button);
    return li;
  });
  els.catList.replaceChildren(...nodes);
  syncCategoryButtons();
}

function renderQuickNav() {
  const nodes = ui().quickNav
    .filter(([id]) => CONTENT[state.lang].some((s) => s.id === id))
    .map(([id, label]) => {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = `#${id}`;
      a.dataset.target = id;
      a.textContent = label;
      li.append(a);
      return li;
    });
  els.quickList.replaceChildren(...nodes);
}

function syncCategoryButtons() {
  for (const button of els.catList.querySelectorAll(".cat-btn")) button.setAttribute("aria-pressed", String(button.dataset.cat === state.cat));
}

// --- content ------------------------------------------------------------------------------
const scrollObserver = new ResizeObserver((entries) => {
  for (const entry of entries) updateScroller(entry.target);
});

/** Wide tables and diagrams scroll in their own box; that box is focusable and named only when it scrolls. */
function updateScroller(box) {
  if (box.scrollWidth > box.clientWidth + 1) {
    box.tabIndex = 0;
    box.setAttribute("role", "region");
    box.setAttribute("aria-label", box.dataset.label ?? "");
  } else {
    box.removeAttribute("tabindex");
    box.removeAttribute("role");
    box.removeAttribute("aria-label");
  }
}

function renderContent() {
  scrollObserver.disconnect();
  sections.clear();
  const text = ui();
  const nodes = [];
  for (const section of CONTENT[state.lang]) {
    const { node, copies } = renderSection(section, text);
    for (const copy of copies) copyTargets.set(copy.button, { ...copy, timer: 0 });
    sections.set(section.id, { node, section });
    nodes.push(node);
  }
  els.sections.replaceChildren(...nodes);
  for (const box of els.sections.querySelectorAll(".scroll-x")) scrollObserver.observe(box);
}

function wordsFor(id) {
  if (!wordsByLang[state.lang]) {
    wordsByLang[state.lang] = new Map(CONTENT[state.lang].map((s) => [s.id, countWords(`${s.title} ${sectionText(s)}`)]));
  }
  return wordsByLang[state.lang].get(id) ?? 0;
}

function searchIndex() {
  indexByLang[state.lang] ??= buildIndex(CONTENT[state.lang]);
  return indexByLang[state.lang];
}

function visibleSections() {
  return [...sections.values()].filter(({ node }) => !node.hidden);
}

/** Shows the sections of one category (or all), updates the URL, banner and table of contents. */
function applyCategory(cat, { updateUrl = true } = {}) {
  state.cat = isCategory(cat) ? cat : ALL;
  for (const { node, section } of sections.values()) node.hidden = state.cat !== ALL && section.cat !== state.cat;
  syncCategoryButtons();
  const text = ui();
  const meta = CATEGORIES.find((c) => c.key === state.cat);
  els.catLabel.textContent = meta ? text.cats[meta.key] : text.allSections;
  els.bannerIcon.textContent = meta ? meta.icon : ALL_ICON;
  if (updateUrl) {
    const next = urlWithCat(location.href, state.cat);
    if (next !== location.href) history.replaceState(history.state, "", next);
  }
  buildToc();
  updateSpy();
}

function buildToc() {
  const text = ui();
  const visible = visibleSections();
  const items = visible.map(({ section }) => {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = `#${section.id}`;
    a.dataset.target = section.id;
    a.textContent = section.title;
    li.append(a);
    return li;
  });
  els.tocList.replaceChildren(...items);
  const words = visible.reduce((sum, { section }) => sum + wordsFor(section.id), 0);
  const count = text.sectionCount(visible.length);
  const time = text.readTime(readingMinutes(words));
  els.tocCount.textContent = count;
  els.readTime.textContent = time;
  els.bannerMeta.textContent = `${count} · ${time}`;
  markActive(state.activeId);
}

// --- scroll-spy -----------------------------------------------------------------------------
function headerOffset() {
  return getComputedStyle(els.topbar).position === "sticky" ? els.topbar.getBoundingClientRect().height : 0;
}

function updateHeaderVar() {
  root.style.setProperty("--header-h", `${Math.round(headerOffset())}px`);
}

function computeActive() {
  const visible = visibleSections();
  if (!visible.length) return null;
  const scroller = document.scrollingElement;
  const atBottom = Math.ceil(scroller.scrollTop + window.innerHeight) >= scroller.scrollHeight - 2;
  if (atBottom && state.pendingTarget) {
    const target = sections.get(state.pendingTarget)?.node;
    if (target && !target.hidden) {
      const rect = target.getBoundingClientRect();
      if (rect.top < window.innerHeight && rect.bottom > 0) return state.pendingTarget;
    }
  }
  const line = headerOffset() + 64;
  let active = visible[0].section.id;
  for (const { node, section } of visible) {
    if (node.getBoundingClientRect().top <= line) active = section.id;
    else break;
  }
  return active;
}

function markActive(id) {
  for (const list of [els.tocList, els.quickList]) {
    for (const a of list.querySelectorAll("a[data-target]")) {
      if (a.dataset.target === id) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    }
  }
  const current = els.tocList.querySelector('a[aria-current="true"]');
  if (current) keepInView(els.toc, current);
}

/** Scrolls a container (not the page) so that a child is visible. */
function keepInView(container, child) {
  if (container.scrollHeight <= container.clientHeight) return;
  const box = container.getBoundingClientRect();
  const rect = child.getBoundingClientRect();
  if (rect.top < box.top + 40) container.scrollTop -= box.top + 40 - rect.top;
  else if (rect.bottom > box.bottom - 40) container.scrollTop += rect.bottom - (box.bottom - 40);
}

function updateSpy() {
  const id = computeActive();
  if (id !== state.activeId) {
    state.activeId = id;
    markActive(id);
  }
}

let spyQueued = false;
function queueSpy() {
  if (spyQueued) return;
  spyQueued = true;
  requestAnimationFrame(() => {
    spyQueued = false;
    updateSpy();
  });
}

// --- navigation -------------------------------------------------------------------------------
/** Scrolls to a section (showing all sections if its category is hidden) and focuses its heading. */
function jumpTo(id, { focus = true, smooth = true } = {}) {
  const entry = sections.get(id);
  if (!entry) return;
  if (entry.node.hidden) applyCategory(ALL);
  state.pendingTarget = id;
  const behavior = smooth && !media.reducedMotion.matches ? "smooth" : "auto";
  entry.node.scrollIntoView({ block: "start", behavior });
  if (focus) entry.node.querySelector(".section-title")?.focus({ preventScroll: true });
  const url = new URL(location.href);
  url.hash = id;
  history.replaceState(history.state, "", url.toString());
  state.activeId = id;
  markActive(id);
}

/** Only hashes that name a known section are followed. */
function sectionFromHash(hash) {
  if (typeof hash !== "string" || !hash.startsWith("#") || hash.length > 64) return null;
  let id;
  try {
    id = decodeURIComponent(hash.slice(1));
  } catch {
    return null;
  }
  return sections.has(id) ? id : null;
}

function onNavLinkClick(event) {
  const a = event.target.closest("a[data-target]");
  if (!a || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (state.drawerOpen) closeDrawer({ returnFocus: false });
  jumpTo(a.dataset.target);
}

// --- language ----------------------------------------------------------------------------------
/** Where the reader is: the current section and how far into it the top of the view is. */
function captureAnchor() {
  const id = computeActive();
  const node = id && sections.get(id)?.node;
  if (!node) return null;
  const rect = node.getBoundingClientRect();
  const line = headerOffset();
  const fraction = rect.height > 0 ? Math.min(1, Math.max(0, (line - rect.top) / rect.height)) : 0;
  return { id, fraction, atTop: document.scrollingElement.scrollTop < 2 };
}

function restoreAnchor(anchor) {
  if (!anchor || anchor.atTop) return;
  const node = sections.get(anchor.id)?.node;
  if (!node || node.hidden) return;
  const rect = node.getBoundingClientRect();
  const target = document.scrollingElement.scrollTop + rect.top - headerOffset() + anchor.fraction * rect.height;
  window.scrollTo({ top: Math.max(0, target), behavior: "auto" });
  state.pendingTarget = anchor.id;
}

function setLang(lang) {
  if (!LANGS.includes(lang) || lang === state.lang) return;
  const anchor = captureAnchor();
  const wasOpen = !els.panel.hidden;
  const activeResult = state.results[state.activeIndex]?.id ?? null;
  state.lang = lang;
  writeStored(storage, LANG_KEY, lang);
  applyStaticText();
  renderCategories();
  renderQuickNav();
  renderContent();
  applyCategory(state.cat, { updateUrl: false });
  updateHeaderVar();
  restoreAnchor(anchor);
  state.activeId = null;
  updateSpy();
  if (wasOpen) {
    runSearch();
    const index = state.results.findIndex((r) => r.id === activeResult);
    if (index >= 0) setActiveResult(index);
  }
}

// --- theme --------------------------------------------------------------------------------------
function applyTheme() {
  if (state.theme) root.dataset.theme = state.theme;
  else delete root.dataset.theme;
  updateThemeButton();
}

function updateThemeButton() {
  const current = effectiveTheme(state.theme, media.dark.matches);
  els.themeBtn.dataset.mode = current;
  els.themeLabel.textContent = current === "dark" ? ui().themeToLight : ui().themeToDark;
}

function toggleTheme() {
  state.theme = effectiveTheme(state.theme, media.dark.matches) === "dark" ? "light" : "dark";
  writeStored(storage, THEME_KEY, state.theme);
  applyTheme();
}

// --- search ---------------------------------------------------------------------------------------
function appendMarked(parent, text, ranges) {
  for (const part of splitByRanges(text, ranges)) {
    if (part.mark) {
      const mark = document.createElement("mark");
      mark.textContent = part.text;
      parent.append(mark);
    } else parent.append(part.text);
  }
}

function renderResult(result, index) {
  const text = ui();
  const li = document.createElement("li");
  li.id = `result-${result.id}`;
  li.className = "result";
  li.setAttribute("role", "option");
  li.setAttribute("aria-selected", "false");
  li.dataset.index = String(index);
  const icon = document.createElement("span");
  icon.className = "result-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = result.icon;
  const body = document.createElement("span");
  body.className = "result-body";
  const title = document.createElement("span");
  title.className = "result-title";
  appendMarked(title, result.title, result.titleRanges);
  const cat = document.createElement("span");
  cat.className = "result-cat";
  cat.textContent = text.cats[result.cat] ?? "";
  const snippet = document.createElement("span");
  snippet.className = "result-snippet";
  appendMarked(snippet, result.snippet.text, result.snippet.ranges);
  body.append(title, cat, snippet);
  li.append(icon, body);
  return li;
}

function openResults() {
  els.panel.hidden = false;
  els.input.setAttribute("aria-expanded", "true");
}

function closeResults() {
  els.panel.hidden = true;
  els.input.setAttribute("aria-expanded", "false");
  els.input.removeAttribute("aria-activedescendant");
  state.activeIndex = -1;
}

function runSearch() {
  const query = els.input.value.trim();
  if (!query) {
    state.results = [];
    els.results.replaceChildren();
    els.live.textContent = "";
    closeResults();
    return;
  }
  const text = ui();
  state.results = search(searchIndex(), query);
  state.activeIndex = -1;
  els.input.removeAttribute("aria-activedescendant");
  els.results.replaceChildren(...state.results.map(renderResult));
  els.results.hidden = state.results.length === 0;
  const message = state.results.length ? text.resultCount(state.results.length) : text.noResults(query.slice(0, 100));
  els.status.textContent = message;
  els.live.textContent = message;
  openResults();
}

function setActiveResult(index) {
  const options = [...els.results.querySelectorAll('[role="option"]')];
  if (!options.length) return;
  const count = options.length;
  state.activeIndex = ((index % count) + count) % count;
  options.forEach((option, i) => option.setAttribute("aria-selected", String(i === state.activeIndex)));
  const active = options[state.activeIndex];
  els.input.setAttribute("aria-activedescendant", active.id);
  keepInView(els.panel, active);
}

function chooseResult(index) {
  const result = state.results[index];
  if (!result) return;
  els.input.value = "";
  els.live.textContent = "";
  state.results = [];
  els.results.replaceChildren();
  closeResults();
  applyCategory(result.cat);
  jumpTo(result.id);
}

function onSearchKeydown(event) {
  if (event.isComposing) return;
  const open = !els.panel.hidden;
  switch (event.key) {
    case "ArrowDown":
      event.preventDefault();
      if (!open) runSearch();
      if (state.results.length) setActiveResult(state.activeIndex + 1);
      break;
    case "ArrowUp":
      event.preventDefault();
      if (!open) runSearch();
      if (state.results.length) setActiveResult(state.activeIndex < 0 ? -1 : state.activeIndex - 1);
      break;
    case "Enter":
      if (!els.input.value.trim()) return;
      event.preventDefault();
      if (!open) runSearch();
      if (state.results.length) chooseResult(state.activeIndex >= 0 ? state.activeIndex : 0);
      break;
    case "Escape":
      event.preventDefault();
      if (open) closeResults();
      else {
        els.input.value = "";
        runSearch();
      }
      break;
    case "Tab":
      closeResults();
      break;
    default:
      break;
  }
}

function isTypingTarget(node) {
  if (!(node instanceof Element)) return false;
  if (node.isContentEditable) return true;
  const tag = node.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag !== "INPUT") return false;
  return !["button", "checkbox", "radio", "submit", "reset", "range", "color", "file", "image"].includes(node.type);
}

function onGlobalKeydown(event) {
  if (event.defaultPrevented || event.isComposing) return;
  if (state.drawerOpen) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeDrawer();
    }
    return;
  }
  if (isTypingTarget(event.target)) return;
  const k = event.key;
  const ctrlK = (k === "k" || k === "K") && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey;
  const slash = k === "/" && !event.ctrlKey && !event.metaKey && !event.altKey;
  if (ctrlK || slash) {
    event.preventDefault();
    els.input.focus();
    els.input.select();
  }
}

// --- copy -----------------------------------------------------------------------------------------
async function copyDiagram(target) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(target.text);
      return true;
    }
  } catch {
    // Fall back to selecting the text below.
  }
  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(target.pre);
  selection.removeAllRanges();
  selection.addRange(range);
  let ok = false;
  try {
    ok = document.execCommand("copy") === true;
  } catch {
    ok = false;
  }
  if (ok) selection.removeAllRanges();
  return ok;
}

async function onCopyClick(event) {
  const button = event.target.closest(".copy-btn");
  const target = button && copyTargets.get(button);
  if (!target) return;
  const ok = await copyDiagram(target);
  const text = ui();
  clearTimeout(target.timer);
  target.status.textContent = ok ? text.copied : text.copyFailed;
  target.status.classList.toggle("is-error", !ok);
  if (ok) target.timer = setTimeout(() => (target.status.textContent = ""), 4000);
}

// --- drawer -----------------------------------------------------------------------------------------
const background = () => [els.skip, els.topbar, els.main, els.toc];

function openDrawer() {
  if (media.wide.matches || state.drawerOpen) return;
  closeResults();
  state.drawerOpen = true;
  els.sidebar.classList.add("is-open");
  els.overlay.hidden = false;
  els.menuBtn.setAttribute("aria-expanded", "true");
  for (const node of background()) node.inert = true;
  root.classList.add("drawer-open");
  els.closeBtn.focus();
}

function closeDrawer({ returnFocus = true } = {}) {
  if (!state.drawerOpen) return;
  state.drawerOpen = false;
  els.sidebar.classList.remove("is-open");
  els.overlay.hidden = true;
  els.menuBtn.setAttribute("aria-expanded", "false");
  for (const node of background()) node.inert = false;
  root.classList.remove("drawer-open");
  if (returnFocus) els.menuBtn.focus();
}

// --- start ------------------------------------------------------------------------------------------
function followHash({ focus }) {
  const id = sectionFromHash(location.hash);
  if (id) jumpTo(id, { focus, smooth: false });
}

function init() {
  applyTheme();
  applyStaticText();
  renderCategories();
  renderQuickNav();
  renderContent();
  updateHeaderVar();
  applyCategory(state.cat);
  followHash({ focus: false });

  els.langButtons.forEach((button) => button.addEventListener("click", () => setLang(button.dataset.lang)));
  els.themeBtn.addEventListener("click", toggleTheme);
  media.dark.addEventListener("change", updateThemeButton);

  els.catList.addEventListener("click", (event) => {
    const button = event.target.closest(".cat-btn");
    if (!button) return;
    applyCategory(button.dataset.cat);
    state.pendingTarget = null;
    // A section hash from an earlier jump no longer describes what is shown.
    if (location.hash) history.replaceState(history.state, "", `${location.pathname}${location.search}`);
    if (state.drawerOpen) closeDrawer();
    if (els.main.getBoundingClientRect().top < 0) els.main.scrollIntoView({ block: "start", behavior: media.reducedMotion.matches ? "auto" : "smooth" });
  });
  els.quickList.addEventListener("click", onNavLinkClick);
  els.tocList.addEventListener("click", onNavLinkClick);
  els.sections.addEventListener("click", onCopyClick);

  els.input.addEventListener("input", runSearch);
  els.input.addEventListener("keydown", onSearchKeydown);
  els.input.addEventListener("focus", () => {
    if (els.input.value.trim() && els.panel.hidden) runSearch();
  });
  els.results.addEventListener("mousedown", (event) => event.preventDefault());
  els.results.addEventListener("click", (event) => {
    const option = event.target.closest('[role="option"]');
    if (option) chooseResult(Number(option.dataset.index));
  });
  document.addEventListener("pointerdown", (event) => {
    if (!els.panel.hidden && !event.target.closest(".search")) closeResults();
  });
  document.addEventListener("keydown", onGlobalKeydown);

  els.menuBtn.addEventListener("click", () => (state.drawerOpen ? closeDrawer() : openDrawer()));
  els.closeBtn.addEventListener("click", () => closeDrawer());
  els.overlay.addEventListener("click", () => closeDrawer());
  media.wide.addEventListener("change", () => {
    if (media.wide.matches) closeDrawer({ returnFocus: false });
    updateHeaderVar();
  });

  window.addEventListener("scroll", queueSpy, { passive: true });
  window.addEventListener("resize", () => {
    updateHeaderVar();
    queueSpy();
  });
  new ResizeObserver(updateHeaderVar).observe(els.topbar);
  window.addEventListener("hashchange", () => followHash({ focus: true }));
  root.classList.add("is-ready");
}

init();
