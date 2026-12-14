// HTML serialisation and editor-id helpers. Works on real DOM documents (DOMParser)
// and on the minimal DOM in minidom.js, using only a small shared subset of the DOM API.

export const VOID_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr", "param", "keygen",
]);
export const RAW_TEXT_TAGS = new Set(["script", "style", "xmp", "iframe", "noembed", "noframes", "plaintext"]);
export const ID_ATTR = "data-se-id";
export const EDITOR_ATTR_PREFIX = "data-se-";

const ELEMENT = 1;
const TEXT = 3;
const COMMENT = 8;
const DOCUMENT = 9;
const DOCTYPE = 10;
const FRAGMENT = 11;

export function escapeText(text) {
  return String(text).replace(/&/g, "&amp;").replace(/ /g, "&nbsp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function escapeAttr(text) {
  return String(text).replace(/&/g, "&amp;").replace(/ /g, "&nbsp;").replace(/"/g, "&quot;");
}

/** Escape any string for use inside HTML text or a double-quoted attribute. */
export function escapeHTML(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function tagOf(node) {
  return node && node.nodeType === ELEMENT ? String(node.localName || node.tagName || "").toLowerCase() : "";
}

function keepAttr(name, strip) {
  if (!strip) return true;
  if (strip === "ids") return name !== ID_ATTR;
  if (strip === "editor") return !name.startsWith(EDITOR_ATTR_PREFIX);
  return true;
}

function childrenOf(node) {
  // <template> in a real DOM keeps its children in .content.
  if (node.nodeType === ELEMENT && tagOf(node) === "template" && node.content && node.content.childNodes) {
    return node.content.childNodes;
  }
  return node.childNodes || [];
}

/**
 * Serialise a node (and its subtree) as HTML.
 * opts.strip: false | "ids" (drop data-se-id) | "editor" (drop every data-se-* attribute)
 */
export function serializeNode(node, opts = {}) {
  const out = [];
  write(node, opts.strip || false, out);
  return out.join("");
}

function write(node, strip, out) {
  switch (node.nodeType) {
    case ELEMENT: {
      const tag = node.localName || String(node.tagName).toLowerCase();
      const lower = tag.toLowerCase();
      out.push("<", tag);
      const attrs = node.attributes;
      for (let i = 0; i < attrs.length; i += 1) {
        const { name, value } = attrs[i];
        if (!keepAttr(name, strip)) continue;
        out.push(" ", name, '="', escapeAttr(value), '"');
      }
      out.push(">");
      if (VOID_TAGS.has(lower) && !isForeign(node)) return;
      const kids = childrenOf(node);
      if (RAW_TEXT_TAGS.has(lower) && !isForeign(node)) {
        for (let i = 0; i < kids.length; i += 1) if (kids[i].nodeType === TEXT) out.push(kids[i].data);
      } else {
        for (let i = 0; i < kids.length; i += 1) write(kids[i], strip, out);
      }
      out.push("</", tag, ">");
      return;
    }
    case TEXT:
      out.push(escapeText(node.data));
      return;
    case COMMENT:
      out.push("<!--", node.data, "-->");
      return;
    case DOCTYPE:
      out.push("<!DOCTYPE ", node.name || "html", ">");
      return;
    case DOCUMENT:
    case FRAGMENT: {
      const kids = node.childNodes;
      for (let i = 0; i < kids.length; i += 1) {
        write(kids[i], strip, out);
        if (node.nodeType === DOCUMENT && kids[i].nodeType === DOCTYPE) out.push("\n");
      }
      return;
    }
    default:
  }
}

function isForeign(node) {
  const ns = node.namespaceURI;
  return Boolean(ns) && ns !== "http://www.w3.org/1999/xhtml";
}

/** Serialise a whole document: doctype + <html>. */
export function serializeDocument(doc, opts = {}) {
  let html = serializeNode(doc, opts);
  if (!doc.doctype) html = `<!DOCTYPE html>\n${html}`;
  return html.endsWith("\n") ? html : `${html}\n`;
}

export function innerHTMLOf(el, opts = {}) {
  const kids = childrenOf(el);
  let html = "";
  for (let i = 0; i < kids.length; i += 1) html += serializeNode(kids[i], opts);
  return html;
}

/** Elements in document order below root (root included when includeRoot). */
export function elementsOf(root, includeRoot = false) {
  const list = [];
  if (includeRoot && root.nodeType === ELEMENT) list.push(root);
  const stack = [];
  const kids = childrenOf(root);
  for (let i = kids.length - 1; i >= 0; i -= 1) stack.push(kids[i]);
  while (stack.length) {
    const node = stack.pop();
    if (node.nodeType !== ELEMENT) continue;
    list.push(node);
    const sub = childrenOf(node);
    for (let i = sub.length - 1; i >= 0; i -= 1) stack.push(sub[i]);
  }
  return list;
}

export function elementChildren(el) {
  const out = [];
  const kids = childrenOf(el);
  for (let i = 0; i < kids.length; i += 1) if (kids[i].nodeType === ELEMENT) out.push(kids[i]);
  return out;
}

/** Highest numeric editor id in a subtree, so new ids never collide. */
export function maxEditorId(root) {
  let max = 0;
  for (const el of elementsOf(root, true)) {
    const m = /^e(\d+)$/.exec(el.getAttribute(ID_ATTR) || "");
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max;
}

/**
 * Give every element under root (root included) a unique data-se-id.
 * Existing unique ids are kept; duplicates (from copy/paste of id'd markup) are replaced.
 */
export function assignIds(root, counter, seen = new Set()) {
  for (const el of elementsOf(root, true)) {
    const tag = tagOf(el);
    if (tag === "html" || tag === "head" || inHead(el)) continue;
    const current = el.getAttribute(ID_ATTR);
    if (current && /^e\d+$/.test(current) && !seen.has(current)) {
      seen.add(current);
      continue;
    }
    counter.next += 1;
    const id = `e${counter.next}`;
    el.setAttribute(ID_ATTR, id);
    seen.add(id);
  }
  return seen;
}

/** Give ids to root's subtree, keeping its own ids unless they clash with ids elsewhere in doc. */
export function freshIds(doc, root, counter) {
  const seen = new Set();
  for (const el of elementsOf(doc.body || doc, true)) {
    if (root === el || root.contains(el)) continue;
    const id = el.getAttribute(ID_ATTR);
    if (id) seen.add(id);
  }
  assignIds(root, counter, seen);
}

function inHead(el) {
  for (let n = el.parentNode; n; n = n.parentNode) if (tagOf(n) === "head") return true;
  return false;
}

/** Remove editor attributes from a subtree in place. */
export function stripEditorAttrs(root, mode = "editor") {
  for (const el of elementsOf(root, true)) {
    const names = [];
    for (let i = 0; i < el.attributes.length; i += 1) names.push(el.attributes[i].name);
    for (const name of names) if (!keepAttr(name, mode)) el.removeAttribute(name);
  }
}

/** Remove data-se-* attributes from an HTML string without parsing (for already-serialised output). */
export function stripIdsFromString(html) {
  return String(html).replace(/\sdata-se-id="[^"]*"/g, "");
}

export function findById(doc, id) {
  if (!id || typeof id !== "string") return null;
  const root = doc.body || doc.documentElement || doc;
  for (const el of elementsOf(root, true)) if (el.getAttribute(ID_ATTR) === id) return el;
  return null;
}

/** Child-index path from body to el, for restoring a selection after a re-parse. */
export function nodePath(el) {
  const path = [];
  for (let n = el; n && n.parentNode && tagOf(n) !== "body"; n = n.parentNode) {
    path.unshift(elementChildren(n.parentNode).indexOf(n));
  }
  return path;
}

export function resolvePath(doc, path) {
  let n = doc.body;
  for (const i of path || []) {
    const kids = n ? elementChildren(n) : [];
    n = kids[i];
    if (!n) return null;
  }
  return n || null;
}

export const NODE = { ELEMENT, TEXT, COMMENT, DOCUMENT, DOCTYPE, FRAGMENT };
