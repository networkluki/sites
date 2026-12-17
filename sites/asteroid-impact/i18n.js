// All visible text in Swedish and English. Every key exists in both languages with the same
// type (checked by the unit tests). Numbers are formatted by format.js before they get here.
import { EN } from "./text-en.js?v=1838b64ad6";
import { SV } from "./text-sv.js?v=1838b64ad6";

export const LANGS = Object.freeze(["sv", "en"]);
export const DEFAULT_LANG = "en";

/** A valid stored choice wins, then the browser's languages, then English. */
export function pickLang(stored, browserLanguages = []) {
  if (LANGS.includes(stored)) return stored;
  for (const tag of browserLanguages ?? []) {
    const base = String(tag || "").toLowerCase().split("-")[0];
    if (LANGS.includes(base)) return base;
  }
  return DEFAULT_LANG;
}

export const UI = Object.freeze({ en: EN, sv: SV });
