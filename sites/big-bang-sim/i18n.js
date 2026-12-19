// Language choice. All visible words live in text-en.js and text-sv.js; every key exists in both
// languages with the same shape (checked by the unit tests).
import { EN } from "./text-en.js?v=018340d604";
import { SV } from "./text-sv.js?v=018340d604";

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
