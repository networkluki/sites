// Projects: list, open, duplicate, rename, delete (with confirmation), create from a
// template or blank (template gallery with sandboxed thumbnails), import an existing site
// (files, a folder or a .zip, within limits), and download damaged-record backups.

import { h, clear, icon, iconButton, downloadBlob, formatBytes, formatTime, readFileAsBytes } from "./dom.js";
import { TEMPLATES } from "../core/templates/index.js";
import { blankProject, createProject, duplicateProject, projectBytes } from "../core/project.js";
import { PreviewFrame } from "./bridge.js";
import { buildPage, generatedFiles, previewFiles } from "../core/build.js";
import { readZip, ZipError } from "../core/zip.js";
import { entriesToFiles, planImport, ZIP_IMPORT_LIMITS, IMPORT_LIMITS } from "../core/import.js";
import { isValidName } from "../core/validate.js";

export class Projects {
  constructor(ctx) {
    this.ctx = ctx;
    this.list = [];
    this.frames = [];
  }

  async refresh() {
    const { projects } = await this.ctx.store.loadProjects().catch(() => ({ projects: [] }));
    this.list = projects;
    return projects;
  }

  cleanupFrames() {
    for (const f of this.frames) f.destroy();
    this.frames = [];
  }

  /** The projects dialog (also the start screen). */
  async open({ tab = null } = {}) {
    await this.refresh();
    const body = h("div", {});
    const show = (which) => { this.cleanupFrames(); clear(body); if (which === "new") this.renderNew(body); else if (which === "import") this.renderImport(body); else this.renderList(body, show); };
    show(tab || (this.list.length ? "list" : "new"));
    await this.ctx.dialogs.openDialog({ title: "Projects", body, wide: true, actions: [] });
    this.cleanupFrames();
  }

  nav(active, show) {
    const tab = (id, label) => h("button", { type: "button", class: `btn${active === id ? " active" : ""}`, "aria-pressed": String(active === id), onclick: () => show(id) }, label);
    return h("div", { class: "row", style: { "margin-bottom": "12px" } }, tab("list", "My projects"), tab("new", "New from template"), tab("import", "Import a website"));
  }

  renderList(body, show) {
    body.append(this.nav("list", show));
    if (!this.list.length) body.append(h("p", { class: "empty", text: "No projects yet. Start from a template or import a site." }));
    const ul = h("ul", { class: "list project-list", "aria-label": "Your projects" });
    for (const p of this.list) {
      const current = this.ctx.app.project?.id === p.id;
      ul.append(h("li", { class: `list-row${current ? " current" : ""}`, "data-project": p.id },
        h("button", { type: "button", class: "name", onclick: () => this.openProject(p) }, h("strong", { text: p.name }), current ? " (open)" : "", h("br"), h("small", { class: "meta", text: `${Object.keys(p.files).filter((f) => /\.html?$/.test(f)).length} pages · ${formatBytes(projectBytes(p))} · edited ${formatTime(p.updated)}` })),
        iconButton("copy", `Duplicate ${p.name}`, () => this.duplicate(p, show), { class: "small" }),
        iconButton("text", `Rename ${p.name}`, () => this.rename(p, show), { class: "small" }),
        iconButton("download", `Download ${p.name} as zip`, () => this.ctx.exporter.exportZip(p), { class: "small" }),
        iconButton("trash", `Delete ${p.name}`, () => this.remove(p, show), { class: "small danger" })));
    }
    body.append(ul);
    const backups = h("div", { class: "section" });
    body.append(backups);
    this.ctx.store.listBackups().then((list) => {
      if (!list.length) return;
      backups.append(h("h3", { class: "panel-title", text: "Backups of damaged records" }),
        h("p", { class: "hint", text: "These records could not be read. They are kept so nothing is lost; download one to inspect or repair it." }));
      const bl = h("ul", { class: "list" });
      for (const b of list) {
        bl.append(h("li", { class: "list-row", "data-backup": String(b.key) }, h("span", { class: "name", text: `${formatTime(b.time)}: ${b.reason}` }),
          h("button", { type: "button", class: "btn small", onclick: () => downloadBlob(new Blob([JSON.stringify(b.record, (k, v) => (v instanceof Uint8Array ? { bytes: v.length } : v), 2)], { type: "application/json" }), `site-editor-backup-${b.key}.json`) }, "Download"),
          h("button", { type: "button", class: "btn small danger", onclick: async () => { if (await this.ctx.dialogs.confirmDialog("Delete this backup for good?", { title: "Delete backup" })) { await this.ctx.store.deleteBackup(b.key); this.open(); } } }, "Delete")));
      }
      backups.append(bl);
    }).catch(() => {});
  }

  renderNew(body) {
    body.append(this.nav("new", (id) => { this.cleanupFrames(); clear(body); if (id === "new") this.renderNew(body); else if (id === "import") this.renderImport(body); else this.renderList(body, () => {}); }));
    const name = h("input", { type: "text", id: "new-name", value: "My new site", maxlength: "80", autocomplete: "off" });
    body.append(h("div", { class: "field" }, h("label", { class: "field-label", for: "new-name", text: "Project name" }), name));
    const gallery = h("div", { class: "gallery", role: "list", "aria-label": "Templates" });
    const blank = h("div", { class: "card", role: "listitem" },
      h("div", { class: "card-thumb" }, h("div", { class: "canvas-empty", text: "Blank page with Bootstrap" })),
      h("div", { class: "card-body" }, h("h3", { text: "Blank" }), h("p", { text: "One empty page, a stylesheet and a script." })),
      h("div", { class: "card-actions" }, h("button", { type: "button", class: "btn primary", "data-template": "blank", onclick: () => this.create(null, name.value) }, "Create blank")));
    gallery.append(blank);
    for (const t of TEMPLATES) {
      const thumb = h("div", { class: "card-thumb", "aria-hidden": "true" });
      gallery.append(h("div", { class: "card", role: "listitem", "data-template-card": t.id },
        thumb,
        h("div", { class: "card-body" }, h("h3", { text: t.name }), h("p", { text: t.description }), h("p", {}, h("span", { class: "tag-pill", text: `${t.pages.length} page${t.pages.length === 1 ? "" : "s"}` }), " ", h("span", { class: "tag-pill", text: t.category }))),
        h("div", { class: "card-actions" }, h("button", { type: "button", class: "btn primary", "data-template": t.id, onclick: () => this.create(t, name.value) }, `Use ${t.name}`))));
      this.thumbnail(thumb, t);
    }
    body.append(gallery);
  }

  /** A template's home page rendered in a sandboxed, scripts-off preview frame. */
  thumbnail(container, t) {
    const project = createProject({ name: t.name, files: t.files, settings: t.settings });
    const gen = generatedFiles(project);
    const { html } = buildPage(project, "index.html", { target: "design", generated: gen });
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      const frame = new PreviewFrame({ mode: "thumb", title: `${t.name} preview`, container });
      frame.iframe.setAttribute("tabindex", "-1");
      this.frames.push(frame);
      const scale = () => { const w = container.clientWidth || 260; frame.iframe.style.setProperty("transform", `scale(${w / 1280})`); };
      scale();
      frame.render(html, previewFiles(project, gen), "index.html");
    });
    io.observe(container);
  }

  async create(template, name) {
    const app = this.ctx.app;
    const n = String(name || "").trim() || (template ? template.name : "My site");
    if (!isValidName(n, 80)) { app.toast("Give the project a name (up to 80 characters).", { kind: "error" }); return; }
    const project = template ? createProject({ name: n, files: structuredClone(template.files), settings: structuredClone(template.settings), template: template.id }) : blankProject(n);
    try {
      await this.ctx.store.saveProject(project);
    } catch (error) {
      app.notice(error.quota ? "There is no room left in this browser's storage for a new project. Delete old projects or download them as zips first." : `The project could not be saved: ${error.message}`, { kind: "error" });
      return;
    }
    this.ctx.dialogs.closeDialog();
    app.openProject(project);
    await this.ctx.snapshot("Created");
    app.toast(`Created “${n}”${template ? ` from the ${template.name} template` : ""}.`);
  }

  async openProject(p) {
    this.ctx.dialogs.closeDialog();
    if (this.ctx.app.project?.id === p.id) return;
    await this.ctx.app.save();
    this.ctx.app.openProject(p);
    this.ctx.snapshot("Opened").catch(() => {});
  }

  async duplicate(p, show) {
    const copy = duplicateProject(p, `${p.name} (copy)`);
    try { await this.ctx.store.saveProject(copy); } catch (error) { this.ctx.app.toast(error.quota ? "Storage is full." : error.message, { kind: "error" }); return; }
    await this.refresh();
    show("list");
  }

  async rename(p, show) {
    const v = await this.ctx.dialogs.promptDialog({ title: "Rename project", label: "Name", value: p.name, validate: (x) => (isValidName(x, 80) ? "" : "1–80 characters."), ok: "Rename" });
    if (!v) { this.open(); return; }
    p.name = v.trim();
    if (this.ctx.app.project?.id === p.id) { this.ctx.app.project.name = p.name; this.ctx.app.emit("project-renamed"); }
    await this.ctx.store.saveProject(this.ctx.app.project?.id === p.id ? this.ctx.app.project : p);
    this.open();
  }

  async remove(p) {
    const ok = await this.ctx.dialogs.confirmDialog(`Delete “${p.name}” and its snapshots? This cannot be undone. Download it as a zip first if you might need it.`, { title: "Delete project", ok: "Delete project" });
    if (ok) {
      await this.ctx.store.deleteProject(p.id);
      if (this.ctx.app.project?.id === p.id) this.ctx.app.closeProject();
      this.ctx.app.toast(`Deleted “${p.name}”.`);
    }
    this.open();
  }

  // --- import ---------------------------------------------------------------------------------------------------

  renderImport(body) {
    body.append(this.nav("import", (id) => { this.cleanupFrames(); clear(body); if (id === "new") this.renderNew(body); else if (id === "list") this.renderList(body, () => {}); else this.renderImport(body); }));
    const status = h("div", { role: "status", class: "hint" });
    const files = h("input", { type: "file", id: "import-files", multiple: true, class: "visually-hidden", accept: ".html,.htm,.css,.js,.json,.svg,.png,.jpg,.jpeg,.gif,.webp,.avif,.ico,.txt,.md" });
    const folder = h("input", { type: "file", id: "import-folder", multiple: true, class: "visually-hidden", webkitdirectory: "", directory: "" });
    const zip = h("input", { type: "file", id: "import-zip", class: "visually-hidden", accept: ".zip,application/zip" });
    files.addEventListener("change", () => this.importFiles([...files.files], status));
    folder.addEventListener("change", () => this.importFiles([...folder.files], status));
    zip.addEventListener("change", () => zip.files[0] && this.importZip(zip.files[0], status));
    body.append(
      h("p", { text: "Bring in an existing HTML/CSS/JS site. Only text files and images are kept; everything stays in this browser." }),
      h("div", { class: "row" },
        h("label", { class: "btn", for: "import-files" }, icon("file"), h("span", { text: "Choose files" })), files,
        h("label", { class: "btn", for: "import-folder" }, icon("folder"), h("span", { text: "Choose a folder" })), folder,
        h("label", { class: "btn", for: "import-zip" }, icon("box"), h("span", { text: "Choose a .zip" })), zip),
      h("p", { class: "hint", text: `Limits: ${IMPORT_LIMITS.maxFiles} files, ${IMPORT_LIMITS.maxFileBytes / 1048576} MB per file and ${IMPORT_LIMITS.maxTotalBytes / 1048576} MB in total. Zips are also checked for unusual compression (zip bombs) and unsafe paths.` }),
      status);
  }

  async importFiles(list, status) {
    const items = list.map((f) => ({ path: f.webkitRelativePath || f.name, size: f.size, file: f }));
    const plan = planImport(items);
    if (plan.error) { status.textContent = plan.error; status.className = "hint error"; return; }
    status.textContent = `Reading ${plan.accepted.length} file(s)…`;
    const byPath = new Map(items.map((i) => [String(i.path).replace(/^\/+/, ""), i.file]));
    const entries = [];
    for (const a of plan.accepted) entries.push({ path: a.path, data: await readFileAsBytes(byPath.get(a.source)) });
    await this.finishImport(entries, plan.skipped, list[0]?.webkitRelativePath?.split("/")[0] || "Imported site", status);
  }

  async importZip(file, status) {
    status.className = "hint";
    if (file.size > ZIP_IMPORT_LIMITS.maxArchiveBytes) { status.textContent = "The zip file is larger than 20 MB."; status.className = "hint error"; return; }
    status.textContent = "Unpacking…";
    let entries;
    try {
      entries = await readZip(await readFileAsBytes(file), ZIP_IMPORT_LIMITS);
    } catch (error) {
      status.textContent = error instanceof ZipError ? `Not imported: ${error.message}` : `Not imported: the zip could not be read (${error.message}).`;
      status.className = "hint error";
      return;
    }
    const plan = planImport(entries.map((e) => ({ path: e.path, size: e.data.length })));
    if (plan.error) { status.textContent = plan.error; status.className = "hint error"; return; }
    const byPath = new Map(entries.map((e) => [e.path, e.data]));
    const accepted = plan.accepted.map((a) => ({ path: a.path, data: byPath.get(a.source) }));
    await this.finishImport(accepted, plan.skipped, file.name.replace(/\.zip$/i, "") || "Imported site", status);
  }

  async finishImport(entries, skipped, name, status) {
    const { files, skipped: more } = entriesToFiles(entries);
    const all = [...skipped, ...more];
    if (!Object.keys(files).some((p) => /\.html?$/i.test(p))) { status.textContent = "No readable HTML page in the import."; status.className = "hint error"; return; }
    const project = createProject({ name: name.slice(0, 80), files, settings: { deps: [] } });
    try {
      await this.ctx.store.saveProject(project);
    } catch (error) {
      status.textContent = error.quota ? "There is not enough storage space for this import." : `Could not save: ${error.message}`;
      status.className = "hint error";
      return;
    }
    this.ctx.dialogs.closeDialog();
    this.ctx.app.openProject(project);
    await this.ctx.snapshot("Imported");
    this.ctx.app.toast(`Imported ${Object.keys(files).length} file(s)${all.length ? `; skipped ${all.length} (${all.slice(0, 3).map((s) => `${s.path}: ${s.reason}`).join("; ")})` : ""}. Add Bootstrap in Site → Libraries if the site uses it.`, { timeout: 9000 });
  }
}
