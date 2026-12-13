// Résumé page: renders the JSON Resume data in two layouts, accent colour, in-place
// plain-text editing with localStorage persistence, reset with undo, JSON export/import
// and printing.

import { EXAMPLE_NAME, EXAMPLE_RESUME } from "./resume-data.js";
import {
  DEFAULT_ACCENT,
  LAYOUTS,
  LIMITS,
  displayUrl,
  exportResume,
  formatDate,
  formatRange,
  getAt,
  isEmail,
  isHexColor,
  isSafeUrl,
  normalizePrefs,
  parseResumeJson,
  readableAccent,
  sanitizePlainText,
  setAt,
  splitList,
  validateResume,
} from "./resume-model.js";

// All sites share one origin, so every key is prefixed with this site's slug.
const NS = "sites.resume";
const KEY_DATA = `${NS}.data.v1`;
const KEY_PREFS = `${NS}.prefs.v1`;
const STORE_VERSION = 1;
const SAVE_DELAY_MS = 300;
const TOAST_MS = 8000;

const $ = (id) => document.getElementById(id);
const els = {
  sheet: $("resume"),
  toolbar: $("toolbar"),
  accent: $("accent"),
  accentNote: $("accent-note"),
  swatches: $("swatches"),
  editToggle: $("edit-toggle"),
  editHelp: $("edit-help"),
  reset: $("reset"),
  saveStatus: $("save-status"),
  exportBtn: $("export"),
  importInput: $("import"),
  printBtn: $("print"),
  notice: $("notice"),
  noticeText: $("notice-text"),
  noticeClose: $("notice-close"),
  toast: $("toast"),
  toastText: $("toast-text"),
  toastUndo: $("toast-undo"),
  fictionNote: $("fiction-note"),
};

const state = {
  resume: structuredClone(EXAMPLE_RESUME),
  prefs: normalizePrefs(null),
  editing: false,
  saveTimer: 0,
  toastTimer: 0,
  undo: null,
};

// --- storage ------------------------------------------------------------------------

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
    return false; // quota exceeded or storage blocked
  }
}

function remove(key) {
  try {
    storage()?.removeItem(key);
  } catch {
    // ignore
  }
}

function loadResume() {
  const raw = read(KEY_DATA);
  if (raw === null) return structuredClone(EXAMPLE_RESUME);
  let result;
  try {
    const data = JSON.parse(raw);
    result = data && data.version === STORE_VERSION ? validateResume(data.resume) : { ok: false, error: "unknown format" };
  } catch {
    result = { ok: false, error: "not valid JSON" };
  }
  if (result.ok) return result.resume;
  // Keep the unreadable data under a separate key instead of overwriting it.
  const backupKey = `${KEY_DATA}.corrupt-${Date.now()}`;
  const saved = write(backupKey, raw);
  showNotice(
    saved
      ? `Your saved résumé was unreadable (${result.error}). It was kept under the storage key "${backupKey}" and the example is shown instead.`
      : `Your saved résumé was unreadable (${result.error}) and could not be backed up; the example is shown instead.`,
  );
  remove(KEY_DATA);
  return structuredClone(EXAMPLE_RESUME);
}

function saveResume() {
  clearTimeout(state.saveTimer);
  const ok = write(KEY_DATA, JSON.stringify({ version: STORE_VERSION, resume: state.resume }));
  els.saveStatus.textContent = ok ? "Saved in this browser." : "Could not save: storage is full or blocked.";
  updateFictionNote();
  return ok;
}

function scheduleSave() {
  clearTimeout(state.saveTimer);
  els.saveStatus.textContent = "Saving…";
  state.saveTimer = setTimeout(saveResume, SAVE_DELAY_MS);
}

function loadPrefs() {
  const raw = read(KEY_PREFS);
  try {
    return normalizePrefs(raw ? JSON.parse(raw) : null);
  } catch {
    return normalizePrefs(null);
  }
}

function savePrefs() {
  write(KEY_PREFS, JSON.stringify(state.prefs));
}

// --- feedback -----------------------------------------------------------------------

function showNotice(text) {
  els.noticeText.textContent = text;
  els.notice.hidden = false;
}

function hideNotice() {
  els.notice.hidden = true;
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

function updateFictionNote() {
  const note = els.sheet.querySelector(".sheet-note");
  if (note) note.hidden = state.resume.basics?.name !== EXAMPLE_NAME;
}

// --- rendering ----------------------------------------------------------------------

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false && c !== ""));
  return node;
}

const SECTION_NAMES = { basics: "Header", work: "Experience", projects: "Project", education: "Education", certificates: "Certification", skills: "Skill group", languages: "Language" };

function labelFor(path) {
  const parts = path.split(".");
  const words = [SECTION_NAMES[parts[0]] || parts[0]];
  for (const part of parts.slice(1)) words.push(/^\d+$/.test(part) ? String(Number(part) + 1) : part.replace(/([A-Z])/g, " $1").toLowerCase());
  return words.join(" ");
}

/** An editable text element bound to a path in the résumé data. */
function field(tag, path, { kind = "short", cls, prefix } = {}) {
  const value = getAt(state.resume, path);
  if (value === undefined || value === null) return null;
  // Empty fields stay visible while editing (with a placeholder) so they can be filled again.
  if (!state.editing && (value === "" || (Array.isArray(value) && !value.length))) return null;
  const text = Array.isArray(value) ? value.join(", ") : String(value);
  const node = el(tag, { class: cls, "data-path": path, "data-kind": kind, "data-label": labelFor(path), text });
  return prefix ? el("span", { class: "with-prefix" }, el("span", { class: "prefix", text: prefix }), node) : node;
}

function link(url, text) {
  if (!state.editing && isSafeUrl(url)) return el("a", { href: url, rel: "noopener noreferrer", text });
  return el("span", { text });
}

function section(id, title, ...content) {
  const body = content.flat(Infinity).filter(Boolean);
  if (!body.length) return null;
  return el("section", { class: `sec sec-${id}`, "aria-labelledby": `sec-${id}` }, el("h3", { id: `sec-${id}`, class: "sec-title", text: title }), ...body);
}

const list = (items) => (items.length ? el("ul", {}, items) : null);
const entries = (key) => (Array.isArray(state.resume[key]) ? state.resume[key] : []);

function contactItems() {
  const b = state.resume.basics;
  const items = [];
  if (b.email) {
    const node = field("span", "basics.email");
    items.push(!state.editing && isEmail(b.email) ? el("a", { href: `mailto:${b.email}` }, node) : node);
  }
  if (b.phone) {
    const digits = b.phone.replace(/[^\d+]/g, "");
    const node = field("span", "basics.phone");
    items.push(!state.editing && /^\+?\d{6,15}$/.test(digits) ? el("a", { href: `tel:${digits}` }, node) : node);
  }
  if (b.location) {
    const parts = [field("span", "basics.location.city"), field("span", "basics.location.region")].filter(Boolean);
    if (parts.length) items.push(el("span", {}, parts.flatMap((p, i) => (i ? [", ", p] : [p]))));
  }
  if (b.url) items.push(link(b.url, displayUrl(b.url)));
  return items;
}

function profileItems() {
  return (state.resume.basics.profiles || []).map((p, i) =>
    el("li", {}, field("span", `basics.profiles.${i}.network`, { cls: "profile-network" }), p.network && p.url ? ": " : "", p.url ? link(p.url, displayUrl(p.url)) : field("span", `basics.profiles.${i}.username`)),
  );
}

function header(withContact) {
  return el(
    "header",
    { class: "sheet-head" },
    field("h2", "basics.name", { cls: "name" }),
    field("p", "basics.label", { cls: "label" }),
    withContact ? el("p", { class: "contact" }, contactItems().map((item) => el("span", { class: "contact-item" }, item))) : null,
  );
}

function summary() {
  return section("summary", "Profile", field("p", "basics.summary", { kind: "long", cls: "summary" }));
}

function experience() {
  return section(
    "work",
    "Experience",
    entries("work").map((job, i) =>
      el(
        "div",
        { class: "entry" },
        el("div", { class: "entry-head" }, field("h4", `work.${i}.position`, { cls: "entry-title" }), el("span", { class: "dates", text: formatRange(job.startDate, job.endDate) })),
        el("p", { class: "entry-sub" }, field("span", `work.${i}.name`), job.location ? el("span", { class: "sep", text: " · " }) : null, field("span", `work.${i}.location`)),
        field("p", `work.${i}.summary`, { kind: "long", cls: "entry-summary" }),
        list((job.highlights || []).map((_, j) => field("li", `work.${i}.highlights.${j}`, { kind: "long" }))),
      ),
    ),
  );
}

function projects() {
  return section(
    "projects",
    "Projects",
    entries("projects").map((p, i) =>
      el(
        "div",
        { class: "entry" },
        el("div", { class: "entry-head" }, field("h4", `projects.${i}.name`, { cls: "entry-title" }), el("span", { class: "dates", text: formatRange(p.startDate, p.endDate) })),
        field("p", `projects.${i}.description`, { kind: "long", cls: "entry-summary" }),
        list((p.highlights || []).map((_, j) => field("li", `projects.${i}.highlights.${j}`, { kind: "long" }))),
        p.keywords?.length || p.url
          ? el("p", { class: "entry-meta" }, field("span", `projects.${i}.keywords`, { kind: "list" }), p.keywords?.length && p.url ? el("span", { class: "sep", text: " · " }) : null, p.url ? link(p.url, displayUrl(p.url)) : null)
          : null,
      ),
    ),
  );
}

function education() {
  return section(
    "education",
    "Education",
    entries("education").map((e, i) =>
      el(
        "div",
        { class: "entry" },
        el(
          "div",
          { class: "entry-head" },
          el("h4", { class: "entry-title" }, field("span", `education.${i}.studyType`), e.studyType && e.area ? " in " : "", field("span", `education.${i}.area`)),
          el("span", { class: "dates", text: formatRange(e.startDate, e.endDate) }),
        ),
        el("p", { class: "entry-sub" }, field("span", `education.${i}.institution`)),
        e.courses?.length ? el("p", { class: "entry-meta" }, field("span", `education.${i}.courses`, { kind: "list", prefix: "Courses: " })) : null,
      ),
    ),
  );
}

function certificates() {
  return section(
    "certificates",
    "Certifications",
    list(
      entries("certificates").map((c, i) =>
        el("li", {}, field("span", `certificates.${i}.name`, { cls: "strong" }), c.issuer ? " — " : "", field("span", `certificates.${i}.issuer`), c.date ? el("span", { class: "dates", text: ` (${formatDate(c.date)})` }) : null),
      ),
    ),
  );
}

function skills(compact) {
  const groups = entries("skills");
  if (!groups.length) return null;
  if (compact) {
    return section("skills", "Skills", groups.map((g, i) => el("div", { class: "skill-group" }, field("h4", `skills.${i}.name`), field("p", `skills.${i}.keywords`, { kind: "list" }))));
  }
  return section("skills", "Skills", el("dl", { class: "skill-grid" }, groups.map((g, i) => [field("dt", `skills.${i}.name`), el("dd", {}, field("span", `skills.${i}.keywords`, { kind: "list" }))])));
}

function languages() {
  return section(
    "languages",
    "Languages",
    list(entries("languages").map((l, i) => el("li", {}, field("span", `languages.${i}.language`, { cls: "strong" }), l.fluency ? " — " : "", field("span", `languages.${i}.fluency`)))),
  );
}

function links() {
  return section("links", "Links", list(profileItems()));
}

function contactSection() {
  return section("contact", "Contact", list(contactItems().map((item) => el("li", {}, item))));
}

function sheetNote() {
  return el("p", { class: "sheet-note", text: "Fictional example résumé: names, employers, school, numbers and contact details are placeholders." });
}

function render() {
  const layout = state.prefs.layout;
  els.sheet.dataset.layout = layout;
  els.sheet.classList.toggle("is-editing", state.editing);
  let content;
  if (layout === "modern") {
    content = [
      header(false),
      el("div", { class: "columns" }, el("aside", { class: "side" }, contactSection(), links(), skills(true), languages(), certificates()), el("div", { class: "main" }, summary(), experience(), projects(), education())),
    ];
  } else {
    content = [header(true), summary(), skills(false), experience(), projects(), education(), certificates(), languages(), links()];
  }
  els.sheet.replaceChildren(...content.filter(Boolean), sheetNote());
  updateFictionNote();
  if (state.editing) for (const node of els.sheet.querySelectorAll("[data-path]")) makeEditable(node);
}

// --- in-place editing ----------------------------------------------------------------

function makeEditable(node) {
  try {
    node.contentEditable = "plaintext-only";
  } catch {
    node.contentEditable = "true"; // browsers without plaintext-only: paste and formatting are filtered below
  }
  if (node.contentEditable !== "plaintext-only") node.contentEditable = "true";
  node.setAttribute("role", "textbox");
  node.setAttribute("aria-label", node.dataset.label);
  node.spellcheck = true;
}

function limitFor(kind) {
  return kind === "long" ? LIMITS.long : LIMITS.short;
}

function commitField(node) {
  const path = node.dataset.path;
  if (!path) return;
  // Anything other than plain text (a browser-inserted <br>, a dropped element) is flattened.
  if (node.firstElementChild) node.textContent = node.textContent;
  const kind = node.dataset.kind;
  const raw = node.textContent;
  const value = kind === "list" ? splitList(raw) : sanitizePlainText(raw, limitFor(kind));
  if (kind !== "list" && Array.from(raw.trim()).length > limitFor(kind)) {
    node.textContent = value; // over the limit: cut and move the caret to the end
    const range = document.createRange();
    range.selectNodeContents(node);
    range.collapse(false);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }
  if (path === "basics.name" && !value) {
    els.saveStatus.textContent = "The name cannot be empty; the previous name is kept.";
    return;
  }
  // Saved data must pass the same validation as an import, or a reload would reject the
  // whole résumé. Keep the last valid address until the new one is complete.
  if (path === "basics.email") {
    const valid = !value || isEmail(value);
    if (valid) node.removeAttribute("aria-invalid");
    else node.setAttribute("aria-invalid", "true");
    if (!valid) {
      els.saveStatus.textContent = "This is not a complete email address yet; the last valid one is kept.";
      return;
    }
  }
  try {
    state.resume = setAt(state.resume, path, value);
  } catch {
    return; // the field no longer exists in the data
  }
  scheduleSave();
}

function insertPlainText(text) {
  let ok = false;
  try {
    ok = document.execCommand("insertText", false, text);
  } catch {
    ok = false;
  }
  if (ok) return;
  const selection = window.getSelection();
  if (!selection.rangeCount) return;
  const range = selection.getRangeAt(0);
  range.deleteContents();
  const node = document.createTextNode(text);
  range.insertNode(node);
  range.setStartAfter(node);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

const editableTarget = (event) => (state.editing ? event.target.closest?.("[data-path]") : null);

els.sheet.addEventListener("beforeinput", (event) => {
  if (!editableTarget(event)) return;
  const type = event.inputType || "";
  if (type.startsWith("format") || type === "insertParagraph" || type === "insertLineBreak" || type === "insertFromDrop") event.preventDefault();
});

els.sheet.addEventListener("keydown", (event) => {
  const node = editableTarget(event);
  if (!node) return;
  if (event.key === "Enter" || event.key === "Escape") {
    event.preventDefault();
    node.blur();
  } else if ((event.ctrlKey || event.metaKey) && ["b", "i", "u"].includes(event.key.toLowerCase())) {
    event.preventDefault(); // no rich-text formatting
  }
});

els.sheet.addEventListener("paste", (event) => {
  const node = editableTarget(event);
  if (!node) return;
  event.preventDefault();
  const text = event.clipboardData ? event.clipboardData.getData("text/plain") : "";
  insertPlainText(sanitizePlainText(text, limitFor(node.dataset.kind) * 2));
  commitField(node);
});

els.sheet.addEventListener("drop", (event) => {
  if (editableTarget(event)) event.preventDefault();
});

els.sheet.addEventListener("input", (event) => {
  const node = editableTarget(event);
  if (node) commitField(node);
});

els.sheet.addEventListener("focusout", (event) => {
  const node = editableTarget(event);
  if (!node) return;
  commitField(node);
  const value = getAt(state.resume, node.dataset.path);
  node.textContent = Array.isArray(value) ? value.join(", ") : value ?? "";
  node.removeAttribute("aria-invalid"); // the field now shows the saved value again
});

function setEditing(on) {
  state.editing = on;
  els.editToggle.setAttribute("aria-pressed", String(on));
  els.editToggle.textContent = on ? "Done editing" : "Edit text";
  els.editHelp.hidden = !on;
  if (!on) saveResume();
  render();
}

// --- layout and accent ---------------------------------------------------------------

function applyAccent(hex, { persist = true } = {}) {
  const accent = isHexColor(hex) ? hex.toLowerCase() : DEFAULT_ACCENT;
  const ink = readableAccent(accent);
  els.sheet.style.setProperty("--accent", accent);
  els.sheet.style.setProperty("--accent-ink", ink);
  els.accent.value = accent;
  for (const swatch of els.swatches.querySelectorAll(".swatch")) swatch.setAttribute("aria-pressed", String(swatch.dataset.color === accent));
  els.accentNote.textContent = ink === accent ? `Accent ${accent}.` : `Accent ${accent}; text uses the darker ${ink} to stay readable (WCAG AA).`;
  state.prefs.accent = accent;
  if (persist) savePrefs();
}

function applyLayout(layout, { persist = true } = {}) {
  state.prefs.layout = LAYOUTS.includes(layout) ? layout : "classic";
  for (const radio of els.toolbar.querySelectorAll('input[name="layout"]')) radio.checked = radio.value === state.prefs.layout;
  render();
  if (persist) savePrefs();
}

for (const radio of els.toolbar.querySelectorAll('input[name="layout"]')) {
  radio.addEventListener("change", () => radio.checked && applyLayout(radio.value));
}
els.accent.addEventListener("input", () => applyAccent(els.accent.value));
for (const swatch of els.swatches.querySelectorAll(".swatch")) {
  swatch.style.setProperty("--swatch", swatch.dataset.color);
  swatch.addEventListener("click", () => applyAccent(swatch.dataset.color));
}
els.toolbar.addEventListener("submit", (event) => event.preventDefault());

// --- reset, export, import, print -------------------------------------------------------

function replaceResume(resume, message) {
  const previous = state.resume;
  state.resume = resume;
  saveResume();
  render();
  showToast(message, () => {
    state.resume = previous;
    saveResume();
    render();
    showToast("Restored.");
  });
}

els.editToggle.addEventListener("click", () => setEditing(!state.editing));

els.reset.addEventListener("click", () => {
  const previous = state.resume;
  clearTimeout(state.saveTimer);
  state.resume = structuredClone(EXAMPLE_RESUME);
  remove(KEY_DATA);
  els.saveStatus.textContent = "Showing the example text.";
  render();
  showToast("Reset to the example text.", () => {
    state.resume = previous;
    saveResume();
    render();
    showToast("Your text is back.");
  });
});

els.exportBtn.addEventListener("click", () => {
  const doc = exportResume(state.resume);
  const blob = new Blob([`${JSON.stringify(doc, null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = el("a", { href: url, download: "resume.json" });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

els.importInput.addEventListener("change", async () => {
  const file = els.importInput.files?.[0];
  els.importInput.value = "";
  if (!file) return;
  hideNotice();
  if (file.size > LIMITS.importBytes) {
    showNotice(`Import refused: ${file.name} is larger than ${LIMITS.importBytes / 1024} KB.`);
    return;
  }
  let text;
  try {
    text = await file.text();
  } catch {
    showNotice(`Import failed: ${file.name} could not be read.`);
    return;
  }
  const result = parseResumeJson(text);
  if (!result.ok) {
    showNotice(`Import failed: ${result.error}. Nothing was changed.`);
    return;
  }
  const n = result.ignored.length;
  replaceResume(result.resume, `Imported ${file.name}${n ? `; ignored ${n} field${n === 1 ? "" : "s"} this page does not show` : ""}.`);
});

els.printBtn.addEventListener("click", () => {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  window.print();
});

els.noticeClose.addEventListener("click", hideNotice);
els.toastUndo.addEventListener("click", () => {
  const undo = state.undo;
  hideToast();
  if (undo) undo();
});

// --- start ----------------------------------------------------------------------------

state.prefs = loadPrefs();
state.resume = loadResume();
applyAccent(state.prefs.accent, { persist: false });
applyLayout(state.prefs.layout, { persist: false });
