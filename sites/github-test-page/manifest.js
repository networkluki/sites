// Validation and querying of sites/manifest.json.
//
// Pure module: no DOM, no network, no globals. The rules mirror
// validate_meta() and manifest_for() in scripts/sites.py, which generates the
// manifest, so anything the generator would not write is rejected here.

export const MANIFEST_VERSION = 1;
export const STATUSES = Object.freeze(["idea", "wip", "done", "archived"]);
export const STATUS_LABELS = Object.freeze({ idea: "Idea", wip: "In progress", done: "Done", archived: "Archived" });
export const LIMITS = Object.freeze({ title: 80, description: 280, tags: 10, entries: 1000, bytes: 1_000_000 });

export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;
export const TAG_RE = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const ENTRY_KEYS = Object.freeze(["slug", "path", "title", "description", "status", "tags", "created"]);
const TOP_KEYS = Object.freeze(["version", "sites"]);

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;

/** A real calendar date in YYYY-MM-DD form (rejects 2026-02-30, like Python's date.fromisoformat). */
export function isValidDate(text) {
  if (typeof text !== "string" || !DATE_RE.test(text)) return false;
  const [y, m, d] = text.split("-").map(Number);
  if (y < 1 || m < 1 || m > 12 || d < 1) return false;
  const date = new Date(Date.UTC(2000, m - 1, d));
  date.setUTCFullYear(y);
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Short, single-line rendering of an untrusted value for error messages. */
export function describe(value, max = 40) {
  let text;
  try {
    text = typeof value === "string" ? JSON.stringify(value) : JSON.stringify(value) ?? String(value);
  } catch {
    text = Object.prototype.toString.call(value);
  }
  text = String(text).replace(/[\u0000-\u001f\u007f]/g, "");
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * Validate one manifest entry.
 * Returns { ok: true, value } or { ok: false, errors, slug } where slug is the
 * entry's slug if (and only if) it is itself well-formed.
 */
export function validateEntry(raw) {
  if (!isPlainObject(raw)) return { ok: false, slug: null, errors: ["entry must be a JSON object"] };
  const errors = [];

  for (const key of Object.keys(raw).sort()) {
    if (!ENTRY_KEYS.includes(key)) errors.push(`unknown key ${describe(key)}`);
  }
  for (const key of ENTRY_KEYS) {
    if (!Object.hasOwn(raw, key)) errors.push(`missing '${key}'`);
  }

  const { slug, path, title, description, status, tags, created } = raw;
  const slugOk = typeof slug === "string" && SLUG_RE.test(slug);
  if (Object.hasOwn(raw, "slug") && !slugOk) errors.push(`invalid slug ${describe(slug)}`);

  if (Object.hasOwn(raw, "path")) {
    if (!slugOk) {
      if (typeof path !== "string") errors.push("'path' must be a string");
    } else if (path !== `sites/${slug}/`) {
      errors.push(`'path' must be "sites/${slug}/", got ${describe(path)}`);
    }
  }

  if (Object.hasOwn(raw, "title")) {
    if (typeof title !== "string" || !title.trim()) errors.push("'title' must be a non-empty string");
    else if (title.length > LIMITS.title) errors.push(`'title' is longer than ${LIMITS.title} characters`);
    else if (title !== title.trim()) errors.push("'title' has leading or trailing whitespace");
  }

  if (Object.hasOwn(raw, "description")) {
    if (typeof description !== "string") errors.push("'description' must be a string");
    else if (description.length > LIMITS.description) errors.push(`'description' is longer than ${LIMITS.description} characters`);
  }

  if (Object.hasOwn(raw, "status") && !STATUSES.includes(status)) {
    errors.push(`'status' must be one of ${STATUSES.join(", ")}, got ${describe(status)}`);
  }

  if (Object.hasOwn(raw, "tags")) {
    if (!Array.isArray(tags)) {
      errors.push("'tags' must be a list");
    } else {
      if (tags.length > LIMITS.tags) errors.push(`'tags' has more than ${LIMITS.tags} entries`);
      const bad = tags.filter((t) => typeof t !== "string" || !TAG_RE.test(t));
      if (bad.length) errors.push(`invalid tag ${describe(bad[0])}`);
      if (new Set(tags.map(String)).size !== tags.length) errors.push("'tags' contains duplicates");
    }
  }

  if (Object.hasOwn(raw, "created") && !isValidDate(created)) {
    errors.push(`'created' must be a real date in YYYY-MM-DD form, got ${describe(created)}`);
  }

  if (errors.length) return { ok: false, slug: slugOk ? slug : null, errors };
  return {
    ok: true,
    value: Object.freeze({ slug, path, title, description, status, tags: Object.freeze([...tags]), created }),
  };
}

/**
 * Validate a parsed manifest.
 * Returns { ok: false, error } when the overall shape is wrong (fail closed),
 * otherwise { ok: true, sites, invalid } with every bad entry listed in
 * `invalid` as { index, slug, errors }.
 */
export function validateManifest(data) {
  if (!isPlainObject(data)) return { ok: false, error: "the manifest must be a JSON object" };
  const unknown = Object.keys(data).filter((key) => !TOP_KEYS.includes(key));
  if (unknown.length) return { ok: false, error: `unknown top-level key ${describe(unknown[0])}` };
  if (data.version !== MANIFEST_VERSION) {
    return { ok: false, error: `unsupported manifest version ${describe(data.version)} (expected ${MANIFEST_VERSION})` };
  }
  if (!Array.isArray(data.sites)) return { ok: false, error: "'sites' must be a list" };
  if (data.sites.length > LIMITS.entries) return { ok: false, error: `more than ${LIMITS.entries} sites` };

  const sites = [];
  const invalid = [];
  const seen = new Set();
  data.sites.forEach((raw, index) => {
    const result = validateEntry(raw);
    if (result.ok && seen.has(result.value.slug)) {
      invalid.push({ index, slug: result.value.slug, errors: [`duplicate slug "${result.value.slug}"`] });
      return;
    }
    if (!result.ok) {
      invalid.push({ index, slug: result.slug, errors: result.errors });
      return;
    }
    seen.add(result.value.slug);
    sites.push(result.value);
  });
  return { ok: true, sites, invalid };
}

/** Parse the response body of manifest.json, then validate it. */
export function parseManifestText(text) {
  if (typeof text !== "string") return { ok: false, error: "the manifest is not text" };
  if (text.length > LIMITS.bytes) return { ok: false, error: `the manifest is larger than ${LIMITS.bytes} bytes` };
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "the manifest is not valid JSON" };
  }
  return validateManifest(data);
}

/** Counts by status (every status present, zero included) and by tag (most used first, then A-Z). */
export function countBy(sites) {
  const status = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  const tagCounts = new Map();
  for (const site of sites) {
    status[site.status] += 1;
    for (const tag of site.tags) tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
  }
  const tags = [...tagCounts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return { total: sites.length, status, tags };
}

/** Normalise a free-text search query into lowercase terms (bounded). */
export function searchTerms(query) {
  return String(query ?? "")
    .slice(0, 200)
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 20);
}

/**
 * Filter sites by search query (every term must match title, description,
 * slug, status or a tag), status ("all" or a status) and tag ("" for any).
 */
export function filterSites(sites, { query = "", status = "all", tag = "" } = {}) {
  const terms = searchTerms(query);
  return sites.filter((site) => {
    if (status !== "all" && site.status !== status) return false;
    if (tag && !site.tags.includes(tag)) return false;
    if (!terms.length) return true;
    const haystack = [site.title, site.description, site.slug, site.status, STATUS_LABELS[site.status], ...site.tags]
      .join(" ")
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

/**
 * Absolute URL of a validated site entry, resolved against the repository
 * root. Throws if the result would leave the root's origin or folder.
 */
export function siteUrl(entry, rootUrl) {
  if (!entry || typeof entry.slug !== "string" || !SLUG_RE.test(entry.slug) || entry.path !== `sites/${entry.slug}/`) {
    throw new TypeError("not a validated site entry");
  }
  const root = new URL(rootUrl);
  const url = new URL(entry.path, root);
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) throw new TypeError("site URL escapes the root");
  return url.href;
}
