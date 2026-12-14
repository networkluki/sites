// A small DOM and forgiving HTML parser, used only where DOMParser does not exist
// (Node unit tests). The browser always uses DOMParser. It implements the subset of the
// DOM API the core modules use, and the common tree-construction rules (implied
// html/head/body, implied end tags for p/li/dt/dd/option/tr/td, void and raw-text
// elements, foreign SVG content with self-closing tags).

import { VOID_TAGS, serializeNode, innerHTMLOf } from "./html.js";

const HTML_NS = "http://www.w3.org/1999/xhtml";
const SVG_NS = "http://www.w3.org/2000/svg";
const MATH_NS = "http://www.w3.org/1998/Math/MathML";

const RAW = new Set(["script", "style", "xmp", "iframe", "noembed", "noframes"]);
const RCDATA = new Set(["textarea", "title"]);
const HEAD_ONLY = new Set(["base", "link", "meta", "title", "style", "script", "noscript", "template"]);
const P_CLOSERS = new Set([
  "address", "article", "aside", "blockquote", "center", "details", "dialog", "dir", "div", "dl", "fieldset",
  "figcaption", "figure", "footer", "form", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hgroup", "hr", "main",
  "menu", "nav", "ol", "p", "pre", "section", "summary", "table", "ul", "li", "dd", "dt", "listing", "plaintext", "search",
]);
const SCOPE_BOUNDARY = new Set(["applet", "caption", "html", "table", "td", "th", "marquee", "object", "template"]);
const HEADINGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);
const TABLE_PARTS = new Set(["table", "tbody", "thead", "tfoot", "tr", "td", "th", "caption", "colgroup"]);

const ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", copy: "©", reg: "®", trade: "™",
  mdash: "—", ndash: "–", hellip: "…", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", middot: "·",
  times: "×", divide: "÷", euro: "€", pound: "£", yen: "¥", cent: "¢", larr: "←", rarr: "→", uarr: "↑",
  darr: "↓", harr: "↔", bull: "•", deg: "°", laquo: "«", raquo: "»", para: "¶", sect: "§", plusmn: "±",
  frac12: "½", frac14: "¼", frac34: "¾", eacute: "é", egrave: "è", agrave: "à", aacute: "á", ouml: "ö",
  auml: "ä", uuml: "ü", aring: "å", Aring: "Å", Auml: "Ä", Ouml: "Ö", szlig: "ß", ccedil: "ç", ntilde: "ñ",
  star: "☆", check: "✓", hearts: "♥", zwj: "‍", zwnj: "‌", shy: "­", thinsp: " ",
  ensp: " ", emsp: " ", minus: "−", prime: "′", Prime: "″", dagger: "†", infin: "∞", le: "≤", ge: "≥",
};

export function decodeEntities(text) {
  if (!text.includes("&")) return text;
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);?/gi, (match, body) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return "�";
      return String.fromCodePoint(code);
    }
    return Object.prototype.hasOwnProperty.call(ENTITIES, body) && match.endsWith(";") ? ENTITIES[body] : match;
  });
}

// --- DOM ---------------------------------------------------------------------------

class Node {
  constructor(nodeType, ownerDocument) {
    this.nodeType = nodeType;
    this.ownerDocument = ownerDocument;
    this.parentNode = null;
    this.childNodes = [];
  }

  get parentElement() {
    return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
  }

  get firstChild() { return this.childNodes[0] || null; }
  get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }

  get nextSibling() {
    if (!this.parentNode) return null;
    const list = this.parentNode.childNodes;
    return list[list.indexOf(this) + 1] || null;
  }

  get previousSibling() {
    if (!this.parentNode) return null;
    const list = this.parentNode.childNodes;
    const i = list.indexOf(this);
    return i > 0 ? list[i - 1] : null;
  }

  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get firstElementChild() { return this.children[0] || null; }
  get lastElementChild() { const c = this.children; return c[c.length - 1] || null; }
  get childElementCount() { return this.children.length; }

  get nextElementSibling() {
    for (let n = this.nextSibling; n; n = n.nextSibling) if (n.nodeType === 1) return n;
    return null;
  }

  get previousElementSibling() {
    for (let n = this.previousSibling; n; n = n.previousSibling) if (n.nodeType === 1) return n;
    return null;
  }

  hasChildNodes() { return this.childNodes.length > 0; }

  contains(other) {
    for (let n = other; n; n = n.parentNode) if (n === this) return true;
    return false;
  }

  insertBefore(node, ref) {
    if (node === ref) return node;
    if (node.contains(this)) throw new Error("HierarchyRequestError");
    if (node.nodeType === 11) {
      for (const kid of [...node.childNodes]) this.insertBefore(kid, ref);
      return node;
    }
    if (node.parentNode) node.parentNode.removeChild(node);
    const index = ref ? this.childNodes.indexOf(ref) : -1;
    if (ref && index < 0) throw new Error("NotFoundError");
    if (index < 0) this.childNodes.push(node);
    else this.childNodes.splice(index, 0, node);
    node.parentNode = this;
    adopt(node, this.nodeType === 9 ? this : this.ownerDocument);
    return node;
  }

  appendChild(node) { return this.insertBefore(node, null); }

  removeChild(node) {
    const i = this.childNodes.indexOf(node);
    if (i < 0) throw new Error("NotFoundError");
    this.childNodes.splice(i, 1);
    node.parentNode = null;
    return node;
  }

  replaceChild(node, old) {
    this.insertBefore(node, old);
    return this.removeChild(old);
  }

  remove() { if (this.parentNode) this.parentNode.removeChild(this); }

  before(...nodes) { for (const n of nodes) this.parentNode.insertBefore(typeof n === "string" ? this.ownerDocument.createTextNode(n) : n, this); }

  after(...nodes) {
    let ref = this.nextSibling;
    for (const n of nodes) this.parentNode.insertBefore(typeof n === "string" ? this.ownerDocument.createTextNode(n) : n, ref);
    ref = null;
  }

  replaceWith(...nodes) { this.before(...nodes); this.remove(); }

  append(...nodes) { for (const n of nodes) this.appendChild(typeof n === "string" ? this.ownerDocument.createTextNode(n) : n); }

  get textContent() {
    if (this.nodeType === 3 || this.nodeType === 8) return this.data;
    let s = "";
    for (const kid of this.childNodes) if (kid.nodeType !== 8 && kid.nodeType !== 10) s += kid.textContent;
    return s;
  }

  set textContent(value) {
    if (this.nodeType === 3 || this.nodeType === 8) { this.data = String(value); return; }
    for (const kid of this.childNodes) kid.parentNode = null;
    this.childNodes = [];
    if (value !== "" && value != null) this.appendChild(this.ownerDocument.createTextNode(String(value)));
  }

  get nodeValue() { return this.nodeType === 3 || this.nodeType === 8 ? this.data : null; }
}

function adopt(node, doc) {
  node.ownerDocument = doc;
  for (const kid of node.childNodes) adopt(kid, doc);
}

class Text extends Node {
  constructor(data, doc) { super(3, doc); this.data = String(data); }
  get nodeName() { return "#text"; }
  cloneNode() { return new Text(this.data, this.ownerDocument); }
}

class Comment extends Node {
  constructor(data, doc) { super(8, doc); this.data = String(data); }
  get nodeName() { return "#comment"; }
  cloneNode() { return new Comment(this.data, this.ownerDocument); }
}

class DocumentType extends Node {
  constructor(name, doc) { super(10, doc); this.name = name; this.publicId = ""; this.systemId = ""; }
  get nodeName() { return this.name; }
  cloneNode() { return new DocumentType(this.name, this.ownerDocument); }
}

class DocumentFragment extends Node {
  constructor(doc) { super(11, doc); }
  get nodeName() { return "#document-fragment"; }
  cloneNode(deep) {
    const f = new DocumentFragment(this.ownerDocument);
    if (deep) for (const kid of this.childNodes) f.appendChild(kid.cloneNode(true));
    return f;
  }
  querySelector(sel) { return querySelectorAll(this, sel)[0] || null; }
  querySelectorAll(sel) { return querySelectorAll(this, sel); }
}

class ClassList {
  constructor(el) { this.el = el; }
  get list() { return (this.el.getAttribute("class") || "").split(/\s+/).filter(Boolean); }
  contains(c) { return this.list.includes(c); }
  add(...cs) { const l = this.list; for (const c of cs) if (!l.includes(c)) l.push(c); this.el.setAttribute("class", l.join(" ")); }
  remove(...cs) { this.el.setAttribute("class", this.list.filter((c) => !cs.includes(c)).join(" ")); }
  toggle(c, force) {
    const has = this.contains(c);
    const want = force === undefined ? !has : Boolean(force);
    if (want && !has) this.add(c);
    if (!want && has) this.remove(c);
    return want;
  }
  get length() { return this.list.length; }
  item(i) { return this.list[i] ?? null; }
  [Symbol.iterator]() { return this.list[Symbol.iterator](); }
}

class Element extends Node {
  constructor(name, doc, ns = HTML_NS) {
    super(1, doc);
    this.namespaceURI = ns;
    this.localName = ns === HTML_NS ? name.toLowerCase() : name;
    this.attributes = [];
  }

  get tagName() { return this.namespaceURI === HTML_NS ? this.localName.toUpperCase() : this.localName; }
  get nodeName() { return this.tagName; }

  getAttribute(name) {
    const key = this.namespaceURI === HTML_NS ? String(name).toLowerCase() : String(name);
    const a = this.attributes.find((x) => x.name === key);
    return a ? a.value : null;
  }

  setAttribute(name, value) {
    const key = this.namespaceURI === HTML_NS ? String(name).toLowerCase() : String(name);
    if (!/^[^\s"'>/=\u0000-\u001f]+$/.test(key)) throw new Error("InvalidCharacterError");
    const a = this.attributes.find((x) => x.name === key);
    if (a) a.value = String(value);
    else this.attributes.push({ name: key, value: String(value) });
  }

  removeAttribute(name) {
    const key = this.namespaceURI === HTML_NS ? String(name).toLowerCase() : String(name);
    this.attributes = this.attributes.filter((x) => x.name !== key);
  }

  hasAttribute(name) { return this.getAttribute(name) !== null; }
  getAttributeNames() { return this.attributes.map((a) => a.name); }
  toggleAttribute(name, force) {
    const has = this.hasAttribute(name);
    const want = force === undefined ? !has : Boolean(force);
    if (want && !has) this.setAttribute(name, "");
    if (!want && has) this.removeAttribute(name);
    return want;
  }

  get id() { return this.getAttribute("id") || ""; }
  set id(v) { this.setAttribute("id", v); }
  get className() { return this.getAttribute("class") || ""; }
  set className(v) { this.setAttribute("class", v); }
  get classList() { return new ClassList(this); }

  get innerHTML() { return innerHTMLOf(this); }
  get outerHTML() { return serializeNode(this); }

  set innerHTML(html) {
    for (const kid of this.childNodes) kid.parentNode = null;
    this.childNodes = [];
    for (const n of parseFragmentNodes(String(html), this.ownerDocument)) this.appendChild(n);
  }

  cloneNode(deep) {
    const el = new Element(this.localName, this.ownerDocument, this.namespaceURI);
    el.attributes = this.attributes.map((a) => ({ name: a.name, value: a.value }));
    if (deep) for (const kid of this.childNodes) el.appendChild(kid.cloneNode(true));
    return el;
  }

  querySelector(sel) { return querySelectorAll(this, sel)[0] || null; }
  querySelectorAll(sel) { return querySelectorAll(this, sel); }
  getElementsByTagName(tag) { return querySelectorAll(this, tag); }
  matches(sel) { return parseSelectorList(sel).some((s) => matchComplex(this, s)); }
  closest(sel) {
    const list = parseSelectorList(sel);
    for (let n = this; n && n.nodeType === 1; n = n.parentNode) if (list.some((s) => matchComplex(n, s))) return n;
    return null;
  }
}

class Document extends Node {
  constructor() { super(9, null); this.ownerDocument = null; }
  get nodeName() { return "#document"; }
  get documentElement() { return this.childNodes.find((n) => n.nodeType === 1) || null; }
  get doctype() { return this.childNodes.find((n) => n.nodeType === 10) || null; }
  get head() { const h = this.documentElement; return h ? h.children.find((n) => n.localName === "head") || null : null; }
  get body() { const h = this.documentElement; return h ? h.children.find((n) => n.localName === "body") || null : null; }
  get title() { const t = this.querySelector("title"); return t ? t.textContent.trim() : ""; }
  createElement(name) { return new Element(String(name), this); }
  createElementNS(ns, name) { return new Element(String(name), this, ns); }
  createTextNode(data) { return new Text(data, this); }
  createComment(data) { return new Comment(data, this); }
  createDocumentFragment() { return new DocumentFragment(this); }
  importNode(node, deep) { const c = node.cloneNode(deep); adopt(c, this); return c; }
  adoptNode(node) { if (node.parentNode) node.parentNode.removeChild(node); adopt(node, this); return node; }
  querySelector(sel) { return querySelectorAll(this, sel)[0] || null; }
  querySelectorAll(sel) { return querySelectorAll(this, sel); }
  getElementById(id) { return querySelectorAll(this, "*").find((e) => e.getAttribute("id") === id) || null; }
  getElementsByTagName(tag) { return querySelectorAll(this, tag); }
}

// --- selectors (tag, *, #id, .class, [attr], [attr=v|^=|$=|*=|~=], :not(), descendant and child) ----

const selectorCache = new Map();

function parseSelectorList(text) {
  const key = String(text);
  if (selectorCache.has(key)) return selectorCache.get(key);
  const list = splitTop(key, ",").map((part) => parseComplex(part.trim()));
  selectorCache.set(key, list);
  return list;
}

function splitTop(text, sep) {
  const parts = [];
  let depth = 0;
  let quote = "";
  let cur = "";
  for (const ch of text) {
    if (quote) { if (ch === quote) quote = ""; cur += ch; continue; }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === "(" || ch === "[") depth += 1;
    if (ch === ")" || ch === "]") depth -= 1;
    if (ch === sep && depth === 0) { parts.push(cur); cur = ""; continue; }
    cur += ch;
  }
  parts.push(cur);
  return parts;
}

function parseComplex(text) {
  // Returns [{compound, combinator}] from left to right.
  const tokens = [];
  let i = 0;
  let cur = "";
  let depth = 0;
  let quote = "";
  const flush = (comb) => {
    if (cur.trim()) tokens.push({ compound: parseCompound(cur.trim()), combinator: comb });
    cur = "";
  };
  let pending = " ";
  for (; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) { if (ch === quote) quote = ""; cur += ch; continue; }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === "[" || ch === "(") depth += 1;
    if (ch === "]" || ch === ")") depth -= 1;
    if (depth === 0 && (ch === ">" || ch === " " || ch === "+" || ch === "~")) {
      if (cur.trim()) { flush(pending); pending = " "; }
      if (ch !== " ") pending = ch;
      continue;
    }
    cur += ch;
  }
  flush(pending);
  if (!tokens.length) throw new Error(`invalid selector: ${text}`);
  return tokens;
}

function parseCompound(text) {
  const parts = { tag: null, ids: [], classes: [], attrs: [], nots: [] };
  const re = /^(\*|[a-zA-Z][\w-]*)|#([\w-]+)|\.([\w-]+)|\[\s*([\w:-]+)\s*(?:([~^$*|]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\]\s]+)))?\s*\]|:not\(([^)]*)\)/y;
  let pos = 0;
  while (pos < text.length) {
    re.lastIndex = pos;
    const m = re.exec(text);
    if (!m || m[0] === "") throw new Error(`unsupported selector: ${text}`);
    if (m[1] && pos === 0) parts.tag = m[1] === "*" ? null : m[1].toLowerCase();
    else if (m[2]) parts.ids.push(m[2]);
    else if (m[3]) parts.classes.push(m[3]);
    else if (m[4]) parts.attrs.push({ name: m[4].toLowerCase(), op: m[5] || null, value: m[6] ?? m[7] ?? m[8] ?? "" });
    else if (m[9] !== undefined) parts.nots.push(parseCompound(m[9].trim()));
    pos = re.lastIndex;
  }
  return parts;
}

function matchCompound(el, c) {
  if (el.nodeType !== 1) return false;
  if (c.tag && el.localName.toLowerCase() !== c.tag) return false;
  for (const id of c.ids) if (el.getAttribute("id") !== id) return false;
  if (c.classes.length) {
    const cls = (el.getAttribute("class") || "").split(/\s+/);
    for (const k of c.classes) if (!cls.includes(k)) return false;
  }
  for (const a of c.attrs) {
    const v = el.getAttribute(a.name);
    if (v === null) return false;
    if (a.op === "=" && v !== a.value) return false;
    if (a.op === "^=" && !v.startsWith(a.value)) return false;
    if (a.op === "$=" && !v.endsWith(a.value)) return false;
    if (a.op === "*=" && !v.includes(a.value)) return false;
    if (a.op === "~=" && !v.split(/\s+/).includes(a.value)) return false;
    if (a.op === "|=" && v !== a.value && !v.startsWith(`${a.value}-`)) return false;
  }
  for (const n of c.nots) if (matchCompound(el, n)) return false;
  return true;
}

function matchComplex(el, tokens, index = tokens.length - 1) {
  if (!matchCompound(el, tokens[index].compound)) return false;
  if (index === 0) return true;
  const comb = tokens[index].combinator;
  if (comb === ">") return Boolean(el.parentElement) && matchComplex(el.parentElement, tokens, index - 1);
  if (comb === "+") return Boolean(el.previousElementSibling) && matchComplex(el.previousElementSibling, tokens, index - 1);
  if (comb === "~") {
    for (let s = el.previousElementSibling; s; s = s.previousElementSibling) if (matchComplex(s, tokens, index - 1)) return true;
    return false;
  }
  for (let p = el.parentElement; p; p = p.parentElement) if (matchComplex(p, tokens, index - 1)) return true;
  return false;
}

function querySelectorAll(root, sel) {
  const list = parseSelectorList(sel);
  const out = [];
  const visit = (node) => {
    for (const kid of node.childNodes) {
      if (kid.nodeType !== 1) continue;
      if (list.some((s) => matchComplex(kid, s))) out.push(kid);
      visit(kid);
    }
  };
  visit(root);
  return out;
}

// --- tokenizer ----------------------------------------------------------------------

function* tokenize(html) {
  let i = 0;
  const n = html.length;
  while (i < n) {
    const lt = html.indexOf("<", i);
    if (lt < 0) { yield { type: "text", data: html.slice(i) }; return; }
    if (lt > i) yield { type: "text", data: html.slice(i, lt) };
    i = lt;
    if (html.startsWith("<!--", i)) {
      const end = html.indexOf("-->", i + 4);
      const stop = end < 0 ? n : end;
      yield { type: "comment", data: html.slice(i + 4, stop) };
      i = end < 0 ? n : end + 3;
      continue;
    }
    if (html[i + 1] === "!" || html[i + 1] === "?") {
      const end = html.indexOf(">", i);
      const body = html.slice(i + 2, end < 0 ? n : end);
      if (/^doctype/i.test(body)) yield { type: "doctype", name: body.slice(7).trim().split(/\s+/)[0] || "html" };
      else yield { type: "comment", data: body };
      i = end < 0 ? n : end + 1;
      continue;
    }
    if (html[i + 1] === "/" && /[a-zA-Z]/.test(html[i + 2] || "")) {
      const end = html.indexOf(">", i);
      const name = html.slice(i + 2, end < 0 ? n : end).trim().split(/[\s/]/)[0];
      yield { type: "end", name };
      i = end < 0 ? n : end + 1;
      continue;
    }
    if (!/[a-zA-Z]/.test(html[i + 1] || "")) { yield { type: "text", data: "<" }; i += 1; continue; }
    // start tag
    let j = i + 1;
    while (j < n && !/[\s/>]/.test(html[j])) j += 1;
    const name = html.slice(i + 1, j);
    const attrs = [];
    let selfClosing = false;
    while (j < n) {
      while (j < n && /\s/.test(html[j])) j += 1;
      if (html[j] === ">") { j += 1; break; }
      if (html[j] === "/") { if (html[j + 1] === ">") { selfClosing = true; j += 2; break; } j += 1; continue; }
      let k = j;
      while (k < n && !/[\s/>=]/.test(html[k])) k += 1;
      if (k === j) k += 1; // stray character such as a quote: consume it
      const attrName = html.slice(j, k);
      j = k;
      while (j < n && /\s/.test(html[j])) j += 1;
      let value = "";
      if (html[j] === "=") {
        j += 1;
        while (j < n && /\s/.test(html[j])) j += 1;
        const q = html[j];
        if (q === '"' || q === "'") {
          const end = html.indexOf(q, j + 1);
          value = html.slice(j + 1, end < 0 ? n : end);
          j = end < 0 ? n : end + 1;
        } else {
          let e = j;
          while (e < n && !/[\s>]/.test(html[e])) e += 1;
          value = html.slice(j, e);
          j = e;
        }
      }
      attrs.push({ name: attrName, value: decodeEntities(value) });
    }
    yield { type: "start", name, attrs, selfClosing };
    i = j;
    const lower = name.toLowerCase();
    if (RAW.has(lower) || RCDATA.has(lower)) {
      const re = new RegExp(`</${lower}[\\s/>]`, "ig");
      re.lastIndex = i;
      const m = re.exec(html);
      const end = m ? m.index : n;
      const text = html.slice(i, end);
      if (text) yield { type: "rawtext", data: RCDATA.has(lower) ? decodeEntities(text) : text, tag: lower };
      i = end;
    }
  }
}

// --- tree builder -------------------------------------------------------------------

function inScope(stack, tag, extra = []) {
  for (let k = stack.length - 1; k >= 0; k -= 1) {
    const t = stack[k].localName;
    if (t === tag) return k;
    if (SCOPE_BOUNDARY.has(t) || extra.includes(t) || stack[k].namespaceURI !== HTML_NS) return -1;
  }
  return -1;
}

function buildInto(doc, html, fragmentRoot) {
  let htmlEl = null;
  let head = null;
  let body = null;
  const stack = [];
  let mode = fragmentRoot ? "body" : "initial";
  if (fragmentRoot) stack.push(fragmentRoot);

  const ensureHtml = () => {
    if (!htmlEl) { htmlEl = doc.createElement("html"); doc.appendChild(htmlEl); }
    return htmlEl;
  };
  const ensureHead = () => {
    ensureHtml();
    if (!head) { head = doc.createElement("head"); htmlEl.appendChild(head); }
    return head;
  };
  const ensureBody = () => {
    ensureHead();
    if (!body) { body = doc.createElement("body"); htmlEl.appendChild(body); }
    if (mode !== "body") { mode = "body"; stack.length = 0; stack.push(htmlEl, body); }
    return body;
  };
  const current = () => stack[stack.length - 1];
  const popTo = (k) => { stack.length = k; };

  for (const tok of tokenize(html)) {
    if (tok.type === "doctype") {
      if (!fragmentRoot && mode === "initial") doc.appendChild(new DocumentType(tok.name.toLowerCase(), doc));
      continue;
    }
    if (tok.type === "comment") {
      const c = doc.createComment(tok.data);
      if (mode === "initial" && !fragmentRoot) doc.appendChild(c);
      else if (mode === "head") ensureHead().appendChild(c);
      else if (mode === "afterhead") ensureHtml().appendChild(c);
      else (current() || ensureBody()).appendChild(c);
      continue;
    }
    if (tok.type === "rawtext") {
      (stack.length ? current() : ensureBody()).appendChild(doc.createTextNode(tok.data));
      continue;
    }
    if (tok.type === "text") {
      const data = decodeEntities(tok.data);
      if (mode !== "body") {
        if (!/\S/.test(data)) {
          if (mode === "head") ensureHead().appendChild(doc.createTextNode(data));
          else if (mode === "afterhead") ensureHtml().appendChild(doc.createTextNode(data));
          continue;
        }
        ensureBody();
      }
      const parent = current();
      const last = parent.lastChild;
      if (last && last.nodeType === 3) last.data += data;
      else parent.appendChild(doc.createTextNode(data));
      continue;
    }
    if (tok.type === "start") {
      const lower = tok.name.toLowerCase();
      if (fragmentRoot && (lower === "html" || lower === "head" || lower === "body")) continue;
      const parent = stack.length ? current() : null;
      const foreignParent = parent && parent.namespaceURI !== HTML_NS && parent.localName !== "foreignObject";
      const ns = lower === "svg" ? SVG_NS : lower === "math" ? MATH_NS : foreignParent ? parent.namespaceURI : HTML_NS;
      if (!fragmentRoot && ns === HTML_NS) {
        if (lower === "html") { const el = ensureHtml(); for (const a of tok.attrs) if (!el.hasAttribute(a.name)) el.setAttribute(a.name, a.value); continue; }
        if (lower === "head") { ensureHead(); mode = "head"; stack.length = 0; stack.push(htmlEl, head); continue; }
        if (lower === "body") {
          const b = ensureBody();
          for (const a of tok.attrs) if (!b.hasAttribute(a.name)) b.setAttribute(a.name, a.value);
          continue;
        }
        if (mode !== "body" && HEAD_ONLY.has(lower)) {
          if (mode === "initial" || mode === "afterhead") { ensureHead(); stack.length = 0; stack.push(htmlEl, head); mode = "head"; }
        } else if (mode !== "body") {
          ensureBody();
        }
      }
      if (ns === HTML_NS && stack.length) {
        if (P_CLOSERS.has(lower)) { const k = inScope(stack, "p", ["button"]); if (k >= 0) popTo(k); }
        if (HEADINGS.has(lower) && HEADINGS.has(current().localName)) stack.pop();
        if (lower === "li") { const k = inScope(stack, "li", ["ol", "ul"]); if (k >= 0) popTo(k); }
        if (lower === "dt" || lower === "dd") {
          for (const t of ["dt", "dd"]) { const k = inScope(stack, t, ["dl"]); if (k >= 0) { popTo(k); break; } }
        }
        if (lower === "option" && current().localName === "option") stack.pop();
        if (lower === "optgroup") { while (["option", "optgroup"].includes(current().localName)) stack.pop(); }
        if (lower === "a") { const k = inScope(stack, "a"); if (k >= 0) popTo(k); }
        if (lower === "tr") {
          const k = inScope(stack, "tr", ["tbody", "thead", "tfoot"]);
          if (k >= 0) popTo(k);
          if (current().localName === "table") {
            const tbody = doc.createElement("tbody");
            current().appendChild(tbody);
            stack.push(tbody);
          }
        }
        if (lower === "td" || lower === "th") {
          for (const t of ["td", "th"]) { const k = inScope(stack, t, ["tr"]); if (k >= 0) { popTo(k); break; } }
        }
        if (["tbody", "thead", "tfoot"].includes(lower)) {
          for (const t of ["tbody", "thead", "tfoot"]) { const k = inScope(stack, t); if (k >= 0) { popTo(k); break; } }
        }
      }
      const el = ns === HTML_NS ? doc.createElement(lower) : doc.createElementNS(ns, tok.name);
      for (const a of tok.attrs) {
        const name = ns === HTML_NS ? a.name.toLowerCase() : a.name;
        if (!/^[^\s"'>/=\u0000-\u001f]+$/.test(name) || el.hasAttribute(name)) continue;
        el.setAttribute(name, a.value);
      }
      (stack.length ? current() : ensureBody()).appendChild(el);
      const isVoid = ns === HTML_NS && VOID_TAGS.has(lower);
      if (!isVoid && !(tok.selfClosing && ns !== HTML_NS)) stack.push(el);
      if (isVoid || (tok.selfClosing && ns !== HTML_NS)) continue;
      continue;
    }
    if (tok.type === "end") {
      const lower = tok.name.toLowerCase();
      if (!fragmentRoot) {
        if (lower === "head") { if (mode === "head") { mode = "afterhead"; stack.length = 0; stack.push(ensureHtml()); } continue; }
        if (lower === "body" || lower === "html") continue;
      }
      const tableish = TABLE_PARTS.has(lower);
      for (let k = stack.length - 1; k >= (fragmentRoot ? 1 : 0); k -= 1) {
        const t = stack[k].namespaceURI === HTML_NS ? stack[k].localName : stack[k].localName.toLowerCase();
        if (t === lower) { popTo(k); break; }
        if (stack[k].namespaceURI !== HTML_NS) continue;
        if (tableish ? t === "table" || t === "html" || t === "template" : SCOPE_BOUNDARY.has(t)) break;
      }
      if (mode === "head" && stack.length < 2) { stack.length = 0; stack.push(ensureHtml(), ensureHead()); }
    }
  }
  if (!fragmentRoot) ensureBody();
}

export function parseHTMLDocument(html) {
  const doc = new Document();
  buildInto(doc, String(html), null);
  return doc;
}

export function parseFragmentNodes(html, doc) {
  const owner = doc || new Document();
  const root = owner.createElement("div");
  buildInto(owner, String(html), root);
  const nodes = [...root.childNodes];
  for (const n of nodes) root.removeChild(n);
  return nodes;
}

export { Document, Element, Text, Comment, DocumentFragment };
