// Pure editing operations on the working document. Every element the visual tools touch
// carries a data-se-id; operations look elements up by that id, validate the change
// against the content rules, mutate the document and report what changed.

import { ID_ATTR, VOID_TAGS, elementChildren, elementsOf, findById, freshIds, serializeNode, tagOf, NODE } from "./html.js";
import { parseFragment } from "./dom.js";
import { canContain, RETAG_ALLOWED, retagOptions } from "./rules.js";

export class ModelError extends Error {}

export const POSITIONS = ["before", "after", "inside", "inside-start"];
const PROTECTED = new Set(["html", "head", "body"]);

export function getEl(doc, id) {
  const el = findById(doc, id);
  if (!el) throw new ModelError(`No element with id ${id}`);
  return el;
}

function rootTagOf(nodes) {
  const el = nodes.find((n) => n.nodeType === NODE.ELEMENT);
  if (el) return tagOf(el);
  return nodes.some((n) => n.nodeType === NODE.TEXT && /\S/.test(n.data)) ? "#text" : null;
}

function parentAndRef(target, position) {
  if (position === "before") return { parent: target.parentNode, ref: target };
  if (position === "after") return { parent: target.parentNode, ref: target.nextSibling };
  if (position === "inside") return { parent: target, ref: null };
  if (position === "inside-start") return { parent: target, ref: target.firstChild };
  throw new ModelError(`Unknown position ${position}`);
}

/** Check that every element in nodes may live inside parent. */
export function canInsert(parent, nodes) {
  const ptag = tagOf(parent);
  if (!ptag || ptag === "html" || ptag === "head") return false;
  for (const n of nodes) {
    if (n.nodeType === NODE.ELEMENT && !canContain(ptag, tagOf(n))) return false;
    if (n.nodeType === NODE.TEXT && /\S/.test(n.data) && !canContain(ptag, "#text") && !["body", "div", "section"].includes(ptag)) return false;
  }
  return true;
}

function indentFor(parent) {
  let depth = 0;
  for (let n = parent; n && tagOf(n) !== "body" && n.parentNode; n = n.parentNode) depth += 1;
  return "  ".repeat(depth + 1);
}

function isBlockish(node) {
  return node.nodeType === NODE.ELEMENT && !canContain("p", tagOf(node));
}

/**
 * Insert nodes relative to a target, adding newline + indentation text so the code view
 * stays readable. Returns the inserted element nodes.
 */
export function insertNodes(doc, nodes, target, position) {
  const { parent, ref } = parentAndRef(target, position);
  if (!parent) throw new ModelError("The target has no parent");
  if (!canInsert(parent, nodes)) throw new ModelError(`A <${rootTagOf(nodes) || "?"}> cannot go inside <${tagOf(parent)}>`);
  const pretty = nodes.some(isBlockish) && !["p", "span", "a", "button", "li", "td", "th"].includes(tagOf(parent));
  const indent = indentFor(parent);
  let before = ref;
  const inserted = [];
  for (const node of nodes) {
    if (pretty && node.nodeType === NODE.ELEMENT) parent.insertBefore(doc.createTextNode(`\n${indent}`), before);
    parent.insertBefore(node, before);
    if (node.nodeType === NODE.ELEMENT) inserted.push(node);
  }
  if (pretty && !before) parent.insertBefore(doc.createTextNode(`\n${indent.slice(2)}`), null);
  return inserted;
}

function removeWithWhitespace(el) {
  const prev = el.previousSibling;
  if (prev && prev.nodeType === NODE.TEXT && !/\S/.test(prev.data) && prev.data.includes("\n")) prev.parentNode.removeChild(prev);
  el.parentNode.removeChild(el);
}

/** Parse markup and insert it; returns the ids of the new top-level elements. */
export function insertHTML(doc, html, targetId, position, counter) {
  if (!POSITIONS.includes(position)) throw new ModelError(`Unknown position ${position}`);
  const target = getEl(doc, targetId);
  if (position !== "inside" && position !== "inside-start" && PROTECTED.has(tagOf(target))) throw new ModelError("Cannot insert outside the page body");
  const nodes = parseFragment(doc, html).filter((n) => n.nodeType === NODE.ELEMENT || (n.nodeType === NODE.TEXT && /\S/.test(n.data)) || n.nodeType === NODE.COMMENT);
  if (!nodes.length) throw new ModelError("Nothing to insert");
  for (const n of nodes) if (n.nodeType === NODE.ELEMENT) clearIds(n);
  const inserted = insertNodes(doc, nodes, target, position);
  for (const el of inserted) freshIds(doc, el, counter);
  return inserted.map((el) => el.getAttribute(ID_ATTR));
}

function clearIds(el) {
  for (const sub of elementsOf(el, true)) sub.removeAttribute(ID_ATTR);
}

/** Sort ids into document order and drop any whose ancestor is also selected. */
export function topLevel(doc, ids) {
  const els = [...new Set(ids)].map((id) => getEl(doc, id));
  const order = elementsOf(doc.body, true);
  const set = new Set(els);
  return els
    .filter((el) => { for (let p = el.parentNode; p; p = p.parentNode) if (set.has(p)) return false; return true; })
    .sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

export function moveElements(doc, ids, targetId, position) {
  if (!POSITIONS.includes(position)) throw new ModelError(`Unknown position ${position}`);
  const els = topLevel(doc, ids);
  if (!els.length) throw new ModelError("Nothing selected");
  const target = getEl(doc, targetId);
  for (const el of els) {
    if (PROTECTED.has(tagOf(el))) throw new ModelError("The page body cannot be moved");
    if (el === target || el.contains(target)) throw new ModelError("An element cannot be moved into itself");
  }
  if ((position === "before" || position === "after") && PROTECTED.has(tagOf(target))) throw new ModelError("Cannot move outside the page body");
  const { parent } = parentAndRef(target, position);
  if (!canInsert(parent, els)) throw new ModelError(`A <${tagOf(els[0])}> cannot go inside <${tagOf(parent)}>`);
  // Detach first (keeping the target's position valid), then insert.
  for (const el of els) removeWithWhitespace(el);
  insertNodes(doc, els, target, position);
  return els.map((el) => el.getAttribute(ID_ATTR));
}

export function deleteElements(doc, ids) {
  const els = topLevel(doc, ids);
  for (const el of els) if (PROTECTED.has(tagOf(el))) throw new ModelError("The page body cannot be deleted");
  const parents = els.map((el) => el.parentNode);
  for (const el of els) removeWithWhitespace(el);
  return parents.map((p) => p.getAttribute && p.getAttribute(ID_ATTR)).filter(Boolean);
}

export function duplicateElements(doc, ids, counter) {
  const els = topLevel(doc, ids);
  const out = [];
  for (const el of els) {
    if (PROTECTED.has(tagOf(el))) throw new ModelError("The page body cannot be duplicated");
    const copy = el.cloneNode(true);
    clearIds(copy);
    copy.removeAttribute("id");
    insertNodes(doc, [copy], el, "after");
    freshIds(doc, copy, counter);
    out.push(copy.getAttribute(ID_ATTR));
  }
  return out;
}

export const WRAPPERS = {
  container: { tag: "div", className: "container" },
  row: { tag: "div", className: "row" },
  section: { tag: "section", className: "py-5" },
  div: { tag: "div", className: "" },
  group: { tag: "div", className: "" },
};

/**
 * Wrap elements. Siblings of one parent are wrapped together (in document order) at the
 * first one's position; otherwise each is wrapped separately. Returns wrapper ids.
 */
export function wrapElements(doc, ids, kind, counter) {
  const spec = WRAPPERS[kind];
  if (!spec) throw new ModelError(`Unknown wrapper ${kind}`);
  const els = topLevel(doc, ids);
  if (!els.length) throw new ModelError("Nothing selected");
  for (const el of els) if (PROTECTED.has(tagOf(el))) throw new ModelError("The page body cannot be wrapped");
  const sameParent = els.every((el) => el.parentNode === els[0].parentNode);
  const groups = sameParent ? [els] : els.map((el) => [el]);
  const result = [];
  for (const group of groups) {
    const parent = group[0].parentNode;
    const wrapper = doc.createElement(spec.tag);
    if (spec.className) wrapper.setAttribute("class", spec.className);
    if (!canContain(tagOf(parent), spec.tag) || group.some((el) => !canContain(spec.tag, tagOf(el)))) {
      throw new ModelError(`Cannot wrap <${tagOf(group[0])}> in <${spec.tag}> here`);
    }
    parent.insertBefore(wrapper, group[0]);
    for (const el of group) {
      const prev = el.previousSibling;
      if (prev && prev !== wrapper && prev.nodeType === NODE.TEXT && !/\S/.test(prev.data)) parent.removeChild(prev);
      wrapper.appendChild(doc.createTextNode(`\n${indentFor(wrapper)}`));
      wrapper.appendChild(el);
    }
    wrapper.appendChild(doc.createTextNode(`\n${indentFor(wrapper).slice(2)}`));
    freshIds(doc, wrapper, counter);
    result.push(wrapper.getAttribute(ID_ATTR));
  }
  return result;
}

/** Replace an element with its children. Returns the ids of the element children. */
export function unwrapElement(doc, id) {
  const el = getEl(doc, id);
  if (PROTECTED.has(tagOf(el))) throw new ModelError("The page body cannot be unwrapped");
  const parent = el.parentNode;
  const kids = [...el.childNodes];
  if (!canInsert(parent, kids)) throw new ModelError(`The content of <${tagOf(el)}> cannot go directly inside <${tagOf(parent)}>`);
  for (const kid of kids) parent.insertBefore(kid, el);
  parent.removeChild(el);
  return kids.filter((k) => k.nodeType === NODE.ELEMENT).map((k) => k.getAttribute(ID_ATTR));
}

/** Tags this element can change into without breaking its parent's or children's content rules. */
export function retagChoices(el) {
  const tag = tagOf(el);
  if (PROTECTED.has(tag)) return [];
  const parent = tagOf(el.parentNode);
  const kids = [...el.childNodes].filter((k) => k.nodeType === NODE.ELEMENT).map(tagOf);
  return retagOptions(tag).filter((t) => canContain(parent, t) && kids.every((k) => canContain(t, k)));
}

/** Change an element's tag, keeping attributes, children and its editor id. */
export function retagElement(doc, id, newTag) {
  const tag = String(newTag || "").toLowerCase();
  const el = getEl(doc, id);
  const old = tagOf(el);
  if (old === tag) return id;
  if (PROTECTED.has(old)) throw new ModelError("This element cannot change type");
  if (!RETAG_ALLOWED.has(tag) || !retagOptions(old).includes(tag)) throw new ModelError(`<${old}> cannot become <${tag}>`);
  if (!canContain(tagOf(el.parentNode), tag)) throw new ModelError(`A <${tag}> cannot go inside <${tagOf(el.parentNode)}>`);
  for (const kid of el.childNodes) {
    if (kid.nodeType === NODE.ELEMENT && !canContain(tag, tagOf(kid))) throw new ModelError(`<${tag}> cannot contain the <${tagOf(kid)}> inside this element`);
  }
  const next = doc.createElement(tag);
  for (let i = 0; i < el.attributes.length; i += 1) next.setAttribute(el.attributes[i].name, el.attributes[i].value);
  if (tag !== "a") next.removeAttribute("href");
  if (tag !== "button") next.removeAttribute("type");
  while (el.firstChild) next.appendChild(el.firstChild);
  el.parentNode.replaceChild(next, el);
  return id;
}

// --- attributes, classes, styles -----------------------------------------------------

const ATTR_NAME = /^[a-zA-Z_:][-a-zA-Z0-9_:.]{0,63}$/;

export function setAttr(doc, id, name, value) {
  const el = getEl(doc, id);
  const key = String(name || "").trim();
  if (!ATTR_NAME.test(key)) throw new ModelError(`"${key}" is not a valid attribute name`);
  if (key.toLowerCase() === ID_ATTR) throw new ModelError("That attribute is reserved for the editor");
  if (value === null || value === undefined || value === false) el.removeAttribute(key);
  else el.setAttribute(key, value === true ? "" : String(value));
}

export function classesOf(el) {
  return (el.getAttribute("class") || "").split(/\s+/).filter(Boolean);
}

const CLASS_NAME = /^-?[_a-zA-Z0-9][-_a-zA-Z0-9:/.@[\]%]*$/;

export function isValidClass(name) {
  return typeof name === "string" && name.length <= 100 && CLASS_NAME.test(name);
}

export function setClasses(doc, id, classes) {
  const el = getEl(doc, id);
  const list = [...new Set(classes.map((c) => String(c).trim()).filter(Boolean))];
  for (const c of list) if (!isValidClass(c)) throw new ModelError(`"${c}" is not a valid class name`);
  if (list.length) el.setAttribute("class", list.join(" "));
  else el.removeAttribute("class");
}

export function toggleClass(doc, id, name, force) {
  const el = getEl(doc, id);
  const list = classesOf(el);
  const has = list.includes(name);
  const want = force === undefined ? !has : Boolean(force);
  if (want && !has) list.push(name);
  setClasses(doc, id, want ? list : list.filter((c) => c !== name));
}

/** Replace any class matching pattern (e.g. /^text-(start|center|end)$/) with next (or none). */
export function replaceClassFamily(doc, id, pattern, next) {
  const el = getEl(doc, id);
  const list = classesOf(el).filter((c) => !pattern.test(c));
  if (next) list.push(next);
  setClasses(doc, id, list);
}

/** Parse a style attribute into [{prop, value, important}] keeping order. */
export function parseStyle(text) {
  const out = [];
  const src = String(text || "");
  let depth = 0;
  let quote = "";
  let cur = "";
  const flush = () => {
    const i = cur.indexOf(":");
    if (i > 0) {
      const rawProp = cur.slice(0, i).trim();
      const prop = rawProp.startsWith("--") ? rawProp : rawProp.toLowerCase();
      let value = cur.slice(i + 1).trim();
      let important = false;
      if (/!\s*important$/i.test(value)) { important = true; value = value.replace(/!\s*important$/i, "").trim(); }
      if (/^(--[\w-]+|-?[a-z][a-z0-9-]*)$/.test(prop) && value) {
        const existing = out.findIndex((d) => d.prop === prop);
        if (existing >= 0) out.splice(existing, 1);
        out.push({ prop, value, important });
      }
    }
    cur = "";
  };
  for (const ch of src) {
    if (quote) { cur += ch; if (ch === quote) quote = ""; continue; }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === "(") depth += 1;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === ";" && depth === 0) { flush(); continue; }
    cur += ch;
  }
  flush();
  return out;
}

export function serializeStyle(list) {
  return list.map((d) => `${d.prop}: ${d.value}${d.important ? " !important" : ""}`).join("; ");
}

const STYLE_VALUE_FORBIDDEN = /[;{}<>]|\/\*|expression\s*\(|javascript:/i;

export function isSafeStyleValue(value) {
  return typeof value === "string" && value.length <= 500 && !STYLE_VALUE_FORBIDDEN.test(value) && !/[\u0000-\u001f]/.test(value);
}

export function getStyle(el, prop) {
  const d = parseStyle(el.getAttribute("style")).find((x) => x.prop === prop);
  return d ? d.value : "";
}

/** Set (or with an empty value, remove) inline style properties. */
export function setStyles(doc, id, props) {
  const el = getEl(doc, id);
  const list = parseStyle(el.getAttribute("style"));
  for (const [prop, raw] of Object.entries(props)) {
    const name = String(prop).trim();
    if (!/^(--[\w-]+|-?[a-z][a-z0-9-]*)$/.test(name)) throw new ModelError(`"${name}" is not a CSS property`);
    const value = raw === null || raw === undefined ? "" : String(raw).trim();
    const i = list.findIndex((d) => d.prop === name);
    if (!value) { if (i >= 0) list.splice(i, 1); continue; }
    if (!isSafeStyleValue(value)) throw new ModelError(`"${value}" is not an allowed value for ${name}`);
    if (i >= 0) list[i] = { prop: name, value, important: false };
    else list.push({ prop: name, value, important: false });
  }
  if (list.length) el.setAttribute("style", serializeStyle(list));
  else el.removeAttribute("style");
}

// --- text ---------------------------------------------------------------------------

export function setText(doc, id, text) {
  const el = getEl(doc, id);
  if (VOID_TAGS.has(tagOf(el))) throw new ModelError("This element has no text");
  const value = String(text ?? "").replace(/\r\n?/g, "\n").slice(0, 20000);
  while (el.firstChild) el.removeChild(el.firstChild);
  if (value) el.appendChild(doc.createTextNode(value));
}

const RICH_TAGS = new Set(["strong", "b", "em", "i", "a", "br", "u", "code", "mark", "small", "span", "s", "sub", "sup"]);

export function isSafeHref(href) {
  const v = String(href || "").trim();
  if (!v || v.length > 2000 || /[\u0000-\u001f\s]/.test(v)) return false;
  if (/^(https?:|mailto:|tel:)/i.test(v)) return true;
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return false; // javascript:, data:, vbscript: ...
  return /^[#./a-zA-Z0-9_?=&%~-]/.test(v);
}

/** Keep only simple inline formatting (bold, italic, links, line breaks) from rich text. */
export function sanitizeRich(doc, html) {
  const nodes = parseFragment(doc, String(html ?? "").slice(0, 50000));
  const out = [];
  const clean = (node) => {
    if (node.nodeType === NODE.TEXT) return [doc.createTextNode(node.data)];
    if (node.nodeType !== NODE.ELEMENT) return [];
    const tag = tagOf(node);
    const kids = [...node.childNodes].flatMap(clean);
    if (!RICH_TAGS.has(tag) || (tag === "span" && !node.getAttribute("class"))) return kids;
    const el = doc.createElement(tag);
    if (tag === "a") {
      const href = node.getAttribute("href");
      if (!isSafeHref(href)) return kids;
      el.setAttribute("href", href.trim());
    }
    if (tag === "span") {
      const cls = classesOf(node).filter(isValidClass);
      if (cls.length) el.setAttribute("class", cls.join(" "));
    }
    for (const k of kids) el.appendChild(k);
    return [el];
  };
  for (const n of nodes) out.push(...clean(n));
  return out;
}

export function setRichText(doc, id, html, counter) {
  const el = getEl(doc, id);
  const nodes = sanitizeRich(doc, html);
  while (el.firstChild) el.removeChild(el.firstChild);
  for (const n of nodes) el.appendChild(n);
  for (const kid of elementChildren(el)) freshIds(doc, kid, counter);
}

/** Replace an element's outer HTML (the "Edit HTML" dialog). Returns new top-level ids. */
export function replaceOuterHTML(doc, id, html, counter) {
  const el = getEl(doc, id);
  if (PROTECTED.has(tagOf(el))) throw new ModelError("Edit the page body in the code view");
  const nodes = parseFragment(doc, html).filter((n) => n.nodeType !== NODE.TEXT || /\S/.test(n.data));
  if (!nodes.some((n) => n.nodeType === NODE.ELEMENT)) throw new ModelError("The HTML must contain at least one element");
  const parent = el.parentNode;
  if (!canInsert(parent, nodes)) throw new ModelError(`That markup cannot go inside <${tagOf(parent)}>`);
  const keepId = el.getAttribute(ID_ATTR);
  for (const n of nodes) if (n.nodeType === NODE.ELEMENT) clearIds(n);
  for (const n of nodes) parent.insertBefore(n, el);
  parent.removeChild(el);
  const first = nodes.find((n) => n.nodeType === NODE.ELEMENT);
  if (first && keepId) first.setAttribute(ID_ATTR, keepId);
  const ids = [];
  for (const n of nodes) if (n.nodeType === NODE.ELEMENT) { freshIds(doc, n, counter); ids.push(n.getAttribute(ID_ATTR)); }
  return ids;
}

// --- moving between siblings and keyboard drag ----------------------------------------

export function moveSibling(doc, id, direction) {
  const el = getEl(doc, id);
  if (PROTECTED.has(tagOf(el))) throw new ModelError("The page body cannot be moved");
  const sib = direction < 0 ? el.previousElementSibling : el.nextElementSibling;
  if (!sib) return false;
  removeWithWhitespace(el);
  insertNodes(doc, [el], sib, direction < 0 ? "before" : "after");
  return true;
}

/**
 * Every place the given elements could be dropped, in document order. A slot is
 * { parentId, index } meaning "insert before the index-th element child of parent"
 * (index === child count means at the end).
 */
export function dropSlots(doc, ids) {
  const els = topLevel(doc, ids);
  const slots = [];
  const visit = (parent) => {
    const kids = elementChildren(parent).filter((k) => !els.includes(k));
    const ok = canInsert(parent, els);
    for (let i = 0; i <= kids.length; i += 1) {
      if (ok) slots.push({ parentId: parent.getAttribute(ID_ATTR), index: i, depth: depthOf(parent) });
      if (i < kids.length && !VOID_TAGS.has(tagOf(kids[i]))) visit(kids[i]);
    }
  };
  if (doc.body) visit(doc.body);
  return slots;
}

function depthOf(el) {
  let d = 0;
  for (let n = el; n && tagOf(n) !== "body"; n = n.parentNode) d += 1;
  return d;
}

/** The slot an element currently occupies, as found in dropSlots(). */
export function currentSlot(doc, ids, slots) {
  const els = topLevel(doc, ids);
  const first = els[0];
  const parent = first.parentNode;
  const kids = elementChildren(parent).filter((k) => !els.includes(k) || k === first);
  const index = kids.indexOf(first);
  return slots.findIndex((s) => s.parentId === parent.getAttribute(ID_ATTR) && s.index === index);
}

export function moveToSlot(doc, ids, slot) {
  const parent = getEl(doc, slot.parentId);
  const els = topLevel(doc, ids);
  const kids = elementChildren(parent).filter((k) => !els.includes(k));
  const ref = kids[slot.index];
  if (ref) return moveElements(doc, ids, ref.getAttribute(ID_ATTR), "before");
  return moveElements(doc, ids, slot.parentId, "inside");
}

/** A short description of an element for labels and announcements. */
export function describe(el) {
  if (!el) return "";
  const tag = tagOf(el);
  const label = el.getAttribute("data-se-label");
  if (label) return `${label} (${tag})`;
  const id = el.getAttribute("id");
  const cls = classesOf(el).slice(0, 2).join(".");
  const hasKids = [...el.childNodes].some((k) => k.nodeType === NODE.ELEMENT);
  const text = hasKids ? "" : (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 24);
  return `${tag}${id ? `#${id}` : ""}${cls ? `.${cls}` : ""}${text ? ` “${text}”` : ""}`;
}

export function outerHTMLClean(el) {
  return serializeNode(el, { strip: "ids" });
}

// --- z-order for positioned elements --------------------------------------------------

export function setZOrder(doc, id, action) {
  const el = getEl(doc, id);
  const siblings = elementChildren(el.parentNode);
  const zOf = (e) => Number.parseInt(parseStyle(e.getAttribute("style")).find((d) => d.prop === "z-index")?.value, 10) || 0;
  const zs = siblings.filter((s) => s !== el).map(zOf);
  const max = zs.length ? Math.max(...zs) : 0;
  const min = zs.length ? Math.min(...zs) : 0;
  const z = zOf(el);
  const next = { front: max + 1, back: min - 1, forward: z + 1, backward: z - 1 }[action];
  if (next === undefined) throw new ModelError(`Unknown z-order action ${action}`);
  setStyles(doc, id, { "z-index": String(next) });
  return next;
}
