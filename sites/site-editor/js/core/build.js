// Build pipeline shared by the export and the preview: generated stylesheets (design
// variables, animations, per-breakpoint styles), dependency tags, meta defaults, custom code,
// and editor-attribute stripping. The preview additionally rewrites references to project
// files into "se-file:" tokens that the sandboxed agent turns into blob: URLs.

import { ID_ATTR, elementsOf, serializeDocument, stripEditorAttrs, tagOf } from "./html.js";
import { parseDocument } from "./dom.js";
import { applyMeta, emojiFaviconSVG, readMeta, withDefaults } from "./meta.js";
import { ANIMATE_JS, BREAKPOINT_NAMES, COLOR_MODE_JS, animationCSS, responsiveCSS, themeCSS } from "./css-gen.js";
import { CATALOG, bundledFiles, depElements, resolveDeps } from "./deps.js";
import { decodePathToken, encodePathToken, isPagePath, mimeFor, resolveRelative, rootPrefix } from "./paths.js";
import { listPages } from "./project.js";
import { VIDEO_JS } from "./blocks.js";

export const GEN = {
  theme: "css/generated/theme.css",
  animations: "css/generated/animations.css",
  responsive: "css/generated/responsive.css",
  animate: "js/generated/animate.js",
  colorMode: "js/generated/color-mode.js",
  video: "js/generated/video.js",
  favicon: "favicon.svg",
};

export const VENDORED_FILES = [...new Set(CATALOG.filter((c) => c.vendored).map((c) => c.vendored))];
export const VENDOR_LICENSES = { bootstrap: "vendor/bootstrap/LICENSE", aos: "vendor/aos/LICENSE" };

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

/** Collect data-bp-* rules from a document, give each element a stable class, remove the attributes. */
function extractResponsive(doc, sink, keepAttrs) {
  if (!doc.body) return;
  for (const el of elementsOf(doc.body, true)) {
    const bp = {};
    for (const name of BREAKPOINT_NAMES) {
      const v = el.getAttribute(`data-bp-${name}`);
      if (v) bp[name] = v;
      if (!keepAttrs) el.removeAttribute(`data-bp-${name}`);
    }
    if (!Object.keys(bp).length) continue;
    const className = `r-${hashString(JSON.stringify(bp))}`;
    sink.set(className, bp);
    const cls = (el.getAttribute("class") || "").split(/\s+/).filter(Boolean);
    if (!cls.includes(className)) el.setAttribute("class", [...cls, className].join(" "));
  }
}

function scanAnimations(doc, acc) {
  if (!doc.body) return;
  for (const el of elementsOf(doc.body, true)) {
    const a = el.getAttribute("data-anim");
    if (a) acc.used.add(a);
    if (el.getAttribute("data-anim-trigger") === "scroll") acc.scroll = true;
    const h = el.getAttribute("data-hover");
    if (h) acc.hovers.add(h);
    if (el.hasAttribute("data-youtube")) acc.video = true;
  }
}

function pageTexts(project) {
  const out = {};
  for (const p of listPages(project)) out[p] = project.files[p].text;
  return out;
}

/** Analyse all pages once: animations in use, responsive rules. */
export function analyzeProject(project, overrides = {}) {
  const acc = { used: new Set(), hovers: new Set(), scroll: false, video: false, responsive: new Map(), scrollPages: new Set(), videoPages: new Set() };
  for (const [path, text] of Object.entries({ ...pageTexts(project), ...overrides })) {
    const doc = parseDocument(text);
    const before = acc.scroll;
    const beforeVideo = acc.video;
    acc.scroll = false;
    acc.video = false;
    scanAnimations(doc, acc);
    if (acc.scroll) acc.scrollPages.add(path);
    if (acc.video) acc.videoPages.add(path);
    acc.scroll = acc.scroll || before;
    acc.video = acc.video || beforeVideo;
    extractResponsive(doc, acc.responsive, false);
  }
  return acc;
}

/** Generated files for a project: { path: text }. */
export function generatedFiles(project, analysis = analyzeProject(project)) {
  const s = project.settings;
  const out = { [GEN.theme]: themeCSS(s.vars) };
  const anim = animationCSS({ used: [...analysis.used], custom: s.keyframes, hovers: [...analysis.hovers] });
  if (anim) out[GEN.animations] = anim;
  if (analysis.scrollPages.size) out[GEN.animate] = ANIMATE_JS;
  if (analysis.videoPages.size) out[GEN.video] = VIDEO_JS;
  const items = [...analysis.responsive].map(([className, bp]) => ({ className, bp }));
  const resp = responsiveCSS(items);
  if (resp) out[GEN.responsive] = resp;
  if (s.vars.theme === "auto") out[GEN.colorMode] = COLOR_MODE_JS;
  const fav = s.defaults.favicon;
  if (fav && fav.startsWith("emoji:")) out[GEN.favicon] = emojiFaviconSVG(fav.slice(6));
  return out;
}

function el(doc, tag, attrs) {
  const e = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? "" : String(v));
  return e;
}

function placeholder(doc, name) {
  return doc.createComment(`se-inject:${name}`);
}

/**
 * Build one page. target: "export" (files as in the zip), "run" (preview with scripts) or
 * "design" (canvas: editor ids kept, scripts removed).
 * Returns { html, inject: { head, bodyStart, bodyEnd } } with injection already applied.
 */
export function buildPage(project, path, { target = "export", text = null, generated = null, analysis = null, injectEnabled = true } = {}) {
  const source = text ?? project.files[path]?.text ?? "";
  const doc = parseDocument(source);
  const s = project.settings;
  const gen = generated || generatedFiles(project, analysis || analyzeProject(project));
  const prefix = rootPrefix(path);
  const html = doc.documentElement;
  let head = doc.head;

  // Per-breakpoint styles become classes; editor attributes go (the canvas keeps its own).
  const resp = new Map();
  extractResponsive(doc, resp, false);
  if (target === "design") {
    for (const e of elementsOf(doc.body || doc, true)) {
      for (const a of [...e.attributes].map((x) => x.name)) if (a.startsWith("data-se-") && !["data-se-id", "data-se-hidden", "data-se-locked", "data-se-global"].includes(a)) e.removeAttribute(a);
    }
  } else {
    stripEditorAttrs(doc, "editor");
  }

  // Meta defaults for anything the page does not set itself.
  const pageMeta = readMeta(doc);
  const defaults = { ...s.defaults };
  if (defaults.favicon && defaults.favicon.startsWith("emoji:")) defaults.favicon = GEN.favicon;
  const eff = withDefaults(pageMeta, defaults);
  const fill = {};
  for (const key of ["lang", "author", "themeColor", "robots", "twitterCard", "ogImage", "viewport", "ogType"]) if (!pageMeta[key] && eff[key]) fill[key] = eff[key];
  if (!pageMeta.favicon && eff.favicon) fill.favicon = prefix + eff.favicon;
  if (!pageMeta.ogTitle && eff.ogTitle) fill.ogTitle = eff.ogTitle;
  if (!pageMeta.ogDescription && eff.ogDescription) fill.ogDescription = eff.ogDescription;
  if (!pageMeta.ogType) fill.ogType = "website";
  applyMeta(doc, fill);
  head = doc.head;
  if (s.vars.theme === "dark" && !html.hasAttribute("data-bs-theme")) html.setAttribute("data-bs-theme", "dark");

  // Managed head tags: dependencies and theme before the page's own stylesheets.
  const deps = depElements(s.deps, { prefix, preferVendored: target !== "export" });
  const firstStyle = [...head.childNodes].find((n) => (tagOf(n) === "link" && /stylesheet/i.test(n.getAttribute("rel") || "")) || tagOf(n) === "style");
  const insertHead = (node) => { head.insertBefore(node, firstStyle || null); head.insertBefore(doc.createTextNode("\n  "), firstStyle || null); };
  if (gen[GEN.colorMode]) insertHead(el(doc, "script", { src: prefix + GEN.colorMode }));
  for (const d of deps.filter((x) => x.kind === "css")) {
    insertHead(el(doc, "link", { rel: "stylesheet", href: d.url, integrity: d.integrity, crossorigin: d.crossorigin }));
  }
  insertHead(el(doc, "link", { rel: "stylesheet", href: prefix + GEN.theme }));
  const tail = [];
  if (gen[GEN.animations]) tail.push(el(doc, "link", { rel: "stylesheet", href: prefix + GEN.animations }));
  if (resp.size && gen[GEN.responsive]) tail.push(el(doc, "link", { rel: "stylesheet", href: prefix + GEN.responsive }));
  for (const node of tail) { head.appendChild(doc.createTextNode("  ")); head.appendChild(node); head.appendChild(doc.createTextNode("\n")); }

  const body = doc.body;
  const usesScroll = body && elementsOf(body).some((e) => e.getAttribute("data-anim-trigger") === "scroll");
  if (target !== "design") {
    for (const d of deps.filter((x) => x.kind === "js")) {
      body.appendChild(doc.createTextNode("\n  "));
      body.appendChild(el(doc, "script", { src: d.url, integrity: d.integrity, crossorigin: d.crossorigin, defer: d.defer }));
    }
    if (usesScroll && gen[GEN.animate]) {
      body.appendChild(doc.createTextNode("\n  "));
      body.appendChild(el(doc, "script", { src: prefix + GEN.animate }));
    }
    if (elementsOf(body).some((e) => e.hasAttribute("data-youtube")) && gen[GEN.video]) {
      body.appendChild(doc.createTextNode("\n  "));
      body.appendChild(el(doc, "script", { src: prefix + GEN.video }));
    }
  }

  // Custom code: placeholders now, raw snippets after serialisation.
  const inject = { head: "", bodyStart: "", bodyEnd: "" };
  if (target !== "design" && injectEnabled) {
    const page = s.inject.pages[path] || {};
    for (const slot of ["head", "bodyStart", "bodyEnd"]) inject[slot] = [s.inject.project[slot], page[slot]].filter((x) => x && x.trim()).join("\n");
  }
  if (inject.head) { head.appendChild(placeholder(doc, "head")); head.appendChild(doc.createTextNode("\n")); }
  if (inject.bodyStart && body) body.insertBefore(placeholder(doc, "bodyStart"), body.firstChild);
  if (inject.bodyEnd && body) { body.appendChild(placeholder(doc, "bodyEnd")); body.appendChild(doc.createTextNode("\n")); }

  if (target === "design") sanitizeForDesign(doc);
  if (target === "run" || target === "design") rewriteRefs(doc, path, project, gen);

  let out = serializeDocument(doc);
  for (const slot of ["head", "bodyStart", "bodyEnd"]) {
    if (inject[slot]) out = out.replace(`<!--se-inject:${slot}-->`, () => `<!-- custom code: ${slot} -->\n${inject[slot]}\n<!-- /custom code -->`);
  }
  return { html: out, inject };
}

// --- design canvas ------------------------------------------------------------------------

const URL_ATTRS = ["src", "href", "poster", "action", "formaction", "data", "xlink:href"];

/** Remove everything that could run code or navigate from the design canvas document. */
export function sanitizeForDesign(doc) {
  for (const e of elementsOf(doc, true)) {
    const tag = tagOf(e);
    if (tag === "script" || tag === "base" || (tag === "meta" && /refresh/i.test(e.getAttribute("http-equiv") || ""))) { e.parentNode.removeChild(e); continue; }
    if (tag === "iframe") { e.setAttribute("data-se-src", e.getAttribute("src") || ""); e.removeAttribute("src"); e.removeAttribute("srcdoc"); }
    for (const a of [...e.attributes].map((x) => x.name)) {
      if (/^on/i.test(a)) e.removeAttribute(a);
      else if (URL_ATTRS.includes(a) && /^\s*javascript:/i.test(e.getAttribute(a) || "")) e.setAttribute(a, "#");
    }
  }
}

// --- preview reference rewriting ---------------------------------------------------------------

const SKIP_SCHEME = /^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i;

/** Map a reference found in `fromPath` to a preview token, or null to leave it unchanged. */
export function previewRef(ref, fromPath, project, gen) {
  const raw = String(ref || "").trim();
  if (!raw || SKIP_SCHEME.test(raw) || raw.startsWith("se-file:")) return null;
  const clean = raw.split("#")[0].split("?")[0];
  if (!clean) return null;
  let target;
  try { target = resolveRelative(fromPath, decodeURIComponent(clean)); } catch { target = null; }
  if (target === null) return "se-missing:outside";
  if (project.files[target] || (gen && gen[target] !== undefined)) return `se-file:${encodePathToken(target)}`;
  if (VENDORED_FILES.includes(target)) return target; // served from the editor's own vendor folder
  return `se-missing:${encodePathToken(target)}`;
}

export function rewriteCssUrls(css, fromPath, project, gen) {
  return String(css)
    .replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (all, q, ref) => {
      const t = previewRef(ref, fromPath, project, gen);
      return t ? `url("${t}")` : all;
    })
    .replace(/@import\s+(['"])([^'"]+)\1/gi, (all, q, ref) => {
      const t = previewRef(ref, fromPath, project, gen);
      return t ? `@import "${t}"` : all;
    });
}

function rewriteRefs(doc, path, project, gen) {
  for (const e of elementsOf(doc, true)) {
    const tag = tagOf(e);
    for (const a of ["src", "href", "poster", "data-se-src"]) {
      const v = e.getAttribute(a);
      if (v === null) continue;
      if (tag === "a" || tag === "area") {
        // Page links stay as they are; the agent turns clicks into page switches.
        const target = previewRef(v, path, project, gen);
        const linked = target && target.startsWith("se-file:") ? decodePathToken(target.slice(8)) : null;
        if (linked && isPagePath(linked)) e.setAttribute("data-se-page", linked);
        continue;
      }
      if (a === "data-se-src") continue;
      const t = previewRef(v, path, project, gen);
      if (t) e.setAttribute(a, t);
    }
    const srcset = e.getAttribute("srcset");
    if (srcset) {
      e.setAttribute("srcset", srcset.split(",").map((part) => {
        const [u, ...rest] = part.trim().split(/\s+/);
        const t = previewRef(u, path, project, gen);
        return [t || u, ...rest].join(" ");
      }).join(", "));
    }
    const style = e.getAttribute("style");
    if (style && /url\(/i.test(style)) e.setAttribute("style", rewriteCssUrls(style, path, project, gen));
    if (tag === "style") {
      for (const k of e.childNodes) if (k.nodeType === 3) k.data = rewriteCssUrls(k.data, path, project, gen);
    }
  }
}

/**
 * Files the preview needs, with CSS references rewritten to tokens:
 * { path: { mime, text } | { mime, data } }.
 */
export function previewFiles(project, gen) {
  const out = {};
  for (const [path, f] of Object.entries(project.files)) {
    if (isPagePath(path)) continue;
    const mime = mimeFor(path) || "application/octet-stream";
    if (typeof f.text === "string") out[path] = { mime, text: path.endsWith(".css") ? rewriteCssUrls(f.text, path, project, gen) : f.text };
    else out[path] = { mime: f.mime || mime, data: f.data };
  }
  for (const [path, text] of Object.entries(gen)) out[path] = { mime: mimeFor(path) || "text/plain", text: path.endsWith(".css") ? rewriteCssUrls(text, path, project, gen) : text };
  return out;
}

// --- export ------------------------------------------------------------------------------------

export function readmeText(project, { date = new Date() } = {}) {
  const deps = resolveDeps(project.settings.deps);
  const lines = [
    project.name,
    "=".repeat(Math.min(60, Math.max(3, project.name.length))),
    "",
    `Exported from Site editor on ${date.toISOString().slice(0, 10)}.`,
    "",
    "Pages:",
    ...listPages(project).map((p) => `  - ${p}`),
    "",
    "Libraries:",
  ];
  const bs = deps.find((d) => d.lib === "bootstrap");
  if (!deps.length) lines.push("  (none)");
  for (const d of deps) {
    const where = d.custom ? d.url : d.mode === "bundle" ? `bundled in ${d.vendored}` : `loaded from ${d.url} with Subresource Integrity`;
    lines.push(`  - ${d.name}${d.version ? ` ${d.version}` : ""}${d.license ? ` (${d.license} licence)` : ""}: ${where}`);
  }
  lines.push("");
  if (bs) {
    lines.push(`This site uses Bootstrap ${bs.version} (https://getbootstrap.com/), released under the MIT licence.`);
    lines.push("Copyright (c) 2011-2025 The Bootstrap Authors. See vendor/bootstrap/LICENSE when Bootstrap is bundled,");
    lines.push("or https://github.com/twbs/bootstrap/blob/main/LICENSE.");
  } else {
    lines.push("Bootstrap is not included in this export.");
  }
  lines.push("");
  lines.push("Files in css/generated/ and js/generated/ are produced from the editor's design variables,");
  lines.push("animations and per-breakpoint styles. Open index.html in a browser to view the site.");
  return `${lines.join("\n")}\n`;
}

/**
 * Every file of the export as [{ path, data }]. vendor: { path: Uint8Array } for bundled
 * vendored files (fetched by the UI from the editor's vendor folder).
 */
export function exportEntries(project, vendor = {}) {
  const analysis = analyzeProject(project);
  const gen = generatedFiles(project, analysis);
  const entries = [];
  const pages = listPages(project);
  for (const path of pages) entries.push({ path, data: buildPage(project, path, { target: "export", generated: gen, analysis }).html });
  for (const [path, f] of Object.entries(project.files)) {
    if (pages.includes(path)) continue;
    entries.push({ path, data: typeof f.text === "string" ? f.text : f.data });
  }
  for (const [path, text] of Object.entries(gen)) if (!project.files[path]) entries.push({ path, data: text });
  const bundled = bundledFiles(project.settings.deps);
  for (const path of bundled) {
    if (!vendor[path]) throw new Error(`Missing vendored file ${path}`);
    entries.push({ path, data: vendor[path] });
  }
  const libs = new Set(resolveDeps(project.settings.deps).filter((d) => d.mode === "bundle").map((d) => d.lib));
  for (const [lib, lic] of Object.entries(VENDOR_LICENSES)) {
    if (libs.has(lib)) {
      if (!vendor[lic]) throw new Error(`Missing licence file ${lic}`);
      entries.push({ path: lic, data: vendor[lic] });
    }
  }
  if (!project.files["README.txt"]) entries.push({ path: "README.txt", data: readmeText(project) });
  return entries;
}

/** Vendored files the export of this project needs (fetch these before exportEntries). */
export function vendorNeeds(project) {
  const files = bundledFiles(project.settings.deps);
  const libs = new Set(resolveDeps(project.settings.deps).filter((d) => d.mode === "bundle").map((d) => d.lib));
  for (const [lib, lic] of Object.entries(VENDOR_LICENSES)) if (libs.has(lib)) files.push(lic);
  return files;
}

export { ID_ATTR };
