// Design tokens for the Mossbell prototype, plus WCAG contrast helpers.
// The prototype's CSS only uses these values through custom properties
// (--mb-*), which app.js sets from cssVars(). No DOM access here.

export const TOKENS = Object.freeze({
  color: Object.freeze({
    light: Object.freeze({
      bg: "#f5f6f0",
      surface: "#ffffff",
      "surface-2": "#eceee5",
      text: "#1b231e",
      muted: "#536058",
      line: "#d5dacd",
      "line-strong": "#77817a",
      primary: "#2c6a45",
      "on-primary": "#ffffff",
      "primary-soft": "#dcecdf",
      danger: "#b3261e",
      "on-danger": "#ffffff",
      warning: "#8a4f00",
      focus: "#1f5fbf",
    }),
    dark: Object.freeze({
      bg: "#0e1311",
      surface: "#171f1a",
      "surface-2": "#202a24",
      text: "#e5ece7",
      muted: "#a2b0a7",
      line: "#2f3b34",
      "line-strong": "#75837b",
      primary: "#8bd3a3",
      "on-primary": "#0b2415",
      "primary-soft": "#1f3a2a",
      danger: "#ffb4ab",
      "on-danger": "#3d0a07",
      warning: "#f0c36a",
      focus: "#9cc3ff",
    }),
  }),
  // Font sizes in px; a roughly 1.2 ratio scale.
  type: Object.freeze({ xs: 12, sm: 14, md: 16, lg: 20, xl: 24, xxl: 32 }),
  space: Object.freeze({ 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32, 7: 48 }),
  radius: Object.freeze({ sm: 8, md: 12, lg: 20, xl: 28, pill: 999 }),
  size: Object.freeze({ target: 44, "tab-bar": 64, rail: 88, sidebar: 248 }),
});

export const TEXT_SCALES = Object.freeze({ default: 1, large: 1.125 });

// Text/background pairs the prototype actually uses for text.
export const TEXT_PAIRS = Object.freeze([
  ["text", "bg"],
  ["text", "surface"],
  ["text", "surface-2"],
  ["text", "primary-soft"],
  ["muted", "bg"],
  ["muted", "surface"],
  ["muted", "surface-2"],
  ["primary", "bg"],
  ["primary", "surface"],
  ["on-primary", "primary"],
  ["danger", "surface"],
  ["on-danger", "danger"],
  ["warning", "surface"],
]);

// Non-text pairs: control borders and focus rings need 3:1 (WCAG 1.4.11).
export const UI_PAIRS = Object.freeze([
  ["line-strong", "surface"],
  ["line-strong", "bg"],
  ["focus", "surface"],
  ["focus", "bg"],
]);

const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function parseHex(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!HEX_RE.test(text)) return null;
  let hex = text.slice(1);
  if (hex.length === 3) hex = [...hex].map((c) => c + c).join("");
  return [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
}

export function normalizeHex(value) {
  const rgb = parseHex(value);
  return rgb ? `#${rgb.map((n) => n.toString(16).padStart(2, "0")).join("")}` : null;
}

// WCAG 2.x relative luminance of an sRGB colour.
export function relativeLuminance(value) {
  const rgb = Array.isArray(value) ? value : parseHex(value);
  if (!rgb) throw new TypeError(`Not a colour: ${JSON.stringify(value)}`);
  const [r, g, b] = rgb.map((channel) => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// Ratios are compared unrounded: 4.499 does not pass 4.5.
export function rating(ratio) {
  if (ratio >= 7) return "AAA";
  if (ratio >= 4.5) return "AA";
  if (ratio >= 3) return "AA large";
  return "Fail";
}

export function bestOnColor(background, candidates = ["#ffffff", "#0b1a12"]) {
  return candidates.reduce((best, c) => (contrastRatio(c, background) > contrastRatio(best, background) ? c : best));
}

export function themeColors(theme, overrides = {}) {
  const base = TOKENS.color[theme];
  if (!base) throw new RangeError(`Unknown theme ${JSON.stringify(theme)}`);
  const colors = { ...base };
  const primary = normalizeHex(overrides.primary);
  if (primary) {
    colors.primary = primary;
    colors["on-primary"] = bestOnColor(primary);
  }
  return colors;
}

// CSS custom properties for one theme and text size.
export function cssVars(theme, { textSize = "default", overrides = {} } = {}) {
  const scale = TEXT_SCALES[textSize] ?? 1;
  const vars = {};
  for (const [name, value] of Object.entries(themeColors(theme, overrides))) vars[`--mb-color-${name}`] = value;
  for (const [name, px] of Object.entries(TOKENS.type)) vars[`--mb-font-${name}`] = `${Math.round(px * scale * 100) / 100}px`;
  for (const [name, px] of Object.entries(TOKENS.space)) vars[`--mb-space-${name}`] = `${px}px`;
  for (const [name, px] of Object.entries(TOKENS.radius)) vars[`--mb-radius-${name}`] = `${px}px`;
  for (const [name, px] of Object.entries(TOKENS.size)) vars[`--mb-size-${name}`] = `${px}px`;
  return vars;
}

export function contrastReport(colors, pairs = TEXT_PAIRS, minimum = 4.5) {
  return pairs.map(([fg, bg]) => {
    const ratio = contrastRatio(colors[fg], colors[bg]);
    return { fg, bg, ratio, rating: rating(ratio), pass: ratio >= minimum };
  });
}
