// Right panels for the selected element(s): Element (inspector), Style (CSS visual editor and
// Bootstrap utility pickers), Layout (flexbox, grid, spacing, align/distribute) and Motion.

import { h, clear, icon, iconButton, nextId, select as selectEl } from "./dom.js";
import { ID_ATTR, elementChildren, tagOf } from "../core/html.js";
import { classesOf, describe, isSafeStyleValue, parseStyle, replaceClassFamily, retagChoices, retagElement, serializeStyle, setAttr, setClasses, setStyles, setText, isValidClass } from "../core/model.js";
import { retagOptions } from "../core/rules.js";
import { BOOTSTRAP_CLASSES, classBreakpoint } from "../core/completions.js";
import { BREAKPOINTS, BREAKPOINT_NAMES, EASINGS, FLEX_OPTIONS, FONT_STACKS, HOVER_EFFECTS, PRESET_KEYFRAMES, animationVars, areasValue, boxStyles, cleanDeclarations, flexChildStyles, flexStyles, gridItemStyles, gridStyles, readBox, readFlex, snapToScale, trackList, validateKeyframes, isBoxValue } from "../core/css-gen.js";
import { GLOBAL_ATTR, pagesUsing } from "../core/globals.js";
import { textFiles } from "../core/project.js";
import { isImagePath } from "../core/paths.js";
import { alignRects, distributeRects } from "../core/snap.js";

// --- shared helpers -----------------------------------------------------------------------------------

function noSelection(container, ctx) {
  container.append(h("p", { class: "empty", text: ctx.app.doc ? "Select an element on the canvas or in Layers." : "Open a project first." }));
}

export function scopeOf(ctx) {
  return ctx.styleScope || "base";
}

/** Declarations of an element in a scope: inline style ("base") or data-bp-<bp>. */
export function readDecls(el, scope) {
  const text = scope === "base" ? el.getAttribute("style") : el.getAttribute(`data-bp-${scope}`);
  return Object.fromEntries(parseStyle(text).map((d) => [d.prop, d.value]));
}

export function writeDecls(ctx, props, label, mergeKey = null, ids = ctx.app.selection) {
  const scope = scopeOf(ctx);
  for (const v of Object.values(props)) if (v && !isSafeStyleValue(String(v))) { ctx.app.toast(`“${v}” is not an allowed CSS value.`, { kind: "error" }); return; }
  ctx.app.editDoc(label, (doc) => {
    for (const id of ids) {
      if (scope === "base") { setStyles(doc, id, props); continue; }
      const el = doc.querySelector(`[${ID_ATTR}="${id}"]`);
      const list = parseStyle(el.getAttribute(`data-bp-${scope}`));
      for (const [p, v] of Object.entries(props)) {
        const i = list.findIndex((d) => d.prop === p);
        if (!v) { if (i >= 0) list.splice(i, 1); continue; }
        if (i >= 0) list[i].value = String(v); else list.push({ prop: p, value: String(v), important: false });
      }
      const text = list.length ? cleanDeclarations(serializeStyle(list)) : null;
      setAttr(doc, id, `data-bp-${scope}`, text);
    }
    return { select: [...ids], keepSelection: true };
  }, { mergeKey });
}

function scopePicker(ctx, rerender) {
  const sel = selectEl([["base", "All sizes (inline style)"], ...BREAKPOINT_NAMES.map((bp) => [bp, `${bp.toUpperCase()} and up (≥ ${BREAKPOINTS[bp]}px)`])], scopeOf(ctx), { id: nextId("scope") });
  sel.addEventListener("change", () => { ctx.styleScope = sel.value; rerender(); });
  const canvasBp = ctx.canvas.breakpoint;
  return h("div", { class: "field" },
    h("label", { class: "field-label", for: sel.id, text: "Apply styles to" }), sel,
    h("p", { class: "hint", text: `The canvas is ${ctx.canvas.size.w}px wide (${canvasBp}). Breakpoint styles are exported as a media query.` }));
}

/** A text input bound to one CSS property. */
function propInput(ctx, els, prop, { label, placeholder = "", list = null, type = "text", width = null } = {}) {
  const scope = scopeOf(ctx);
  const values = els.map((e) => readDecls(e, scope)[prop] || "");
  const same = values.every((v) => v === values[0]);
  const input = h("input", { type, id: nextId(`p-${prop}`), placeholder: same ? placeholder : "(mixed)", value: same ? values[0] : "", list, autocomplete: "off", spellcheck: "false" });
  if (width) input.style.setProperty("inline-size", width);
  const commit = () => {
    const v = input.value.trim();
    if (v && !isSafeStyleValue(v)) { input.setAttribute("aria-invalid", "true"); return; }
    input.removeAttribute("aria-invalid");
    writeDecls(ctx, { [prop]: v }, `Style: ${prop}`, `style:${prop}:${els.map((e) => e.getAttribute(ID_ATTR)).join(",")}`);
  };
  input.addEventListener("change", commit);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } });
  return h("div", { class: "field" }, h("label", { class: "field-label", for: input.id, text: label || prop }), input);
}

function propSelect(ctx, els, prop, options, label) {
  const scope = scopeOf(ctx);
  const values = els.map((e) => readDecls(e, scope)[prop] || "");
  const same = values.every((v) => v === values[0]);
  const sel = selectEl([["", same ? "(not set)" : "(mixed)"], ...options], same ? values[0] : "", { id: nextId(`s-${prop}`) });
  sel.addEventListener("change", () => writeDecls(ctx, { [prop]: sel.value }, `Style: ${prop}`));
  return h("div", { class: "field" }, h("label", { class: "field-label", for: sel.id, text: label || prop }), sel);
}

function propColor(ctx, els, prop, label) {
  const scope = scopeOf(ctx);
  const value = readDecls(els[0], scope)[prop] || "";
  const hex = /^#[0-9a-f]{6}$/i.test(value) ? value : "#000000";
  const color = h("input", { type: "color", value: hex, "aria-label": `${label} colour picker` });
  const text = h("input", { type: "text", id: nextId(`c-${prop}`), value, placeholder: "e.g. #1f2937 or var(--bs-primary)", spellcheck: "false" });
  color.addEventListener("input", () => { text.value = color.value; writeDecls(ctx, { [prop]: color.value }, `Style: ${prop}`, `color:${prop}`); });
  text.addEventListener("change", () => writeDecls(ctx, { [prop]: text.value.trim() }, `Style: ${prop}`));
  const themes = h("div", { class: "chips", role: "group", "aria-label": `${label}: theme colours` });
  for (const c of ["primary", "secondary", "success", "danger", "warning", "info", "light", "dark", "body-bg", "body-color"]) {
    const sw = h("button", { type: "button", class: "chip", title: `var(--bs-${c})`, "aria-label": `Use theme colour ${c}`, onclick: () => writeDecls(ctx, { [prop]: `var(--bs-${c})` }, `Style: ${prop}`) }, h("span", { class: "swatch", "aria-hidden": "true" }), h("span", { text: c }));
    sw.firstChild.style.setProperty("background", ctx.app.project.settings.vars.colors[c] || (c === "body-bg" ? ctx.app.project.settings.vars.light.bodyBg : ctx.app.project.settings.vars.light.bodyColor));
    themes.append(sw);
  }
  return h("div", { class: "field" }, h("label", { class: "field-label", for: text.id, text: label }), h("div", { class: "row" }, color, h("div", { class: "grow" }, text)), themes);
}

function seg(label, options, value, onPick) {
  const group = h("div", { class: "seg", role: "group", "aria-label": label });
  for (const [v, text, ic] of options) {
    group.append(h("button", { type: "button", "aria-pressed": String(v === value), title: text, "aria-label": text, onclick: () => onPick(v === value ? "" : v) }, ic ? icon(ic) : text));
  }
  return h("div", { class: "field" }, h("span", { class: "field-label", text: label }), group);
}

// --- Element inspector ---------------------------------------------------------------------------------

export class ElementPanel {
  constructor(ctx) { this.ctx = ctx; }

  render(container) {
    const ctx = this.ctx;
    const els = ctx.app.selectedEls();
    if (!els.length) { noSelection(container, ctx); return; }
    if (els.length > 1) { this.renderMulti(container, els); return; }
    const el = els[0];
    const id = el.getAttribute(ID_ATTR);
    const tag = tagOf(el);
    const app = ctx.app;
    container.append(h("h2", { class: "panel-title" }, h("code", { text: `<${tag}>` }), " ", h("span", { class: "hint", text: describe(el).slice(tag.length) })));

    const gid = el.getAttribute(GLOBAL_ATTR) || (() => { for (let p = el.parentNode; p && p.getAttribute; p = p.parentNode) if (p.getAttribute(GLOBAL_ATTR)) return p.getAttribute(GLOBAL_ATTR); return null; })();
    if (gid) {
      const g = app.project.settings.globals[gid];
      const n = pagesUsing(textFiles(app.project), gid).length;
      container.append(h("div", { class: "warning-box section" },
        h("p", { text: `Part of the global component “${g?.name || gid}”, used on ${n} page${n === 1 ? "" : "s"}. Changes here update every copy.` }),
        el.getAttribute(GLOBAL_ATTR) ? h("button", { type: "button", class: "btn small", onclick: () => ctx.actions.detachGlobal() }, "Detach this copy") : null));
    }

    // Element type
    if (tag !== "body") {
      const opts = retagChoices(el);
      if (opts.length) {
        const sel = selectEl([[tag, `<${tag}> (current)`], ...opts.map((t) => [t, `<${t}>`])], tag, { id: "insp-tag" });
        sel.addEventListener("change", () => app.editDoc(`Change <${tag}> to <${sel.value}>`, (doc) => { retagElement(doc, id, sel.value); return { select: [id] }; }));
        container.append(h("div", { class: "field" }, h("label", { class: "field-label", for: "insp-tag", text: "Element type" }), sel,
          h("p", { class: "hint", text: "Change between headings, paragraphs and quotes, or between div, section, article, header, footer, nav, main and aside." })));
      }
    }

    // id
    const idInput = h("input", { type: "text", id: "insp-id", value: el.getAttribute("id") || "", spellcheck: "false", autocomplete: "off" });
    const idHint = h("p", { class: "hint", id: "insp-id-hint" });
    idInput.setAttribute("aria-describedby", "insp-id-hint");
    idInput.addEventListener("change", () => {
      const v = idInput.value.trim();
      if (v && !/^[A-Za-z][\w:.-]{0,63}$/.test(v)) { idHint.textContent = "Start with a letter; use letters, digits, - _ : ."; idHint.classList.add("error"); return; }
      const clash = v && [...app.doc.querySelectorAll("[id]")].some((n) => n !== el && n.getAttribute("id") === v);
      if (clash) { idHint.textContent = "Another element on this page has that id."; idHint.classList.add("error"); return; }
      app.editDoc("Set id", (doc) => { setAttr(doc, id, "id", v || null); return { select: [id] }; });
    });
    container.append(h("div", { class: "field" }, h("label", { class: "field-label", for: "insp-id", text: "id" }), idInput, idHint));

    container.append(this.classEditor([el]));

    // Text
    if (ctx.canvas.canEditText(el) && !elementChildren(el).length) {
      const ta = h("textarea", { id: "insp-text", rows: "3", spellcheck: "true" });
      ta.style.setProperty("font-family", "var(--font)");
      ta.value = el.textContent;
      ta.addEventListener("input", () => app.editDoc("Edit text", (doc) => { setText(doc, id, ta.value); return { select: [id] }; }, { mergeKey: `text:${id}` }));
      container.append(h("div", { class: "field" }, h("label", { class: "field-label", for: "insp-text", text: "Text (plain)" }), ta,
        h("button", { type: "button", class: "btn small", onclick: () => ctx.canvas.startTextEdit(id) }, "Edit on the canvas (bold, italic, links)")));
    }

    if (tag === "a") container.append(this.linkFields(el, id));
    if (tag === "img") container.append(this.imageFields(el, id));
    if (["input", "select", "textarea", "button"].includes(tag)) container.append(this.formFields(el, id, tag));
    container.append(this.ariaFields(el, id));
    container.append(this.attributes(el, id));
    container.append(h("div", { class: "row section" },
      h("button", { type: "button", class: "btn small", onclick: () => ctx.actions.editHTML(), disabled: tag === "body" || null }, icon("code"), h("span", { text: "Edit HTML" })),
      h("button", { type: "button", class: "btn small", onclick: () => ctx.actions.saveComponent(), disabled: tag === "body" || null }, icon("box"), h("span", { text: "Save as component" })),
      h("button", { type: "button", class: "btn small", onclick: () => ctx.actions.makeGlobal(), disabled: tag === "body" || Boolean(el.getAttribute(GLOBAL_ATTR)) || null }, icon("globe"), h("span", { text: "Make global" }))));
  }

  renderMulti(container, els) {
    container.append(h("h2", { class: "panel-title", text: `${els.length} elements selected` }),
      h("p", { class: "hint", text: "Changes here apply to every selected element. Use the Style and Layout tabs for shared styles, and Layout → Align for positioned elements." }),
      this.classEditor(els));
  }

  classEditor(els) {
    const app = this.ctx.app;
    const lists = els.map(classesOf);
    const shared = lists[0].filter((c) => lists.every((l) => l.includes(c)));
    const chips = h("div", { class: "chips", "aria-label": "Classes" });
    for (const c of shared) {
      const { bp } = classBreakpoint(c);
      chips.append(h("span", { class: "chip" }, h("span", { text: c }), bp ? h("span", { class: "bp", text: `${bp}+` }) : null,
        h("button", { type: "button", "aria-label": `Remove class ${c}`, onclick: () => app.editDoc(`Remove class ${c}`, (doc) => { for (const e of els) setClasses(doc, e.getAttribute(ID_ATTR), classesOf(e).filter((x) => x !== c)); return { select: els.map((e) => e.getAttribute(ID_ATTR)), keepSelection: true }; }) }, "×")));
    }
    const listId = "bs-classes";
    let dl = document.getElementById(listId);
    if (!dl) {
      dl = h("datalist", { id: listId }, BOOTSTRAP_CLASSES.map((c) => h("option", { value: c })));
      document.body.append(dl);
    }
    const add = h("input", { type: "text", id: "insp-add-class", list: listId, placeholder: "Add classes, e.g. text-center p-md-4", autocomplete: "off", spellcheck: "false" });
    const hint = h("p", { class: "hint", id: "insp-class-hint", text: "Press Enter to add. Responsive classes show the breakpoint they apply from." });
    add.setAttribute("aria-describedby", hint.id);
    add.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const names = add.value.split(/\s+/).filter(Boolean);
      const bad = names.find((n) => !isValidClass(n));
      if (bad) { hint.textContent = `“${bad}” is not a valid class name.`; hint.classList.add("error"); return; }
      app.editDoc(`Add class ${names.join(" ")}`, (doc) => { for (const el of els) setClasses(doc, el.getAttribute(ID_ATTR), [...classesOf(el), ...names]); return { select: els.map((x) => x.getAttribute(ID_ATTR)), keepSelection: true }; });
      add.value = "";
    });
    const bpSummary = h("p", { class: "hint" });
    const byBp = {};
    for (const c of shared) { const { bp } = classBreakpoint(c); (byBp[bp || "all"] ||= []).push(c); }
    const parts = Object.entries(byBp).map(([bp, cs]) => `${bp === "all" ? "All sizes" : `${bp} and up`}: ${cs.join(" ")}`);
    bpSummary.textContent = parts.length ? parts.join(" · ") : "";
    return h("div", { class: "field section" }, h("label", { class: "field-label", for: add.id, text: "Classes" }), chips, add, hint, bpSummary);
  }

  attrInput(el, id, name, label, { placeholder = "", hint = "" } = {}) {
    const input = h("input", { type: "text", id: nextId(`a-${name}`), value: el.getAttribute(name) ?? "", placeholder, autocomplete: "off", spellcheck: "false" });
    input.addEventListener("change", () => this.ctx.app.editDoc(`Set ${name}`, (doc) => { setAttr(doc, id, name, input.value === "" ? null : input.value); return { select: [id] }; }));
    return h("div", { class: "field" }, h("label", { class: "field-label", for: input.id, text: label }), input, hint ? h("p", { class: "hint", text: hint }) : null);
  }

  linkFields(el, id) {
    const app = this.ctx.app;
    const target = selectEl([["", "Same tab"], ["_blank", "New tab"]], el.getAttribute("target") || "", { id: "insp-target" });
    target.addEventListener("change", () => app.editDoc("Set link target", (doc) => {
      setAttr(doc, id, "target", target.value || null);
      setAttr(doc, id, "rel", target.value === "_blank" ? "noopener" : null);
      return { select: [id] };
    }));
    return h("details", { class: "section", open: true }, h("summary", {}, "Link"),
      this.attrInput(el, id, "href", "Address (href)", { placeholder: "https://… or about.html", hint: "javascript: links are not allowed in the canvas." }),
      h("div", { class: "field" }, h("label", { class: "field-label", for: "insp-target", text: "Open in" }), target));
  }

  imageFields(el, id) {
    const app = this.ctx.app;
    const images = Object.keys(app.project.files).filter(isImagePath);
    const src = selectEl([["", "(choose a project image)"], ...images.map((p) => [p, p])], images.includes(el.getAttribute("src")) ? el.getAttribute("src") : "", { id: "insp-src" });
    src.addEventListener("change", () => { if (src.value) app.editDoc("Set image", (doc) => { setAttr(doc, id, "src", src.value); return { select: [id] }; }); });
    const decorative = h("input", { type: "checkbox", id: "insp-deco", checked: el.getAttribute("alt") === "" || null });
    decorative.addEventListener("change", () => app.editDoc(decorative.checked ? "Mark image decorative" : "Image needs alt text", (doc) => { setAttr(doc, id, "alt", decorative.checked ? "" : "Describe this image"); return { select: [id] }; }));
    return h("details", { class: "section", open: true }, h("summary", {}, "Image"),
      h("div", { class: "field" }, h("label", { class: "field-label", for: "insp-src", text: "Image file" }), src),
      this.attrInput(el, id, "src", "Source (src)", { placeholder: "assets/photo.png" }),
      this.attrInput(el, id, "alt", "Alternative text (alt)", { hint: "Describe what the image shows, for people who cannot see it." }),
      h("label", { class: "check" }, decorative, h("span", { text: "Decorative image (empty alt)" })),
      h("div", { class: "grid2" }, this.attrInput(el, id, "width", "Width"), this.attrInput(el, id, "height", "Height")),
      this.attrInput(el, id, "loading", "Loading", { placeholder: "lazy" }));
  }

  formFields(el, id, tag) {
    return h("details", { class: "section", open: true }, h("summary", {}, "Form field"),
      this.attrInput(el, id, "name", "Name"),
      tag === "input" || tag === "button" ? this.attrInput(el, id, "type", "Type", { placeholder: tag === "input" ? "text, email, tel…" : "button or submit" }) : null,
      tag !== "button" && tag !== "select" ? this.attrInput(el, id, "placeholder", "Placeholder") : null,
      tag !== "button" ? this.attrInput(el, id, "autocomplete", "Autocomplete", { placeholder: "name, email…" }) : null);
  }

  ariaFields(el, id) {
    const app = this.ctx.app;
    const hidden = h("input", { type: "checkbox", id: "insp-aria-hidden", checked: el.getAttribute("aria-hidden") === "true" || null });
    hidden.addEventListener("change", () => app.editDoc("Set aria-hidden", (doc) => { setAttr(doc, id, "aria-hidden", hidden.checked ? "true" : null); return { select: [id] }; }));
    const role = selectEl([["", "(implicit)"], ...["button", "link", "navigation", "region", "banner", "contentinfo", "complementary", "img", "list", "listitem", "status", "alert", "presentation", "none", "group", "tablist", "tab", "tabpanel", "dialog"].map((r) => [r, r])], el.getAttribute("role") || "", { id: "insp-role" });
    role.addEventListener("change", () => app.editDoc("Set role", (doc) => { setAttr(doc, id, "role", role.value || null); return { select: [id] }; }));
    return h("details", { class: "section" }, h("summary", {}, "Accessibility (ARIA)"),
      h("div", { class: "field" }, h("label", { class: "field-label", for: "insp-role", text: "Role" }), role),
      this.attrInput(el, id, "aria-label", "Accessible name (aria-label)"),
      this.attrInput(el, id, "aria-describedby", "Described by (ids)"),
      this.attrInput(el, id, "title", "Tooltip (title)"),
      h("label", { class: "check" }, hidden, h("span", { text: "Hide from assistive technology (aria-hidden)" })));
  }

  attributes(el, id) {
    const app = this.ctx.app;
    const skip = new Set(["class", "id", "style", "data-se-id"]);
    const rows = h("div", {});
    for (const a of [...el.attributes]) {
      if (skip.has(a.name) || a.name.startsWith("data-se-") || a.name.startsWith("data-bp-")) continue;
      const input = h("input", { type: "text", id: nextId("attr"), value: a.value, spellcheck: "false" });
      input.addEventListener("change", () => app.editDoc(`Set ${a.name}`, (doc) => { setAttr(doc, id, a.name, input.value); return { select: [id] }; }));
      rows.append(h("div", { class: "row field" }, h("label", { class: "field-label grow", for: input.id }, h("code", { text: a.name })), h("div", { class: "grow" }, input),
        iconButton("trash", `Remove attribute ${a.name}`, () => app.editDoc(`Remove ${a.name}`, (doc) => { setAttr(doc, id, a.name, null); return { select: [id] }; }), { class: "small" })));
    }
    const name = h("input", { type: "text", id: "attr-new-name", placeholder: "name", spellcheck: "false", autocomplete: "off" });
    const value = h("input", { type: "text", id: "attr-new-value", placeholder: "value", spellcheck: "false", autocomplete: "off" });
    const hint = h("p", { class: "hint", role: "status" });
    const addAttr = () => {
      const n = name.value.trim();
      if (!/^[a-zA-Z_:][-a-zA-Z0-9_:.]{0,63}$/.test(n) || n.startsWith("data-se-")) { hint.textContent = "Use a valid attribute name (data-se-* is reserved)."; hint.classList.add("error"); return; }
      app.editDoc(`Add ${n}`, (doc) => { setAttr(doc, id, n, value.value); return { select: [id] }; });
    };
    value.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addAttr(); } });
    return h("details", { class: "section" }, h("summary", {}, "All attributes"), rows,
      h("div", { class: "row" }, h("label", { class: "visually-hidden", for: name.id, text: "New attribute name" }), h("div", { class: "grow" }, name), h("label", { class: "visually-hidden", for: value.id, text: "New attribute value" }), h("div", { class: "grow" }, value),
        h("button", { type: "button", class: "btn small", onclick: addAttr }, "Add")), hint);
  }
}

// --- Style panel (CSS visual editor + Bootstrap utilities) -----------------------------------------------------

export class StylePanel {
  constructor(ctx) { this.ctx = ctx; }

  render(container) {
    const ctx = this.ctx;
    const els = ctx.app.selectedEls();
    if (!els.length) { noSelection(container, ctx); return; }
    const rerender = () => ctx.shell.refresh("right", true);
    const vars = ctx.app.project.settings.vars;
    const fontOptions = [["inherit", "Inherit"], ["var(--bs-body-font-family)", "Body font (design variable)"], ["var(--se-font-heading)", "Heading font (design variable)"], ["var(--bs-font-monospace)", "Monospace (design variable)"], ...Object.values(FONT_STACKS).map((f) => [f.stack, f.label])];
    const scope = scopeOf(ctx);
    container.append(scopePicker(ctx, rerender));
    if (els.length > 1) container.append(h("p", { class: "hint", text: `Editing ${els.length} elements together.` }));

    const decls = readDecls(els[0], scope);
    container.append(h("details", { class: "section", open: true }, h("summary", {}, "Typography"),
      propSelect(ctx, els, "font-family", fontOptions, "Font family"),
      h("div", { class: "grid2" },
        propInput(ctx, els, "font-size", { label: "Size", placeholder: "1rem" }),
        propSelect(ctx, els, "font-weight", ["300", "400", "500", "600", "700", "800", "900"].map((w) => [w, w]), "Weight")),
      h("div", { class: "grid2" },
        propInput(ctx, els, "line-height", { label: "Line height", placeholder: "1.5" }),
        propInput(ctx, els, "letter-spacing", { label: "Letter spacing", placeholder: "0.02em" })),
      seg("Alignment", [["left", "Align left", "format"], ["center", "Centre", "format"], ["right", "Align right", "format"], ["justify", "Justify", "format"]].map(([v, t]) => [v, t]), decls["text-align"] || "", (v) => writeDecls(ctx, { "text-align": v }, "Style: text-align")),
      h("div", { class: "grid2" },
        propSelect(ctx, els, "text-transform", ["none", "uppercase", "lowercase", "capitalize"].map((v) => [v, v]), "Transform"),
        propSelect(ctx, els, "text-decoration", ["none", "underline", "line-through", "overline"].map((v) => [v, v]), "Decoration")),
      propColor(ctx, els, "color", "Text colour")));

    const bgImages = Object.keys(ctx.app.project.files).filter(isImagePath);
    const gradA = h("input", { type: "color", value: vars.colors.primary, "aria-label": "Gradient start colour" });
    const gradB = h("input", { type: "color", value: vars.colors.info, "aria-label": "Gradient end colour" });
    const gradAngle = h("input", { type: "number", min: "0", max: "360", value: "135", "aria-label": "Gradient angle in degrees", style: { "inline-size": "5em" } });
    const bgImg = selectEl([["", "(choose an image)"], ...bgImages.map((p) => [p, p])], "", { id: "bg-image", "aria-label": "Background image" });
    container.append(h("details", { class: "section" }, h("summary", {}, "Background"),
      propColor(ctx, els, "background-color", "Background colour"),
      h("div", { class: "field" }, h("span", { class: "field-label", text: "Gradient" }),
        h("div", { class: "row" }, gradA, gradB, gradAngle, h("button", { type: "button", class: "btn small", onclick: () => writeDecls(ctx, { "background-image": `linear-gradient(${Number(gradAngle.value) || 0}deg, ${gradA.value}, ${gradB.value})` }, "Style: gradient") }, "Apply"),
          h("button", { type: "button", class: "btn small", onclick: () => writeDecls(ctx, { "background-image": "" }, "Remove background image") }, "Clear"))),
      h("div", { class: "field" }, h("label", { class: "field-label", for: "bg-image", text: "Image" }),
        h("div", { class: "row" }, h("div", { class: "grow" }, bgImg), h("button", { type: "button", class: "btn small", onclick: () => {
          if (!bgImg.value) return;
          const page = ctx.app.page;
          const depth = page.split("/").length - 1;
          writeDecls(ctx, { "background-image": `url("${"../".repeat(depth)}${bgImg.value}")`, "background-size": "cover", "background-position": "center" }, "Style: background image");
        } }, "Use"))),
      h("div", { class: "grid2" },
        propSelect(ctx, els, "background-size", ["auto", "cover", "contain"].map((v) => [v, v]), "Size"),
        propSelect(ctx, els, "background-repeat", ["no-repeat", "repeat", "repeat-x", "repeat-y"].map((v) => [v, v]), "Repeat"))));

    container.append(h("details", { class: "section" }, h("summary", {}, "Border, radius and shadow"),
      h("div", { class: "grid2" },
        propInput(ctx, els, "border-width", { label: "Border width", placeholder: "1px" }),
        propSelect(ctx, els, "border-style", ["none", "solid", "dashed", "dotted", "double"].map((v) => [v, v]), "Border style")),
      propColor(ctx, els, "border-color", "Border colour"),
      propSelect(ctx, els, "border-radius", [["var(--bs-border-radius-sm)", "Small (design variable)"], ["var(--bs-border-radius)", "Default (design variable)"], ["var(--bs-border-radius-lg)", "Large (design variable)"], ["var(--bs-border-radius-pill)", "Pill"], ["50%", "Circle"], ["0", "None"]], "Radius"),
      propInput(ctx, els, "border-radius", { label: "Custom radius", placeholder: "12px" }),
      propSelect(ctx, els, "box-shadow", [["none", "None"], ["var(--bs-box-shadow-sm)", "Small (design variable)"], ["var(--bs-box-shadow)", "Default (design variable)"], ["var(--bs-box-shadow-lg)", "Large (design variable)"]], "Shadow"),
      this.opacity(els)));

    container.append(h("details", { class: "section" }, h("summary", {}, "Size"),
      h("div", { class: "grid2" },
        propInput(ctx, els, "width", { label: "Width", placeholder: "auto" }), propInput(ctx, els, "height", { label: "Height", placeholder: "auto" }),
        propInput(ctx, els, "min-width", { label: "Min width" }), propInput(ctx, els, "min-height", { label: "Min height" }),
        propInput(ctx, els, "max-width", { label: "Max width" }), propInput(ctx, els, "max-height", { label: "Max height" }))));

    container.append(h("details", { class: "section" }, h("summary", {}, "Position, display and overflow"),
      propSelect(ctx, els, "position", ["static", "relative", "absolute", "fixed", "sticky"].map((v) => [v, v]), "Position"),
      h("div", { class: "grid4" },
        propInput(ctx, els, "top", { label: "Top" }), propInput(ctx, els, "right", { label: "Right" }),
        propInput(ctx, els, "bottom", { label: "Bottom" }), propInput(ctx, els, "left", { label: "Left" })),
      propInput(ctx, els, "z-index", { label: "z-index", placeholder: "auto" }),
      h("div", { class: "grid2" },
        propSelect(ctx, els, "display", ["block", "inline", "inline-block", "flex", "inline-flex", "grid", "none"].map((v) => [v, v]), "Display"),
        propSelect(ctx, els, "overflow", ["visible", "hidden", "auto", "scroll"].map((v) => [v, v]), "Overflow"))));

    container.append(this.utilities(els));
  }

  opacity(els) {
    const ctx = this.ctx;
    const v = readDecls(els[0], scopeOf(ctx)).opacity || "1";
    const range = h("input", { type: "range", min: "0", max: "1", step: "0.05", value: v, id: "style-opacity" });
    const out = h("output", { for: "style-opacity", text: v });
    range.addEventListener("input", () => { out.textContent = range.value; writeDecls(ctx, { opacity: range.value === "1" ? "" : range.value }, "Style: opacity", "opacity"); });
    return h("div", { class: "field" }, h("label", { class: "field-label", for: "style-opacity", text: "Opacity" }), h("div", { class: "row" }, h("div", { class: "grow" }, range), out));
  }

  /** Bootstrap utility pickers. In a breakpoint scope they add e.g. p-md-3 instead of p-3. */
  utilities(els) {
    const ctx = this.ctx;
    const app = ctx.app;
    const scope = scopeOf(ctx);
    const infix = scope === "base" ? "" : `-${scope}`;
    const ids = els.map((e) => e.getAttribute(ID_ATTR));
    const setFamily = (label, pattern, cls) => app.editDoc(label, (doc) => { for (const id of ids) replaceClassFamily(doc, id, pattern, cls); return { select: ids, keepSelection: true }; });
    const esc = (s) => s.replace(/[-]/g, "\\-");
    const bpRe = (prefix, values) => new RegExp(`^${esc(prefix)}${infix ? esc(infix) : ""}-(${values})$`);
    const current = (re) => classesOf(els[0]).find((c) => re.test(c)) || "";

    const spacingSel = (kind) => {
      const sides = [["", "all"], ["t", "top"], ["b", "bottom"], ["s", "start"], ["e", "end"], ["x", "left and right"], ["y", "top and bottom"]];
      const side = selectEl(sides.map(([v, t]) => [v, t]), "", { "aria-label": `${kind === "m" ? "Margin" : "Padding"} side` });
      const size = selectEl([["", "(remove)"], ...["0", "1", "2", "3", "4", "5", ...(kind === "m" ? ["auto"] : [])].map((s) => [s, s])], "", { "aria-label": `${kind === "m" ? "Margin" : "Padding"} size` });
      const apply = h("button", { type: "button", class: "btn small", onclick: () => {
        const prefix = `${kind}${side.value}`;
        const re = bpRe(prefix, "[0-5]|auto");
        setFamily(`${kind === "m" ? "Margin" : "Padding"} utility`, re, size.value ? `${prefix}${infix}-${size.value}` : null);
      } }, "Set");
      return h("div", { class: "field" }, h("span", { class: "field-label", text: `${kind === "m" ? "Margin" : "Padding"} (${scope === "base" ? "all sizes" : `${scope}+`})` }), h("div", { class: "row" }, side, size, apply));
    };
    const familyPicker = (label, prefix, values, mk = (v) => `${prefix}${infix}-${v}`) => {
      const re = bpRe(prefix, values.join("|"));
      const cur = current(re);
      const sel = selectEl([["", "(none)"], ...values.map((v) => [v, mk(v)])], cur ? cur.slice(cur.lastIndexOf("-") + 1) : "", { "aria-label": label, id: nextId("u") });
      sel.addEventListener("change", () => setFamily(label, re, sel.value ? mk(sel.value) : null));
      return h("div", { class: "field" }, h("label", { class: "field-label", for: sel.id, text: label }), sel);
    };
    const colorPicker = (label, prefix) => {
      const vals = ["primary", "secondary", "success", "info", "warning", "danger", "light", "dark", "body", "body-secondary", "white"];
      const re = new RegExp(`^${prefix}-(${vals.join("|")})$`);
      const cur = current(re);
      const sel = selectEl([["", "(none)"], ...vals.map((v) => [v, `${prefix}-${v}`])], cur ? cur.slice(prefix.length + 1) : "", { "aria-label": label, id: nextId("u") });
      sel.addEventListener("change", () => setFamily(label, re, sel.value ? `${prefix}-${sel.value}` : null));
      return h("div", { class: "field" }, h("label", { class: "field-label", for: sel.id, text: label }), sel);
    };
    const colPicker = () => {
      const re = scope === "base" ? /^col(-\d{1,2}|-auto)?$/ : new RegExp(`^col-${scope}(-\\d{1,2}|-auto)?$`);
      const cur = current(re);
      const sel = selectEl([["", "(none)"], ["equal", scope === "base" ? "col (equal)" : `col-${scope}`], ["auto", "auto"], ...Array.from({ length: 12 }, (_, i) => [String(i + 1), `${i + 1} of 12`])], cur ? (cur.split("-").pop() === "col" || cur === `col-${scope}` ? "equal" : cur.split("-").pop()) : "", { id: nextId("u"), "aria-label": "Grid columns" });
      sel.addEventListener("change", () => setFamily("Grid columns", re, sel.value ? (sel.value === "equal" ? (scope === "base" ? "col" : `col-${scope}`) : `col${infix}-${sel.value}`) : null));
      return h("div", { class: "field" }, h("label", { class: "field-label", for: sel.id, text: `Grid columns (${scope === "base" ? "all sizes" : `${scope}+`})` }), sel,
        h("p", { class: "hint", text: "Use inside a .row. For example 12 on phones and 6 from md up: set 12 with All sizes, then 6 with MD." }));
    };
    return h("details", { class: "section", open: true }, h("summary", {}, `Bootstrap utilities (${scope === "base" ? "all sizes" : `${scope} and up`})`),
      spacingSel("m"), spacingSel("p"),
      h("div", { class: "grid2" },
        familyPicker("Display", "d", ["none", "inline", "inline-block", "block", "flex", "inline-flex", "grid"]),
        familyPicker("Text alignment", "text", ["start", "center", "end"])),
      h("div", { class: "grid2" },
        familyPicker("Flex direction", "flex", ["row", "column", "row-reverse", "column-reverse"]),
        familyPicker("Justify content", "justify-content", ["start", "center", "end", "between", "around", "evenly"])),
      h("div", { class: "grid2" },
        familyPicker("Align items", "align-items", ["start", "center", "end", "baseline", "stretch"]),
        familyPicker("Gap", "gap", ["0", "1", "2", "3", "4", "5"])),
      scope === "base" ? h("div", { class: "grid2" },
        familyPicker("Font weight", "fw", ["light", "normal", "semibold", "bold"], (v) => `fw-${v}`),
        familyPicker("Font size", "fs", ["1", "2", "3", "4", "5", "6"], (v) => `fs-${v}`)) : null,
      scope === "base" ? h("div", { class: "grid2" }, colorPicker("Text colour", "text"), colorPicker("Background", "bg")) : null,
      colPicker());
  }
}

// --- Layout panel: flexbox, grid, spacing, align/distribute -----------------------------------------------------

export class LayoutPanel {
  constructor(ctx) {
    this.ctx = ctx;
    this.areaBrush = "main";
    this.linked = { margin: false, padding: false, border: true };
    this.snapScale = true;
  }

  render(container) {
    const ctx = this.ctx;
    const els = ctx.app.selectedEls();
    if (!els.length) { noSelection(container, ctx); return; }
    container.append(scopePicker(ctx, () => ctx.shell.refresh("right", true)));
    if (els.length > 1) container.append(this.alignTools(els));
    container.append(this.spacing(els));
    container.append(this.flex(els));
    container.append(this.grid(els));
  }

  alignTools(els) {
    const ctx = this.ctx;
    const rects = els.map((e) => ctx.canvas.rects.get(e.getAttribute(ID_ATTR)));
    const positioned = rects.every((r) => r && (r.position === "absolute" || r.position === "fixed"));
    const apply = (label, fn) => {
      if (!positioned) { ctx.app.toast("Align and distribute work on absolutely positioned elements. Set Position: absolute in Style first.", { kind: "error" }); return; }
      const next = fn(rects);
      ctx.app.editDoc(label, (doc) => {
        els.forEach((el, i) => {
          const r = rects[i];
          const left = (parseFloat(readDecls(el, "base").left) || (r.parentRect ? r.x - r.parentRect.x : r.x)) + (next[i].x - r.x);
          const top = (parseFloat(readDecls(el, "base").top) || (r.parentRect ? r.y - r.parentRect.y : r.y)) + (next[i].y - r.y);
          setStyles(doc, el.getAttribute(ID_ATTR), { left: `${Math.round(left)}px`, top: `${Math.round(top)}px` });
        });
        return { select: els.map((e) => e.getAttribute(ID_ATTR)), keepSelection: true };
      });
    };
    const b = (label, fn) => h("button", { type: "button", class: "btn small", onclick: () => apply(label, fn) }, label);
    return h("details", { class: "section", open: true }, h("summary", {}, "Align and distribute"),
      h("div", { class: "row" },
        b("Align left", (r) => alignRects(r, "left")), b("Centre", (r) => alignRects(r, "center")), b("Align right", (r) => alignRects(r, "right")),
        b("Align top", (r) => alignRects(r, "top")), b("Middle", (r) => alignRects(r, "middle")), b("Align bottom", (r) => alignRects(r, "bottom")),
        b("Distribute horizontally", (r) => distributeRects(r, "horizontal")), b("Distribute vertically", (r) => distributeRects(r, "vertical"))),
      h("p", { class: "hint", text: positioned ? "Moves the selected elements; undo with Ctrl+Z." : "These work on absolutely positioned elements." }));
  }

  spacing(els) {
    const ctx = this.ctx;
    const scope = scopeOf(ctx);
    const text = scope === "base" ? els[0].getAttribute("style") : els[0].getAttribute(`data-bp-${scope}`);
    const box = readBox(text);
    const scale = ctx.app.project.settings.vars.spacing;
    let focused = null;
    const commit = (kind, side, value) => {
      let v = value.trim();
      if (v && !isBoxValue(v, kind === "margin")) { ctx.app.toast(`“${v}” is not a valid ${kind} value (use px, rem, em, %${kind === "margin" ? " or auto" : ""}).`, { kind: "error" }); return; }
      if (v && this.snapScale && v !== "auto" && !v.endsWith("%")) v = snapToScale(v, scale);
      const next = { ...box[kind] };
      if (this.linked[kind]) for (const s of ["top", "right", "bottom", "left"]) next[s] = v;
      else next[side] = v;
      writeDecls(ctx, boxStyles({ [kind]: next, borderStyle: box.borderStyle }), `Spacing: ${kind}`);
    };
    const input = (kind, side) => {
      const i = h("input", { type: "text", id: `bm-${kind}-${side}`, value: box[kind][side] || "", placeholder: "–", autocomplete: "off", spellcheck: "false" });
      i.addEventListener("focus", () => { focused = { kind, side }; });
      i.addEventListener("change", () => commit(kind, side, i.value));
      i.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); commit(kind, side, i.value); } });
      return h("div", { class: "bm-field" }, h("label", { for: i.id, text: side[0].toUpperCase() + side.slice(1) }), i);
    };
    const row = (kind) => {
      const link = h("button", { type: "button", class: "btn small", "aria-pressed": String(this.linked[kind]), title: `Link all four ${kind} sides`, onclick: () => { this.linked[kind] = !this.linked[kind]; ctx.shell.refresh("right", true); } }, icon("link"), h("span", { class: "visually-hidden", text: `Link all four ${kind} sides` }));
      return h("fieldset", { class: `bm-row ${kind}` },
        h("legend", {}, h("span", { class: "bm-swatch", "aria-hidden": "true" }), kind[0].toUpperCase() + kind.slice(1), kind === "border" ? " width" : ""),
        h("div", { class: "bm-inputs" }, ...["top", "right", "bottom", "left"].map((side) => input(kind, side)), link));
    };
    const r = ctx.canvas.rects.get(els[0].getAttribute(ID_ATTR));
    const summary = (kind) => ["top", "right", "bottom", "left"].map((sd) => box[kind][sd] || "0").join(" ");
    const diagram = h("div", { class: "bm-diagram", "aria-hidden": "true" },
      h("div", { class: "bm-d margin" }, h("span", { text: `margin ${summary("margin")}` }),
        h("div", { class: "bm-d border" }, h("span", { text: `border ${summary("border")}` }),
          h("div", { class: "bm-d padding" }, h("span", { text: `padding ${summary("padding")}` }),
            h("div", { class: "bm-d content", text: r ? `${Math.round(r.w)} × ${Math.round(r.h)}` : "content" })))));
    const chips = h("div", { class: "chips", role: "group", "aria-label": "Spacing scale" });
    scale.forEach((s, i) => chips.append(h("button", { type: "button", class: "chip", title: `--se-space-${i}`, onclick: () => {
      const f = focused || { kind: "padding", side: "top" };
      const el = document.getElementById(`bm-${f.kind}-${f.side}`);
      if (el) el.value = s;
      commit(f.kind, f.side, s);
    } }, h("span", { text: `${i}: ${s}` }))));
    const snap = h("input", { type: "checkbox", id: "bm-snap", checked: this.snapScale || null });
    snap.addEventListener("change", () => { this.snapScale = snap.checked; });
    return h("details", { class: "section", open: true }, h("summary", {}, `Spacing (${scope === "base" ? "all sizes" : `${scope}+`})`),
      diagram, row("margin"), row("border"), row("padding"),
      h("p", { class: "hint", text: "Focus a side, then pick a step of the spacing scale (from Theme → Spacing)." }), chips,
      h("label", { class: "check" }, snap, h("span", { text: "Snap typed values to the spacing scale" })));
  }

  flex(els) {
    const ctx = this.ctx;
    const scope = scopeOf(ctx);
    const el = els[0];
    const cfg = readFlex(scope === "base" ? el.getAttribute("style") : el.getAttribute(`data-bp-${scope}`));
    const write = (patch) => writeDecls(ctx, flexStyles({ ...cfg, display: cfg.display || "flex", ...patch }), "Flexbox");
    const sel = (key, label, opts) => {
      const s = selectEl([["", "(default)"], ...opts.map((o) => [o, o])], cfg[key] || "", { id: nextId(`flex-${key}`) });
      s.addEventListener("change", () => write({ [key]: s.value }));
      return h("div", { class: "field" }, h("label", { class: "field-label", for: s.id, text: label }), s);
    };
    const enabled = Boolean(cfg.display);
    const toggle = h("input", { type: "checkbox", id: "flex-on", checked: enabled || null });
    toggle.addEventListener("change", () => writeDecls(ctx, toggle.checked ? flexStyles({ display: "flex", ...cfg }) : flexStyles({}), toggle.checked ? "Make flex container" : "Remove flex"));
    const gap = h("input", { type: "text", id: "flex-gap", value: cfg.gap || "", placeholder: "1rem", autocomplete: "off" });
    gap.addEventListener("change", () => write({ gap: gap.value.trim() }));
    // Live diagram of the same flex settings.
    const diagram = h("div", { class: "flex-diagram", "aria-hidden": "true" });
    diagram.style.setProperty("display", "flex");
    const st = flexStyles({ ...cfg, display: "flex" });
    for (const [p, v] of Object.entries(st)) if (v && p !== "display") diagram.style.setProperty(p, p === "gap" ? "6px" : v);
    const kids = elementChildren(el).slice(0, 8);
    (kids.length ? kids : [0, 1, 2]).forEach((k, i) => diagram.append(h("span", { text: String(i + 1) })));
    const parts = [
      h("label", { class: "check" }, toggle, h("span", { text: "Flex container (display: flex)" })),
    ];
    if (enabled) {
      parts.push(diagram,
        h("div", { class: "grid2" }, sel("direction", "Direction", FLEX_OPTIONS.direction), sel("wrap", "Wrap", FLEX_OPTIONS.wrap)),
        h("div", { class: "grid2" }, sel("justify", "Justify content", FLEX_OPTIONS.justify), sel("alignItems", "Align items", FLEX_OPTIONS.alignItems)),
        h("div", { class: "grid2" }, sel("alignContent", "Align content", FLEX_OPTIONS.alignContent), h("div", { class: "field" }, h("label", { class: "field-label", for: "flex-gap", text: "Gap" }), gap)));
    }
    // Per-child settings when the parent is a flex container.
    const parent = el.parentNode;
    const parentFlex = parent && parent.getAttribute && (readFlex(parent.getAttribute("style")).display || /\bd-(\w+-)?(inline-)?flex\b/.test(parent.getAttribute("class") || ""));
    if (parentFlex) {
      const d = readDecls(el, scope);
      const child = { grow: d["flex-grow"] || "", shrink: d["flex-shrink"] || "", basis: d["flex-basis"] || "", order: d.order || "", alignSelf: d["align-self"] || "" };
      const ci = (key, label, ph) => {
        const i = h("input", { type: "text", id: nextId(`fc-${key}`), value: child[key], placeholder: ph, autocomplete: "off" });
        i.addEventListener("change", () => writeDecls(ctx, flexChildStyles({ ...child, [key]: i.value.trim() }), "Flex item"));
        return h("div", { class: "field" }, h("label", { class: "field-label", for: i.id, text: label }), i);
      };
      const self = selectEl([["", "(auto)"], ...FLEX_OPTIONS.alignSelf.filter((v) => v !== "auto").map((v) => [v, v])], child.alignSelf, { id: nextId("fc-self") });
      self.addEventListener("change", () => writeDecls(ctx, flexChildStyles({ ...child, alignSelf: self.value }), "Flex item"));
      parts.push(h("h3", { class: "field-label", text: "This element as a flex item" }),
        h("div", { class: "grid2" }, ci("grow", "Grow", "0"), ci("shrink", "Shrink", "1")),
        h("div", { class: "grid2" }, ci("basis", "Basis", "auto"), ci("order", "Order", "0")),
        h("div", { class: "field" }, h("label", { class: "field-label", for: self.id, text: "Align self" }), self));
    }
    return h("details", { class: "section", open: enabled || parentFlex || null }, h("summary", {}, "Flexbox"), ...parts);
  }

  grid(els) {
    const ctx = this.ctx;
    const scope = scopeOf(ctx);
    const el = els[0];
    const decls = readDecls(el, scope);
    const isGrid = decls.display === "grid" || decls.display === "inline-grid";
    const cols = decls["grid-template-columns"] || "";
    const parsedCols = /^repeat\(\s*(auto-fit|auto-fill|\d+)\s*,\s*(?:minmax\(\s*([^,]+?)\s*,\s*([^)]+?)\s*\)|([^)]+))\s*\)$/.exec(cols);
    const state = this.gridState && this.gridState.id === el.getAttribute(ID_ATTR) ? this.gridState : {
      id: el.getAttribute(ID_ATTR),
      mode: parsedCols ? (/^\d+$/.test(parsedCols[1]) ? "count" : parsedCols[1]) : cols ? "list" : "count",
      count: parsedCols && /^\d+$/.test(parsedCols[1]) ? parsedCols[1] : "3",
      min: parsedCols?.[2] || "200px",
      max: parsedCols?.[3] || parsedCols?.[4] || "1fr",
      list: cols && !parsedCols ? cols : "1fr 2fr",
      rows: decls["grid-template-rows"] || "",
      gap: decls.gap || "1rem",
      areas: this.parseAreas(decls["grid-template-areas"]) || null,
    };
    this.gridState = state;
    const apply = () => {
      const columns = state.mode === "list" ? state.list.trim().split(/\s+/).map((s) => ({ size: s })) : { repeat: state.mode === "count" ? state.count : state.mode, min: state.mode === "count" ? "" : state.min, max: state.max };
      const colsValue = trackList(columns);
      if (!colsValue) { ctx.app.toast("Check the column sizes: use fr, px, rem, %, auto or minmax(a, b).", { kind: "error" }); return; }
      const rowsValue = state.rows.trim() ? trackList(state.rows.trim().split(/\s+/).map((s) => ({ size: s }))) : null;
      if (state.rows.trim() && !rowsValue) { ctx.app.toast("Check the row sizes.", { kind: "error" }); return; }
      const areas = state.areas ? areasValue(state.areas) : null;
      if (state.areas && !areas) { ctx.app.toast("Each named area must form a rectangle.", { kind: "error" }); return; }
      writeDecls(ctx, { ...gridStyles({ columns, gap: state.gap }), "grid-template-columns": colsValue, "grid-template-rows": rowsValue, "grid-template-areas": areas }, "Grid layout");
    };
    const field = (label, input) => h("div", { class: "field" }, h("label", { class: "field-label", for: input.id, text: label }), input);
    const inp = (key, ph) => { const i = h("input", { type: "text", id: nextId(`g-${key}`), value: state[key], placeholder: ph, autocomplete: "off", spellcheck: "false" }); i.addEventListener("change", () => { state[key] = i.value; }); return i; };
    const mode = selectEl([["count", "Fixed number of columns"], ["auto-fit", "Auto-fit (stretch to fill)"], ["auto-fill", "Auto-fill (keep empty tracks)"], ["list", "Custom track list"]], state.mode, { id: nextId("g-mode") });
    mode.addEventListener("change", () => { state.mode = mode.value; ctx.shell.refresh("right", true); });
    const parts = [field("Columns", mode)];
    if (state.mode === "count") parts.push(h("div", { class: "grid2" }, field("How many", inp("count", "3")), field("Each", inp("max", "1fr"))));
    else if (state.mode === "list") parts.push(field("Tracks (space separated)", inp("list", "1fr 200px minmax(120px, 1fr)")));
    else parts.push(h("div", { class: "grid2" }, field("Minimum", inp("min", "200px")), field("Maximum", inp("max", "1fr"))));
    parts.push(h("div", { class: "grid2" }, field("Rows (optional)", inp("rows", "auto 1fr auto")), field("Gap", inp("gap", "1rem"))));
    // Named areas painter.
    const ncols = state.mode === "count" ? Math.min(6, Number(state.count) || 3) : state.mode === "list" ? Math.min(6, state.list.trim().split(/\s+/).length) : 3;
    const nrows = state.areas ? state.areas.length : Math.max(1, Math.min(6, state.rows.trim() ? state.rows.trim().split(/\s+/).length : 2));
    const areasOn = h("input", { type: "checkbox", id: "g-areas-on", checked: Boolean(state.areas) || null });
    areasOn.addEventListener("change", () => { state.areas = areasOn.checked ? Array.from({ length: nrows }, () => Array(ncols).fill(".")) : null; ctx.shell.refresh("right", true); });
    parts.push(h("label", { class: "check" }, areasOn, h("span", { text: "Named areas (draw on the grid)" })));
    if (state.areas) {
      const brush = h("input", { type: "text", id: "g-brush", value: this.areaBrush, placeholder: "header", autocomplete: "off" });
      brush.addEventListener("input", () => { this.areaBrush = brush.value.trim() || "."; });
      const painter = h("div", { class: "grid-areas", role: "group", "aria-label": "Grid areas: activate a cell to paint it with the area name" });
      painter.style.setProperty("grid-template-columns", `repeat(${state.areas[0].length}, minmax(0, 1fr))`);
      state.areas.forEach((row, y) => row.forEach((name, x) => {
        painter.append(h("button", { type: "button", "data-area": name, "aria-label": `Row ${y + 1}, column ${x + 1}: ${name === "." ? "empty" : name}`, onclick: () => {
          if (!/^[a-zA-Z][\w-]{0,30}$|^\.$/.test(this.areaBrush)) { ctx.app.toast("Area names start with a letter.", { kind: "error" }); return; }
          state.areas[y][x] = state.areas[y][x] === this.areaBrush ? "." : this.areaBrush;
          ctx.shell.refresh("right", true);
        } }, name));
      }));
      parts.push(h("div", { class: "row" }, field("Area name to paint", brush),
        h("button", { type: "button", class: "btn small", onclick: () => { state.areas.push(Array(state.areas[0].length).fill(".")); ctx.shell.refresh("right", true); } }, "Add row"),
        h("button", { type: "button", class: "btn small", onclick: () => { if (state.areas.length > 1) state.areas.pop(); ctx.shell.refresh("right", true); } }, "Remove row")), painter);
    }
    parts.push(h("div", { class: "row" },
      h("button", { type: "button", class: "btn primary small", onclick: apply }, isGrid ? "Update grid" : "Make grid"),
      isGrid ? h("button", { type: "button", class: "btn small", onclick: () => writeDecls(ctx, { display: "", "grid-template-columns": "", "grid-template-rows": "", "grid-template-areas": "", gap: "" }, "Remove grid") }, "Remove grid") : null));
    if (isGrid) {
      const diagram = h("div", { class: "grid-diagram", "aria-hidden": "true" });
      diagram.style.setProperty("display", "grid");
      diagram.style.setProperty("gap", "6px");
      diagram.style.setProperty("grid-template-columns", decls["grid-template-columns"] || "1fr");
      if (decls["grid-template-areas"]) diagram.style.setProperty("grid-template-areas", decls["grid-template-areas"]);
      const kids = elementChildren(el).slice(0, 12);
      kids.forEach((k, i) => {
        const s = h("span", { text: String(i + 1) });
        const kd = readDecls(k, "base");
        if (kd["grid-area"]) s.style.setProperty("grid-area", kd["grid-area"]);
        if (kd["grid-column"]) s.style.setProperty("grid-column", kd["grid-column"]);
        diagram.append(s);
      });
      parts.unshift(diagram);
    }
    // Item placement when the parent is a grid.
    const parent = el.parentNode;
    const pd = parent && parent.getAttribute ? readDecls(parent, scope) : {};
    if (pd.display === "grid" || pd.display === "inline-grid") {
      const names = [...new Set((pd["grid-template-areas"] || "").replace(/"/g, " ").split(/\s+/).filter((n) => n && n !== "."))];
      const d = readDecls(el, scope);
      const area = selectEl([["", "(none)"], ...names.map((n) => [n, n])], d["grid-area"] || "", { id: nextId("gi-area") });
      area.addEventListener("change", () => writeDecls(ctx, gridItemStyles({ area: area.value }), "Grid placement"));
      const cspan = h("input", { type: "number", min: "1", max: "24", id: nextId("gi-cspan"), value: /span (\d+)/.exec(d["grid-column"] || "")?.[1] || "" });
      const rspan = h("input", { type: "number", min: "1", max: "24", id: nextId("gi-rspan"), value: /span (\d+)/.exec(d["grid-row"] || "")?.[1] || "" });
      const cstart = h("input", { type: "number", min: "-24", max: "24", id: nextId("gi-cstart"), value: /^(-?\d+)/.exec(d["grid-column"] || "")?.[1] || "" });
      const rstart = h("input", { type: "number", min: "-24", max: "24", id: nextId("gi-rstart"), value: /^(-?\d+)/.exec(d["grid-row"] || "")?.[1] || "" });
      const place = () => writeDecls(ctx, gridItemStyles({ colStart: cstart.value, colSpan: cspan.value, rowStart: rstart.value, rowSpan: rspan.value }), "Grid placement");
      for (const i of [cspan, rspan, cstart, rstart]) i.addEventListener("change", place);
      parts.push(h("h3", { class: "field-label", text: "This element in its parent grid" }),
        names.length ? field("Area", area) : null,
        h("div", { class: "grid2" }, field("Column start", cstart), field("Column span", cspan), field("Row start", rstart), field("Row span", rspan)));
    }
    return h("details", { class: "section", open: isGrid || null }, h("summary", {}, `CSS grid (${scope === "base" ? "all sizes" : `${scope}+`})`), ...parts);
  }

  parseAreas(value) {
    if (!value) return null;
    const rows = [...value.matchAll(/"([^"]*)"/g)].map((m) => m[1].trim().split(/\s+/));
    return rows.length && rows.every((r) => r.length === rows[0].length) ? rows : null;
  }
}

// --- Motion panel ------------------------------------------------------------------------------------------

export class MotionPanel {
  constructor(ctx) { this.ctx = ctx; }

  render(container) {
    const ctx = this.ctx;
    const app = ctx.app;
    const els = app.selectedEls();
    container.append(h("p", { class: "hint", text: "Animations are exported inside @media (prefers-reduced-motion: no-preference), so visitors who ask for less motion see the content without movement." }));
    if (els.length) container.append(this.elementMotion(els));
    else container.append(h("p", { class: "empty", text: "Select an element to animate it." }));
    container.append(this.keyframesEditor());
  }

  elementMotion(els) {
    const ctx = this.ctx;
    const app = ctx.app;
    const el = els[0];
    const ids = els.map((e) => e.getAttribute(ID_ATTR));
    const d = readDecls(el, "base");
    const names = [...Object.keys(PRESET_KEYFRAMES), ...app.project.settings.keyframes.map((k) => k.name)];
    const anim = selectEl([["", "None"], ...names.map((n) => [n, n])], el.getAttribute("data-anim") || "", { id: "anim-name" });
    const trigger = selectEl([["load", "When the page loads"], ["scroll", "When scrolled into view"]], el.getAttribute("data-anim-trigger") || "load", { id: "anim-trigger" });
    const num = (id, value, ph) => h("input", { type: "number", id, min: "0", max: "20000", step: "50", value: (value || "").replace("ms", ""), placeholder: ph });
    const duration = num("anim-duration", d["--anim-duration"], "600");
    const delay = num("anim-delay", d["--anim-delay"], "0");
    const easing = selectEl(EASINGS.map((e) => [e, e]), d["--anim-easing"] || "ease-out", { id: "anim-easing" });
    const iterations = h("input", { type: "text", id: "anim-iterations", value: d["--anim-iterations"] || "", placeholder: "1 or infinite", autocomplete: "off" });
    const apply = () => {
      const it = iterations.value.trim();
      if (it && it !== "infinite" && !/^\d{1,3}$/.test(it)) { app.toast("Iterations must be a number or infinite.", { kind: "error" }); return; }
      app.editDoc(anim.value ? "Set animation" : "Remove animation", (doc) => {
        for (const id of ids) {
          setAttr(doc, id, "data-anim", anim.value || null);
          setAttr(doc, id, "data-anim-trigger", anim.value && trigger.value === "scroll" ? "scroll" : null);
          setStyles(doc, id, anim.value ? animationVars({ duration: duration.value, delay: delay.value, easing: easing.value, iterations: it }) : { "--anim-duration": "", "--anim-delay": "", "--anim-easing": "", "--anim-iterations": "" });
        }
        return { select: ids, keepSelection: true };
      });
      if (anim.value) setTimeout(() => ctx.canvas.frame?.send({ type: "replay", id: ids[0] }), 250);
    };
    for (const c of [anim, trigger, easing]) c.addEventListener("change", apply);
    for (const c of [duration, delay, iterations]) c.addEventListener("change", apply);
    const hover = selectEl([["", "None"], ...Object.keys(HOVER_EFFECTS).map((k) => [k, k])], el.getAttribute("data-hover") || "", { id: "anim-hover" });
    hover.addEventListener("change", () => app.editDoc("Set hover effect", (doc) => { for (const id of ids) setAttr(doc, id, "data-hover", hover.value || null); return { select: ids, keepSelection: true }; }));
    const field = (label, c) => h("div", { class: "field" }, h("label", { class: "field-label", for: c.id, text: label }), c);
    return h("div", { class: "section" },
      h("h3", { text: "Entrance animation" }),
      field("Animation", anim), field("Trigger", trigger),
      h("div", { class: "grid2" }, field("Duration (ms)", duration), field("Delay (ms)", delay)),
      h("div", { class: "grid2" }, field("Easing", easing), field("Iterations", iterations)),
      h("button", { type: "button", class: "btn small", onclick: () => ctx.canvas.frame?.send({ type: "replay", id: ids[0] }), disabled: !el.getAttribute("data-anim") || null }, icon("play"), h("span", { text: "Replay on the canvas" })),
      h("h3", { text: "Hover transition" }),
      field("Hover effect", hover));
  }

  keyframesEditor() {
    const ctx = this.ctx;
    const app = ctx.app;
    const list = h("ul", { class: "list" });
    for (const kf of app.project.settings.keyframes) {
      list.append(h("li", { class: "list-row" }, h("span", { class: "name", text: `${kf.name} (${kf.stops.length} stops)` }),
        iconButton("trash", `Delete keyframes ${kf.name}`, () => app.editSettings("Delete keyframes", (s) => { s.keyframes = s.keyframes.filter((k) => k.name !== kf.name); }), { class: "small danger" })));
    }
    const name = h("input", { type: "text", id: "kf-name", placeholder: "wiggle", autocomplete: "off" });
    const stops = h("textarea", { id: "kf-stops", rows: "4", spellcheck: "false" });
    stops.value = "0: transform: rotate(0deg)\n50: transform: rotate(4deg)\n100: transform: rotate(0deg)";
    const err = h("p", { class: "hint", role: "status" });
    const add = () => {
      const parsed = stops.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const m = /^(\d{1,3})\s*%?\s*:\s*(.+)$/.exec(l); return m ? { offset: Number(m[1]), css: m[2] } : { offset: NaN, css: l }; });
      const r = validateKeyframes({ name: name.value.trim(), stops: parsed });
      if (!r.ok) { err.textContent = r.error; err.classList.add("error"); return; }
      app.editSettings("Add keyframes", (s) => { s.keyframes = [...s.keyframes.filter((k) => k.name !== r.value.name), r.value]; });
      err.textContent = `Added “${r.value.name}”. Choose it in Animation above.`;
      err.classList.remove("error");
    };
    return h("details", { class: "section" }, h("summary", {}, "Custom keyframes"), list,
      h("div", { class: "field" }, h("label", { class: "field-label", for: "kf-name", text: "Name" }), name),
      h("div", { class: "field" }, h("label", { class: "field-label", for: "kf-stops", text: "Stops (one per line: percent: properties)" }), stops),
      h("button", { type: "button", class: "btn small", onclick: add }, "Add keyframes"), err);
  }
}
