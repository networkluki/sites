// Export: builds every file of the site (pages with dependencies, meta defaults and custom
// code; generated CSS/JS; assets; vendored Bootstrap and its licence when bundled; README)
// and downloads one zip.

import { createZip } from "../core/zip.js";
import { exportEntries, vendorNeeds } from "../core/build.js";
import { downloadBlob } from "./dom.js";

export function slugify(name) {
  return String(name).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "site";
}

export class Exporter {
  constructor(ctx) {
    this.ctx = ctx;
    ctx.app.on("request-export", () => this.exportZip());
  }

  async vendorFiles(project) {
    const out = {};
    for (const path of vendorNeeds(project)) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 15000);
      try {
        const res = await fetch(path, { signal: ctrl.signal, cache: "force-cache" });
        if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
        out[path] = new Uint8Array(await res.arrayBuffer());
      } finally {
        clearTimeout(timer);
      }
    }
    return out;
  }

  async build(project = this.ctx.app.project) {
    this.ctx.code?.flush?.();
    const vendor = await this.vendorFiles(project);
    const entries = exportEntries(project, vendor);
    return createZip(entries, { compress: true });
  }

  async exportZip(project = this.ctx.app.project) {
    const app = this.ctx.app;
    if (!project) return;
    try {
      app.toast("Preparing the zip…", { timeout: 2000 });
      const zip = await this.build(project);
      downloadBlob(new Blob([zip], { type: "application/zip" }), `${slugify(project.name)}.zip`);
      app.toast(`Downloaded ${slugify(project.name)}.zip (${(zip.length / 1024).toFixed(0)} KB).`);
    } catch (error) {
      app.toast(`Export failed: ${error.message}`, { kind: "error" });
    }
  }
}
