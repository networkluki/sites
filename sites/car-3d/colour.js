// Pure colour maths and paint presets for the car configurator.

export const FINISHES = Object.freeze(["gloss", "metallic", "matte"]);
export const FINISH_LABELS = Object.freeze({ gloss: "Gloss", metallic: "Metallic", matte: "Matte" });

export const PAINT_PRESETS = Object.freeze([
  { name: "Signal red", hex: "#c8102e" },
  { name: "Glacier white", hex: "#eef1f4" },
  { name: "Graphite", hex: "#3a3f47" },
  { name: "Deep ocean", hex: "#1f4e8c" },
  { name: "Racing green", hex: "#1d5b3b" },
  { name: "Saffron", hex: "#f2a900" },
]);

export const DEFAULT_PAINT = PAINT_PRESETS[0].hex;

const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Parse "#rgb" or "#rrggbb" (case-insensitive). Returns { r, g, b } in 0..255 or null. */
export function parseHex(text) {
  if (typeof text !== "string") return null;
  const match = HEX_RE.exec(text.trim());
  if (!match) return null;
  let digits = match[1];
  if (digits.length === 3) digits = [...digits].map((c) => c + c).join("");
  const n = Number.parseInt(digits, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function toHex({ r, g, b }) {
  const part = (v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

/** Normalise any accepted hex text to lowercase "#rrggbb", or return null. */
export function normaliseHex(text) {
  const rgb = parseHex(text);
  return rgb ? toHex(rgb) : null;
}

/** sRGB transfer function (IEC 61966-2-1), channel value 0..1. */
export function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function linearToSrgb(c) {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

/** WCAG 2.x relative luminance of an sRGB colour given as 0..255 channels. */
export function relativeLuminance({ r, g, b }) {
  const [R, G, B] = [r, g, b].map((v) => srgbToLinear(v / 255));
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

export function contrastRatio(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Black or white, whichever reads better on the given background colour. */
export function labelColourFor(hex) {
  const rgb = parseHex(hex) ?? { r: 0, g: 0, b: 0 };
  const black = { r: 0, g: 0, b: 0 };
  const white = { r: 255, g: 255, b: 255 };
  return contrastRatio(rgb, black) >= contrastRatio(rgb, white) ? "#000000" : "#ffffff";
}

/** Mix two hex colours in linear light (t = 0 gives a, 1 gives b). */
export function mixHex(a, b, t) {
  const ca = parseHex(a);
  const cb = parseHex(b);
  if (!ca || !cb) return null;
  const k = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0));
  const mix = (x, y) => linearToSrgb(srgbToLinear(x / 255) * (1 - k) + srgbToLinear(y / 255) * k) * 255;
  return toHex({ r: mix(ca.r, cb.r), g: mix(ca.g, cb.g), b: mix(ca.b, cb.b) });
}

/**
 * Physically based material parameters (three.js MeshPhysicalMaterial) for a
 * paint finish. Gloss is a solid colour under a clear coat, metallic adds
 * metal flake (metalness) under the clear coat, matte has no clear coat and a
 * rough surface.
 */
export function finishParams(finish) {
  switch (finish) {
    case "metallic":
      return { metalness: 0.75, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.1 };
    case "matte":
      return { metalness: 0.05, roughness: 0.82, clearcoat: 0, clearcoatRoughness: 0, envMapIntensity: 0.6 };
    case "gloss":
      return { metalness: 0, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1 };
    default:
      return null;
  }
}
