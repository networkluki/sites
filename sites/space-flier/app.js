import { buildArt } from "./art.js";
import { FIELDS, FIELD_NAMES, defaults, parsePrefs, parseStoredFields, serializeFields, serializePrefs, validateField } from "./fields.js";

// All sites share one origin, so every key is prefixed with this site's slug.
const NS = "sites.space-flier";
const KEY_FIELDS = `${NS}.fields.v1`;
const KEY_PREFS = `${NS}.prefs.v1`;

const $ = (id) => document.getElementById(id);
const els = {
  notice: $("notice"),
  noticeText: $("notice-text"),
  noticeClose: $("notice-close"),
  print: $("print"),
  inkSaver: $("ink-saver"),
  paper: $("paper"),
  editToggle: $("edit-toggle"),
  editor: $("editor"),
  reset: $("reset"),
  status: $("save-status"),
  flier: $("flier"),
  art: $("art"),
  targets: { title: $("flier-title"), date: $("flier-date"), place: $("flier-place") },
  inputs: { title: $("edit-title"), date: $("edit-date"), place: $("edit-place") },
  errors: { title: $("title-error"), date: $("date-error"), place: $("place-error") },
};

const state = { fields: defaults(), prefs: { inkSaver: false, paper: "a4" } };

// --- storage ------------------------------------------------------------------------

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
    const s = storage();
    if (!s) return false;
    s.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function remove(key) {
  try {
    storage()?.removeItem(key);
  } catch {
    // ignore
  }
}

function showNotice(text) {
  els.noticeText.textContent = text;
  els.notice.hidden = false;
}

function loadFields() {
  const raw = read(KEY_FIELDS);
  const result = parseStoredFields(raw);
  state.fields = result.fields;
  if (result.error) {
    // Keep what the person typed: back up the unreadable data before it is replaced.
    const backup = `${KEY_FIELDS}.backup-${Date.now()}`;
    const saved = write(backup, raw);
    write(KEY_FIELDS, serializeFields(state.fields));
    showNotice(
      `Some saved flier text could not be used (${result.error}), so the example text is shown instead${saved ? `. The original was backed up under the localStorage key "${backup}".` : "."}`,
    );
  }
}

function saveFields() {
  if (write(KEY_FIELDS, serializeFields(state.fields))) {
    els.status.textContent = "Saved in this browser.";
    return true;
  }
  els.status.textContent = "Could not save in this browser (storage is full or blocked). The flier still shows your text.";
  return false;
}

function savePrefs() {
  write(KEY_PREFS, serializePrefs(state.prefs));
}

// --- rendering ------------------------------------------------------------------------

function showFields() {
  for (const name of FIELD_NAMES) {
    els.targets[name].textContent = state.fields[name];
    els.flier.dataset[name] = state.fields[name];
  }
  document.title = `${state.fields.title} · Space flier`;
}

function fillInputs() {
  for (const name of FIELD_NAMES) {
    els.inputs[name].value = state.fields[name];
    setError(name, null);
  }
}

function setError(name, message) {
  const input = els.inputs[name];
  const error = els.errors[name];
  if (message) {
    input.setAttribute("aria-invalid", "true");
    error.textContent = message;
    error.hidden = false;
  } else {
    input.removeAttribute("aria-invalid");
    error.textContent = "";
    error.hidden = true;
  }
}

function applyPrefs() {
  const { inkSaver, paper } = state.prefs;
  els.flier.classList.toggle("ink-saver", inkSaver);
  document.documentElement.classList.toggle("ink-saver-on", inkSaver);
  els.inkSaver.setAttribute("aria-pressed", String(inkSaver));
  document.documentElement.classList.toggle("paper-a4", paper === "a4");
  document.documentElement.classList.toggle("paper-letter", paper === "letter");
  // Only one @page rule may be active: switch the print stylesheets.
  document.getElementById("page-a4").disabled = paper !== "a4";
  document.getElementById("page-letter").disabled = paper !== "letter";
  els.paper.value = paper;
}

// --- events ---------------------------------------------------------------------------

function onInput(name) {
  const result = validateField(name, els.inputs[name].value);
  if (!result.ok) {
    setError(name, `${result.error} The flier keeps the last valid text.`);
    els.status.textContent = "";
    return;
  }
  setError(name, null);
  if (state.fields[name] === result.value) return;
  state.fields[name] = result.value;
  showFields();
  saveFields();
}

function toggleEditor() {
  const open = els.editor.hidden;
  els.editor.hidden = !open;
  els.editToggle.setAttribute("aria-expanded", String(open));
  els.editToggle.textContent = open ? "Close editor" : "Edit text";
  if (open) els.inputs.title.focus();
}

function reset() {
  state.fields = defaults();
  remove(KEY_FIELDS);
  fillInputs();
  showFields();
  els.status.textContent = "Back to the example text.";
}

function init() {
  buildArt(els.art);
  loadFields();
  state.prefs = parsePrefs(read(KEY_PREFS));
  showFields();
  fillInputs();
  applyPrefs();

  for (const name of FIELD_NAMES) {
    els.inputs[name].addEventListener("input", () => onInput(name));
    els.inputs[name].setAttribute("maxlength", String(FIELDS[name].max + 40));
  }
  els.editor.addEventListener("submit", (event) => event.preventDefault());
  els.editToggle.addEventListener("click", toggleEditor);
  els.reset.addEventListener("click", reset);
  els.print.addEventListener("click", () => window.print());
  els.inkSaver.addEventListener("click", () => {
    state.prefs.inkSaver = !state.prefs.inkSaver;
    applyPrefs();
    savePrefs();
  });
  els.paper.addEventListener("change", () => {
    state.prefs.paper = els.paper.value === "letter" ? "letter" : "a4";
    applyPrefs();
    savePrefs();
  });
  els.noticeClose.addEventListener("click", () => {
    els.notice.hidden = true;
  });
}

init();
