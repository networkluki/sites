// WCAG 2.x contrast maths. Pure: no DOM access.
//
// Relative luminance L = 0.2126 R + 0.7152 G + 0.0722 B of the linearised sRGB channels
// (c ≤ 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ^ 2.4), and the contrast ratio is
// (L1 + 0.05) / (L2 + 0.05) with L1 the lighter colour. Ratios run from 1 to 21.

export const THRESHOLDS = Object.freeze({
  aaNormal: 4.5, // SC 1.4.3, normal text
  aaLarge: 3, // SC 1.4.3, large text (about 24 px, or 18.5 px bold)
  aaaNormal: 7, // SC 1.4.6, normal text
  aaaLarge: 4.5, // SC 1.4.6, large text
  nonText: 3, // SC 1.4.11, UI components and graphics
});

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const RGB = /^rgba?\(\s*(\d{1,3}(?:\.\d+)?)\s*[,\s]\s*(\d{1,3}(?:\.\d+)?)\s*[,\s]\s*(\d{1,3}(?:\.\d+)?)\s*(?:[,/]\s*([01](?:\.\d+)?|\.\d+)\s*)?\)$/i;

/**
 * Parses "#rgb", "#rrggbb", "rgb(r, g, b)", "rgb(r g b)" or an opaque "rgba(…, 1)" into
 * [r, g, b] with 0–255 channels. Anything else (names, transparency, junk) → null.
 */
export function parseColor(input) {
  if (typeof input !== "string") return null;
  const text = input.trim();
  if (text.length > 64) return null;
  if (HEX.test(text)) {
    let hex = text.slice(1);
    if (hex.length === 3) hex = [...hex].map((c) => c + c).join("");
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  }
  const m = RGB.exec(text);
  if (!m) return null;
  const channels = [m[1], m[2], m[3]].map(Number);
  if (channels.some((c) => !Number.isFinite(c) || c < 0 || c > 255)) return null;
  if (m[4] !== undefined && Number(m[4]) !== 1) return null; // transparent colours have no single contrast
  return channels.map((c) => Math.round(c));
}

export function toHex([r, g, b]) {
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

function linear(channel) {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(rgb) {
  const [r, g, b] = rgb.map(linear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast ratio of two colours (strings or [r, g, b]); null if either is invalid. */
export function contrastRatio(a, b) {
  const ca = Array.isArray(a) ? a : parseColor(a);
  const cb = Array.isArray(b) ? b : parseColor(b);
  if (!ca || !cb) return null;
  const la = relativeLuminance(ca);
  const lb = relativeLuminance(cb);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Which WCAG thresholds a ratio meets. No rounding: 4.499 does not meet 4.5. */
export function wcagLevels(ratio) {
  const ok = (min) => Number.isFinite(ratio) && ratio >= min;
  return {
    aaNormal: ok(THRESHOLDS.aaNormal),
    aaLarge: ok(THRESHOLDS.aaLarge),
    aaaNormal: ok(THRESHOLDS.aaaNormal),
    aaaLarge: ok(THRESHOLDS.aaaLarge),
    nonText: ok(THRESHOLDS.nonText),
  };
}

/** "4.49:1": rounded down, so a shown value never claims more contrast than there is. */
export function formatRatio(ratio) {
  if (!Number.isFinite(ratio)) return "–";
  return `${(Math.floor(ratio * 100) / 100).toFixed(2)}:1`;
}

/**
 * Verdict for a token pair by its use: "text" needs 4.5, "large" text and "ui" parts need 3,
 * "decorative" has no requirement. Returns { pass, label, needed }.
 */
export function verdict(ratio, use) {
  const levels = wcagLevels(ratio);
  if (use === "decorative") return { pass: true, label: "Decorative", needed: null };
  if (use === "ui") return { pass: levels.nonText, label: levels.nonText ? "Pass · non-text" : "Fails 3:1", needed: THRESHOLDS.nonText };
  if (use === "large") {
    if (levels.aaaLarge) return { pass: true, label: "AAA · large", needed: THRESHOLDS.aaLarge };
    return { pass: levels.aaLarge, label: levels.aaLarge ? "AA · large" : "Fails 3:1", needed: THRESHOLDS.aaLarge };
  }
  if (levels.aaaNormal) return { pass: true, label: "AAA", needed: THRESHOLDS.aaNormal };
  return { pass: levels.aaNormal, label: levels.aaNormal ? "AA" : "Fails 4.5:1", needed: THRESHOLDS.aaNormal };
}
