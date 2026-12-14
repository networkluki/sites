// Left panels: Insert (block palette), Pages, Files (file explorer) and Library (your own
// components and the project's global components).

import { h, clear, icon, iconButton, isCoarse, isPhone, downloadBlob, formatBytes, readFileAsBytes } from "./dom.js";
import { BLOCKS, BLOCK_CATEGORIES, rootTag } from "../core/blocks.js";
import { PreviewFrame } from "./bridge.js";
import { buildPage, generatedFiles, previewFiles, GEN } from "../core/build.js";
import { basename, dirname, isImagePath, isPagePath, isTextPath, joinPath, mimeFor, sanitizePath } from "../core/paths.js";
import { blankPage, checkNewPath, listPages, MAX_FILE_BYTES, isReservedPath } from "../core/project.js";
import { readMeta } from "../core/meta.js";
import { parseDocument } from "../core/dom.js";
import { GLOBAL_ATTR, pagesUsing } from "../core/globals.js";
import { blocksFile, isValidName, validateBlocksFile, BLOCK_LIMITS } from "../core/validate.js";
import { randomId, textFiles } from "../core/project.js";
import { decodeText, looksLikeImage } from "../core/import.js";
import { elementsOf } from "../core/html.js";

/** Make an element start a canvas drag (mouse: any direction; touch: sideways) and add on tap. */
export function draggableBlock(ctx, el, getSource, onTap) {
  el.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const start = { x: e.clientX, y: e.clientY, t: Date.now() };
    let started = false;
    let longPress = null;
    const onGrip = Boolean(e.target.closest?.(".grip"));
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId || started) return;
      const dx = ev.clientX - start.x;
      const dy = ev.clientY - start.y;
      if (Math.hypot(dx, dy) < 8) return;
      clearTimeout(longPress);
      // On touch, the grip drags in any direction; elsewhere a vertical swipe scrolls the list.
      if (e.pointerType === "touch" && !onGrip && Math.abs(dy) > Math.abs(dx)) { done(); return; }
      started = true;
      done();
      ctx.canvas.startDrag(getSource(), ev);
    };
    const done = () => {
      clearTimeout(longPress);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", done, true);
    };
    const up = (ev) => { if (ev.pointerId === e.pointerId) done(); };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", done, true);
  });
  el.addEventListener("click", (e) => {
    if (ctx.canvas.drag) return;
    e.preventDefault();
    onTap();
  });
  el.addEventListener("dragstart", (e) => e.preventDefault());
}

export class InsertPanel {
  constructor(ctx) {
    this.ctx = ctx;
    this.query = "";
  }

  render(container) {
    const ctx = this.ctx;
    if (!ctx.app.doc) { container.append(h("p", { class: "empty", text: "Open a project to add blocks." })); return; }
    const search = h("input", { type: "search", id: "block-search", placeholder: "Search blocks…", "aria-label": "Search blocks", value: this.query, autocomplete: "off" });
    const results = h("div", {});
    const draw = () => {
      clear(results);
      const q = this.query.trim().toLowerCase();
      let count = 0;
      for (const cat of BLOCK_CATEGORIES) {
        const items = BLOCKS.filter((b) => b.category === cat && (!q || b.name.toLowerCase().includes(q) || cat.toLowerCase().includes(q)));
        if (!items.length) continue;
        count += items.length;
        const grid = h("div", { class: "palette" });
        for (const b of items) grid.append(this.item(b));
        results.append(h("div", { class: "palette-group" }, h("h3", { text: cat }), grid));
      }
      if (!count) results.append(h("p", { class: "empty", text: "No blocks match." }));
    };
    search.addEventListener("input", () => { this.query = search.value; draw(); });
    container.append(
      h("p", { class: "hint", text: isPhone() ? "Tap a block to add it after the selected element." : isCoarse() ? "Tap a block to add it after the selected element, or drag its grip onto the canvas." : "Drag a block onto the canvas, or click it to add it after the selected element." }),
      h("div", { class: "palette-search" }, search),
      results,
    );
    draw();
  }

  item(b) {
    const ctx = this.ctx;
    const el = h("button", { type: "button", class: "block-item", "data-block": b.id, title: `${b.name} (${b.category})` }, icon(b.icon), h("span", { text: b.name }), h("span", { class: "grip", "aria-hidden": "true", title: "Drag" }, icon("grip")));
    const getHtml = async () => {
      if (b.id !== "custom") return b.html;
      return ctx.dialogs.promptDialog({ title: "Custom HTML", label: "HTML to insert", value: '<div class="p-3 border rounded">\n  <p>Custom content</p>\n</div>', multiline: true, ok: "Insert", validate: (v) => (/<[a-zA-Z]/.test(v) ? "" : "Enter at least one element.") });
    };
    draggableBlock(ctx, el, () => ({ kind: "insert", html: b.html, tag: b.tag || rootTag(b.html), label: b.name }), async () => {
      const html = await getHtml();
      if (html) ctx.canvas.insertAtSelection(html, b.name);
    });
    return el;
  }
}

// --- pages ----------------------------------------------------------------------------------------------

export class PagesPanel {
  constructor(ctx) {
    this.ctx = ctx;
  }

  render(container) {
    const app = this.ctx.app;
    if (!app.project) { container.append(h("p", { class: "empty", text: "No project is open." })); return; }
    const list = h("ul", { class: "list", "aria-label": "Pages" });
    for (const path of listPages(app.project)) {
      const meta = readMeta(parseDocument(app.project.files[path].text));
      const current = path === app.page;
      list.append(h("li", { class: `list-row${current ? " current" : ""}` },
        icon("page"),
        h("button", { type: "button", class: "name", "aria-current": current ? "page" : null, title: meta.title || path, onclick: () => { app.openPage(path); if (this.ctx.shell.phoneView.startsWith("left")) this.ctx.shell.phoneGo("canvas"); } }, h("span", { text: path }), h("br"), h("small", { class: "meta", text: meta.title || "(no title)" })),
        iconButton("copy", `Duplicate ${path}`, () => this.duplicate(path), { class: "small" }),
        iconButton("text", `Rename ${path}`, () => this.rename(path), { class: "small" }),
        iconButton("trash", `Delete ${path}`, () => this.remove(path), { class: "small danger", attrs: { disabled: listPages(app.project).length < 2 || null } })));
    }
    container.append(h("div", { class: "row", style: { "margin-bottom": "8px" } }, h("button", { type: "button", class: "btn primary", onclick: () => this.add() }, icon("plus"), h("span", { text: "Add page" }))), list);
  }

  validName(v, except = null) {
    const name = v.trim().toLowerCase().endsWith(".html") ? v.trim() : `${v.trim()}.html`;
    if (name === except) return { ok: true, path: name };
    const c = checkNewPath(this.ctx.app.project, name);
    return c.ok ? { ok: true, path: c.path } : { ok: false, error: c.error };
  }

  async add() {
    const app = this.ctx.app;
    const name = h("input", { type: "text", id: "page-name", value: "about.html", autocomplete: "off" });
    const title = h("input", { type: "text", id: "page-title", value: "About", autocomplete: "off" });
    const from = h("select", { id: "page-from" }, h("option", { value: "blank", text: "Blank page" }), h("option", { value: "copy", text: `Copy of ${app.page}` }));
    const globals = Object.entries(app.project.settings.globals);
    const withGlobals = h("input", { type: "checkbox", id: "page-globals", checked: true });
    const err = h("p", { class: "hint error", role: "alert" });
    const ok = await this.ctx.dialogs.openDialog({
      title: "Add a page",
      body: h("div", {},
        h("div", { class: "field" }, h("label", { class: "field-label", for: "page-name", text: "File name" }), name),
        h("div", { class: "field" }, h("label", { class: "field-label", for: "page-title", text: "Page title" }), title),
        h("div", { class: "field" }, h("label", { class: "field-label", for: "page-from", text: "Start from" }), from),
        globals.length ? h("label", { class: "check" }, withGlobals, h("span", { text: `Include global components (${globals.map(([, g]) => g.name).join(", ")})` })) : null,
        err),
      actions: [{ label: "Cancel", value: false }, { label: "Add page", kind: "primary", value: true, run: () => {
        const v = this.validName(name.value);
        if (!v.ok) { err.textContent = v.error; return false; }
        if (!title.value.trim()) { err.textContent = "Give the page a title."; return false; }
        return true;
      } }],
    });
    if (!ok) return;
    const path = this.validName(name.value).path;
    let text;
    if (from.value === "copy") {
      const doc = parseDocument(app.pageText());
      const t = doc.querySelector("title");
      if (t) t.textContent = title.value.trim();
      text = (await import("../core/html.js")).serializeDocument(doc, { strip: "ids" });
    } else {
      text = blankPage({ title: title.value.trim(), heading: title.value.trim(), lang: app.project.settings.defaults.lang || "en" });
      if (withGlobals.checked && globals.length) {
        const parts = globals.map(([, g]) => `  ${g.html.trim()}\n`).join("");
        text = text.replace("</body>", `${parts}</body>`);
      }
    }
    app.editFiles(`Add page ${path}`, [{ path, after: text }]);
    app.openPage(path);
    app.toast(`Added ${path}.`);
  }

  async duplicate(path) {
    const app = this.ctx.app;
    let i = 2;
    let name = path.replace(/\.html?$/, `-${i}.html`);
    while (app.project.files[name]) { i += 1; name = path.replace(/\.html?$/, `-${i}.html`); }
    app.editFiles(`Duplicate ${path}`, [{ path: name, after: app.project.files[path].text }]);
    app.toast(`Created ${name}.`);
  }

  async rename(path) {
    const app = this.ctx.app;
    const v = await this.ctx.dialogs.promptDialog({ title: `Rename ${path}`, label: "New file name", value: path, validate: (x) => { const r = this.validName(x, path); return r.ok ? "" : r.error; }, ok: "Rename" });
    if (!v) return;
    const next = this.validName(v, path).path;
    if (next === path) return;
    // Update links to the page in every other page.
    const changes = [{ path, after: null }, { path: next, after: app.project.files[path].text }];
    for (const [p, text] of Object.entries(textFiles(app.project))) {
      if (p === path || !isPagePath(p)) continue;
      const updated = text.split(`href="${path}"`).join(`href="${next}"`);
      if (updated !== text) changes.push({ path: p, after: updated });
    }
    const wasCurrent = app.page === path;
    app.editFiles(`Rename ${path} to ${next}`, changes);
    if (wasCurrent) app.openPage(next);
    app.toast(`Renamed to ${next}; links in other pages were updated.`);
  }

  async remove(path) {
    const app = this.ctx.app;
    if (listPages(app.project).length < 2) return;
    if (!(await this.ctx.dialogs.confirmDialog(`Delete the page ${path}? You can undo this.`, { title: "Delete page" }))) return;
    app.editFiles(`Delete ${path}`, [{ path, after: null }]);
    app.toast(`Deleted ${path}.`, { action: { label: "Undo", run: () => app.undo() } });
  }
}

// --- files ------------------------------------------------------------------------------------------------------

export class FilesPanel {
  constructor(ctx) {
    this.ctx = ctx;
    this.collapsed = new Set();
  }

  render(container) {
    const app = this.ctx.app;
    if (!app.project) { container.append(h("p", { class: "empty", text: "No project is open." })); return; }
    const upload = h("input", { type: "file", multiple: true, class: "visually-hidden", id: "file-upload", accept: ".html,.htm,.css,.js,.json,.txt,.md,.svg,.png,.jpg,.jpeg,.gif,.webp,.avif,.ico,image/*,text/*" });
    upload.addEventListener("change", () => { this.upload([...upload.files]); upload.value = ""; });
    container.append(
      h("div", { class: "row", style: { "margin-bottom": "8px" } },
        h("button", { type: "button", class: "btn small", onclick: () => this.newFile() }, icon("plus"), h("span", { text: "File" })),
        h("button", { type: "button", class: "btn small", onclick: () => this.newFolder() }, icon("folder"), h("span", { text: "Folder" })),
        h("label", { class: "btn small", for: "file-upload" }, icon("upload"), h("span", { text: "Upload" })),
        upload),
    );
    const paths = Object.keys(app.project.files).sort();
    const folders = new Set(app.project.folders || []);
    for (const p of paths) { let d = dirname(p); while (d) { folders.add(d); d = dirname(d); } }
    const list = h("ul", { class: "list file-tree", "aria-label": "Project files" });
    const entries = [...folders].map((f) => ({ path: f, folder: true })).concat(paths.map((p) => ({ path: p, folder: false })));
    entries.sort((a, b) => {
      const pa = a.folder ? `${a.path}/` : a.path;
      const pb = b.folder ? `${b.path}/` : b.path;
      return pa.localeCompare(pb);
    });
    for (const e of entries) {
      const parents = [];
      let d = dirname(e.path);
      while (d) { parents.push(d); d = dirname(d); }
      if (parents.some((p) => this.collapsed.has(p))) continue;
      list.append(this.row(e, parents.length));
    }
    container.append(list);
    const gen = generatedFiles(app.project);
    const genList = h("ul", { class: "list", "aria-label": "Generated files" });
    for (const p of Object.keys(gen).sort()) {
      genList.append(h("li", { class: "list-row" }, icon("lock"), h("button", { type: "button", class: "name generated", title: "Generated from the editor's settings (read-only)", onclick: () => this.ctx.code.openFile(p, { generated: true }) }, p)));
    }
    container.append(h("details", { class: "section" }, h("summary", {}, "Generated files (read-only)"), genList,
      h("p", { class: "hint", text: "These are written into the export from design variables, animations and per-breakpoint styles." })));
  }

  row(e, depth) {
    const app = this.ctx.app;
    const name = basename(e.path);
    const indent = h("span", { class: "indent" });
    indent.style.setProperty("inline-size", `${depth * 14}px`);
    if (e.folder) {
      const open = !this.collapsed.has(e.path);
      return h("li", { class: "list-row", "data-folder": e.path },
        indent,
        h("button", { type: "button", class: "name", "aria-expanded": String(open), onclick: () => { if (open) this.collapsed.add(e.path); else this.collapsed.delete(e.path); this.ctx.shell.refresh("left", true); } }, icon(open ? "chevdown" : "chevron"), " ", icon("folder"), ` ${name}`),
        iconButton("text", `Rename folder ${e.path}`, () => this.renameFolder(e.path), { class: "small" }),
        iconButton("trash", `Delete folder ${e.path}`, () => this.deleteFolder(e.path), { class: "small danger" }));
    }
    const f = app.project.files[e.path];
    const size = typeof f.text === "string" ? new TextEncoder().encode(f.text).length : f.data.byteLength;
    return h("li", { class: `list-row${this.ctx.code.currentPath === e.path ? " current" : ""}`, "data-file": e.path },
      indent,
      icon(isPagePath(e.path) ? "page" : isImagePath(e.path) ? "image" : "file"),
      h("button", { type: "button", class: "name", title: `${e.path} (${formatBytes(size)})`, onclick: () => this.open(e.path) }, name),
      iconButton("text", `Rename or move ${e.path}`, () => this.rename(e.path), { class: "small" }),
      iconButton("trash", `Delete ${e.path}`, () => this.remove(e.path), { class: "small danger" }));
  }

  open(path) {
    const app = this.ctx.app;
    if (isPagePath(path) && app.mode === "design") { app.openPage(path); return; }
    if (typeof app.project.files[path].text === "string") {
      if (isPagePath(path)) app.openPage(path);
      this.ctx.shell.setMode("code");
      this.ctx.code.openFile(path);
    } else {
      this.ctx.code.showAsset(path);
    }
  }

  async newFile() {
    const app = this.ctx.app;
    const v = await this.ctx.dialogs.promptDialog({ title: "New file", label: "Path (for example css/extra.css or js/menu.js)", value: "css/extra.css", validate: (x) => { const c = checkNewPath(app.project, x); return c.ok ? (isTextPath(c.path) ? "" : "New files must be text (HTML, CSS, JS, JSON, SVG, TXT or MD); upload images instead.") : c.error; }, ok: "Create" });
    if (!v) return;
    const path = checkNewPath(app.project, v).path;
    const starter = isPagePath(path) ? blankPage({ title: basename(path).replace(/\.html?$/, ""), heading: basename(path).replace(/\.html?$/, "") }) : path.endsWith(".css") ? "/* Styles */\n" : path.endsWith(".js") ? "// Script\n" : "";
    app.editFiles(`Create ${path}`, [{ path, after: starter }]);
    this.ctx.code.openFile(path);
    this.ctx.shell.setMode("code");
  }

  async newFolder() {
    const app = this.ctx.app;
    const v = await this.ctx.dialogs.promptDialog({ title: "New folder", label: "Folder path", value: "assets/images", validate: (x) => { const c = sanitizePath(x); if (!c.ok) return c.error; if (isReservedPath(c.path)) return "That folder is reserved for generated files."; return app.project.files[c.path] ? "A file has that name." : ""; }, ok: "Create" });
    if (!v) return;
    const path = sanitizePath(v).path;
    app.editSettings(`Create folder ${path}`, () => { app.project.folders = [...new Set([...(app.project.folders || []), path])]; });
    app.emit("files", { paths: [] });
  }

  async rename(path) {
    const app = this.ctx.app;
    const v = await this.ctx.dialogs.promptDialog({ title: `Rename or move ${path}`, label: "New path (change the folder to move it)", value: path, validate: (x) => { if (x.trim() === path) return ""; const c = checkNewPath(app.project, x); return c.ok ? "" : c.error; }, ok: "Rename" });
    if (!v || v.trim() === path) return;
    const next = checkNewPath(app.project, v).path;
    const f = app.project.files[path];
    const after = typeof f.text === "string" ? f.text : { data: f.data, mime: f.mime };
    const wasPage = app.page === path;
    app.editFiles(`Rename ${path}`, [{ path, after: null }, { path: next, after }]);
    if (wasPage) app.openPage(next);
    this.ctx.code.renamed(path, next);
    app.toast(`Renamed to ${next}. Update any links that point to the old name.`);
  }

  async remove(path) {
    const app = this.ctx.app;
    if (isPagePath(path) && listPages(app.project).length < 2) { app.toast("A project needs at least one page.", { kind: "error" }); return; }
    app.editFiles(`Delete ${path}`, [{ path, after: null }]);
    this.ctx.code.closed(path);
    app.toast(`Deleted ${path}.`, { action: { label: "Undo", run: () => app.undo() } });
  }

  async renameFolder(folder) {
    const app = this.ctx.app;
    const v = await this.ctx.dialogs.promptDialog({ title: `Rename folder ${folder}`, label: "New folder path", value: folder, validate: (x) => { const c = sanitizePath(x); return c.ok ? (isReservedPath(c.path) ? "Reserved folder." : "") : c.error; }, ok: "Rename" });
    if (!v || v.trim() === folder) return;
    const next = sanitizePath(v).path;
    const changes = [];
    for (const p of Object.keys(app.project.files)) {
      if (!p.startsWith(`${folder}/`)) continue;
      const np = next + p.slice(folder.length);
      if (app.project.files[np]) { app.toast(`${np} already exists.`, { kind: "error" }); return; }
      const f = app.project.files[p];
      changes.push({ path: p, after: null }, { path: np, after: typeof f.text === "string" ? f.text : { data: f.data, mime: f.mime } });
    }
    app.project.folders = (app.project.folders || []).map((f) => (f === folder || f.startsWith(`${folder}/`) ? next + f.slice(folder.length) : f));
    if (changes.length) app.editFiles(`Rename folder ${folder}`, changes);
    else app.emit("files", { paths: [] });
  }

  async deleteFolder(folder) {
    const app = this.ctx.app;
    const inside = Object.keys(app.project.files).filter((p) => p.startsWith(`${folder}/`));
    const remaining = listPages(app.project).filter((p) => !p.startsWith(`${folder}/`));
    if (!remaining.length) { app.toast("A project needs at least one page.", { kind: "error" }); return; }
    if (inside.length && !(await this.ctx.dialogs.confirmDialog(`Delete the folder ${folder} and its ${inside.length} file(s)? You can undo this.`, { title: "Delete folder" }))) return;
    app.project.folders = (app.project.folders || []).filter((f) => f !== folder && !f.startsWith(`${folder}/`));
    if (inside.length) app.editFiles(`Delete folder ${folder}`, inside.map((p) => ({ path: p, after: null })));
    else app.emit("files", { paths: [] });
    app.toast(`Deleted ${folder}.`, { action: inside.length ? { label: "Undo", run: () => app.undo() } : null });
  }

  async upload(files) {
    const app = this.ctx.app;
    const folder = await this.ctx.dialogs.promptDialog({ title: `Upload ${files.length} file(s)`, label: "Into folder", value: files.every((f) => /^image\//.test(f.type) || isImagePath(f.name)) ? "assets" : "", validate: (x) => (x.trim() === "" || sanitizePath(x).ok ? "" : sanitizePath(x).error), ok: "Upload" });
    if (folder === null) return;
    const dir = folder.trim() ? sanitizePath(folder).path : "";
    const changes = [];
    const problems = [];
    for (const file of files.slice(0, 100)) {
      const c = checkNewPath(app.project, joinPath(dir, file.name), { allowExisting: true });
      if (!c.ok) { problems.push(`${file.name}: ${c.error}`); continue; }
      if (file.size > MAX_FILE_BYTES) { problems.push(`${file.name}: larger than 5 MB`); continue; }
      const bytes = await readFileAsBytes(file);
      if (isTextPath(c.path) && !c.path.endsWith(".svg")) {
        const text = decodeText(bytes);
        if (text === null) { problems.push(`${file.name}: not UTF-8 text`); continue; }
        changes.push({ path: c.path, after: text });
      } else if (c.path.endsWith(".svg")) {
        const text = decodeText(bytes);
        if (text === null || !/<svg[\s>]/i.test(text)) { problems.push(`${file.name}: not an SVG image`); continue; }
        changes.push({ path: c.path, after: text });
      } else {
        if (!looksLikeImage(c.path, bytes)) { problems.push(`${file.name}: the content is not a ${c.path.split(".").pop()} image`); continue; }
        changes.push({ path: c.path, after: { data: bytes, mime: mimeFor(c.path) } });
      }
    }
    if (changes.length) app.editFiles(`Upload ${changes.length} file(s)`, changes);
    if (problems.length) app.toast(`Skipped: ${problems.join("; ")}`, { kind: "error", timeout: 9000 });
    else if (changes.length) app.toast(`Uploaded ${changes.length} file(s).`);
  }
}

// --- library: user components and global components ----------------------------------------------------------

export class LibraryPanel {
  constructor(ctx) {
    this.ctx = ctx;
    this.blocks = [];
    this.thumbs = [];
    ctx.app.on("blocks", () => this.load());
    this.load();
  }

  async load() {
    try { this.blocks = await this.ctx.store.listBlocks(); } catch { this.blocks = []; }
    if (this.ctx.shell.left.current === "library") this.ctx.shell.refresh("left");
  }

  render(container) {
    for (const t of this.thumbs) t.destroy();
    this.thumbs = [];
    const app = this.ctx.app;
    const importInput = h("input", { type: "file", accept: "application/json,.json", class: "visually-hidden", id: "blocks-import" });
    importInput.addEventListener("change", () => { const f = importInput.files[0]; importInput.value = ""; if (f) this.importFile(f); });
    container.append(h("section", { class: "section", "aria-labelledby": "lib-mine" },
      h("h3", { id: "lib-mine", text: "My components" }),
      h("div", { class: "row", style: { "margin-bottom": "8px" } },
        h("button", { type: "button", class: "btn small", onclick: () => this.ctx.actions.saveComponent(), disabled: !app.selection.length || null }, icon("plus"), h("span", { text: "Save selection" })),
        h("button", { type: "button", class: "btn small", onclick: () => this.exportAll(), disabled: !this.blocks.length || null }, icon("download"), h("span", { text: "Export" })),
        h("label", { class: "btn small", for: "blocks-import" }, icon("upload"), h("span", { text: "Import" })), importInput),
      this.blocks.length ? this.blockList() : h("p", { class: "empty", text: "Select something on the canvas and choose Save selection (or Save as component in its menu)." })));
    const globals = app.project ? Object.entries(app.project.settings.globals) : [];
    const texts = app.project ? textFiles(app.project) : {};
    const gl = h("ul", { class: "list" });
    for (const [gid, g] of globals) {
      const pages = pagesUsing(texts, gid);
      const item = h("button", { type: "button", class: "name", "data-global": gid, title: "Drag onto the canvas, or click to insert" }, h("span", { text: g.name }), h("br"), h("small", { class: "meta", text: `Used on ${pages.length} page${pages.length === 1 ? "" : "s"}` }));
      draggableBlock(this.ctx, item, () => ({ kind: "insert", html: g.html, tag: rootTag(g.html), label: g.name }), () => this.ctx.canvas.insertAtSelection(g.html, g.name));
      gl.append(h("li", { class: "list-row" }, icon("globe"), item,
        iconButton("text", `Rename ${g.name}`, () => this.renameGlobal(gid), { class: "small" }),
        iconButton("trash", `Delete ${g.name}`, () => this.deleteGlobal(gid), { class: "small danger" })));
    }
    container.append(h("section", { class: "section", "aria-labelledby": "lib-global" },
      h("h3", { id: "lib-global", text: "Global components" }),
      globals.length ? gl : h("p", { class: "empty", text: "None yet. Right-click a header or footer and choose Convert to global component." }),
      h("p", { class: "hint", text: "Editing any instance of a global component updates it on every page." })));
  }

  blockList() {
    const cats = [...new Set(this.blocks.map((b) => b.category))].sort();
    const wrap = h("div", {});
    for (const cat of cats) {
      const grid = h("div", { class: "palette" });
      for (const b of this.blocks.filter((x) => x.category === cat)) {
        const thumb = h("div", { class: "thumb", "aria-hidden": "true" });
        const item = h("button", { type: "button", class: "block-item", "data-user-block": b.id, title: `${b.name}: drag or click to insert` }, thumb, h("span", { text: b.name }), h("span", { class: "grip", "aria-hidden": "true" }, icon("grip")));
        draggableBlock(this.ctx, item, () => ({ kind: "insert", html: b.html, tag: rootTag(b.html), label: b.name }), () => this.ctx.canvas.insertAtSelection(b.html, b.name));
        grid.append(h("div", {}, item, h("div", { class: "row" },
          iconButton("text", `Rename ${b.name}`, () => this.rename(b), { class: "small" }),
          iconButton("trash", `Delete ${b.name}`, () => this.remove(b), { class: "small danger" }))));
        this.thumb(thumb, b.html);
      }
      wrap.append(h("div", { class: "palette-group" }, h("h3", { text: cat }), grid));
    }
    return wrap;
  }

  /** Thumbnails render user markup only inside a sandboxed preview frame (scripts removed). */
  thumb(container, html) {
    const app = this.ctx.app;
    if (!app.project) return;
    const frame = new PreviewFrame({ mode: "thumb", title: "Component thumbnail", container });
    this.thumbs.push(frame);
    const page = `<!DOCTYPE html><html lang="en"><head><title>Thumbnail</title></head><body class="p-3">${html}</body></html>`;
    const gen = generatedFiles(app.project);
    const fakeProject = { ...app.project, files: { ...app.project.files, "__thumb.html": { text: page } } };
    const built = buildPage(fakeProject, "__thumb.html", { target: "design", generated: gen }).html;
    frame.render(built, previewFiles(app.project, gen), "__thumb.html");
  }

  async rename(b) {
    const v = await this.ctx.dialogs.promptDialog({ title: "Rename component", label: "Name", value: b.name, validate: (x) => (isValidName(x) ? "" : "1–60 characters."), ok: "Rename" });
    if (!v) return;
    await this.ctx.store.saveBlock({ ...b, name: v.trim() });
    this.ctx.app.emit("blocks");
  }

  async remove(b) {
    if (!(await this.ctx.dialogs.confirmDialog(`Delete the component “${b.name}”? This cannot be undone.`, { title: "Delete component" }))) return;
    await this.ctx.store.deleteBlock(b.id);
    this.ctx.app.emit("blocks");
  }

  exportAll() {
    const data = JSON.stringify(blocksFile(this.blocks), null, 2);
    downloadBlob(new Blob([data], { type: "application/json" }), "site-editor-components.json");
  }

  async importFile(file) {
    const app = this.ctx.app;
    if (file.size > BLOCK_LIMITS.maxFile) { app.toast("That file is larger than 2 MB.", { kind: "error" }); return; }
    let data;
    try { data = JSON.parse(await file.text()); } catch { app.toast("That file is not valid JSON.", { kind: "error" }); return; }
    const r = validateBlocksFile(data);
    if (!r.blocks.length) { app.toast(r.errors[0] || "No components found.", { kind: "error" }); return; }
    for (const b of r.blocks) await this.ctx.store.saveBlock({ id: randomId("b"), ...b, created: Date.now() });
    app.toast(`Imported ${r.blocks.length} component(s).${r.errors.length ? ` Skipped ${r.errors.length}: ${r.errors[0]}` : ""}`);
    app.emit("blocks");
  }

  async renameGlobal(gid) {
    const app = this.ctx.app;
    const g = app.project.settings.globals[gid];
    const v = await this.ctx.dialogs.promptDialog({ title: "Rename global component", label: "Name", value: g.name, validate: (x) => (isValidName(x) ? "" : "1–60 characters."), ok: "Rename" });
    if (!v) return;
    app.editSettings("Rename global component", (s) => { s.globals[gid].name = v.trim(); });
  }

  async deleteGlobal(gid) {
    const app = this.ctx.app;
    const g = app.project.settings.globals[gid];
    if (!(await this.ctx.dialogs.confirmDialog(`Delete the global component “${g.name}”? Its copies stay on the pages as ordinary, separate blocks.`, { title: "Delete global component", ok: "Delete" }))) return;
    const changes = [];
    for (const [p, text] of Object.entries(textFiles(app.project))) {
      if (!isPagePath(p) || !text.includes(gid)) continue;
      const doc = parseDocument(text);
      for (const el of elementsOf(doc.body)) if (el.getAttribute(GLOBAL_ATTR) === gid) el.removeAttribute(GLOBAL_ATTR);
      changes.push({ path: p, after: (await import("../core/html.js")).serializeDocument(doc, { strip: "ids" }) });
    }
    const settings = JSON.parse(JSON.stringify(app.project.settings));
    delete settings.globals[gid];
    changes.push({ path: "@settings", after: JSON.stringify(settings) });
    app.editFiles("Delete global component", changes);
  }
}

export { GEN };
