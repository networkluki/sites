// Validation of user-supplied markup that is not page content: custom code snippets and
// component (block) JSON files.

import { VOID_TAGS } from "./html.js";
import { isValidClass } from "./model.js";

export const INJECT_MAX = 20000;
export const INJECT_SLOTS = ["head", "bodyStart", "bodyEnd"];
const INJECT_TAGS = new Set(["script", "style", "link", "meta", "noscript", "div", "span", "p", "a", "img", "template", "iframe", "svg", "path", "button"]);

/**
 * Check a custom code snippet: size, known tags, balanced nesting, <script> with an https src
 * or inline code only, https or relative stylesheet links, no javascript: URLs.
 * Returns { ok, errors: [] }.
 */
export function validateSnippet(code, slot = "head") {
  const errors = [];
  const text = String(code ?? "");
  if (!text.trim()) return { ok: true, errors };
  if (text.length > INJECT_MAX) errors.push(`The snippet is longer than ${INJECT_MAX.toLocaleString("en")} characters.`);
  if (/javascript\s*:/i.test(text.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, ""))) errors.push("javascript: URLs are not allowed.");
  const stack = [];
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>/g;
  let m;
  let last = 0;
  while ((m = re.exec(text))) {
    const between = text.slice(last, m.index);
    if (/[<>]/.test(between) && !(stack.length && ["script", "style"].includes(stack[stack.length - 1]))) {
      errors.push("A tag is not well-formed (check < and > characters).");
      break;
    }
    last = re.lastIndex;
    if (m[0].startsWith("<!--")) continue;
    const closing = m[1] === "/";
    const tag = m[2].toLowerCase();
    const attrs = m[3] || "";
    if (stack.length && ["script", "style"].includes(stack[stack.length - 1]) && !(closing && tag === stack[stack.length - 1])) continue;
    if (!INJECT_TAGS.has(tag)) { errors.push(`<${tag}> is not allowed in custom code.`); continue; }
    if (closing) {
      if (stack[stack.length - 1] !== tag) { errors.push(`</${tag}> does not match an open tag.`); break; }
      stack.pop();
      continue;
    }
    const attr = (name) => {
      const a = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i").exec(attrs);
      return a ? (a[1] ?? a[2] ?? a[3]) : null;
    };
    if (/\son[a-z]+\s*=/i.test(attrs) && tag !== "script") errors.push(`Inline event handlers (on…=) are not allowed on <${tag}>; use a <script>.`);
    if (tag === "script") {
      const src = attr("src");
      if (src !== null && !/^https:\/\/[^\s/]+\//i.test(src)) errors.push("A <script src> must be a full https:// address.");
      const type = attr("type");
      if (type !== null && !/^(module|text\/javascript|application\/ld\+json|application\/json)$/i.test(type)) errors.push(`<script type="${type}"> is not allowed.`);
    }
    if (tag === "link") {
      const href = attr("href");
      if (href !== null && !/^https:\/\//i.test(href) && !/^[A-Za-z0-9_][\w./-]*$/.test(href)) errors.push("A <link href> must be https:// or a project path.");
    }
    if ((tag === "img" || tag === "iframe") && attr("src") !== null && !/^https:\/\//i.test(attr("src")) && !/^[A-Za-z0-9_][\w./-]*$/.test(attr("src"))) {
      errors.push(`<${tag} src> must be https:// or a project path.`);
    }
    if (slot === "head" && !["script", "style", "link", "meta", "noscript", "template"].includes(tag) && !stack.includes("noscript") && !stack.includes("template")) {
      errors.push(`<${tag}> does not belong in <head>; use body start or body end.`);
    }
    if (!VOID_TAGS.has(tag) && m[4] !== "/") stack.push(tag);
  }
  if (/[<>]/.test(text.slice(last)) && !errors.length) errors.push("A tag is not well-formed (check < and > characters).");
  if (stack.length && !errors.length) errors.push(`<${stack[stack.length - 1]}> is not closed.`);
  return { ok: errors.length === 0, errors: [...new Set(errors)] };
}

// --- component (block) JSON -------------------------------------------------------------

export const BLOCK_LIMITS = { maxBlocks: 200, maxHtml: 100000, maxName: 60, maxCategory: 40, maxFile: 2 * 1024 * 1024 };
export const BLOCKS_FORMAT = "site-editor-blocks";

/** Validate a parsed blocks file. Returns { ok, blocks, errors }. */
export function validateBlocksFile(data) {
  const errors = [];
  if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: false, blocks: [], errors: ["The file is not a blocks export (expected a JSON object)."] };
  if (data.format !== BLOCKS_FORMAT) return { ok: false, blocks: [], errors: [`The file is not a Site editor blocks export (format must be "${BLOCKS_FORMAT}").`] };
  if (data.version !== 1) return { ok: false, blocks: [], errors: [`Unsupported version ${String(data.version).slice(0, 10)}; this editor reads version 1.`] };
  if (!Array.isArray(data.blocks)) return { ok: false, blocks: [], errors: ["The file has no blocks list."] };
  if (data.blocks.length > BLOCK_LIMITS.maxBlocks) return { ok: false, blocks: [], errors: [`At most ${BLOCK_LIMITS.maxBlocks} blocks per file.`] };
  const blocks = [];
  data.blocks.forEach((b, i) => {
    const where = `Block ${i + 1}`;
    if (!b || typeof b !== "object") { errors.push(`${where}: not an object.`); return; }
    const name = typeof b.name === "string" ? b.name.trim() : "";
    const category = typeof b.category === "string" && b.category.trim() ? b.category.trim() : "My blocks";
    const html = typeof b.html === "string" ? b.html : "";
    if (!name || name.length > BLOCK_LIMITS.maxName) { errors.push(`${where}: the name must be 1–${BLOCK_LIMITS.maxName} characters.`); return; }
    if (category.length > BLOCK_LIMITS.maxCategory) { errors.push(`${where}: the category is too long.`); return; }
    if (!html.trim() || html.length > BLOCK_LIMITS.maxHtml) { errors.push(`${where}: the HTML must be 1–${BLOCK_LIMITS.maxHtml} characters.`); return; }
    if (!/<[a-zA-Z]/.test(html)) { errors.push(`${where}: the HTML has no element.`); return; }
    blocks.push({ name, category, html });
  });
  return { ok: errors.length === 0 && blocks.length > 0, blocks, errors };
}

export function blocksFile(blocks) {
  return { format: BLOCKS_FORMAT, version: 1, exported: new Date().toISOString(), blocks: blocks.map((b) => ({ name: b.name, category: b.category, html: b.html })) };
}

export function isValidName(name, max = 60) {
  return typeof name === "string" && name.trim().length > 0 && name.trim().length <= max && !/[\u0000-\u001f<>]/.test(name);
}

export { isValidClass };
