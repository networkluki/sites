// Pure résumé logic: plain-text sanitising, JSON Resume validation for imports and
// stored data, path helpers for in-place editing, date formatting and accent colours.
// No DOM or storage access, so it can be unit-tested in Node.

export const SCHEMA_URL = "https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json";
export const LAYOUTS = Object.freeze(["classic", "modern"]);
export const DEFAULT_ACCENT = "#1f6f8b";
export const LIMITS = Object.freeze({
  importBytes: 1024 * 1024,
  short: 200, // names, titles, labels
  long: 1200, // summaries, descriptions, highlights
  entries: 30, // items per section
  bullets: 20, // highlights / courses per item
  keywords: 40,
});

// The JSON Resume date pattern ("YYYY", "YYYY-MM" or "YYYY-MM-DD"), from schema.json.
const ISO8601 = /^([1-2][0-9]{3}-[0-1][0-9]-[0-3][0-9]|[1-2][0-9]{3}-[0-1][0-9]|[1-2][0-9]{3})$/;
const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/;
const HEX = /^#[0-9a-f]{6}$/i;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// C0/C1 control characters, bidirectional overrides/isolates, BOM and other invisible
// format characters that could hide or reorder text. Newlines and tabs count as
// whitespace and are collapsed.
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F­؜᠎​‎‏‪-‮⁠-⁤⁦-⁯﻿￹-￻]/g;

/**
 * Normalise any value to a single line of plain text: removes control and invisible
 * formatting characters, collapses whitespace and limits the length (in code points,
 * so emoji are never cut in half). Markup is kept as literal text; the page only ever
 * inserts it with textContent.
 */
export function sanitizePlainText(value, max = LIMITS.long) {
  if (value === null || value === undefined) return "";
  const text = String(value).normalize("NFC").replace(UNSAFE_CHARS, "").replace(/\s+/g, " ").trim();
  const chars = Array.from(text);
  return chars.length > max ? chars.slice(0, max).join("").trimEnd() : text;
}

/** Split a comma-separated keyword list typed by the user. */
export function splitList(value, max = LIMITS.keywords) {
  return sanitizePlainText(value, LIMITS.long * 2)
    .split(",")
    .map((s) => sanitizePlainText(s, LIMITS.short))
    .filter(Boolean)
    .slice(0, max);
}

export function isSafeUrl(value) {
  if (typeof value !== "string" || !value) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export const isEmail = (value) => typeof value === "string" && value.length <= LIMITS.short && EMAIL.test(value);
export const isHexColor = (value) => typeof value === "string" && HEX.test(value);
export const isPlainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

// --- validation ----------------------------------------------------------------------

class InvalidResume extends Error {}

const fail = (path, message) => {
  throw new InvalidResume(`${path} ${message}`);
};

// Field kinds: text (short), long, date, url, email, list (of short strings), bullets (of long strings).
const KINDS = {
  text: (v, path) => {
    if (typeof v !== "string") fail(path, "must be text");
    return sanitizePlainText(v, LIMITS.short);
  },
  long: (v, path) => {
    if (typeof v !== "string") fail(path, "must be text");
    return sanitizePlainText(v, LIMITS.long);
  },
  date: (v, path) => {
    if (typeof v !== "string" || (v && !ISO8601.test(v))) fail(path, "must be a date like 2024, 2024-05 or 2024-05-31");
    return v;
  },
  url: (v, path) => {
    if (typeof v !== "string" || (v && !isSafeUrl(v))) fail(path, "must be an http(s) URL");
    return v ? new URL(v).href : "";
  },
  email: (v, path) => {
    if (typeof v !== "string" || (v && !isEmail(v))) fail(path, "must be an email address");
    return v;
  },
  list: (v, path) => {
    if (!Array.isArray(v) || v.some((s) => typeof s !== "string")) fail(path, "must be a list of text");
    if (v.length > LIMITS.keywords) fail(path, `has more than ${LIMITS.keywords} entries`);
    return v.map((s) => sanitizePlainText(s, LIMITS.short)).filter(Boolean);
  },
  bullets: (v, path) => {
    if (!Array.isArray(v) || v.some((s) => typeof s !== "string")) fail(path, "must be a list of text");
    if (v.length > LIMITS.bullets) fail(path, `has more than ${LIMITS.bullets} entries`);
    return v.map((s) => sanitizePlainText(s, LIMITS.long)).filter(Boolean);
  },
};

// The parts of the JSON Resume schema this page shows and edits (field names checked
// against jsonresume/resume-schema schema.json, v1.0.0).
const SECTION_FIELDS = {
  work: { name: "text", position: "text", location: "text", url: "url", startDate: "date", endDate: "date", summary: "long", highlights: "bullets" },
  projects: { name: "text", description: "long", highlights: "bullets", keywords: "list", url: "url", startDate: "date", endDate: "date" },
  education: { institution: "text", url: "url", area: "text", studyType: "text", startDate: "date", endDate: "date", score: "text", courses: "list" },
  certificates: { name: "text", date: "date", issuer: "text", url: "url" },
  skills: { name: "text", level: "text", keywords: "list" },
  languages: { language: "text", fluency: "text" },
};
const BASICS_FIELDS = { name: "text", label: "text", email: "email", phone: "text", url: "url", summary: "long" };
const LOCATION_FIELDS = { address: "text", postalCode: "text", city: "text", countryCode: "text", region: "text" };
const PROFILE_FIELDS = { network: "text", username: "text", url: "url" };
export const SECTIONS = Object.freeze(Object.keys(SECTION_FIELDS));

function pick(raw, fields, path, ignored) {
  if (!isPlainObject(raw)) fail(path, "must be an object");
  const out = {};
  for (const key of Object.keys(raw)) {
    if (!Object.hasOwn(fields, key)) {
      ignored.push(`${path}.${key}`);
      continue;
    }
    const value = raw[key];
    if (value === null || value === undefined) continue;
    const clean = KINDS[fields[key]](value, `${path}.${key}`);
    if (clean !== "" && !(Array.isArray(clean) && clean.length === 0)) out[key] = clean;
  }
  return out;
}

function pickList(raw, fields, path, ignored, max = LIMITS.entries) {
  if (!Array.isArray(raw)) fail(path, "must be a list");
  if (raw.length > max) fail(path, `has more than ${max} entries`);
  return raw.map((item, i) => pick(item, fields, `${path}[${i}]`, ignored));
}

/**
 * Validate an imported or stored résumé (JSON Resume format). Fails closed: any known
 * field with the wrong type rejects the whole document. Unknown fields are dropped and
 * reported. Returns { ok: true, resume, ignored } or { ok: false, error }.
 */
export function validateResume(raw) {
  const ignored = [];
  try {
    if (!isPlainObject(raw)) fail("The file", "must contain a JSON object");
    if (!isPlainObject(raw.basics)) fail("basics", "is missing");
    const { location: rawLocation, profiles: rawProfiles, image, ...rawBasics } = raw.basics;
    const basics = pick(rawBasics, BASICS_FIELDS, "basics", ignored);
    if (!basics.name) fail("basics.name", "is missing");
    if (rawLocation !== undefined && rawLocation !== null) {
      const location = pick(rawLocation, LOCATION_FIELDS, "basics.location", ignored);
      if (Object.keys(location).length) basics.location = location;
    }
    if (rawProfiles !== undefined && rawProfiles !== null) {
      basics.profiles = pickList(rawProfiles, PROFILE_FIELDS, "basics.profiles", ignored, 12);
    }
    if (image) ignored.push("basics.image"); // photos are not shown
    const resume = { $schema: SCHEMA_URL, basics };
    for (const key of Object.keys(raw)) {
      if (key === "basics" || key === "$schema" || key === "meta") continue;
      if (!Object.hasOwn(SECTION_FIELDS, key)) {
        ignored.push(key);
        continue;
      }
      if (raw[key] === null || raw[key] === undefined) continue;
      resume[key] = pickList(raw[key], SECTION_FIELDS[key], key, ignored);
    }
    return { ok: true, resume, ignored };
  } catch (error) {
    if (error instanceof InvalidResume) return { ok: false, error: error.message };
    throw error;
  }
}

/** Parse JSON text, then validate. Never throws. */
export function parseResumeJson(text) {
  if (typeof text !== "string" || !text.trim()) return { ok: false, error: "The file is empty" };
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "The file is not valid JSON" };
  }
  return validateResume(data);
}

/** The document written by "Export JSON". */
export function exportResume(resume, now = new Date()) {
  const { $schema, ...rest } = resume;
  return { $schema: $schema || SCHEMA_URL, ...rest, meta: { version: "v1.0.0", lastModified: now.toISOString().replace(/\.\d{3}Z$/, "") } };
}

// --- editing paths ------------------------------------------------------------------

const PATH_PART = /^(?:[A-Za-z$][\w$]*|\d{1,3})$/;
const FORBIDDEN = new Set(["__proto__", "prototype", "constructor"]);

export function parsePath(path) {
  const parts = String(path).split(".");
  if (!parts.length || parts.some((p) => !PATH_PART.test(p) || FORBIDDEN.has(p))) throw new Error(`invalid path ${JSON.stringify(path)}`);
  return parts.map((p) => (/^\d+$/.test(p) ? Number(p) : p));
}

export function getAt(obj, path) {
  let cur = obj;
  for (const part of parsePath(path)) {
    if (cur === null || typeof cur !== "object" || !Object.hasOwn(cur, part)) return undefined;
    cur = cur[part];
  }
  return cur;
}

/** Return a copy of obj with the value at path replaced (the path must already exist). */
export function setAt(obj, path, value) {
  const parts = parsePath(path);
  const copy = structuredClone(obj);
  let cur = copy;
  for (const part of parts.slice(0, -1)) {
    if (cur === null || typeof cur !== "object" || !Object.hasOwn(cur, part)) throw new Error(`no field at ${path}`);
    cur = cur[part];
  }
  const last = parts.at(-1);
  if (cur === null || typeof cur !== "object" || !Object.hasOwn(cur, last)) throw new Error(`no field at ${path}`);
  cur[last] = value;
  return copy;
}

// --- display helpers ------------------------------------------------------------------

export function formatDate(value) {
  if (typeof value !== "string" || !ISO8601.test(value)) return "";
  const [year, month] = value.split("-");
  const m = Number(month);
  return month && m >= 1 && m <= 12 ? `${MONTHS[m - 1]} ${year}` : year;
}

export function formatRange(start, end) {
  const a = formatDate(start);
  const b = formatDate(end);
  if (!a && !b) return "";
  if (!a) return b;
  return `${a} – ${b || "Present"}`;
}

/** URL shown as text: without the scheme and trailing slash. */
export function displayUrl(url) {
  return String(url).replace(/^https?:\/\//, "").replace(/\/$/, "");
}

// --- colours --------------------------------------------------------------------------

function channels(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

function luminance(hex) {
  const [r, g, b] = channels(hex).map((c) => c / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * The accent is used for headings and rules on a white page. If the chosen colour is
 * too light for text, return a darker shade of it that reaches WCAG AA (4.5:1).
 */
export function readableAccent(hex, background = "#ffffff", target = 4.5) {
  const base = isHexColor(hex) ? hex.toLowerCase() : DEFAULT_ACCENT;
  let [r, g, b] = channels(base);
  let out = base;
  for (let i = 0; i < 40 && contrastRatio(out, background) < target; i += 1) {
    [r, g, b] = [r, g, b].map((c) => Math.floor(c * 0.92));
    out = `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
  }
  return out;
}

/** Validate stored preferences; anything unknown falls back to the default. */
export function normalizePrefs(raw) {
  const prefs = isPlainObject(raw) ? raw : {};
  return {
    layout: LAYOUTS.includes(prefs.layout) ? prefs.layout : "classic",
    accent: isHexColor(prefs.accent) ? prefs.accent.toLowerCase() : DEFAULT_ACCENT,
  };
}
