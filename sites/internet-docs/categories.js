// Categories, in sidebar order, and the allowlisted ?cat= values.
// Keys are ASCII; the original page used "cybersäkerhet" and "it-säkerhet", which are
// accepted as aliases so old links keep working.

export const ALL = "all";

export const CATEGORIES = [
  { key: "grunderna", icon: "🌐" },
  { key: "isp", icon: "🏢" },
  { key: "natverktyper", icon: "🔗" },
  { key: "p2p", icon: "🔄" },
  { key: "steam", icon: "🎮" },
  { key: "referens", icon: "📖" },
  { key: "cybersakerhet", icon: "🔒" },
  { key: "it-sakerhet", icon: "🛡️" },
];

export const ALL_ICON = "📄";

const KEYS = new Set(CATEGORIES.map((c) => c.key));

const ALIASES = new Map([
  ["alla", ALL],
  ["all", ALL],
  ["cybersäkerhet", "cybersakerhet"],
  ["it-säkerhet", "it-sakerhet"],
]);

const MAX_LENGTH = 40;

export function isCategory(key) {
  return typeof key === "string" && KEYS.has(key);
}

/** Maps a raw ?cat= value to a category key or ALL. Unknown or odd values fall back to ALL. */
export function normaliseCat(raw) {
  if (typeof raw !== "string") return ALL;
  const value = raw.trim().normalize("NFC").toLowerCase();
  if (!value || value.length > MAX_LENGTH) return ALL;
  if (ALIASES.has(value)) return ALIASES.get(value);
  return KEYS.has(value) ? value : ALL;
}

/** Reads the category from a location.search string such as "?cat=steam". */
export function parseCat(search) {
  let params;
  try {
    params = new URLSearchParams(typeof search === "string" ? search : "");
  } catch {
    return ALL;
  }
  return normaliseCat(params.get("cat"));
}

/** Returns the URL (as a string) with ?cat= set for a category, or removed for ALL. */
export function urlWithCat(href, cat) {
  const url = new URL(href);
  if (isCategory(cat)) url.searchParams.set("cat", cat);
  else url.searchParams.delete("cat");
  return url.toString();
}
