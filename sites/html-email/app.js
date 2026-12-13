// Page logic: preview width and colour-scheme toggles, source and plain-text views,
// copy buttons and tabs. The email itself (email.html) contains no script.

const FETCH_TIMEOUT_MS = 8000;
const MAX_BYTES = 512 * 1024;
const GMAIL_CLIP_KB = 102;
const WIDTHS = { desktop: "Desktop width (600 px column)", mobile: "Mobile width (375 px)" };
const SCHEMES = { light: "light colours", dark: "dark colours (prefers-color-scheme: dark)" };

const $ = (id) => document.getElementById(id);
const frame = $("preview");
const state = { width: "desktop", scheme: "light" };
const originalMedia = new WeakMap();

// --- preview ------------------------------------------------------------------------

function frameDocument() {
  try {
    const doc = frame.contentDocument;
    return doc && doc.URL !== "about:blank" ? doc : null;
  } catch {
    return null; // not same-origin (should not happen with allow-same-origin)
  }
}

/**
 * Force the email's prefers-color-scheme rules on or off, whatever the viewer's own
 * setting is: "dark" makes every `prefers-color-scheme: dark` block apply, "light"
 * disables them. The email's other rules are untouched.
 */
export function forceColorScheme(doc, scheme) {
  for (const sheet of Array.from(doc.styleSheets)) {
    let rules;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(rules)) {
      if (!rule.media || !rule.cssRules) continue; // only @media rules
      if (!originalMedia.has(rule)) originalMedia.set(rule, rule.media.mediaText);
      const original = originalMedia.get(rule);
      if (!/prefers-color-scheme\s*:\s*dark/i.test(original)) continue;
      rule.media.mediaText = scheme === "dark" ? "all" : "not all";
    }
  }
  doc.documentElement.style.setProperty("color-scheme", scheme);
}

function fitFrameHeight() {
  const doc = frameDocument();
  if (!doc || !doc.documentElement) return;
  frame.style.setProperty("height", "200px"); // shrink first so the email can report its natural height
  const height = Math.max(doc.documentElement.scrollHeight, doc.body ? doc.body.scrollHeight : 0);
  frame.style.setProperty("height", `${Math.min(Math.max(height, 200), 6000)}px`);
}

function updateStatus() {
  const px = Math.round(frame.getBoundingClientRect().width);
  $("preview-status").textContent = `${WIDTHS[state.width]}, ${SCHEMES[state.scheme]}. Frame is ${px} px wide.`;
}

function applyPreview() {
  const doc = frameDocument();
  if (doc) forceColorScheme(doc, state.scheme);
  frame.classList.toggle("is-mobile", state.width === "mobile");
  frame.classList.toggle("is-dark", state.scheme === "dark");
  for (const button of document.querySelectorAll("[data-width]")) button.setAttribute("aria-pressed", String(button.dataset.width === state.width));
  for (const button of document.querySelectorAll("[data-scheme]")) button.setAttribute("aria-pressed", String(button.dataset.scheme === state.scheme));
  fitFrameHeight();
  updateStatus();
}

for (const button of document.querySelectorAll("[data-width]")) {
  button.addEventListener("click", () => {
    state.width = button.dataset.width === "mobile" ? "mobile" : "desktop";
    applyPreview();
  });
}
for (const button of document.querySelectorAll("[data-scheme]")) {
  button.addEventListener("click", () => {
    state.scheme = button.dataset.scheme === "dark" ? "dark" : "light";
    applyPreview();
  });
}

frame.addEventListener("load", applyPreview);
if (frameDocument()?.readyState === "complete") applyPreview();

let resizeTimer = 0;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(applyPreview, 100);
});

// --- source views ------------------------------------------------------------------

async function fetchText(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: "no-store", credentials: "same-origin" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    if (text.length > MAX_BYTES) throw new Error("file is too large");
    return text;
  } catch (error) {
    throw new Error(error.name === "AbortError" ? "timed out" : error.message || "network error");
  } finally {
    clearTimeout(timer);
  }
}

function formatKb(text) {
  return (new TextEncoder().encode(text).length / 1024).toFixed(1);
}

async function loadSource({ url, codeId, metaId, copyId, describe }) {
  const code = $(codeId).querySelector("code");
  const meta = $(metaId);
  try {
    const text = await fetchText(url);
    code.textContent = text; // text, never parsed as HTML
    meta.textContent = describe(text);
    meta.classList.remove("error");
    const copy = $(copyId);
    copy.disabled = false;
    copy.addEventListener("click", () => copyText(text, copy));
  } catch (error) {
    code.textContent = "";
    meta.textContent = `Could not load ${url}: ${error.message}.`;
    meta.classList.add("error");
  }
}

async function copyText(text, button) {
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    // The async clipboard API needs a secure context; fall back to a hidden textarea.
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.className = "visually-hidden";
    document.body.append(area);
    area.select();
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
  }
  const label = button.dataset.label || button.textContent;
  button.dataset.label = label;
  button.textContent = ok ? "Copied" : "Copy failed";
  $("copy-status").textContent = ok ? `${label.replace(/^Copy /, "")} copied to the clipboard.` : "Copying failed: select the text and copy it manually.";
  setTimeout(() => {
    button.textContent = label;
  }, 1500);
}

loadSource({
  url: "email.html",
  codeId: "html-code",
  metaId: "html-meta",
  copyId: "copy-html",
  describe: (text) => `email.html · ${formatKb(text)} KB (Gmail clips HTML above about ${GMAIL_CLIP_KB} KB) · ${text.split("\n").length} lines`,
});
loadSource({
  url: "email.txt",
  codeId: "text-code",
  metaId: "text-meta",
  copyId: "copy-text",
  describe: (text) => `email.txt · ${formatKb(text)} KB · plain-text alternative (multipart/alternative)`,
});

// --- tabs --------------------------------------------------------------------------

const tabs = Array.from(document.querySelectorAll('[role="tab"]'));

function selectTab(tab, focus = false) {
  for (const t of tabs) {
    const selected = t === tab;
    t.setAttribute("aria-selected", String(selected));
    t.tabIndex = selected ? 0 : -1;
    $(t.getAttribute("aria-controls")).hidden = !selected;
  }
  if (focus) tab.focus();
}

for (const tab of tabs) {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (event) => {
    const index = tabs.indexOf(tab);
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectTab(tabs[(next + tabs.length) % tabs.length], true);
  });
}
