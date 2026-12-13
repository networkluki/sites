// Pure palette generation in OKLCH around the seven rainbow bands.
import { contrastRatio, gamutMapOklch, hexToRgb, rgbToHex, srgbToOklch, wcagRating } from "./color.js";

/**
 * Rainbow bands with the OKLCH hue angle used for each. The angles were picked
 * by eye to sit in the middle of each colour name; they are not a standard.
 */
export const RAINBOW = Object.freeze([
  { id: "red", name: "Red", hue: 27 },
  { id: "orange", name: "Orange", hue: 55 },
  { id: "yellow", name: "Yellow", hue: 95 },
  { id: "green", name: "Green", hue: 145 },
  { id: "blue", name: "Blue", hue: 245 },
  { id: "indigo", name: "Indigo", hue: 275 },
  { id: "violet", name: "Violet", hue: 310 },
]);

export const SCHEMES = Object.freeze([
  { id: "shades", name: "Tints & shades" },
  { id: "analogous", name: "Analogous" },
  { id: "complementary", name: "Complementary" },
  { id: "triadic", name: "Triadic" },
]);

export const ROLES = Object.freeze(["background", "surface", "text", "primary", "secondary", "accent"]);
export const ROLE_NAMES = Object.freeze({
  background: "Background",
  surface: "Surface",
  text: "Text",
  primary: "Primary",
  secondary: "Secondary",
  accent: "Accent",
});

// Lightness ranges keep each role usable (light backgrounds, dark text).
const ROLE_LIGHTNESS = Object.freeze({
  background: [0.95, 0.99],
  surface: [0.88, 0.95],
  text: [0.18, 0.32],
  primary: [0.45, 0.65],
  secondary: [0.38, 0.72],
  accent: [0.55, 0.85],
});

export const RAMP_STEPS = Object.freeze([50, 100, 200, 300, 400, 500, 600, 700, 800, 900]);
const RAMP_LIGHTNESS = Object.freeze([0.97, 0.93, 0.87, 0.79, 0.7, 0.61, 0.52, 0.43, 0.34, 0.25]);

const wrapHue = (h) => ((h % 360) + 360) % 360;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function isBand(id) {
  return RAINBOW.some((b) => b.id === id);
}

export function isScheme(id) {
  return SCHEMES.some((s) => s.id === id);
}

export function bandHue(id) {
  return RAINBOW.find((b) => b.id === id)?.hue ?? RAINBOW[0].hue;
}

/** Requested OKLCH for every role of a scheme around hue h (before gamut mapping). */
export function schemeTargets(h, scheme) {
  const offsets = {
    shades: { secondary: [0.4, 0.12, 0], accent: [0.78, 0.12, 0] },
    analogous: { secondary: [0.55, 0.15, 30], accent: [0.72, 0.14, -30] },
    complementary: { secondary: [0.56, 0.14, 180], accent: [0.76, 0.12, 180] },
    triadic: { secondary: [0.56, 0.14, 120], accent: [0.7, 0.14, 240] },
  }[scheme] ?? null;
  if (!offsets) return null;
  return {
    background: [0.975, 0.015, wrapHue(h)],
    surface: [0.92, 0.035, wrapHue(h)],
    text: [0.24, 0.04, wrapHue(h)],
    primary: [0.55, 0.17, wrapHue(h)],
    secondary: [offsets.secondary[0], offsets.secondary[1], wrapHue(h + offsets.secondary[2])],
    accent: [offsets.accent[0], offsets.accent[1], wrapHue(h + offsets.accent[2])],
  };
}

/** Build a colour entry: requested OKLCH, gamut-mapped hex and the OKLCH of that hex. */
export function makeColor(lch) {
  const hex = rgbToHex(gamutMapOklch(lch));
  return { lch: [...lch], hex, mapped: srgbToOklch(hexToRgb(hex)) };
}

/**
 * Generate a palette. Locked roles keep their colour from `previous`.
 * Returns { band, scheme, colors: { role: colourEntry } }.
 */
export function generatePalette({ band, scheme, previous = null, locked = [] }) {
  const targets = schemeTargets(bandHue(band), isScheme(scheme) ? scheme : "complementary");
  const colors = {};
  for (const role of ROLES) {
    colors[role] = locked.includes(role) && previous?.colors?.[role] ? previous.colors[role] : makeColor(targets[role]);
  }
  return { band: isBand(band) ? band : RAINBOW[0].id, scheme: isScheme(scheme) ? scheme : "complementary", colors };
}

/**
 * Shuffle the unlocked roles: nudge hue, chroma and lightness of each target
 * randomly but keep every role within its lightness range. rng() returns 0..1.
 */
export function shufflePalette(palette, locked, rng = Math.random) {
  const targets = schemeTargets(bandHue(palette.band), palette.scheme);
  const colors = { ...palette.colors };
  const jitter = (spread) => (rng() * 2 - 1) * spread;
  for (const role of ROLES) {
    if (locked.includes(role)) continue;
    const [L, C, H] = targets[role];
    const [lo, hi] = ROLE_LIGHTNESS[role];
    const nextL = clamp(L + jitter(0.06), lo, hi);
    const nextC = clamp(C * (1 + jitter(0.35)), 0, 0.3);
    const nextH = wrapHue(H + jitter(role === "background" || role === "text" ? 25 : 18));
    colors[role] = makeColor([nextL, nextC, nextH]);
  }
  return { ...palette, colors };
}

/** Tonal ramp (50..900) of the band's hue, gamut mapped. */
export function tonalRamp(band, chroma = 0.14) {
  const h = bandHue(band);
  return RAMP_STEPS.map((step, i) => {
    const L = RAMP_LIGHTNESS[i];
    // Less chroma at the very light and dark ends, where sRGB has little room.
    const c = chroma * (1 - Math.pow(Math.abs(L - 0.6) / 0.45, 2) * 0.6);
    return { step, ...makeColor([L, Math.max(0, c), h]) };
  });
}

/** Every unordered pair of roles with its contrast ratio and WCAG results. */
export function contrastPairs(colors) {
  const pairs = [];
  for (let i = 0; i < ROLES.length; i += 1) {
    for (let j = i + 1; j < ROLES.length; j += 1) {
      const a = ROLES[i];
      const b = ROLES[j];
      const ra = hexToRgb(colors[a].hex);
      const rb = hexToRgb(colors[b].hex);
      const ratio = contrastRatio(ra, rb);
      pairs.push({ a, b, ratio, rating: wcagRating(ratio) });
    }
  }
  return pairs;
}
