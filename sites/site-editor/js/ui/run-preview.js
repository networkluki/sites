// Live preview: the current page with its scripts, in a sandboxed iframe (preview.html in
// run mode). It re-renders shortly after each change (debounced), keeps the old frame
// visible until the new one has rendered, and offers device sizes, custom width, zoom and
// rotation. Console output goes to the console panel.

import { h, clear, icon, iconButton, debounce, select as selectEl } from "./dom.js";
import { PreviewFrame } from "./bridge.js";
import { analyzeProject, buildPage, generatedFiles, previewFiles } from "../core/build.js";
import { prefs } from "./store.js";

export const PREVIEW_DEVICES = {
  phone: { label: "Phone", w: 390, h: 844 },
  tablet: { label: "Tablet", w: 768, h: 1024 },
  laptop: { label: "Laptop", w: 1366, h: 768 },
  desktop: { label: "Desktop", w: 1920, h: 1080 },
};

export class RunPreview {
  constructor(ctx) {
    this.ctx = ctx;
    this.app = ctx.app;
    this.device = PREVIEW_DEVICES[prefs.get("previewDevice", "laptop")] ? prefs.get("previewDevice", "laptop") : "laptop";
    this.custom = Number(prefs.get("previewWidth", 1024)) || 1024;
    this.rotated = false;
    this.zoomMode = "fit";
    this.frame = null;
    this.next = null;
    this.mountedIn = null;
    this.schedule = debounce(() => this.render(), 400);
    this.root = h("div", { class: "preview-wrap" });
    this.root.style.setProperty("display", "flex");
    this.root.style.setProperty("flex-direction", "column");
    this.root.style.setProperty("flex", "1");
    this.root.style.setProperty("min-block-size", "0");
    this.buildToolbar();
    this.area = h("div", { class: "preview-area" });
    this.device_el = h("div", { class: "preview-device" });
    this.area.append(this.device_el);
    this.root.append(this.toolbar, this.area);
    new ResizeObserver(() => this.layout()).observe(this.area);
    const again = () => { if (this.visible()) this.schedule(); else this.stale = true; };
    for (const ev of ["doc", "file", "files", "settings", "page"]) this.app.on(ev, again);
    this.app.on("project", () => { this.destroyFrames(); again(); });
    this.app.on("mode", () => { if (this.visible() && (this.stale || !this.frame)) { this.stale = false; this.render(); } });
  }

  visible() {
    return Boolean(this.mountedIn && this.mountedIn.isConnected && !this.mountedIn.closest("[hidden]") && this.app.project && (this.app.mode === "code" || this.app.mode === "preview"));
  }

  mount(container) {
    if (this.mountedIn !== container) {
      this.mountedIn = container;
      container.append(this.root);
      this.destroyFrames();
    }
    this.layout();
    if (this.visible()) this.render();
  }

  get size() {
    const d = PREVIEW_DEVICES[this.device];
    let w = d ? d.w : this.custom;
    let hh = d ? d.h : 900;
    if (this.rotated) [w, hh] = [hh, w];
    return { w, h: hh };
  }

  buildToolbar() {
    const dev = selectEl([...Object.entries(PREVIEW_DEVICES).map(([k, d]) => [k, `${d.label} ${d.w}×${d.h}`]), ["custom", "Custom width"]], this.device, { "aria-label": "Preview device", id: "preview-device" });
    const width = h("input", { type: "number", min: "240", max: "3840", value: String(this.custom), "aria-label": "Custom preview width in pixels", id: "preview-width", style: { "inline-size": "6em" } });
    dev.addEventListener("change", () => { this.device = dev.value; prefs.set("previewDevice", this.device); width.hidden = this.device !== "custom"; this.layout(); });
    width.hidden = this.device !== "custom";
    width.addEventListener("change", () => { this.custom = Math.max(240, Math.min(3840, Number(width.value) || 1024)); prefs.set("previewWidth", this.custom); this.layout(); });
    const zoom = selectEl([["fit", "Fit"], ["0.5", "50%"], ["0.75", "75%"], ["1", "100%"], ["1.25", "125%"]], "fit", { "aria-label": "Preview zoom", id: "preview-zoom" });
    zoom.addEventListener("change", () => { this.zoomMode = zoom.value; this.layout(); });
    this.status = h("span", { class: "hint", role: "status" });
    this.toolbar = h("div", { class: "preview-toolbar", role: "toolbar", "aria-label": "Preview" },
      dev, width, zoom,
      iconButton("rotate", "Rotate the device", () => { this.rotated = !this.rotated; this.layout(); }, { class: "small" }),
      iconButton("redo", "Reload the preview", () => this.render(true), { class: "small" }),
      this.status);
  }

  layout() {
    const { w, h: hh } = this.size;
    const availW = Math.max(100, this.area.clientWidth - 24);
    const availH = Math.max(100, this.area.clientHeight - 24);
    const z = this.zoomMode === "fit" ? Math.min(1, availW / w, Math.max(0.35, availH / hh)) : Number(this.zoomMode);
    this.zoom = z;
    this.device_el.style.setProperty("width", `${w}px`);
    this.device_el.style.setProperty("height", `${hh}px`);
    this.device_el.style.setProperty("transform", `scale(${z})`);
    this.device_el.style.setProperty("margin-bottom", `${-(hh * (1 - z))}px`);
    this.device_el.style.setProperty("margin-right", `${-(w * (1 - z))}px`);
    this.device_el.style.setProperty("transform-origin", "0 0");
    this.status.textContent = `${w}×${hh} · ${Math.round(z * 100)}%`;
  }

  destroyFrames() {
    this.frame?.destroy();
    this.next?.destroy();
    this.frame = null;
    this.next = null;
  }

  /** Build the page as it will be exported (scripts included) and render it in a fresh sandbox. */
  render() {
    const app = this.app;
    if (!app.project || !app.page || !this.visible()) return;
    this.ctx.code?.flush?.();
    const text = app.pageText(app.page);
    const analysis = analyzeProject(app.project);
    const gen = generatedFiles(app.project, analysis);
    const { html } = buildPage(app.project, app.page, { target: "run", text, generated: gen, analysis, injectEnabled: app.project.settings.inject.preview !== false });
    const files = previewFiles(app.project, gen);
    if (this.next) this.next.destroy();
    const frame = new PreviewFrame({ mode: "run", title: `Live preview of ${app.page} (sandboxed)`, container: this.device_el, className: "run-frame" });
    frame.iframe.style.setProperty("position", "absolute");
    frame.iframe.style.setProperty("inset", "0");
    frame.iframe.style.setProperty("visibility", this.frame ? "hidden" : "visible");
    this.next = frame;
    this.ctx.console?.newRun(app.page);
    frame.on("console", (m) => this.ctx.console?.add(m, "preview"));
    frame.on("navigate", (m) => {
      if (app.project.files[m.page]) { app.openPage(m.page); this.ctx.console?.add({ level: "info", text: `Opened ${m.page}` }, "editor"); }
    });
    frame.on("rendered", () => {
      if (this.next !== frame) return;
      frame.iframe.style.setProperty("visibility", "visible");
      if (this.frame && this.frame !== frame) this.frame.destroy();
      this.frame = frame;
      this.next = null;
      this.app.emit("preview-rendered", { page: app.page });
    });
    frame.render(html, files, app.page);
    // If the page never finishes loading, show it anyway after a while.
    setTimeout(() => { if (this.next === frame) { frame.iframe.style.setProperty("visibility", "visible"); this.frame?.destroy(); this.frame = frame; this.next = null; } }, 4000);
    this.device_el.style.setProperty("position", "relative");
  }

  async evaluate(expr) {
    const f = this.frame || this.next;
    if (!f) throw new Error("The preview is not running.");
    return f.request("eval", { expr }, 3000);
  }
}
