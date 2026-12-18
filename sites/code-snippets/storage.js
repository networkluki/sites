// What the page keeps in this browser, and how it is read back. Pure: the localStorage calls live
// in app.js, wrapped in try/catch. Stored data is untrusted and validated here.
import { LANGUAGE_IDS } from "./languages.js?v=a3bd692390";
import { TOPIC_IDS } from "./topics.js?v=a3bd692390";

export const NS = "sites.code-snippets";
export const KEYS = Object.freeze({
  uiLang: `${NS}.lang`,
  wrap: `${NS}.wrap`,
  favourites: `${NS}.favourites`,
  backup: (stamp) => `${NS}.favourites.backup-${stamp}`,
});
export const MAX_FAVOURITES = TOPIC_IDS.length * LANGUAGE_IDS.length;

/** True for a snippet id such as "strings/python" (a known topic and a known language). */
export function isSnippetId(id) {
  if (typeof id !== "string") return false;
  const [topic, lang, extra] = id.split("/");
  return extra === undefined && TOPIC_IDS.includes(topic) && LANGUAGE_IDS.includes(lang);
}

/**
 * Reads the stored favourites: { status: "none" | "ok" | "corrupt", ids }. Unknown ids (for
 * example from an older version of the page) are dropped quietly; anything that is not the
 * expected shape is "corrupt".
 */
export function parseFavourites(raw) {
  if (raw === null || raw === undefined) return { status: "none", ids: [] };
  try {
    const value = JSON.parse(raw);
    if (value && typeof value === "object" && !Array.isArray(value) && value.v === 1 && Array.isArray(value.ids) && value.ids.length <= MAX_FAVOURITES * 2) {
      const ids = [...new Set(value.ids.filter(isSnippetId))];
      return { status: "ok", ids };
    }
  } catch {
    // Not JSON: reported as corrupt below.
  }
  return { status: "corrupt", ids: [] };
}

export function serialiseFavourites(ids) {
  return JSON.stringify({ v: 1, ids: [...new Set(ids.filter(isSnippetId))] });
}

/** Adds or removes an id; returns the new list (the input is not changed). */
export function toggleFavourite(ids, id) {
  if (!isSnippetId(id)) return [...ids];
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}
