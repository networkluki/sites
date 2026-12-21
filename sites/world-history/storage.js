// What the page keeps in this browser (language, view and filters) and how it is read back.
// Pure: the localStorage calls live in app.js, wrapped in try/catch. Stored data is untrusted.
import { CATEGORIES, REGIONS } from "./data/index.js?v=aa0b3af35e";
import { MAX_QUERY } from "./logic.js?v=aa0b3af35e";

export const NS = "sites.world-history";
export const KEYS = Object.freeze({
  lang: `${NS}.lang`,
  view: `${NS}.view`,
  filters: `${NS}.filters`,
  backup: `${NS}.filters.backup`,
});
export const MAX_STORED = 1000;

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
export const DEFAULT_FILTERS = Object.freeze({ cats: [], region: "all", hl: 0, q: "" });

/** { status: "none" | "ok" | "corrupt", filters }. Unknown values are dropped; a wrong shape is corrupt. */
export function parseFilters(raw) {
  if (raw === null || raw === undefined) return { status: "none", filters: { ...DEFAULT_FILTERS, cats: [] } };
  if (typeof raw !== "string" || raw.length > MAX_STORED) return { status: "corrupt", filters: { ...DEFAULT_FILTERS, cats: [] } };
  try {
    const v = JSON.parse(raw);
    if (isPlainObject(v) && v.v === 1) {
      const cats = Array.isArray(v.cats) ? CATEGORIES.filter((c) => v.cats.includes(c)) : [];
      const region = REGIONS.includes(v.region) ? v.region : "all";
      const hl = v.hl === 1 ? 1 : 0;
      const q = typeof v.q === "string" && v.q.length <= MAX_QUERY && !/[\u0000-\u001f\u007f<>]/.test(v.q) ? v.q : "";
      return { status: "ok", filters: { cats, region, hl, q } };
    }
  } catch {
    // Not JSON: corrupt.
  }
  return { status: "corrupt", filters: { ...DEFAULT_FILTERS, cats: [] } };
}

export function serialiseFilters(filters) {
  const clean = parseFilters(JSON.stringify({ v: 1, ...(filters ?? {}) })).filters;
  return JSON.stringify({ v: 1, ...clean });
}

export const parseView = (raw) => (raw === "year" || raw === "timeline" ? raw : "year");
