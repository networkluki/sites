// Code to art: DOM wiring for the two workshops. The visitor's code goes only into the
// tokenizer (as text), into the textarea, and, if they tick "remember", into localStorage. It is
// never evaluated, never inserted as HTML and never sent anywhere (the page makes no requests).
import { analyze } from "./analyze.js?v=b61332b924";
import { STYLES, buildArt } from "./art.js?v=b61332b924";
import { fmt, pct } from "./format.js?v=b61332b924";
import { segmentDistance } from "./geom.js?v=b61332b924";
import { fnv1a32, hex8 } from "./hash.js?v=b61332b924";
import { UI, pickLang } from "./i18n.js?v=b61332b924";
import { PALETTES, PALETTE_NAMES, SIZES, SIZE_NAMES, defaultPalette } from "./palettes.js?v=b61332b924";
import { createSim, grab, isSettled, pluckEdge, pluckThread, settle, step } from "./physics.js?v=b61332b924";
import { drawScene } from "./render.js?v=b61332b924";
import { DEFAULT_SAMPLE, SAMPLES } from "./samples.js?v=b61332b924";
import { MAX_SEED, ORB_ONLY, WEB_PARAMS, WEB_TYPES, defaultWebParams, buildWeb, nearestEdge, webScene } from "./spiderweb.js?v=b61332b924";
import { KEYS, isBackupKey, isRemembered, parseStoredCode, serialiseCode } from "./storage.js?v=b61332b924";
import { sceneToSvg } from "./svg.js?v=b61332b924";
import { KINDS, LANGUAGES, MAX_CHARS, limitInput } from "./tokenizer.js?v=b61332b924";
import { formatHash, parseHash } from "./urlstate.js?v=b61332b924";

const $ = (id) => document.getElementById(id);
const VISIBLE_KINDS = KINDS.slice(0, 6);
const PERCENT_PARAMS = new Set(["irregularity", "hub", "freezone", "broken", "dew"]);

// --- Storage (every call may throw in a locked-down browser) -----------------------------------

function read(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function forget(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Nothing to do: the value cannot be read either.
  }
}

/** Deletes everything that may hold the visitor's code: the saved copy and any backups of it. */
function forgetCode() {
  forget(KEYS.code);
  forget(KEYS.remember);
  let keys = [];
  try {
    keys = Object.keys(window.localStorage).filter(isBackupKey);
  } catch {
    // Storage cannot be listed, so it cannot be read either.
  }
  for (const key of keys) forget(key);
}

// --- Small DOM helpers -------------------------------------------------------------------------

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "text") node.textContent = value;
    else if (key === "className") node.className = value;
    else if (key in node && typeof value !== "string") node[key] = value;
    else node.setAttribute(key, value === true ? "" : value);
  }
  for (const child of children) if (child) node.append(child);
  return node;
}

const setText = (node, text) => {
  if (node.textContent !== text) node.textContent = text;
};

function randomInt(max) {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % (max + 1);
}

// --- State -------------------------------------------------------------------------------------

const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

const state = {
  lang: pickLang(read(KEYS.lang), navigator.languages),
  view: "code",
  art: { style: "web", palette: "midnight", paletteAuto: true, size: "square", variation: 0, syntax: "auto" },
  web: { ...defaultWebParams(), theme: "midnight", themeAuto: true, size: "square" },
  code: "",
  remember: false,
  analysis: null,
  artScene: null,
  graph: null,
  sim: null,
  moving: false,
  highlight: -1,
  selected: -1,
  wind: false,
  undoCode: null,
  notice: null, // { parts: [[key, ...args]], action: { label: [key, ...args], run } }
  messages: {}, // element id -> [key, ...args], re-rendered when the language changes
};

const T = () => UI[state.lang];
const textOf = ([key, ...args]) => {
  const value = T()[key];
  return typeof value === "function" ? value(...args) : value ?? "";
};

/** Shows a translatable message in a status element (kept across language changes). */
function say(id, message) {
  state.messages[id] = message;
  setText($(id), message ? textOf(message) : "");
}

// --- Canvas sizing -----------------------------------------------------------------------------

const MAX_DPR = 2;

/** Sizes a canvas to fit its wrapper and the viewport, sharp on high-DPR screens. */
function fitCanvas(canvas, wrap, W, H) {
  const avail = wrap.clientWidth;
  if (!avail) return false;
  const maxH = Math.max(220, window.innerHeight * (window.innerHeight < 560 ? 0.84 : 0.74));
  let w = avail;
  let h = (w * H) / W;
  if (h > maxH) {
    h = maxH;
    w = (h * W) / H;
  }
  w = Math.max(1, Math.floor(w));
  h = Math.max(1, Math.floor(h));
  canvas.style.setProperty("width", `${w}px`);
  canvas.style.setProperty("height", `${h}px`);
  const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
  const pw = Math.max(1, Math.round(w * dpr));
  const ph = Math.max(1, Math.round(h * dpr));
  if (canvas.width !== pw) canvas.width = pw;
  if (canvas.height !== ph) canvas.height = ph;
  return true;
}

// --- Static text and language ------------------------------------------------------------------

function applyStaticText() {
  const t = T();
  document.documentElement.lang = state.lang;
  document.title = t.docTitle;
  for (const node of document.querySelectorAll("[data-i18n]")) {
    const value = t[node.dataset.i18n];
    if (typeof value === "string") setText(node, value);
  }
  for (const node of document.querySelectorAll("[data-i18n-label]")) {
    const value = t[node.dataset.i18nLabel];
    if (typeof value === "string") node.setAttribute("aria-label", value);
  }
  for (const button of document.querySelectorAll("[data-lang]")) button.setAttribute("aria-pressed", String(button.dataset.lang === state.lang));
  $("code").setAttribute("placeholder", t.codePlaceholder);
  for (const [id, message] of Object.entries(state.messages)) setText($(id), message ? textOf(message) : "");
  renderNotice();
}

function setLang(lang) {
  if (lang === state.lang || !UI[lang]) return;
  state.lang = lang;
  write(KEYS.lang, lang);
  applyStaticText();
  buildLists();
  updateArtText();
  updateWebText();
  if (state.selected >= 0) announceThread("threadSelected");
}

for (const button of document.querySelectorAll("[data-lang]")) button.addEventListener("click", () => setLang(button.dataset.lang));

// --- Notice about the link ---------------------------------------------------------------------

function renderNotice() {
  const box = $("link-notice");
  const action = $("link-notice-action");
  const notice = state.notice;
  box.hidden = !notice;
  if (!notice) return;
  setText($("link-notice-text"), notice.parts.map(textOf).join(" "));
  action.hidden = !notice.action;
  if (notice.action) setText(action, textOf(notice.action.label));
}

$("link-notice-action").addEventListener("click", () => {
  const run = state.notice?.action?.run;
  state.notice = null;
  renderNotice();
  run?.();
});

// --- Option lists (chips) ----------------------------------------------------------------------

function swatch(palette, keys) {
  return el("span", { className: "sw", "aria-hidden": "true" }, keys.map((key) => {
    const dot = el("i");
    dot.style.setProperty("--c", PALETTES[palette][key]);
    return dot;
  }));
}

function radioChips(container, name, values, current, label, onPick, extra = null) {
  container.replaceChildren(
    ...values.map((value) => {
      const input = el("input", { type: "radio", name, value });
      input.checked = value === current;
      input.addEventListener("change", () => input.checked && onPick(value));
      return el("label", { className: "chip" }, [input, extra ? extra(value) : null, el("span", { text: label(value) })]);
    }),
  );
}

function syncChecked(name, value) {
  for (const input of document.querySelectorAll(`input[name="${name}"]`)) input.checked = input.value === value;
}

function buildLists() {
  const t = T();
  $("sample-list").replaceChildren(
    ...SAMPLES.map((sample) => {
      const button = el("button", { type: "button", className: "chip", text: t.languages[sample.id] });
      button.dataset.sample = sample.id;
      button.addEventListener("click", () => loadSample(sample.id));
      return button;
    }),
  );
  const select = $("syntax");
  select.replaceChildren(
    el("option", { value: "auto", text: t.syntaxAuto }),
    ...LANGUAGES.map((lang) => el("option", { value: lang, text: t.languages[lang] })),
  );
  select.value = state.art.syntax;
  radioChips($("style-list"), "style", STYLES, state.art.style, (v) => t.styles[v], (v) => setArt({ style: v }));
  radioChips($("palette-list"), "palette", PALETTE_NAMES, state.art.palette, (v) => t.palettes[v], (v) => setArt({ palette: v, paletteAuto: false }), (v) =>
    swatch(v, ["bg", "keyword", "identifier", "string"]),
  );
  radioChips($("size-list"), "size", SIZE_NAMES, state.art.size, (v) => t.sizes[v], (v) => setArt({ size: v }));
  radioChips($("type-list"), "webtype", WEB_TYPES, state.web.type, (v) => t.webTypes[v], (v) => setWeb({ type: v }));
  radioChips($("theme-list"), "theme", PALETTE_NAMES, state.web.theme, (v) => t.palettes[v], (v) => setWeb({ theme: v, themeAuto: false }), (v) =>
    swatch(v, ["bg", "fg", "drop", "accent"]),
  );
  radioChips($("wsize-list"), "wsize", SIZE_NAMES, state.web.size, (v) => t.sizes[v], (v) => setWeb({ size: v }));
  updateSliderLabels();
}

// --- Tabs --------------------------------------------------------------------------------------

const tabs = [...document.querySelectorAll('[role="tab"]')];

function setView(view, { focus = false, sync = true } = {}) {
  state.view = view === "web" ? "web" : "code";
  for (const tab of tabs) {
    const selected = tab.dataset.view === state.view;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    if (selected && focus) tab.focus();
  }
  $("panel-code").hidden = state.view !== "code";
  $("panel-web").hidden = state.view !== "web";
  if (state.view === "code") {
    stopAnim();
    drawArt();
  } else {
    drawWeb();
    if (state.wind || state.moving) startAnim();
  }
  if (sync) syncHash();
}

for (const tab of tabs) {
  tab.addEventListener("click", () => setView(tab.dataset.view));
  tab.addEventListener("keydown", (event) => {
    const i = tabs.indexOf(tab);
    let next = -1;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (i + 1) % tabs.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (i - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    if (next < 0) return;
    event.preventDefault();
    setView(tabs[next].dataset.view, { focus: true });
  });
}

// --- URL hash ----------------------------------------------------------------------------------

function hashValues(extra = {}) {
  const web = {};
  for (const key of Object.keys(WEB_PARAMS)) web[key] = state.web[key];
  return {
    view: state.view,
    style: state.art.style,
    palette: state.art.paletteAuto ? null : state.art.palette,
    size: state.art.size,
    var: state.art.variation,
    syntax: state.art.syntax,
    type: state.web.type,
    ...web,
    theme: state.web.themeAuto ? null : state.web.theme,
    wsize: state.web.size,
    seed: state.web.seed,
    ...extra,
  };
}

/** Keeps the address bar in step with the settings. The code's fingerprint stays out of it. */
function syncHash() {
  const hash = formatHash(hashValues());
  if (hash !== window.location.hash) window.history.replaceState(null, "", hash);
}

/** Applies parsed hash values; `given` lists the keys the hash really set. */
function applyHash(values, given) {
  const has = (key) => given.includes(key);
  const art = state.art;
  if (has("style")) art.style = values.style;
  if (has("palette")) {
    art.palette = values.palette;
    art.paletteAuto = false;
  }
  if (has("size")) art.size = values.size;
  if (has("var")) art.variation = values.var;
  if (has("syntax")) art.syntax = values.syntax;
  const web = state.web;
  if (has("type")) web.type = values.type;
  for (const key of Object.keys(WEB_PARAMS)) if (has(key)) web[key] = values[key];
  if (has("theme")) {
    web.theme = values.theme;
    web.themeAuto = false;
  }
  if (has("wsize")) web.size = values.wsize;
  if (has("seed")) web.seed = values.seed;
  if (has("view")) state.view = values.view;
}

/** True when the code is the visitor's own: not empty and not one of the samples. */
const isOwnCode = (code) => typeof code === "string" && code !== "" && !SAMPLES.some((s) => s.code === code);

// A link made from a sample shows that sample, unless that would replace the visitor's own code:
// then the notice offers a button instead (and loading the sample from there offers undo).
function noticeFor(parsed) {
  const parts = [];
  let action = null;
  const fp = parsed.given.includes("fp") ? parsed.values.fp : null;
  if (fp && fp !== hex8(fnv1a32(limitInput(state.code).text))) {
    const match = SAMPLES.find((s) => hex8(fnv1a32(s.code)) === fp);
    const name = match ? T().languages[match.id] : "";
    if (match && !isOwnCode(state.code)) {
      setCode(match.code);
      state.art.syntax = parsed.given.includes("syntax") ? state.art.syntax : "auto";
      parts.push(["fpSample", name]);
    } else {
      parts.push(["fpMismatch", fp]);
      if (match) action = { label: ["loadLinkSample", name], run: () => loadSample(match.id) };
    }
  }
  if (parsed.invalid.length) parts.push(["invalidLink", parsed.invalid.join(", ")]);
  return parts.length ? { parts, action } : null;
}

window.addEventListener("hashchange", () => {
  const parsed = parseHash(window.location.hash);
  if (!parsed.given.length && !parsed.invalid.length) return; // a plain fragment such as #main
  applyHash(parsed.values, parsed.given);
  state.notice = noticeFor(parsed);
  renderNotice();
  buildLists();
  $("syntax").value = state.art.syntax;
  renderArt();
  rebuildWeb();
  setView(state.view, { sync: false });
});

// --- Code to art -------------------------------------------------------------------------------

const artCanvas = $("art-canvas");
const artCtx = artCanvas.getContext("2d");
let artTimer = 0;
let artDraws = 0;

function scheduleArt(delay = 120) {
  window.clearTimeout(artTimer);
  artTimer = window.setTimeout(renderArt, delay);
}

/** Runs a pending render now (before an export or a link is made from the current code). */
function flushArt() {
  if (!artTimer) return;
  window.clearTimeout(artTimer);
  renderArt();
}

function renderArt() {
  artTimer = 0;
  state.analysis = analyze(state.code, state.art.syntax);
  state.artScene = buildArt(state.analysis, state.art);
  drawArt();
  updateArtText();
}

function drawArt() {
  if (state.view !== "code" || !state.artScene) return;
  if (!fitCanvas(artCanvas, $("art-wrap"), state.artScene.width, state.artScene.height)) return;
  drawScene(artCtx, state.artScene, PALETTES[state.art.palette], artCanvas.width, artCanvas.height);
  artCanvas.dataset.fp = hex8(state.analysis.hash);
  artCanvas.dataset.style = state.art.style;
  artCanvas.dataset.rendered = String(++artDraws);
}

function displayLines(A) {
  if (A.chars === 0) return 0;
  return A.lineLen[A.lineCount - 1] === 0 && A.lineCount > 1 ? A.lineCount - 1 : A.lineCount;
}

function updateArtText() {
  const A = state.analysis;
  if (!A) return;
  const t = T();
  const lang = state.lang;
  const palette = PALETTES[state.art.palette];
  const styleName = t.styles[state.art.style];
  const lines = displayLines(A);

  $("legend").replaceChildren(
    ...KINDS.map((kind) => {
      const dot = el("span", { className: "dot", "aria-hidden": "true" });
      dot.style.setProperty("--c", palette[kind]);
      const li = el("li", {}, [dot, el("span", { className: "name", text: t.kinds[kind] }), el("span", { className: "n", text: fmt(A.counts[kind], lang) })]);
      li.dataset.kind = kind;
      return li;
    }),
  );

  const [w, h] = SIZES[state.art.size];
  const size = `${t.sizes[state.art.size]}, ${t.sizeDims(fmt(w, lang), fmt(h, lang))}`;
  const counts = VISIBLE_KINDS.filter((kind) => A.counts[kind] > 0).map((kind) => t.kindCount(kind, fmt(A.counts[kind], lang), A.counts[kind]));
  setText(
    $("art-desc"),
    A.tokenCount === 0
      ? t.artEmpty({ style: styleName, palette: t.palettes[state.art.palette] })
      : t.artDesc({ style: styleName, lines: fmt(lines, lang), lineCount: lines, lang: t.languages[A.lang], counts: t.joinList(counts), palette: t.palettes[state.art.palette], size }),
  );
  artCanvas.setAttribute("aria-label", t.artLabel(styleName));
  setText($("detected"), state.art.syntax === "auto" && A.tokenCount > 0 ? t.detected(t.languages[A.lang]) : "");
  setText($("code-count"), t.codeStats(fmt(lines, lang), fmt(A.length, lang), lines));
  const limit = $("code-limit");
  limit.hidden = !A.truncated;
  setText(limit, A.truncated ? t.tooLong(fmt(A.length, lang), fmt(MAX_CHARS, lang)) : "");
  setText($("fp"), hex8(A.hash));
  setText($("variation-out"), fmt(state.art.variation, lang));
  setText($("style-hint"), t.styleHints[state.art.style]);
}

function setArt(change) {
  Object.assign(state.art, change);
  if ("style" in change) syncChecked("style", state.art.style);
  if ("palette" in change) syncChecked("palette", state.art.palette);
  if ("size" in change) syncChecked("size", state.art.size);
  window.clearTimeout(artTimer);
  renderArt();
  syncHash();
}

// The code itself.
const codeBox = $("code");
let saveTimer = 0;

function saveCode() {
  saveTimer = 0;
  if (state.remember && !write(KEYS.code, serialiseCode(state.code))) say("remember-status", ["storageBlocked"]);
}

function scheduleSave() {
  if (!state.remember) return;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(saveCode, 400);
}

function setCode(code) {
  state.code = code;
  if (codeBox.value !== code) codeBox.value = code;
  scheduleSave();
}

codeBox.addEventListener("input", () => {
  state.code = codeBox.value;
  state.undoCode = null;
  $("undo").hidden = true;
  say("sample-status-text", null);
  scheduleArt();
  scheduleSave();
});

$("syntax").addEventListener("change", (event) => {
  const value = event.target.value;
  if (value === "auto" || LANGUAGES.includes(value)) setArt({ syntax: value });
});

function offerUndo(previous) {
  const own = isOwnCode(previous);
  state.undoCode = own ? previous : null;
  $("undo").hidden = !own;
}

function loadSample(id) {
  const sample = SAMPLES.find((s) => s.id === id);
  if (!sample) return;
  if (state.code !== sample.code) offerUndo(state.code);
  setCode(sample.code);
  state.art.syntax = "auto";
  $("syntax").value = "auto";
  window.clearTimeout(artTimer);
  renderArt();
  say("sample-status-text", ["sampleLoaded", T().languages[id]]);
  syncHash();
}

$("clear-code").addEventListener("click", () => {
  offerUndo(state.code);
  setCode("");
  window.clearTimeout(artTimer);
  renderArt();
  say("sample-status-text", ["codeCleared"]);
  codeBox.focus();
});

$("undo").addEventListener("click", () => {
  if (state.undoCode === null) return;
  setCode(state.undoCode);
  state.undoCode = null;
  $("undo").hidden = true;
  say("sample-status-text", null);
  window.clearTimeout(artTimer);
  renderArt();
  codeBox.focus();
});

$("variation-btn").addEventListener("click", () => {
  let next = randomInt(9999);
  if (next === state.art.variation) next = (next + 1) % 10000;
  setArt({ variation: next });
});

// Remember my code (off by default).
const rememberBox = $("remember");

function loadRemembered() {
  state.remember = isRemembered(read(KEYS.remember));
  rememberBox.checked = state.remember;
  if (!state.remember) return null;
  const raw = read(KEYS.code);
  const stored = parseStoredCode(raw);
  if (stored.status === "ok") return stored.code;
  if (stored.status === "corrupt") {
    // Move the unreadable value aside once, so a reload does not copy it again.
    const key = KEYS.backup(Date.now());
    if (write(key, raw)) {
      forget(KEYS.code);
      say("remember-status", ["storageCorrupt", key]);
    }
  }
  return null;
}

rememberBox.addEventListener("change", () => {
  window.clearTimeout(saveTimer);
  if (rememberBox.checked) {
    if (write(KEYS.remember, "1") && write(KEYS.code, serialiseCode(state.code))) {
      state.remember = true;
      say("remember-status", ["rememberOn"]);
    } else {
      forgetCode();
      state.remember = false;
      rememberBox.checked = false;
      say("remember-status", ["storageBlocked"]);
    }
  } else {
    forgetCode();
    state.remember = false;
    say("remember-status", ["rememberOff"]);
  }
});

window.addEventListener("pagehide", () => {
  if (saveTimer) {
    window.clearTimeout(saveTimer);
    saveCode();
  }
});

// --- Exports and links -------------------------------------------------------------------------

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = el("a", { href: url, download: name });
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

async function exportScene(scene, palette, name, format, statusId) {
  try {
    if (format === "svg") {
      download(new Blob([sceneToSvg(scene, palette)], { type: "image/svg+xml" }), name);
    } else {
      const canvas = document.createElement("canvas");
      canvas.width = scene.width;
      canvas.height = scene.height;
      drawScene(canvas.getContext("2d"), scene, palette, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("no image");
      download(blob, name);
    }
    say(statusId, ["saved", name]);
  } catch {
    say(statusId, ["exportFailed"]);
  }
}

function exportArt(format) {
  flushArt();
  const name = `code-art-${state.art.style}-${hex8(state.analysis.hash)}-v${state.art.variation}.${format}`;
  return exportScene(state.artScene, PALETTES[state.art.palette], name, format, "art-status");
}

$("art-png").addEventListener("click", () => exportArt("png"));
$("art-svg").addEventListener("click", () => exportArt("svg"));

async function shareLink(values, boxId, inputId, statusId, copied, shown) {
  const url = new URL(window.location.href);
  url.hash = formatHash(values);
  const link = url.toString();
  $(boxId).hidden = false;
  $(inputId).value = link;
  try {
    await navigator.clipboard.writeText(link);
    say(statusId, [copied]);
  } catch {
    say(statusId, [shown]);
    $(inputId).select();
  }
}

$("art-link").addEventListener("click", () => {
  flushArt();
  const values = hashValues({ view: "code", palette: state.art.palette, theme: state.web.theme, fp: hex8(state.analysis.hash) });
  shareLink(values, "art-share", "art-share-url", "art-status", "linkCopied", "linkShown");
});

$("web-link").addEventListener("click", () => {
  const values = hashValues({ view: "web", palette: state.art.palette, theme: state.web.theme });
  shareLink(values, "web-share", "web-share-url", "web-status", "webLinkCopied", "webLinkShown");
});

for (const id of ["art-share-url", "web-share-url"]) $(id).addEventListener("focus", (event) => event.target.select());

// --- Spider webs -------------------------------------------------------------------------------

const webCanvas = $("web-canvas");
const webCtx = webCanvas.getContext("2d");
let webDraws = 0;

function sliderFormat(key, value) {
  const lang = state.lang;
  if (PERCENT_PARAMS.has(key)) return pct(value, lang);
  if (key === "spacing") return fmt(value, lang, 2);
  if (key === "thickness") return fmt(value, lang, 1);
  return fmt(value, lang);
}

function buildSliders() {
  const box = $("sliders");
  box.replaceChildren(
    ...Object.entries(WEB_PARAMS).map(([key, spec]) => {
      const id = `p-${key}`;
      const input = el("input", { type: "range", id, min: String(spec.min), max: String(spec.max), step: String(spec.step) });
      input.value = String(state.web[key]);
      const describedBy = key === "spacing" ? "spacing-help" : null;
      if (describedBy) input.setAttribute("aria-describedby", describedBy);
      input.addEventListener("input", () => {
        const value = Number(input.value);
        if (Number.isFinite(value) && value >= spec.min && value <= spec.max) setWeb({ [key]: value });
      });
      const wrap = el("div", { className: "slider" }, [
        el("div", { className: "slider-head" }, [el("label", { for: id, id: `${id}-label` }), el("output", { id: `${id}-out`, for: id })]),
        input,
        key === "spacing" ? el("p", { className: "hint", id: "spacing-help" }) : null,
      ]);
      wrap.dataset.param = key;
      return wrap;
    }),
  );
}

function updateSliderLabels() {
  const t = T();
  for (const key of Object.keys(WEB_PARAMS)) {
    const id = `p-${key}`;
    const input = $(id);
    if (!input) continue;
    const label = t.paramsByType[state.web.type]?.[key] ?? t.params[key];
    setText($(`${id}-label`), label);
    const text = sliderFormat(key, state.web[key]);
    setText($(`${id}-out`), text);
    input.setAttribute("aria-valuetext", text);
    if (Number(input.value) !== state.web[key]) input.value = String(state.web[key]);
    input.closest(".slider").hidden = ORB_ONLY.includes(key) && state.web.type !== "orb";
  }
  const help = $("spacing-help");
  if (help) setText(help, t.spacingHelp);
}

function webParams() {
  const params = { type: state.web.type, seed: state.web.seed };
  for (const key of Object.keys(WEB_PARAMS)) params[key] = state.web[key];
  return params;
}

function rebuildWeb() {
  stopAnim();
  state.graph = buildWeb(webParams(), state.web.size);
  state.sim = createSim(state.graph);
  state.moving = false;
  state.highlight = -1;
  state.selected = -1;
  say("web-status", null);
  drawWeb();
  updateWebText();
  if (state.wind) startAnim();
}

function drawWeb() {
  if (state.view !== "web" || !state.graph) return;
  if (!fitCanvas(webCanvas, $("web-wrap"), state.graph.width, state.graph.height)) return;
  const pos = state.moving ? { x: state.sim.px, y: state.sim.py } : null;
  const scene = webScene(state.graph, PALETTES[state.web.theme], { thickness: state.web.thickness, pos, highlight: state.highlight });
  drawScene(webCtx, scene, PALETTES[state.web.theme], webCanvas.width, webCanvas.height);
  webCanvas.dataset.rendered = String(++webDraws);
  webCanvas.dataset.highlight = String(state.highlight);
}

function updateWebText() {
  const g = state.graph;
  if (!g) return;
  const t = T();
  const lang = state.lang;
  const typeName = t.webTypes[state.web.type];
  const [w, h] = SIZES[state.web.size];
  setText(
    $("web-desc"),
    t.webDesc({
      kind: state.web.type,
      type: typeName,
      radials: fmt(g.meta.radials, lang),
      turns: fmt(g.meta.turns, lang),
      drops: fmt(g.meta.drops, lang),
      broken: pct(g.meta.broken, lang),
      theme: t.palettes[state.web.theme],
      size: `${t.sizes[state.web.size]}, ${t.sizeDims(fmt(w, lang), fmt(h, lang))}`,
    }),
  );
  webCanvas.setAttribute("aria-label", t.webLabel(typeName));
  setText($("type-hint"), t.webTypeHints[state.web.type]);
  setText($("seed-out"), String(state.web.seed));
  updateSliderLabels();
}

function setWeb(change) {
  Object.assign(state.web, change);
  if ("type" in change) syncChecked("webtype", state.web.type);
  if ("theme" in change) syncChecked("theme", state.web.theme);
  if ("size" in change) syncChecked("wsize", state.web.size);
  const onlyLooks = Object.keys(change).every((key) => key === "theme" || key === "themeAuto" || key === "thickness");
  if (onlyLooks && state.graph) {
    drawWeb();
    updateWebText();
  } else {
    rebuildWeb();
  }
  syncHash();
}

$("random-web").addEventListener("click", () => {
  let seed = randomInt(MAX_SEED);
  if (seed === state.web.seed) seed = (seed + 1) % (MAX_SEED + 1);
  setWeb({ seed });
});

$("reset-web").addEventListener("click", () => {
  const theme = defaultPalette(darkQuery.matches);
  setWeb({ ...defaultWebParams(), theme, themeAuto: true, size: "square" });
  syncChecked("webtype", state.web.type);
  syncChecked("theme", state.web.theme);
  syncChecked("wsize", state.web.size);
});

function exportWeb(format) {
  const scene = webScene(state.graph, PALETTES[state.web.theme], { thickness: state.web.thickness });
  const name = `spider-web-${state.web.type}-${state.web.seed}.${format}`;
  return exportScene(scene, PALETTES[state.web.theme], name, format, "web-status");
}

$("web-png").addEventListener("click", () => exportWeb("png"));
$("web-svg").addEventListener("click", () => exportWeb("svg"));

// Animation: runs only while something moves, the web is on screen, the page is visible and
// motion is allowed.
let raf = 0;
let lastTime = 0;
let webOnScreen = true;
let dragging = null;

const canAnimate = () => !motionQuery.matches && state.view === "web" && document.visibilityState === "visible" && webOnScreen;

function startAnim() {
  if (raf || !canAnimate() || !state.sim) return;
  lastTime = performance.now();
  webCanvas.dataset.animating = "true";
  raf = window.requestAnimationFrame(frame);
}

function stopAnim() {
  if (raf) window.cancelAnimationFrame(raf);
  raf = 0;
  webCanvas.dataset.animating = "false";
}

function frame(now) {
  raf = 0;
  if (!canAnimate()) {
    webCanvas.dataset.animating = "false";
    return;
  }
  const dt = Math.min(0.1, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  const steps = Math.ceil(dt / (1 / 120));
  let energy = 0;
  for (let i = 0; i < steps; i++) energy = step(state.sim, dt / steps, state.wind ? 1 : 0);
  state.moving = true;
  if (!state.wind && !dragging && isSettled(energy)) {
    settle(state.sim);
    state.moving = false;
    drawWeb();
    webCanvas.dataset.animating = "false";
    return;
  }
  drawWeb();
  raf = window.requestAnimationFrame(frame);
}

function announceThread(key) {
  const thread = state.graph?.threads[state.selected];
  if (!thread) return;
  say("web-status", [key, fmt(state.selected + 1, state.lang), fmt(state.graph.threads.length, state.lang), T().threadKinds[thread.kind]]);
}

function selectThread(index, announce = true) {
  const count = state.graph.threads.length;
  if (!count) return;
  state.selected = ((index % count) + count) % count;
  state.highlight = state.selected;
  drawWeb();
  if (announce) announceThread("threadSelected");
}

function pluckSelected() {
  if (!state.graph?.threads.length) return;
  if (state.selected < 0) selectThread(0, false);
  state.highlight = state.selected;
  if (!motionQuery.matches) {
    pluckThread(state.sim, state.selected, 1);
    state.moving = true;
    startAnim();
  }
  drawWeb();
  announceThread("threadPlucked");
}

$("pluck").addEventListener("click", pluckSelected);

webCanvas.addEventListener("keydown", (event) => {
  if (!state.graph) return;
  const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  if (event.key in keys) {
    event.preventDefault();
    selectThread(state.selected < 0 ? 0 : state.selected + keys[event.key]);
  } else if (event.key === "Home" || event.key === "End") {
    event.preventDefault();
    selectThread(event.key === "Home" ? 0 : state.graph.threads.length - 1);
  } else if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    pluckSelected();
  }
});

webCanvas.addEventListener("focus", () => {
  if (state.selected < 0 && webCanvas.matches(":focus-visible")) selectThread(0);
});

function toScene(event) {
  const rect = webCanvas.getBoundingClientRect();
  const k = state.graph.width / rect.width;
  return { x: (event.clientX - rect.left) * k, y: (event.clientY - rect.top) * ((state.graph.height / rect.height) || k), perPx: k };
}

webCanvas.addEventListener("pointerdown", (event) => {
  if (!state.graph || event.button > 0) return;
  const g = state.graph;
  const p = toScene(event);
  const X = state.moving ? state.sim.px : g.x;
  const Y = state.moving ? state.sim.py : g.y;
  const e = nearestEdge(g, X, Y, p.x, p.y, 36 * p.perPx);
  if (e < 0) return;
  const a = g.ea[e];
  const b = g.eb[e];
  const { t } = segmentDistance(p.x, p.y, X[a], Y[a], X[b], Y[b]);
  state.selected = g.thread[e];
  state.highlight = state.selected;
  if (!motionQuery.matches) {
    pluckEdge(state.sim, e, t, 1);
    state.moving = true;
    if (event.pointerType !== "touch") {
      const node = t < 0.5 && !g.fixed[a] ? a : !g.fixed[b] ? b : a;
      if (!g.fixed[node]) {
        dragging = { id: event.pointerId, node };
        webCanvas.setPointerCapture?.(event.pointerId);
      }
    }
    startAnim();
  }
  drawWeb();
  announceThread("threadPlucked");
});

webCanvas.addEventListener("pointermove", (event) => {
  if (!dragging || event.pointerId !== dragging.id) return;
  const p = toScene(event);
  grab(state.sim, dragging.node, p.x - state.graph.x[dragging.node], p.y - state.graph.y[dragging.node]);
  startAnim();
});

function release(event) {
  if (!dragging || (event && event.pointerId !== dragging.id)) return;
  grab(state.sim, -1);
  dragging = null;
  startAnim();
}

webCanvas.addEventListener("pointerup", release);
webCanvas.addEventListener("pointercancel", release);
webCanvas.addEventListener("lostpointercapture", release);

const windBox = $("wind");
windBox.addEventListener("change", () => {
  state.wind = windBox.checked && !motionQuery.matches;
  if (state.wind) startAnim();
});

function applyMotion() {
  const reduced = motionQuery.matches;
  $("motion-note").hidden = !reduced;
  windBox.disabled = reduced;
  if (reduced) {
    windBox.checked = false;
    state.wind = false;
    stopAnim();
    if (state.sim) settle(state.sim);
    state.moving = false;
    drawWeb();
  }
}

motionQuery.addEventListener("change", applyMotion);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") stopAnim();
  else if (state.moving || state.wind) startAnim();
});

if ("IntersectionObserver" in window) {
  new IntersectionObserver((entries) => {
    for (const entry of entries) webOnScreen = entry.isIntersecting;
    if (!webOnScreen) stopAnim();
    else if (state.moving || state.wind) startAnim();
  }).observe(webCanvas);
}

// --- Resizing and colour scheme ----------------------------------------------------------------

let resizeFrame = 0;
let lastWidths = "";

function onResize() {
  const widths = `${$("art-wrap").clientWidth}|${$("web-wrap").clientWidth}|${window.innerHeight}`;
  if (widths === lastWidths) return;
  lastWidths = widths;
  if (resizeFrame) return;
  resizeFrame = window.requestAnimationFrame(() => {
    resizeFrame = 0;
    drawArt();
    drawWeb();
  });
}

if ("ResizeObserver" in window) {
  const observer = new ResizeObserver(onResize);
  observer.observe($("art-wrap"));
  observer.observe($("web-wrap"));
}
window.addEventListener("resize", onResize);

darkQuery.addEventListener("change", () => {
  const name = defaultPalette(darkQuery.matches);
  if (state.art.paletteAuto) {
    state.art.palette = name;
    syncChecked("palette", name);
    drawArt();
    updateArtText();
  }
  if (state.web.themeAuto) {
    state.web.theme = name;
    syncChecked("theme", name);
    drawWeb();
    updateWebText();
  }
});

// --- Start -------------------------------------------------------------------------------------

function start() {
  const parsed = parseHash(window.location.hash);
  const auto = defaultPalette(darkQuery.matches);
  state.art.palette = auto;
  state.web.theme = auto;
  applyHash(parsed.values, parsed.given);

  const remembered = loadRemembered();
  setCode(remembered ?? SAMPLES.find((s) => s.id === DEFAULT_SAMPLE).code);
  state.notice = noticeFor(parsed);

  applyStaticText();
  buildSliders();
  buildLists();
  applyMotion();
  renderArt();
  state.graph = null;
  rebuildWeb();
  setView(state.view, { sync: false });
  document.documentElement.dataset.ready = "true";
}

start();
