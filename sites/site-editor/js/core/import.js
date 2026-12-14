// Importing existing websites: limits, path sanitising, a common root folder stripped, and
// only text and image types kept. Works on plain { path, size } lists before reading, and on
// { path, data } entries after reading (from files, a folder or a zip).

import { isAllowedType, isImagePath, isTextPath, mimeFor, sanitizePath, isPagePath } from "./paths.js";
import { ZIP_LIMITS } from "./zip.js";

export const IMPORT_LIMITS = { maxFiles: 1000, maxTotalBytes: 20 * 1024 * 1024, maxFileBytes: 5 * 1024 * 1024 };
const IGNORE = /(^|\/)(\.[^/]*|__MACOSX|node_modules|Thumbs\.db|desktop\.ini)(\/|$)/i;

/** Remove a single top-level folder shared by every path (site/index.html -> index.html). */
export function stripCommonRoot(paths) {
  if (!paths.length) return paths;
  const firsts = new Set(paths.map((p) => (p.includes("/") ? p.split("/")[0] : null)));
  if (firsts.size === 1 && !firsts.has(null)) {
    const root = [...firsts][0];
    return paths.map((p) => p.slice(root.length + 1));
  }
  return paths;
}

/**
 * Decide which files to import. items: [{ path, size }]. Returns
 * { accepted: [{ path, source, size }], skipped: [{ path, reason }], error }.
 * `source` is the original path, so the caller can find the data again.
 */
export function planImport(items, limits = IMPORT_LIMITS) {
  const skipped = [];
  const candidates = [];
  if (items.length > limits.maxFiles * 2) return { accepted: [], skipped, error: `Too many files (${items.length}); the limit is ${limits.maxFiles}.` };
  for (const it of items) {
    const raw = String(it.path || "").replace(/^\/+/, "");
    if (IGNORE.test(raw)) { skipped.push({ path: raw, reason: "hidden or system file" }); continue; }
    candidates.push({ raw, size: Number(it.size) || 0 });
  }
  const stripped = stripCommonRoot(candidates.map((c) => c.raw));
  const accepted = [];
  let total = 0;
  const seen = new Set();
  candidates.forEach((c, i) => {
    const checked = sanitizePath(stripped[i]);
    if (!checked.ok) { skipped.push({ path: c.raw, reason: checked.error }); return; }
    if (!isAllowedType(checked.path)) { skipped.push({ path: checked.path, reason: "not a text or image file" }); return; }
    if (seen.has(checked.path.toLowerCase())) { skipped.push({ path: checked.path, reason: "duplicate name" }); return; }
    if (c.size > limits.maxFileBytes) { skipped.push({ path: checked.path, reason: `larger than ${Math.round(limits.maxFileBytes / 1048576)} MB` }); return; }
    seen.add(checked.path.toLowerCase());
    total += c.size;
    accepted.push({ path: checked.path, source: c.raw, size: c.size });
  });
  if (accepted.length > limits.maxFiles) return { accepted: [], skipped, error: `Too many files (${accepted.length}); the limit is ${limits.maxFiles}.` };
  if (total > limits.maxTotalBytes) return { accepted: [], skipped, error: `The files add up to ${(total / 1048576).toFixed(1)} MB; the limit is ${Math.round(limits.maxTotalBytes / 1048576)} MB.` };
  if (!accepted.some((a) => isPagePath(a.path))) return { accepted: [], skipped, error: "No HTML page found. Include at least one .html file." };
  return { accepted, skipped, error: null };
}

const utf8 = new TextDecoder("utf-8", { fatal: true });

/** Decode a text file as UTF-8 (BOM removed). Returns null when it is not valid UTF-8 text. */
export function decodeText(bytes) {
  try {
    let text = utf8.decode(bytes);
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    if (text.includes("\u0000")) return null;
    return text;
  } catch {
    return null;
  }
}

const SIGNATURES = {
  png: [0x89, 0x50, 0x4e, 0x47], jpg: [0xff, 0xd8, 0xff], jpeg: [0xff, 0xd8, 0xff], gif: [0x47, 0x49, 0x46],
  webp: [0x52, 0x49, 0x46, 0x46], ico: [0x00, 0x00, 0x01, 0x00],
};

/** Check that an image's first bytes match its extension (a .png must start like a PNG). */
export function looksLikeImage(path, bytes) {
  const ext = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
  const sig = SIGNATURES[ext];
  if (!sig) return true;
  return sig.every((b, i) => bytes[i] === b);
}

/**
 * Turn read entries [{ path, data: Uint8Array }] into project files. Returns
 * { files: { path: {text}|{data,mime} }, skipped }.
 */
export function entriesToFiles(entries) {
  const files = {};
  const skipped = [];
  for (const { path, data } of entries) {
    if (isTextPath(path)) {
      const text = decodeText(data);
      if (text === null) { skipped.push({ path, reason: "not valid UTF-8 text" }); continue; }
      files[path] = { text };
    } else if (isImagePath(path)) {
      if (!looksLikeImage(path, data)) { skipped.push({ path, reason: "the content does not match the file type" }); continue; }
      files[path] = { data, mime: mimeFor(path) };
    } else {
      skipped.push({ path, reason: "not a text or image file" });
    }
  }
  return { files, skipped };
}

export const ZIP_IMPORT_LIMITS = { ...ZIP_LIMITS, maxEntries: IMPORT_LIMITS.maxFiles, maxFileBytes: IMPORT_LIMITS.maxFileBytes, maxTotalBytes: IMPORT_LIMITS.maxTotalBytes };
