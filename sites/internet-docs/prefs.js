// Stored preferences: language and colour theme. Storage can be missing, blocked or hold
// anything at all, so every read is guarded and only known values are accepted.

export const LANG_KEY = "sites.internet-docs.lang";
export const THEME_KEY = "sites.internet-docs.theme";

export const LANGS = ["sv", "en"];
export const FALLBACK_LANG = "en";
export const THEMES = ["light", "dark"];

/** Reads a string from storage; returns null if storage is unavailable or throws. */
export function readStored(storage, key) {
  try {
    const value = storage?.getItem(key);
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}

/** Writes a string to storage; returns false if that is not possible. */
export function writeStored(storage, key, value) {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/**
 * Picks the language: a valid stored choice wins; otherwise the first browser language
 * we support (so a reader who prefers Swedish gets Swedish); otherwise English.
 */
export function pickLang(stored, browserLanguages) {
  if (LANGS.includes(stored)) return stored;
  const list = Array.isArray(browserLanguages) ? browserLanguages : [];
  for (const tag of list) {
    const base = String(tag ?? "").trim().toLowerCase().split(/[-_]/)[0];
    if (LANGS.includes(base)) return base;
  }
  return FALLBACK_LANG;
}

/** A stored theme, or null when the page should follow the system setting. */
export function pickTheme(stored) {
  return THEMES.includes(stored) ? stored : null;
}

/** The theme in effect: the stored choice, else the system preference. */
export function effectiveTheme(stored, systemPrefersDark) {
  return pickTheme(stored) ?? (systemPrefersDark ? "dark" : "light");
}
