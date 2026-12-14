// Global components: one block (a header, a footer) shared by several pages. Each instance
// carries data-se-global="<id>"; the project keeps the master markup. Editing an instance
// updates the master, and sync rewrites every other instance from it.

import { ID_ATTR, elementsOf, serializeDocument, serializeNode, freshIds } from "./html.js";
import { parseDocument, parseFragment } from "./dom.js";
import { isPagePath } from "./paths.js";

export const GLOBAL_ATTR = "data-se-global";

export function instancesIn(doc, gid) {
  return doc.body ? elementsOf(doc.body).filter((el) => el.getAttribute(GLOBAL_ATTR) === gid) : [];
}

export function globalIdsIn(doc) {
  const out = new Set();
  if (doc.body) for (const el of elementsOf(doc.body)) { const g = el.getAttribute(GLOBAL_ATTR); if (g) out.add(g); }
  return [...out];
}

/** Master markup from an instance element: editor ids removed, the global marker kept. */
export function masterFrom(el, gid) {
  const copy = el.cloneNode(true);
  for (const sub of elementsOf(copy, true)) sub.removeAttribute(ID_ATTR);
  copy.setAttribute(GLOBAL_ATTR, gid);
  return serializeNode(copy, { strip: "ids" });
}

function masterNode(doc, gid, html) {
  const nodes = parseFragment(doc, html).filter((n) => n.nodeType === 1);
  if (nodes.length !== 1) throw new Error("A global component must have exactly one root element.");
  nodes[0].setAttribute(GLOBAL_ATTR, gid);
  return nodes[0];
}

/**
 * Replace every instance of gid in a working document with the master. Keeps the instance's
 * root editor id so a selection survives, gives new ids to the rest. Returns the count replaced.
 */
export function syncDocument(doc, gid, html, counter, skip = null) {
  let count = 0;
  for (const inst of instancesIn(doc, gid)) {
    if (inst === skip) continue;
    const fresh = masterNode(doc, gid, html);
    const keep = inst.getAttribute(ID_ATTR);
    inst.parentNode.replaceChild(fresh, inst);
    if (counter) {
      if (keep) fresh.setAttribute(ID_ATTR, keep);
      freshIds(doc, fresh, counter);
    }
    count += 1;
  }
  return count;
}

/** Sync one page's HTML text. Returns the new text, or the same text when nothing changed. */
export function syncPageText(text, gid, html) {
  if (!text.includes(gid)) return text;
  const doc = parseDocument(text);
  if (!syncDocument(doc, gid, html, null)) return text;
  return serializeDocument(doc, { strip: "ids" });
}

/**
 * Sync all pages in a files map ({ path: text }) except `skip`. Returns
 * [{ path, before, after }] for the pages that changed.
 */
export function syncAllPages(texts, gid, html, skip = null) {
  const changes = [];
  for (const [path, text] of Object.entries(texts)) {
    if (path === skip || !isPagePath(path) || typeof text !== "string") continue;
    const after = syncPageText(text, gid, html);
    if (after !== text) changes.push({ path, before: text, after });
  }
  return changes;
}

/** Detach an instance: it becomes ordinary markup that no longer follows the master. */
export function detach(el) {
  el.removeAttribute(GLOBAL_ATTR);
}

/** Pages that use a global component. */
export function pagesUsing(texts, gid) {
  return Object.entries(texts).filter(([p, t]) => isPagePath(p) && typeof t === "string" && t.includes(`${GLOBAL_ATTR}="${gid}"`)).map(([p]) => p);
}
