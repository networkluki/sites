// Language choice. All interface words live in text-*.js; species, facts, quiz and glossary carry both
// languages themselves. Every key exists in both languages (checked by the unit tests).
import { EN } from "./text-en.js?v=79f08a5021";
import { SV } from "./text-sv.js?v=79f08a5021";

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
