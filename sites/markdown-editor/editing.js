// Pure helpers for the editor: toolbar text transformations, document
// statistics, file names, import checks and the standalone HTML export.
// No DOM access, so everything here is unit-tested in Node.

import { escapeHTML, plainText, toHTML } from "./markdown.js";

export const STORE_VERSION = 1;
export const LIMITS = Object.freeze({
  // Characters in the editor. localStorage only holds a few megabytes per
  // origin and is shared with the other sites, so stay well below that.
  chars: 500_000,
  importBytes: 1024 * 1024,
});

// Average silent reading rate of adults for English non-fiction
// (Brysbaert 2019, Journal of Memory and Language, meta-analysis of 190 studies).
export const WORDS_PER_MINUTE = 238;

// --- toolbar actions -------------------------------------------------------------
//
// Every action takes { text, start, end } (the textarea value and selection)
// and returns the same shape for the new state.

function wrap({ text, start, end }, before, after, placeholder) {
  const selected = text.slice(start, end);
  // Toggle off when the selection is already wrapped (inside or just outside it).
  if (selected.length >= before.length + after.length && selected.startsWith(before) && selected.endsWith(after)) {
    const inner = selected.slice(before.length, selected.length - after.length);
    return { text: text.slice(0, start) + inner + text.slice(end), start, end: start + inner.length };
  }
  if (text.slice(start - before.length, start) === before && text.slice(end, end + after.length) === after && selected) {
    return {
      text: text.slice(0, start - before.length) + selected + text.slice(end + after.length),
      start: start - before.length,
      end: end - before.length,
    };
  }
  const inner = selected || placeholder;
  return {
    text: text.slice(0, start) + before + inner + after + text.slice(end),
    start: start + before.length,
    end: start + before.length + inner.length,
  };
}

// Expand a selection to whole lines: returns [lineStart, lineEnd).
function lineRange(text, start, end) {
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  // A selection ending right after a newline does not include the next line.
  const effectiveEnd = end > start && text[end - 1] === "\n" ? end - 1 : end;
  let lineEnd = text.indexOf("\n", effectiveEnd);
  if (lineEnd === -1) lineEnd = text.length;
  return [lineStart, lineEnd];
}

function replaceLines({ text, start, end }, transform) {
  const [from, to] = lineRange(text, start, end);
  const lines = text.slice(from, to).split("\n");
  const changed = transform(lines).join("\n");
  const delta = changed.length - (to - from);
  const single = lines.length === 1;
  // Keep a caret on a single line where it was (shifted by the prefix change);
  // select the whole block for multi-line edits.
  if (single && start === end) {
    const caret = Math.max(from, Math.min(start + delta, from + changed.length));
    return { text: text.slice(0, from) + changed + text.slice(to), start: caret, end: caret };
  }
  return { text: text.slice(0, from) + changed + text.slice(to), start: from, end: from + changed.length };
}

function togglePrefix(state, prefix, pattern) {
  return replaceLines(state, (lines) => {
    const content = lines.filter((line) => line.trim());
    const all = content.length > 0 && content.every((line) => pattern.test(line));
    return lines.map((line) => {
      if (!line.trim()) return line;
      return all ? line.replace(pattern, "") : prefix + line;
    });
  });
}

function heading(state) {
  // Cycle the current line: plain -> # -> ## -> ### -> plain.
  return replaceLines({ ...state, end: state.start }, ([line, ...rest]) => {
    const m = /^(#{1,6})[ \t]+/.exec(line);
    const level = m ? m[1].length : 0;
    const content = m ? line.slice(m[0].length) : line;
    const next = level >= 3 ? 0 : level + 1;
    return [next ? `${"#".repeat(next)} ${content}` : content, ...rest];
  });
}

function link(state) {
  const { text, start, end } = state;
  const selected = text.slice(start, end);
  if (/^(https?:\/\/|mailto:)\S+$/i.test(selected)) {
    const label = "link text";
    const inserted = `[${label}](${selected})`;
    return { text: text.slice(0, start) + inserted + text.slice(end), start: start + 1, end: start + 1 + label.length };
  }
  const label = selected || "link text";
  const url = "https://";
  const inserted = `[${label}](${url})`;
  const urlStart = start + label.length + 3;
  return { text: text.slice(0, start) + inserted + text.slice(end), start: urlStart, end: urlStart + url.length };
}

function inlineCode(state) {
  const selected = state.text.slice(state.start, state.end);
  if (selected.includes("`")) return wrap(state, "`` ", " ``", "code");
  return wrap(state, "`", "`", "code");
}

function codeBlock({ text, start, end }) {
  const selected = text.slice(start, end);
  const body = selected.replace(/\n$/, "") || "code";
  // Use a fence longer than any backtick run inside the block.
  const longest = Math.max(0, ...(body.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(Math.max(3, longest + 1));
  const before = start > 0 && text[start - 1] !== "\n" ? "\n" : "";
  const after = end < text.length && text[end] !== "\n" ? "\n" : "";
  const opening = `${before}${fence}\n`;
  const inserted = `${opening}${body}\n${fence}${after}`;
  const bodyStart = start + opening.length;
  return { text: text.slice(0, start) + inserted + text.slice(end), start: bodyStart, end: bodyStart + body.length };
}

export const ACTIONS = Object.freeze({
  bold: (s) => wrap(s, "**", "**", "bold text"),
  italic: (s) => wrap(s, "*", "*", "italic text"),
  heading,
  link,
  code: inlineCode,
  codeblock: codeBlock,
  list: (s) => togglePrefix(s, "- ", /^[ \t]*[-*+][ \t]+/),
  quote: (s) => togglePrefix(s, "> ", /^ {0,3}>[ \t]?/),
});

export function applyAction(name, state) {
  if (!Object.hasOwn(ACTIONS, name)) throw new Error(`Unknown action: ${name}`);
  const start = Math.max(0, Math.min(state.start, state.end, state.text.length));
  const end = Math.min(Math.max(state.start, state.end), state.text.length);
  return ACTIONS[name]({ text: state.text, start, end });
}

// The smallest single replacement that turns `before` into `after`:
// { start, end, insert } relative to `before`. Lets the page apply an action
// as one edit (so the browser's undo works) instead of replacing everything.
export function diffRange(before, after) {
  let start = 0;
  const max = Math.min(before.length, after.length);
  while (start < max && before[start] === after[start]) start += 1;
  let endBefore = before.length;
  let endAfter = after.length;
  while (endBefore > start && endAfter > start && before[endBefore - 1] === after[endAfter - 1]) {
    endBefore -= 1;
    endAfter -= 1;
  }
  return { start, end: endBefore, insert: after.slice(start, endAfter) };
}

// --- statistics -------------------------------------------------------------------

const WORD_RE = /[\p{L}\p{N}][\p{L}\p{N}\p{M}'\u2019_-]*/gu;

export function countWords(text) {
  let count = 0;
  WORD_RE.lastIndex = 0;
  while (WORD_RE.exec(text)) count += 1;
  return count;
}

export function countChars(text) {
  // Code points, so an emoji counts as one character.
  let count = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0xdc00 || code > 0xdfff || i === 0 || text.charCodeAt(i - 1) < 0xd800 || text.charCodeAt(i - 1) > 0xdbff) {
      count += 1;
    }
  }
  return count;
}

export function readingMinutes(words) {
  return words === 0 ? 0 : Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

export function documentStats(source, tree) {
  const words = countWords(plainText(tree));
  return { words, chars: countChars(source), minutes: readingMinutes(words) };
}

export function formatStats({ words, chars, minutes }) {
  const n = (value) => value.toLocaleString("en-US");
  return {
    words: `${n(words)} ${words === 1 ? "word" : "words"}`,
    chars: `${n(chars)} ${chars === 1 ? "character" : "characters"}`,
    reading: minutes === 0 ? "No reading time" : `${minutes} min read`,
  };
}

// --- titles and file names ------------------------------------------------------------

// Text of the first heading (any level), or "".
export function documentTitle(tree) {
  const first = tree.find((node) => typeof node === "object" && /^h[1-6]$/.test(node.tag));
  return first ? plainText([first]).replace(/\s+/g, " ").trim().slice(0, 120) : "";
}

export function fileBaseName(title) {
  const base = String(title ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return base || "document";
}

// --- import -------------------------------------------------------------------------------

const IMPORT_EXTENSIONS = /\.(md|markdown|txt)$/i;

// Check a file chosen for import. `bytes` is a Uint8Array of its content.
// Returns { ok: true, text } or { ok: false, error }.
export function decodeImport(name, bytes) {
  if (!IMPORT_EXTENSIONS.test(String(name))) {
    return { ok: false, error: "Only .md, .markdown and .txt files can be imported." };
  }
  if (bytes.length > LIMITS.importBytes) {
    return { ok: false, error: `The file is larger than ${LIMITS.importBytes.toLocaleString("en-US")} bytes.` };
  }
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, error: "The file is not valid UTF-8 text." };
  }
  if (text.includes("\0")) return { ok: false, error: "The file looks binary (it contains NUL characters)." };
  text = text.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  if (text.length > LIMITS.chars) {
    return { ok: false, error: `The text is longer than ${LIMITS.chars.toLocaleString("en-US")} characters.` };
  }
  return { ok: true, text };
}

// --- stored document --------------------------------------------------------------------

export function serializeDoc(text, now = Date.now()) {
  return JSON.stringify({ version: STORE_VERSION, text, savedAt: now });
}

// Returns { text, savedAt, error }. text is null when nothing usable is stored.
export function parseDoc(raw) {
  if (raw === null || raw === undefined) return { text: null, savedAt: null, error: null };
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { text: null, savedAt: null, error: "not valid JSON" };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return { text: null, savedAt: null, error: "not a saved document" };
  if (data.version !== STORE_VERSION) {
    return { text: null, savedAt: null, error: `an unsupported version (${JSON.stringify(data.version) ?? "missing"})` };
  }
  if (typeof data.text !== "string") return { text: null, savedAt: null, error: "missing the document text" };
  if (data.text.length > LIMITS.chars) return { text: null, savedAt: null, error: "longer than the editor allows" };
  const savedAt = Number.isSafeInteger(data.savedAt) && data.savedAt > 0 ? data.savedAt : null;
  return { text: data.text, savedAt, error: null };
}

// --- standalone HTML export ---------------------------------------------------------------

// Minimal styles for the exported file. They live only in the exported
// document's <style> element; the editor page itself uses style.css.
export const EXPORT_CSS = `
:root { color-scheme: light dark; }
body { max-width: 46rem; margin: 2rem auto; padding: 0 1.25rem; font: 1rem/1.65 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
h1, h2, h3, h4, h5, h6 { line-height: 1.25; margin: 1.6em 0 0.6em; }
pre, code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.9em; }
code { padding: 0.1em 0.3em; border-radius: 4px; background: rgb(127 127 127 / 15%); }
pre { padding: 0.9rem 1rem; overflow-x: auto; border-radius: 8px; background: rgb(127 127 127 / 12%); }
pre code { padding: 0; background: none; }
blockquote { margin: 1em 0; padding: 0.1em 1em; border-left: 4px solid rgb(127 127 127 / 40%); color: inherit; opacity: 0.85; }
table { display: block; max-width: 100%; overflow-x: auto; border-collapse: collapse; }
th, td { padding: 0.4em 0.75em; border: 1px solid rgb(127 127 127 / 35%); }
.align-left { text-align: left; } .align-center { text-align: center; } .align-right { text-align: right; }
img { max-width: 100%; height: auto; }
hr { border: 0; border-top: 1px solid rgb(127 127 127 / 40%); margin: 2em 0; }
.contains-task-list { list-style: none; padding-left: 1.2em; }
.task-list-item input { margin: 0 0.4em 0 -1.2em; }
a.remote-image::before { content: "Image: "; font-style: italic; }
`.trim();

// A complete HTML document. Content comes from toHTML() (escaped and
// validated); a restrictive CSP blocks scripts even if a viewer adds some.
export function exportHTML(tree, { title = "" } = {}) {
  const name = title || documentTitle(tree) || "Document";
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src * data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="generator" content="Markdown editor (sites workspace)">
<title>${escapeHTML(name)}</title>
<style>
${EXPORT_CSS}
</style>
</head>
<body>
<main>
${toHTML(tree)}</main>
</body>
</html>
`;
}
