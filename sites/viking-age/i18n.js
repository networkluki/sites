// Language choice. The words of the interface live in text-en.js and text-sv.js, with the same keys
// and shape in both (checked by the unit tests).
import { EN } from "./text-en.js?v=655997b2db";
import { SV } from "./text-sv.js?v=655997b2db";

export const UI_LANGS = Object.freeze(["sv", "en"]);
/** A valid stored choice wins, then the browser's languages, then English. */
export function pickUiLang(stored, browserLanguages = []) {
  if (UI_LANGS.includes(stored)) return stored;
  for (const tag of browserLanguages ?? []) {
    const base = String(tag || "").toLowerCase().split("-")[0];
    if (UI_LANGS.includes(base)) return base;
  }
  return "en";
}
export const UI = Object.freeze({ en: EN, sv: SV });
