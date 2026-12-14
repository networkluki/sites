// Completion data: Bootstrap 5.3 utility and component classes, CSS properties and values,
// design-variable custom properties, JavaScript keywords, DOM APIs and snippets. Also tells
// which breakpoint a responsive class applies from.

import { BREAKPOINT_NAMES } from "./css-gen.js";

const COLORS = ["primary", "secondary", "success", "info", "warning", "danger", "light", "dark"];
const SIZES = ["0", "1", "2", "3", "4", "5"];
const BPS = BREAKPOINT_NAMES;

function withBps(prefix, values) {
  const out = [];
  for (const v of values) {
    out.push(`${prefix}-${v}`);
    for (const bp of BPS) out.push(`${prefix}-${bp}-${v}`);
  }
  return out;
}

function build() {
  const c = new Set();
  const add = (...xs) => xs.flat().forEach((x) => c.add(x));
  for (const p of ["m", "mt", "mb", "ms", "me", "mx", "my", "p", "pt", "pb", "ps", "pe", "px", "py"]) add(withBps(p, p.startsWith("m") ? [...SIZES, "auto"] : SIZES));
  add(withBps("d", ["none", "inline", "inline-block", "block", "grid", "inline-grid", "table", "flex", "inline-flex"]));
  add(withBps("text", ["start", "center", "end"]));
  add(withBps("flex", ["row", "row-reverse", "column", "column-reverse", "wrap", "nowrap", "fill", "grow-0", "grow-1", "shrink-0", "shrink-1"]));
  add(withBps("justify-content", ["start", "end", "center", "between", "around", "evenly"]));
  add(withBps("align-items", ["start", "end", "center", "baseline", "stretch"]));
  add(withBps("align-self", ["start", "end", "center", "baseline", "stretch"]));
  add(withBps("align-content", ["start", "end", "center", "between", "around", "stretch"]));
  add(withBps("order", ["0", "1", "2", "3", "4", "5", "first", "last"]));
  add(withBps("gap", SIZES), withBps("row-gap", SIZES), withBps("column-gap", SIZES));
  add(withBps("g", SIZES), withBps("gx", SIZES), withBps("gy", SIZES));
  add("col", "col-auto", Array.from({ length: 12 }, (_, i) => `col-${i + 1}`));
  for (const bp of BPS) add(`col-${bp}`, `col-${bp}-auto`, Array.from({ length: 12 }, (_, i) => `col-${bp}-${i + 1}`));
  add(withBps("offset", Array.from({ length: 11 }, (_, i) => String(i + 1))));
  add(withBps("row-cols", ["auto", "1", "2", "3", "4", "5", "6"]));
  add("row", "container", "container-fluid", BPS.map((b) => `container-${b}`));
  add(withBps("float", ["start", "end", "none"]));
  add(COLORS.flatMap((k) => [`text-${k}`, `bg-${k}`, `text-bg-${k}`, `border-${k}`, `btn-${k}`, `btn-outline-${k}`, `alert-${k}`, `link-${k}`, `bg-${k}-subtle`, `text-${k}-emphasis`, `border-${k}-subtle`, `table-${k}`, `list-group-item-${k}`]));
  add("text-body", "text-body-secondary", "text-body-tertiary", "text-body-emphasis", "text-muted", "text-white", "text-black", "text-white-50", "text-black-50", "text-reset");
  add("bg-body", "bg-body-secondary", "bg-body-tertiary", "bg-white", "bg-black", "bg-transparent", "bg-gradient");
  add("fw-light", "fw-lighter", "fw-normal", "fw-medium", "fw-semibold", "fw-bold", "fw-bolder", "fst-italic", "fst-normal");
  add(["1", "2", "3", "4", "5", "6"].flatMap((n) => [`fs-${n}`, `h${n}`, `display-${n}`]));
  add("lead", "small", "mark", "text-lowercase", "text-uppercase", "text-capitalize", "text-decoration-none", "text-decoration-underline", "text-decoration-line-through");
  add("text-wrap", "text-nowrap", "text-break", "text-truncate", "lh-1", "lh-sm", "lh-base", "lh-lg", "font-monospace", "user-select-none", "user-select-all");
  add("border", "border-0", "border-top", "border-end", "border-bottom", "border-start", ["1", "2", "3", "4", "5"].map((n) => `border-${n}`));
  add("rounded", "rounded-0", "rounded-1", "rounded-2", "rounded-3", "rounded-4", "rounded-5", "rounded-circle", "rounded-pill", "rounded-top", "rounded-end", "rounded-bottom", "rounded-start");
  add("shadow", "shadow-sm", "shadow-lg", "shadow-none");
  add(["25", "50", "75", "100", "auto"].flatMap((n) => [`w-${n}`, `h-${n}`]), "mw-100", "mh-100", "vw-100", "vh-100", "min-vw-100", "min-vh-100");
  add("position-static", "position-relative", "position-absolute", "position-fixed", "position-sticky", "fixed-top", "fixed-bottom", "sticky-top");
  add(["0", "50", "100"].flatMap((n) => [`top-${n}`, `bottom-${n}`, `start-${n}`, `end-${n}`]), "translate-middle", "translate-middle-x", "translate-middle-y");
  add("overflow-auto", "overflow-hidden", "overflow-visible", "overflow-scroll", "object-fit-cover", "object-fit-contain", "img-fluid", "img-thumbnail", "figure", "figure-img", "figure-caption");
  add(["0", "10", "25", "50", "75", "100"].map((n) => `opacity-${n}`), "z-0", "z-1", "z-2", "z-3", "z-n1", "visually-hidden", "visually-hidden-focusable", "stretched-link", "clearfix", "vr", "hstack", "vstack");
  add("ratio", "ratio-1x1", "ratio-4x3", "ratio-16x9", "ratio-21x9");
  add("btn", "btn-lg", "btn-sm", "btn-link", "btn-close", "btn-group", "btn-toolbar", "active", "disabled", "show", "fade", "collapse", "collapsed");
  add("card", "card-body", "card-title", "card-subtitle", "card-text", "card-header", "card-footer", "card-img-top", "card-img-bottom", "card-img-overlay", "card-group");
  add("navbar", "navbar-brand", "navbar-nav", "navbar-toggler", "navbar-toggler-icon", "navbar-collapse", "navbar-text", "navbar-dark", "navbar-expand", BPS.map((b) => `navbar-expand-${b}`));
  add("nav", "nav-item", "nav-link", "nav-tabs", "nav-pills", "nav-underline", "nav-fill", "nav-justified", "tab-content", "tab-pane");
  add("list-group", "list-group-item", "list-group-item-action", "list-group-flush", "list-group-numbered", "list-unstyled", "list-inline", "list-inline-item");
  add("badge", "alert", "alert-dismissible", "alert-heading", "alert-link", "breadcrumb", "breadcrumb-item", "pagination", "page-item", "page-link", "progress", "progress-bar", "spinner-border", "spinner-grow");
  add("accordion", "accordion-item", "accordion-header", "accordion-button", "accordion-collapse", "accordion-body", "accordion-flush");
  add("carousel", "slide", "carousel-inner", "carousel-item", "carousel-control-prev", "carousel-control-next", "carousel-control-prev-icon", "carousel-control-next-icon", "carousel-indicators", "carousel-caption");
  add("modal", "modal-dialog", "modal-content", "modal-header", "modal-title", "modal-body", "modal-footer", "modal-lg", "modal-sm", "modal-dialog-centered");
  add("dropdown", "dropdown-toggle", "dropdown-menu", "dropdown-item", "dropdown-divider", "dropup");
  add("form-label", "form-control", "form-control-lg", "form-control-sm", "form-select", "form-check", "form-check-input", "form-check-label", "form-switch", "form-text", "form-range", "form-floating", "input-group", "input-group-text", "was-validated", "is-valid", "is-invalid", "valid-feedback", "invalid-feedback");
  add("table", "table-striped", "table-hover", "table-bordered", "table-borderless", "table-sm", "table-responsive", "align-middle", "caption-top");
  add("blockquote", "blockquote-footer", "initialism", "text-justify", "fixed-top");
  return [...c].sort();
}

export const BOOTSTRAP_CLASSES = build();

const BP_SUFFIX = new Set(["container", "navbar-expand", "col", "table-responsive", "offcanvas", "list-group-horizontal", "sticky"]);

/** Which breakpoint a responsive class applies from: { bp: "md", base: "p-3" } or { bp: null }. */
export function classBreakpoint(cls) {
  const s = String(cls);
  for (const bp of [...BPS].reverse()) {
    const re = new RegExp(`^(.+?)-${bp}(-(.+))?$`);
    const m = re.exec(s);
    if (m && (m[3] !== undefined || BP_SUFFIX.has(m[1]))) {
      const base = m[3] ? `${m[1]}-${m[3]}` : m[1];
      return { bp, base };
    }
  }
  return { bp: null, base: s };
}

export const CSS_PROPERTIES = [
  "align-content", "align-items", "align-self", "animation", "animation-delay", "animation-duration", "aspect-ratio", "background", "background-color", "background-image",
  "background-position", "background-repeat", "background-size", "border", "border-bottom", "border-color", "border-left", "border-radius", "border-right", "border-style",
  "border-top", "border-width", "bottom", "box-shadow", "box-sizing", "color", "column-gap", "cursor", "display", "filter", "flex", "flex-basis", "flex-direction",
  "flex-grow", "flex-shrink", "flex-wrap", "font", "font-family", "font-size", "font-style", "font-weight", "gap", "grid-area", "grid-column", "grid-row",
  "grid-template-areas", "grid-template-columns", "grid-template-rows", "height", "inset", "justify-content", "justify-items", "left", "letter-spacing", "line-height",
  "list-style", "margin", "margin-bottom", "margin-inline", "margin-left", "margin-right", "margin-top", "max-height", "max-width", "min-height", "min-width",
  "object-fit", "opacity", "order", "outline", "overflow", "overflow-x", "overflow-y", "padding", "padding-bottom", "padding-inline", "padding-left", "padding-right",
  "padding-top", "place-items", "pointer-events", "position", "right", "row-gap", "text-align", "text-decoration", "text-shadow", "text-transform", "top",
  "transform", "transition", "user-select", "vertical-align", "visibility", "white-space", "width", "word-break", "z-index",
];

export const CSS_VALUES = ["auto", "none", "inherit", "initial", "unset", "flex", "grid", "block", "inline-block", "center", "space-between", "cover", "contain", "relative", "absolute", "fixed", "sticky", "hidden", "solid", "bold", "uppercase", "1fr", "repeat(auto-fit, minmax(200px, 1fr))"];

export const DESIGN_VARS = [
  "--bs-primary", "--bs-secondary", "--bs-success", "--bs-info", "--bs-warning", "--bs-danger", "--bs-light", "--bs-dark", "--bs-body-bg", "--bs-body-color",
  "--bs-body-font-family", "--bs-font-monospace", "--bs-border-radius", "--bs-border-radius-sm", "--bs-border-radius-lg", "--bs-border-radius-pill",
  "--bs-box-shadow", "--bs-box-shadow-sm", "--bs-box-shadow-lg", "--bs-link-color", "--bs-emphasis-color", "--bs-secondary-color", "--bs-tertiary-bg",
  "--se-font-heading", "--se-space-0", "--se-space-1", "--se-space-2", "--se-space-3", "--se-space-4", "--se-space-5",
];

export const JS_KEYWORDS = ["async", "await", "break", "case", "catch", "class", "const", "continue", "default", "else", "export", "extends", "false", "finally", "for", "function", "if", "import", "let", "new", "null", "return", "static", "switch", "this", "throw", "true", "try", "typeof", "undefined", "while"];

export const DOM_APIS = [
  "document.querySelector", "document.querySelectorAll", "document.getElementById", "document.createElement", "document.addEventListener", "document.body",
  "element.addEventListener", "element.classList.add", "element.classList.remove", "element.classList.toggle", "element.setAttribute", "element.textContent",
  "element.closest", "element.append", "element.remove", "window.addEventListener", "window.matchMedia", "localStorage.getItem", "requestAnimationFrame",
  "setTimeout", "setInterval", "clearTimeout", "console.log", "console.warn", "console.error", "fetch", "JSON.parse", "JSON.stringify", "Array.from",
  "Object.keys", "Object.entries", "Promise.all", "IntersectionObserver", "new URL", "Intl.DateTimeFormat",
];

export const JS_SNIPPETS = [
  { text: "document.querySelectorAll(\"\").forEach((el) => {\n  \n});", displayText: "forEach over matching elements" },
  { text: "element.addEventListener(\"click\", (event) => {\n  \n});", displayText: "click handler" },
  { text: "for (const item of items) {\n  \n}", displayText: "for…of loop" },
  { text: "const observer = new IntersectionObserver((entries) => {\n  entries.forEach((entry) => {\n    if (entry.isIntersecting) entry.target.classList.add(\"is-visible\");\n  });\n});", displayText: "IntersectionObserver" },
  { text: "try {\n  \n} catch (error) {\n  console.error(error);\n}", displayText: "try/catch" },
  { text: "async function load() {\n  const response = await fetch(\"https://example.com/data.json\");\n  return response.json();\n}", displayText: "async fetch" },
];
