// Pure persistence logic: (de)serialising the stored document, the library preferences
// and custom snippets, the theme, and strict parsing/merging of snippet imports.
// Never touches localStorage itself, so it can be unit-tested in Node.

import { DOC_LIMITS, HEADING_LEVELS, namesOf } from "./document.js";
import { LIMITS as TEMPLATE_LIMITS, parseTemplate, validateCustomDraft } from "./template.js";

export const NS = "sites.snippet-writer";
export const KEYS = Object.freeze({
  document: `${NS}.document`,
  library: `${NS}.library`,
  theme: `${NS}.theme`,
});
export const STORE_VERSION = 1;
export const EXPORT_FORMAT = "snippet-writer.snippets";
export const THEMES = Object.freeze(["light", "dark", "system"]);

export const STORE_LIMITS = Object.freeze({
  custom: 300,
  hidden: 1000,
  favourites: 1000,
  recent: 8,
  importBytes: 512 * 1024,
});

const BLOCK_ID_RE = /^[A-Za-z0-9][A-Za-z0-9-]{2,63}$/;
const ITEM_ID_RE = /^[A-Za-z0-9][A-Za-z0-9-]{1,79}$/;
export const CUSTOM_ID_RE = /^c-[A-Za-z0-9-]{4,64}$/;

const isPlainObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);

function parseJson(text) {
  try {
    return { data: JSON.parse(text) };
  } catch {
    return { error: "not valid JSON" };
  }
}

// --- theme -------------------------------------------------------------------

export function parseTheme(raw) {
  return THEMES.includes(raw) ? raw : "system";
}

// --- document ------------------------------------------------------------------

// Validate one stored block. Returns a clean copy or null.
export function normalizeBlock(raw) {
  if (!isPlainObject(raw) || typeof raw.id !== "string" || !BLOCK_ID_RE.test(raw.id)) return null;
  if (raw.type === "text") {
    if (typeof raw.text !== "string" || raw.text.length > DOC_LIMITS.text) return null;
    return { id: raw.id, type: "text", text: raw.text };
  }
  if (raw.type === "heading") {
    if (typeof raw.text !== "string" || raw.text.length > DOC_LIMITS.heading || !HEADING_LEVELS.includes(raw.level)) return null;
    return { id: raw.id, type: "heading", level: raw.level, text: raw.text };
  }
  if (raw.type === "snippet") {
    if (typeof raw.snippetId !== "string" || !ITEM_ID_RE.test(raw.snippetId)) return null;
    if (typeof raw.template !== "string" || raw.template.length > TEMPLATE_LIMITS.builtinTemplate) return null;
    if (!parseTemplate(raw.template).ok) return null;
    const names = namesOf(raw.template);
    const long = raw.long === undefined ? [] : raw.long;
    if (!Array.isArray(long) || !long.every((n) => typeof n === "string" && names.includes(n))) return null;
    if (raw.values !== undefined && !isPlainObject(raw.values)) return null;
    const values = {};
    for (const name of names) {
      const v = raw.values && Object.hasOwn(raw.values, name) ? raw.values[name] : "";
      const max = long.includes(name) ? TEMPLATE_LIMITS.longValue : TEMPLATE_LIMITS.value;
      if (typeof v !== "string" || v.length > max) return null;
      values[name] = v;
    }
    return { id: raw.id, type: "snippet", snippetId: raw.snippetId, template: raw.template, long: [...new Set(long)], values };
  }
  return null;
}

export function serializeDocument(blocks) {
  return JSON.stringify({ version: STORE_VERSION, blocks });
}

// Never throws. Returns { blocks, dropped, error }; error is set when the text is unusable.
export function parseDocument(text) {
  if (text === null || text === undefined || text === "") return { blocks: [], dropped: 0, error: null };
  const { data, error } = parseJson(text);
  if (error) return { blocks: [], dropped: 0, error };
  if (!isPlainObject(data) || !Array.isArray(data.blocks)) return { blocks: [], dropped: 0, error: "no 'blocks' list" };
  if (data.version !== STORE_VERSION) return { blocks: [], dropped: 0, error: `unsupported version ${JSON.stringify(data.version)?.slice(0, 20)}` };
  const seen = new Set();
  const blocks = [];
  let dropped = 0;
  for (const raw of data.blocks) {
    const clean = normalizeBlock(raw);
    if (!clean || seen.has(clean.id) || blocks.length >= DOC_LIMITS.blocks) {
      dropped += 1;
      continue;
    }
    seen.add(clean.id);
    blocks.push(clean);
  }
  return { blocks, dropped, error: null };
}

// --- library: custom snippets, hidden, favourites, recent ----------------------

export function normalizeCustom(raw) {
  if (!isPlainObject(raw) || typeof raw.id !== "string" || !CUSTOM_ID_RE.test(raw.id)) return null;
  for (const key of ["template", "description", "example", "kind"]) {
    if (raw[key] !== undefined && typeof raw[key] !== "string") return null;
  }
  const checked = validateCustomDraft(raw);
  return checked.ok ? { id: raw.id, ...checked.value } : null;
}

function idList(raw, max) {
  if (raw === undefined) return { list: [], dropped: 0 };
  if (!Array.isArray(raw)) return { list: [], dropped: 1 };
  const list = [];
  let dropped = 0;
  for (const id of raw) {
    if (typeof id !== "string" || !ITEM_ID_RE.test(id) || list.includes(id) || list.length >= max) dropped += 1;
    else list.push(id);
  }
  return { list, dropped };
}

export const emptyLibrary = () => ({ custom: [], hidden: [], favourites: [], recent: [] });

export function serializeLibrary(lib) {
  return JSON.stringify({ version: STORE_VERSION, custom: lib.custom, hidden: lib.hidden, favourites: lib.favourites, recent: lib.recent });
}

// Never throws. Returns { library, dropped, error }.
export function parseLibrary(text) {
  if (text === null || text === undefined || text === "") return { library: emptyLibrary(), dropped: 0, error: null };
  const { data, error } = parseJson(text);
  if (error) return { library: emptyLibrary(), dropped: 0, error };
  if (!isPlainObject(data)) return { library: emptyLibrary(), dropped: 0, error: "not an object" };
  if (data.version !== STORE_VERSION) return { library: emptyLibrary(), dropped: 0, error: `unsupported version ${JSON.stringify(data.version)?.slice(0, 20)}` };
  let dropped = 0;
  const custom = [];
  if (data.custom !== undefined && !Array.isArray(data.custom)) dropped += 1;
  for (const raw of Array.isArray(data.custom) ? data.custom : []) {
    const clean = normalizeCustom(raw);
    if (!clean || custom.some((c) => c.id === clean.id) || custom.length >= STORE_LIMITS.custom) dropped += 1;
    else custom.push(clean);
  }
  const hidden = idList(data.hidden, STORE_LIMITS.hidden);
  const favourites = idList(data.favourites, STORE_LIMITS.favourites);
  const recent = idList(data.recent, STORE_LIMITS.recent);
  dropped += hidden.dropped + favourites.dropped + recent.dropped;
  return { library: { custom, hidden: hidden.list, favourites: favourites.list, recent: recent.list }, dropped, error: null };
}

// Most recent first, without duplicates, capped.
export function pushRecent(recent, id, max = STORE_LIMITS.recent) {
  return [id, ...recent.filter((r) => r !== id)].slice(0, max);
}

export function toggleInList(list, id) {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

// --- export / import of custom snippets ------------------------------------------

export function exportSnippets(custom, now = new Date()) {
  return `${JSON.stringify(
    {
      format: EXPORT_FORMAT,
      version: STORE_VERSION,
      exported: now.toISOString(),
      snippets: custom.map(({ id, template, description, example, kind }) => ({ id, template, description, example, kind })),
    },
    null,
    2,
  )}\n`;
}

const TOP_KEYS = new Set(["format", "version", "exported", "snippets"]);
const ENTRY_KEYS = new Set(["id", "template", "description", "example", "kind"]);

// Strict, all-or-nothing parse of an import file. Returns { snippets } or { error }.
export function parseSnippetImport(text, { bytes = new TextEncoder().encode(String(text)).length } = {}) {
  if (bytes > STORE_LIMITS.importBytes) return { error: `the file is larger than ${STORE_LIMITS.importBytes / 1024} KB` };
  const { data, error } = parseJson(text);
  if (error) return { error: "the file is not valid JSON" };
  if (!isPlainObject(data)) return { error: "the file does not contain a snippet export object" };
  const extra = Object.keys(data).filter((k) => !TOP_KEYS.has(k));
  if (extra.length) return { error: `unexpected field “${extra[0].slice(0, 40)}”` };
  if (data.format !== EXPORT_FORMAT) return { error: `this is not a snippet export (format must be “${EXPORT_FORMAT}”)` };
  if (data.version !== STORE_VERSION) return { error: `unsupported version ${JSON.stringify(data.version)?.slice(0, 20)}` };
  if (data.exported !== undefined && typeof data.exported !== "string") return { error: "“exported” must be a date string" };
  if (!Array.isArray(data.snippets)) return { error: "“snippets” must be a list" };
  if (data.snippets.length > STORE_LIMITS.custom) return { error: `the file has more than ${STORE_LIMITS.custom} snippets` };
  const snippets = [];
  for (const [i, raw] of data.snippets.entries()) {
    const where = `snippet ${i + 1}`;
    if (!isPlainObject(raw)) return { error: `${where} is not an object` };
    const unknown = Object.keys(raw).filter((k) => !ENTRY_KEYS.has(k));
    if (unknown.length) return { error: `${where} has an unexpected field “${unknown[0].slice(0, 40)}”` };
    if (typeof raw.id !== "string" || !CUSTOM_ID_RE.test(raw.id)) return { error: `${where} has a missing or invalid id` };
    for (const key of ["template", "description", "example", "kind"]) {
      if (raw[key] !== undefined && typeof raw[key] !== "string") return { error: `${where}: “${key}” must be text` };
    }
    const checked = validateCustomDraft(raw);
    if (!checked.ok) return { error: `${where}: ${checked.error}` };
    if (snippets.some((s) => s.id === raw.id)) return { error: `${where} repeats the id of an earlier snippet` };
    snippets.push({ id: raw.id, ...checked.value });
  }
  return { snippets };
}

const templateKey = (t) => t.toLowerCase();

// Merge imported snippets into the current custom list without overwriting anything.
// A snippet whose text already exists (custom or built-in) is skipped as a duplicate;
// one whose id is taken by a different snippet gets a new id.
export function mergeImport(current, incoming, { makeId, builtinTemplates = [] } = {}) {
  const merged = [...current];
  const ids = new Set(current.map((s) => s.id));
  const texts = new Set([...current.map((s) => templateKey(s.template)), ...builtinTemplates.map(templateKey)]);
  let added = 0;
  let duplicates = 0;
  let renamed = 0;
  let overLimit = 0;
  for (const snippet of incoming) {
    if (texts.has(templateKey(snippet.template))) {
      duplicates += 1;
      continue;
    }
    if (merged.length >= STORE_LIMITS.custom) {
      overLimit += 1;
      continue;
    }
    let copy = snippet;
    if (ids.has(snippet.id)) {
      copy = { ...snippet, id: makeId() };
      renamed += 1;
    }
    merged.push(copy);
    ids.add(copy.id);
    texts.add(templateKey(copy.template));
    added += 1;
  }
  return { custom: merged, added, duplicates, renamed, overLimit };
}
