// The language of the page: which one is used, and the words of it as nested objects. Pure.
import { LISTS, ROWS } from "./text.js?v=7b76a23bcf";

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
function words(column, lists) {
  const out = { ...lists };
  for (const row of ROWS) {
    const path = row[0].split(".");
    let at = out;
    for (const key of path.slice(0, -1)) at = at[key] ??= {};
    at[path.at(-1)] = row[column];
  }
  return out;
}
export const UI = Object.freeze({ en: words(1, LISTS.en), sv: words(2, LISTS.sv) });
