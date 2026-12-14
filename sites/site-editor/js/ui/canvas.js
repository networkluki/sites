// Design canvas. The page renders inside a sandboxed iframe (preview.html in design mode);
// selection boxes, drop indicators, guides and handles are drawn here in the editor, from
// rectangles the agent reports. Drags that start in the editor (block palette, tree,
// selection handle, touch) hit-test through the agent; drags that start on the page are
// tracked by the agent itself.

import { h, clear, icon, iconButton, isTabletOrPhone, isPhone } from "./dom.js";
import { PreviewFrame } from "./bridge.js";
import { prefs } from "./store.js";
import { analyzeProject, buildPage, generatedFiles, previewFiles } from "../core/build.js";
import { elementChildren, findById, tagOf } from "../core/html.js";
import { currentSlot, describe, dropSlots, insertHTML, moveElements, moveToSlot, parseStyle, setRichText, setStyles, setText, topLevel } from "../core/model.js";
import { TEXT_TAGS } from "../core/rules.js";
import { BREAKPOINTS } from "../core/css-gen.js";
import { snapRect, snapSize } from "../core/snap.js";
import { toPx } from "../core/css-gen.js";

export const DEVICES = {
  phone: { label: "Phone", icon: "phone", w: 390, h: 844 },
  tablet: { label: "Tablet", icon: "tablet", w: 768, h: 1024 },
  laptop: { label: "Laptop", icon: "laptop", w: 1280, h: 800 },
  desktop: { label: "Desktop", icon: "desktop", w: 1440, h: 900 },
};

export function breakpointFor(width) {
  let name = "xs";
  for (const [bp, min] of Object.entries(BREAKPOINTS)) if (width >= min) name = bp;
  return name;
}

export class Canvas {
  constructor(ctx) {
    this.ctx = ctx;
    this.app = ctx.app;
    this.scrollEl = document.getElementById("canvas-scroll");
    this.stage = document.getElementById("canvas-stage");
    this.inner = h("div", { class: "stage-inner" });
    this.frameBox = document.getElementById("canvas-frame");
    this.overlay = document.getElementById("overlay");
    this.stage.append(this.inner);
    this.inner.append(this.frameBox, this.overlay);
    this.inner.style.setProperty("position", "absolute");
    this.inner.style.setProperty("left", "0");
    this.inner.style.setProperty("top", "0");
    this.inner.style.setProperty("transform-origin", "0 0");
    const defaultDevice = isPhone() ? "phone" : "laptop";
    this.device = DEVICES[prefs.get("device", defaultDevice)] || prefs.get("device", defaultDevice) === "custom" ? prefs.get("device", defaultDevice) : defaultDevice;
    this.customWidth = Number(prefs.get("customWidth", 1024)) || 1024;
    this.zoomMode = prefs.get("zoom", "fit");
    this.zoom = 1;
    this.view = { outline: false, xray: false, spacing: false, ...prefs.get("view", {}) };
    this.snapOn = prefs.get("snap", true) !== false;
    this.rects = new Map();
    this.hoverId = null;
    this.drop = null;
    this.guides = [];
    this.drag = null;
    this.kbd = null;
    this.editingId = null;
    this.dirty = true;
    this.frame = null;
    this.buildToolbar();
    this.buildFormatBar();
    this.createFrame();
    this.bindApp();
    this.scrollEl.addEventListener("wheel", (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      this.setZoom(this.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
    }, { passive: false });
    new ResizeObserver(() => this.layout()).observe(this.scrollEl);
  }

  get size() {
    const d = DEVICES[this.device];
    return d ? { w: d.w, h: d.h } : { w: this.customWidth, h: 900 };
  }

  // --- frame and rendering ---------------------------------------------------------------------------

  createFrame() {
    if (this.frame) this.frame.destroy();
    clear(this.frameBox);
    this.frame = new PreviewFrame({ mode: "design", title: "Design canvas (sandboxed page preview)", container: this.frameBox, className: "design-frame" });
    const f = this.frame;
    f.on("ready", () => { this.dirty = true; this.render(); this.sendView(); });
    f.on("rendered", () => this.track());
    f.on("rects", (m) => { for (const r of m.rects) this.rects.set(r.id, r); this.draw(); });
    f.on("hover", (m) => { if (m.id !== this.hoverId) { this.hoverId = m.id; this.track(); } });
    f.on("select", (m) => this.onSelect(m.id, m.mod));
    f.on("dblclick", (m) => this.startTextEdit(m.id));
    f.on("contextmenu", (m) => this.onContextMenu(m));
    f.on("dragstart", (m) => { this.innerDrag = { id: m.id }; });
    f.on("dragmove", (m) => { this.drop = m.targetId ? { line: m.line, position: m.position, targetId: m.targetId } : null; this.draw(); });
    f.on("dragend", (m) => this.onInnerDrop(m));
    f.on("key", (m) => this.ctx.shortcuts?.handle({ key: m.key, code: m.code, ctrlKey: m.mod?.ctrl, metaKey: m.mod?.meta, shiftKey: m.mod?.shift, altKey: m.mod?.alt, fromCanvas: true, preventDefault() {} }));
    f.on("textcommit", (m) => this.onTextCommit(m));
    f.on("textcancel", () => this.endTextEdit());
    f.on("pinch", (m) => {
      if (!this.pinchBase) { this.pinchBase = this.zoom; clearTimeout(this.pinchTimer); }
      this.setZoom(this.pinchBase * m.scale);
      clearTimeout(this.pinchTimer);
      this.pinchTimer = setTimeout(() => { this.pinchBase = null; }, 400);
    });
    f.on("console", (m) => this.ctx.console?.add(m, "canvas"));
  }

  bindApp() {
    const app = this.app;
    const again = () => { this.dirty = true; this.schedule(); };
    app.on("project", () => { this.rects.clear(); this.hoverId = null; again(); this.updateEmpty(); });
    app.on("page", () => { this.rects.clear(); this.hoverId = null; this.endTextEdit(false); again(); });
    app.on("doc", again);
    app.on("settings", again);
    app.on("files", again);
    app.on("file", again);
    app.on("selection", () => { this.track(); });
    app.on("mode", ({ mode }) => { if (mode === "design") { this.layout(); this.schedule(); } });
    app.on("before-history", () => this.endTextEdit(false));
  }

  updateEmpty() {
    const empty = document.getElementById("canvas-empty");
    const has = Boolean(this.app.project);
    empty.hidden = has;
    this.stage.hidden = !has;
    if (!has) {
      clear(empty).append(h("p", { text: "No project is open." }), h("button", { type: "button", class: "btn primary", onclick: () => this.ctx.projects.open() }, "Choose or create a project"));
    }
  }

  schedule() {
    if (this.queued) return;
    this.queued = true;
    setTimeout(() => { this.queued = false; this.render(); }, 30);
  }

  render() {
    const app = this.app;
    if (!this.frame || !this.frame.ready || !app.project || !app.doc) return;
    if (app.mode !== "design" && !this.dirty) return;
    if (app.mode !== "design") return; // render when shown again
    this.dirty = false;
    const working = app.workingHTML();
    const analysis = analyzeProject(app.project, { [app.page]: working });
    const gen = generatedFiles(app.project, analysis);
    const { html } = buildPage(app.project, app.page, { target: "design", text: working, generated: gen, analysis });
    this.frame.render(html, previewFiles(app.project, gen), app.page);
  }

  sendView() {
    this.frame?.send({ type: "view", outline: Boolean(this.view.outline), xray: Boolean(this.view.xray), spacing: Boolean(this.view.spacing) });
  }

  track() {
    if (!this.frame) return;
    const ids = new Set(this.app.selection);
    if (this.hoverId) ids.add(this.hoverId);
    if (this.kbd) for (const id of this.kbdIds()) ids.add(id);
    this.frame.send({ type: "track", ids: [...ids].slice(0, 200), selected: this.app.selection.slice(0, 200) });
    this.draw();
  }

  // --- layout, zoom and devices --------------------------------------------------------------------------

  layout() {
    const { w } = this.size;
    let { h: hh } = this.size;
    const avail = Math.max(200, this.scrollEl.clientWidth - 32);
    const z = this.zoomMode === "fit" ? Math.min(1, avail / w) : Number(this.zoomMode) || 1;
    this.zoom = Math.max(0.1, Math.min(3, z));
    // Fill the visible height: a tall canvas scrolls inside the frame like a real browser.
    const availH = Math.max(200, this.scrollEl.clientHeight - 32);
    hh = Math.max(hh, Math.round(availH / this.zoom));
    this.frameHeight = hh;
    this.stage.style.setProperty("width", `${Math.round(w * this.zoom)}px`);
    this.stage.style.setProperty("height", `${Math.round(hh * this.zoom)}px`);
    this.inner.style.setProperty("width", `${w}px`);
    this.inner.style.setProperty("height", `${hh}px`);
    this.inner.style.setProperty("transform", `scale(${this.zoom})`);
    this.overlay.style.setProperty("--inv", String(1 / this.zoom));
    const label = this.toolbar?.querySelector(".zoom-label");
    if (label) label.textContent = `${Math.round(this.zoom * 100)}%`;
    const bp = this.toolbar?.querySelector(".bp-badge");
    if (bp) bp.textContent = `${breakpointFor(w)} · ${w}px`;
    this.app.emit("canvas-size", { width: w, breakpoint: breakpointFor(w) });
    this.draw();
  }

  setZoom(z) {
    this.zoomMode = String(Math.round(Math.max(0.25, Math.min(2, z)) * 100) / 100);
    prefs.set("zoom", this.zoomMode);
    this.layout();
  }

  setDevice(name, width) {
    this.device = name;
    if (name === "custom" && width) { this.customWidth = Math.max(240, Math.min(3840, Math.round(width))); prefs.set("customWidth", this.customWidth); }
    prefs.set("device", name);
    for (const b of this.toolbar.querySelectorAll("[data-device]")) b.setAttribute("aria-pressed", String(b.dataset.device === name));
    const input = this.toolbar.querySelector("#canvas-width");
    if (input) input.value = String(this.size.w);
    this.layout();
  }

  get breakpoint() {
    return breakpointFor(this.size.w);
  }

  buildToolbar() {
    const bar = document.getElementById("canvas-toolbar");
    this.toolbar = bar;
    const devices = h("div", { class: "seg", role: "group", "aria-label": "Device width" });
    for (const [key, d] of Object.entries(DEVICES)) {
      devices.append(h("button", { type: "button", "data-device": key, "aria-pressed": String(key === this.device), "aria-label": `${d.label} (${d.w}px)`, title: `${d.label} ${d.w}×${d.h}`, onclick: () => this.setDevice(key) }, icon(d.icon)));
    }
    const width = h("input", { type: "number", id: "canvas-width", min: "240", max: "3840", step: "1", value: String(this.size.w), "aria-label": "Custom canvas width in pixels", style: { "inline-size": "6.5em" } });
    width.addEventListener("change", () => this.setDevice("custom", Number(width.value)));
    const toggle = (key, ic, label) => h("button", { type: "button", class: "btn icon", "aria-pressed": String(Boolean(this.view[key])), "aria-label": label, title: label, onclick: (e) => {
      this.view[key] = !this.view[key];
      e.currentTarget.setAttribute("aria-pressed", String(this.view[key]));
      prefs.set("view", this.view);
      this.sendView();
      this.draw();
    } }, icon(ic));
    const snap = h("button", { type: "button", class: "btn icon", "aria-pressed": String(this.snapOn), "aria-label": "Snap to guides and the spacing scale", title: "Snap to guides", onclick: (e) => {
      this.snapOn = !this.snapOn;
      prefs.set("snap", this.snapOn);
      e.currentTarget.setAttribute("aria-pressed", String(this.snapOn));
    } }, icon("fit"));
    bar.append(
      iconButton("menu", "Show the insert, pages and layers panel", () => this.ctx.shell.openPane("left"), { class: "tablet-only", attrs: { "data-pane": "left" } }),
      h("div", { class: "toolbar-group" }, devices, width, h("span", { class: "bp-badge", title: "Bootstrap breakpoint at this width" }, "")),
      h("span", { class: "toolbar-sep" }),
      h("div", { class: "toolbar-group", role: "group", "aria-label": "Zoom" },
        iconButton("zoomout", "Zoom out", () => this.setZoom(this.zoom / 1.2)),
        h("span", { class: "zoom-label", "aria-live": "polite" }, "100%"),
        iconButton("zoomin", "Zoom in", () => this.setZoom(this.zoom * 1.2)),
        h("button", { type: "button", class: "btn small", onclick: () => { this.zoomMode = "fit"; prefs.set("zoom", "fit"); this.layout(); } }, "Fit")),
      h("span", { class: "toolbar-sep" }),
      h("div", { class: "toolbar-group", role: "group", "aria-label": "View modes" },
        toggle("outline", "outline", "Outline view: show element outlines"),
        toggle("xray", "xray", "X-ray view: show nesting"),
        toggle("spacing", "spacing", "Spacing view: show margins and padding"),
        snap),
      iconButton("sliders", "Show the properties panel", () => this.ctx.shell.openPane("right"), { class: "tablet-only", attrs: { "data-pane": "right" } }),
    );
  }

  // --- overlay drawing -----------------------------------------------------------------------------------------

  draw() {
    const o = clear(this.overlay);
    if (!this.app.project) return;
    const sel = this.app.selection;
    const multi = sel.length > 1;
    const vis = (r) => r && r.w > 0 && r.h > 0;
    if (this.hoverId && !sel.includes(this.hoverId) && !this.drag) {
      const r = this.rects.get(this.hoverId);
      if (vis(r)) o.append(this.box(r, "hover"));
    }
    const spacingFor = new Set(this.view.spacing ? [...sel, this.hoverId].filter(Boolean) : []);
    for (const id of spacingFor) {
      const r = this.rects.get(id);
      if (!r || !r.margin) continue;
      const [mt, mr, mb, ml] = r.margin;
      const [pt, pr, pb, pl] = r.padding;
      const [bt, br, bb, bl] = r.border;
      o.append(
        this.rect("spacing-m", r.x, r.y - mt, r.w, mt), this.rect("spacing-m", r.x, r.y + r.h, r.w, mb),
        this.rect("spacing-m", r.x - ml, r.y - mt, ml, r.h + mt + mb), this.rect("spacing-m", r.x + r.w, r.y - mt, mr, r.h + mt + mb),
        this.rect("spacing-p", r.x + bl, r.y + bt, r.w - bl - br, pt), this.rect("spacing-p", r.x + bl, r.y + r.h - bb - pb, r.w - bl - br, pb),
        this.rect("spacing-p", r.x + bl, r.y + bt + pt, pl, r.h - bt - bb - pt - pb), this.rect("spacing-p", r.x + r.w - br - pr, r.y + bt + pt, pr, r.h - bt - bb - pt - pb),
      );
    }
    for (const id of sel) {
      const r = this.rects.get(id);
      if (!vis(r)) continue;
      const box = this.box(r, multi ? "multi" : "");
      o.append(box);
      if (!multi) {
        const el = this.app.el(id);
        const tag = h("div", { class: `tag${r.y < 18 ? " below" : ""}`, text: el ? describe(el).slice(0, 60) : r.tag || "" });
        tag.style.setProperty("left", `${r.x}px`);
        tag.style.setProperty("top", `${r.y < 18 ? r.y + r.h : r.y}px`);
        tag.style.setProperty("transform", `${r.y < 18 ? "" : "translateY(-100%) "}scale(var(--inv))`);
        tag.style.setProperty("transform-origin", r.y < 18 ? "0 0" : "0 100%");
        o.append(tag);
        if (el && tagOf(el) !== "body") this.addHandles(o, r, el);
      }
    }
    if (this.drop && this.drop.line) {
      const l = this.drop.line;
      o.append(this.rect(this.drop.position === "inside" ? "drop-box" : "drop-line", l.x, l.y, Math.max(l.w, 2), Math.max(l.h, 2)));
      const target = this.app.el(this.drop.targetId);
      if (target) {
        const label = h("div", { class: "drop-label", text: `${this.drop.position === "inside" ? "Inside" : this.drop.position === "before" ? "Before" : "After"} ${describe(target).slice(0, 40)}` });
        label.style.setProperty("left", `${l.x}px`);
        label.style.setProperty("top", `${Math.max(0, l.y - 20)}px`);
        label.style.setProperty("transform", "scale(var(--inv))");
        label.style.setProperty("transform-origin", "0 0");
        o.append(label);
      }
    }
    for (const g of this.guides) {
      o.append(g.axis === "x" ? this.rect("guide v", g.pos, g.from, 1, g.to - g.from) : this.rect("guide h", g.from, g.pos, g.to - g.from, 1));
    }
    if (this.kbd) this.drawKeyboardSlot(o);
  }

  rect(cls, x, y, w, hh) {
    const d = h("div", { class: cls });
    d.style.setProperty("left", `${x}px`);
    d.style.setProperty("top", `${y}px`);
    d.style.setProperty("width", `${Math.max(0, w)}px`);
    d.style.setProperty("height", `${Math.max(0, hh)}px`);
    return d;
  }

  box(r, cls) {
    return this.rect(`box ${cls}`, r.x, r.y, r.w, r.h);
  }

  addHandles(o, r, el) {
    const positioned = r.position === "absolute" || r.position === "fixed";
    const grip = h("button", { type: "button", class: "handle", "aria-label": positioned ? "Move element (drag)" : "Drag to move the element", title: positioned ? "Drag to move" : "Drag to another place", tabindex: "-1" }, icon("grip"));
    const gx = Math.max(0, r.x + r.w - 30);
    const gy = r.y + 2;
    grip.style.setProperty("left", `${gx}px`);
    grip.style.setProperty("top", `${gy}px`);
    grip.style.setProperty("transform", "scale(var(--inv))");
    grip.style.setProperty("transform-origin", "100% 0");
    grip.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (positioned) this.startAbsolute(e, el, r, "move");
      else this.startDrag({ kind: "move", ids: [...this.app.selection], tag: tagOf(el), label: describe(el) }, e);
    });
    o.append(grip);
    if (positioned || ["img", "iframe", "video", "div", "section"].includes(tagOf(el))) {
      const rs = h("div", { class: "resize se", title: "Drag to resize" });
      rs.style.setProperty("left", `${r.x + r.w - 6}px`);
      rs.style.setProperty("top", `${r.y + r.h - 6}px`);
      rs.style.setProperty("transform", "scale(var(--inv))");
      rs.addEventListener("pointerdown", (e) => { e.preventDefault(); this.startAbsolute(e, el, r, "resize"); });
      o.append(rs);
    }
  }

  // --- selection and context menu ---------------------------------------------------------------------------

  onSelect(id, mod = {}) {
    if (this.kbd) return;
    if (mod.shift || mod.ctrl || mod.meta) this.app.select(id, { mode: "toggle" });
    else this.app.select(id);
    if (isPhone() && this.ctx.shell.phoneView === "canvas" && !this.hintedPhone) {
      this.hintedPhone = true;
      this.ctx.shell.toast("Tap Style to edit this element; long-press for more actions.", { timeout: 3500 });
    }
  }

  toClient(x, y) {
    const r = this.frameBox.getBoundingClientRect();
    return { x: r.left + x * this.zoom, y: r.top + y * this.zoom };
  }

  toFrame(clientX, clientY) {
    const r = this.frameBox.getBoundingClientRect();
    return { x: (clientX - r.left) / this.zoom, y: (clientY - r.top) / this.zoom };
  }

  onContextMenu(m) {
    if (!this.app.selection.includes(m.id)) this.app.select(m.id);
    const p = this.toClient(m.x, m.y);
    this.ctx.menu.openAt(p.x, p.y, { fromCanvas: true });
  }

  // --- drags that start in the editor (palette, tree, handle) --------------------------------------------

  /** source: { kind: "insert", html, tag, label } or { kind: "move", ids, tag, label } */
  startDrag(source, e) {
    if (this.drag) return;
    this.endTextEdit(true);
    const ghost = h("div", { class: "drag-ghost", text: source.label || "Block" });
    document.body.append(ghost);
    const shield = h("div", { class: "shield" });
    this.scrollEl.append(shield);
    this.drag = { source, pointerId: e.pointerId, ghost, shield, target: null, inflight: null, last: null };
    this.moveGhost(e.clientX, e.clientY);
    if (isTabletOrPhone()) { this.ctx.shell.closePane("left"); this.ctx.shell.closePane("right"); }
    try { e.target.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
    const move = (ev) => { if (ev.pointerId === this.drag?.pointerId) this.onDragMove(ev); };
    const up = (ev) => { if (ev.pointerId === this.drag?.pointerId) this.onDragEnd(ev, ev.type === "pointercancel"); };
    const key = (ev) => { if (ev.key === "Escape") { ev.preventDefault(); this.onDragEnd(null, true); } };
    this.drag.cleanup = () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      window.removeEventListener("keydown", key, true);
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    window.addEventListener("keydown", key, true);
    this.app.announce(`Dragging ${source.label || "block"}. Drop it on the page, or press Escape to cancel.`);
  }

  moveGhost(x, y) {
    this.drag.ghost.style.setProperty("left", `${x}px`);
    this.drag.ghost.style.setProperty("top", `${y}px`);
  }

  overCanvas(x, y) {
    const r = this.scrollEl.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && !this.scrollEl.hidden;
  }

  onDragMove(e) {
    const d = this.drag;
    this.moveGhost(e.clientX, e.clientY);
    if (!this.overCanvas(e.clientX, e.clientY)) {
      d.target = null;
      this.drop = null;
      this.draw();
      return;
    }
    const pt = this.toFrame(e.clientX, e.clientY);
    this.requestHit(pt);
  }

  requestHit(pt) {
    const d = this.drag;
    if (!d) return Promise.resolve(null);
    d.last = pt;
    if (d.inflight) { d.queued = pt; return d.inflight; }
    const exclude = d.source.kind === "move" ? d.source.ids : [];
    d.inflight = this.frame.request("hitTest", { x: pt.x, y: pt.y, dragTag: d.source.tag || "div", exclude }, 1500)
      .then((hit) => {
        if (!this.drag) return null;
        this.drag.target = hit.targetId ? hit : null;
        this.drop = hit.targetId ? { line: hit.line, position: hit.position, targetId: hit.targetId } : null;
        this.draw();
        return hit;
      })
      .catch(() => null)
      .finally(() => {
        if (!this.drag) return;
        this.drag.inflight = null;
        const q = this.drag.queued;
        this.drag.queued = null;
        if (q) this.requestHit(q);
      });
    return d.inflight;
  }

  async onDragEnd(e, cancel) {
    const d = this.drag;
    if (!d) return;
    d.cleanup();
    d.ghost.remove();
    d.shield.remove();
    if (!cancel && e && this.overCanvas(e.clientX, e.clientY)) {
      // Make sure the decision uses the final pointer position.
      this.drag = d;
      await this.requestHit(this.toFrame(e.clientX, e.clientY));
      while (d.inflight) await d.inflight;
    }
    this.drag = null;
    const target = cancel ? null : d.target;
    this.drop = null;
    this.draw();
    if (!target) {
      this.app.announce(cancel ? "Drag cancelled." : "Not dropped: move over the page to drop.");
      return;
    }
    this.applyDrop(d.source, target.targetId, target.position);
  }

  applyDrop(source, targetId, position) {
    if (source.kind === "insert") {
      const ids = this.app.editDoc(`Insert ${source.label || "block"}`, (doc, counter) => insertHTML(doc, source.html, targetId, position, counter));
      if (ids) { this.app.announce(`Inserted ${source.label || "block"}.`); this.app.emit("inserted", { ids }); }
    } else {
      const ok = this.app.editDoc("Move element", (doc) => ({ select: moveElements(doc, source.ids, targetId, position) }));
      if (ok) this.app.announce("Moved.");
    }
  }

  onInnerDrop(m) {
    this.drop = null;
    this.draw();
    if (!m.targetId) return;
    const ids = this.app.selection.includes(m.id) ? [...this.app.selection] : [m.id];
    this.applyDrop({ kind: "move", ids }, m.targetId, m.position);
  }

  /** Tap-to-add: insert after the selection (or at the end of <main>/<body>). */
  insertAtSelection(html, label) {
    const app = this.app;
    if (!app.doc) return null;
    const sel = app.selectedEls();
    let targetId;
    let position;
    const main = app.doc.querySelector("main") || app.doc.body;
    if (sel.length) {
      const last = sel[sel.length - 1];
      const accepts = !["p", "h1", "h2", "h3", "h4", "h5", "h6", "a", "button", "img", "span"].includes(tagOf(last)) && elementChildren(last).length === 0 && tagOf(last) !== "body";
      if (tagOf(last) === "body" || tagOf(last) === "main") { targetId = last.getAttribute("data-se-id"); position = "inside"; }
      else if (accepts && ["section", "div", "main", "article", "aside"].includes(tagOf(last))) { targetId = last.getAttribute("data-se-id"); position = "inside"; }
      else { targetId = last.getAttribute("data-se-id"); position = "after"; }
    } else {
      targetId = main.getAttribute("data-se-id");
      position = "inside";
    }
    let ids = null;
    const tryInsert = (t, p) => app.editDoc(`Insert ${label}`, (doc, counter) => insertHTML(doc, html, t, p, counter));
    try { ids = tryInsert(targetId, position); } catch { ids = null; }
    if (!ids && targetId !== main.getAttribute("data-se-id")) ids = tryInsert(main.getAttribute("data-se-id"), "inside");
    if (ids) {
      app.announce(`Inserted ${label}.`);
      setTimeout(() => this.frame?.send({ type: "scrollTo", id: ids[0] }), 120);
    }
    return ids;
  }

  // --- absolutely positioned move and resize with snapping --------------------------------------------------

  startAbsolute(e, el, r, kind) {
    const id = el.getAttribute("data-se-id");
    const styles = Object.fromEntries(parseStyle(el.getAttribute("style")).map((d) => [d.prop, d.value]));
    const parentRect = r.parentRect || null;
    const startLeft = toPx(styles.left ?? "") ?? (parentRect ? r.x - parentRect.x : r.x);
    const startTop = toPx(styles.top ?? "") ?? (parentRect ? r.y - parentRect.y : r.y);
    const startW = toPx(styles.width ?? "") ?? r.w;
    const startH = toPx(styles.height ?? "") ?? r.h;
    const grid = toPx(this.app.project.settings.vars.spacing[2]) || 8;
    const st = { id, kind, x0: e.clientX, y0: e.clientY, r, startLeft, startTop, startW, startH, result: null };
    const move = (ev) => {
      const dx = (ev.clientX - st.x0) / this.zoom;
      const dy = (ev.clientY - st.y0) / this.zoom;
      const positioned = r.position === "absolute" || r.position === "fixed";
      if (kind === "move") {
        const s = snapRect({ x: r.x + dx, y: r.y + dy, w: r.w, h: r.h }, { container: parentRect, siblings: r.siblings || [], threshold: 6, grid, snap: this.snapOn });
        st.result = { left: Math.round(startLeft + (s.x - r.x)), top: Math.round(startTop + (s.y - r.y)) };
        this.guides = s.guides;
        this.frame.send({ type: "tempStyle", id, props: { left: `${st.result.left}px`, top: `${st.result.top}px` } });
      } else {
        const s = positioned
          ? snapSize({ x: r.x, y: r.y, w: Math.max(4, r.w + dx), h: Math.max(4, r.h + dy) }, { container: parentRect, siblings: r.siblings || [], threshold: 6, grid, snap: this.snapOn })
          : { w: Math.max(4, r.w + dx), h: Math.max(4, r.h + dy), guides: [] };
        st.result = { width: Math.round(startW + (s.w - r.w)), height: Math.round(startH + (s.h - r.h)) };
        this.guides = s.guides;
        this.frame.send({ type: "tempStyle", id, props: { width: `${st.result.width}px`, height: `${st.result.height}px` } });
      }
      this.draw();
    };
    const up = () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      this.guides = [];
      this.draw();
      if (!st.result) return;
      const props = kind === "move" ? { left: `${st.result.left}px`, top: `${st.result.top}px` } : { width: `${st.result.width}px`, height: `${st.result.height}px` };
      this.app.editDoc(kind === "move" ? "Move element" : "Resize element", (doc) => { setStyles(doc, id, props); return { select: [id] }; });
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
  }

  // --- keyboard drag ---------------------------------------------------------------------------------------------

  startKeyboardDrag() {
    const app = this.app;
    const els = app.selectedEls().filter((e) => tagOf(e) !== "body");
    if (!els.length) { app.announce("Select an element first."); return false; }
    const ids = els.map((e) => e.getAttribute("data-se-id"));
    const slots = dropSlots(app.doc, ids);
    const index = currentSlot(app.doc, ids, slots);
    if (!slots.length || index < 0) { app.announce("This element cannot be moved."); return false; }
    this.kbd = { ids, slots, index, origin: index };
    this.track();
    this.app.emit("kbd-drag", { active: true });
    app.announce(`Picked up ${describe(els[0])}. Use the up and down arrow keys to choose a place, Space to drop, Escape to cancel. ${this.describeSlot()}`);
    return true;
  }

  kbdIds() {
    const k = this.kbd;
    const slot = k.slots[k.index];
    const parent = findById(this.app.doc, slot.parentId);
    const out = [slot.parentId];
    if (parent) {
      const kids = elementChildren(parent).filter((c) => !k.ids.includes(c.getAttribute("data-se-id")));
      const ref = kids[slot.index] || kids[kids.length - 1];
      if (ref) out.push(ref.getAttribute("data-se-id"));
    }
    return out;
  }

  describeSlot() {
    const k = this.kbd;
    const slot = k.slots[k.index];
    const parent = findById(this.app.doc, slot.parentId);
    const kids = parent ? elementChildren(parent).filter((c) => !k.ids.includes(c.getAttribute("data-se-id"))) : [];
    const ref = kids[slot.index];
    const where = ref ? `before ${describe(ref)}` : kids.length ? `after ${describe(kids[kids.length - 1])}` : "as the only child";
    return `Position ${k.index + 1} of ${k.slots.length}: ${where}, inside ${describe(parent)}${k.index === k.origin ? " (current place)" : ""}.`;
  }

  kbdMove(delta) {
    const k = this.kbd;
    if (!k) return;
    k.index = Math.max(0, Math.min(k.slots.length - 1, k.index + delta));
    this.track();
    this.app.announce(this.describeSlot());
  }

  kbdDrop() {
    const k = this.kbd;
    if (!k) return;
    this.kbd = null;
    this.app.emit("kbd-drag", { active: false });
    if (k.index === k.origin) { this.app.announce("Dropped in the same place."); this.track(); return; }
    const slot = k.slots[k.index];
    this.app.editDoc("Move element", (doc) => ({ select: moveToSlot(doc, k.ids, slot) }));
    this.app.announce("Dropped.");
  }

  kbdCancel() {
    if (!this.kbd) return;
    this.kbd = null;
    this.app.emit("kbd-drag", { active: false });
    this.track();
    this.app.announce("Move cancelled.");
  }

  drawKeyboardSlot(o) {
    const k = this.kbd;
    const slot = k.slots[k.index];
    const parent = findById(this.app.doc, slot.parentId);
    if (!parent) return;
    const kids = elementChildren(parent).filter((c) => !k.ids.includes(c.getAttribute("data-se-id")));
    const ref = kids[slot.index];
    const last = kids[kids.length - 1];
    const pr = this.rects.get(slot.parentId);
    let line = null;
    if (ref && this.rects.get(ref.getAttribute("data-se-id"))) { const r = this.rects.get(ref.getAttribute("data-se-id")); line = { x: r.x, y: r.y - 2, w: r.w, h: 4 }; }
    else if (last && this.rects.get(last.getAttribute("data-se-id"))) { const r = this.rects.get(last.getAttribute("data-se-id")); line = { x: r.x, y: r.y + r.h - 2, w: r.w, h: 4 }; }
    else if (pr) line = { x: pr.x, y: pr.y + pr.h / 2 - 2, w: pr.w, h: 4 };
    if (line) o.append(this.rect("keyboard-slot", line.x, line.y, line.w, line.h));
    if (pr) o.append(this.rect("box hover", pr.x, pr.y, pr.w, pr.h));
  }

  // --- inline text editing -------------------------------------------------------------------------------------------

  canEditText(el) {
    if (!el || tagOf(el) === "body") return false;
    if (!TEXT_TAGS.has(tagOf(el))) {
      // A div or section with only text inside can be edited too.
      return elementChildren(el).length === 0 && (el.textContent || "").trim().length > 0;
    }
    return elementChildren(el).every((c) => ["b", "strong", "i", "em", "a", "br", "span", "small", "code", "mark", "u", "s", "sub", "sup"].includes(tagOf(c)));
  }

  startTextEdit(id) {
    const el = this.app.el(id);
    if (!this.canEditText(el)) {
      if (el && elementChildren(el).length) this.app.announce("This element contains other elements; select the text element inside it.");
      return false;
    }
    if (!this.app.selection.includes(id)) this.app.select(id);
    this.editingId = id;
    this.frame.send({ type: "edit", id, rich: false });
    this.formatBar.hidden = false;
    this.app.announce("Editing text. Press Enter or Done to save, Escape to cancel. Bold, italic and link switch to rich text.");
    return true;
  }

  endTextEdit(commit = true) {
    if (!this.editingId) return;
    this.frame?.send({ type: commit ? "commitEdit" : "cancelEdit" });
    this.editingId = null;
    this.formatBar.hidden = true;
  }

  onTextCommit(m) {
    this.editingId = null;
    this.formatBar.hidden = true;
    const el = this.app.el(m.id);
    if (!el) return;
    this.app.editDoc("Edit text", (doc, counter) => {
      if (m.rich && typeof m.html === "string") setRichText(doc, m.id, m.html, counter);
      else setText(doc, m.id, m.text);
      return { select: [m.id] };
    });
  }

  buildFormatBar() {
    const bar = document.getElementById("format-bar");
    this.formatBar = bar;
    const btn = (label, ic, run) => {
      const b = h("button", { type: "button", class: "btn small", "aria-label": label, title: label }, ic ? icon(ic) : null, ic ? null : label);
      b.addEventListener("pointerdown", (e) => e.preventDefault());
      b.addEventListener("click", run);
      return b;
    };
    bar.append(
      btn("Bold", "bold", () => this.frame.send({ type: "format", cmd: "bold" })),
      btn("Italic", "italic", () => this.frame.send({ type: "format", cmd: "italic" })),
      btn("Link", "link", async () => {
        const url = await this.ctx.dialogs.promptDialog({ title: "Add a link", label: "Address (https://, mailto:, or a page such as about.html)", value: "https://", validate: (v) => (/^(https?:\/\/[^\s]+|mailto:[^\s]+|[\w./#-]+)$/.test(v.trim()) ? "" : "Enter a web address, an email link or a page name.") });
        if (url) this.frame.send({ type: "format", cmd: "link", href: url.trim() });
      }),
      btn("Done", null, () => this.endTextEdit(true)),
      btn("Cancel", null, () => this.endTextEdit(false)),
    );
  }
}
