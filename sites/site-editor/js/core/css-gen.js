// CSS generation: design variables mapped onto Bootstrap's CSS variables, flexbox and grid
// declarations, box-model spacing, responsive per-breakpoint rules, and animations wrapped in
// a prefers-reduced-motion media query.

import { contrastText, isHexColor, mix, parseColor, rgbTriplet, shade, tint } from "./contrast.js";
import { isSafeStyleValue, parseStyle, serializeStyle } from "./model.js";

/** Bootstrap 5.3 breakpoints (min-width, px), as in bootstrap.min.css. */
export const BREAKPOINTS = { sm: 576, md: 768, lg: 992, xl: 1200, xxl: 1400 };
export const BREAKPOINT_NAMES = Object.keys(BREAKPOINTS);

export const THEME_COLORS = ["primary", "secondary", "success", "info", "warning", "danger", "light", "dark"];

/** System font stacks only (no web fonts). Names describe the look, not a specific font. */
export const FONT_STACKS = {
  "system-ui": { label: "System UI", stack: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", "Noto Sans", "Liberation Sans", Arial, sans-serif' },
  humanist: { label: "Humanist sans", stack: 'Seravek, "Gill Sans Nova", Ubuntu, Calibri, "DejaVu Sans", source-sans-pro, sans-serif' },
  geometric: { label: "Geometric sans", stack: 'Avenir, Montserrat, Corbel, "URW Gothic", source-sans-pro, sans-serif' },
  neogrotesque: { label: "Neo-grotesque sans", stack: 'Inter, Roboto, "Helvetica Neue", "Arial Nova", "Nimbus Sans", Arial, sans-serif' },
  rounded: { label: "Rounded sans", stack: 'ui-rounded, "Hiragino Maru Gothic ProN", Quicksand, Comfortaa, Manjari, "Arial Rounded MT", "Arial Rounded MT Bold", Calibri, source-sans-pro, sans-serif' },
  transitional: { label: "Transitional serif", stack: 'Charter, "Bitstream Charter", "Sitka Text", Cambria, serif' },
  "old-style": { label: "Old-style serif", stack: '"Iowan Old Style", "Palatino Linotype", "URW Palladio L", P052, serif' },
  slab: { label: "Slab serif", stack: 'Rockwell, "Rockwell Nova", "Roboto Slab", "DejaVu Serif", "Sitka Small", serif' },
  didone: { label: "Didone serif", stack: 'Didot, "Bodoni MT", "Noto Serif Display", "URW Palladio L", P052, Sylfaen, serif' },
  monospace: { label: "Monospace", stack: 'ui-monospace, "Cascadia Code", "Source Code Pro", Menlo, Consolas, "DejaVu Sans Mono", monospace' },
};

export const DEFAULT_VARS = Object.freeze({
  colors: {
    primary: "#0d6efd", secondary: "#6c757d", success: "#198754", info: "#0dcaf0",
    warning: "#ffc107", danger: "#dc3545", light: "#f8f9fa", dark: "#212529",
  },
  light: { bodyBg: "#ffffff", bodyColor: "#212529" },
  dark: { bodyBg: "#212529", bodyColor: "#dee2e6" },
  fonts: { body: "system-ui", heading: "system-ui", mono: "monospace" },
  fontSize: "1rem",
  lineHeight: "1.5",
  headingWeight: "500",
  spacing: ["0", "0.25rem", "0.5rem", "1rem", "1.5rem", "3rem"],
  radius: { sm: "0.25rem", base: "0.375rem", lg: "0.5rem", pill: "50rem" },
  shadow: {
    sm: "0 .125rem .25rem rgba(0, 0, 0, .075)",
    base: "0 .5rem 1rem rgba(0, 0, 0, .15)",
    lg: "0 1rem 3rem rgba(0, 0, 0, .175)",
  },
  theme: "light",
});

const LENGTH = /^(0|-?\d*\.?\d+(px|rem|em|%|vh|vw|ch))$/;

export function cloneVars(vars) {
  return JSON.parse(JSON.stringify(vars || DEFAULT_VARS));
}

/** Fill missing or invalid fields from the defaults. Returns a new object. */
export function normalizeVars(input) {
  const v = cloneVars(DEFAULT_VARS);
  const src = input && typeof input === "object" ? input : {};
  for (const name of THEME_COLORS) if (isHexColor(src.colors?.[name])) v.colors[name] = src.colors[name].toLowerCase();
  for (const mode of ["light", "dark"]) {
    for (const key of ["bodyBg", "bodyColor"]) if (isHexColor(src[mode]?.[key])) v[mode][key] = src[mode][key].toLowerCase();
  }
  for (const key of ["body", "heading", "mono"]) if (FONT_STACKS[src.fonts?.[key]]) v.fonts[key] = src.fonts[key];
  if (typeof src.fontSize === "string" && LENGTH.test(src.fontSize)) v.fontSize = src.fontSize;
  if (typeof src.lineHeight === "string" && /^\d(\.\d{1,2})?$/.test(src.lineHeight)) v.lineHeight = src.lineHeight;
  if (["300", "400", "500", "600", "700", "800"].includes(src.headingWeight)) v.headingWeight = src.headingWeight;
  if (Array.isArray(src.spacing) && src.spacing.length === 6 && src.spacing.every((s) => typeof s === "string" && LENGTH.test(s))) v.spacing = [...src.spacing];
  for (const key of ["sm", "base", "lg", "pill"]) if (typeof src.radius?.[key] === "string" && LENGTH.test(src.radius[key])) v.radius[key] = src.radius[key];
  for (const key of ["sm", "base", "lg"]) if (typeof src.shadow?.[key] === "string" && isSafeStyleValue(src.shadow[key]) && src.shadow[key].length < 120) v.shadow[key] = src.shadow[key];
  if (["light", "dark", "auto"].includes(src.theme)) v.theme = src.theme;
  return v;
}

function colorBlock(name, hex, mode) {
  const lines = [`--bs-${name}: ${hex};`, `--bs-${name}-rgb: ${rgbTriplet(hex)};`];
  if (mode === "light") {
    lines.push(`--bs-${name}-text-emphasis: ${shade(hex, 0.6)};`, `--bs-${name}-bg-subtle: ${tint(hex, 0.8)};`, `--bs-${name}-border-subtle: ${tint(hex, 0.6)};`);
  } else {
    lines.push(`--bs-${name}-text-emphasis: ${tint(hex, 0.4)};`, `--bs-${name}-bg-subtle: ${shade(hex, 0.8)};`, `--bs-${name}-border-subtle: ${shade(hex, 0.4)};`);
  }
  return lines;
}

function buttonRules(name, hex) {
  const text = contrastText(hex);
  const hover = shade(hex, 0.15);
  const active = shade(hex, 0.2);
  return [
    `.btn-${name} {`,
    `  --bs-btn-color: ${text}; --bs-btn-bg: ${hex}; --bs-btn-border-color: ${hex};`,
    `  --bs-btn-hover-color: ${contrastText(hover)}; --bs-btn-hover-bg: ${hover}; --bs-btn-hover-border-color: ${active};`,
    `  --bs-btn-active-color: ${contrastText(active)}; --bs-btn-active-bg: ${active}; --bs-btn-active-border-color: ${shade(hex, 0.25)};`,
    `  --bs-btn-disabled-color: ${text}; --bs-btn-disabled-bg: ${hex}; --bs-btn-disabled-border-color: ${hex};`,
    `  --bs-btn-focus-shadow-rgb: ${rgbTriplet(mix(hex, text, 0.15))};`,
    "}",
    `.btn-outline-${name} {`,
    `  --bs-btn-color: ${hex}; --bs-btn-border-color: ${hex}; --bs-btn-hover-color: ${text}; --bs-btn-hover-bg: ${hex};`,
    `  --bs-btn-hover-border-color: ${hex}; --bs-btn-active-color: ${text}; --bs-btn-active-bg: ${hex}; --bs-btn-active-border-color: ${hex};`,
    `  --bs-btn-disabled-color: ${hex}; --bs-btn-disabled-border-color: ${hex}; --bs-btn-focus-shadow-rgb: ${rgbTriplet(hex)};`,
    "}",
    `.text-bg-${name} { color: ${text} !important; }`,
  ];
}

/**
 * Theme stylesheet: maps design variables onto Bootstrap's CSS custom properties, so
 * utilities (.bg-primary, .text-primary, links) and components (.btn-primary, pagination,
 * nav pills, form controls) follow them, in light and dark (data-bs-theme) modes.
 */
export function themeCSS(input) {
  const v = normalizeVars(input);
  const stack = (key) => FONT_STACKS[v.fonts[key]].stack;
  const p = v.colors.primary;
  const light = [
    ...THEME_COLORS.flatMap((n) => colorBlock(n, v.colors[n], "light")),
    `--bs-body-bg: ${v.light.bodyBg};`, `--bs-body-bg-rgb: ${rgbTriplet(v.light.bodyBg)};`,
    `--bs-body-color: ${v.light.bodyColor};`, `--bs-body-color-rgb: ${rgbTriplet(v.light.bodyColor)};`,
    `--bs-emphasis-color: ${shade(v.light.bodyColor, 0.5)};`,
    `--bs-secondary-color: rgba(${rgbTriplet(v.light.bodyColor)}, .75);`,
    `--bs-link-color: ${p};`, `--bs-link-color-rgb: ${rgbTriplet(p)};`,
    `--bs-link-hover-color: ${shade(p, 0.2)};`, `--bs-link-hover-color-rgb: ${rgbTriplet(shade(p, 0.2))};`,
    `--bs-focus-ring-color: rgba(${rgbTriplet(p)}, .25);`,
  ];
  const root = [
    `--bs-font-sans-serif: ${stack("body")};`,
    `--bs-font-monospace: ${stack("mono")};`,
    "--bs-body-font-family: var(--bs-font-sans-serif);",
    `--bs-body-font-size: ${v.fontSize};`,
    `--bs-body-line-height: ${v.lineHeight};`,
    `--se-font-heading: ${stack("heading")};`,
    `--bs-border-radius-sm: ${v.radius.sm};`, `--bs-border-radius: ${v.radius.base};`,
    `--bs-border-radius-lg: ${v.radius.lg};`, `--bs-border-radius-pill: ${v.radius.pill};`,
    `--bs-box-shadow-sm: ${v.shadow.sm};`, `--bs-box-shadow: ${v.shadow.base};`, `--bs-box-shadow-lg: ${v.shadow.lg};`,
    ...v.spacing.map((s, i) => `--se-space-${i}: ${s};`),
  ];
  const dp = tint(p, 0.4);
  const dark = [
    ...THEME_COLORS.flatMap((n) => colorBlock(n, v.colors[n], "dark")),
    `--bs-body-bg: ${v.dark.bodyBg};`, `--bs-body-bg-rgb: ${rgbTriplet(v.dark.bodyBg)};`,
    `--bs-body-color: ${v.dark.bodyColor};`, `--bs-body-color-rgb: ${rgbTriplet(v.dark.bodyColor)};`,
    `--bs-secondary-color: rgba(${rgbTriplet(v.dark.bodyColor)}, .75);`,
    `--bs-link-color: ${dp};`, `--bs-link-color-rgb: ${rgbTriplet(dp)};`,
    `--bs-link-hover-color: ${tint(p, 0.6)};`, `--bs-link-hover-color-rgb: ${rgbTriplet(tint(p, 0.6))};`,
  ];
  const indent = (lines) => lines.map((l) => `  ${l}`).join("\n");
  const out = [
    "/* Generated by Site editor from the project's design variables. */",
    `:root {\n${indent(root)}\n}`,
    `:root, [data-bs-theme="light"] {\n${indent(light)}\n}`,
    `[data-bs-theme="dark"] {\n${indent(dark)}\n}`,
    `h1, h2, h3, h4, h5, h6, .h1, .h2, .h3, .h4, .h5, .h6 {\n  font-family: var(--se-font-heading);\n  font-weight: ${v.headingWeight};\n}`,
    ...THEME_COLORS.flatMap((n) => buttonRules(n, v.colors[n])),
    `.nav-pills { --bs-nav-pills-link-active-bg: ${p}; --bs-nav-pills-link-active-color: ${contrastText(p)}; }`,
    `.pagination { --bs-pagination-active-bg: ${p}; --bs-pagination-active-border-color: ${p}; --bs-pagination-active-color: ${contrastText(p)}; --bs-pagination-focus-box-shadow: 0 0 0 .25rem rgba(${rgbTriplet(p)}, .25); }`,
    `.list-group { --bs-list-group-active-bg: ${p}; --bs-list-group-active-border-color: ${p}; --bs-list-group-active-color: ${contrastText(p)}; }`,
    `.dropdown-menu { --bs-dropdown-link-active-bg: ${p}; --bs-dropdown-link-active-color: ${contrastText(p)}; }`,
    `.progress, .progress-stacked { --bs-progress-bar-bg: ${p}; }`,
    `.form-check-input:checked { background-color: ${p}; border-color: ${p}; }`,
    `.form-control:focus, .form-select:focus, .form-check-input:focus { border-color: ${tint(p, 0.5)}; box-shadow: 0 0 0 .25rem rgba(${rgbTriplet(p)}, .25); }`,
    `.form-range::-webkit-slider-thumb { background-color: ${p}; }`,
    `.form-range::-moz-range-thumb { background-color: ${p}; }`,
    `.accordion { --bs-accordion-active-color: var(--bs-primary-text-emphasis); --bs-accordion-active-bg: var(--bs-primary-bg-subtle); }`,
  ];
  return `${out.join("\n\n")}\n`;
}

/** The colour-mode script for theme "auto": follows the OS until the page sets data-bs-theme. */
export const COLOR_MODE_JS = `// Generated by Site editor: follow the operating system's light or dark setting.
(function () {
  var media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  function apply() { document.documentElement.setAttribute("data-bs-theme", media && media.matches ? "dark" : "light"); }
  apply();
  if (media && media.addEventListener) media.addEventListener("change", apply);
})();
`;

// --- flexbox --------------------------------------------------------------------------

export const FLEX_OPTIONS = {
  display: ["flex", "inline-flex"],
  direction: ["row", "row-reverse", "column", "column-reverse"],
  wrap: ["nowrap", "wrap", "wrap-reverse"],
  justify: ["flex-start", "center", "flex-end", "space-between", "space-around", "space-evenly"],
  alignItems: ["stretch", "flex-start", "center", "flex-end", "baseline"],
  alignContent: ["normal", "flex-start", "center", "flex-end", "space-between", "space-around", "stretch"],
  alignSelf: ["auto", "flex-start", "center", "flex-end", "stretch", "baseline"],
};

const FLEX_PROPS = {
  display: "display", direction: "flex-direction", wrap: "flex-wrap", justify: "justify-content",
  alignItems: "align-items", alignContent: "align-content", gap: "gap",
};

/** Style declarations for a flex container config. Unset fields are removed (null). */
export function flexStyles(cfg) {
  const out = {};
  for (const [key, prop] of Object.entries(FLEX_PROPS)) {
    const value = cfg[key];
    if (key === "gap") out[prop] = value && LENGTH.test(value) ? value : null;
    else out[prop] = value && FLEX_OPTIONS[key].includes(value) ? value : null;
  }
  if (!out.display) {
    for (const k of Object.keys(out)) out[k] = null;
  }
  return out;
}

export function readFlex(styleText) {
  const map = Object.fromEntries(parseStyle(styleText).map((d) => [d.prop, d.value]));
  const cfg = {};
  for (const [key, prop] of Object.entries(FLEX_PROPS)) if (map[prop]) cfg[key] = map[prop];
  if (cfg.display && !FLEX_OPTIONS.display.includes(cfg.display)) delete cfg.display;
  return cfg;
}

export function flexChildStyles(cfg) {
  const num = (v) => (v === "" || v === undefined || v === null ? null : /^\d+(\.\d+)?$/.test(String(v)) ? String(v) : null);
  const int = (v) => (v === "" || v === undefined || v === null ? null : /^-?\d+$/.test(String(v)) ? String(v) : null);
  return {
    "flex-grow": num(cfg.grow),
    "flex-shrink": num(cfg.shrink),
    "flex-basis": cfg.basis && (cfg.basis === "auto" || cfg.basis === "content" || LENGTH.test(cfg.basis)) ? cfg.basis : null,
    order: int(cfg.order),
    "align-self": cfg.alignSelf && FLEX_OPTIONS.alignSelf.includes(cfg.alignSelf) && cfg.alignSelf !== "auto" ? cfg.alignSelf : null,
  };
}

// --- grid -----------------------------------------------------------------------------

const TRACK = /^(auto|min-content|max-content|\d+(\.\d+)?fr|\d+(\.\d+)?(px|rem|em|%|vw|vh|ch)|minmax\(\s*[\w.%]+\s*,\s*[\w.%]+\s*\))$/;

/** Validate and build a track list, e.g. [{size:"1fr"},{size:"200px"}] or { repeat: "auto-fit", min: "200px", max: "1fr" }. */
export function trackList(spec) {
  if (!spec) return null;
  if (spec.repeat) {
    const mode = spec.repeat === "auto-fill" ? "auto-fill" : spec.repeat === "auto-fit" ? "auto-fit" : null;
    const count = /^\d{1,2}$/.test(String(spec.repeat)) ? Number(spec.repeat) : null;
    const min = String(spec.min || "");
    const max = String(spec.max || "1fr");
    const track = min ? `minmax(${min}, ${max})` : max;
    if (!TRACK.test(track)) return null;
    if (mode) return min ? `repeat(${mode}, ${track})` : null;
    if (count && count > 0 && count <= 24) return `repeat(${count}, ${track})`;
    return null;
  }
  if (Array.isArray(spec) && spec.length && spec.length <= 24) {
    const sizes = spec.map((t) => String(t.size || t).trim());
    return sizes.every((s) => TRACK.test(s)) ? sizes.join(" ") : null;
  }
  return null;
}

const AREA_NAME = /^[a-zA-Z][\w-]{0,30}$|^\.$/;

/** grid-template-areas from a 2D array of names ("." for empty). Areas must be rectangles. */
export function areasValue(rows) {
  if (!Array.isArray(rows) || !rows.length) return null;
  const width = rows[0].length;
  if (!rows.every((r) => Array.isArray(r) && r.length === width && r.every((n) => AREA_NAME.test(n)))) return null;
  const boxes = {};
  rows.forEach((r, y) => r.forEach((n, x) => {
    if (n === ".") return;
    const b = boxes[n] || (boxes[n] = { x0: x, x1: x, y0: y, y1: y, count: 0 });
    b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); b.count += 1;
  }));
  for (const b of Object.values(boxes)) if ((b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1) !== b.count) return null;
  return rows.map((r) => `"${r.join(" ")}"`).join(" ");
}

export function gridStyles(cfg) {
  const out = { display: cfg.display === "inline-grid" ? "inline-grid" : "grid" };
  out["grid-template-columns"] = trackList(cfg.columns);
  out["grid-template-rows"] = trackList(cfg.rows);
  out["grid-template-areas"] = cfg.areas ? areasValue(cfg.areas) : null;
  out.gap = cfg.gap && LENGTH.test(cfg.gap) ? cfg.gap : null;
  out["justify-items"] = ["start", "center", "end", "stretch"].includes(cfg.justifyItems) ? cfg.justifyItems : null;
  out["align-items"] = ["start", "center", "end", "stretch"].includes(cfg.alignItems) ? cfg.alignItems : null;
  return out;
}

const LINE = /^(-?\d{1,2}|span \d{1,2}|auto)$/;

/** Placement of a grid item: { area } or { colStart, colEnd, colSpan, rowStart, rowEnd, rowSpan }. */
export function gridItemStyles(cfg) {
  if (cfg.area) return { "grid-area": AREA_NAME.test(cfg.area) && cfg.area !== "." ? cfg.area : null, "grid-column": null, "grid-row": null };
  const axis = (start, end, span) => {
    const s = start === undefined || start === "" ? "auto" : String(start);
    if (span) {
      const n = Number(span);
      if (!(n >= 1 && n <= 24)) return null;
      return s === "auto" ? `span ${n}` : LINE.test(s) ? `${s} / span ${n}` : null;
    }
    if (end !== undefined && end !== "") return LINE.test(s) && LINE.test(String(end)) ? `${s} / ${end}` : null;
    return s === "auto" ? null : LINE.test(s) ? s : null;
  };
  return { "grid-area": null, "grid-column": axis(cfg.colStart, cfg.colEnd, cfg.colSpan), "grid-row": axis(cfg.rowStart, cfg.rowEnd, cfg.rowSpan) };
}

// --- spacing --------------------------------------------------------------------------

export const SIDES = ["top", "right", "bottom", "left"];
const BOX_VALUE = /^(auto|0|-?\d*\.?\d+(px|rem|em|%))$/;

export function isBoxValue(v, allowAuto = true) {
  return typeof v === "string" && BOX_VALUE.test(v.trim()) && (allowAuto || v.trim() !== "auto");
}

/**
 * Declarations for margin / padding / border-width per side. box: { margin: {top,...}, padding: {...}, border: {...} }.
 * Empty sides are removed; four equal sides collapse into the shorthand.
 */
export function boxStyles(box) {
  const out = {};
  for (const kind of ["margin", "padding", "border"]) {
    const sides = box[kind];
    if (!sides) continue;
    const prop = (side) => (kind === "border" ? `border-${side}-width` : `${kind}-${side}`);
    const values = SIDES.map((s) => (sides[s] ?? "").toString().trim());
    const allowAuto = kind === "margin";
    const valid = values.map((v) => (v && isBoxValue(v, allowAuto) && !(kind !== "margin" && v.startsWith("-")) ? v : ""));
    const short = kind === "border" ? "border-width" : kind;
    if (valid.every((v) => v && v === valid[0])) {
      out[short] = valid[0];
      for (const s of SIDES) out[prop(s)] = null;
    } else {
      out[short] = null;
      SIDES.forEach((s, i) => { out[prop(s)] = valid[i] || null; });
    }
    if (kind === "border" && valid.some(Boolean)) out["border-style"] = box.borderStyle && /^(solid|dashed|dotted|double|none)$/.test(box.borderStyle) ? box.borderStyle : "solid";
  }
  return out;
}

/** Expand the inline margin/padding/border-width declarations into per-side values. */
export function readBox(styleText) {
  const map = Object.fromEntries(parseStyle(styleText).map((d) => [d.prop, d.value]));
  const box = {};
  for (const kind of ["margin", "padding", "border"]) {
    const short = kind === "border" ? map["border-width"] : map[kind];
    const parts = short ? short.trim().split(/\s+/) : [];
    const expand = [parts[0], parts[1] ?? parts[0], parts[2] ?? parts[0], parts[3] ?? parts[1] ?? parts[0]];
    box[kind] = {};
    SIDES.forEach((s, i) => {
      const long = kind === "border" ? map[`border-${s}-width`] : map[`${kind}-${s}`];
      box[kind][s] = long ?? (parts.length ? expand[i] : "");
    });
  }
  box.borderStyle = map["border-style"] || "";
  return box;
}

const REM = 16;

export function toPx(value) {
  const m = /^(-?\d*\.?\d+)(px|rem|em)?$/.exec(String(value).trim());
  if (!m) return null;
  return m[2] === "rem" || m[2] === "em" ? Number(m[1]) * REM : Number(m[1]);
}

/** Snap a length to the nearest step of the spacing scale (returns the scale's own value). */
export function snapToScale(value, scale) {
  const px = toPx(value);
  if (px === null) return value;
  let best = scale[0];
  let bestDist = Infinity;
  for (const step of scale) {
    const d = Math.abs((toPx(step) ?? 0) - Math.abs(px));
    if (d < bestDist) { best = step; bestDist = d; }
  }
  return px < 0 && best !== "0" ? `-${best}` : best;
}

// --- responsive per-breakpoint declarations ---------------------------------------------

export const BP_ATTR = (bp) => `data-bp-${bp}`;

/** Validate declarations for a data-bp-* attribute; returns normalised text or null. */
export function cleanDeclarations(text) {
  const list = parseStyle(text).filter((d) => isSafeStyleValue(d.value));
  return list.length ? serializeStyle(list) : null;
}

/**
 * Build CSS for elements carrying data-bp-* attributes. items: [{ className, bp: { md: "decls", ... } }].
 */
export function responsiveCSS(items) {
  const blocks = [];
  for (const bp of BREAKPOINT_NAMES) {
    const rules = items
      .filter((it) => it.bp[bp])
      .map((it) => {
        const decls = cleanDeclarations(it.bp[bp]);
        return decls ? `  .${it.className} { ${decls.split("; ").map((d) => `${d} !important`).join("; ")}; }` : null;
      })
      .filter(Boolean);
    if (rules.length) blocks.push(`@media (min-width: ${BREAKPOINTS[bp]}px) {\n${rules.join("\n")}\n}`);
  }
  return blocks.length ? `/* Generated by Site editor: per-breakpoint styles. */\n${blocks.join("\n\n")}\n` : "";
}

// --- animations ------------------------------------------------------------------------

export const PRESET_KEYFRAMES = {
  "fade-in": [[0, "opacity: 0"], [100, "opacity: 1"]],
  "fade-up": [[0, "opacity: 0; transform: translateY(24px)"], [100, "opacity: 1; transform: none"]],
  "fade-down": [[0, "opacity: 0; transform: translateY(-24px)"], [100, "opacity: 1; transform: none"]],
  "slide-left": [[0, "opacity: 0; transform: translateX(40px)"], [100, "opacity: 1; transform: none"]],
  "slide-right": [[0, "opacity: 0; transform: translateX(-40px)"], [100, "opacity: 1; transform: none"]],
  "zoom-in": [[0, "opacity: 0; transform: scale(.85)"], [100, "opacity: 1; transform: none"]],
  "zoom-out": [[0, "opacity: 0; transform: scale(1.15)"], [100, "opacity: 1; transform: none"]],
  pulse: [[0, "transform: scale(1)"], [50, "transform: scale(1.05)"], [100, "transform: scale(1)"]],
  bounce: [[0, "transform: translateY(0)"], [40, "transform: translateY(-12px)"], [60, "transform: translateY(-6px)"], [100, "transform: translateY(0)"]],
};

export const HOVER_EFFECTS = {
  lift: "transform: translateY(-4px); box-shadow: var(--bs-box-shadow)",
  grow: "transform: scale(1.04)",
  shadow: "box-shadow: var(--bs-box-shadow-lg)",
  dim: "opacity: .8",
};

export const EASINGS = ["ease", "ease-in", "ease-out", "ease-in-out", "linear", "cubic-bezier(.2, .8, .2, 1)"];
const ANIM_NAME = /^[a-z][a-z0-9-]{0,30}$/;
const KEYFRAME_PROPS = new Set(["opacity", "transform", "filter", "color", "background-color", "clip-path", "translate", "scale", "rotate"]);

/** Validate custom keyframes { name, stops: [{ offset, css }] }; returns { ok, error, value }. */
export function validateKeyframes(kf) {
  if (!kf || !ANIM_NAME.test(kf.name || "") || PRESET_KEYFRAMES[kf.name]) return { ok: false, error: "Use a name of lowercase letters, digits and hyphens that is not a preset." };
  if (!Array.isArray(kf.stops) || kf.stops.length < 2 || kf.stops.length > 12) return { ok: false, error: "Add between 2 and 12 keyframe stops." };
  const stops = [];
  for (const s of kf.stops) {
    const offset = Number(s.offset);
    if (!Number.isInteger(offset) || offset < 0 || offset > 100) return { ok: false, error: "Stop offsets are whole percentages from 0 to 100." };
    const decls = parseStyle(s.css);
    if (!decls.length) return { ok: false, error: `The stop at ${offset}% has no properties.` };
    for (const d of decls) {
      if (!KEYFRAME_PROPS.has(d.prop)) return { ok: false, error: `${d.prop} cannot be animated here (use ${[...KEYFRAME_PROPS].join(", ")}).` };
      if (!isSafeStyleValue(d.value)) return { ok: false, error: `The value of ${d.prop} is not allowed.` };
    }
    stops.push({ offset, css: serializeStyle(decls) });
  }
  stops.sort((a, b) => a.offset - b.offset);
  return { ok: true, value: { name: kf.name, stops } };
}

function keyframesRule(name, stops) {
  const body = stops.map(([o, css]) => `    ${o}% { ${css}; }`).join("\n");
  return `  @keyframes se-${name} {\n${body}\n  }`;
}

/**
 * Animation stylesheet. used: names in data-anim (presets or custom), custom: validated keyframes,
 * hovers: effects in data-hover. Everything is inside prefers-reduced-motion: no-preference,
 * so people who ask for less motion get the final state without movement.
 */
export function animationCSS({ used = [], custom = [], hovers = [] } = {}) {
  const names = [...new Set(used)].filter((n) => PRESET_KEYFRAMES[n] || custom.some((c) => c.name === n)).sort();
  const hoverNames = [...new Set(hovers)].filter((h) => HOVER_EFFECTS[h]).sort();
  if (!names.length && !hoverNames.length) return "";
  const parts = [];
  for (const n of names) {
    const stops = PRESET_KEYFRAMES[n] || custom.find((c) => c.name === n).stops.map((s) => [s.offset, s.css]);
    parts.push(keyframesRule(n, stops));
  }
  if (names.length) {
    parts.push("  [data-anim] {\n    animation-duration: var(--anim-duration, 600ms);\n    animation-delay: var(--anim-delay, 0ms);\n    animation-timing-function: var(--anim-easing, ease-out);\n    animation-iteration-count: var(--anim-iterations, 1);\n    animation-fill-mode: both;\n  }");
    for (const n of names) parts.push(`  [data-anim="${n}"] { animation-name: se-${n}; }`);
    parts.push('  .se-anim-js [data-anim-trigger="scroll"]:not(.is-inview) { animation-play-state: paused; }');
  }
  if (hoverNames.length) {
    parts.push("  [data-hover] { transition: transform var(--hover-duration, 200ms) ease, box-shadow var(--hover-duration, 200ms) ease, opacity var(--hover-duration, 200ms) ease; }");
    for (const h of hoverNames) parts.push(`  [data-hover="${h}"]:hover, [data-hover="${h}"]:focus-visible { ${HOVER_EFFECTS[h]}; }`);
  }
  return `/* Generated by Site editor. Motion only plays when the visitor has not asked for reduced motion. */\n@media (prefers-reduced-motion: no-preference) {\n${parts.join("\n")}\n}\n`;
}

/** The scroll trigger: adds .is-inview when an element enters the viewport. */
export const ANIMATE_JS = `// Generated by Site editor: start scroll-triggered animations when they come into view.
(function () {
  var items = document.querySelectorAll('[data-anim-trigger="scroll"]');
  if (!items.length || !("IntersectionObserver" in window)) return;
  document.documentElement.classList.add("se-anim-js");
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-inview");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15 });
  items.forEach(function (item) { observer.observe(item); });
})();
`;

/** Inline declarations for an element's animation settings (custom properties). */
export function animationVars({ duration, delay, easing, iterations }) {
  const ms = (v) => (v === "" || v === undefined || v === null ? null : /^\d{1,5}$/.test(String(v)) ? `${v}ms` : null);
  const it = iterations === "infinite" ? "infinite" : /^\d{1,3}$/.test(String(iterations ?? "")) && Number(iterations) > 0 ? String(iterations) : null;
  return {
    "--anim-duration": ms(duration),
    "--anim-delay": ms(delay),
    "--anim-easing": EASINGS.includes(easing) ? easing : null,
    "--anim-iterations": it,
  };
}

export function parseColorSafe(c) {
  return parseColor(c);
}
