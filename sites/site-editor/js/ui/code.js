// Code mode: file tabs, CodeMirror 5 editors (one document per file, keeping its own undo
// history), completions for HTML/Bootstrap classes, CSS/design variables and JavaScript,
// a find/replace bar, formatting, the split live preview and the bottom dock (console,
// project search, diff).

import { h, clear, icon, iconButton, debounce, isPhone } from "./dom.js";
import { loadBeautifier, loadCodeMirror } from "./loader.js";
import { formatText, formatterFor } from "../core/format.js";
import { BOOTSTRAP_CLASSES, CSS_PROPERTIES, CSS_VALUES, DESIGN_VARS, DOM_APIS, JS_KEYWORDS, JS_SNIPPETS } from "../core/completions.js";
import { generatedFiles } from "../core/build.js";
import { isImagePath, isPagePath, isTextPath } from "../core/paths.js";
import { textFiles } from "../core/project.js";
import { prefs } from "./store.js";

const MODE = { html: "htmlmixed", htm: "htmlmixed", css: "css", js: "javascript", mjs: "javascript", json: { name: "javascript", json: true }, svg: "xml", xml: "xml", md: "text/plain", txt: "text/plain" };

export class CodeView {
  constructor(ctx) {
    this.ctx = ctx;
    this.app = ctx.app;
    this.root = document.getElementById("code-view");
    this.open = [];
    this.docs = new Map();
    this.currentPath = null;
    this.cm = null;
    this.CodeMirror = null;
    this.previewOn = prefs.get("codePreview", true) !== false;
    // Paths whose editor document has edits not yet written to the project. The debounced
    // write-back saves all of them, so typing in another file never drops a pending save.
    this.dirty = new Set();
    this.writeBack = debounce(() => this.flushDirty(), 250);
    this.build();
    this.bindApp();
  }

  build() {
    const toolbar = h("div", { class: "code-toolbar", role: "toolbar", "aria-label": "Code tools" },
      iconButton("menu", "Show files", () => { this.ctx.shell.showTab("left", "files", { open: true }); this.ctx.shell.openPane("left"); }, { class: "tablet-only" }),
      h("button", { type: "button", class: "btn small", onclick: () => this.formatCurrent() }, icon("format"), h("span", { text: "Format file" })),
      h("button", { type: "button", class: "btn small", onclick: () => this.formatProject() }, h("span", { text: "Format project" })),
      h("button", { type: "button", class: "btn small", onclick: () => this.toggleFind(true) }, icon("search"), h("span", { text: "Find" })),
      h("span", { class: "toolbar-sep" }),
      h("button", { type: "button", class: "btn small", onclick: () => this.openDock("console") }, icon("console"), h("span", { text: "Console" })),
      h("button", { type: "button", class: "btn small", onclick: () => this.openDock("search") }, icon("search"), h("span", { text: "Search project" })),
      h("button", { type: "button", class: "btn small", onclick: () => this.openDock("diff") }, icon("diff"), h("span", { text: "Diff" })),
      h("span", { class: "toolbar-sep" }),
      h("button", { type: "button", class: "btn small", id: "toggle-code-preview", "aria-pressed": String(this.previewOn), onclick: () => this.togglePreview() }, icon("eye"), h("span", { text: "Live preview" })));
    this.tabs = h("div", { class: "file-tabs", role: "tablist", "aria-label": "Open files" });
    this.findBar = h("div", { class: "find-bar", hidden: true });
    this.host = h("div", { class: "editor-host" }, h("p", { class: "editor-loading", text: "Open a file from the Files panel." }));
    this.readonlyNote = h("p", { class: "cm-readonly-note", hidden: true, text: "Generated from the editor's settings: read-only." });
    this.main = h("div", { class: "code-main" }, this.tabs, this.readonlyNote, this.findBar, this.host);
    this.previewBox = h("div", { class: "code-preview" });
    this.split = h("div", { class: `code-split${this.previewOn ? "" : " preview-off"}` }, this.main, this.previewBox);
    this.dock = h("div", { class: "dock collapsed", id: "code-dock" });
    this.root.append(toolbar, this.split, this.dock);
    this.buildFindBar();
  }

  bindApp() {
    const app = this.app;
    app.on("project", () => { this.closeAll(); });
    app.on("mode", ({ mode }) => {
      if (mode === "code") {
        this.ensureEditor().then(() => {
          if (app.mode !== "code") return; // the user moved on while the editor was loading
          if (!this.currentPath && app.page) this.openFile(app.page, { show: false });
          else this.cm?.refresh();
        }).catch(() => {});
        this.ctx.preview.mount(this.previewBox);
      }
    });
    const sync = () => this.syncFromProject();
    app.on("doc", ({ source }) => { if (source !== "code") sync(); });
    app.on("files", sync);
    app.on("settings", sync);
    app.on("page", () => { if (app.mode === "code" && app.page && this.open.length === 0) this.openFile(app.page, { show: false }); });
  }

  async ensureEditor() {
    if (this.cm) return this.cm;
    if (this.loading) return this.loading;
    clear(this.host).append(h("p", { class: "editor-loading", text: "Loading the code editor…" }));
    this.loading = loadCodeMirror().then((CM) => {
      this.CodeMirror = CM;
      clear(this.host);
      const cm = CM(this.host, {
        lineNumbers: true,
        lineWrapping: isPhone(),
        tabSize: 2,
        indentUnit: 2,
        indentWithTabs: false,
        autoCloseTags: true,
        autoCloseBrackets: true,
        matchBrackets: true,
        matchTags: { bothTags: true },
        inputStyle: "contenteditable",
        screenReaderLabel: "Code editor",
        extraKeys: {
          "Ctrl-Space": (c) => this.complete(c, true),
          "Cmd-Space": (c) => this.complete(c, true),
          "Ctrl-F": () => this.toggleFind(true),
          "Cmd-F": () => this.toggleFind(true),
          "Shift-Alt-F": () => this.formatCurrent(),
          Esc: () => this.toggleFind(false),
          Tab: (c) => (c.somethingSelected() ? c.indentSelection("add") : c.replaceSelection("  ", "end")),
          "Shift-Tab": (c) => c.indentSelection("subtract"),
        },
      });
      cm.on("changes", (c, changes) => {
        if (this.applyingExternal || !this.currentPath || this.isReadonly(this.currentPath)) return;
        if (changes.every((ch) => ch.origin === "setValue")) return;
        this.dirty.add(this.currentPath);
        this.writeBack();
      });
      cm.on("inputRead", (c, change) => {
        const ch = change.text.join("");
        if (/^[\w<.\-:@]$/.test(ch)) this.complete(c, false);
      });
      cm.getInputField().setAttribute("aria-label", "Code editor");
      this.cm = cm;
      if (this.currentPath) this.showDoc(this.currentPath);
      return cm;
    }).catch((error) => {
      clear(this.host).append(h("p", { class: "hint error", text: `The code editor could not load: ${error.message}` }));
      throw error;
    });
    return this.loading;
  }

  isReadonly(path) {
    return Boolean(this.generatedPaths?.has(path));
  }

  textFor(path) {
    const gen = generatedFiles(this.app.project);
    this.generatedPaths = new Set(Object.keys(gen));
    if (gen[path] !== undefined && !this.app.project.files[path]) return gen[path];
    return this.app.pageText(path);
  }

  modeFor(path) {
    const ext = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
    return MODE[ext] || "text/plain";
  }

  async openFile(path, { line = null, column = null, show = true } = {}) {
    if (!this.app.project) return;
    // Save pending edits (including text CodeMirror has not read yet) before switching.
    this.syncInput();
    this.writeBack.cancel();
    this.flushDirty();
    const text = this.textFor(path);
    if (text === null || text === undefined) { this.showAsset(path); return; }
    if (!this.open.includes(path)) this.open.push(path);
    this.currentPath = path;
    if (show && this.app.mode !== "code") this.ctx.shell.setMode("code");
    await this.ensureEditor();
    if (this.app.mode !== "code" && !show) return;
    this.showDoc(path);
    this.renderTabs();
    if (line) {
      const pos = { line: Math.max(0, line - 1), ch: Math.max(0, (column || 1) - 1) };
      this.cm.setCursor(pos);
      this.cm.scrollIntoView(pos, 80);
    }
    if (isPagePath(path) && path !== this.app.page && this.app.project.files[path]) this.app.openPage(path);
    this.cm.focus();
  }

  showDoc(path) {
    if (!this.cm) return;
    // Never replace unsaved edits with the project's older text: save them first.
    if (this.dirty.has(path)) this.flush(path);
    let doc = this.docs.get(path);
    const text = this.textFor(path) ?? "";
    if (!doc) {
      doc = this.CodeMirror.Doc(text, this.modeFor(path));
      this.docs.set(path, doc);
    } else if (doc.getValue() !== text) {
      this.applyingExternal = true;
      doc.setValue(text);
      this.applyingExternal = false;
    }
    if (this.cm.getDoc() !== doc) this.cm.swapDoc(doc);
    const ro = this.isReadonly(path);
    this.cm.setOption("readOnly", ro);
    this.readonlyNote.hidden = !ro;
    this.cm.getInputField().setAttribute("aria-label", `Code editor: ${path}`);
    this.cm.refresh();
  }

  showAsset(path) {
    const f = this.app.project.files[path];
    if (!f) return;
    this.ctx.shell.setMode("code");
    this.currentPath = null;
    this.renderTabs();
    const url = URL.createObjectURL(new Blob([f.data || f.text], { type: f.mime || "image/svg+xml" }));
    const img = h("img", { src: url, alt: `Preview of ${path}` });
    img.style.setProperty("max-inline-size", "100%");
    img.style.setProperty("max-block-size", "60vh");
    this.cm = null;
    this.loading = null;
    this.docs.clear();
    clear(this.host).append(h("div", { class: "start" }, h("h2", { class: "panel-title", text: path }), img, h("p", { class: "hint", text: `${f.mime || "image"} · ${(f.data?.byteLength ?? f.text.length).toLocaleString("en")} bytes` })));
  }

  renderTabs() {
    const t = clear(this.tabs);
    for (const path of this.open) {
      const current = path === this.currentPath;
      t.append(h("div", { class: "file-tab", "aria-current": String(current) },
        h("button", { type: "button", class: "open-file", role: "tab", "aria-selected": String(current), title: path, onclick: () => this.openFile(path) }, path.split("/").pop()),
        h("button", { type: "button", "aria-label": `Close ${path}`, onclick: () => this.close(path) }, "×")));
    }
  }

  close(path) {
    this.flush(path);
    this.open = this.open.filter((p) => p !== path);
    this.docs.delete(path);
    if (this.currentPath === path) {
      this.currentPath = this.open[this.open.length - 1] || null;
      if (this.currentPath) this.showDoc(this.currentPath);
      else if (this.cm) this.cm.swapDoc(this.CodeMirror.Doc("", "text/plain"));
    }
    this.renderTabs();
  }

  closed(path) { if (this.open.includes(path)) this.close(path); }

  renamed(from, to) {
    if (!this.open.includes(from)) return;
    // Unsaved edits made under the old name move with the file instead of being dropped.
    const pending = this.dirty.has(from) ? this.docs.get(from)?.getValue() : undefined;
    this.dirty.delete(from);
    this.open = this.open.map((p) => (p === from ? to : p));
    this.docs.delete(from);
    if (pending !== undefined && this.app.project?.files[to] && !this.isReadonly(to)) this.app.setFileText(to, pending);
    if (this.currentPath === from) { this.currentPath = to; this.showDoc(to); }
    this.renderTabs();
  }

  closeAll() {
    this.open = [];
    this.docs.clear();
    this.currentPath = null;
    this.renderTabs();
  }

  /**
   * CodeMirror's contenteditable input style applies typed text to the document up to 80 ms
   * later, and IME text only when composition ends. Read it now, before the document is
   * saved or swapped, or a quick switch or export would drop the last keystrokes.
   * (display.input is CodeMirror 5 internals; the input style only exists in this version.)
   */
  syncInput() {
    const input = this.cm?.display?.input;
    if (!input) return;
    try {
      if (typeof input.forceCompositionEnd === "function") input.forceCompositionEnd();
      if (input.readDOMTimeout != null && typeof input.updateFromDOM === "function") input.updateFromDOM();
      else if (typeof input.poll === "function") input.poll(); // the textarea input style
    } catch {
      // Never let the input layer block a save.
    }
  }

  flush(path = this.currentPath) {
    if (!path) return;
    if (path === this.currentPath) this.syncInput();
    this.dirty.delete(path);
    if (this.isReadonly(path)) return;
    const doc = this.docs.get(path);
    if (!doc || !this.app.project?.files[path]) return;
    const text = doc.getValue();
    if (text !== this.app.pageText(path)) this.app.setFileText(path, text);
  }

  flushDirty() {
    for (const path of [...this.dirty]) this.flush(path);
  }

  /** Project files changed elsewhere (visual edits, undo, replace all): update open documents. */
  syncFromProject() {
    if (!this.app.project) return;
    for (const path of [...this.open]) {
      const text = this.textFor(path);
      if (text === null || text === undefined) { this.close(path); continue; }
      const doc = this.docs.get(path);
      if (doc && doc.getValue() !== text) {
        const cursor = doc.getCursor();
        const scroll = this.cm && this.cm.getDoc() === doc ? this.cm.getScrollInfo() : null;
        this.applyingExternal = true;
        doc.setValue(text);
        this.applyingExternal = false;
        doc.setCursor(cursor);
        if (scroll) this.cm.scrollTo(scroll.left, scroll.top);
      }
    }
  }

  // --- completions ----------------------------------------------------------------------------------------

  complete(cm, explicit) {
    const CM = this.CodeMirror;
    if (!CM || !cm.showHint) return;
    cm.showHint({ hint: (c, opts) => this.hint(c, opts, explicit), completeSingle: false, closeCharacters: /[\s()[\]{};>,]/ });
  }

  hint(cm, opts, explicit) {
    const CM = this.CodeMirror;
    const cur = cm.getCursor();
    const token = cm.getTokenAt(cur);
    const inner = CM.innerMode(cm.getMode(), token.state);
    const mode = inner.mode.name;
    const line = cm.getLine(cur.line).slice(0, cur.ch);
    const wordMatch = /[\w$@.:-]*$/.exec(line);
    const word = wordMatch ? wordMatch[0] : "";
    const from = CM.Pos(cur.line, cur.ch - word.length);
    const to = cur;
    const pick = (list, prefix = word) => {
      const p = prefix.toLowerCase();
      return list.filter((x) => (typeof x === "string" ? x : x.displayText).toLowerCase().startsWith(p) && (typeof x === "string" ? x : x.text) !== prefix).slice(0, 60);
    };
    if (mode === "xml") {
      // Inside class="…": Bootstrap classes.
      const m = /class\s*=\s*["'][^"']*$/.exec(line);
      if (m) {
        const cls = /[\w-]*$/.exec(line)[0];
        if (!cls && !explicit) return null;
        return { list: pick(BOOTSTRAP_CLASSES, cls), from: CM.Pos(cur.line, cur.ch - cls.length), to };
      }
      const res = CM.hint.html ? CM.hint.html(cm, { ...opts, completeSingle: false }) : null;
      if (res && res.list.length) return res;
      return null;
    }
    if (mode === "css") {
      if (/var\(\s*-*[\w-]*$/.test(line) || /--[\w-]*$/.test(line)) {
        const v = /-{0,2}[\w-]*$/.exec(line)[0];
        return { list: pick(DESIGN_VARS, v), from: CM.Pos(cur.line, cur.ch - v.length), to };
      }
      const afterColon = /:\s*[^;]*$/.test(line) && !/[{]\s*[\w-]*$/.test(line);
      if (afterColon) {
        const base = CM.hint.css ? CM.hint.css(cm) : null;
        const extra = pick([...CSS_VALUES, ...DESIGN_VARS.map((d) => `var(${d})`)]);
        const list = [...new Set([...(base?.list || []), ...extra])].slice(0, 60);
        return list.length ? { list, from: base?.from || from, to: base?.to || to } : null;
      }
      if (!word && !explicit) return null;
      return { list: pick(CSS_PROPERTIES).map((p) => ({ text: `${p}: `, displayText: p })), from, to };
    }
    if (mode === "javascript") {
      if (!word && !explicit) return null;
      const list = [...pick(DOM_APIS), ...pick(JS_KEYWORDS), ...JS_SNIPPETS.filter((s) => explicit || s.displayText.toLowerCase().includes(word.toLowerCase()))];
      return list.length ? { list: list.slice(0, 60), from, to } : null;
    }
    return null;
  }

  // --- find / replace in the current file -----------------------------------------------------------------------

  buildFindBar() {
    const q = h("input", { type: "search", id: "find-q", placeholder: "Find", "aria-label": "Find in file", autocomplete: "off", spellcheck: "false" });
    const r = h("input", { type: "text", id: "find-r", placeholder: "Replace with", "aria-label": "Replace with", autocomplete: "off", spellcheck: "false" });
    const status = h("span", { class: "hint", role: "status" });
    const caseBox = h("input", { type: "checkbox", id: "find-case" });
    const reBox = h("input", { type: "checkbox", id: "find-re" });
    const query = () => {
      if (!q.value) return null;
      if (!reBox.checked) return caseBox.checked ? q.value : q.value;
      try { return new RegExp(q.value, caseBox.checked ? "" : "i"); } catch { status.textContent = "Invalid regular expression"; return null; }
    };
    const find = (back = false) => {
      if (!this.cm || !q.value) return;
      const qq = query();
      if (!qq) return;
      let c = this.cm.getSearchCursor(qq, back ? this.cm.getCursor("from") : this.cm.getCursor("to"), { caseFold: !caseBox.checked });
      if (!(back ? c.findPrevious() : c.findNext())) {
        c = this.cm.getSearchCursor(qq, back ? this.CodeMirror.Pos(this.cm.lastLine()) : this.CodeMirror.Pos(this.cm.firstLine(), 0), { caseFold: !caseBox.checked });
        if (!(back ? c.findPrevious() : c.findNext())) { status.textContent = "No matches"; return; }
      }
      this.cm.setSelection(c.from(), c.to());
      this.cm.scrollIntoView({ from: c.from(), to: c.to() }, 60);
      status.textContent = `Line ${c.from().line + 1}`;
    };
    const replaceAll = () => {
      if (!this.cm || !q.value || this.isReadonly(this.currentPath)) return;
      const qq = query();
      if (!qq) return;
      let n = 0;
      this.cm.operation(() => {
        const c = this.cm.getSearchCursor(qq, this.CodeMirror.Pos(this.cm.firstLine(), 0), { caseFold: !caseBox.checked });
        while (c.findNext()) { c.replace(r.value); n += 1; if (n > 10000) break; }
      });
      status.textContent = `Replaced ${n}`;
    };
    q.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); find(e.shiftKey); } if (e.key === "Escape") this.toggleFind(false); });
    this.findBar.append(q,
      h("button", { type: "button", class: "btn small", onclick: () => find(true) }, "Previous"),
      h("button", { type: "button", class: "btn small", onclick: () => find(false) }, "Next"),
      r,
      h("button", { type: "button", class: "btn small", onclick: () => { if (this.cm?.somethingSelected() && !this.isReadonly(this.currentPath)) this.cm.replaceSelection(r.value); find(false); } }, "Replace"),
      h("button", { type: "button", class: "btn small", onclick: replaceAll }, "Replace all"),
      h("label", { class: "check" }, caseBox, h("span", { text: "Aa" })),
      h("label", { class: "check" }, reBox, h("span", { text: ".*" })),
      iconButton("close", "Close find", () => this.toggleFind(false), { class: "small" }), status);
    this.findInput = q;
  }

  toggleFind(on) {
    this.findBar.hidden = !on;
    if (on) { this.findInput.focus(); if (this.cm?.somethingSelected()) this.findInput.value = this.cm.getSelection().slice(0, 200); }
    else this.cm?.focus();
  }

  // --- formatting ---------------------------------------------------------------------------------------------------

  async formatCurrent() {
    const path = this.currentPath;
    if (!path || this.isReadonly(path)) { this.app.toast("Open an HTML, CSS or JS file to format it."); return; }
    if (!formatterFor(path)) { this.app.toast("This file type has no formatter."); return; }
    this.flush(path);
    try {
      const b = await loadBeautifier();
      const before = this.app.pageText(path);
      const after = formatText(path, before, b);
      if (after === before) { this.app.toast("Already formatted."); return; }
      this.app.editFiles(`Format ${path}`, [{ path, after }]);
      this.app.toast(`Formatted ${path}.`);
    } catch (error) {
      this.app.toast(`Formatting failed: ${error.message}`, { kind: "error" });
    }
  }

  async formatProject() {
    this.flush();
    try {
      const b = await loadBeautifier();
      const changes = [];
      for (const [path, text] of Object.entries(textFiles(this.app.project))) {
        if (!formatterFor(path)) continue;
        const after = formatText(path, text, b);
        if (after !== text) changes.push({ path, after });
      }
      if (!changes.length) { this.app.toast("Every file is already formatted."); return; }
      await this.ctx.snapshot("Before formatting the project");
      this.app.editFiles(`Format project (${changes.length} files)`, changes);
      this.app.toast(`Formatted ${changes.length} file(s). Undo with Ctrl+Z.`);
    } catch (error) {
      this.app.toast(`Formatting failed: ${error.message}`, { kind: "error" });
    }
  }

  // --- layout helpers -----------------------------------------------------------------------------------------------

  togglePreview() {
    this.previewOn = !this.previewOn;
    prefs.set("codePreview", this.previewOn);
    if (isPhone()) {
      this.split.classList.toggle("show-preview", this.previewOn);
      this.split.classList.remove("preview-off");
    } else {
      this.split.classList.toggle("preview-off", !this.previewOn);
    }
    document.getElementById("toggle-code-preview").setAttribute("aria-pressed", String(this.previewOn));
    if (this.previewOn) this.ctx.preview.mount(this.previewBox);
    setTimeout(() => this.cm?.refresh(), 0);
  }

  openDock(tab) {
    if (this.app.mode !== "code" && this.app.mode !== "preview") this.ctx.shell.setMode("code");
    const dock = this.app.mode === "preview" ? document.getElementById("preview-dock") || this.dock : this.dock;
    this.ctx.dock.mount(dock, tab);
  }
}
