// Pure snippet logic: validation, parsing, merging and search.
// No DOM or storage access, so it can be unit-tested in Node.

export const STORE_VERSION = 1;
export const LIMITS = Object.freeze({
  title: 120,
  lang: 24,
  body: 20_000,
  snippets: 1_000,
  // localStorage holds about 5 million UTF-16 code units per origin. Exported as
  // indented UTF-8 that is at most ~15 MB, so anything the app can store can be
  // imported again.
  importBytes: 16 * 1024 * 1024,
});

// Largest timestamp a JavaScript Date can represent (ms since the epoch).
const MAX_DATE_MS = 8.64e15;

const LANG_RE = /^[\w+#.-]*$/;
const ID_RE = /^[A-Za-z0-9-]{8,64}$/;

export function newId(cryptoImpl = globalThis.crypto) {
  // randomUUID needs a secure context (https or localhost); getRandomValues does not.
  if (typeof cryptoImpl?.randomUUID === "function") {
    try {
      return cryptoImpl.randomUUID();
    } catch {
      // fall through
    }
  }
  const bytes = cryptoImpl.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// Returns { ok: true, value } with normalised fields, or { ok: false, error }.
export function validateDraft({ title, lang = "", body }) {
  const t = typeof title === "string" ? title.trim() : "";
  const l = typeof lang === "string" ? lang.trim().toLowerCase() : "";
  const b = typeof body === "string" ? body.replace(/\r\n?/g, "\n") : "";
  if (!t) return { ok: false, error: "Title is required." };
  if (t.length > LIMITS.title) return { ok: false, error: `Title is longer than ${LIMITS.title} characters.` };
  if (l.length > LIMITS.lang || !LANG_RE.test(l)) {
    return { ok: false, error: "Language may only contain letters, digits and + # . - _ (max 24)." };
  }
  if (!b.trim()) return { ok: false, error: "Content is required." };
  if (b.length > LIMITS.body) return { ok: false, error: `Content is longer than ${LIMITS.body} characters.` };
  return { ok: true, value: { title: t, lang: l, body: b } };
}

function isTimestamp(value) {
  return Number.isSafeInteger(value) && value > 0 && value <= MAX_DATE_MS;
}

// Validate one stored or imported snippet. Returns a clean copy or null.
export function normalizeSnippet(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const draft = validateDraft(raw);
  if (!draft.ok) return null;
  if (typeof raw.id !== "string" || !ID_RE.test(raw.id)) return null;
  if (!isTimestamp(raw.createdAt) || !isTimestamp(raw.updatedAt)) return null;
  return { id: raw.id, ...draft.value, createdAt: raw.createdAt, updatedAt: raw.updatedAt };
}

export function createSnippet(draft, { id = newId(), now = Date.now() } = {}) {
  const checked = validateDraft(draft);
  if (!checked.ok) throw new Error(checked.error);
  return { id, ...checked.value, createdAt: now, updatedAt: now };
}

export function updateSnippet(snippets, id, draft, { now = Date.now() } = {}) {
  const checked = validateDraft(draft);
  if (!checked.ok) throw new Error(checked.error);
  return snippets.map((s) => (s.id === id ? { ...s, ...checked.value, updatedAt: now } : s));
}

export function serialize(snippets) {
  return JSON.stringify({ version: STORE_VERSION, snippets });
}

// Parse stored or imported JSON. Never throws.
// Returns { snippets, dropped, error }: error is set when the text is unusable.
export function parseStore(text) {
  if (text === null || text === undefined || text === "") return { snippets: [], dropped: 0, error: null };
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { snippets: [], dropped: 0, error: "not valid JSON" };
  }
  if (!data || typeof data !== "object" || !Array.isArray(data.snippets)) {
    return { snippets: [], dropped: 0, error: "no 'snippets' list" };
  }
  if (data.version !== STORE_VERSION) {
    return { snippets: [], dropped: 0, error: `unsupported version ${JSON.stringify(data.version)}` };
  }
  const seen = new Set();
  const snippets = [];
  let dropped = 0;
  for (const raw of data.snippets) {
    const clean = normalizeSnippet(raw);
    if (!clean || seen.has(clean.id) || snippets.length >= LIMITS.snippets) {
      dropped += 1;
      continue;
    }
    seen.add(clean.id);
    snippets.push(clean);
  }
  return { snippets, dropped, error: null };
}

// Merge imported snippets into the current list.
// Identical entries are skipped; an id clash with different content gets a new id.
export function mergeImport(current, incoming, { makeId = newId } = {}) {
  const byId = new Map(current.map((s) => [s.id, s]));
  const merged = [...current];
  let added = 0;
  let skipped = 0;
  for (const snippet of incoming) {
    if (merged.length >= LIMITS.snippets) {
      skipped += 1;
      continue;
    }
    const existing = byId.get(snippet.id);
    if (existing) {
      const same = existing.title === snippet.title && existing.lang === snippet.lang && existing.body === snippet.body;
      if (same) {
        skipped += 1;
        continue;
      }
      const copy = { ...snippet, id: makeId() };
      merged.push(copy);
      byId.set(copy.id, copy);
    } else {
      merged.push(snippet);
      byId.set(snippet.id, snippet);
    }
    added += 1;
  }
  return { snippets: merged, added, skipped };
}

export function searchSnippets(snippets, query) {
  const terms = String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
  const sorted = [...snippets].sort((a, b) => b.updatedAt - a.updatedAt);
  if (!terms.length) return sorted;
  return sorted.filter((s) => {
    const haystack = `${s.title}\n${s.lang}\n${s.body}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}
