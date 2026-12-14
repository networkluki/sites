// Colour parsing, mixing and WCAG 2.x contrast (relative luminance per WCAG 2.2, SC 1.4.3).

const NAMED = {
  black: "#000000", white: "#ffffff", red: "#ff0000", green: "#008000", blue: "#0000ff", gray: "#808080",
  grey: "#808080", silver: "#c0c0c0", maroon: "#800000", navy: "#000080", teal: "#008080", purple: "#800080",
  orange: "#ffa500", yellow: "#ffff00", lime: "#00ff00", aqua: "#00ffff", fuchsia: "#ff00ff", olive: "#808000",
  transparent: "#00000000",
};

/** Parse #rgb, #rgba, #rrggbb, #rrggbbaa, rgb()/rgba() (comma or space syntax) and a few names. */
export function parseColor(input) {
  if (typeof input !== "string") return null;
  let s = input.trim().toLowerCase();
  if (NAMED[s]) s = NAMED[s];
  let m = /^#([0-9a-f]{3,8})$/.exec(s);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join("");
    if (h.length !== 6 && h.length !== 8) return null;
    return {
      r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16),
      a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
    };
  }
  m = /^rgba?\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(s);
  if (m) {
    const ch = (v) => (v.endsWith("%") ? (parseFloat(v) * 255) / 100 : parseFloat(v));
    const alpha = m[4] === undefined ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    const c = { r: ch(m[1]), g: ch(m[2]), b: ch(m[3]), a: alpha };
    if ([c.r, c.g, c.b].some((v) => !(v >= 0 && v <= 255)) || !(c.a >= 0 && c.a <= 1)) return null;
    return c;
  }
  return null;
}

export function isHexColor(s) {
  return typeof s === "string" && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s.trim());
}

export function toHex({ r, g, b }) {
  const h = (v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

export function rgbTriplet(color) {
  const c = typeof color === "string" ? parseColor(color) : color;
  return c ? `${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}` : "0, 0, 0";
}

/** Mix colour a with b; weight is the share of b (0..1), like Sass mix(b, a, weight). */
export function mix(a, b, weight) {
  const ca = typeof a === "string" ? parseColor(a) : a;
  const cb = typeof b === "string" ? parseColor(b) : b;
  return toHex({ r: ca.r + (cb.r - ca.r) * weight, g: ca.g + (cb.g - ca.g) * weight, b: ca.b + (cb.b - ca.b) * weight });
}

export const tint = (c, w) => mix(c, "#ffffff", w);
export const shade = (c, w) => mix(c, "#000000", w);

/** Composite a translucent colour over an opaque background. */
export function blend(fg, bg) {
  const a = fg.a ?? 1;
  return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
}

export function relativeLuminance(color) {
  const c = typeof color === "string" ? parseColor(color) : color;
  const lin = (v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
}

export function contrastRatio(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Text colour for a background: white when it reaches 4.5:1, else black (like Bootstrap's color-contrast). */
export function contrastText(bg) {
  const white = contrastRatio(bg, "#ffffff");
  const black = contrastRatio(bg, "#000000");
  if (white >= 4.5) return "#ffffff";
  return black >= white ? "#000000" : "#ffffff";
}

/** WCAG AA threshold: 3:1 for large text (>= 24px, or >= 18.66px bold), else 4.5:1. */
export function requiredRatio(fontSizePx, bold) {
  return fontSizePx >= 24 || (bold && fontSizePx >= 18.66) ? 3 : 4.5;
}
