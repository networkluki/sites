// A small HTML parser for the Node unit tests of checks.js.
//
// It builds just enough of a DOM (documentElement, head, body,
// getElementsByTagName, getAttribute, localName, children, textContent) and
// follows the HTML parsing rules that matter to the checks: implicit
// <html>/<head>/<body>, head-only elements before the body, anything else
// (including non-blank text) closing the head, raw text in <script> and
// <style>, RCDATA in <title> and <textarea>, void elements, lowercase names,
// first-wins duplicate attributes and character references.
//
// It is not a full HTML parser. The e2e test "check functions agree with the
// browser's DOMParser" runs every fixture through both and compares results.

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const RAW_TEXT = new Set(["script", "style"]);
const RCDATA = new Set(["title", "textarea"]);
const HEAD_ONLY = new Set(["base", "link", "meta", "noscript", "script", "style", "template", "title"]);
const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", larr: "←", rarr: "→", hellip: "…", mdash: "—", ndash: "–", copy: "©" };

export function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (match, ref) => {
    if (ref[0] === "#") {
      const code = ref[1] === "x" || ref[1] === "X" ? Number.parseInt(ref.slice(2), 16) : Number.parseInt(ref.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "�";
    }
    return Object.hasOwn(NAMED, ref.toLowerCase()) && ref === ref.toLowerCase() ? NAMED[ref] : match;
  });
}

class Node {
  constructor() {
    this.parentElement = null;
    this.childNodes = [];
  }

  get textContent() {
    return this.childNodes.map((n) => (n instanceof Text ? n.data : n.textContent)).join("");
  }

  get children() {
    return this.childNodes.filter((n) => n instanceof Element);
  }

  getElementsByTagName(name) {
    const tag = name.toLowerCase();
    const found = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (tag === "*" || child.localName === tag) found.push(child);
        walk(child);
      }
    };
    walk(this);
    return found;
  }

  append(child) {
    child.parentElement = this instanceof Element ? this : null;
    this.childNodes.push(child);
    return child;
  }
}

export class Text {
  constructor(data) {
    this.data = data;
  }
}

export class Element extends Node {
  constructor(localName, attrs = []) {
    super();
    this.localName = localName;
    this.attributes = new Map();
    for (const [name, value] of attrs) if (!this.attributes.has(name)) this.attributes.set(name, value);
  }

  getAttribute(name) {
    const key = name.toLowerCase();
    return this.attributes.has(key) ? this.attributes.get(key) : null;
  }

  hasAttribute(name) {
    return this.attributes.has(name.toLowerCase());
  }
}

class Document extends Node {
  constructor() {
    super();
    this.doctype = null;
    this.documentElement = null;
    this.head = null;
    this.body = null;
  }
}

/** Split HTML into tokens: { type: "text" | "start" | "end" | "comment" | "doctype", ... }. */
export function tokenize(html) {
  const tokens = [];
  let i = 0;
  const textUntil = (end) => {
    if (end > i) tokens.push({ type: "text", data: decodeEntities(html.slice(i, end)) });
  };
  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt === -1) {
      textUntil(html.length);
      break;
    }
    textUntil(lt);
    i = lt;
    if (html.startsWith("<!--", i)) {
      const end = html.indexOf("-->", i + 4);
      i = end === -1 ? html.length : end + 3;
      tokens.push({ type: "comment" });
      continue;
    }
    if (/^<!doctype/i.test(html.slice(i, i + 9))) {
      const end = html.indexOf(">", i);
      tokens.push({ type: "doctype", data: html.slice(i + 9, end === -1 ? html.length : end).trim() });
      i = end === -1 ? html.length : end + 1;
      continue;
    }
    const tag = /^<(\/?)([a-zA-Z][a-zA-Z0-9-]*)/.exec(html.slice(i));
    if (!tag) {
      tokens.push({ type: "text", data: "<" });
      i += 1;
      continue;
    }
    const closing = tag[1] === "/";
    const name = tag[2].toLowerCase();
    i += tag[0].length;
    const attrs = [];
    let selfClosing = false;
    // Attributes: name, name=value, name="value", name='value'.
    for (;;) {
      const ws = /^[\s/]*/.exec(html.slice(i))[0];
      if (ws.includes("/") && html[i + ws.length] === ">") selfClosing = true;
      i += ws.length;
      if (i >= html.length || html[i] === ">") {
        i += 1;
        break;
      }
      const attr = /^([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*)))?/.exec(html.slice(i));
      if (!attr) {
        i += 1;
        continue;
      }
      i += attr[0].length;
      const value = attr[2] ?? attr[3] ?? attr[4] ?? "";
      attrs.push([attr[1].toLowerCase(), decodeEntities(value)]);
    }
    if (closing) {
      tokens.push({ type: "end", name });
      continue;
    }
    tokens.push({ type: "start", name, attrs, selfClosing });
    if (RAW_TEXT.has(name) || RCDATA.has(name)) {
      const re = new RegExp(`</${name}[\\s/>]`, "i");
      const rest = html.slice(i);
      const m = re.exec(rest);
      const end = m ? i + m.index : html.length;
      const raw = html.slice(i, end);
      if (raw) tokens.push({ type: "text", data: RCDATA.has(name) ? decodeEntities(raw) : raw });
      i = end;
    }
  }
  return tokens;
}

/** Parse an HTML string into a minimal document. */
export function parseHTML(html) {
  const doc = new Document();
  let mode = "initial"; // initial | before-head | in-head | after-head | in-body
  let stack = [];
  const current = () => stack[stack.length - 1];

  const ensureHtml = (attrs = []) => {
    if (!doc.documentElement) {
      doc.documentElement = doc.append(new Element("html", attrs));
      stack = [doc.documentElement];
    } else {
      for (const [k, v] of attrs) if (!doc.documentElement.attributes.has(k)) doc.documentElement.attributes.set(k, v);
    }
  };
  const ensureHead = (attrs = []) => {
    ensureHtml();
    if (!doc.head) {
      doc.head = doc.documentElement.append(new Element("head", attrs));
      stack = [doc.documentElement, doc.head];
      mode = "in-head";
    }
  };
  const ensureBody = (attrs = []) => {
    ensureHead();
    if (!doc.body) {
      doc.body = doc.documentElement.append(new Element("body", attrs));
    } else {
      for (const [k, v] of attrs) if (!doc.body.attributes.has(k)) doc.body.attributes.set(k, v);
    }
    if (mode !== "in-body") {
      stack = [doc.documentElement, doc.body];
      mode = "in-body";
    }
  };
  const insert = (token) => {
    const el = current().append(new Element(token.name, token.attrs));
    if (!VOID.has(token.name)) stack.push(el);
    return el;
  };
  const insertText = (data) => {
    const parent = current();
    const last = parent.childNodes[parent.childNodes.length - 1];
    if (last instanceof Text) last.data += data;
    else parent.append(new Text(data));
  };

  const tokens = tokenize(html);
  for (let t = 0; t < tokens.length; t += 1) {
    const token = tokens[t];
    if (token.type === "comment") continue;
    if (token.type === "doctype") {
      if (mode === "initial") doc.doctype = { name: token.data.split(/\s+/)[0].toLowerCase() };
      continue;
    }

    if (mode === "initial" || mode === "before-head") {
      if (token.type === "text" && !token.data.trim()) continue;
      if (token.type === "start" && token.name === "html") {
        ensureHtml(token.attrs);
        mode = "before-head";
        continue;
      }
      if (token.type === "start" && token.name === "head") {
        ensureHtml();
        ensureHead(token.attrs);
        continue;
      }
      ensureHead();
      // fall through: reprocess in head
    }

    if (mode === "in-head") {
      if (token.type === "text") {
        const blank = /^\s*/.exec(token.data)[0];
        if (blank.length === token.data.length) {
          if (current() !== doc.head) insertText(token.data);
          continue;
        }
        if (current() !== doc.head) {
          insertText(token.data); // text inside <title>, <style> or <script>
          continue;
        }
        if (blank) insertText(blank);
        mode = "after-head";
        stack = [doc.documentElement];
        tokens.splice(t + 1, 0, { type: "text", data: token.data.slice(blank.length) });
        continue;
      }
      if (token.type === "start" && HEAD_ONLY.has(token.name)) {
        insert(token);
        continue;
      }
      if (token.type === "end" && current() !== doc.head && current().localName === token.name) {
        stack.pop();
        continue;
      }
      if (token.type === "end" && token.name === "head") {
        mode = "after-head";
        stack = [doc.documentElement];
        continue;
      }
      if (token.type === "start" && token.name === "html") {
        ensureHtml(token.attrs);
        continue;
      }
      if (token.type === "start" && token.name === "head") continue;
      if (token.type === "end" && !["body", "html", "br"].includes(token.name)) continue;
      mode = "after-head";
      stack = [doc.documentElement];
      // fall through
    }

    if (mode === "after-head") {
      if (token.type === "text" && !token.data.trim()) {
        insertText(token.data);
        continue;
      }
      if (token.type === "start" && token.name === "body") {
        ensureBody(token.attrs);
        continue;
      }
      if (token.type === "start" && HEAD_ONLY.has(token.name) && token.name !== "noscript") {
        // After </head>, head-only elements still go into <head>.
        stack = [doc.documentElement, doc.head];
        const el = insert(token);
        if (VOID.has(token.name)) {
          stack = [doc.documentElement];
        } else {
          // Copy the raw text that follows (title/style/script), then close.
          const next = tokens[t + 1];
          if (next && next.type === "text") {
            el.append(new Text(next.data));
            t += 1;
          }
          if (tokens[t + 1] && tokens[t + 1].type === "end" && tokens[t + 1].name === token.name) t += 1;
          stack = [doc.documentElement];
        }
        continue;
      }
      if (token.type === "end" && !["body", "html", "br"].includes(token.name)) continue;
      ensureBody();
      // fall through
    }

    // in-body
    if (token.type === "text") {
      insertText(token.data);
    } else if (token.type === "start") {
      if (token.name === "html") {
        ensureHtml(token.attrs);
      } else if (token.name === "body") {
        ensureBody(token.attrs);
      } else if (token.name === "head") {
        // ignored in body
      } else {
        insert(token);
      }
    } else if (token.type === "end") {
      if (token.name === "body" || token.name === "html") continue;
      const index = stack.map((el) => el.localName).lastIndexOf(token.name);
      if (index > 1) stack.length = index;
    }
  }

  ensureBody();
  return doc;
}
