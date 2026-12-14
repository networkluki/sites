// Context menu (right-click, long-press, Shift+F10 or the Menu key) for the selected
// element(s). Follows the ARIA menu pattern: arrow keys, Home/End, Escape, type to jump.

import { h, clear, icon } from "./dom.js";
import { describe } from "../core/model.js";
import { GLOBAL_ATTR } from "../core/globals.js";
import { tagOf } from "../core/html.js";

export class ContextMenu {
  constructor(ctx) {
    this.ctx = ctx;
    this.el = document.getElementById("context-menu");
    this.returnFocus = null;
    this.el.addEventListener("keydown", (e) => this.onKey(e));
    document.addEventListener("pointerdown", (e) => { if (!this.el.hidden && !this.el.contains(e.target)) this.close(false); }, true);
    window.addEventListener("blur", () => this.close(false));
    window.addEventListener("resize", () => this.close(false));
  }

  items() {
    const a = this.ctx.actions;
    const app = this.ctx.app;
    const els = app.selectedEls();
    const one = els[0];
    const notBody = els.some((e) => tagOf(e) !== "body");
    const global = one && one.getAttribute(GLOBAL_ATTR);
    return [
      { label: "Cut", kbd: "Ctrl+X", icon: "cut", run: () => a.cut(), disabled: !notBody },
      { label: "Copy", kbd: "Ctrl+C", icon: "copy", run: () => a.copy(), disabled: !notBody },
      { label: "Paste", kbd: "Ctrl+V", icon: "paste", run: () => a.paste(), disabled: !app.clipboard },
      { label: "Duplicate", kbd: "Ctrl+D", icon: "copy", run: () => a.duplicate(), disabled: !notBody },
      { label: "Delete", kbd: "Del", icon: "trash", run: () => a.delete(), disabled: !notBody },
      "-",
      { label: "Wrap in container", icon: "wrap", run: () => a.wrap("container"), disabled: !notBody },
      { label: "Wrap in row", icon: "wrap", run: () => a.wrap("row"), disabled: !notBody },
      { label: "Wrap in section", icon: "wrap", run: () => a.wrap("section"), disabled: !notBody },
      { label: "Unwrap", icon: "wrap", run: () => a.unwrap(), disabled: !one || tagOf(one) === "body" },
      "-",
      { label: "Move up", kbd: "Ctrl+↑", icon: "up", run: () => a.move(-1), disabled: !one || tagOf(one) === "body" },
      { label: "Move down", kbd: "Ctrl+↓", icon: "down", run: () => a.move(1), disabled: !one || tagOf(one) === "body" },
      { label: "Select parent", kbd: "Alt+↑", icon: "up", run: () => a.selectParent(), disabled: !one || tagOf(one) === "body" },
      "-",
      { label: "Save as component…", icon: "box", run: () => a.saveComponent(), disabled: !notBody },
      global
        ? { label: "Detach from global component", icon: "globe", run: () => a.detachGlobal() }
        : { label: "Convert to global component…", icon: "globe", run: () => a.makeGlobal(), disabled: !one || tagOf(one) === "body" || els.length > 1 },
      { label: "Edit HTML…", icon: "code", run: () => a.editHTML(), disabled: !one || tagOf(one) === "body" },
    ];
  }

  openAt(x, y, { fromCanvas = false } = {}) {
    const app = this.ctx.app;
    if (!app.doc) return;
    this.returnFocus = fromCanvas ? null : document.activeElement;
    const m = clear(this.el);
    const els = app.selectedEls();
    m.append(h("div", { class: "menu-title", text: els.length > 1 ? `${els.length} elements selected` : els[0] ? describe(els[0]) : "No selection" }));
    for (const it of this.items()) {
      if (it === "-") { m.append(h("hr", { role: "separator" })); continue; }
      const b = h("button", { type: "button", role: "menuitem", tabindex: "-1", disabled: it.disabled || null }, icon(it.icon), h("span", { text: it.label }), it.kbd ? h("span", { class: "kbd", text: it.kbd }) : null);
      b.addEventListener("click", () => { this.close(); it.run(); });
      m.append(b);
    }
    m.hidden = false;
    const w = m.offsetWidth;
    const hh = m.offsetHeight;
    const left = Math.max(8, Math.min(x, window.innerWidth - w - 8));
    const top = Math.max(8, Math.min(y, window.innerHeight - hh - 8));
    m.style.setProperty("left", `${left}px`);
    m.style.setProperty("top", `${top}px`);
    this.focusItem(0);
  }

  openForSelection() {
    const active = document.activeElement;
    const r = active && active !== document.body ? active.getBoundingClientRect() : { left: window.innerWidth / 3, top: window.innerHeight / 3, height: 0 };
    this.openAt(r.left + 16, r.top + Math.min(r.height, 40));
  }

  enabledItems() {
    return [...this.el.querySelectorAll('[role="menuitem"]:not(:disabled)')];
  }

  focusItem(i) {
    const list = this.enabledItems();
    if (!list.length) return;
    list[(i + list.length) % list.length].focus();
  }

  onKey(e) {
    const list = this.enabledItems();
    const i = list.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); this.focusItem(i + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); this.focusItem(i - 1); }
    else if (e.key === "Home") { e.preventDefault(); this.focusItem(0); }
    else if (e.key === "End") { e.preventDefault(); this.focusItem(list.length - 1); }
    else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); this.close(); }
    else if (e.key.length === 1 && /\S/.test(e.key)) {
      const start = i + 1;
      for (let k = 0; k < list.length; k += 1) {
        const item = list[(start + k) % list.length];
        if (item.textContent.trim().toLowerCase().startsWith(e.key.toLowerCase())) { item.focus(); break; }
      }
    }
  }

  close(restore = true) {
    if (this.el.hidden) return;
    this.el.hidden = true;
    if (restore && this.returnFocus && document.contains(this.returnFocus)) this.returnFocus.focus();
    this.returnFocus = null;
  }

  get open() {
    return !this.el.hidden;
  }
}
