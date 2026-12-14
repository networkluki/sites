// Page (title and meta tags with live previews, page custom code), Theme (design
// variables), Site (project defaults, dependencies, project custom code) and Check
// (accessibility checker) panels.

import { h, clear, icon, iconButton, nextId, select as selectEl, debounce } from "./dom.js";
import { applyMeta, emojiFaviconSVG, isSingleEmoji, LENGTH_HINTS, OG_TYPES, readMeta, ROBOTS, snippetPreview, TWITTER_CARDS, validateMeta, withDefaults, isHttpsUrl, isValidLang } from "../core/meta.js";
import { FONT_STACKS, THEME_COLORS, normalizeVars, BREAKPOINTS } from "../core/css-gen.js";
import { contrastRatio, contrastText, isHexColor } from "../core/contrast.js";
import { CATALOG, catalogEntry, resolveDeps, validateCustomDep } from "../core/deps.js";
import { INJECT_MAX, validateSnippet } from "../core/validate.js";
import { isImagePath } from "../core/paths.js";
import { checkDocument, contrastIssues } from "../core/a11y.js";
import { ID_ATTR, tagOf } from "../core/html.js";
import { describe } from "../core/model.js";
import { randomId } from "../core/project.js";

function fieldWrap(label, control, hint = null) {
  return h("div", { class: "field" }, h("label", { class: "field-label", for: control.id, text: label }), control, hint);
}

// --- Page: title, meta tags and previews -------------------------------------------------------------------

export class PagePanel {
  constructor(ctx) { this.ctx = ctx; }

  render(container) {
    const ctx = this.ctx;
    const app = ctx.app;
    if (!app.doc) { container.append(h("p", { class: "empty", text: "Open a page first." })); return; }
    const meta = readMeta(app.doc);
    const defaults = app.project.settings.defaults;
    const eff = withDefaults(meta, { ...defaults, favicon: defaults.favicon });
    const { errors, hints } = validateMeta(meta);
    container.append(h("h2", { class: "panel-title", text: `Page settings: ${app.page}` }));
    const set = (field, value, mergeKey = null) => {
      const next = { ...meta, [field]: value };
      const v = validateMeta(next);
      if (v.errors[field] && value) { app.toast(v.errors[field], { kind: "error" }); return false; }
      app.editDoc(`Page ${field}`, (doc) => { applyMeta(doc, { [field]: value }); return { keepSelection: true, select: [...app.selection], touched: [] }; }, { mergeKey: mergeKey || `meta:${field}`, touched: [] });
      return true;
    };
    const text = (field, label, { multiline = false, placeholder = "", type = "text" } = {}) => {
      const c = multiline ? h("textarea", { id: `meta-${field}`, rows: "3" }) : h("input", { type, id: `meta-${field}`, autocomplete: "off", spellcheck: field === "title" || field.endsWith("Description") || field === "description" ? "true" : "false" });
      c.value = meta[field] || "";
      if (multiline) c.style.setProperty("font-family", "var(--font)");
      c.placeholder = placeholder || (eff[field] && eff[field] !== meta[field] ? `${eff[field]} (project default)` : "");
      const hint = h("p", { class: `hint${errors[field] ? " error" : hints[field] && /good/.test(hints[field]) ? " good" : ""}`, id: `meta-${field}-hint`, text: errors[field] || hints[field] || (LENGTH_HINTS[field] ? `Aim for ${LENGTH_HINTS[field][0]}–${LENGTH_HINTS[field][1]} characters.` : "") });
      c.setAttribute("aria-describedby", hint.id);
      const update = () => {
        const val = c.value.trim();
        const v = validateMeta({ ...meta, [field]: val });
        hint.textContent = v.errors[field] || v.hints[field] || "";
        hint.className = `hint${v.errors[field] ? " error" : v.hints[field] && /good/.test(v.hints[field]) ? " good" : ""}`;
        if (v.errors[field] && val) { c.setAttribute("aria-invalid", "true"); return; }
        c.removeAttribute("aria-invalid");
        set(field, val);
        this.updatePreview(preview, { ...meta, [field]: val });
      };
      c.addEventListener(field === "title" || field === "description" ? "input" : "change", update);
      return fieldWrap(label, c, hint);
    };
    const choose = (field, label, options) => {
      const s = selectEl([["", "(project default)"], ...options.map((o) => [o, o])], meta[field] || "", { id: `meta-${field}` });
      s.addEventListener("change", () => set(field, s.value));
      return fieldWrap(label, s);
    };
    const preview = h("div", {});
    this.updatePreview(preview, meta);
    container.append(
      text("title", "Title (<title>)"),
      text("description", "Description", { multiline: true }),
      preview,
      h("details", { class: "section", open: true }, h("summary", {}, "Search engines"),
        text("canonical", "Canonical URL", { placeholder: "https://example.com/page.html", type: "url" }),
        choose("robots", "Robots", ROBOTS),
        text("lang", "Language (lang)", { placeholder: defaults.lang || "en" }),
        text("author", "Author", { placeholder: defaults.author ? `${defaults.author} (project default)` : "" })),
      h("details", { class: "section" }, h("summary", {}, "Social sharing (Open Graph and Twitter card)"),
        text("ogTitle", "og:title", { placeholder: meta.title }),
        text("ogDescription", "og:description", { multiline: true, placeholder: meta.description }),
        this.imagePicker(meta, set),
        text("ogUrl", "og:url", { placeholder: "https://example.com/", type: "url" }),
        choose("ogType", "og:type", OG_TYPES),
        choose("twitterCard", "twitter:card", TWITTER_CARDS)),
      h("details", { class: "section" }, h("summary", {}, "Browser"),
        this.themeColor(meta, set),
        this.favicon(meta, set),
        text("viewport", "Viewport", { placeholder: "width=device-width, initial-scale=1" })),
      new InjectEditor(ctx, "page").render());
  }

  updatePreview(box, meta) {
    const app = this.ctx.app;
    clear(box);
    const s = snippetPreview(withDefaults(meta, app.project.settings.defaults));
    const og = withDefaults(meta, app.project.settings.defaults);
    const img = h("div", { class: "sc-img" });
    const src = og.ogImage;
    if (src && app.project.files[src]?.data) {
      const f = app.project.files[src];
      const url = URL.createObjectURL(new Blob([f.data], { type: f.mime }));
      const im = h("img", { src: url, alt: "" });
      im.addEventListener("load", () => setTimeout(() => URL.revokeObjectURL(url), 1000));
      img.append(im);
    } else if (src && app.project.files[src]?.text && src.endsWith(".svg")) {
      const url = URL.createObjectURL(new Blob([app.project.files[src].text], { type: "image/svg+xml" }));
      img.append(h("img", { src: url, alt: "" }));
    } else {
      img.textContent = src ? `Image: ${src}` : "No share image (og:image)";
    }
    let domain = "example.com";
    try { if (og.ogUrl || og.canonical) domain = new URL(og.ogUrl || og.canonical).hostname; } catch { /* keep */ }
    box.append(h("p", { class: "field-label", text: "Search result preview" }),
      h("div", { class: "serp", "aria-label": "Search result preview" }, h("div", { class: "serp-url", text: s.url }), h("div", { class: "serp-title", text: s.title }), h("div", { class: "serp-desc", text: s.description })),
      h("p", { class: "field-label", text: "Social card preview" }),
      h("div", { class: "social-card", "aria-label": "Social card preview" }, img, h("div", { class: "sc-body" }, h("div", { class: "sc-domain", text: domain }), h("strong", { text: og.ogTitle || og.title || "Untitled" }), h("p", { class: "hint", text: og.ogDescription || "" }))),
      h("p", { class: "hint", text: "Approximate previews; search engines and social sites choose their own layout and may shorten text." }));
  }

  imagePicker(meta, set) {
    const app = this.ctx.app;
    const images = Object.keys(app.project.files).filter(isImagePath);
    const s = selectEl([["", "(none)"], ...images.map((p) => [p, p]), ...(meta.ogImage && !images.includes(meta.ogImage) ? [[meta.ogImage, meta.ogImage]] : [])], meta.ogImage || "", { id: "meta-ogImage" });
    s.addEventListener("change", () => set("ogImage", s.value));
    const url = h("input", { type: "url", id: "meta-ogImage-url", placeholder: "or https://… address", autocomplete: "off" });
    url.addEventListener("change", () => { if (url.value.trim() && !isHttpsUrl(url.value.trim())) { app.toast("Use a full https:// address.", { kind: "error" }); return; } set("ogImage", url.value.trim()); });
    return h("div", { class: "field" }, h("label", { class: "field-label", for: "meta-ogImage", text: "og:image" }), s, h("label", { class: "visually-hidden", for: "meta-ogImage-url", text: "og:image web address" }), url);
  }

  themeColor(meta, set) {
    const c = h("input", { type: "color", id: "meta-themeColor-picker", value: isHexColor(meta.themeColor) && meta.themeColor.length === 7 ? meta.themeColor : "#ffffff", "aria-label": "theme-color picker" });
    const t = h("input", { type: "text", id: "meta-themeColor", value: meta.themeColor || "", placeholder: "#0d6efd", autocomplete: "off" });
    c.addEventListener("change", () => { t.value = c.value; set("themeColor", c.value); });
    t.addEventListener("change", () => set("themeColor", t.value.trim()));
    return h("div", { class: "field" }, h("label", { class: "field-label", for: "meta-themeColor", text: "theme-color" }), h("div", { class: "row" }, c, h("div", { class: "grow" }, t)));
  }

  favicon(meta, set) {
    const app = this.ctx.app;
    const images = Object.keys(app.project.files).filter(isImagePath);
    const s = selectEl([["", "(project default)"], ...images.map((p) => [p, p])], images.includes(meta.favicon) ? meta.favicon : "", { id: "meta-favicon" });
    s.addEventListener("change", () => set("favicon", s.value));
    const emoji = h("input", { type: "text", id: "meta-favicon-emoji", maxlength: "8", placeholder: "🚀", autocomplete: "off" });
    const useEmoji = h("button", { type: "button", class: "btn small", onclick: () => {
      if (!isSingleEmoji(emoji.value)) { app.toast("Type one emoji.", { kind: "error" }); return; }
      app.editFiles("Emoji favicon", [{ path: "favicon.svg", after: emojiFaviconSVG(emoji.value) }]);
      set("favicon", "favicon.svg");
    } }, "Use emoji");
    return h("div", { class: "field" }, h("label", { class: "field-label", for: "meta-favicon", text: "Favicon" }), s,
      h("div", { class: "row" }, h("label", { class: "visually-hidden", for: "meta-favicon-emoji", text: "Emoji for the favicon" }), emoji, useEmoji),
      h("p", { class: "hint", text: "Upload a PNG or SVG in Files, or turn an emoji into favicon.svg." }));
  }
}

// --- custom code injection (project or page) --------------------------------------------------------------------

const injectStatus = new Map();

export class InjectEditor {
  constructor(ctx, level) { this.ctx = ctx; this.level = level; }

  render() {
    const ctx = this.ctx;
    const app = ctx.app;
    const inject = app.project.settings.inject;
    const store = this.level === "project" ? inject.project : inject.pages[app.page] || { head: "", bodyStart: "", bodyEnd: "" };
    const box = h("details", { class: "section", open: this.level === "project" || Boolean(store.head || store.bodyStart || store.bodyEnd) || null },
      h("summary", {}, this.level === "project" ? "Custom code (every page)" : "Custom code (this page only)"));
    box.append(h("div", { class: "warning-box" },
      h("p", { text: "Custom code runs in visitors' browsers. Only paste code you trust. In the editor it runs only inside the sandboxed preview, never in the editor itself." })));
    if (this.level === "project") {
      const toggle = h("input", { type: "checkbox", id: "inject-preview", checked: inject.preview || null });
      toggle.addEventListener("change", () => app.editSettings(toggle.checked ? "Run custom code in the preview" : "Turn off custom code in the preview", (s) => { s.inject.preview = toggle.checked; }));
      box.append(h("label", { class: "check" }, toggle, h("span", { text: "Run custom code in the live preview" })));
    }
    for (const [slot, label] of [["head", "In <head>"], ["bodyStart", "At the start of <body>"], ["bodyEnd", "At the end of <body>"]]) {
      const id = `inject-${this.level}-${slot}`;
      const ta = h("textarea", { id, rows: "4", spellcheck: "false", maxlength: String(INJECT_MAX), placeholder: slot === "head" ? '<meta name="…" content="…">' : '<script src="https://…"></script>' });
      ta.value = store[slot] || "";
      const last = injectStatus.get(id);
      const hint = h("p", { class: `hint${last ? ` ${last.kind}` : ""}`, id: `${id}-hint`, role: "status", text: last ? last.text : "" });
      if (last && last.draft !== undefined) ta.value = last.draft;
      ta.setAttribute("aria-describedby", hint.id);
      const save = h("button", { type: "button", class: "btn small", onclick: () => {
        const r = validateSnippet(ta.value, slot);
        if (!r.ok) {
          hint.textContent = r.errors.join(" ");
          hint.className = "hint error";
          ta.setAttribute("aria-invalid", "true");
          injectStatus.set(id, { kind: "error", text: hint.textContent, draft: ta.value });
          return;
        }
        ta.removeAttribute("aria-invalid");
        hint.textContent = `Saved (${ta.value.length.toLocaleString("en")} of ${INJECT_MAX.toLocaleString("en")} characters).`;
        hint.className = "hint good";
        injectStatus.set(id, { kind: "good", text: hint.textContent });
        app.editSettings(`Custom code (${slot})`, (s) => {
          if (this.level === "project") s.inject.project[slot] = ta.value;
          else s.inject.pages[app.page] = { ...(s.inject.pages[app.page] || { head: "", bodyStart: "", bodyEnd: "" }), [slot]: ta.value };
        });
      } }, "Apply");
      box.append(h("div", { class: "field" }, h("label", { class: "field-label", for: id, text: label }), ta, h("div", { class: "row" }, save), hint));
    }
    return box;
  }
}

// --- Theme: design variables ---------------------------------------------------------------------------------------

export class ThemePanel {
  constructor(ctx) { this.ctx = ctx; }

  render(container) {
    const ctx = this.ctx;
    const app = ctx.app;
    if (!app.project) return;
    const v = normalizeVars(app.project.settings.vars);
    const edit = (label, fn, key) => app.editSettings(label, (s) => { const nv = normalizeVars(s.vars); fn(nv); s.vars = normalizeVars(nv); }, { mergeKey: key });
    const colorRow = (label, value, onSet, key) => {
      const id = nextId("var");
      const picker = h("input", { type: "color", value, "aria-label": `${label} colour picker` });
      const text = h("input", { type: "text", id, value, autocomplete: "off", spellcheck: "false" });
      picker.addEventListener("input", () => { text.value = picker.value; onSet(picker.value); });
      text.addEventListener("change", () => { if (isHexColor(text.value.trim())) onSet(text.value.trim()); else ctx.app.toast("Use a hex colour such as #3b5bdb.", { kind: "error" }); });
      return h("div", { class: "var-row" }, h("label", { for: id, text: label }), picker, text);
    };
    const colors = h("details", { class: "section", open: true }, h("summary", {}, "Colours"));
    for (const name of THEME_COLORS) {
      colors.append(colorRow(name[0].toUpperCase() + name.slice(1), v.colors[name], (c) => edit(`Colour ${name}`, (nv) => { nv.colors[name] = c; }, `vars:${name}`), `vars:${name}`));
    }
    const p = v.colors.primary;
    const ratio = contrastRatio(p, v.light.bodyBg);
    colors.append(h("p", { class: `hint${ratio >= 4.5 ? " good" : " error"}`, text: `Primary on the page background: ${ratio.toFixed(2)}:1 (${ratio >= 4.5 ? "meets" : "below"} WCAG AA 4.5:1 for links). Buttons use ${contrastText(p) === "#ffffff" ? "white" : "black"} text automatically.` }));
    const modes = h("details", { class: "section" }, h("summary", {}, "Page background and text (light and dark)"),
      colorRow("Light background", v.light.bodyBg, (c) => edit("Light background", (nv) => { nv.light.bodyBg = c; }, "vars:lbg")),
      colorRow("Light text", v.light.bodyColor, (c) => edit("Light text", (nv) => { nv.light.bodyColor = c; }, "vars:lfg")),
      colorRow("Dark background", v.dark.bodyBg, (c) => edit("Dark background", (nv) => { nv.dark.bodyBg = c; }, "vars:dbg")),
      colorRow("Dark text", v.dark.bodyColor, (c) => edit("Dark text", (nv) => { nv.dark.bodyColor = c; }, "vars:dfg")));
    const theme = selectEl([["light", "Light"], ["dark", "Dark (data-bs-theme=\"dark\")"], ["auto", "Follow the visitor's system"]], v.theme, { id: "var-theme" });
    theme.addEventListener("change", () => edit("Colour mode", (nv) => { nv.theme = theme.value; }));
    modes.append(fieldWrap("Colour mode of the site", theme, h("p", { class: "hint", text: "Uses Bootstrap's data-bs-theme attribute. Follow the system adds a tiny script to the export." })));

    const fonts = h("details", { class: "section", open: true }, h("summary", {}, "Fonts (system font stacks)"));
    for (const [key, label] of [["body", "Body text"], ["heading", "Headings"], ["mono", "Code"]]) {
      const s = selectEl(Object.entries(FONT_STACKS).map(([k, f]) => [k, f.label]), v.fonts[key], { id: `var-font-${key}` });
      s.addEventListener("change", () => edit(`Font: ${label}`, (nv) => { nv.fonts[key] = s.value; }));
      const sample = h("p", { class: "hint", text: "The quick brown fox jumps over the lazy dog." });
      sample.style.setProperty("font-family", FONT_STACKS[v.fonts[key]].stack);
      sample.style.setProperty("font-size", "1.05rem");
      fonts.append(fieldWrap(label, s, sample));
    }
    const sizes = h("div", { class: "grid2" });
    for (const [key, label, ph] of [["fontSize", "Base size", "1rem"], ["lineHeight", "Line height", "1.5"]]) {
      const i = h("input", { type: "text", id: `var-${key}`, value: v[key], placeholder: ph, autocomplete: "off" });
      i.addEventListener("change", () => edit(label, (nv) => { nv[key] = i.value.trim(); }));
      sizes.append(fieldWrap(label, i));
    }
    const hw = selectEl(["300", "400", "500", "600", "700", "800"].map((w) => [w, w]), v.headingWeight, { id: "var-hw" });
    hw.addEventListener("change", () => edit("Heading weight", (nv) => { nv.headingWeight = hw.value; }));
    fonts.append(sizes, fieldWrap("Heading weight", hw), h("p", { class: "hint", text: "Only fonts already installed on visitors' devices; nothing is downloaded from a font service." }));

    const spacing = h("details", { class: "section" }, h("summary", {}, "Spacing scale"));
    const sg = h("div", { class: "grid3" });
    v.spacing.forEach((s, i) => {
      const inp = h("input", { type: "text", id: `var-space-${i}`, value: s, autocomplete: "off" });
      inp.addEventListener("change", () => edit("Spacing scale", (nv) => { nv.spacing[i] = inp.value.trim(); }));
      sg.append(fieldWrap(`Step ${i}`, inp));
    });
    spacing.append(sg, h("p", { class: "hint", text: "Used by the spacing editor and snapping, and exported as --se-space-0 … --se-space-5." }));

    const shape = h("details", { class: "section" }, h("summary", {}, "Corners and shadows"));
    const rg = h("div", { class: "grid2" });
    for (const [key, label] of [["sm", "Small radius"], ["base", "Radius"], ["lg", "Large radius"], ["pill", "Pill radius"]]) {
      const i = h("input", { type: "text", id: `var-radius-${key}`, value: v.radius[key], autocomplete: "off" });
      i.addEventListener("change", () => edit(label, (nv) => { nv.radius[key] = i.value.trim(); }));
      rg.append(fieldWrap(label, i));
    }
    shape.append(rg);
    for (const [key, label] of [["sm", "Small shadow"], ["base", "Shadow"], ["lg", "Large shadow"]]) {
      const i = h("input", { type: "text", id: `var-shadow-${key}`, value: v.shadow[key], autocomplete: "off", spellcheck: "false" });
      i.addEventListener("change", () => edit(label, (nv) => { nv.shadow[key] = i.value.trim(); }));
      shape.append(fieldWrap(label, i));
    }
    container.append(h("p", { class: "hint", text: "Design variables become CSS custom properties mapped onto Bootstrap's own variables (--bs-primary, --bs-body-font-family, --bs-border-radius …), so buttons, links and utilities follow them." }),
      colors, modes, fonts, spacing, shape,
      h("p", { class: "hint", text: `Bootstrap breakpoints: ${Object.entries(BREAKPOINTS).map(([k, w]) => `${k} ${w}px`).join(", ")}.` }));
  }
}

// --- Site: defaults, dependencies, project custom code -------------------------------------------------------------

export class SitePanel {
  constructor(ctx) { this.ctx = ctx; }

  render(container) {
    const ctx = this.ctx;
    const app = ctx.app;
    if (!app.project) return;
    const name = h("input", { type: "text", id: "site-name", value: app.project.name, maxlength: "80", autocomplete: "off" });
    name.addEventListener("change", () => { const n = name.value.trim(); if (!n) return; app.project.name = n; app.emit("project-renamed"); app.afterChange(); });
    container.append(fieldWrap("Project name", name));
    container.append(this.defaults(), this.dependencies(), new InjectEditor(ctx, "project").render(),
      h("div", { class: "section" }, h("button", { type: "button", class: "btn primary", onclick: () => ctx.exporter.exportZip() }, icon("download"), h("span", { text: "Download the site as a zip" }))));
  }

  defaults() {
    const app = this.ctx.app;
    const d = app.project.settings.defaults;
    const box = h("details", { class: "section" }, h("summary", {}, "Defaults for every page"));
    const edit = (key, value, label) => app.editSettings(label, (s) => { s.defaults[key] = value; });
    const text = (key, label, validate) => {
      const i = h("input", { type: "text", id: `def-${key}`, value: d[key] || "", autocomplete: "off" });
      i.addEventListener("change", () => {
        const v = i.value.trim();
        const err = validate ? validate(v) : "";
        if (err) { app.toast(err, { kind: "error" }); return; }
        edit(key, v, `Default ${key}`);
      });
      return fieldWrap(label, i);
    };
    const robots = selectEl(ROBOTS.map((r) => [r, r]), d.robots, { id: "def-robots" });
    robots.addEventListener("change", () => edit("robots", robots.value, "Default robots"));
    const card = selectEl(TWITTER_CARDS.map((r) => [r, r]), d.twitterCard, { id: "def-card" });
    card.addEventListener("change", () => edit("twitterCard", card.value, "Default Twitter card"));
    const images = Object.keys(app.project.files).filter(isImagePath);
    const og = selectEl([["", "(none)"], ...images.map((p) => [p, p])], d.ogImage, { id: "def-og" });
    og.addEventListener("change", () => edit("ogImage", og.value, "Default share image"));
    const fav = selectEl([["", "(none)"], ...images.map((p) => [p, p])], images.includes(d.favicon) ? d.favicon : "", { id: "def-fav" });
    fav.addEventListener("change", () => edit("favicon", fav.value, "Default favicon"));
    const emoji = h("input", { type: "text", id: "def-emoji", maxlength: "8", placeholder: "⭐", value: d.favicon.startsWith("emoji:") ? d.favicon.slice(6) : "", autocomplete: "off" });
    emoji.addEventListener("change", () => {
      if (!emoji.value.trim()) { edit("favicon", "", "Default favicon"); return; }
      if (!isSingleEmoji(emoji.value)) { app.toast("Type one emoji.", { kind: "error" }); return; }
      edit("favicon", `emoji:${emoji.value.trim()}`, "Emoji favicon");
    });
    box.append(
      text("lang", "Language", (v) => (v && !isValidLang(v) ? "Use a language tag such as en or sv." : "")),
      text("author", "Author"),
      text("themeColor", "theme-color", (v) => (v && !isHexColor(v) ? "Use a hex colour." : "")),
      fieldWrap("Robots", robots), fieldWrap("Twitter card", card), fieldWrap("Share image (og:image)", og),
      fieldWrap("Favicon image", fav), fieldWrap("…or an emoji favicon", emoji),
      h("p", { class: "hint", text: "Pages use these unless they set their own value in Page settings." }));
    return box;
  }

  dependencies() {
    const ctx = this.ctx;
    const app = ctx.app;
    const deps = resolveDeps(app.project.settings.deps);
    const box = h("details", { class: "section", open: true }, h("summary", {}, "Libraries (dependencies)"));
    const list = h("ul", { class: "list", "aria-label": "Libraries in this project" });
    for (const d of deps) {
      const mode = d.custom ? null : selectEl([["cdn", "CDN with integrity"], ...(d.vendored ? [["bundle", "Bundle in the zip"]] : [])], d.mode, { "aria-label": `How to include ${d.name}`, id: nextId("dep") });
      if (mode) mode.addEventListener("change", () => app.editSettings(`${d.name}: ${mode.value}`, (s) => { s.deps = s.deps.map((x) => (x.id === d.id ? { ...x, mode: mode.value } : x)); }));
      list.append(h("li", { class: "list-row", "data-dep": d.id },
        h("span", { class: "name" }, h("strong", { text: d.name }), " ", h("span", { class: "meta", text: d.version || "custom" }), h("br"), h("small", { class: "meta", text: d.integrity ? `${d.integrity.slice(0, 20)}…` : "no SRI hash" })),
        mode,
        iconButton("trash", `Remove ${d.name}`, () => app.editSettings(`Remove ${d.name}`, (s) => { s.deps = s.deps.filter((x) => x.id !== d.id); }), { class: "small danger" })));
    }
    if (!deps.length) list.append(h("li", { class: "empty", text: "No libraries. Bootstrap's styles will not apply until you add it." }));
    const available = CATALOG.filter((c) => !deps.some((d) => d.id === c.id));
    const pick = selectEl([["", "Choose a library…"], ...available.map((c) => [c.id, `${c.name} ${c.version}`])], "", { id: "dep-add" });
    const add = h("button", { type: "button", class: "btn small", onclick: () => {
      const c = catalogEntry(pick.value);
      if (!c) return;
      app.editSettings(`Add ${c.name}`, (s) => { s.deps = [...s.deps, { id: c.id, mode: c.vendored ? "bundle" : "cdn" }]; });
    } }, "Add");
    // Custom library form.
    const f = { name: h("input", { type: "text", id: "cdep-name", autocomplete: "off" }), url: h("input", { type: "url", id: "cdep-url", placeholder: "https://cdn.example.com/lib.min.js", autocomplete: "off" }), integrity: h("input", { type: "text", id: "cdep-sri", placeholder: "sha384-…", autocomplete: "off", spellcheck: "false" }) };
    const kind = selectEl([["", "Detect from the address"], ["css", "Stylesheet"], ["js", "Script"]], "", { id: "cdep-kind" });
    const cors = selectEl([["anonymous", "anonymous"], ["use-credentials", "use-credentials"], ["", "(no crossorigin)"]], "anonymous", { id: "cdep-cors" });
    const err = h("p", { class: "hint", role: "status" });
    const addCustom = h("button", { type: "button", class: "btn small", onclick: () => {
      const r = validateCustomDep({ name: f.name.value, url: f.url.value, integrity: f.integrity.value, crossorigin: cors.value, kind: kind.value });
      if (!r.ok) { err.textContent = Object.values(r.errors).join(" "); err.className = "hint error"; return; }
      app.editSettings(`Add ${r.value.name}`, (s) => { s.deps = [...s.deps, { ...r.value, id: `custom-${randomId("c").slice(2, 12)}`, mode: "cdn" }]; });
    } }, "Add custom library");
    box.append(list, h("div", { class: "row" }, h("label", { class: "visually-hidden", for: "dep-add", text: "Library from the catalogue" }), h("div", { class: "grow" }, pick), add),
      h("p", { class: "hint", text: "Each catalogue entry pins a version, a cdn.jsdelivr.net address and a sha384 integrity hash. The preview uses the bundled copy when one exists." }),
      h("details", {}, h("summary", { class: "field-label" }, "Custom library"),
        fieldWrap("Name", f.name), fieldWrap("Address (https only)", f.url), fieldWrap("Type", kind),
        fieldWrap("Integrity (optional SRI)", f.integrity), fieldWrap("crossorigin", cors), addCustom, err));
    return box;
  }
}

// --- Check: accessibility -------------------------------------------------------------------------------------------

export class CheckPanel {
  constructor(ctx) {
    this.ctx = ctx;
    this.results = null;
    this.running = false;
    this.rerun = debounce(() => { if (ctx.shell.right.current === "check") this.run(); }, 800);
    ctx.app.on("doc", () => this.rerun());
    ctx.app.on("page", () => { this.results = null; this.rerun(); });
  }

  render(container) {
    const app = this.ctx.app;
    if (!app.doc) { container.append(h("p", { class: "empty", text: "Open a page first." })); return; }
    container.append(h("div", { class: "row section" }, h("button", { type: "button", class: "btn primary", onclick: () => this.run() }, icon("accessibility"), h("span", { text: "Check this page" })),
      h("span", { class: "hint", role: "status", text: this.running ? "Checking…" : this.results ? `${this.results.length} issue${this.results.length === 1 ? "" : "s"} found` : "" })));
    if (!this.results) { if (!this.running) this.run(); return; }
    if (!this.results.length) { container.append(h("p", { class: "hint good", text: "No problems found by the automatic checks. Also test with a keyboard and a screen reader." })); return; }
    const list = h("ul", { class: "list", "aria-label": "Accessibility issues" });
    for (const r of this.results) {
      const el = r.id ? app.el(r.id) : null;
      list.append(h("li", { class: "issue", "data-rule": r.rule }, h("span", { class: `sev ${r.severity}`, text: r.severity }),
        h("p", {}, r.message, el ? h("br") : null, el ? h("small", { class: "meta", text: describe(el) }) : null),
        el ? h("button", { type: "button", class: "btn small", onclick: () => { app.select(r.id); this.ctx.canvas.frame?.send({ type: "scrollTo", id: r.id }); if (this.ctx.app.mode !== "design") this.ctx.shell.setMode("design"); } }, "Show") : null));
    }
    container.append(list);
  }

  async run() {
    const ctx = this.ctx;
    const app = ctx.app;
    if (!app.doc || this.running) return;
    this.running = true;
    let issues = checkDocument(app.doc);
    try {
      const res = await ctx.canvas.frame.request("contrast", {}, 3000);
      issues = issues.concat(contrastIssues(res.samples));
    } catch { /* the canvas may not be ready; static checks still apply */ }
    const order = { error: 0, warning: 1 };
    issues.sort((a, b) => order[a.severity] - order[b.severity]);
    this.results = issues;
    this.running = false;
    if (ctx.shell.right.current === "check") ctx.shell.refresh("right");
  }
}

export { tagOf, ID_ATTR };
