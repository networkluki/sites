import { classifyUrl, parse, toDOM } from "./markdown.js";
import {
  LIMITS,
  applyAction,
  decodeImport,
  diffRange,
  documentStats,
  documentTitle,
  exportHTML,
  fileBaseName,
  formatStats,
  parseDoc,
  serializeDoc,
} from "./editing.js";
import { STARTER_DOCUMENT } from "./starter.js";

// All sites share one origin, so every key is prefixed with this site's slug.
const NS = "sites.markdown-editor";
const KEY_DOC = `${NS}.document`;
const SAVE_DELAY_MS = 400;
const LARGE_DOC = 20_000; // characters; bigger documents re-render after a pause
const RENDER_DELAY_MS = 200;
const TOAST_MS = 8000;

const $ = (id) => document.getElementById(id);
const els = {
  notice: $("notice"),
  noticeText: $("notice-text"),
  noticeClose: $("notice-close"),
  toolbar: $("toolbar"),
  toolButtons: [...document.querySelectorAll("#toolbar [data-action]")],
  importInput: $("import"),
  exportMd: $("export-md"),
  exportHtml: $("export-html"),
  loadSample: $("load-sample"),
  clear: $("clear"),
  tabs: $("tabs"),
  tabEdit: $("tab-edit"),
  tabPreview: $("tab-preview"),
  panes: $("panes"),
  paneEdit: $("pane-edit"),
  panePreview: $("pane-preview"),
  source: $("source"),
  preview: $("preview"),
  words: $("stat-words"),
  chars: $("stat-chars"),
  reading: $("stat-reading"),
  saveStatus: $("save-status"),
  toast: $("toast"),
  toastText: $("toast-text"),
  toastUndo: $("toast-undo"),
  toastClose: $("toast-close"),
};

const state = {
  tree: [],
  renderTimer: 0,
  renderFrame: 0,
  saveTimer: 0,
  dirty: false,
  saveFailed: false,
  saveBlocked: false, // corrupt data could not be backed up: never overwrite it
  noticeKind: null,
  undo: null,
  toastTimer: 0,
  toastPaused: false,
  view: "edit",
};

// --- storage -------------------------------------------------------------------

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function read(key) {
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    const store = storage();
    if (!store) return false;
    store.setItem(key, value);
    return true;
  } catch {
    return false; // quota exceeded or storage blocked
  }
}

const SAVE_TEXT = {
  saved: "All changes saved",
  pending: "Saving\u2026",
  failed: "Not saved: storage is full or unavailable",
  blocked: "Not saved: saving is paused to protect the stored copy",
  starter: "Sample document: your edits are saved automatically",
};

function setSaveStatus(kind) {
  els.saveStatus.textContent = SAVE_TEXT[kind];
  els.saveStatus.dataset.state = kind;
}

function save() {
  clearTimeout(state.saveTimer);
  state.saveTimer = 0;
  if (state.saveBlocked) {
    setSaveStatus("blocked");
    return false;
  }
  if (!write(KEY_DOC, serializeDoc(els.source.value))) {
    state.saveFailed = true;
    setSaveStatus("failed");
    showNotice(
      "Your changes could not be saved: this browser's storage is full or unavailable. Export the document to keep a copy.",
      "storage",
    );
    return false;
  }
  state.dirty = false;
  setSaveStatus("saved");
  if (state.saveFailed) {
    state.saveFailed = false;
    if (state.noticeKind === "storage") hideNotice();
  }
  return true;
}

function scheduleSave() {
  state.dirty = true;
  setSaveStatus("pending");
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(save, SAVE_DELAY_MS);
}

function backupCorrupt(raw, reason) {
  const key = `${KEY_DOC}.corrupt-${Date.now()}`;
  if (write(key, raw)) {
    showNotice(`The saved document was ${reason}, so the sample document was loaded. The original data was backed up under the localStorage key "${key}".`, "corrupt");
    return;
  }
  state.saveBlocked = true;
  showNotice(
    `The saved document was ${reason} and could not be backed up. Changes will not be saved, so the original data is not overwritten.`,
    "corrupt",
  );
}

// --- feedback ------------------------------------------------------------------

function showNotice(text, kind = "info") {
  state.noticeKind = kind;
  els.noticeText.textContent = text;
  els.notice.hidden = false;
}

function hideNotice() {
  state.noticeKind = null;
  els.notice.hidden = true;
}

function startToastTimer() {
  clearTimeout(state.toastTimer);
  if (!state.toastPaused) state.toastTimer = setTimeout(hideToast, TOAST_MS);
}

function showToast(text, undo = null) {
  state.undo = undo;
  els.toastText.textContent = text;
  els.toastUndo.hidden = !undo;
  els.toast.hidden = false;
  startToastTimer();
}

function hideToast() {
  clearTimeout(state.toastTimer);
  state.undo = null;
  state.toastPaused = false;
  els.toast.hidden = true;
}

// --- rendering -------------------------------------------------------------------

function render() {
  cancelAnimationFrame(state.renderFrame);
  clearTimeout(state.renderTimer);
  state.renderFrame = 0;
  state.renderTimer = 0;
  const text = els.source.value;
  state.tree = parse(text);
  // toDOM builds elements with createElement/setAttribute only (no innerHTML).
  els.preview.replaceChildren(toDOM(state.tree, document));
  const stats = formatStats(documentStats(text, state.tree));
  els.words.textContent = stats.words;
  els.chars.textContent = stats.chars;
  els.reading.textContent = stats.reading;
}

function scheduleRender() {
  if (els.source.value.length > LARGE_DOC) {
    clearTimeout(state.renderTimer);
    state.renderTimer = setTimeout(render, RENDER_DELAY_MS);
  } else if (!state.renderFrame) {
    state.renderFrame = requestAnimationFrame(render);
  }
}

// Replace the whole document (import, sample, clear, undo of those).
function setText(text) {
  els.source.value = text;
  els.source.setSelectionRange(0, 0);
  els.source.scrollTop = 0;
  els.preview.scrollTop = 0;
  render();
  save();
}

// --- toolbar and shortcuts ------------------------------------------------------------

function applyToTextarea(action) {
  const area = els.source;
  if (state.view === "preview") setView("edit");
  const before = area.value;
  const result = applyAction(action, { text: before, start: area.selectionStart, end: area.selectionEnd });
  // The fallback below assigns the value directly, which bypasses maxLength:
  // refuse an edit that would make the document longer than the editor accepts.
  if (result.text.length > LIMITS.chars) {
    showNotice(`Not applied: the document would pass the limit of ${LIMITS.chars.toLocaleString("en-US")} characters.`);
    area.focus();
    return;
  }
  const change = diffRange(before, result.text);
  area.focus();
  area.setSelectionRange(change.start, change.end);
  let inserted = false;
  try {
    // insertText keeps the browser's own undo history (Ctrl+Z) working.
    inserted = change.insert ? document.execCommand("insertText", false, change.insert) : document.execCommand("delete");
  } catch {
    inserted = false;
  }
  if (!inserted || area.value !== result.text) {
    area.value = result.text;
    area.dispatchEvent(new Event("input", { bubbles: true }));
  }
  area.setSelectionRange(result.start, result.end);
}

const SHORTCUTS = { b: "bold", i: "italic", k: "link" };

function initToolbar() {
  // Keep focus and selection in the textarea when a button is clicked with a pointer.
  els.toolbar.addEventListener("mousedown", (event) => {
    if (event.target.closest("[data-action]")) event.preventDefault();
  });
  els.toolbar.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (button) applyToTextarea(button.dataset.action);
  });
  // Roving tabindex: the toolbar is one tab stop, arrow keys move inside it.
  els.toolButtons.forEach((button, index) => {
    button.tabIndex = index === 0 ? 0 : -1;
  });
  els.toolbar.addEventListener("keydown", (event) => {
    const index = els.toolButtons.indexOf(document.activeElement);
    if (index < 0) return;
    const last = els.toolButtons.length - 1;
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = els.toolButtons[(next + last + 1) % (last + 1)];
    els.toolButtons.forEach((button) => {
      button.tabIndex = button === target ? 0 : -1;
    });
    target.focus();
  });
  els.source.addEventListener("keydown", (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    const action = SHORTCUTS[event.key.toLowerCase()];
    if (action) {
      event.preventDefault();
      applyToTextarea(action);
    }
  });
}

// --- narrow screens: Edit / Preview tabs -------------------------------------------------

const narrow = window.matchMedia("(max-width: 799px)");

function setView(view) {
  state.view = view;
  els.panes.dataset.view = view;
  const editing = view === "edit";
  els.tabEdit.setAttribute("aria-selected", String(editing));
  els.tabPreview.setAttribute("aria-selected", String(!editing));
  els.tabEdit.tabIndex = editing ? 0 : -1;
  els.tabPreview.tabIndex = editing ? -1 : 0;
}

function applyLayout() {
  // Tab semantics only while the tabs are shown; side by side the panes are plain regions.
  for (const pane of [els.paneEdit, els.panePreview]) {
    if (narrow.matches) pane.setAttribute("role", "tabpanel");
    else pane.removeAttribute("role");
  }
  els.paneEdit.setAttribute("aria-labelledby", narrow.matches ? "tab-edit" : "source-label");
  els.panePreview.setAttribute("aria-labelledby", narrow.matches ? "tab-preview" : "preview-label");
}

function initTabs() {
  els.tabEdit.addEventListener("click", () => setView("edit"));
  els.tabPreview.addEventListener("click", () => {
    render();
    setView("preview");
  });
  els.tabs.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const toPreview = event.key === "End" || (event.key !== "Home" && state.view === "edit");
    if (toPreview) render();
    setView(toPreview ? "preview" : "edit");
    (toPreview ? els.tabPreview : els.tabEdit).focus();
  });
  narrow.addEventListener("change", applyLayout);
  applyLayout();
  setView("edit");
}

// --- files ------------------------------------------------------------------------------

function download(name, type, content) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function baseName() {
  return fileBaseName(documentTitle(state.tree));
}

function exportMarkdown() {
  render();
  download(`${baseName()}.md`, "text/markdown;charset=utf-8", els.source.value);
}

function exportStandaloneHTML() {
  render();
  download(`${baseName()}.html`, "text/html;charset=utf-8", exportHTML(state.tree));
}

async function importFile(file) {
  if (file.size > LIMITS.importBytes) {
    showNotice(`Import refused: "${file.name}" is larger than ${LIMITS.importBytes.toLocaleString("en-US")} bytes.`);
    return;
  }
  let bytes;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    showNotice(`Import failed: "${file.name}" could not be read.`);
    return;
  }
  const result = decodeImport(file.name, bytes);
  if (!result.ok) {
    showNotice(`Import failed: ${result.error}`);
    return;
  }
  const previous = els.source.value;
  setText(result.text);
  if (state.noticeKind !== "storage" && state.noticeKind !== "corrupt") hideNotice();
  showToast(`Imported "${file.name}".`, () => setText(previous));
}

function initFiles() {
  els.exportMd.addEventListener("click", exportMarkdown);
  els.exportHtml.addEventListener("click", exportStandaloneHTML);
  els.importInput.addEventListener("change", async () => {
    const [file] = els.importInput.files;
    els.importInput.value = "";
    if (file) await importFile(file);
  });
  els.loadSample.addEventListener("click", () => {
    const previous = els.source.value;
    if (previous === STARTER_DOCUMENT) return;
    setText(STARTER_DOCUMENT);
    showToast("Loaded the sample document.", () => setText(previous));
  });
  els.clear.addEventListener("click", () => {
    const previous = els.source.value;
    if (!previous) return;
    setText("");
    els.source.focus();
    showToast("Document cleared.", () => setText(previous));
  });
}

// --- preview links --------------------------------------------------------------------------

function initPreview() {
  // Relative links point next to an exported file; following them here would
  // leave the editor for a page that does not exist.
  els.preview.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");
    if (!link) return;
    if (classifyUrl(link.getAttribute("href")).kind === "relative") {
      event.preventDefault();
      showToast(`Relative link "${link.getAttribute("href")}" is not opened from the preview.`);
    }
  });
}

// --- start-up ----------------------------------------------------------------------------------

function load() {
  const raw = read(KEY_DOC);
  const result = parseDoc(raw);
  if (result.error) backupCorrupt(raw, `unreadable (${result.error})`);
  const stored = result.error ? null : result.text;
  els.source.value = stored ?? STARTER_DOCUMENT;
  render();
  if (state.saveBlocked) setSaveStatus("blocked");
  else setSaveStatus(stored === null ? "starter" : "saved");
}

function initSync() {
  // Another tab saved the document: take it over unless there are local edits pending.
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY_DOC || state.dirty || state.saveBlocked) return;
    if (event.storageArea && event.storageArea !== storage()) return;
    const result = parseDoc(event.newValue);
    if (result.error || result.text === null || result.text === els.source.value) return;
    const { selectionStart, selectionEnd } = els.source;
    els.source.value = result.text;
    els.source.setSelectionRange(Math.min(selectionStart, result.text.length), Math.min(selectionEnd, result.text.length));
    render();
    setSaveStatus("saved");
  });
}

function initFeedback() {
  els.noticeClose.addEventListener("click", hideNotice);
  els.toastUndo.addEventListener("click", () => {
    const undo = state.undo;
    hideToast();
    undo?.();
  });
  els.toastClose.addEventListener("click", hideToast);
  const pause = () => {
    state.toastPaused = true;
    clearTimeout(state.toastTimer);
  };
  const resume = () => {
    state.toastPaused = false;
    if (!els.toast.hidden) startToastTimer();
  };
  els.toast.addEventListener("pointerenter", pause);
  els.toast.addEventListener("pointerleave", resume);
  els.toast.addEventListener("focusin", pause);
  els.toast.addEventListener("focusout", (event) => {
    if (!els.toast.contains(event.relatedTarget)) resume();
  });
}

els.source.maxLength = LIMITS.chars;
els.source.addEventListener("input", () => {
  scheduleRender();
  scheduleSave();
});
const flush = () => {
  if (state.saveTimer) save();
};
window.addEventListener("pagehide", flush);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flush();
});

initFeedback();
initToolbar();
initTabs();
initFiles();
initPreview();
initSync();
load();
