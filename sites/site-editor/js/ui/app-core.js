// Editor state. The project's files are the single source of truth: the current page is
// parsed (DOMParser, inert) into a working document whose elements carry data-se-id;
// visual edits mutate that document and re-serialise it (ids stripped) into the page file;
// code edits re-parse the file into a new working document.

import { parseDocument } from "../core/dom.js";
import { ID_ATTR, assignIds, findById, maxEditorId, nodePath, resolvePath, serializeDocument } from "../core/html.js";
import { History } from "../core/history.js";
import { ModelError } from "../core/model.js";
import { GLOBAL_ATTR, masterFrom, syncAllPages, syncDocument } from "../core/globals.js";
import { listPages, textFiles } from "../core/project.js";
import { StorageError, prefs } from "./store.js";
import { debounce } from "./dom.js";

const SETTINGS = "@settings";

export class EditorApp {
  constructor(store) {
    this.store = store;
    this.project = null;
    this.page = null;
    this.doc = null;
    this.counter = { next: 0 };
    this.selection = [];
    this.history = new History({ limit: 150 });
    this.listeners = new Map();
    this.mode = "design";
    this.clipboard = null;
    this.saveState = "idle";
    this.saveError = null;
    this.saveSoon = debounce(() => this.save(), 700);
    this.ui = {};
  }

  // --- events ------------------------------------------------------------------------------------

  on(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
    return () => this.listeners.get(type).delete(fn);
  }

  emit(type, data = {}) {
    for (const fn of [...(this.listeners.get(type) || [])]) {
      try { fn(data); } catch (error) { console.error(error); }
    }
  }

  // --- project and pages ---------------------------------------------------------------------------

  openProject(project, { page = null } = {}) {
    this.saveSoon.flush();
    this.project = project;
    this.history.clear();
    this.selection = [];
    const pages = listPages(project);
    prefs.set("lastProject", project.id);
    this.emit("project", { project });
    this.openPage(page && project.files[page] ? page : pages[0] || null, { force: true });
    this.emit("history");
    this.setSaveState("saved");
  }

  closeProject() {
    this.saveSoon.flush();
    this.project = null;
    this.page = null;
    this.doc = null;
    this.selection = [];
    this.history.clear();
    this.emit("project", { project: null });
    this.emit("page", { page: null });
    this.emit("history");
    this.setSaveState("idle");
  }

  pages() {
    return this.project ? listPages(this.project) : [];
  }

  openPage(path, { force = false } = {}) {
    if (!this.project) return;
    if (!force && path === this.page) return;
    this.emit("before-page");
    this.page = path;
    this.selection = [];
    this.parsePage();
    this.emit("page", { page: path });
    this.emit("selection");
  }

  parsePage(keepPaths = null) {
    if (!this.page || !this.project.files[this.page]) { this.doc = null; return; }
    this.doc = parseDocument(this.project.files[this.page].text);
    this.counter = { next: Math.max(this.counter.next, maxEditorId(this.doc.body || this.doc)) };
    if (this.doc.body) assignIds(this.doc.body, this.counter);
    if (keepPaths) this.selection = keepPaths.map((p) => resolvePath(this.doc, p)).filter(Boolean).map((el) => el.getAttribute(ID_ATTR));
  }

  pageText(path = this.page) {
    const f = this.project?.files[path];
    return f && typeof f.text === "string" ? f.text : null;
  }

  serializePage() {
    return serializeDocument(this.doc, { strip: "ids" });
  }

  /** Working HTML with editor ids (for the canvas). */
  workingHTML() {
    return serializeDocument(this.doc);
  }

  // --- selection ----------------------------------------------------------------------------------------

  el(id) {
    return this.doc ? findById(this.doc, id) : null;
  }

  selectedEls() {
    return this.selection.map((id) => this.el(id)).filter(Boolean);
  }

  select(ids, { mode = "replace" } = {}) {
    const valid = (Array.isArray(ids) ? ids : [ids]).filter((id) => this.el(id));
    let next;
    if (mode === "toggle") {
      next = [...this.selection];
      for (const id of valid) {
        const i = next.indexOf(id);
        if (i >= 0) next.splice(i, 1); else next.push(id);
      }
    } else if (mode === "add") {
      next = [...new Set([...this.selection, ...valid])];
    } else {
      next = valid;
    }
    const same = next.length === this.selection.length && next.every((id, i) => id === this.selection[i]);
    this.selection = next;
    if (!same) this.emit("selection");
  }

  selPaths(ids = this.selection) {
    return ids.map((id) => this.el(id)).filter(Boolean).map(nodePath);
  }

  // --- edits ----------------------------------------------------------------------------------------------

  /**
   * Apply a visual edit. fn(doc, counter) mutates the working document and may return
   * ids (or { select, touched }). Edits inside a global component update its master and
   * every other instance, in the same undo step.
   */
  editDoc(label, fn, { mergeKey = null, select = null, touched = null } = {}) {
    if (!this.doc) return null;
    const before = this.pageText();
    const selBefore = this.selPaths();
    const settingsBefore = JSON.stringify(this.project.settings);
    let result;
    try {
      result = fn(this.doc, this.counter);
    } catch (error) {
      if (error instanceof ModelError) {
        this.parsePage(selBefore);
        this.emit("doc", { source: "revert" });
        this.toast(error.message, { kind: "error" });
        return null;
      }
      throw error;
    }
    const ids = Array.isArray(result) ? result : result?.select || [];
    const touchedIds = touched || [...this.selection, ...ids, ...(result?.touched || [])];
    const extra = this.propagateGlobals(touchedIds);
    const after = this.serializePage();
    this.project.files[this.page] = { text: after };
    if (select) this.selection = select.filter((id) => this.el(id));
    else if (ids.length && !result?.keepSelection) this.selection = ids.filter((id) => this.el(id));
    else this.selection = this.selection.filter((id) => this.el(id));
    const settingsAfter = JSON.stringify(this.project.settings);
    const changes = [{ path: this.page, before, after }, ...extra];
    if (settingsAfter !== settingsBefore) changes.push({ path: SETTINGS, before: settingsBefore, after: settingsAfter });
    this.history.push({ label, changes, selBefore, selAfter: this.selPaths(), page: this.page, mergeKey });
    this.emit("doc", { source: "visual" });
    if (extra.length) this.emit("files", { paths: extra.map((c) => c.path) });
    if (settingsAfter !== settingsBefore) this.emit("settings");
    this.emit("selection");
    this.afterChange();
    return result;
  }

  propagateGlobals(ids) {
    const gids = new Map();
    for (const id of ids) {
      const el = this.el(id);
      if (!el) continue;
      for (let n = el; n && n.nodeType === 1; n = n.parentNode) {
        const g = n.getAttribute && n.getAttribute(GLOBAL_ATTR);
        if (g) { if (!gids.has(g)) gids.set(g, n); break; }
      }
    }
    const changes = [];
    for (const [gid, instance] of gids) {
      const g = this.project.settings.globals[gid];
      if (!g) continue;
      const master = masterFrom(instance, gid);
      if (master === g.html) continue;
      g.html = master;
      // Other instances on this page, then every other page.
      syncDocument(this.doc, gid, master, this.counter, instance);
      const texts = textFiles(this.project);
      for (const c of syncAllPages(texts, gid, master, this.page)) {
        this.project.files[c.path] = { text: c.after };
        changes.push(c);
      }
    }
    return changes;
  }

  /** Replace whole files (or delete with after: null). changes: [{ path, after }]. */
  editFiles(label, changes, { mergeKey = null } = {}) {
    if (!this.project || !changes.length) return;
    const selBefore = this.selPaths();
    const recorded = [];
    let settingsChanged = false;
    for (const c of changes) {
      if (c.path === SETTINGS) {
        recorded.push({ path: SETTINGS, before: JSON.stringify(this.project.settings), after: c.after });
        this.project.settings = JSON.parse(c.after);
        settingsChanged = true;
        continue;
      }
      const cur = this.project.files[c.path];
      const before = cur ? (typeof cur.text === "string" ? cur.text : cur) : null;
      recorded.push({ path: c.path, before, after: c.after });
      this.writeFile(c.path, c.after);
    }
    const pageTouched = recorded.some((c) => c.path === this.page);
    if (this.page && !this.project.files[this.page]) this.openPage(listPages(this.project)[0] || null, { force: true });
    else if (pageTouched) { this.parsePage(selBefore); this.emit("doc", { source: "files" }); }
    this.history.push({ label, changes: recorded, selBefore, selAfter: this.selPaths(), page: this.page, mergeKey });
    this.emit("files", { paths: recorded.map((c) => c.path) });
    if (settingsChanged) this.emit("settings");
    this.emit("selection");
    this.afterChange();
  }

  writeFile(path, value) {
    if (value === null || value === undefined) delete this.project.files[path];
    else if (typeof value === "string") this.project.files[path] = { text: value };
    else this.project.files[path] = { data: value.data instanceof Uint8Array ? value.data : new Uint8Array(value.data), mime: value.mime };
  }

  /** A code edit to one file (merged into one undo step while typing). */
  setFileText(path, text, { label = `Edit ${path}` } = {}) {
    const cur = this.pageText(path);
    if (cur === text) return;
    const selBefore = this.selPaths();
    this.project.files[path] = { text };
    if (path === this.page) { this.parsePage(selBefore); this.emit("doc", { source: "code" }); }
    this.history.push({ label, changes: [{ path, before: cur, after: text }], selBefore, selAfter: this.selPaths(), page: this.page, mergeKey: `code:${path}` });
    this.emit("file", { path, source: "code" });
    this.afterChange();
  }

  editSettings(label, fn, { mergeKey = null } = {}) {
    if (!this.project) return;
    const before = JSON.stringify(this.project.settings);
    fn(this.project.settings);
    const after = JSON.stringify(this.project.settings);
    if (before === after) return;
    this.history.push({ label, changes: [{ path: SETTINGS, before, after }], selBefore: this.selPaths(), selAfter: this.selPaths(), page: this.page, mergeKey });
    this.emit("settings");
    this.afterChange();
  }

  applyEntry(entry, direction) {
    const paths = [];
    let settingsChanged = false;
    for (const c of entry.changes) {
      const value = direction === "undo" ? c.before : c.after;
      if (c.path === SETTINGS) {
        this.project.settings = JSON.parse(value);
        settingsChanged = true;
        continue;
      }
      this.writeFile(c.path, value);
      paths.push(c.path);
    }
    const sel = direction === "undo" ? entry.selBefore : entry.selAfter;
    if (entry.page && entry.page !== this.page && this.project.files[entry.page]) {
      this.page = entry.page;
      this.parsePage(sel);
      this.emit("page", { page: this.page });
    } else if (!this.project.files[this.page]) {
      this.openPage(listPages(this.project)[0] || null, { force: true });
    } else if (paths.includes(this.page) || settingsChanged) {
      this.parsePage(sel);
      this.emit("doc", { source: "history" });
    }
    if (paths.length) this.emit("files", { paths, source: "history" });
    if (settingsChanged) this.emit("settings");
    this.emit("selection");
    this.afterChange();
  }

  undo() {
    this.emit("before-history");
    const entry = this.history.undo();
    if (!entry) return;
    this.applyEntry(entry, "undo");
    this.announce(`Undid: ${entry.label}`);
  }

  redo() {
    this.emit("before-history");
    const entry = this.history.redo();
    if (!entry) return;
    this.applyEntry(entry, "redo");
    this.announce(`Redid: ${entry.label}`);
  }

  afterChange() {
    this.emit("history");
    this.setSaveState("dirty");
    this.saveSoon();
  }

  // --- saving -------------------------------------------------------------------------------------------

  setSaveState(state, error = null) {
    this.saveState = state;
    this.saveError = error;
    this.emit("save-state", { state, error });
  }

  async save() {
    if (!this.project) return;
    this.saveSoon.cancel();
    this.setSaveState("saving");
    try {
      await this.store.saveProject(this.project);
      if (this.saveState === "saving") this.setSaveState("saved");
    } catch (error) {
      const quota = error instanceof StorageError && error.quota;
      this.setSaveState("error", quota ? "Storage full" : "Save failed");
      this.notice(quota
        ? "Your changes could not be saved: the browser's storage is full. Download the project as a zip, then delete old projects or snapshots to free space."
        : `Your changes could not be saved (${error.message || error}). Download the project as a zip to keep a copy.`, { kind: "error", actions: [{ label: "Export zip", run: () => this.emit("request-export") }] });
    }
  }

  // --- UI hooks (set by the shell) --------------------------------------------------------------------------

  toast(message, opts) { this.ui.toast?.(message, opts); }
  notice(message, opts) { this.ui.notice?.(message, opts); }
  announce(message) { this.ui.announce?.(message); }
}
