// DOM tree and layer manager: the page's element hierarchy as an ARIA tree (roving
// tabindex, arrow keys, Home/End, Shift/Ctrl+click multi-select), drag to reorder, and
// per-layer rename (editor-only label), hide and lock in the editor, group and ungroup,
// and z-order for positioned elements.

import { h, clear, icon, iconButton } from "./dom.js";
import { ID_ATTR, elementChildren, nodePath, tagOf } from "../core/html.js";
import { classesOf, moveElements, setZOrder, setAttr, parseStyle } from "../core/model.js";
import { GLOBAL_ATTR } from "../core/globals.js";
import { canContain } from "../core/rules.js";
import { isValidName } from "../core/validate.js";

export class TreePanel {
  constructor(ctx) {
    this.ctx = ctx;
    this.app = ctx.app;
    this.collapsed = new Set();
    this.focusId = null;
    this.drag = null;
  }

  render(container) {
    const app = this.app;
    if (!app.doc?.body) { container.append(h("p", { class: "empty", text: "Open a page to see its structure." })); return; }
    container.append(this.toolbar());
    const tree = h("ul", { class: "tree", role: "tree", "aria-label": "Page structure", "aria-multiselectable": "true", id: "dom-tree" });
    const visible = [];
    const build = (el, level, parentList, pos, size) => {
      const id = el.getAttribute(ID_ATTR);
      if (!id) return;
      const kids = elementChildren(el).filter((k) => k.getAttribute(ID_ATTR));
      const key = nodePath(el).join(".");
      const expanded = kids.length ? !this.collapsed.has(key) : null;
      const selected = app.selection.includes(id);
      const li = h("li", {
        role: "treeitem", id: `tree-${id}`, "data-id": id, "aria-level": String(level), "aria-setsize": String(size), "aria-posinset": String(pos),
        "aria-selected": String(selected), "aria-expanded": expanded === null ? null : String(expanded), tabindex: "-1",
      });
      li.append(this.row(el, id, level, kids.length > 0, expanded, key));
      parentList.append(li);
      visible.push(id);
      if (kids.length && expanded) {
        const group = h("ul", { role: "group" });
        li.append(group);
        kids.forEach((k, i) => build(k, level + 1, group, i + 1, kids.length));
      }
    };
    build(app.doc.body, 1, tree, 1, 1);
    this.visible = visible;
    const focus = this.focusId && visible.includes(this.focusId) ? this.focusId : app.selection.find((s) => visible.includes(s)) || visible[0];
    const fi = tree.querySelector(`#tree-${focus}`);
    if (fi) fi.tabIndex = 0;
    tree.addEventListener("keydown", (e) => this.onKey(e));
    tree.addEventListener("focusin", (e) => {
      const li = e.target.closest('[role="treeitem"]');
      if (li) this.focusId = li.dataset.id;
    });
    container.append(tree);
    if (this.restoreFocus) {
      this.restoreFocus = false;
      tree.querySelector(`#tree-${this.focusId}`)?.focus();
    }
    // Keep the selected row in view.
    const selRow = tree.querySelector('[aria-selected="true"]');
    if (selRow && !this.drag) requestAnimationFrame(() => selRow.scrollIntoView({ block: "nearest" }));
  }

  toolbar() {
    const a = this.ctx.actions;
    const one = this.app.selectedEls()[0];
    const positioned = one && /position:\s*(absolute|fixed|relative)/.test(one.getAttribute("style") || "") || (one && /\bposition-(absolute|fixed|relative)\b/.test(one.getAttribute("class") || ""));
    return h("div", { class: "row", style: { "margin-bottom": "8px" } },
      h("button", { type: "button", class: "btn small", onclick: () => a.wrap("group"), disabled: !one || tagOf(one) === "body" || null, title: "Wrap the selection in a div" }, "Group"),
      h("button", { type: "button", class: "btn small", onclick: () => a.unwrap(), disabled: !one || tagOf(one) === "body" || null, title: "Replace the element with its children" }, "Ungroup"),
      h("span", { class: "toolbar-sep" }),
      iconButton("up", "Bring forward (z-index)", () => this.z("forward"), { class: "small", attrs: { disabled: !positioned || null } }),
      iconButton("down", "Send backward (z-index)", () => this.z("backward"), { class: "small", attrs: { disabled: !positioned || null } }),
      h("button", { type: "button", class: "btn small", onclick: () => this.z("front"), disabled: !positioned || null }, "Front"),
      h("button", { type: "button", class: "btn small", onclick: () => this.z("back"), disabled: !positioned || null }, "Back"),
    );
  }

  z(action) {
    const id = this.app.selection[0];
    if (!id) return;
    this.app.editDoc("Change z-order", (doc) => { setZOrder(doc, id, action); return { select: [id] }; });
  }

  row(el, id, level, hasKids, expanded, key) {
    const tag = tagOf(el);
    const label = el.getAttribute("data-se-label");
    const cls = classesOf(el).slice(0, 2);
    const text = elementChildren(el).length ? "" : (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 24);
    const hidden = el.hasAttribute("data-se-hidden");
    const locked = el.hasAttribute("data-se-locked");
    const global = el.getAttribute(GLOBAL_ATTR);
    const row = h("div", { class: `tree-row${hidden ? " is-hidden" : ""}`, "data-key": key });
    row.style.setProperty("padding-inline-start", `${(level - 1) * 12}px`);
    const twisty = h("button", { type: "button", class: "twisty", tabindex: "-1", "aria-hidden": "true", onclick: (e) => { e.stopPropagation(); this.toggle(key); } }, hasKids ? icon("chevron") : null);
    if (!hasKids) twisty.style.setProperty("visibility", "hidden");
    const name = h("span", { class: "tname" },
      label ? h("span", { class: "lbl", text: `${label} ` }) : null,
      `<${tag}>`,
      el.getAttribute("id") ? `#${el.getAttribute("id")}` : "",
      cls.length ? h("span", { class: "cls", text: `.${cls.join(".")}` }) : null,
      text ? h("span", { class: "cls", text: ` ${text}` }) : null);
    row.append(twisty, name);
    if (global) row.append(h("span", { class: "badge", title: `Global component: ${this.app.project.settings.globals[global]?.name || global}`, "aria-label": "global component" }, "G"));
    if (tag !== "body") {
      row.append(
        h("button", { type: "button", class: "row-btn", tabindex: "-1", "aria-pressed": String(hidden), "aria-label": hidden ? "Show in editor" : "Hide in editor", title: hidden ? "Show in the editor" : "Hide in the editor (not in the export)", onclick: (e) => { e.stopPropagation(); this.flag(id, "data-se-hidden", !hidden, hidden ? "Show layer" : "Hide layer"); } }, icon(hidden ? "eyeoff" : "eye")),
        h("button", { type: "button", class: "row-btn", tabindex: "-1", "aria-pressed": String(locked), "aria-label": locked ? "Unlock" : "Lock", title: locked ? "Unlock: allow selecting on the canvas" : "Lock: prevent selecting and moving on the canvas", onclick: (e) => { e.stopPropagation(); this.flag(id, "data-se-locked", !locked, locked ? "Unlock layer" : "Lock layer"); } }, icon(locked ? "lock" : "unlock")),
      );
    }
    row.addEventListener("click", (e) => this.onClick(e, id));
    row.addEventListener("dblclick", () => this.rename(id));
    row.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      if (!this.app.selection.includes(id)) this.app.select(id);
      this.ctx.menu.openAt(e.clientX, e.clientY);
    });
    row.addEventListener("pointerdown", (e) => this.onPointerDown(e, id, el));
    return row;
  }

  toggle(key) {
    if (this.collapsed.has(key)) this.collapsed.delete(key);
    else this.collapsed.add(key);
    this.restoreFocus = true;
    this.ctx.shell.refresh("left", true);
  }

  flag(id, attr, on, label) {
    this.app.editDoc(label, (doc) => { setAttr(doc, id, attr, on ? "" : null); return { select: [id], touched: [] }; }, { touched: [] });
  }

  async rename(id) {
    const el = this.app.el(id);
    if (!el) return;
    const v = await this.ctx.dialogs.promptDialog({ title: "Rename layer", label: "Layer name (only shown in the editor)", value: el.getAttribute("data-se-label") || "", validate: (x) => (x === "" || isValidName(x) ? "" : "Up to 60 characters, no < or >."), ok: "Rename" });
    if (v === null) return;
    this.app.editDoc("Rename layer", (doc) => { setAttr(doc, id, "data-se-label", v.trim() || null); return { select: [id], touched: [] }; }, { touched: [] });
  }

  onClick(e, id) {
    if (this.suppressClick) { this.suppressClick = false; return; }
    if (e.shiftKey || e.ctrlKey || e.metaKey) this.app.select(id, { mode: "toggle" });
    else this.app.select(id);
    this.focusId = id;
    this.restoreFocus = true;
    this.ctx.canvas.frame?.send({ type: "scrollTo", id });
  }

  onKey(e) {
    if (this.ctx.canvas.kbd) return; // keyboard drag is handled by the shortcuts
    const li = e.target.closest('[role="treeitem"]');
    if (!li) return;
    const id = li.dataset.id;
    const vis = this.visible;
    const i = vis.indexOf(id);
    const el = this.app.el(id);
    const key = el ? nodePath(el).join(".") : "";
    const go = (nid, select = true) => {
      if (!nid) return;
      this.focusId = nid;
      this.restoreFocus = true;
      if (select) this.app.select(nid, { mode: e.shiftKey ? "add" : "replace" });
      const next = document.getElementById(`tree-${nid}`);
      if (next && !select) next.focus();
      this.ctx.canvas.frame?.send({ type: "scrollTo", id: nid });
    };
    switch (e.key) {
      case "ArrowDown": e.preventDefault(); go(vis[i + 1]); break;
      case "ArrowUp": e.preventDefault(); go(vis[i - 1]); break;
      case "Home": e.preventDefault(); go(vis[0]); break;
      case "End": e.preventDefault(); go(vis[vis.length - 1]); break;
      case "ArrowRight":
        e.preventDefault();
        if (li.getAttribute("aria-expanded") === "false") this.toggle(key);
        else if (li.getAttribute("aria-expanded") === "true") go(vis[i + 1]);
        break;
      case "ArrowLeft":
        e.preventDefault();
        if (li.getAttribute("aria-expanded") === "true") this.toggle(key);
        else {
          const parent = li.parentElement.closest('[role="treeitem"]');
          if (parent) go(parent.dataset.id);
        }
        break;
      case "Enter":
        e.preventDefault();
        this.app.select(id);
        break;
      case " ":
        e.preventDefault();
        if (!this.app.selection.includes(id)) this.app.select(id);
        this.ctx.canvas.startKeyboardDrag();
        break;
      case "F2":
        e.preventDefault();
        this.rename(id);
        break;
      case "Delete":
      case "Backspace":
        e.preventDefault();
        if (!this.app.selection.includes(id)) this.app.select(id);
        this.restoreFocus = true;
        this.ctx.actions.delete();
        break;
      default:
        if (e.key === "*") {
          e.preventDefault();
          const p = li.parentElement;
          for (const sib of p.children) { const sid = sib.dataset.id; const sel = this.app.el(sid); if (sel) this.collapsed.delete(nodePath(sel).join(".")); }
          this.restoreFocus = true;
          this.ctx.shell.refresh("left", true);
        }
    }
  }

  // --- pointer drag to reorder ------------------------------------------------------------------------------

  onPointerDown(e, id, el) {
    if (e.button !== 0 || e.target.closest("button") || tagOf(el) === "body") return;
    const start = { x: e.clientX, y: e.clientY };
    const ids = this.app.selection.includes(id) ? [...this.app.selection] : [id];
    let active = false;
    let target = null;
    const tree = document.getElementById("dom-tree");
    const clearMarks = () => { for (const r of tree?.querySelectorAll(".drop-before, .drop-after, .drop-inside, .grabbed") || []) r.classList.remove("drop-before", "drop-after", "drop-inside", "grabbed"); };
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      if (!active && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 6) {
        if (e.pointerType === "touch" && Math.abs(ev.clientY - start.y) > Math.abs(ev.clientX - start.x)) { cleanup(); return; }
        active = true;
        this.drag = { ids };
        try { e.target.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        for (const sid of ids) document.getElementById(`tree-${sid}`)?.firstElementChild?.classList.add("grabbed");
      }
      if (!active) return;
      ev.preventDefault();
      clearMarks();
      for (const sid of ids) document.getElementById(`tree-${sid}`)?.firstElementChild?.classList.add("grabbed");
      const under = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.(".tree-row");
      const li = under?.closest('[role="treeitem"]');
      target = null;
      if (!li) return;
      const tid = li.dataset.id;
      const tel = this.app.el(tid);
      if (!tel || ids.some((sid) => { const s = this.app.el(sid); return s && (s === tel || s.contains(tel)); })) return;
      const r = under.getBoundingClientRect();
      const rel = (ev.clientY - r.top) / r.height;
      const dragTags = ids.map((sid) => tagOf(this.app.el(sid)));
      const acceptsInside = dragTags.every((t) => canContain(tagOf(tel), t));
      const parentOk = tagOf(tel) !== "body" && dragTags.every((t) => canContain(tagOf(tel.parentNode), t));
      let pos = null;
      if (acceptsInside && (tagOf(tel) === "body" || (rel > 0.25 && rel < 0.75) || !parentOk)) pos = "inside";
      else if (parentOk) pos = rel < 0.5 ? "before" : "after";
      if (!pos) return;
      target = { id: tid, pos };
      under.classList.add(pos === "inside" ? "drop-inside" : pos === "before" ? "drop-before" : "drop-after");
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", cancel, true);
    };
    const up = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      cleanup();
      clearMarks();
      this.drag = null;
      if (!active) return;
      this.suppressClick = true;
      setTimeout(() => { this.suppressClick = false; }, 0);
      if (target) this.app.editDoc("Move element", (doc) => ({ select: moveElements(doc, ids, target.id, target.pos) }));
    };
    const cancel = () => { cleanup(); clearMarks(); this.drag = null; };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", cancel, true);
  }
}

export { parseStyle };
