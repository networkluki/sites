// Language choice. Interface words live in text-*.js; the events carry both languages themselves.
import { EN } from "./text-en.js?v=aa0b3af35e";
import { SV } from "./text-sv.js?v=aa0b3af35e";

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

/** Fills "{name}" placeholders. Unknown placeholders stay visible so tests catch them. */
export const fill = (template, values = {}) => String(template).replace(/\{(\w+)\}/g, (m, k) => (Object.hasOwn(values, k) ? String(values[k]) : m));
