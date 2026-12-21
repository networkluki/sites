// Pure logic: the year list from the visitor's clock, year status, filters, search, counts and
// "on this day". No DOM. Everything that depends on the date takes it as an argument.
import { CATEGORIES, EVENTS, FIRST_YEAR, LAST_DATA_YEAR, REGIONS } from "./data/index.js?v=aa0b3af35e";

export const MAX_QUERY = 60;
/** Years after this are never shown, whatever the clock says (guards against a broken clock). */
export const MAX_YEAR = 2999;

const YEARS_WITH_DATA = new Set(EVENTS.map((e) => e.year));
export const hasData = (year) => YEARS_WITH_DATA.has(year);

/** The visitor's current year, or the last data year if the clock is unusable. */
export function currentYear(now) {
  const y = now instanceof Date ? now.getFullYear() : NaN;
  if (!Number.isInteger(y) || y < FIRST_YEAR || y > MAX_YEAR) return LAST_DATA_YEAR;
  return y;
}

/** The last year in the list: the current year, but never before the last year with data. */
export const lastYear = (now) => Math.max(currentYear(now), LAST_DATA_YEAR);

export function yearList(now) {
  const out = [];
  for (let y = FIRST_YEAR; y <= lastYear(now); y += 1) out.push(y);
  return out;
}

export const decadeOf = (year) => Math.floor(year / 10) * 10;

export function decadeList(now) {
  const out = [];
  for (let d = decadeOf(FIRST_YEAR); d <= decadeOf(lastYear(now)); d += 10) out.push(d);
  return out;
}

/**
 * "complete": a past year with events; "ongoing": the current year, which has events ("so far");
 * "missing": no events added yet ("not yet added"); "out": outside the list.
 */
export function yearStatus(year, now) {
  if (!Number.isInteger(year) || year < FIRST_YEAR || year > lastYear(now)) return "out";
  if (!hasData(year)) return "missing";
  return year === currentYear(now) ? "ongoing" : "complete";
}

/** The latest year that has events (the default view). */
export function defaultYear(now) {
  const last = lastYear(now);
  for (let y = last; y >= FIRST_YEAR; y -= 1) if (hasData(y)) return y;
  return LAST_DATA_YEAR;
}

export const clampYear = (year, now) => Math.min(Math.max(year, FIRST_YEAR), lastYear(now));

/** Lower case without diacritics, for search. "Ådalen" → "adalen". */
export function fold(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ø/gi, "o")
    .replace(/æ/gi, "ae")
    .replace(/ß/g, "ss")
    .toLowerCase();
}

const SEARCH_TEXT = new Map(EVENTS.map((e) => [e.id, fold([e.sv.title, e.sv.text, e.en.title, e.en.text, e.year].join(" "))]));

/** Every word of the query must occur in the event's text (Swedish or English). */
export function matchesQuery(event, query) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = SEARCH_TEXT.get(event.id) ?? fold([event.sv?.title, event.sv?.text, event.en?.title, event.en?.text, event.year].join(" "));
  return words.every((w) => text.includes(w));
}

/** filters: { cats: string[] (empty = all), region: "all" | region, hl: 0 | 1, q: string } */
export function filterEvents(events, filters = {}) {
  const cats = Array.isArray(filters.cats) ? filters.cats.filter((c) => CATEGORIES.includes(c)) : [];
  const region = REGIONS.includes(filters.region) ? filters.region : "all";
  return events.filter((e) => (!cats.length || cats.includes(e.cat)) && (region === "all" || e.region === region) && (!filters.hl || e.importance === 3) && matchesQuery(e, filters.q ?? ""));
}

export const eventsOfYear = (year, events = EVENTS) => events.filter((e) => e.year === year);

/** Year view order: most important first, then by date. */
export function sortForYear(events) {
  return [...events].sort((a, b) => b.importance - a.importance || (a.month ?? 13) - (b.month ?? 13) || (a.day ?? 32) - (b.day ?? 32) || a.id.localeCompare(b.id));
}

/** Events per decade and category: Map(decade → { total, byCat: {cat: n} }). */
export function countsByDecade(events = EVENTS) {
  const out = new Map();
  for (const e of events) {
    const row = out.get(e.decade) ?? { total: 0, byCat: Object.fromEntries(CATEGORIES.map((c) => [c, 0])) };
    row.total += 1;
    row.byCat[e.cat] += 1;
    out.set(e.decade, row);
  }
  return out;
}

/** Events that happened on this month and day in an earlier year. */
export function onThisDay(now, events = EVENTS) {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) return [];
  const m = now.getMonth() + 1;
  const d = now.getDate();
  return events.filter((e) => e.month === m && e.day === d && e.year <= currentYear(now)).sort((a, b) => a.year - b.year);
}
