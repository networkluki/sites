// Filtering, searching, sorting and counting the timeline. Pure: no DOM, no storage.
import { CATEGORIES, ENTRIES, METHODS } from "./entries.js?v=1f8c5b05c1";
import { getSource } from "./sources.js?v=1f8c5b05c1";

export const MAX_QUERY = 80;
export const FIRST_DECADE = 1990;
export const DECADES = Object.freeze([1990, 2000, 2010, 2020]);

/** Lower case, accents removed, whitespace collapsed: "Gliese Ö" → "gliese o". */
export function fold(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export const yearOf = (entry) => Number(entry.date.slice(0, 4));
export const decadeOf = (entry) => Math.floor(yearOf(entry) / 10) * 10;

// Everything an entry can be found by, in both languages: titles, texts, mission, source labels.
const HAYSTACK = new Map(
  ENTRIES.map((entry) => [
    entry.id,
    fold([entry.en.title, entry.en.text, entry.sv.title, entry.sv.text, entry.mission, entry.date, ...entry.src.map((id) => getSource(id)?.short ?? "")].join(" ")),
  ]),
);

/** Does the entry contain every word of the query (folded)? An empty query matches everything. */
export function matchesQuery(entry, query) {
  const words = fold(query).slice(0, MAX_QUERY).split(" ").filter(Boolean);
  const hay = HAYSTACK.get(entry.id) ?? "";
  return words.every((word) => hay.includes(word));
}

/**
 * The visible entries for a filter state { cat, m, d, q, sort, hl }. cat/m are "all" or a known key,
 * d is 0 (all) or a decade, sort is "asc" or "desc", hl is 0 or 1.
 */
export function filterEntries(state, entries = ENTRIES) {
  const list = entries.filter(
    (entry) =>
      (state.cat === "all" || entry.cats.includes(state.cat)) &&
      (state.m === "all" || entry.method === state.m) &&
      (!state.d || decadeOf(entry) === state.d) &&
      (!state.hl || entry.highlight) &&
      matchesQuery(entry, state.q),
  );
  return sortEntries(list, state.sort);
}

/** Stable sort by date; within one date the curated order is kept (reversed for "desc"). */
export function sortEntries(list, sort = "asc") {
  const indexed = list.map((entry, i) => [entry, i]);
  indexed.sort((a, b) => (a[0].date < b[0].date ? -1 : a[0].date > b[0].date ? 1 : a[1] - b[1]));
  const sorted = indexed.map(([entry]) => entry);
  return sort === "desc" ? sorted.reverse() : sorted;
}

/** Entries per year and category (an entry counts once, under its first category). */
export function countsByYear(entries = ENTRIES) {
  const first = Math.min(...entries.map(yearOf));
  const last = Math.max(...entries.map(yearOf));
  const years = [];
  for (let year = first; year <= last; year++) {
    const counts = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
    for (const entry of entries) if (yearOf(entry) === year) counts[entry.cats[0]]++;
    years.push({ year, counts, total: Object.values(counts).reduce((a, b) => a + b, 0) });
  }
  return years;
}

/** Ids of entries that used a method, oldest first. */
export const entriesByMethod = (method) => sortEntries(ENTRIES.filter((e) => e.method === method)).map((e) => e.id);

export const isMethod = (m) => METHODS.includes(m);
