// Language-aware number formatting. Swedish follows sv-SE (non-breaking space between
// thousands, decimal comma), English follows en-GB.

export const LOCALES = Object.freeze({ sv: "sv-SE", en: "en-GB" });
const cache = new Map();

function nf(lang, decimals) {
  const key = `${lang}|${decimals}`;
  let f = cache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(LOCALES[lang] ?? LOCALES.en, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    cache.set(key, f);
  }
  return f;
}

/** A number with a fixed number of decimals (0 for whole numbers). */
export function fmt(value, lang, decimals = 0) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "–";
  return nf(lang, decimals).format(value).replace(/-/g, "−");
}

/** A share (0..1) as a whole percentage. */
export const pct = (share, lang) => `${fmt(Math.round(share * 100), lang)}${lang === "sv" ? "\u00a0%" : "%"}`;
