// Entry module: application state, persistence, theme, feedback and wiring of the UI parts.

import {
  applyUndo,
  clearBlocks,
  createHeadingBlock,
  createSnippetBlock,
  createTextBlock,
  DOC_LIMITS,
  duplicateBlock,
  insertBlock,
  moveBlock,
  moveBy,
  newId,
  pushUndo,
  removeBlock,
  toMarkdown,
  toPlainText,
  updateBlock,
} from "./document.js";
import { $, copyText, debounce, download } from "./dom.js";
import { buildCatalogue, customItem } from "./library.js";
import {
  KEYS,
  STORE_LIMITS,
  emptyLibrary,
  exportSnippets,
  mergeImport,
  parseDocument,
  parseLibrary,
  parseSnippetImport,
  parseTheme,
  pushRecent,
  serializeDocument,
  serializeLibrary,
  toggleInList,
} from "./storage.js";
import { createBuilder } from "./ui-builder.js";
import { createEditor } from "./ui-editor.js";
import { createLibrary } from "./ui-library.js";
import { createPalette } from "./ui-palette.js";
import { createPreview } from "./ui-preview.js";

const SAVE_DELAY_MS = 300;
const TOAST_MS = 8000;

const catalogue = buildCatalogue();

const state = {
  blocks: [],
  undo: [],
  library: emptyLibrary(),
  customItems: new Map(),
  blocked: { document: false, library: false },
  toastTimer: 0,
  toastUndo: null,
};

// --- storage -----------------------------------------------------------------

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null; // storage disabled by the browser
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
    const s = storage();
    if (!s) return false;
    s.setItem(key, value);
    return true;
  } catch {
    return false; // quota exceeded or blocked
  }
}

// --- feedback ------------------------------------------------------------------

const els = {
  notice: $("notice"),
  noticeText: $("notice-text"),
  toast: $("toast"),
  toastText: $("toast-text"),
  toastUndo: $("toast-undo"),
  announcer: $("announcer"),
  saveStatus: $("save-status"),
  undo: $("undo"),
};

const notices = [];
function showNotice(text) {
  notices.push(text);
  els.noticeText.textContent = notices.join(" ");
  els.notice.hidden = false;
}

function hideToast() {
  clearTimeout(state.toastTimer);
  state.toastUndo = null;
  els.toast.hidden = true;
}

function showToast(text, undo = null) {
  clearTimeout(state.toastTimer);
  state.toastUndo = undo;
  els.toastText.textContent = text;
  els.toastUndo.hidden = !undo;
  els.toast.hidden = false;
  state.toastTimer = setTimeout(hideToast, TOAST_MS);
}

function announce(text) {
  // Clear first so repeating the same message is announced again.
  els.announcer.textContent = "";
  requestAnimationFrame(() => {
    els.announcer.textContent = text;
  });
}

// --- persistence: document -----------------------------------------------------------

function backupCorrupt(key, raw, what, reason) {
  const backupKey = `${key}.corrupt-${Date.now()}`;
  if (write(backupKey, raw)) {
    showNotice(`Your saved ${what} was ${reason}. The original data was backed up in this browser under the localStorage key “${backupKey}”.`);
    return true;
  }
  showNotice(`Your saved ${what} was ${reason} and could not be backed up. Changes will not be saved, so the original data is not overwritten.`);
  return false;
}

function loadDocument() {
  const raw = read(KEYS.document);
  const result = parseDocument(raw);
  if (result.error) {
    if (!backupCorrupt(KEYS.document, raw, "document", `unreadable (${result.error})`)) state.blocked.document = true;
  } else if (result.dropped) {
    if (!backupCorrupt(KEYS.document, raw, "document", `partly unreadable (${result.dropped} block${result.dropped === 1 ? "" : "s"} skipped)`)) state.blocked.document = true;
  }
  state.blocks = result.blocks;
}

function setSaveStatus(kind) {
  const text = {
    saved: "All changes saved in this browser.",
    pending: "Saving…",
    failed: "Not saved: browser storage is full or blocked. Export to keep a copy.",
    blocked: "Not saving, to protect unreadable saved data (see the notice above).",
  };
  els.saveStatus.textContent = text[kind];
  els.saveStatus.classList.toggle("error", kind === "failed" || kind === "blocked");
}

function saveDocumentNow() {
  saveDocumentLater.cancel();
  if (state.blocked.document) return setSaveStatus("blocked");
  setSaveStatus(write(KEYS.document, serializeDocument(state.blocks)) ? "saved" : "failed");
}

const saveDocumentLater = debounce(() => saveDocumentNow(), SAVE_DELAY_MS);

// --- persistence: library (custom snippets, hidden, favourites, recent) -----------------

function rebuildCustomItems() {
  state.customItems = new Map(state.library.custom.map((s) => [s.id, customItem(s)]));
}

function loadLibrary() {
  const raw = read(KEYS.library);
  const result = parseLibrary(raw);
  if (result.error) {
    if (!backupCorrupt(KEYS.library, raw, "snippet library", `unreadable (${result.error})`)) state.blocked.library = true;
  } else if (result.dropped) {
    if (!backupCorrupt(KEYS.library, raw, "snippet library", `partly unreadable (${result.dropped} entr${result.dropped === 1 ? "y" : "ies"} skipped)`)) state.blocked.library = true;
  }
  state.library = result.library;
  rebuildCustomItems();
}

function saveLibrary() {
  if (state.blocked.library) return;
  if (!write(KEYS.library, serializeLibrary(state.library))) {
    showNotice("Could not save your snippets and favourites: browser storage is full or blocked. Export your snippets to keep a copy.");
  }
}

// --- theme -------------------------------------------------------------------------

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  for (const radio of document.querySelectorAll('input[name="theme"]')) radio.checked = radio.value === theme;
}

function initTheme() {
  applyTheme(parseTheme(read(KEYS.theme)));
  for (const radio of document.querySelectorAll('input[name="theme"]')) {
    radio.addEventListener("change", () => {
      const theme = parseTheme(radio.value);
      applyTheme(theme);
      if (!write(KEYS.theme, theme)) announce("The theme applies now but could not be saved.");
    });
  }
}

// --- items ----------------------------------------------------------------------------

function itemById(id) {
  return catalogue.byId.get(id) ?? state.customItems.get(id) ?? null;
}

function allItems() {
  return [...state.customItems.values(), ...catalogue.items];
}

function blockLabel(block) {
  const index = state.blocks.findIndex((b) => b.id === block.id);
  return `block ${index + 1}`;
}

// --- document operations ----------------------------------------------------------------

let editor;
let preview;
let library;

function afterStructural(result, { focus = null, message = "" } = {}) {
  state.blocks = result.blocks;
  // A delete or clear toast undoes one specific change: once another change is on the
  // stack, its Undo would hit that one instead, so the toast goes.
  if (result.entry && state.toastUndo) hideToast();
  if (result.entry) state.undo = pushUndo(state.undo, result.entry);
  updateUndoButton();
  saveDocumentNow();
  editor.render(focus);
  preview.refresh();
  if (message) announce(message);
}

function limitReached() {
  showToast(`The document already has ${DOC_LIMITS.blocks} blocks, the maximum.`);
}

function insertNewBlock(block, { index = state.blocks.length, focus = "first", message } = {}) {
  const result = insertBlock(state.blocks, block, index);
  if (!result) return limitReached();
  afterStructural(result, { focus: { id: block.id, target: focus }, message: message ?? `Added block ${index + 1}.` });
}

const ops = {
  insertItem(item) {
    const block = createSnippetBlock(item);
    const result = insertBlock(state.blocks, block);
    if (!result) return limitReached();
    state.library.recent = pushRecent(state.library.recent, item.id, STORE_LIMITS.recent);
    saveLibrary();
    library.refreshRecent();
    afterStructural(result, { focus: { id: block.id, target: "first" }, message: `Inserted “${item.title}” as block ${result.blocks.length}.` });
  },
  addText(text = "", options) {
    insertNewBlock(createTextBlock(text), options);
  },
  addHeading(options) {
    insertNewBlock(createHeadingBlock("", 2), options);
  },
  update(id, patch) {
    state.blocks = updateBlock(state.blocks, id, patch);
    setSaveStatus("pending");
    saveDocumentLater();
    preview.refreshSoon();
  },
  remove(id) {
    const block = state.blocks.find((b) => b.id === id);
    if (!block) return;
    const label = blockLabel(block);
    const result = removeBlock(state.blocks, id);
    const next = result.blocks[Math.min(result.entry.index, result.blocks.length - 1)];
    afterStructural(result, { focus: next ? { id: next.id, target: "delete" } : { id: null, target: "add" }, message: `Deleted ${label}.` });
    showToast(`Deleted ${label}.`, undoOnly(result.entry));
  },
  duplicate(id) {
    const result = duplicateBlock(state.blocks, id);
    if (!result) return limitReached();
    const copy = result.blocks.find((b) => b.id === result.entry.id);
    afterStructural(result, { focus: { id: copy.id, target: "duplicate" }, message: `Duplicated as block ${result.blocks.indexOf(copy) + 1}.` });
  },
  move(id, delta, keepFocus) {
    const result = moveBy(state.blocks, id, delta);
    if (!result) return;
    afterStructural(result, { focus: keepFocus ?? { id, target: delta < 0 ? "up" : "down" }, message: `Moved to position ${result.entry.to + 1} of ${result.blocks.length}.` });
  },
  moveTo(id, index) {
    const result = moveBlock(state.blocks, id, index);
    if (!result) return;
    afterStructural(result, { focus: { id, target: "handle" }, message: `Moved to position ${result.entry.to + 1} of ${result.blocks.length}.` });
  },
  clear() {
    const result = clearBlocks(state.blocks);
    if (!result) return;
    afterStructural(result, { focus: { id: null, target: "add" }, message: "Cleared the document." });
    showToast("Cleared the document.", undoOnly(result.entry));
  },
  undo() {
    const entry = state.undo.at(-1);
    if (!entry) return;
    state.undo = state.undo.slice(0, -1);
    hideToast();
    const result = applyUndo(state.blocks, entry);
    state.blocks = result.blocks;
    updateUndoButton();
    saveDocumentNow();
    editor.render(result.focusId ? { id: result.focusId, target: "first" } : null);
    preview.refresh();
    announce(`Undid ${undoName(entry)}.`);
  },
};

// Undo callback for a toast: acts only while its change is still the latest one.
function undoOnly(entry) {
  return () => {
    if (state.undo.at(-1) === entry) ops.undo();
  };
}

function undoName(entry) {
  return { insert: "insert", remove: "delete", move: "move", clear: "clear" }[entry?.type] ?? "change";
}

function updateUndoButton() {
  const entry = state.undo.at(-1);
  els.undo.disabled = !entry;
  els.undo.textContent = entry ? `Undo ${undoName(entry)}` : "Undo";
}

// --- library operations ---------------------------------------------------------------------

const libOps = {
  toggleFavourite(id) {
    state.library.favourites = toggleInList(state.library.favourites, id);
    saveLibrary();
    const on = state.library.favourites.includes(id);
    announce(on ? "Added to favourites." : "Removed from favourites.");
    return on;
  },
  setHidden(id, hidden) {
    const has = state.library.hidden.includes(id);
    if (hidden === has) return;
    state.library.hidden = hidden ? [...state.library.hidden, id] : state.library.hidden.filter((x) => x !== id);
    saveLibrary();
  },
  saveCustom(snippet) {
    const exists = state.library.custom.some((s) => s.id === snippet.id);
    if (!exists && state.library.custom.length >= STORE_LIMITS.custom) return `You have reached the limit of ${STORE_LIMITS.custom} custom snippets.`;
    state.library.custom = exists ? state.library.custom.map((s) => (s.id === snippet.id ? snippet : s)) : [...state.library.custom, snippet];
    rebuildCustomItems();
    saveLibrary();
    return null;
  },
  deleteCustom(id) {
    const index = state.library.custom.findIndex((s) => s.id === id);
    if (index < 0) return null;
    const removed = state.library.custom[index];
    const wasFavourite = state.library.favourites.includes(id);
    state.library.custom = state.library.custom.filter((s) => s.id !== id);
    state.library.favourites = state.library.favourites.filter((x) => x !== id);
    state.library.recent = state.library.recent.filter((x) => x !== id);
    rebuildCustomItems();
    saveLibrary();
    return () => {
      if (state.library.custom.some((s) => s.id === id)) return;
      const next = [...state.library.custom];
      next.splice(Math.min(index, next.length), 0, removed);
      state.library.custom = next;
      if (wasFavourite) state.library.favourites = [...state.library.favourites, id];
      rebuildCustomItems();
      saveLibrary();
    };
  },
  exportCustom() {
    if (!state.library.custom.length) {
      showToast("You have no custom snippets to export yet.");
      return;
    }
    download(`snippet-writer-snippets-${today()}.json`, exportSnippets(state.library.custom), "application/json");
    announce(`Exported ${state.library.custom.length} snippet${state.library.custom.length === 1 ? "" : "s"}.`);
  },
  async importCustom(file) {
    if (file.size > STORE_LIMITS.importBytes) {
      showNotice(`Import refused: “${file.name}” is larger than ${STORE_LIMITS.importBytes / 1024} KB.`);
      return;
    }
    let text;
    try {
      text = await file.text();
    } catch {
      showNotice(`Import failed: “${file.name}” could not be read.`);
      return;
    }
    const parsed = parseSnippetImport(text, { bytes: file.size });
    if (parsed.error) {
      showNotice(`Import failed: ${parsed.error}. Nothing was imported.`);
      return;
    }
    const merged = mergeImport(state.library.custom, parsed.snippets, {
      makeId: () => newId("c"),
      builtinTemplates: catalogue.items.map((i) => i.template),
    });
    state.library.custom = merged.custom;
    rebuildCustomItems();
    saveLibrary();
    library.refreshAll();
    const parts = [`Imported ${merged.added} snippet${merged.added === 1 ? "" : "s"}`];
    if (merged.duplicates) parts.push(`skipped ${merged.duplicates} already in the library`);
    if (merged.renamed) parts.push(`gave ${merged.renamed} a new id`);
    if (merged.overLimit) parts.push(`left out ${merged.overLimit} over the limit`);
    showToast(`${parts.join(", ")}.`);
  },
};

function today() {
  return new Date().toISOString().slice(0, 10);
}

// --- export of the document ----------------------------------------------------------------

function initExports() {
  const flash = (button, text) => {
    const original = button.dataset.label || button.textContent;
    button.dataset.label = original;
    button.textContent = text;
    setTimeout(() => {
      button.textContent = original;
    }, 1500);
  };
  const empty = () => {
    if (state.blocks.length) return false;
    showToast("The document is empty: add a snippet or some text first.");
    return true;
  };
  $("dl-md").addEventListener("click", () => {
    if (!empty()) download(`document-${today()}.md`, toMarkdown(state.blocks), "text/markdown;charset=utf-8");
  });
  $("dl-txt").addEventListener("click", () => {
    if (!empty()) download(`document-${today()}.txt`, toPlainText(state.blocks), "text/plain;charset=utf-8");
  });
  $("copy-md").addEventListener("click", async (event) => {
    if (!empty()) flash(event.currentTarget, (await copyText(toMarkdown(state.blocks))) ? "Copied" : "Copy failed");
  });
  $("copy-txt").addEventListener("click", async (event) => {
    if (!empty()) flash(event.currentTarget, (await copyText(toPlainText(state.blocks))) ? "Copied" : "Copy failed");
  });
  $("print").addEventListener("click", () => window.print());
}

// --- keyboard shortcuts, sync ---------------------------------------------------------------

function isTextField(node) {
  return node instanceof HTMLElement && (node.isContentEditable || node.matches("input:not([type=checkbox]):not([type=radio]):not([type=button]), textarea, select"));
}

function initShortcuts(palette) {
  document.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (key === "k" && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey) {
      event.preventDefault();
      palette.toggle();
    } else if (key === "z" && (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && !isTextField(event.target) && !palette.isOpen()) {
      if (state.undo.length) {
        event.preventDefault();
        ops.undo();
      }
    }
  });
}

function initSync() {
  window.addEventListener("storage", (event) => {
    if (event.storageArea !== storage()) return;
    if (event.key === KEYS.theme) {
      applyTheme(parseTheme(event.newValue));
    } else if (event.key === KEYS.document && !state.blocked.document) {
      const result = parseDocument(event.newValue);
      if (result.error || saveDocumentLater.pending()) return;
      state.blocks = result.blocks;
      state.undo = [];
      updateUndoButton();
      editor.render(null);
      preview.refresh();
    } else if (event.key === KEYS.library && !state.blocked.library) {
      const result = parseLibrary(event.newValue);
      if (result.error) return;
      state.library = result.library;
      rebuildCustomItems();
      library.refreshAll();
    }
  });
}

// --- start ------------------------------------------------------------------------------------

$("notice-close").addEventListener("click", () => {
  notices.length = 0;
  els.notice.hidden = true;
});
els.toastUndo.addEventListener("click", () => {
  const undo = state.toastUndo;
  hideToast();
  undo?.();
});

const ctx = { state, catalogue, itemById, allItems, ops, libOps, announce, showToast, showNotice, hideToast };

initTheme();
loadDocument();
loadLibrary();

editor = createEditor(ctx);
preview = createPreview(ctx);
library = createLibrary(ctx);
const palette = createPalette(ctx);
createBuilder(ctx);

ctx.editor = editor;
ctx.preview = preview;
ctx.library = library;

editor.render(null);
preview.refresh();
updateUndoButton();
setSaveStatus(state.blocked.document ? "blocked" : "saved");

$("add-text").addEventListener("click", () => ops.addText());
$("add-heading").addEventListener("click", () => ops.addHeading());
$("add-master").addEventListener("click", () => ops.insertItem(catalogue.byId.get("m-universal-master")));
$("undo").addEventListener("click", () => ops.undo());
$("clear-doc").addEventListener("click", () => ops.clear());

initExports();
initShortcuts(palette);
initSync();
window.addEventListener("pagehide", () => {
  if (saveDocumentLater.pending()) saveDocumentNow();
});
document.documentElement.classList.add("ready");
