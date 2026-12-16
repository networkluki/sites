// Site editor entry point: wires storage, state, the shell, canvas, panels, code mode,
// live preview, console, dock, projects and export together.

import { Store, prefs, StorageError } from "./ui/store.js";
import { EditorApp } from "./ui/app-core.js";
import { Shell } from "./ui/shell.js";
import { Canvas } from "./ui/canvas.js";
import { Actions } from "./ui/actions.js";
import { ContextMenu } from "./ui/menu.js";
import { Shortcuts } from "./ui/shortcuts.js";
import { TreePanel } from "./ui/tree.js";
import { FilesPanel, InsertPanel, LibraryPanel, PagesPanel } from "./ui/panels-left.js";
import { ElementPanel, LayoutPanel, MotionPanel, StylePanel } from "./ui/panels-right.js";
import { CheckPanel, PagePanel, SitePanel, ThemePanel } from "./ui/panels-settings.js";
import { CodeView } from "./ui/code.js";
import { RunPreview } from "./ui/run-preview.js";
import { ConsolePanel, Dock } from "./ui/dock.js";
import { Projects } from "./ui/projects.js";
import { Exporter } from "./ui/exporter.js";
import * as dialogs from "./ui/dialogs.js";
import { h, clear, isPhone } from "./ui/dom.js";
import { listPages, textFiles } from "./core/project.js";

async function main() {
  const store = new Store();
  const app = new EditorApp(store);
  const ctx = { app, store, dialogs };
  window.__siteEditor = ctx; // for debugging in the console; holds no secrets

  ctx.shell = new Shell(app);
  ctx.actions = new Actions(ctx);
  ctx.menu = new ContextMenu(ctx);
  ctx.console = new ConsolePanel(ctx);
  ctx.canvas = new Canvas(ctx);
  ctx.preview = new RunPreview(ctx);
  ctx.code = new CodeView(ctx);
  ctx.dock = new Dock(ctx);
  ctx.exporter = new Exporter(ctx);
  ctx.projects = new Projects(ctx);
  ctx.shortcuts = new Shortcuts(ctx);

  ctx.snapshot = async (label) => {
    if (!app.project) return;
    try { await store.addSnapshot(app.project.id, label, textFiles(app.project)); } catch { /* snapshots are best effort */ }
  };
  ctx.saveNow = async () => {
    ctx.code.flush();
    await app.save();
    await ctx.snapshot("Saved with Ctrl+S");
    if (app.saveState === "saved") app.toast("Saved, and a snapshot was taken for the diff viewer.");
  };

  // --- panels ------------------------------------------------------------------------------------------
  const tree = new TreePanel(ctx);
  const insert = new InsertPanel(ctx);
  const pages = new PagesPanel(ctx);
  const files = new FilesPanel(ctx);
  const library = new LibraryPanel(ctx);
  ctx.shell.setTabs("left", [
    { id: "insert", label: "Insert", icon: "plus", render: (c) => insert.render(c) },
    { id: "pages", label: "Pages", icon: "page", render: (c) => pages.render(c) },
    { id: "layers", label: "Layers", icon: "layers", render: (c) => tree.render(c) },
    { id: "files", label: "Files", icon: "folder", render: (c) => files.render(c) },
    { id: "library", label: "Library", icon: "box", render: (c) => library.render(c) },
  ], "insert");
  const element = new ElementPanel(ctx);
  const style = new StylePanel(ctx);
  const layout = new LayoutPanel(ctx);
  const motion = new MotionPanel(ctx);
  const page = new PagePanel(ctx);
  const theme = new ThemePanel(ctx);
  const site = new SitePanel(ctx);
  const check = new CheckPanel(ctx);
  ctx.shell.setTabs("right", [
    { id: "element", label: "Element", icon: "box", render: (c) => element.render(c) },
    { id: "style", label: "Style", icon: "palette", render: (c) => style.render(c) },
    { id: "layout", label: "Layout", icon: "layout", render: (c) => layout.render(c) },
    { id: "motion", label: "Motion", icon: "motion", render: (c) => motion.render(c) },
    { id: "page", label: "Page", icon: "page", render: (c) => page.render(c) },
    { id: "theme", label: "Theme", icon: "drop", render: (c) => theme.render(c) },
    { id: "site", label: "Site", icon: "settings", render: (c) => site.render(c) },
    { id: "check", label: "Check", icon: "accessibility", render: (c) => check.render(c) },
  ], "element");

  const refreshLeft = () => ctx.shell.refresh("left");
  const refreshRight = () => ctx.shell.refresh("right");
  for (const ev of ["project", "page", "doc", "files", "settings", "selection", "blocks"]) app.on(ev, () => { refreshLeft(); refreshRight(); });
  app.on("canvas-size", () => { if (["style", "layout"].includes(ctx.shell.right.current)) refreshRight(); });

  // --- preview mode view --------------------------------------------------------------------------------
  const previewView = document.getElementById("preview-view");
  const previewHost = h("div", { class: "code-preview" });
  previewHost.style.setProperty("flex", "1");
  const previewDock = h("div", { class: "dock collapsed", id: "preview-dock" });
  previewView.append(previewHost, previewDock);
  app.on("mode", ({ mode }) => {
    if (mode === "preview") {
      ctx.preview.mount(previewHost);
      ctx.dock.mount(previewDock, "console");
    } else if (mode === "code") {
      ctx.dock.mount(ctx.code.dock, ctx.dock.tab);
    }
  });

  // --- top bar -----------------------------------------------------------------------------------------------
  const nameEl = document.getElementById("project-name");
  const pageSel = document.getElementById("page-select");
  const undoBtn = document.getElementById("btn-undo");
  const redoBtn = document.getElementById("btn-redo");
  const exportBtn = document.getElementById("btn-export");
  const status = document.getElementById("save-status");
  const syncTop = () => {
    const p = app.project;
    nameEl.textContent = p ? p.name : "Site editor";
    nameEl.title = p ? p.name : "";
    clear(pageSel);
    for (const path of p ? listPages(p) : []) pageSel.append(h("option", { value: path, text: path }));
    pageSel.disabled = !p;
    if (app.page) pageSel.value = app.page;
    exportBtn.disabled = !p;
  };
  app.on("project", syncTop);
  app.on("project-renamed", syncTop);
  app.on("files", syncTop);
  app.on("page", () => { if (app.page) pageSel.value = app.page; });
  pageSel.addEventListener("change", () => app.openPage(pageSel.value));
  app.on("history", () => {
    undoBtn.disabled = !app.history.canUndo;
    redoBtn.disabled = !app.history.canRedo;
    undoBtn.setAttribute("aria-label", app.history.canUndo ? `Undo ${app.history.undoLabel}` : "Undo");
    redoBtn.setAttribute("aria-label", app.history.canRedo ? `Redo ${app.history.redoLabel}` : "Redo");
    undoBtn.title = app.history.canUndo ? `Undo: ${app.history.undoLabel} (Ctrl+Z)` : "Nothing to undo";
    redoBtn.title = app.history.canRedo ? `Redo: ${app.history.redoLabel} (Ctrl+Shift+Z)` : "Nothing to redo";
  });
  app.on("save-state", ({ state, error }) => {
    const text = { idle: "No project", dirty: "Unsaved changes", saving: "Saving…", saved: "Saved", error: error || "Not saved" }[state] || state;
    status.textContent = text;
    status.dataset.state = state;
  });
  undoBtn.addEventListener("click", () => app.undo());
  redoBtn.addEventListener("click", () => app.redo());
  exportBtn.addEventListener("click", () => ctx.exporter.exportZip());
  document.getElementById("btn-projects").addEventListener("click", () => ctx.projects.open());
  document.getElementById("btn-help").addEventListener("click", () => ctx.shortcuts.showHelp());
  window.addEventListener("beforeunload", () => { ctx.code.flush(); if (app.saveState === "dirty") app.save(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { ctx.code.flush(); app.saveSoon.flush(); } });

  ctx.shell.setMode(isPhone() ? "design" : prefs.get("mode", "design") === "code" ? "code" : "design");
  app.on("mode", ({ mode }) => prefs.set("mode", mode));
  ctx.canvas.updateEmpty();
  ctx.canvas.layout();

  // --- load ----------------------------------------------------------------------------------------------------
  let loaded;
  try {
    loaded = await store.loadProjects();
  } catch (error) {
    app.notice(error instanceof StorageError ? error.message : `Projects could not be loaded from this browser's storage (${error.message}).`, { kind: "error" });
    loaded = { projects: [], notices: [] };
  }
  if (loaded.notices.length) app.notice(loaded.notices.join(" "), { actions: [{ label: "Open Projects", run: () => ctx.projects.open() }] });
  const lastId = prefs.get("lastProject", null);
  const last = loaded.projects.find((p) => p.id === lastId) || loaded.projects[0];
  if (last) {
    app.openProject(last);
    ctx.snapshot("Opened").catch(() => {});
  } else if (window.top === window) {
    ctx.projects.open({ tab: "new" });
  }
  // Inside a frame (the dashboard's live preview) the start dialog is not opened: a modal
  // dialog moves focus without a user action, which Chrome blocks with a console error and
  // which would pull keyboard focus out of the embedding page. The empty canvas offers
  // "Choose or create a project" instead.
  document.documentElement.dataset.ready = "true";
}

main().catch((error) => {
  console.error(error);
  const n = document.getElementById("notice");
  document.getElementById("notice-text").textContent = `The editor failed to start: ${error.message}`;
  n.hidden = false;
});
