// Page <title> and meta tags: reading them from a page's <head>, writing them back,
// validating, filling project defaults, and generating escaped tag markup.

import { escapeHTML, tagOf } from "./html.js";
import { isHexColor } from "./contrast.js";

export const ROBOTS = ["index, follow", "noindex, follow", "index, nofollow", "noindex, nofollow"];
export const OG_TYPES = ["website", "article", "product", "profile"];
export const TWITTER_CARDS = ["summary", "summary_large_image"];
export const DEFAULT_VIEWPORT = "width=device-width, initial-scale=1";

export const META_FIELDS = [
  "title", "description", "canonical", "robots", "lang", "author", "viewport", "themeColor", "favicon",
  "ogTitle", "ogDescription", "ogImage", "ogUrl", "ogType", "twitterCard",
];

export const LENGTH_HINTS = { title: [30, 60], description: [70, 160], ogTitle: [20, 70], ogDescription: [50, 200] };
export const MAX_LENGTHS = { title: 200, description: 500, ogTitle: 200, ogDescription: 500, author: 120, canonical: 2000, ogImage: 2000, ogUrl: 2000, favicon: 2000 };

const BY_NAME = { description: "description", robots: "robots", author: "author", viewport: "viewport", themeColor: "theme-color", twitterCard: "twitter:card" };
const BY_PROPERTY = { ogTitle: "og:title", ogDescription: "og:description", ogImage: "og:image", ogUrl: "og:url", ogType: "og:type" };

function findMeta(head, attr, key) {
  for (const el of head.childNodes) {
    if (tagOf(el) === "meta" && (el.getAttribute(attr) || "").toLowerCase() === key) return el;
  }
  return null;
}

function findIcon(head) {
  for (const el of head.childNodes) {
    if (tagOf(el) === "link" && /(^|\s)icon(\s|$)/i.test(el.getAttribute("rel") || "")) return el;
  }
  return null;
}

function findLink(head, rel) {
  for (const el of head.childNodes) if (tagOf(el) === "link" && (el.getAttribute("rel") || "").toLowerCase() === rel) return el;
  return null;
}

/** Read every supported field from a document. Missing fields are "". */
export function readMeta(doc) {
  const head = doc.head;
  const meta = Object.fromEntries(META_FIELDS.map((f) => [f, ""]));
  if (!head) return meta;
  const title = [...head.childNodes].find((n) => tagOf(n) === "title");
  meta.title = title ? title.textContent.trim() : "";
  for (const [field, name] of Object.entries(BY_NAME)) meta[field] = findMeta(head, "name", name)?.getAttribute("content") ?? "";
  for (const [field, prop] of Object.entries(BY_PROPERTY)) meta[field] = findMeta(head, "property", prop)?.getAttribute("content") ?? "";
  meta.canonical = findLink(head, "canonical")?.getAttribute("href") ?? "";
  meta.favicon = findIcon(head)?.getAttribute("href") ?? "";
  meta.lang = doc.documentElement?.getAttribute("lang") ?? "";
  return meta;
}

function setMetaTag(doc, head, attr, key, value) {
  let el = findMeta(head, attr, key);
  if (!value) { if (el) removeWithIndent(el); return; }
  if (!el) {
    el = doc.createElement("meta");
    el.setAttribute(attr, key);
    appendHead(doc, head, el);
  }
  el.setAttribute("content", value);
}

function appendHead(doc, head, el) {
  // Insert before the first stylesheet/script so meta tags stay together at the top.
  const ref = [...head.childNodes].find((n) => ["link", "style", "script"].includes(tagOf(n)) && !(tagOf(n) === "link" && /icon|canonical/.test(n.getAttribute("rel") || "")));
  head.insertBefore(doc.createTextNode("\n  "), ref || null);
  head.insertBefore(el, ref || null);
  if (!ref) head.appendChild(doc.createTextNode("\n"));
}

function removeWithIndent(el) {
  const prev = el.previousSibling;
  if (prev && prev.nodeType === 3 && !/\S/.test(prev.data)) prev.parentNode.removeChild(prev);
  el.parentNode.removeChild(el);
}

/** Write meta fields into a document (only the keys present in `meta`). */
export function applyMeta(doc, meta) {
  let head = doc.head;
  if (!head) {
    head = doc.createElement("head");
    doc.documentElement.insertBefore(head, doc.documentElement.firstChild);
  }
  if (!findMeta(head, "charset", "utf-8") && ![...head.childNodes].some((n) => tagOf(n) === "meta" && n.hasAttribute("charset"))) {
    const cs = doc.createElement("meta");
    cs.setAttribute("charset", "utf-8");
    head.insertBefore(cs, head.firstChild);
    head.insertBefore(doc.createTextNode("\n  "), cs);
  }
  if ("title" in meta) {
    let title = [...head.childNodes].find((n) => tagOf(n) === "title");
    if (!title) { title = doc.createElement("title"); appendHead(doc, head, title); }
    title.textContent = String(meta.title ?? "");
  }
  if ("lang" in meta) {
    if (meta.lang) doc.documentElement.setAttribute("lang", meta.lang);
    else doc.documentElement.removeAttribute("lang");
  }
  for (const [field, name] of Object.entries(BY_NAME)) if (field in meta) setMetaTag(doc, head, "name", name, String(meta[field] ?? ""));
  for (const [field, prop] of Object.entries(BY_PROPERTY)) if (field in meta) setMetaTag(doc, head, "property", prop, String(meta[field] ?? ""));
  if ("canonical" in meta) {
    let link = findLink(head, "canonical");
    if (!meta.canonical) { if (link) removeWithIndent(link); }
    else {
      if (!link) { link = doc.createElement("link"); link.setAttribute("rel", "canonical"); appendHead(doc, head, link); }
      link.setAttribute("href", meta.canonical);
    }
  }
  if ("favicon" in meta) {
    let link = findIcon(head);
    if (!meta.favicon) { if (link) removeWithIndent(link); }
    else {
      if (!link) { link = doc.createElement("link"); link.setAttribute("rel", "icon"); appendHead(doc, head, link); }
      link.setAttribute("href", meta.favicon);
      if (/\.svg$|^data:image\/svg/i.test(meta.favicon)) link.setAttribute("type", "image/svg+xml");
      else link.removeAttribute("type");
    }
  }
}

export function isHttpsUrl(value) {
  if (typeof value !== "string" || value.length > 2000 || /\s/.test(value)) return false;
  try {
    const u = new URL(value);
    return u.protocol === "https:" && Boolean(u.hostname) && !u.username && !u.password;
  } catch {
    return false;
  }
}

const LANG = /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8}){0,3}$/;
export const isValidLang = (v) => typeof v === "string" && LANG.test(v);
const LOCAL_ASSET = /^[A-Za-z0-9_][A-Za-z0-9._/ ()+-]*\.(png|jpe?g|gif|webp|avif|svg|ico)$/i;

/** Validate a meta object. Returns { errors: {field: msg}, hints: {field: msg} }. */
export function validateMeta(meta) {
  const errors = {};
  const hints = {};
  for (const [field, max] of Object.entries(MAX_LENGTHS)) {
    if (typeof meta[field] === "string" && meta[field].length > max) errors[field] = `At most ${max} characters.`;
  }
  for (const [field, [min, max]] of Object.entries(LENGTH_HINTS)) {
    const len = (meta[field] || "").length;
    if (!len) continue;
    if (len < min) hints[field] = `${len} characters: a little short (aim for ${min}–${max}).`;
    else if (len > max) hints[field] = `${len} characters: search results may cut it off after about ${max}.`;
    else hints[field] = `${len} characters: a good length.`;
  }
  if (!meta.title) errors.title = errors.title || "Every page needs a title.";
  if (meta.canonical && !isHttpsUrl(meta.canonical)) errors.canonical = "Use a full https:// address.";
  if (meta.ogUrl && !isHttpsUrl(meta.ogUrl)) errors.ogUrl = "Use a full https:// address.";
  if (meta.ogImage && !isHttpsUrl(meta.ogImage) && !LOCAL_ASSET.test(meta.ogImage)) errors.ogImage = "Use an https:// address or an image in the project, such as assets/share.png.";
  if (meta.robots && !ROBOTS.includes(meta.robots)) errors.robots = "Choose one of the listed values.";
  if (meta.ogType && !OG_TYPES.includes(meta.ogType)) errors.ogType = "Choose one of the listed types.";
  if (meta.twitterCard && !TWITTER_CARDS.includes(meta.twitterCard)) errors.twitterCard = "Choose summary or summary_large_image.";
  if (meta.lang && !isValidLang(meta.lang)) errors.lang = "Use a language tag such as en, en-GB or sv.";
  if (meta.themeColor && !isHexColor(meta.themeColor)) errors.themeColor = "Use a hex colour such as #0d6efd.";
  if (meta.viewport && !/^[\w\s=,.-]{1,200}$/.test(meta.viewport)) errors.viewport = "Only letters, digits, = , . and - are allowed.";
  if (meta.favicon && !LOCAL_ASSET.test(meta.favicon) && !/^data:image\/svg\+xml,/.test(meta.favicon)) errors.favicon = "Use an image from the project or an emoji.";
  return { errors, hints };
}

/** Effective values: page values, then project defaults. */
export function withDefaults(page, defaults = {}) {
  const out = { ...page };
  for (const key of ["lang", "author", "themeColor", "favicon", "robots", "twitterCard", "ogImage", "viewport", "ogType"]) {
    if (!out[key] && defaults[key]) out[key] = defaults[key];
  }
  if (!out.viewport) out.viewport = DEFAULT_VIEWPORT;
  if (!out.ogTitle && out.title) out.ogTitle = out.title;
  if (!out.ogDescription && out.description) out.ogDescription = out.description;
  return out;
}

/** Escaped <head> markup for a meta object (used for previews, tests and new pages). */
export function metaTagsHTML(meta) {
  const lines = ['<meta charset="utf-8">'];
  lines.push(`<meta name="viewport" content="${escapeHTML(meta.viewport || DEFAULT_VIEWPORT)}">`);
  lines.push(`<title>${escapeHTML(meta.title || "")}</title>`);
  for (const [field, name] of Object.entries(BY_NAME)) {
    if (field === "viewport" || !meta[field]) continue;
    lines.push(`<meta name="${name}" content="${escapeHTML(meta[field])}">`);
  }
  for (const [field, prop] of Object.entries(BY_PROPERTY)) if (meta[field]) lines.push(`<meta property="${prop}" content="${escapeHTML(meta[field])}">`);
  if (meta.canonical) lines.push(`<link rel="canonical" href="${escapeHTML(meta.canonical)}">`);
  if (meta.favicon) lines.push(`<link rel="icon" href="${escapeHTML(meta.favicon)}">`);
  return lines.join("\n");
}

/** An SVG favicon that shows one emoji. */
export function emojiFaviconSVG(emoji) {
  const e = [...String(emoji || "").trim()].slice(0, 4).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">${escapeHTML(e || "⭐")}</text></svg>\n`;
}

export function isSingleEmoji(text) {
  const s = String(text || "").trim();
  return s.length > 0 && s.length <= 16 && /\p{Extended_Pictographic}/u.test(s) && !/[<>&"']/.test(s);
}

/** Text for the search-result preview: truncated like a typical results page. */
export function snippetPreview(meta, siteUrl = "https://example.com/") {
  const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
  return {
    title: cut(meta.title || "Untitled page", 60),
    url: meta.canonical || siteUrl,
    description: cut(meta.description || "Add a description to control the text shown here.", 160),
  };
}
