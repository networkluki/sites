// Parsing entry points. In the browser the editor parses with DOMParser, which builds an
// inert document (no scripts run, nothing loads). Node unit tests fall back to minidom.

import { parseHTMLDocument, parseFragmentNodes } from "./minidom.js";

const hasDOMParser = () => typeof globalThis.DOMParser === "function";

export function parseDocument(html) {
  // Whitespace after </html> would end up inside <body> and grow on every save; the
  // serialiser writes exactly one trailing newline instead.
  const text = String(html ?? "").replace(/(<\/html\s*>)\s+$/i, "$1");
  if (hasDOMParser()) return new globalThis.DOMParser().parseFromString(text, "text/html");
  return parseHTMLDocument(text);
}

/**
 * Parse an HTML fragment into nodes owned by doc. Uses a <template> inside a DOMParser
 * document, so table rows and list items parse in any context and nothing runs.
 */
export function parseFragment(doc, html) {
  const text = String(html ?? "");
  if (hasDOMParser()) {
    const tmp = new globalThis.DOMParser().parseFromString(`<!DOCTYPE html><html><head><template>${text}</template></head></html>`, "text/html");
    const tpl = tmp.querySelector("template");
    const frag = doc.importNode(tpl.content, true);
    return [...frag.childNodes];
  }
  return parseFragmentNodes(text, doc);
}

export function createDocument() {
  return parseDocument("<!DOCTYPE html><html><head></head><body></body></html>");
}
