// The editor shell: mode switch (design / code / preview), left and right panel tabs,
// tablet drawers, the phone's bottom tab bar and bottom sheet, notices, toasts, the live
// region and the light/dark theme switch.

import { h, clear, icon, tablistKeys, isPhone, isTabletOrPhone } from "./dom.js";
import { prefs } from "./store.js";

export class Shell {
  constructor(app) {
    this.app = app;
    this.left = { tabs: [], current: null };
    this.right = { tabs: [], current: null };
    this.workspace = document.getElementById("workspace");
    this.phoneView = "canvas";
    this.renderers = new Map();
    this.stale = new Set();
    app.ui.toast = (m, o) => this.toast(m, o);
    app.ui.notice = (m, o) => this.notice(m, o);
    app.ui.announce = (m) => this.announce(m);
    this.initTheme();
    this.initMode();
    this.initPanes();
    this.initBottomTabs();
    document.getElementById("notice-close").addEventListener("click", () => { document.getElementById("notice").hidden = true; });
    window.addEventListener("resize", () => this.syncLayout());
  }

  // --- theme -------------------------------------------------------------------------------------
  initTheme() {
    const btn = document.getElementById("btn-theme");
    const order = ["system", "light", "dark"];
    const apply = (t) => {
      if (t === "system") document.documentElement.removeAttribute("data-theme");
      else document.documentElement.setAttribute("data-theme", t);
      btn.setAttribute("aria-label", `Editor theme: ${t === "system" ? "follow the system" : t}. Change theme`);
      btn.title = `Theme: ${t === "system" ? "follow the system" : t}`;
    };
    let theme = prefs.get("theme", "system");
    if (!order.includes(theme)) theme = "system";
    apply(theme);
    btn.addEventListener("click", () => {
      theme = order[(order.indexOf(theme) + 1) % order.length];
      prefs.set("theme", theme);
      apply(theme);
      this.toast(`Editor theme: ${theme === "system" ? "follows your system" : theme}`);
    });
  }

  // --- modes -----------------------------------------------------------------------------------------
  initMode() {
    const list = document.getElementById("mode-switch");
    list.addEventListener("click", (e) => {
      const tab = e.target.closest("[data-mode]");
      if (tab) this.setMode(tab.dataset.mode);
    });
    tablistKeys(list, (tab) => this.setMode(tab.dataset.mode));
  }

  setMode(mode) {
    if (!["design", "code", "preview"].includes(mode)) return;
    this.app.mode = mode;
    for (const tab of document.querySelectorAll("#mode-switch [data-mode]")) {
      const on = tab.dataset.mode === mode;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
    }
    document.getElementById("design-view").hidden = mode !== "design";
    document.getElementById("code-view").hidden = mode !== "code";
    document.getElementById("preview-view").hidden = mode !== "preview";
    document.body.dataset.mode = mode;
    if (mode === "code" && this.left.current === "insert") this.showTab("left", "files");
    if (mode === "design" && this.left.current === "files" && this.leftBeforeCode) this.showTab("left", this.leftBeforeCode);
    if (mode === "code") this.leftBeforeCode = this.leftBeforeCode || "insert";
    if (isPhone()) this.phoneView = mode === "design" ? "canvas" : mode;
    this.app.emit("mode", { mode });
    this.syncLayout();
  }

  // --- side panes -------------------------------------------------------------------------------------
  initPanes() {
    for (const side of ["left", "right"]) {
      const list = document.getElementById(`${side}-tabs`);
      list.addEventListener("click", (e) => {
        const tab = e.target.closest('[role="tab"]');
        if (tab) this.showTab(side, tab.dataset.tab);
      });
      tablistKeys(list, (tab) => this.showTab(side, tab.dataset.tab));
    }
    for (const btn of document.querySelectorAll("[data-close]")) btn.addEventListener("click", () => this.closePane(btn.dataset.close));
    document.getElementById("scrim").addEventListener("click", () => { this.closePane("left"); this.closePane("right"); });
    document.addEventListener("focusout", (e) => {
      for (const side of ["left", "right"]) {
        const pane = document.getElementById(`${side}-body`);
        if (this.stale.has(side) && pane.contains(e.target) && !pane.contains(e.relatedTarget)) setTimeout(() => this.refresh(side), 0);
      }
    });
  }

  /** tabs: [{ id, label, icon, render(container) }] */
  setTabs(side, tabs, initial) {
    const state = this[side];
    state.tabs = tabs;
    const list = clear(document.getElementById(`${side}-tabs`));
    for (const t of tabs) {
      list.append(h("button", { type: "button", role: "tab", class: "tab", id: `${side}-tab-${t.id}`, "data-tab": t.id, "aria-controls": `${side}-body`, "aria-selected": "false", tabindex: "-1", title: t.title || t.label }, icon(t.icon), h("span", { text: t.label })));
    }
    document.getElementById(`${side}-body`).setAttribute("role", "tabpanel");
    this.showTab(side, prefs.get(`${side}Tab`, initial) || initial, { focus: false });
  }

  showTab(side, id, { focus = false, open = false } = {}) {
    const state = this[side];
    const tab = state.tabs.find((t) => t.id === id) || state.tabs[0];
    if (!tab) return;
    state.current = tab.id;
    prefs.set(`${side}Tab`, tab.id);
    for (const b of document.querySelectorAll(`#${side}-tabs [role="tab"]`)) {
      const on = b.dataset.tab === tab.id;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    }
    const body = document.getElementById(`${side}-body`);
    body.setAttribute("aria-labelledby", `${side}-tab-${tab.id}`);
    this.refresh(side, true);
    if (open) this.openPane(side);
    if (focus) document.getElementById(`${side}-tab-${tab.id}`)?.focus();
  }

  /** Re-render the visible tab of a side. Deferred while the user is typing in it. */
  refresh(side, force = false) {
    const body = document.getElementById(`${side}-body`);
    const active = document.activeElement;
    const typing = active && active.matches('textarea, [contenteditable], input:not([type]), input[type="text"], input[type="search"], input[type="url"], input[type="number"], input[type="email"], input[type="tel"]');
    if (!force && body.contains(active) && typing) {
      this.stale.add(side);
      return;
    }
    this.stale.delete(side);
    const tab = this[side].tabs.find((t) => t.id === this[side].current);
    if (!tab) return;
    const scroll = body.scrollTop;
    const keepFocusId = body.contains(active) ? active.id : null;
    const FOCUSABLE = "button, input, select, textarea, [tabindex]";
    const focusIndex = body.contains(active) ? [...body.querySelectorAll(FOCUSABLE)].indexOf(active) : -1;
    const focusTag = body.contains(active) ? active.tagName : "";
    // Remember which collapsible sections are open, per tab.
    const key = `${side}:${tab.id}`;
    const state = this.detailsState || (this.detailsState = new Map());
    const opened = state.get(key) || new Map();
    for (const d of body.querySelectorAll("details")) {
      const name = d.querySelector(":scope > summary")?.textContent;
      if (name && body.dataset.renderedTab === key) opened.set(name, d.open);
    }
    state.set(key, opened);
    clear(body);
    try {
      tab.render(body);
    } catch (error) {
      console.error(error);
      body.append(h("p", { class: "hint error", text: `This panel failed to draw: ${error.message}` }));
    }
    body.dataset.renderedTab = key;
    for (const d of body.querySelectorAll("details")) {
      const name = d.querySelector(":scope > summary")?.textContent;
      if (name && opened.has(name)) d.open = opened.get(name);
    }
    body.scrollTop = scroll;
    if (focusIndex >= 0 && !body.contains(document.activeElement)) {
      const byId = keepFocusId && !/^(u|f|p|s|c|a|g|attr|var|dep|scope|fc|gi|flex)-\d+/.test(keepFocusId) ? document.getElementById(keepFocusId) : null;
      const byIndex = [...body.querySelectorAll(FOCUSABLE)][focusIndex];
      const target = byId && body.contains(byId) ? byId : byIndex && byIndex.tagName === focusTag ? byIndex : null;
      target?.focus();
    }
  }

  refreshAll() {
    this.refresh("left");
    this.refresh("right");
  }

  openPane(side) {
    if (isPhone()) {
      this.phoneView = side === "left" ? `left:${this.left.current}` : "inspect";
      this.syncLayout();
      return;
    }
    if (!isTabletOrPhone()) return;
    this.workspace.classList.add(`show-${side}`);
    this.workspace.classList.remove(`show-${side === "left" ? "right" : "left"}`);
    document.getElementById("scrim").hidden = false;
    document.getElementById(`pane-${side}`).querySelector('[role="tab"][aria-selected="true"]')?.focus();
  }

  closePane(side) {
    this.workspace.classList.remove(`show-${side}`);
    if (!this.workspace.classList.contains("show-left") && !this.workspace.classList.contains("show-right")) document.getElementById("scrim").hidden = true;
    if (isPhone()) {
      this.phoneView = this.app.mode === "design" ? "canvas" : this.app.mode;
      this.syncLayout();
    }
  }

  // --- phone bottom tab bar ---------------------------------------------------------------------------
  initBottomTabs() {
    const nav = document.getElementById("bottom-tabs");
    const items = [
      ["add", "Add", "plus"], ["pages", "Pages", "page"], ["layers", "Layers", "layers"], ["canvas", "Canvas", "layout"], ["inspect", "Style", "sliders"], ["code", "Code", "code"],
    ];
    for (const [id, label, ic] of items) {
      nav.append(h("button", { type: "button", "data-phone": id, onclick: () => this.phoneGo(id) }, icon(ic), h("span", { text: label })));
    }
    this.syncLayout();
  }

  phoneGo(id) {
    if (id === "add") { this.showTab("left", "insert"); this.phoneView = "left:insert"; }
    else if (id === "pages") { this.showTab("left", "pages"); this.phoneView = "left:pages"; }
    else if (id === "layers") { this.showTab("left", "layers"); this.phoneView = "left:layers"; }
    else if (id === "inspect") { if (this.app.mode !== "design") this.setMode("design"); this.phoneView = "inspect"; }
    else if (id === "code") { this.setMode("code"); this.phoneView = "code"; }
    else { if (this.app.mode !== "design") this.setMode("design"); this.phoneView = "canvas"; }
    this.syncLayout();
  }

  syncLayout() {
    const phone = isPhone();
    const ws = this.workspace;
    if (!phone) {
      delete ws.dataset.phone;
      if (!isTabletOrPhone()) { ws.classList.remove("show-left", "show-right"); document.getElementById("scrim").hidden = true; }
      return;
    }
    ws.classList.remove("show-left", "show-right");
    document.getElementById("scrim").hidden = true;
    const v = this.phoneView;
    if (v.startsWith("left:")) ws.dataset.phone = "left";
    else if (v === "inspect") ws.dataset.phone = "right";
    else ws.dataset.phone = "none";
    const current = v.startsWith("left:") ? v.slice(5) === "insert" ? "add" : v.slice(5) : v === "inspect" ? "inspect" : this.app.mode === "code" ? "code" : "canvas";
    for (const b of document.querySelectorAll("#bottom-tabs [data-phone]")) {
      if (b.dataset.phone === current) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    }
  }

  // --- messages --------------------------------------------------------------------------------------------
  toast(message, { kind = "", action = null, timeout = 5000 } = {}) {
    const box = document.getElementById("toasts");
    const t = h("div", { class: `toast ${kind}`, role: kind === "error" ? "alert" : "status" }, h("p", { text: message }));
    if (action) t.append(h("button", { type: "button", class: "btn small", onclick: () => { action.run(); t.remove(); } }, action.label));
    t.append(h("button", { type: "button", class: "btn small", "aria-label": "Dismiss message", onclick: () => t.remove() }, "×"));
    box.append(t);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => t.remove(), action ? Math.max(timeout, 8000) : timeout);
  }

  notice(message, { kind = "", actions = [] } = {}) {
    const n = document.getElementById("notice");
    n.className = `notice ${kind}`;
    document.getElementById("notice-text").textContent = message;
    const box = clear(document.getElementById("notice-actions"));
    for (const a of actions) box.append(h("button", { type: "button", class: "btn", onclick: () => { a.run(); } }, a.label));
    n.hidden = false;
  }

  announce(message) {
    const live = document.getElementById("canvas-live");
    live.textContent = "";
    setTimeout(() => { live.textContent = message; }, 30);
  }
}
