// Accessibility checks on a page document: alt text, heading order, a single h1, empty
// links and buttons, form labels, document language and title, iframe titles. Colour
// contrast is checked from colours measured in the preview (see contrastIssues).

import { ID_ATTR, elementsOf, tagOf } from "./html.js";
import { contrastRatio, parseColor, requiredRatio } from "./contrast.js";

function accessibleText(el) {
  if (!el) return "";
  const aria = (el.getAttribute("aria-label") || el.getAttribute("title") || "").trim();
  if (aria) return aria;
  if (el.getAttribute("aria-labelledby")) return "labelled";
  let text = "";
  const walk = (n) => {
    for (const k of n.childNodes) {
      if (k.nodeType === 3) text += k.data;
      else if (k.nodeType === 1) {
        if (k.getAttribute("aria-hidden") === "true") continue;
        if (tagOf(k) === "img") text += k.getAttribute("alt") || "";
        else if (tagOf(k) === "svg") text += (k.getAttribute("aria-label") || "");
        else walk(k);
      }
    }
  };
  walk(el);
  return text.trim();
}

function issue(el, rule, severity, message) {
  return { id: el ? el.getAttribute(ID_ATTR) || null : null, rule, severity, message };
}

/** Static checks. Returns [{ id, rule, severity: "error"|"warning", message }]. */
export function checkDocument(doc) {
  const out = [];
  const html = doc.documentElement;
  if (!html || !(html.getAttribute("lang") || "").trim()) out.push(issue(null, "lang", "error", "The page has no language (lang on <html>). Set it in Page settings."));
  const title = doc.head ? [...doc.head.childNodes].find((n) => tagOf(n) === "title") : null;
  if (!title || !title.textContent.trim()) out.push(issue(null, "title", "error", "The page has no <title>. Set it in Page settings."));
  const body = doc.body;
  if (!body) return out;
  const all = elementsOf(body);
  const hidden = (el) => { for (let n = el; n && n !== body; n = n.parentNode) if (n.getAttribute && (n.hasAttribute("hidden") || n.getAttribute("aria-hidden") === "true")) return true; return false; };
  const visible = all.filter((el) => !hidden(el));

  for (const el of visible) {
    const tag = tagOf(el);
    if (tag === "img" && !el.hasAttribute("alt")) out.push(issue(el, "alt", "error", "Image without alt text. Describe it, or use alt=\"\" if it is decorative."));
    if (tag === "img" && el.getAttribute("role") === "presentation" && el.getAttribute("alt")) out.push(issue(el, "alt", "warning", "A presentational image should have empty alt text."));
    if (tag === "area" && !el.hasAttribute("alt")) out.push(issue(el, "alt", "error", "Image map area without alt text."));
    if (tag === "input" && (el.getAttribute("type") || "").toLowerCase() === "image" && !el.getAttribute("alt")) out.push(issue(el, "alt", "error", "Image button without alt text."));
    if (tag === "a" && el.hasAttribute("href") && !accessibleText(el)) out.push(issue(el, "empty-link", "error", "Link without text. Add text or an aria-label."));
    if ((tag === "button" || el.getAttribute("role") === "button") && !accessibleText(el)) out.push(issue(el, "empty-button", "error", "Button without text. Add text or an aria-label."));
    if (tag === "iframe" && !(el.getAttribute("title") || "").trim()) out.push(issue(el, "frame-title", "warning", "Embedded frame without a title."));
    if (["input", "select", "textarea"].includes(tag)) {
      const type = (el.getAttribute("type") || "text").toLowerCase();
      if (tag === "input" && ["hidden", "submit", "button", "reset", "image"].includes(type)) continue;
      const id = el.getAttribute("id");
      const byFor = id ? all.some((l) => tagOf(l) === "label" && l.getAttribute("for") === id && l.textContent.trim()) : false;
      let wrapped = false;
      for (let n = el.parentNode; n && n !== body; n = n.parentNode) if (tagOf(n) === "label" && n.textContent.trim()) wrapped = true;
      const aria = (el.getAttribute("aria-label") || el.getAttribute("title") || "").trim() || el.getAttribute("aria-labelledby");
      if (!byFor && !wrapped && !aria) out.push(issue(el, "label", "error", `Form field (${tag}${tag === "input" ? ` type ${type}` : ""}) without a label.`));
    }
  }

  const headings = visible.filter((el) => /^h[1-6]$/.test(tagOf(el)));
  const h1s = headings.filter((h) => tagOf(h) === "h1");
  if (!h1s.length) out.push(issue(null, "h1", "error", "The page has no h1 heading."));
  if (h1s.length > 1) for (const h of h1s.slice(1)) out.push(issue(h, "h1", "warning", "More than one h1 on the page; use one h1 for the main title."));
  let prev = 0;
  for (const h of headings) {
    const level = Number(tagOf(h)[1]);
    if (prev && level > prev + 1) out.push(issue(h, "heading-order", "warning", `Heading level skips from h${prev} to h${level}.`));
    if (!prev && level !== 1) out.push(issue(h, "heading-order", "warning", `The first heading is h${level}; start with h1.`));
    if (!h.textContent.trim()) out.push(issue(h, "empty-heading", "error", "Empty heading."));
    prev = level;
  }
  const mains = visible.filter((el) => tagOf(el) === "main" || el.getAttribute("role") === "main");
  if (!mains.length) out.push(issue(null, "landmark", "warning", "The page has no <main> landmark."));
  return out;
}

/**
 * Contrast results from colour samples measured in the preview:
 * [{ id, color, background, fontSize, bold }] (background null when not computable).
 */
export function contrastIssues(samples) {
  const out = [];
  for (const s of samples || []) {
    const fg = parseColor(s.color);
    const bg = s.background ? parseColor(s.background) : null;
    if (!fg || !bg || bg.a < 1) continue;
    const solidFg = fg.a < 1 ? { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 } : fg;
    const ratio = contrastRatio(solidFg, bg);
    const need = requiredRatio(Number(s.fontSize) || 16, Boolean(s.bold));
    if (ratio + 1e-9 < need) {
      out.push({ id: s.id, rule: "contrast", severity: "error", ratio: Math.round(ratio * 100) / 100, message: `Text contrast ${ratio.toFixed(2)}:1 is below ${need}:1 (${s.color} on ${s.background}).` });
    }
  }
  return out;
}
