// Checks that run against one fetched page.
//
// Pure module: every check receives a parsed document (from DOMParser in the
// browser, from a small test parser in Node) and plain values, and returns
// { pass, detail }. Checks only read the document; nothing from it is ever
// inserted into the live page.
//
// The document needs only a small part of the DOM API: documentElement,
// head, getElementsByTagName(), and on elements getAttribute(), localName,
// children and textContent.

export const CHECKS = Object.freeze([
  Object.freeze({ id: "manifest", label: "Manifest entry is well-formed" }),
  Object.freeze({ id: "http", label: "Responds with HTTP 200 (HTML)" }),
  Object.freeze({ id: "csp", label: "Content-Security-Policy meta tag" }),
  Object.freeze({ id: "title", label: "Has a non-empty <title>" }),
  Object.freeze({ id: "lang", label: "lang attribute on <html>" }),
  Object.freeze({ id: "viewport", label: "Viewport meta tag" }),
  Object.freeze({ id: "back-link", label: "Back link to the dashboard" }),
]);

export const CHECK_LABELS = Object.freeze(Object.fromEntries(CHECKS.map((c) => [c.id, c.label])));

// Roughly the shape of a BCP 47 language tag: a 2-8 letter primary subtag and
// optional subtags of 1-8 letters or digits ("en", "sv", "en-GB", "zh-Hant").
export const LANG_RE = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/;

const pass = (detail) => ({ pass: true, detail });
const fail = (detail) => ({ pass: false, detail });

/** Single line, control characters removed, at most `max` characters. */
export function clip(value, max = 60) {
  const text = String(value ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

const elements = (root, tag) => (root ? Array.from(root.getElementsByTagName(tag)) : []);
const attr = (el, name) => (el.getAttribute(name) ?? "").trim();

/**
 * Parse a CSP policy string into a Map of directive name -> source list.
 * Names and keyword sources are compared case-insensitively, so both are
 * lowercased. As in CSP, a repeated directive is ignored after the first.
 */
export function parseCsp(text) {
  const policy = new Map();
  for (const part of String(text ?? "").split(";")) {
    const tokens = part.trim().split(/[\t\n\f\r ]+/).filter(Boolean);
    if (!tokens.length) continue;
    const name = tokens[0].toLowerCase();
    if (!/^[a-z0-9-]+$/.test(name) || policy.has(name)) continue;
    policy.set(name, tokens.slice(1).map((t) => t.toLowerCase()));
  }
  return policy;
}

/** Parse a viewport content string ("width=device-width, initial-scale=1") into a Map. */
export function parseViewport(text) {
  const props = new Map();
  for (const part of String(text ?? "").split(/[,;]/)) {
    const [key, ...rest] = part.split("=");
    const name = key.trim().toLowerCase();
    if (name) props.set(name, rest.join("=").trim().toLowerCase());
  }
  return props;
}

const RESOURCE_RELS = ["stylesheet", "preload", "modulepreload", "prefetch", "icon"];

function loadsSomething(el) {
  if (el.localName === "script" || el.localName === "style") return true;
  if (el.localName !== "link") return false;
  const rels = attr(el, "rel").toLowerCase().split(/\s+/);
  // An icon given as a data: URL (the template's href="data:,") loads nothing.
  const dataIcon = attr(el, "href").toLowerCase().startsWith("data:");
  return rels.some((r) => RESOURCE_RELS.includes(r) && !(r === "icon" && dataIcon));
}

/**
 * A <meta http-equiv="Content-Security-Policy"> must sit in <head> (browsers
 * ignore it elsewhere) and only covers what the parser reaches after it, so
 * it has to come before any script, style or stylesheet. It must set
 * default-src and must not allow inline or eval'd script.
 */
export function checkCsp(doc) {
  const isCsp = (m) => attr(m, "http-equiv").toLowerCase() === "content-security-policy";
  const all = elements(doc, "meta").filter(isCsp);
  if (!all.length) return fail('no <meta http-equiv="Content-Security-Policy">');
  const inHead = elements(doc.head, "meta").filter(isCsp);
  if (!inHead.length) return fail("the CSP <meta> is outside <head>, where browsers ignore it");

  const meta = inHead[0];
  const content = attr(meta, "content");
  if (!content) return fail("the CSP <meta> has an empty content attribute");
  const policy = parseCsp(content);
  if (!policy.has("default-src")) return fail("the policy has no default-src directive");

  const scriptSources = policy.get("script-src") ?? policy.get("default-src");
  const unsafe = scriptSources.filter((s) => s === "'unsafe-inline'" || s === "'unsafe-eval'");
  if (unsafe.length) return fail(`scripts are allowed ${unsafe.join(" and ")}`);

  const children = Array.from(doc.head.children);
  const position = children.indexOf(meta);
  const firstLoader = children.findIndex(loadsSomething);
  if (position !== -1 && firstLoader !== -1 && firstLoader < position) {
    return fail(`the CSP <meta> comes after a <${children[firstLoader].localName}>, which it does not cover`);
  }
  return pass(`default-src ${policy.get("default-src").join(" ") || "(empty)"}`);
}

/** The first <title> element must have text. */
export function checkTitle(doc) {
  const title = elements(doc, "title")[0];
  if (!title) return fail("no <title> element");
  const text = clip(title.textContent, 200);
  if (!text) return fail("the <title> is empty");
  return pass(`"${clip(text)}"`);
}

/** <html lang="..."> must be present and look like a language tag. */
export function checkLang(doc) {
  const root = doc.documentElement;
  if (!root || root.getAttribute("lang") === null) return fail("<html> has no lang attribute");
  const lang = attr(root, "lang");
  if (!lang) return fail("<html lang> is empty");
  if (!LANG_RE.test(lang)) return fail(`"${clip(lang, 20)}" is not a language tag`);
  return pass(`lang="${lang}"`);
}

/**
 * <meta name="viewport"> in <head> with width=device-width, and zoom not
 * disabled: no user-scalable=no and no maximum-scale below 2 (the thresholds
 * of the W3C ACT rule "Meta viewport allows for zoom").
 */
export function checkViewport(doc) {
  const isViewport = (m) => attr(m, "name").toLowerCase() === "viewport";
  const meta = elements(doc.head, "meta").find(isViewport);
  if (!meta) {
    return fail(elements(doc, "meta").some(isViewport) ? "the viewport <meta> is outside <head>" : 'no <meta name="viewport">');
  }
  const content = attr(meta, "content");
  const props = parseViewport(content);
  if (props.get("width") !== "device-width") return fail(`no width=device-width in "${clip(content)}"`);
  if (props.get("user-scalable") === "no") return fail("zoom is disabled with user-scalable=no");
  if (props.has("maximum-scale")) {
    const max = Number.parseFloat(props.get("maximum-scale"));
    if (Number.isFinite(max) && max < 2) return fail(`zoom is limited with maximum-scale=${props.get("maximum-scale")}`);
  }
  return pass(`"${clip(content)}"`);
}

/** origin + path, with a trailing "index.html" dropped, for comparing page addresses. */
export function normalizePageUrl(url) {
  const u = new URL(url);
  return `${u.origin}${u.pathname.replace(/\/index\.html$/i, "/")}`;
}

/**
 * Some <a href> must resolve to the dashboard and have an accessible name.
 * Relative hrefs resolve against the page's own URL (or its <base href>),
 * never against this page.
 */
export function checkBackLink(doc, { pageUrl, dashboardUrl }) {
  let base = pageUrl;
  const baseEl = elements(doc.head, "base").find((b) => attr(b, "href"));
  if (baseEl) {
    try {
      base = new URL(attr(baseEl, "href"), pageUrl).href;
    } catch {
      // An unusable <base href> is ignored, as browsers do.
    }
  }
  const target = normalizePageUrl(dashboardUrl);
  const links = elements(doc, "a").filter((a) => a.getAttribute("href") !== null);
  let unnamed = false;
  for (const link of links) {
    let resolved;
    try {
      resolved = normalizePageUrl(new URL(attr(link, "href"), base));
    } catch {
      continue;
    }
    if (resolved !== target) continue;
    const name = clip(attr(link, "aria-label") || link.textContent, 40);
    if (name) return pass(`href="${clip(attr(link, "href"), 40)}" ("${name}")`);
    unnamed = true;
  }
  if (unnamed) return fail("the link to the dashboard has no text or aria-label");
  return fail(`no link to the dashboard (${new URL(dashboardUrl).pathname})`);
}

/** Status 200 and, when the server says what it sent, an HTML content type. */
export function checkHttp({ status, contentType = "" }) {
  if (status !== 200) return fail(`HTTP ${Number.isInteger(status) ? status : "error"}`);
  const type = String(contentType).split(";")[0].trim().toLowerCase();
  if (type && type !== "text/html" && type !== "application/xhtml+xml") return fail(`HTTP 200 but content type ${clip(type, 40)}`);
  return pass(type ? `HTTP 200, ${type}` : "HTTP 200");
}

/** Wraps the result of manifest.validateEntry(). */
export function checkManifestEntry(validation) {
  if (validation && validation.ok) return pass("slug, path, title, status, tags and created are valid");
  const errors = validation && Array.isArray(validation.errors) ? validation.errors : ["not validated"];
  return fail(clip(errors.join("; "), 160));
}

/** The checks that read the parsed document, in display order. */
export const DOCUMENT_CHECKS = Object.freeze([
  ["csp", (doc) => checkCsp(doc)],
  ["title", (doc) => checkTitle(doc)],
  ["lang", (doc) => checkLang(doc)],
  ["viewport", (doc) => checkViewport(doc)],
  ["back-link", (doc, ctx) => checkBackLink(doc, ctx)],
]);
