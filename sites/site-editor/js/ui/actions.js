// Element actions shared by the context menu, keyboard shortcuts and toolbar buttons.

import { h } from "./dom.js";
import { ID_ATTR, elementChildren, serializeNode, tagOf } from "../core/html.js";
import { deleteElements, duplicateElements, insertHTML, moveSibling, outerHTMLClean, replaceOuterHTML, topLevel, unwrapElement, wrapElements } from "../core/model.js";
import { GLOBAL_ATTR, masterFrom } from "../core/globals.js";
import { randomId } from "../core/project.js";
import { isValidName } from "../core/validate.js";

export class Actions {
  constructor(ctx) {
    this.ctx = ctx;
    this.app = ctx.app;
  }

  sel() {
    return this.app.selectedEls();
  }

  has() {
    return this.sel().some((e) => tagOf(e) !== "body");
  }

  copy() {
    const els = this.sel().filter((e) => tagOf(e) !== "body");
    if (!els.length) return false;
    const ordered = topLevel(this.app.doc, els.map((e) => e.getAttribute(ID_ATTR)));
    const html = ordered.map((e) => outerHTMLClean(e)).join("\n");
    this.app.clipboard = { html };
    try { navigator.clipboard?.writeText(html).catch(() => {}); } catch { /* ignore */ }
    this.app.toast(`Copied ${ordered.length} element${ordered.length === 1 ? "" : "s"}.`);
    return true;
  }

  cut() {
    if (!this.copy()) return;
    this.delete("Cut");
  }

  paste() {
    const clip = this.app.clipboard;
    if (!clip) { this.app.toast("Nothing to paste yet: copy an element first."); return; }
    const sel = this.sel();
    const target = sel[sel.length - 1];
    if (!target) {
      this.ctx.canvas.insertAtSelection(clip.html, "pasted elements");
      return;
    }
    const inside = tagOf(target) === "body" || tagOf(target) === "main";
    this.app.editDoc("Paste", (doc, counter) => insertHTML(doc, clip.html, target.getAttribute(ID_ATTR), inside ? "inside" : "after", counter));
  }

  duplicate() {
    if (!this.has()) return;
    this.app.editDoc("Duplicate", (doc, counter) => duplicateElements(doc, this.app.selection, counter));
  }

  delete(label = "Delete") {
    if (!this.has()) return;
    const n = this.sel().length;
    this.app.editDoc(label, (doc) => {
      const parents = deleteElements(doc, this.app.selection);
      return { select: parents.slice(0, 1), touched: parents };
    });
    this.app.announce(`${label === "Cut" ? "Cut" : "Deleted"} ${n} element${n === 1 ? "" : "s"}. Undo with Ctrl+Z.`);
  }

  wrap(kind) {
    if (!this.has()) return;
    const label = { container: "Wrap in container", row: "Wrap in row", section: "Wrap in section", group: "Group" }[kind] || "Wrap";
    this.app.editDoc(label, (doc, counter) => wrapElements(doc, this.app.selection, kind, counter));
  }

  unwrap() {
    const el = this.sel()[0];
    if (!el || tagOf(el) === "body") return;
    if (!elementChildren(el).length && !(el.textContent || "").trim()) { this.app.toast("This element has nothing inside to keep.", { kind: "error" }); return; }
    this.app.editDoc(tagOf(el) === "div" ? "Ungroup" : "Unwrap", (doc) => unwrapElement(doc, el.getAttribute(ID_ATTR)));
  }

  move(dir) {
    const el = this.sel()[0];
    if (!el || tagOf(el) === "body") return;
    const id = el.getAttribute(ID_ATTR);
    let moved = false;
    this.app.editDoc(dir < 0 ? "Move up" : "Move down", (doc) => { moved = moveSibling(doc, id, dir); return { select: [id] }; });
    if (!moved) this.app.announce(dir < 0 ? "Already first." : "Already last.");
  }

  selectParent() {
    const el = this.sel()[0];
    if (!el || !el.parentNode || tagOf(el) === "body") return;
    const p = el.parentNode;
    if (p.getAttribute && p.getAttribute(ID_ATTR)) this.app.select(p.getAttribute(ID_ATTR));
  }

  selectFirstChild() {
    const el = this.sel()[0];
    const kid = el ? elementChildren(el).find((c) => c.getAttribute(ID_ATTR)) : null;
    if (kid) this.app.select(kid.getAttribute(ID_ATTR));
  }

  async saveComponent() {
    const els = this.sel().filter((e) => tagOf(e) !== "body");
    if (!els.length) return;
    const ordered = topLevel(this.app.doc, els.map((e) => e.getAttribute(ID_ATTR)));
    const html = ordered.map((e) => outerHTMLClean(e).replace(/\sdata-se-global="[^"]*"/g, "")).join("\n");
    const name = h("input", { type: "text", id: "comp-name", maxlength: "60", value: ordered[0].getAttribute("data-se-label") || `${tagOf(ordered[0])} block` });
    const blocks = await this.ctx.store.listBlocks().catch(() => []);
    const cats = [...new Set(["My blocks", ...blocks.map((b) => b.category)])];
    const cat = h("input", { type: "text", id: "comp-cat", maxlength: "40", value: "My blocks", list: "comp-cats" });
    const dl = h("datalist", { id: "comp-cats" }, cats.map((c) => h("option", { value: c })));
    const err = h("p", { class: "hint error", role: "alert" });
    const ok = await this.ctx.dialogs.openDialog({
      title: "Save as component",
      body: h("div", {},
        h("div", { class: "field" }, h("label", { class: "field-label", for: "comp-name", text: "Name" }), name),
        h("div", { class: "field" }, h("label", { class: "field-label", for: "comp-cat", text: "Category" }), cat, dl),
        h("p", { class: "hint", text: "Saved components appear in Library → My components on every project in this browser." }), err),
      actions: [{ label: "Cancel", value: false }, { label: "Save component", kind: "primary", value: true, run: () => {
        if (!isValidName(name.value)) { err.textContent = "Give the component a name (up to 60 characters)."; return false; }
        if (!isValidName(cat.value, 40)) { err.textContent = "Give it a category (up to 40 characters)."; return false; }
        return true;
      } }],
    });
    if (!ok) return;
    try {
      await this.ctx.store.saveBlock({ id: randomId("b"), name: name.value.trim(), category: cat.value.trim(), html, created: Date.now() });
      this.app.toast(`Saved “${name.value.trim()}” to your components.`);
      this.app.emit("blocks");
    } catch (error) {
      this.app.toast(error.quota ? "Storage is full; the component was not saved." : `Could not save: ${error.message}`, { kind: "error" });
    }
  }

  async makeGlobal() {
    const el = this.sel()[0];
    if (!el || tagOf(el) === "body") return;
    if (el.getAttribute(GLOBAL_ATTR)) { this.app.toast("This element is already a global component."); return; }
    for (let p = el.parentNode; p && p.getAttribute; p = p.parentNode) if (p.getAttribute(GLOBAL_ATTR)) { this.app.toast("This element is inside a global component already.", { kind: "error" }); return; }
    const name = await this.ctx.dialogs.promptDialog({ title: "Convert to global component", label: "Name", value: tagOf(el) === "footer" ? "Footer" : tagOf(el) === "header" ? "Header" : "Global block", hint: "A global component looks the same on every page that uses it. Edit one instance and all of them update.", validate: (v) => (isValidName(v) ? "" : "Enter a name up to 60 characters."), ok: "Convert" });
    if (!name) return;
    const gid = `g-${randomId("x").slice(2, 14)}`;
    const id = el.getAttribute(ID_ATTR);
    this.app.editDoc("Convert to global component", (doc) => {
      const node = doc.querySelector(`[${ID_ATTR}="${id}"]`);
      node.setAttribute(GLOBAL_ATTR, gid);
      this.app.project.settings.globals[gid] = { name: name.trim().slice(0, 60), html: masterFrom(node, gid) };
      return { select: [id] };
    });
    this.app.toast(`“${name.trim()}” is now a global component. Insert it on other pages from Library.`);
  }

  detachGlobal() {
    const el = this.sel()[0];
    if (!el || !el.getAttribute(GLOBAL_ATTR)) return;
    const id = el.getAttribute(ID_ATTR);
    this.app.editDoc("Detach from global component", (doc) => { doc.querySelector(`[${ID_ATTR}="${id}"]`).removeAttribute(GLOBAL_ATTR); return { select: [id], keepSelection: true, touched: [] }; }, { touched: [] });
    this.app.toast("Detached: this copy no longer follows the global component.");
  }

  async editHTML() {
    const el = this.sel()[0];
    if (!el || tagOf(el) === "body") return;
    const id = el.getAttribute(ID_ATTR);
    const value = serializeNode(el, { strip: "ids" });
    let error = "";
    const html = await this.ctx.dialogs.promptDialog({
      title: "Edit HTML of this element",
      label: "HTML",
      value,
      multiline: true,
      ok: "Apply",
      hint: "Scripts do not run in the editor. Element ids used by the editor are hidden here.",
      validate: (v) => {
        if (!/<[a-zA-Z]/.test(v)) return "The HTML must contain an element.";
        if (v.length > 200000) return "That is too long for one element.";
        return error;
      },
    });
    if (html === null || html === value) return;
    this.app.editDoc("Edit HTML", (doc, counter) => replaceOuterHTML(doc, id, html, counter));
  }
}
