// Keyboard shortcuts for the editor (also fed by keys pressed inside the design canvas)
// and the help sheet that lists them.

import { h } from "./dom.js";

export const SHORTCUTS = [
  ["Ctrl+Z", "Undo"], ["Ctrl+Shift+Z or Ctrl+Y", "Redo"], ["Ctrl+S", "Save now and take a snapshot"],
  ["Ctrl+C / Ctrl+X / Ctrl+V", "Copy, cut, paste elements"], ["Ctrl+D", "Duplicate"], ["Delete or Backspace", "Delete the selection"],
  ["Enter", "Edit the text of the selected element"], ["Escape", "Stop editing, cancel a drag, or select the parent"],
  ["Alt+↑ / Alt+↓", "Select the parent / first child"], ["Ctrl+↑ / Ctrl+↓", "Move the element up or down"],
  ["Space", "Pick up the selected element; arrows choose a place; Space drops; Escape cancels"],
  ["Shift+F10 or the Menu key", "Open the context menu"], ["Shift+click or Ctrl/Cmd+click", "Add to or remove from the selection"],
  ["Ctrl+E", "Switch between design and code"], ["Ctrl+Shift+F", "Search the whole project"], ["Ctrl+F (in code)", "Find in the current file"],
  ["Ctrl+Space (in code)", "Show completions"], ["Shift+Alt+F (in code)", "Format the current file"], ["?", "Show this help"],
];

export class Shortcuts {
  constructor(ctx) {
    this.ctx = ctx;
    document.addEventListener("keydown", (e) => this.handle(e));
  }

  inField(e) {
    if (e.fromCanvas) return false;
    const t = e.target;
    return t && (t.closest?.("input, textarea, select, [contenteditable], .CodeMirror, dialog[open]") || false);
  }

  handle(e) {
    const { app, canvas, actions, menu, shell } = this.ctx;
    if (!app.project) return;
    if (e.defaultPrevented && !e.fromCanvas) return; // already handled (tree, menu, dialog)
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key;
    const lower = typeof key === "string" ? key.toLowerCase() : "";
    const inField = this.inField(e);
    if (document.querySelector("dialog[open]") && !e.fromCanvas) return;
    if (menu.open) return;

    // Global shortcuts that work everywhere, including code fields.
    if (mod && lower === "s") { e.preventDefault(); this.ctx.saveNow(); return; }
    if (mod && e.shiftKey && lower === "f") { e.preventDefault(); this.ctx.code.openDock("search"); shell.setMode("code"); return; }
    if (mod && lower === "e") { e.preventDefault(); shell.setMode(app.mode === "design" ? "code" : "design"); return; }
    if (inField) return;
    if (mod && !e.shiftKey && lower === "z") { e.preventDefault(); app.undo(); return; }
    if ((mod && e.shiftKey && lower === "z") || (mod && lower === "y")) { e.preventDefault(); app.redo(); return; }
    if (app.mode !== "design") return;

    // Keyboard drag mode.
    if (canvas.kbd) {
      if (key === "ArrowUp" || key === "ArrowLeft") { e.preventDefault(); canvas.kbdMove(-1); }
      else if (key === "ArrowDown" || key === "ArrowRight") { e.preventDefault(); canvas.kbdMove(1); }
      else if (key === " " || key === "Enter") { e.preventDefault(); canvas.kbdDrop(); }
      else if (key === "Escape") { e.preventDefault(); canvas.kbdCancel(); }
      return;
    }
    const inTree = e.target?.closest?.('[role="tree"]');
    if (mod && lower === "c") { e.preventDefault(); actions.copy(); return; }
    if (mod && lower === "x") { e.preventDefault(); actions.cut(); return; }
    if (mod && lower === "v") { e.preventDefault(); actions.paste(); return; }
    if (mod && lower === "d") { e.preventDefault(); actions.duplicate(); return; }
    if (mod && key === "ArrowUp") { e.preventDefault(); actions.move(-1); return; }
    if (mod && key === "ArrowDown") { e.preventDefault(); actions.move(1); return; }
    if (e.altKey && key === "ArrowUp") { e.preventDefault(); actions.selectParent(); return; }
    if (e.altKey && key === "ArrowDown") { e.preventDefault(); actions.selectFirstChild(); return; }
    if ((e.shiftKey && key === "F10") || key === "ContextMenu") { e.preventDefault(); menu.openForSelection(); return; }
    if (inTree) return; // the tree handles its own navigation keys
    if (key === "Delete" || key === "Backspace") { e.preventDefault(); actions.delete(); return; }
    if (key === "Enter" && app.selection.length === 1) { e.preventDefault(); canvas.startTextEdit(app.selection[0]); return; }
    if (key === " " && app.selection.length) { e.preventDefault(); canvas.startKeyboardDrag(); return; }
    if (key === "Escape") { e.preventDefault(); if (canvas.editingId) canvas.endTextEdit(false); else actions.selectParent(); return; }
    if (key === "?") { e.preventDefault(); this.showHelp(); }
  }

  showHelp() {
    const rows = SHORTCUTS.map(([k, d]) => h("tr", {}, h("td", {}, ...k.split(" / ").flatMap((part, i) => [i ? " / " : "", h("kbd", { text: part })])), h("td", { text: d })));
    this.ctx.dialogs.openDialog({
      title: "Keyboard shortcuts and help",
      body: h("div", {},
        h("table", { class: "kbd-table" }, h("tbody", {}, rows)),
        h("h3", { class: "panel-title", text: "Tips" }),
        h("ul", {},
          h("li", { text: "Drag blocks from Insert onto the canvas, or tap a block to add it after the selection." }),
          h("li", { text: "On touch screens, long-press an element on the canvas for its menu, and use the handle on the selection to move it." }),
          h("li", { text: "Your page runs in a sandbox: scripts in the preview cannot reach the editor, its storage or your other projects." }),
          h("li", { text: "Mac users: use Cmd instead of Ctrl." }))),
    });
  }
}
