// Pure typography data and maths: font pairings and modular type scales.

const SYSTEM_SANS = ["system-ui", "-apple-system", "Segoe UI", "Roboto", "Helvetica Neue", "Arial", "sans-serif"];
const SYSTEM_SERIF = ["Iowan Old Style", "Palatino Linotype", "Palatino", "Georgia", "serif"];
const GEORGIA = ["Georgia", "Times New Roman", "serif"];
const MONO = ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"];

/** Heading/body pairings. `vendored` fonts ship with the site as WOFF2 (SIL Open Font License 1.1). */
export const PAIRINGS = Object.freeze([
  {
    id: "editorial",
    name: "Editorial",
    heading: { family: ["Playfair Display", "Georgia", "serif"], weight: 700, label: "Playfair Display Bold" },
    body: { family: ["Source Serif 4", "Georgia", "serif"], weight: 400, label: "Source Serif 4" },
    note: "A high-contrast display serif over a sturdy text serif: classic magazine feel.",
    vendored: true,
  },
  {
    id: "grotesk",
    name: "Modern grotesk",
    heading: { family: ["Space Grotesk", ...SYSTEM_SANS], weight: 700, label: "Space Grotesk Bold" },
    body: { family: ["Inter", ...SYSTEM_SANS], weight: 400, label: "Inter" },
    note: "A quirky geometric grotesk for headings with a neutral, screen-friendly sans for text.",
    vendored: true,
  },
  {
    id: "hyperlegible",
    name: "Hyperlegible",
    heading: { family: ["Atkinson Hyperlegible", ...SYSTEM_SANS], weight: 700, label: "Atkinson Hyperlegible Bold" },
    body: { family: ["Atkinson Hyperlegible", ...SYSTEM_SANS], weight: 400, label: "Atkinson Hyperlegible" },
    note: "One family from the Braille Institute with strongly distinguished letter shapes.",
    vendored: true,
  },
  {
    id: "system-classic",
    name: "System classic",
    heading: { family: SYSTEM_SERIF, weight: 700, label: "System old-style serif" },
    body: { family: SYSTEM_SANS, weight: 400, label: "System UI sans" },
    note: "No downloads: the operating system's serif for headings and its UI font for text.",
    vendored: false,
  },
  {
    id: "system-contrast",
    name: "Sans over serif",
    heading: { family: SYSTEM_SANS, weight: 800, label: "System UI sans, extra bold" },
    body: { family: GEORGIA, weight: 400, label: "Georgia" },
    note: "No downloads: heavy sans headings with a comfortable book serif.",
    vendored: false,
  },
  {
    id: "technical",
    name: "Technical",
    heading: { family: MONO, weight: 700, label: "System monospace" },
    body: { family: SYSTEM_SANS, weight: 400, label: "System UI sans" },
    note: "No downloads: monospaced headings for a documentation or developer look.",
    vendored: false,
  },
]);

export const SCALES = Object.freeze([
  { ratio: 1.125, name: "Major second" },
  { ratio: 1.2, name: "Minor third" },
  { ratio: 1.25, name: "Major third" },
  { ratio: 1.333, name: "Perfect fourth" },
  { ratio: 1.414, name: "Augmented fourth" },
  { ratio: 1.5, name: "Perfect fifth" },
  { ratio: 1.618, name: "Golden ratio" },
]);

export const TYPE_LIMITS = Object.freeze({ minBase: 14, maxBase: 22, minLineHeight: 1.1, maxLineHeight: 2 });
export const DEFAULT_TYPE = Object.freeze({ pairing: "editorial", ratio: 1.25, base: 17, lineHeight: 1.6 });

/** Scale steps used in the preview: -1 = small print, 0 = body, 1..5 = h5..h1. */
export const SCALE_STEPS = Object.freeze([-1, 0, 1, 2, 3, 4, 5]);

export function pairingById(id) {
  return PAIRINGS.find((p) => p.id === id) ?? null;
}

/** CSS font-family value: names with spaces are quoted, generic families are not. */
export function fontStack(families) {
  const generic = new Set(["serif", "sans-serif", "monospace", "system-ui", "ui-monospace", "cursive", "fantasy"]);
  return families.map((f) => (generic.has(f) || /^-?[a-z][\w-]*$/i.test(f) ? f : `"${f}"`)).join(", ");
}

export function parseRatio(value) {
  const n = Number(value);
  return SCALES.some((s) => s.ratio === n) ? n : null;
}

export function parseBase(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= TYPE_LIMITS.minBase && n <= TYPE_LIMITS.maxBase ? Math.round(n) : null;
}

export function parseLineHeight(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= TYPE_LIMITS.minLineHeight && n <= TYPE_LIMITS.maxLineHeight ? Math.round(n * 100) / 100 : null;
}

/** Modular scale: size(step) = base * ratio^step, in px and rem (16 px root). */
export function typeScale(base, ratio, steps = SCALE_STEPS) {
  return steps.map((step) => {
    const px = base * Math.pow(ratio, step);
    return { step, px: Math.round(px * 100) / 100, rem: Math.round((px / 16) * 1000) / 1000 };
  });
}
