// Project records: creation, validation, schema migrations and file helpers. A project is
// a set of files (pages, css/, js/, assets/) plus settings (meta defaults, design
// variables, dependencies, custom code, global components, custom keyframes).

import { isAllowedType, isPagePath, isTextPath, mimeFor, sanitizePath } from "./paths.js";
import { normalizeVars } from "./css-gen.js";
import { DEFAULT_DEPS, normalizeDeps } from "./deps.js";
import { INJECT_MAX, INJECT_SLOTS } from "./validate.js";
import { validateKeyframes } from "./css-gen.js";
import { isValidLang, isHttpsUrl, ROBOTS, TWITTER_CARDS } from "./meta.js";
import { isHexColor } from "./contrast.js";

export const PROJECT_SCHEMA = 2;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_PROJECT_BYTES = 20 * 1024 * 1024;
export const MAX_FILES = 1000;
export const RESERVED_DIRS = ["css/generated", "js/generated"];

export function randomId(prefix = "p") {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  return `${prefix}-${[...bytes].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export function defaultSettings() {
  return {
    defaults: { lang: "en", author: "", themeColor: "", favicon: "", robots: "index, follow", twitterCard: "summary_large_image", ogImage: "" },
    vars: normalizeVars(null),
    deps: DEFAULT_DEPS.map((d) => ({ ...d })),
    inject: { preview: true, project: { head: "", bodyStart: "", bodyEnd: "" }, pages: {} },
    globals: {},
    keyframes: [],
  };
}

export function textFile(text) {
  return { text: String(text) };
}

export function binaryFile(data, mime) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  return { data: bytes, mime };
}

export function createProject({ name, files, settings, template = null, now = Date.now() }) {
  const project = {
    schema: PROJECT_SCHEMA,
    id: randomId("p"),
    name: String(name || "Untitled site").slice(0, 80),
    created: now,
    updated: now,
    template,
    files: {},
    folders: [],
    settings: normalizeSettings({ ...defaultSettings(), ...(settings || {}) }),
  };
  for (const [path, content] of Object.entries(files || {})) {
    project.files[path] = typeof content === "string" ? textFile(content) : content;
  }
  return project;
}

export function blankPage({ title = "New page", lang = "en", heading = "New page" } = {}) {
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <meta name="description" content="">
  <link rel="stylesheet" href="css/style.css">
</head>
<body>
  <a class="visually-hidden-focusable" href="#main">Skip to content</a>
  <main id="main" class="container py-5">
    <h1>${heading}</h1>
    <p class="lead">Drag blocks onto the page or edit the code.</p>
  </main>
  <script src="js/main.js"></script>
</body>
</html>
`;
}

export function blankProject(name) {
  return createProject({
    name,
    files: {
      "index.html": blankPage({ title: name || "My site", heading: name || "My site" }),
      "css/style.css": "/* Your styles */\n",
      "js/main.js": "// Your scripts\n",
    },
  });
}

// --- validation and migration --------------------------------------------------------------

function cleanSnippets(obj) {
  const out = { head: "", bodyStart: "", bodyEnd: "" };
  for (const slot of INJECT_SLOTS) if (typeof obj?.[slot] === "string" && obj[slot].length <= INJECT_MAX) out[slot] = obj[slot];
  return out;
}

export function normalizeSettings(s) {
  const src = s && typeof s === "object" ? s : {};
  const d = defaultSettings();
  const def = src.defaults || {};
  const defaults = {
    lang: isValidLang(def.lang) ? def.lang : d.defaults.lang,
    author: typeof def.author === "string" ? def.author.slice(0, 120) : "",
    themeColor: isHexColor(def.themeColor) ? def.themeColor : "",
    favicon: typeof def.favicon === "string" && def.favicon.length <= 2000 ? def.favicon : "",
    robots: ROBOTS.includes(def.robots) ? def.robots : d.defaults.robots,
    twitterCard: TWITTER_CARDS.includes(def.twitterCard) ? def.twitterCard : d.defaults.twitterCard,
    ogImage: typeof def.ogImage === "string" && (isHttpsUrl(def.ogImage) || /^[\w./-]+\.(png|jpe?g|webp|svg|gif)$/i.test(def.ogImage)) ? def.ogImage : "",
  };
  const inject = { preview: src.inject?.preview !== false, project: cleanSnippets(src.inject?.project), pages: {} };
  for (const [path, snip] of Object.entries(src.inject?.pages || {})) if (sanitizePath(path).ok) inject.pages[path] = cleanSnippets(snip);
  const globals = {};
  for (const [gid, g] of Object.entries(src.globals || {})) {
    if (/^g-[a-z0-9]{4,20}$/.test(gid) && g && typeof g.html === "string" && g.html.length <= 200000) {
      globals[gid] = { name: typeof g.name === "string" && g.name.trim() ? g.name.trim().slice(0, 60) : "Global block", html: g.html };
    }
  }
  const keyframes = [];
  for (const kf of Array.isArray(src.keyframes) ? src.keyframes : []) {
    const r = validateKeyframes(kf);
    if (r.ok && !keyframes.some((k) => k.name === r.value.name)) keyframes.push(r.value);
  }
  return { defaults, vars: normalizeVars(src.vars), deps: Array.isArray(src.deps) ? normalizeDeps(src.deps) : d.deps, inject, globals, keyframes };
}

/**
 * Upgrade an older record. Schema 1 kept pages as an array of { path, html } and assets
 * separately; schema 2 keeps every file in one map.
 */
export function migrateProject(raw) {
  if (!raw || typeof raw !== "object") throw new Error("not an object");
  const rec = { ...raw };
  const version = rec.schema === undefined ? 1 : rec.schema;
  if (!Number.isInteger(version) || version < 1) throw new Error(`unknown schema ${String(rec.schema).slice(0, 20)}`);
  if (version > PROJECT_SCHEMA) throw new Error(`created by a newer version of the editor (schema ${version})`);
  if (version === 1) {
    const files = {};
    if (!Array.isArray(rec.pages)) throw new Error("schema 1 record without pages");
    for (const p of rec.pages) files[p?.path] = { text: p?.html };
    for (const a of Array.isArray(rec.assets) ? rec.assets : []) files[a?.path] = a?.text !== undefined ? { text: a.text } : { data: a?.data, mime: a?.mime };
    delete rec.pages;
    delete rec.assets;
    rec.files = files;
    rec.folders = [];
    rec.schema = 2;
  }
  return rec;
}

function byteLength(entry) {
  if (typeof entry.text === "string") return entry.text.length * 2;
  return entry.data?.byteLength ?? 0;
}

/**
 * Validate a stored record. Returns { ok, project, problems } where problems lists recoverable
 * issues (dropped files). ok is false when the record cannot be used at all.
 */
export function validateProject(raw) {
  const problems = [];
  let rec;
  try {
    rec = migrateProject(raw);
  } catch (error) {
    return { ok: false, project: null, problems: [`The record could not be upgraded: ${error.message}`] };
  }
  if (typeof rec.id !== "string" || !/^p-[a-z0-9]{4,32}$/.test(rec.id)) return { ok: false, project: null, problems: ["The record has no valid id."] };
  if (!rec.files || typeof rec.files !== "object" || Array.isArray(rec.files)) return { ok: false, project: null, problems: ["The record has no file list."] };
  const files = {};
  let total = 0;
  for (const [path, entry] of Object.entries(rec.files)) {
    const checked = sanitizePath(path);
    if (!checked.ok || !isAllowedType(checked.path)) { problems.push(`Dropped "${String(path).slice(0, 80)}": invalid path or type.`); continue; }
    if (!entry || typeof entry !== "object") { problems.push(`Dropped ${checked.path}: no content.`); continue; }
    if (typeof entry.text === "string") {
      files[checked.path] = { text: entry.text };
    } else if (entry.data instanceof Uint8Array || entry.data instanceof ArrayBuffer) {
      const mime = mimeFor(checked.path);
      if (isTextPath(checked.path) && checked.path.endsWith(".svg") === false) { problems.push(`Dropped ${checked.path}: binary data in a text file.`); continue; }
      files[checked.path] = { data: entry.data instanceof Uint8Array ? entry.data : new Uint8Array(entry.data), mime };
    } else {
      problems.push(`Dropped ${checked.path}: unreadable content.`);
      continue;
    }
    if (byteLength(files[checked.path]) > MAX_FILE_BYTES * 2) { problems.push(`Dropped ${checked.path}: larger than 5 MB.`); delete files[checked.path]; continue; }
    total += byteLength(files[checked.path]);
  }
  if (!Object.keys(files).some(isPagePath)) return { ok: false, project: null, problems: [...problems, "The record has no HTML page."] };
  const project = {
    schema: PROJECT_SCHEMA,
    id: rec.id,
    name: typeof rec.name === "string" && rec.name.trim() ? rec.name.trim().slice(0, 80) : "Untitled site",
    created: Number.isFinite(rec.created) ? rec.created : Date.now(),
    updated: Number.isFinite(rec.updated) ? rec.updated : Date.now(),
    template: typeof rec.template === "string" ? rec.template.slice(0, 40) : null,
    files,
    folders: Array.isArray(rec.folders) ? rec.folders.filter((f) => typeof f === "string" && sanitizePath(f).ok) : [],
    settings: normalizeSettings(rec.settings),
    bytes: total,
  };
  return { ok: true, project, problems };
}

// --- file helpers -----------------------------------------------------------------------------

export function listPages(project) {
  return Object.keys(project.files).filter(isPagePath).sort((a, b) => (a === "index.html" ? -1 : b === "index.html" ? 1 : a.localeCompare(b)));
}

export function textOf(project, path) {
  const f = project.files[path];
  return f && typeof f.text === "string" ? f.text : null;
}

/** Text files as { path: text } (for search, format, diff). */
export function textFiles(project) {
  const out = {};
  for (const [path, f] of Object.entries(project.files)) if (typeof f.text === "string") out[path] = f.text;
  return out;
}

export function projectBytes(project) {
  let total = 0;
  for (const f of Object.values(project.files)) total += typeof f.text === "string" ? new TextEncoder().encode(f.text).length : f.data?.byteLength ?? 0;
  return total;
}

export function isReservedPath(path) {
  return RESERVED_DIRS.some((d) => path === d || path.startsWith(`${d}/`));
}

/** Validate a new path for a file in the project. */
export function checkNewPath(project, path, { allowExisting = false } = {}) {
  const checked = sanitizePath(path);
  if (!checked.ok) return checked;
  if (!isAllowedType(checked.path)) return { ok: false, error: "Only HTML, CSS, JS, JSON, text, SVG and image files are allowed." };
  if (isReservedPath(checked.path)) return { ok: false, error: "That folder is reserved for generated files." };
  if (!allowExisting && project.files[checked.path]) return { ok: false, error: `${checked.path} already exists.` };
  if (!allowExisting && Object.keys(project.files).some((p) => p.startsWith(`${checked.path}/`))) return { ok: false, error: `${checked.path} is a folder.` };
  return checked;
}

export function duplicateProject(project, name) {
  const copy = JSON.parse(JSON.stringify({ ...project, files: {} }));
  copy.id = randomId("p");
  copy.name = String(name || `${project.name} copy`).slice(0, 80);
  copy.created = Date.now();
  copy.updated = copy.created;
  copy.files = {};
  for (const [path, f] of Object.entries(project.files)) copy.files[path] = typeof f.text === "string" ? { text: f.text } : { data: new Uint8Array(f.data), mime: f.mime };
  return copy;
}
