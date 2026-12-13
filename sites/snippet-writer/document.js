// Pure document model: blocks, structural operations with undo entries, and
// Markdown / plain-text serialisation. No DOM or storage access.

import { LIMITS as TEMPLATE_LIMITS, cleanValue, countBlanks, fillSegments, parseTemplate } from "./template.js";

export const DOC_LIMITS = Object.freeze({
  blocks: 300,
  text: 10_000,
  heading: 200,
  undo: 50,
});

export const HEADING_LEVELS = Object.freeze([1, 2, 3]);

export function newId(prefix = "b", cryptoImpl = globalThis.crypto) {
  // randomUUID needs a secure context (https or localhost); getRandomValues does not.
  if (typeof cryptoImpl?.randomUUID === "function") {
    try {
      return `${prefix}-${cryptoImpl.randomUUID()}`;
    } catch {
      // fall through
    }
  }
  const bytes = cryptoImpl.getRandomValues(new Uint8Array(16));
  return `${prefix}-${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

// Templates are parsed often while rendering; cache by template text.
const parseCache = new Map();
export function partsOf(template) {
  let parsed = parseCache.get(template);
  if (!parsed) {
    parsed = parseTemplate(template);
    if (parseCache.size > 2000) parseCache.clear();
    parseCache.set(template, parsed);
  }
  return parsed.ok ? parsed.parts : [{ type: "text", value: template }];
}

export function namesOf(template) {
  const parsed = partsOf(template);
  return [...new Set(parsed.filter((p) => p.type === "slot").map((p) => p.name))];
}

// --- block factories -------------------------------------------------------

export function createSnippetBlock(item, { id = newId() } = {}) {
  const values = {};
  for (const name of item.names ?? namesOf(item.template)) values[name] = "";
  return {
    id,
    type: "snippet",
    snippetId: item.id,
    template: item.template,
    long: [...(item.long ?? [])],
    values,
  };
}

export function createTextBlock(text = "", { id = newId() } = {}) {
  return { id, type: "text", text: String(text).slice(0, DOC_LIMITS.text) };
}

export function createHeadingBlock(text = "", level = 2, { id = newId() } = {}) {
  return { id, type: "heading", level: HEADING_LEVELS.includes(level) ? level : 2, text: String(text).replace(/\s+/g, " ").slice(0, DOC_LIMITS.heading) };
}

function cloneBlock(block, id) {
  return { ...JSON.parse(JSON.stringify(block)), id };
}

// --- structural operations -------------------------------------------------
// Each returns { blocks, entry } where entry is an undo record, or null for a no-op.

export function insertBlock(blocks, block, index = blocks.length) {
  if (blocks.length >= DOC_LIMITS.blocks) return null;
  const at = Math.max(0, Math.min(index, blocks.length));
  const next = [...blocks.slice(0, at), block, ...blocks.slice(at)];
  return { blocks: next, entry: { type: "insert", id: block.id } };
}

export function removeBlock(blocks, id) {
  const index = blocks.findIndex((b) => b.id === id);
  if (index < 0) return null;
  const block = blocks[index];
  return { blocks: blocks.filter((b) => b.id !== id), entry: { type: "remove", block, index } };
}

export function duplicateBlock(blocks, id, { newId: copyId = newId() } = {}) {
  const index = blocks.findIndex((b) => b.id === id);
  if (index < 0) return null;
  return insertBlock(blocks, cloneBlock(blocks[index], copyId), index + 1);
}

export function moveBlock(blocks, id, toIndex) {
  const from = blocks.findIndex((b) => b.id === id);
  if (from < 0) return null;
  const to = Math.max(0, Math.min(toIndex, blocks.length - 1));
  if (to === from) return null;
  const next = blocks.filter((b) => b.id !== id);
  next.splice(to, 0, blocks[from]);
  return { blocks: next, entry: { type: "move", id, from, to } };
}

export function moveBy(blocks, id, delta) {
  const from = blocks.findIndex((b) => b.id === id);
  if (from < 0) return null;
  return moveBlock(blocks, id, from + delta);
}

export function clearBlocks(blocks) {
  if (!blocks.length) return null;
  return { blocks: [], entry: { type: "clear", blocks } };
}

// Reverse one undo entry against the current blocks (which may have changed since,
// e.g. text typed in other blocks). Returns { blocks, focusId }.
export function applyUndo(blocks, entry) {
  switch (entry?.type) {
    case "insert":
      return { blocks: blocks.filter((b) => b.id !== entry.id), focusId: null };
    case "remove": {
      if (blocks.some((b) => b.id === entry.block.id)) return { blocks, focusId: entry.block.id };
      const at = Math.min(entry.index, blocks.length);
      return { blocks: [...blocks.slice(0, at), entry.block, ...blocks.slice(at)], focusId: entry.block.id };
    }
    case "move": {
      const moved = moveBlock(blocks, entry.id, entry.from);
      return { blocks: moved ? moved.blocks : blocks, focusId: entry.id };
    }
    case "clear": {
      const restoredIds = new Set(entry.blocks.map((b) => b.id));
      return { blocks: [...entry.blocks, ...blocks.filter((b) => !restoredIds.has(b.id))].slice(0, DOC_LIMITS.blocks), focusId: entry.blocks[0]?.id ?? null };
    }
    default:
      return { blocks, focusId: null };
  }
}

export function pushUndo(stack, entry, max = DOC_LIMITS.undo) {
  return [...stack, entry].slice(-max);
}

// --- content edits (no undo entry: the browser's own undo covers typing) ----

export function updateBlock(blocks, id, patch) {
  return blocks.map((b) => {
    if (b.id !== id) return b;
    if (b.type === "text" && typeof patch.text === "string") return { ...b, text: patch.text.slice(0, DOC_LIMITS.text) };
    if (b.type === "heading") {
      const next = { ...b };
      if (typeof patch.text === "string") next.text = patch.text.replace(/\s+/g, " ").slice(0, DOC_LIMITS.heading);
      if (HEADING_LEVELS.includes(patch.level)) next.level = patch.level;
      return next;
    }
    if (b.type === "snippet" && typeof patch.name === "string" && typeof patch.value === "string") {
      if (!namesOf(b.template).includes(patch.name)) return b;
      const max = b.long?.includes(patch.name) ? TEMPLATE_LIMITS.longValue : TEMPLATE_LIMITS.value;
      return { ...b, values: { ...b.values, [patch.name]: patch.value.slice(0, max) } };
    }
    return b;
  });
}

// --- serialisation -----------------------------------------------------------

export function snippetSegments(block) {
  return fillSegments(partsOf(block.template), block.values, { long: block.long });
}

export function blockText(block) {
  if (block.type === "heading") return block.text.replace(/\s+/g, " ").trim();
  if (block.type === "text") return cleanValue(block.text, true);
  if (block.type === "snippet") return snippetSegments(block).map((s) => s.text).join("").trim();
  return "";
}

export function toMarkdown(blocks) {
  const out = [];
  for (const block of blocks) {
    const text = blockText(block);
    if (!text) continue;
    out.push(block.type === "heading" ? `${"#".repeat(block.level)} ${text}` : text);
  }
  return out.length ? `${out.join("\n\n")}\n` : "";
}

export function toPlainText(blocks) {
  const out = [];
  for (const block of blocks) {
    const text = blockText(block);
    if (!text) continue;
    if (block.type === "heading" && block.level < 3) {
      out.push(`${text}\n${(block.level === 1 ? "=" : "-").repeat(Array.from(text).length)}`);
    } else {
      out.push(text);
    }
  }
  return out.length ? `${out.join("\n\n")}\n` : "";
}

export function outline(blocks) {
  return blocks
    .map((block, index) => ({ block, index }))
    .filter(({ block }) => block.type === "heading")
    .map(({ block, index }) => ({ id: block.id, level: block.level, text: blockText(block), index }));
}

const WORD_RE = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu;

export function countWords(text) {
  return (String(text).match(WORD_RE) || []).length;
}

export function stats(blocks) {
  const texts = blocks.map(blockText).filter(Boolean);
  const joined = texts.join("\n\n");
  const blanks = blocks
    .filter((b) => b.type === "snippet")
    .reduce((sum, b) => sum + countBlanks(partsOf(b.template), b.values, { long: b.long }), 0);
  return {
    blocks: blocks.length,
    words: countWords(joined),
    characters: Array.from(joined).length,
    blanks,
  };
}
