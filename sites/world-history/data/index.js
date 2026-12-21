// All events, one module per decade. To add a year: add its events to the decade file (or create
// the next decade file and import it below), then update UPDATED and LAST_DATA_YEAR.
// See CONTRIBUTING.md. Pure data; validated by tests/unit.spec.mjs.
import * as d1900 from "./1900s.js?v=aa0b3af35e";
import * as d1910 from "./1910s.js?v=aa0b3af35e";
import * as d1920 from "./1920s.js?v=aa0b3af35e";
import * as d1930 from "./1930s.js?v=aa0b3af35e";
import * as d1940 from "./1940s.js?v=aa0b3af35e";
import * as d1950 from "./1950s.js?v=aa0b3af35e";
import * as d1960 from "./1960s.js?v=aa0b3af35e";
import * as d1970 from "./1970s.js?v=aa0b3af35e";
import * as d1980 from "./1980s.js?v=aa0b3af35e";
import * as d1990 from "./1990s.js?v=aa0b3af35e";
import * as d2000 from "./2000s.js?v=aa0b3af35e";
import * as d2010 from "./2010s.js?v=aa0b3af35e";
import * as d2020 from "./2020s.js?v=aa0b3af35e";

/** The date the data was last checked and extended. */
export const UPDATED = "2026-12-21";
/** The latest year that has events. A later year shows as "not yet added". */
export const LAST_DATA_YEAR = 2026;
export const FIRST_YEAR = 1900;

export const DECADE_FILES = Object.freeze([d1900, d1910, d1920, d1930, d1940, d1950, d1960, d1970, d1980, d1990, d2000, d2010, d2020]);

export const CATEGORIES = Object.freeze(["politics", "war", "science", "space", "health", "economy", "environment", "culture", "sweden"]);
export const REGIONS = Object.freeze(["world", "europe", "africa", "asia", "middle-east", "americas", "oceania"]);

/** Turns one data row into an event object. "wp"/"wpse" are the per-year reference pages. */
export function toEvent(row, decade) {
  const [id, date, cat, region, importance, src, svTitle, svText, enTitle, enText] = row;
  const [y, m, d] = String(date).split("-");
  const year = Number(y);
  const source = src === "wp" ? `wp${year}` : src === "wpse" ? `wpse${year}` : src;
  return Object.freeze({
    id,
    date,
    year,
    month: m ? Number(m) : null,
    day: d ? Number(d) : null,
    decade,
    cat,
    region,
    importance,
    src: source,
    sv: Object.freeze({ title: svTitle, text: svText }),
    en: Object.freeze({ title: enTitle, text: enText }),
  });
}

export const EVENTS = Object.freeze(DECADE_FILES.flatMap((file) => file.EVENTS.map((row) => toEvent(row, file.DECADE))).sort((a, b) => a.year - b.year || (a.month ?? 0) - (b.month ?? 0) || (a.day ?? 0) - (b.day ?? 0) || a.id.localeCompare(b.id)));
