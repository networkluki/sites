// All visible text in Swedish and English. Every key exists in both languages with the same type
// (checked by the unit tests).
import { CONTENT_EN, ROADMAP_EN } from "./content-en.js?v=3b202b7b35";
import { CONTENT_SV, ROADMAP_SV } from "./content-sv.js?v=3b202b7b35";
import { EN } from "./text-en.js?v=3b202b7b35";
import { SV } from "./text-sv.js?v=3b202b7b35";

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
export const ROADMAP = Object.freeze({ en: ROADMAP_EN, sv: ROADMAP_SV });
