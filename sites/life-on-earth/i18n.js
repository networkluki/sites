// Language choice. The words live in text-en.js and text-sv.js, with the same keys and shape in both.
import { EN } from "./text-en.js?v=57f6e233dd";
import { SV } from "./text-sv.js?v=57f6e233dd";

export const UI_LANGS = Object.freeze(["sv", "en"]);
export const DEFAULT_UI_LANG = "en";
export const UI = Object.freeze({ en: EN, sv: SV });

/** A valid stored choice wins, then the browser's languages, then English. */
export function pickUiLang(stored, browserLanguages = []) {
  if (UI_LANGS.includes(stored)) return stored;
  for (const tag of browserLanguages ?? []) {
    const base = String(tag || "").toLowerCase().split("-")[0];
    if (UI_LANGS.includes(base)) return base;
  }
  return DEFAULT_UI_LANG;
}
/** Puts values into "{name}" places. */
export const fill = (template, values = {}) => template.replace(/\{(\w+)\}/g, (whole, key) => (Object.hasOwn(values, key) ? String(values[key]) : whole));
