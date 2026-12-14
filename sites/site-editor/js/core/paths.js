// Project path rules. Paths are relative, use "/" and a small character allowlist, so they
// are safe in zip entries, URLs and file names on every operating system.

export const MAX_PATH = 180;
export const MAX_SEGMENT = 80;
const SEGMENT = /^[\p{L}\p{N}_][\p{L}\p{N}\p{M}._ ()+-]*$/u;

/**
 * Normalise and validate a project path. Returns { ok, path } or { ok: false, error }.
 * Rejects absolute paths, "..", backslashes, control characters, empty segments and
 * characters outside the allowlist.
 */
export function sanitizePath(input) {
  if (typeof input !== "string") return { ok: false, error: "The path must be text." };
  let path = input.normalize("NFC").trim();
  if (!path) return { ok: false, error: "The path is empty." };
  if (path.length > MAX_PATH) return { ok: false, error: `The path is longer than ${MAX_PATH} characters.` };
  if (/[\u0000-\u001f\u007f]/.test(path)) return { ok: false, error: "The path contains control characters." };
  if (path.includes("\\")) return { ok: false, error: "Use / instead of \\ in paths." };
  if (path.startsWith("/") || /^[a-zA-Z]:/.test(path)) return { ok: false, error: "Absolute paths are not allowed." };
  path = path.replace(/^(\.\/)+/, "");
  const segments = path.split("/");
  for (const s of segments) {
    if (s === "" ) return { ok: false, error: "The path has an empty folder name." };
    if (s === "." || s === "..") return { ok: false, error: "The path may not contain . or .. segments." };
    if (s.length > MAX_SEGMENT) return { ok: false, error: `A name is longer than ${MAX_SEGMENT} characters.` };
    if (!SEGMENT.test(s) || s.endsWith(" ") || s.endsWith(".")) {
      return { ok: false, error: `"${s}" may only use letters, digits, spaces and . _ - ( ) +, and must start with a letter, digit or _.` };
    }
  }
  return { ok: true, path: segments.join("/") };
}

export function extname(path) {
  const base = basename(path);
  const i = base.lastIndexOf(".");
  return i > 0 ? base.slice(i + 1).toLowerCase() : "";
}

export function basename(path) {
  const s = String(path);
  return s.slice(s.lastIndexOf("/") + 1);
}

export function dirname(path) {
  const s = String(path);
  const i = s.lastIndexOf("/");
  return i < 0 ? "" : s.slice(0, i);
}

export function joinPath(dir, name) {
  return dir ? `${dir}/${name}` : name;
}

/** Resolve a relative URL path (e.g. "../img/a.png") from the folder of fromPath. Returns null if it escapes. */
export function resolveRelative(fromPath, ref) {
  // "/x" is relative to the project root, not to the page's folder.
  const parts = String(ref).startsWith("/") || !dirname(fromPath) ? [] : dirname(fromPath).split("/");
  for (const seg of String(ref).split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") { if (!parts.length) return null; parts.pop(); continue; }
    parts.push(seg);
  }
  return parts.join("/");
}

/**
 * Encode a project path for a preview token (se-file:/se-missing:). Every character that could
 * end the token in HTML or CSS (spaces, quotes, brackets) is percent-encoded; "/" is kept so
 * tokens stay readable. The sandboxed agent decodes with decodeURIComponent.
 */
export function encodePathToken(path) {
  return String(path).split("/").map((seg) => encodeURIComponent(seg).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)).join("/");
}

/** The inverse of encodePathToken, or null for a malformed token. */
export function decodePathToken(token) {
  try {
    return decodeURIComponent(String(token));
  } catch {
    return null;
  }
}

/** Relative prefix from a page to the project root, e.g. "blog/post.html" -> "../". */
export function rootPrefix(pagePath) {
  const depth = String(pagePath).split("/").length - 1;
  return "../".repeat(depth);
}

export const TEXT_TYPES = {
  html: "text/html", htm: "text/html", css: "text/css", js: "text/javascript", mjs: "text/javascript",
  json: "application/json", txt: "text/plain", md: "text/markdown", svg: "image/svg+xml", xml: "application/xml",
  webmanifest: "application/manifest+json", csv: "text/csv",
};

export const IMAGE_TYPES = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif", ico: "image/x-icon",
};

export function mimeFor(path) {
  const ext = extname(path);
  return TEXT_TYPES[ext] || IMAGE_TYPES[ext] || null;
}

export function isTextPath(path) {
  return Object.prototype.hasOwnProperty.call(TEXT_TYPES, extname(path));
}

export function isImagePath(path) {
  return Object.prototype.hasOwnProperty.call(IMAGE_TYPES, extname(path)) || extname(path) === "svg";
}

export function isAllowedType(path) {
  return isTextPath(path) || isImagePath(path);
}

export function isPagePath(path) {
  const ext = extname(path);
  return ext === "html" || ext === "htm";
}
