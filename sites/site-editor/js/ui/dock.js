// The bottom dock in code and preview modes: JavaScript console, project-wide search and
// replace (run in a worker with a time limit), and the diff viewer.

import { h, clear, icon, iconButton, select as selectEl, formatTime, nextId } from "./dom.js";
import { buildMatcher, replaceInFiles, replaceInText } from "../core/search.js";
import { diffText, diffStats, hunks, sideBySide } from "../core/diff.js";
import { textFiles } from "../core/project.js";

const LEVELS = ["log", "info", "warn", "error"];

// --- console ------------------------------------------------------------------------------------------------

export class ConsolePanel {
  constructor(ctx) {
    this.ctx = ctx;
    this.entries = [];
    this.filters = { log: true, info: true, warn: true, error: true, debug: true };
    this.list = null;
  }

  add(m, source = "preview") {
    const level = LEVELS.includes(m.level) ? m.level : m.level === "debug" ? "log" : "log";
    this.entries.push({ level, text: String(m.text), file: m.file || "", line: m.line || 0, column: m.column || 0, uncaught: Boolean(m.uncaught), source, kind: m.kind || "" });
    if (this.entries.length > 500) this.entries.splice(0, this.entries.length - 500);
    this.ctx.app.emit("console", { count: this.entries.length });
    if (this.list && this.list.isConnected) this.appendRow(this.entries[this.entries.length - 1]);
  }

  newRun(page) {
    this.entries = this.entries.filter((e) => (e.source !== "preview" || e.kind === "result") && e.kind !== "run");
    if (this.list && this.list.isConnected) this.redraw();
    this.add({ level: "info", text: `Preview of ${page} started`, kind: "run" }, "editor");
  }

  render(container) {
    const filters = h("div", { class: "console-filters", role: "group", "aria-label": "Show levels" });
    for (const l of LEVELS) {
      const cb = h("input", { type: "checkbox", id: `con-${l}`, checked: this.filters[l] || null });
      cb.addEventListener("change", () => { this.filters[l] = cb.checked; this.redraw(); });
      filters.append(h("label", { class: "check" }, cb, h("span", { text: l })));
    }
    this.list = h("ul", { class: "console-list", "aria-live": "polite", "aria-label": "Console messages" });
    const input = h("input", { type: "text", id: "console-eval", placeholder: "Evaluate an expression in the preview, e.g. document.title", autocomplete: "off", spellcheck: "false" });
    const run = async () => {
      const expr = input.value.trim();
      if (!expr) return;
      if (expr.length > 2000) { this.add({ level: "error", text: "The expression is too long (2000 characters at most)." }, "editor"); return; }
      this.add({ level: "log", text: `> ${expr}`, kind: "result" }, "editor");
      try {
        const r = await this.ctx.preview.evaluate(expr);
        this.add({ level: r.ok ? "log" : "error", text: r.text, kind: "result" }, "preview-eval");
      } catch (error) {
        this.add({ level: "error", text: error.message }, "editor");
      }
      input.value = "";
    };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); run(); } });
    container.append(
      h("div", { class: "dock-head" }, filters, h("button", { type: "button", class: "btn small", onclick: () => { this.entries = []; this.redraw(); } }, "Clear")),
      h("div", { class: "dock-body" }, this.list),
      h("div", { class: "console-input" }, h("label", { class: "visually-hidden", for: "console-eval", text: "Expression to evaluate in the preview" }), input, h("button", { type: "button", class: "btn small", onclick: run }, "Run")));
    this.redraw();
  }

  redraw() {
    if (!this.list) return;
    clear(this.list);
    for (const e of this.entries) this.appendRow(e);
  }

  appendRow(e) {
    if (!this.filters[e.level]) return;
    const li = h("li", { class: `${e.level}${e.kind === "result" ? " result" : ""}`, "data-level": e.level },
      h("span", { class: "lvl", text: e.uncaught ? "uncaught" : e.level }),
      h("span", { class: "msg", text: e.text }));
    if (e.file) {
      li.append(h("button", { type: "button", class: "src", title: `Open ${e.file}`, onclick: () => this.ctx.code.openFile(e.file, { line: e.line, column: e.column }) }, `${e.file}${e.line ? `:${e.line}` : ""}`));
    }
    this.list.append(li);
    this.list.parentElement && (this.list.parentElement.scrollTop = this.list.parentElement.scrollHeight);
  }
}

// --- project search ---------------------------------------------------------------------------------------------

export class SearchPanel {
  constructor(ctx) {
    this.ctx = ctx;
    this.state = { query: "", replace: "", caseSensitive: false, wholeWord: false, regex: false };
    this.result = null;
    this.error = "";
  }

  render(container) {
    const s = this.state;
    const q = h("input", { type: "search", id: "search-q", value: s.query, placeholder: "Search all files", autocomplete: "off", spellcheck: "false" });
    const r = h("input", { type: "text", id: "search-r", value: s.replace, placeholder: "Replace with ($1 for regex groups)", autocomplete: "off", spellcheck: "false" });
    const opt = (key, label, title) => {
      const cb = h("input", { type: "checkbox", id: `search-${key}`, checked: s[key] || null });
      cb.addEventListener("change", () => { s[key] = cb.checked; });
      return h("label", { class: "check", title }, cb, h("span", { text: label }));
    };
    q.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); s.query = q.value; this.run(); } });
    q.addEventListener("input", () => { s.query = q.value; });
    r.addEventListener("input", () => { s.replace = r.value; });
    this.results = h("div", { class: "dock-body search-panel" });
    container.append(
      h("div", { class: "dock-head" },
        h("label", { class: "visually-hidden", for: "search-q", text: "Search" }), h("div", { class: "grow", style: { "min-inline-size": "140px", flex: "1 1 160px" } }, q),
        h("label", { class: "visually-hidden", for: "search-r", text: "Replace" }), h("div", { class: "grow", style: { "min-inline-size": "140px", flex: "1 1 160px" } }, r),
        opt("caseSensitive", "Match case", "Case sensitive"), opt("wholeWord", "Whole word", "Whole words only"), opt("regex", "Regex", "Regular expression"),
        h("button", { type: "button", class: "btn small primary", onclick: () => { s.query = q.value; this.run(); } }, "Search"),
        h("button", { type: "button", class: "btn small", onclick: () => { s.query = q.value; this.replaceAll(); } }, "Replace all")),
      this.results);
    this.draw();
  }

  options() {
    const s = this.state;
    return { query: s.query, caseSensitive: s.caseSensitive, wholeWord: s.wholeWord, regex: s.regex };
  }

  /** Search in a worker; a pattern that runs longer than the limit is stopped. */
  searchInWorker(files, options, timeoutMs = 2000) {
    return new Promise((resolve) => {
      let worker;
      try { worker = new Worker("js/search-worker.js", { type: "module" }); } catch { resolve(null); return; }
      const timer = setTimeout(() => { worker.terminate(); resolve({ ok: false, error: `The search took longer than ${timeoutMs / 1000} s and was stopped. Simplify the pattern.` }); }, timeoutMs);
      worker.onmessage = (e) => { clearTimeout(timer); worker.terminate(); resolve(e.data); };
      worker.onerror = () => { clearTimeout(timer); worker.terminate(); resolve(null); };
      worker.postMessage({ files, options });
    });
  }

  async run() {
    const app = this.ctx.app;
    this.ctx.code.flush();
    const check = buildMatcher(this.options());
    if (check.error) { this.error = check.error; this.result = null; this.draw(); return; }
    this.error = "";
    this.busy = true;
    this.draw();
    const files = textFiles(app.project);
    const res = await this.searchInWorker(files, this.options());
    this.busy = false;
    if (!res) { this.error = "Search could not start."; this.result = null; }
    else if (!res.ok) { this.error = res.error; this.result = null; }
    else if (res.result.error) { this.error = res.result.error; this.result = null; }
    else this.result = res.result;
    this.draw();
  }

  draw() {
    const box = this.results;
    if (!box) return;
    clear(box);
    if (this.busy) { box.append(h("p", { class: "hint", role: "status", text: "Searching…" })); return; }
    if (this.error) { box.append(h("p", { class: "hint error", role: "alert", text: this.error })); return; }
    if (!this.result) { box.append(h("p", { class: "hint", text: "Search every page, stylesheet and script in the project. Regular expressions are checked for patterns that could run for a very long time." })); return; }
    const { matches, truncated } = this.result;
    const files = new Set(matches.map((m) => m.path));
    box.append(h("p", { class: "hint", role: "status", text: `${matches.length}${truncated ? "+" : ""} match${matches.length === 1 ? "" : "es"} in ${files.size} file${files.size === 1 ? "" : "s"}` }));
    const ul = h("ul", { class: "search-results" });
    let last = null;
    for (const m of matches.slice(0, 1000)) {
      if (m.path !== last) { ul.append(h("li", { class: "file-group", text: m.path })); last = m.path; }
      const pre = m.preview.slice(0, m.previewStart);
      const hit = m.preview.slice(m.previewStart, m.previewEnd);
      const post = m.preview.slice(m.previewEnd);
      ul.append(h("li", { class: "match", "data-path": m.path, "data-line": String(m.line) },
        h("button", { type: "button", class: "goto", title: `${m.path}:${m.line}:${m.column}`, onclick: () => this.ctx.code.openFile(m.path, { line: m.line, column: m.column }) },
          h("span", { class: "meta", text: `${m.line}: ` }), pre, h("mark", { text: hit }), post),
        h("button", { type: "button", class: "btn small", "aria-label": `Replace this match on line ${m.line} of ${m.path}`, onclick: () => this.replaceOne(m) }, "Replace")));
    }
    box.append(ul);
  }

  replaceOne(m) {
    const app = this.ctx.app;
    const text = app.pageText(m.path);
    if (text === null) return;
    const { text: after, count } = replaceInText(text, this.options(), this.state.replace, m.index);
    if (!count) return;
    app.editFiles(`Replace in ${m.path}`, [{ path: m.path, after }]);
    this.run();
  }

  async replaceAll() {
    const app = this.ctx.app;
    this.ctx.code.flush();
    const check = buildMatcher(this.options());
    if (check.error) { this.error = check.error; this.draw(); return; }
    const pre = await this.searchInWorker(textFiles(app.project), this.options());
    if (!pre || !pre.ok || pre.result.error) { this.error = pre?.error || pre?.result?.error || "Search failed."; this.draw(); return; }
    const { changes, total } = replaceInFiles(textFiles(app.project), this.options(), this.state.replace);
    if (!total) { this.error = ""; this.result = { matches: [], truncated: false }; this.draw(); app.toast("No matches to replace."); return; }
    await this.ctx.snapshot(`Before replacing “${this.state.query.slice(0, 40)}”`);
    app.editFiles(`Replace ${total} match${total === 1 ? "" : "es"} in ${changes.length} file${changes.length === 1 ? "" : "s"}`, changes.map((c) => ({ path: c.path, after: c.after })));
    app.toast(`Replaced ${total} match${total === 1 ? "" : "es"} in ${changes.length} file${changes.length === 1 ? "" : "s"}.`, { action: { label: "Undo", run: () => app.undo() } });
    this.run();
  }
}

// --- diff viewer ------------------------------------------------------------------------------------------------

export class DiffPanel {
  constructor(ctx) {
    this.ctx = ctx;
    this.mode = "snapshot";
    this.view = "side";
    this.a = "";
    this.b = "";
    this.snapA = null;
    this.snapB = null;
    this.snapshots = [];
  }

  async render(container) {
    const app = this.ctx.app;
    const head = h("div", { class: "dock-head" });
    const body = h("div", { class: "dock-body diff-panel" });
    container.append(head, body);
    try { this.snapshots = await this.ctx.store.listSnapshots(app.project.id); } catch { this.snapshots = []; }
    const files = Object.keys(textFiles(app.project)).sort();
    if (!this.a || !files.includes(this.a)) this.a = this.ctx.code.currentPath && files.includes(this.ctx.code.currentPath) ? this.ctx.code.currentPath : app.page || files[0];
    if (!this.b || !files.includes(this.b)) this.b = files.find((f) => f !== this.a) || this.a;
    const mode = selectEl([["snapshot", "File vs last snapshot"], ["snapshots", "Two snapshots"], ["files", "Two files"]], this.mode, { id: "diff-mode", "aria-label": "Compare" });
    mode.addEventListener("change", () => { this.mode = mode.value; this.rerender(); });
    const fileA = selectEl(files.map((f) => [f, f]), this.a, { id: "diff-a", "aria-label": this.mode === "files" ? "First file" : "File" });
    fileA.addEventListener("change", () => { this.a = fileA.value; this.rerender(); });
    const view = selectEl([["side", "Side by side"], ["unified", "Unified"]], this.view, { id: "diff-view", "aria-label": "View" });
    view.addEventListener("change", () => { this.view = view.value; this.rerender(); });
    head.append(mode, fileA);
    if (this.mode === "files") {
      const fileB = selectEl(files.map((f) => [f, f]), this.b, { id: "diff-b", "aria-label": "Second file" });
      fileB.addEventListener("change", () => { this.b = fileB.value; this.rerender(); });
      head.append(fileB);
    }
    const snapOpts = this.snapshots.map((s) => [String(s.key), `${formatTime(s.time)} – ${s.label}`]);
    if (this.mode === "snapshots") {
      if (!this.snapA && this.snapshots[1]) this.snapA = String(this.snapshots[1].key);
      if (!this.snapB && this.snapshots[0]) this.snapB = String(this.snapshots[0].key);
      const sa = selectEl(snapOpts, this.snapA, { id: "diff-snap-a", "aria-label": "Older snapshot" });
      const sb = selectEl(snapOpts, this.snapB, { id: "diff-snap-b", "aria-label": "Newer snapshot" });
      sa.addEventListener("change", () => { this.snapA = sa.value; this.rerender(); });
      sb.addEventListener("change", () => { this.snapB = sb.value; this.rerender(); });
      head.append(sa, sb);
    }
    head.append(view, h("button", { type: "button", class: "btn small", onclick: async () => { await this.ctx.snapshot("Manual snapshot"); this.rerender(); } }, icon("camera"), h("span", { text: "Take snapshot" })));

    let left = "";
    let right = "";
    let leftName = "";
    let rightName = "";
    if (this.mode === "files") {
      left = app.pageText(this.a) ?? ""; right = app.pageText(this.b) ?? ""; leftName = this.a; rightName = this.b;
    } else if (this.mode === "snapshot") {
      const snap = this.snapshots.find((s) => s.files && Object.prototype.hasOwnProperty.call(s.files, this.a));
      if (!snap) { body.append(h("p", { class: "hint", text: "No snapshot of this file yet. Snapshots are taken when you open a project, press Ctrl+S, or before Replace all and Format project." })); return; }
      left = snap.files[this.a]; right = app.pageText(this.a) ?? ""; leftName = `${this.a} (snapshot ${formatTime(snap.time)})`; rightName = `${this.a} (now)`;
    } else {
      const sa = this.snapshots.find((s) => String(s.key) === this.snapA);
      const sb = this.snapshots.find((s) => String(s.key) === this.snapB);
      if (!sa || !sb) { body.append(h("p", { class: "hint", text: "Take at least two snapshots to compare them." })); return; }
      left = sa.files?.[this.a] ?? ""; right = sb.files?.[this.a] ?? ""; leftName = `${this.a} (${formatTime(sa.time)})`; rightName = `${this.a} (${formatTime(sb.time)})`;
    }
    let ops;
    try { ops = diffText(left, right); } catch (error) { body.append(h("p", { class: "hint error", text: error.message })); return; }
    const st = diffStats(ops);
    body.append(h("p", { class: "diff-summary", role: "status", text: st.changed ? `${st.added} line${st.added === 1 ? "" : "s"} added, ${st.removed} removed` : "No differences" }));
    if (!st.changed) return;
    body.append(this.view === "side" ? this.sideTable(ops, leftName, rightName) : this.unifiedTable(ops, leftName, rightName));
  }

  rerender() {
    this.ctx.dock.refresh();
  }

  sideTable(ops, leftName, rightName) {
    const table = h("table", { class: "diff-table" }, h("caption", { class: "visually-hidden", text: `Side-by-side comparison of ${leftName} and ${rightName}. Removed lines are marked minus, added lines plus.` }),
      h("thead", {}, h("tr", {}, h("th", { scope: "col", class: "ln" }, "Line"), h("th", { scope: "col", class: "mk" }, h("span", { class: "visually-hidden", text: "Change" })), h("th", { scope: "col", text: leftName }), h("th", { scope: "col", class: "ln" }, "Line"), h("th", { scope: "col", class: "mk" }, h("span", { class: "visually-hidden", text: "Change" })), h("th", { scope: "col", text: rightName }))));
    const tb = h("tbody");
    const rows = sideBySide(ops);
    const changedIdx = rows.map((r, i) => (r.left !== r.right ? i : -1)).filter((i) => i >= 0);
    const keep = new Set();
    for (const i of changedIdx) for (let k = i - 3; k <= i + 3; k += 1) keep.add(k);
    let skipped = false;
    rows.forEach((r, i) => {
      if (!keep.has(i)) { if (!skipped) { tb.append(h("tr", { class: "hunk" }, h("td", { colspan: "6", text: "⋯ unchanged lines hidden ⋯" }))); skipped = true; } return; }
      skipped = false;
      const same = r.left === r.right;
      const cell = (side, op) => {
        if (!op) return [h("td", { class: "ln empty" }), h("td", { class: "mk empty" }), h("td", { class: "empty" })];
        const cls = same ? "" : side === "left" ? "del" : "ins";
        return [h("td", { class: `ln ${cls}`, text: String(side === "left" ? op.a : op.b) }), h("td", { class: `mk ${cls}`, "aria-label": same ? "unchanged" : side === "left" ? "removed" : "added", text: same ? "" : side === "left" ? "−" : "+" }), h("td", { class: cls, text: op.text })];
      };
      tb.append(h("tr", {}, ...cell("left", r.left), ...cell("right", r.right)));
    });
    table.append(tb);
    return table;
  }

  unifiedTable(ops, leftName, rightName) {
    const table = h("table", { class: "diff-table" }, h("caption", { class: "visually-hidden", text: `Unified comparison of ${leftName} and ${rightName}.` }),
      h("thead", {}, h("tr", {}, h("th", { scope: "col", class: "ln", text: "Old" }), h("th", { scope: "col", class: "ln", text: "New" }), h("th", { scope: "col", class: "mk" }, h("span", { class: "visually-hidden", text: "Change" })), h("th", { scope: "col", text: `${leftName} → ${rightName}` }))));
    const tb = h("tbody");
    for (const hk of hunks(ops, 3)) {
      tb.append(h("tr", { class: "hunk" }, h("td", { colspan: "4", text: `@@ -${hk.oldStart},${hk.oldCount} +${hk.newStart},${hk.newCount} @@` })));
      for (const l of hk.lines) {
        const cls = l.op === "insert" ? "ins" : l.op === "delete" ? "del" : "";
        tb.append(h("tr", { class: cls }, h("td", { class: "ln", text: l.a ?? "" }), h("td", { class: "ln", text: l.b ?? "" }), h("td", { class: "mk", "aria-label": l.op === "insert" ? "added" : l.op === "delete" ? "removed" : "unchanged", text: l.op === "insert" ? "+" : l.op === "delete" ? "−" : "" }), h("td", { text: l.text })));
      }
    }
    table.append(tb);
    return table;
  }
}

// --- dock container ---------------------------------------------------------------------------------------------

export class Dock {
  constructor(ctx) {
    this.ctx = ctx;
    this.tab = "console";
    this.el = null;
    this.panels = { console: ctx.console, search: new SearchPanel(ctx), diff: new DiffPanel(ctx) };
    this.search = this.panels.search;
    this.diff = this.panels.diff;
  }

  mount(el, tab = this.tab) {
    if (this.el && this.el !== el) { clear(this.el); this.el.classList.add("collapsed"); }
    this.el = el;
    this.tab = tab;
    el.classList.remove("collapsed");
    this.refresh();
    const first = el.querySelector(tab === "search" ? "#search-q" : tab === "console" ? "#console-eval" : "#diff-mode");
    first?.focus();
  }

  collapse() {
    if (this.el) { clear(this.el); this.el.classList.add("collapsed"); this.renderTabsOnly(); }
  }

  renderTabsOnly() {
    const el = this.el;
    el.append(this.tabBar(true));
  }

  tabBar(collapsed = false) {
    const bar = h("div", { class: "dock-head", role: "tablist", "aria-label": "Tools" });
    for (const [id, label, ic] of [["console", "Console", "console"], ["search", "Search", "search"], ["diff", "Diff", "diff"]]) {
      bar.append(h("button", { type: "button", role: "tab", class: "tab", "aria-selected": String(!collapsed && id === this.tab), onclick: () => this.mount(this.el, id) }, icon(ic), h("span", { text: label })));
    }
    bar.append(h("span", { style: { flex: "1" } }), collapsed ? null : iconButton("close", "Close the tools panel", () => this.collapse(), { class: "small" }));
    return bar;
  }

  refresh() {
    const el = this.el;
    if (!el) return;
    clear(el);
    el.append(this.tabBar());
    const panel = h("div", { class: "dock-content", role: "tabpanel" });
    panel.style.setProperty("display", "flex");
    panel.style.setProperty("flex-direction", "column");
    panel.style.setProperty("flex", "1");
    panel.style.setProperty("min-block-size", "0");
    el.append(panel);
    const r = this.panels[this.tab].render(panel);
    if (r && r.catch) r.catch((e) => panel.append(h("p", { class: "hint error", text: e.message })));
  }
}
