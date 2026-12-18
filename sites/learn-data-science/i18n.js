// Language choice. All visible text lives in text-*.js (interface) and content-*.js (the course);
// every key exists in both languages with the same shape (checked by the unit tests).
import { CONTENT_EN } from "./content-en.js?v=ccb688fcc4";
import { CONTENT_SV } from "./content-sv.js?v=ccb688fcc4";
import { EN } from "./text-en.js?v=ccb688fcc4";
import { SV } from "./text-sv.js?v=ccb688fcc4";

export const UI_LANGS = Object.freeze(["sv", "en"]);
export const DEFAULT_UI_LANG = "en";

/** A valid stored choice wins, then the browser's languages, then English. */
export function pickUiLang(stored, browserLanguages = []) {
  if (UI_LANGS.includes(stored)) return stored;
  for (const tag of browserLanguages ?? []) {
    const base = String(tag || "").toLowerCase().split("-")[0];
    if (UI_LANGS.includes(base)) return base;
  }
  return DEFAULT_UI_LANG;
}

export const UI = Object.freeze({ en: EN, sv: SV });
export const CONTENT = Object.freeze({ en: CONTENT_EN, sv: CONTENT_SV });

/** Numbers in the page's language: a decimal comma in Swedish, a real minus sign in both. */
export function formatNumber(value, lang, decimals = 2) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "–";
  const rounded = Number(value.toFixed(decimals));
  const text = Math.abs(rounded).toFixed(decimals);
  const sign = rounded < 0 ? "\u2212" : "";
  return sign + (lang === "sv" ? text.replace(".", ",") : text);
}
