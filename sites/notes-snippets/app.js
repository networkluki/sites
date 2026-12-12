import {
  LIMITS,
  createSnippet,
  mergeImport,
  parseStore,
  searchSnippets,
  serialize,
  updateSnippet,
  validateDraft,
} from "./snippets.js";

// All sites share one origin, so every key is prefixed with this site's slug.
const NS = "sites.notes-snippets";
const KEY_MODE = `${NS}.notes-mode`;
const KEY_NOTES = `${NS}.notes`;
const KEY_SNIPPETS = `${NS}.snippets.v1`;
const SAVE_DELAY_MS = 250;
const TOAST_MS = 6000;

const $ = (id) => document.getElementById(id);
const els = {
  notice: $("notice"),
  noticeText: $("notice-text"),
  noticeClose: $("notice-close"),
  notes: $("notes"),
  notesMode: $("notes-mode"),
  notesCopy: $("notes-copy"),
  notesClear: $("notes-clear"),
  notesStatus: $("notes-status"),
  form: $("snippet-form"),
  title: $("snippet-title"),
  lang: $("snippet-lang"),
  body: $("snippet-body"),
  formError: $("form-error"),
  save: $("snippet-save"),
  cancel: $("snippet-cancel"),
  search: $("snippet-search"),
  count: $("snippet-count"),
  list: $("snippet-list"),
  exportBtn: $("export"),
  importInput: $("import"),
  toast: $("toast"),
  toastText: $("toast-text"),
  toastUndo: $("toast-undo"),
};

const state = {
  mode: "session",
  snippets: [],
  query: "",
  editingId: null,
  saveBlocked: false,
  notesTimer: 0,
  toastTimer: 0,
  undo: null,
};

// --- storage helpers ------------------------------------------------------

function storageFor(mode) {
  try {
    return mode === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null; // storage disabled by the browser
  }
}

function read(storage, key) {
  try {
    return storage ? storage.getItem(key) : null;
  } catch {
    return null;
  }
}

function write(storage, key, value) {
  try {
    if (!storage) return false;
    storage.setItem(key, value);
    return true;
  } catch {
    return false; // quota exceeded or storage blocked
  }
}

function remove(storage, key) {
  try {
    storage?.removeItem(key);
  } catch {
    // ignore
  }
}

// --- feedback -------------------------------------------------------------

function showNotice(text) {
  els.noticeText.textContent = text;
  els.notice.hidden = false;
}

function showToast(text, undo = null) {
  clearTimeout(state.toastTimer);
  state.undo = undo;
  els.toastText.textContent = text;
  els.toastUndo.hidden = !undo;
  els.toast.hidden = false;
  state.toastTimer = setTimeout(hideToast, TOAST_MS);
}

function hideToast() {
  clearTimeout(state.toastTimer);
  state.undo = null;
  els.toast.hidden = true;
}

function flashButton(button, text) {
  const original = button.dataset.label || button.textContent;
  button.dataset.label = original;
  button.textContent = text;
  setTimeout(() => {
    button.textContent = original;
  }, 1500);
}

async function copyText(text, button) {
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    // The async clipboard API needs a secure context; fall back to a hidden textarea.
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.className = "visually-hidden";
    document.body.append(area);
    area.select();
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
  }
  flashButton(button, ok ? "Copied" : "Copy failed");
}

// --- notes ----------------------------------------------------------------

// state: "saved", "pending" or "failed"
function notesStatus(status) {
  const n = els.notes.value.length.toLocaleString();
  const where = state.mode === "local" ? "kept in this browser" : "cleared when this tab closes";
  const text = {
    saved: `${n} characters · saved, ${where}`,
    pending: `${n} characters · saving…`,
    failed: `${n} characters · NOT saved: storage is full or blocked`,
  };
  els.notesStatus.textContent = text[status];
  els.notesStatus.classList.toggle("error", status === "failed");
}

function saveNotes() {
  clearTimeout(state.notesTimer);
  state.notesTimer = 0;
  const storage = storageFor(state.mode);
  const ok = els.notes.value ? write(storage, KEY_NOTES, els.notes.value) : (remove(storage, KEY_NOTES), true);
  notesStatus(ok ? "saved" : "failed");
}

function scheduleNotesSave() {
  notesStatus("pending");
  clearTimeout(state.notesTimer);
  state.notesTimer = setTimeout(saveNotes, SAVE_DELAY_MS);
}

function setMode(mode) {
  const previous = state.mode;
  if (mode === previous) return;
  // Copy first and only delete the old copy once the new one is written.
  const text = els.notes.value;
  const target = storageFor(mode);
  const copied = text ? write(target, KEY_NOTES, text) : (remove(target, KEY_NOTES), true);
  if (!copied) {
    els.notesMode.value = previous;
    showNotice("Could not switch where notes are kept: that storage is full or blocked. Your notes are still saved where they were.");
    return;
  }
  clearTimeout(state.notesTimer);
  state.notesTimer = 0;
  state.mode = mode;
  write(storageFor("local"), KEY_MODE, mode);
  remove(storageFor(previous), KEY_NOTES);
  notesStatus("saved");
}

function initNotes() {
  const savedMode = read(storageFor("local"), KEY_MODE);
  state.mode = savedMode === "local" ? "local" : "session";
  els.notesMode.value = state.mode;
  els.notes.value = read(storageFor(state.mode), KEY_NOTES) ?? "";
  notesStatus("saved");

  els.notes.addEventListener("input", scheduleNotesSave);
  els.notesMode.addEventListener("change", () => setMode(els.notesMode.value));
  els.notesCopy.addEventListener("click", () => copyText(els.notes.value, els.notesCopy));
  els.notesClear.addEventListener("click", () => {
    const previous = els.notes.value;
    if (!previous) return;
    els.notes.value = "";
    saveNotes();
    showToast("Notes cleared.", () => {
      els.notes.value = previous;
      saveNotes();
    });
  });
  window.addEventListener("pagehide", () => {
    if (state.notesTimer) saveNotes();
  });
}

// --- snippets: persistence -------------------------------------------------

function backupCorrupt(raw, reason) {
  const key = `${KEY_SNIPPETS}.corrupt-${Date.now()}`;
  if (write(storageFor("local"), key, raw)) {
    showNotice(`Saved snippets were ${reason}. The original data was backed up under the localStorage key "${key}".`);
    return true;
  }
  state.saveBlocked = true;
  showNotice(`Saved snippets were ${reason} and could not be backed up. Changes will not be saved, so the original data is not overwritten.`);
  return false;
}

function loadSnippets() {
  const raw = read(storageFor("local"), KEY_SNIPPETS);
  const result = parseStore(raw);
  if (result.error) {
    backupCorrupt(raw, `unreadable (${result.error})`);
  } else if (result.dropped) {
    backupCorrupt(raw, `partly invalid (${result.dropped} entr${result.dropped === 1 ? "y" : "ies"} skipped)`);
  }
  state.snippets = result.snippets;
}

function saveSnippets() {
  if (state.saveBlocked) return;
  if (!write(storageFor("local"), KEY_SNIPPETS, serialize(state.snippets))) {
    showNotice("Could not save snippets: browser storage is full or blocked. Export them to keep a copy.");
  }
}

// --- snippets: rendering ---------------------------------------------------

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "text") node.textContent = value;
    else if (key === "className") node.className = value;
    else if (key === "dataset") Object.assign(node.dataset, value);
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

const timeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function renderSnippet(snippet) {
  return el("li", { className: "snippet", dataset: { id: snippet.id } }, [
    el("div", { className: "snippet-head" }, [
      el("h3", { text: snippet.title }),
      snippet.lang ? el("span", { className: "lang", text: snippet.lang }) : "",
    ]),
    el("pre", {}, [el("code", { text: snippet.body })]),
    el("div", { className: "snippet-foot" }, [
      el("time", { datetime: new Date(snippet.updatedAt).toISOString(), text: timeFormat.format(snippet.updatedAt) }),
      el("div", { className: "actions" }, [
        el("button", { type: "button", dataset: { action: "copy" }, text: "Copy", "aria-label": `Copy ${snippet.title}` }),
        el("button", { type: "button", dataset: { action: "edit" }, text: "Edit", "aria-label": `Edit ${snippet.title}` }),
        el("button", { type: "button", className: "danger", dataset: { action: "delete" }, text: "Delete", "aria-label": `Delete ${snippet.title}` }),
      ]),
    ]),
  ]);
}

function renderSnippets() {
  const shown = searchSnippets(state.snippets, state.query);
  els.list.replaceChildren(...shown.map(renderSnippet));
  const total = state.snippets.length;
  if (!total) els.count.textContent = "No snippets yet. Save your first one above.";
  else if (state.query) els.count.textContent = `${shown.length} of ${total} snippets match.`;
  else els.count.textContent = `${total} snippet${total === 1 ? "" : "s"}.`;
}

// --- snippets: editing -----------------------------------------------------

function formError(message) {
  els.formError.textContent = message || "";
  els.formError.hidden = !message;
}

function resetForm() {
  state.editingId = null;
  els.form.reset();
  formError("");
  els.save.textContent = "Save snippet";
  els.cancel.hidden = true;
}

function startEdit(id) {
  const snippet = state.snippets.find((s) => s.id === id);
  if (!snippet) return;
  state.editingId = id;
  els.title.value = snippet.title;
  els.lang.value = snippet.lang;
  els.body.value = snippet.body;
  els.save.textContent = "Update snippet";
  els.cancel.hidden = false;
  formError("");
  els.form.scrollIntoView({ block: "nearest", behavior: "smooth" });
  els.title.focus();
}

function submitForm() {
  const draft = { title: els.title.value, lang: els.lang.value, body: els.body.value };
  const checked = validateDraft(draft);
  if (!checked.ok) {
    formError(checked.error);
    return;
  }
  if (state.editingId) {
    state.snippets = updateSnippet(state.snippets, state.editingId, draft);
  } else {
    if (state.snippets.length >= LIMITS.snippets) {
      formError(`You have reached the limit of ${LIMITS.snippets} snippets.`);
      return;
    }
    state.snippets = [...state.snippets, createSnippet(draft)];
  }
  saveSnippets();
  resetForm();
  renderSnippets();
  els.title.focus();
}

function deleteSnippet(id) {
  const index = state.snippets.findIndex((s) => s.id === id);
  if (index < 0) return;
  const [removed] = state.snippets.splice(index, 1);
  state.snippets = [...state.snippets];
  if (state.editingId === id) resetForm();
  saveSnippets();
  renderSnippets();
  showToast(`Deleted "${removed.title}".`, () => {
    const next = [...state.snippets];
    next.splice(Math.min(index, next.length), 0, removed);
    state.snippets = next;
    saveSnippets();
    renderSnippets();
  });
}

// --- import / export -------------------------------------------------------

function exportSnippets() {
  const blob = new Blob([JSON.stringify({ version: 1, snippets: state.snippets }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = el("a", { href: url, download: `snippets-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function importSnippets(file) {
  if (file.size > LIMITS.importBytes) {
    showNotice(`Import refused: ${file.name} is larger than ${LIMITS.importBytes.toLocaleString()} bytes.`);
    return;
  }
  const result = parseStore(await file.text());
  if (result.error) {
    showNotice(`Import failed: ${file.name} is ${result.error}.`);
    return;
  }
  const merged = mergeImport(state.snippets, result.snippets);
  state.snippets = merged.snippets;
  saveSnippets();
  renderSnippets();
  const skipped = merged.skipped + result.dropped;
  showToast(`Imported ${merged.added} snippet${merged.added === 1 ? "" : "s"}${skipped ? `, skipped ${skipped}` : ""}.`);
}

// --- wiring ---------------------------------------------------------------

function initSnippets() {
  loadSnippets();
  renderSnippets();

  els.form.addEventListener("submit", (event) => {
    event.preventDefault();
    submitForm();
  });
  els.form.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      submitForm();
    } else if (event.key === "Escape" && state.editingId) {
      resetForm();
    }
  });
  els.cancel.addEventListener("click", resetForm);
  els.search.addEventListener("input", () => {
    state.query = els.search.value;
    renderSnippets();
  });
  els.list.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    const id = button?.closest("li[data-id]")?.dataset.id;
    if (!id) return;
    const snippet = state.snippets.find((s) => s.id === id);
    if (button.dataset.action === "copy" && snippet) copyText(snippet.body, button);
    else if (button.dataset.action === "edit") startEdit(id);
    else if (button.dataset.action === "delete") deleteSnippet(id);
  });
  els.exportBtn.addEventListener("click", exportSnippets);
  els.importInput.addEventListener("change", async () => {
    const [file] = els.importInput.files;
    els.importInput.value = "";
    if (file) await importSnippets(file);
  });
}

function initSync() {
  // Keep several open tabs in step.
  window.addEventListener("storage", (event) => {
    if (event.storageArea !== storageFor("local")) return;
    if (event.key === KEY_SNIPPETS && !state.saveBlocked) {
      const result = parseStore(event.newValue);
      if (!result.error) {
        state.snippets = result.snippets;
        if (state.editingId && !state.snippets.some((s) => s.id === state.editingId)) resetForm();
        renderSnippets();
      }
    } else if (event.key === KEY_NOTES && state.mode === "local" && document.activeElement !== els.notes) {
      els.notes.value = event.newValue ?? "";
      notesStatus("saved");
    }
  });
}

els.noticeClose.addEventListener("click", () => {
  els.notice.hidden = true;
});
els.toastUndo.addEventListener("click", () => {
  const undo = state.undo;
  hideToast();
  undo?.();
});

initNotes();
initSnippets();
initSync();
