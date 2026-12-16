// All visible text in English and Swedish. Every key exists in both languages with the
// same type (checked by the unit tests). Numbers are formatted by format.js and passed in.
import { EN } from "./text-en.js";
import { SV } from "./text-sv.js";

export const LANGS = ["sv", "en"];
export const DEFAULT_LANG = "en";

/** Pick the language: a valid stored choice wins, then the browser languages, then English. */
export function pickLang(stored, browserLanguages = []) {
  if (LANGS.includes(stored)) return stored;
  for (const tag of browserLanguages ?? []) {
    const base = String(tag || "").toLowerCase().split("-")[0];
    if (LANGS.includes(base)) return base;
  }
  return DEFAULT_LANG;
}

export const UI = { en: EN, sv: SV };
