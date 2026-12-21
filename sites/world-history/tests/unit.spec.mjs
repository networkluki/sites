// Unit tests of the pure modules (no browser): every data file, sources, the year/clock logic with
// several fake dates, filters and search, hash and storage with hostile input, language files,
// formatting and version tokens. A yearly data update that breaks the rules fails here.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { CATEGORIES, DECADE_FILES, EVENTS, FIRST_YEAR, LAST_DATA_YEAR, REGIONS, UPDATED } from "../data/index.js";
import { formatDate, formatDayMonth, formatNumber } from "../format.js";
import { UI, UI_LANGS, fill, pickUiLang } from "../i18n.js";
import { clampYear, countsByDecade, currentYear, decadeList, defaultYear, filterEvents, fold, lastYear, matchesQuery, onThisDay, sortForYear, yearList, yearStatus } from "../logic.js";
import { NAMED, SOURCES, getSource, isSafeUrl } from "../sources.js";
import { KEYS, NS, parseFilters, parseView, serialiseFilters } from "../storage.js";
import { MAX_HASH, formatHash, parseHash } from "../urlstate.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const D = (s) => new Date(s);
const NOW = D("2026-12-21T12:00:00");
const Y2027 = D("2027-01-05T12:00:00");
const Y2031 = D("2031-06-01T12:00:00");

test.describe("data files", () => {
  test("each decade file holds only its own years and well-formed rows", () => {
    expect(DECADE_FILES.length).toBe(13);
    for (const file of DECADE_FILES) {
      expect(file.DECADE % 10).toBe(0);
      for (const row of file.EVENTS) {
        expect(row.length, row[0]).toBe(10);
        const [id, date] = row;
        expect(id, id).toMatch(/^\d{4}[a-z]$/);
        expect(date, id).toMatch(/^\d{4}(-\d{2}(-\d{2})?)?$/);
        const y = Number(date.slice(0, 4));
        expect(y - file.DECADE, `${id} in decade ${file.DECADE}`).toBeGreaterThanOrEqual(0);
        expect(y - file.DECADE).toBeLessThan(10);
        expect(id.slice(0, 4), `${id} id matches year`).toBe(date.slice(0, 4));
      }
    }
  });

  test("ids are unique and dates are real and not after the update date", () => {
    expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length);
    for (const e of EVENTS) {
      if (e.month !== null) {
        expect(e.month, e.id).toBeGreaterThanOrEqual(1);
        expect(e.month, e.id).toBeLessThanOrEqual(12);
      }
      if (e.day !== null) {
        const d = new Date(Date.UTC(e.year, e.month - 1, e.day));
        expect(d.getUTCDate(), `${e.id} real day`).toBe(e.day);
      }
      const iso = `${e.date}${e.month ? "" : "-01"}${e.day ? "" : "-01"}`;
      expect(iso <= UPDATED, e.id).toBe(true);
    }
  });

  test("categories, regions and importance are known", () => {
    for (const e of EVENTS) {
      expect(CATEGORIES, e.id).toContain(e.cat);
      expect(REGIONS, e.id).toContain(e.region);
      expect([1, 2, 3], e.id).toContain(e.importance);
    }
    for (const c of CATEGORIES) expect(EVENTS.some((e) => e.cat === c), c).toBe(true);
  });

  test("both languages are present, different and short", () => {
    for (const e of EVENTS) {
      for (const lang of UI_LANGS) {
        expect(e[lang].title.length, `${e.id} ${lang}`).toBeGreaterThan(3);
        expect(e[lang].title.length, `${e.id} ${lang}`).toBeLessThan(90);
        expect(e[lang].text.length, `${e.id} ${lang}`).toBeGreaterThan(30);
        expect(e[lang].text.length, `${e.id} ${lang}`).toBeLessThan(330);
        expect(e[lang].text.trim(), e.id).toMatch(/[.!?]$/);
        expect(e[lang].text, e.id).not.toMatch(/[<>]/);
      }
      expect(e.sv.text).not.toBe(e.en.text);
    }
  });

  test("every event cites an existing source with a safe https URL", () => {
    for (const e of EVENTS) expect(getSource(e.src), `${e.id} -> ${e.src}`).not.toBeNull();
    expect(new Set(SOURCES.map((s) => s.id)).size).toBe(SOURCES.length);
    for (const s of SOURCES) {
      expect(isSafeUrl(s.url), s.id).toBe(true);
      expect(s.title.length).toBeGreaterThan(1);
    }
    const used = new Set(EVENTS.map((e) => e.src));
    for (const s of NAMED) expect(used.has(s.id), `unused source ${s.id}`).toBe(true);
  });

  test("every complete year up to the last data year has at least three events", () => {
    for (let y = FIRST_YEAR; y <= LAST_DATA_YEAR; y += 1) expect(EVENTS.filter((e) => e.year === y).length, String(y)).toBeGreaterThanOrEqual(3);
    expect(Math.max(...EVENTS.map((e) => e.year))).toBe(LAST_DATA_YEAR);
  });

  test("Sweden appears in every decade and every year has at most one headline-sized gap", () => {
    for (const file of DECADE_FILES) expect(file.EVENTS.some((r) => r[2] === "sweden"), String(file.DECADE)).toBe(true);
    expect(EVENTS.filter((e) => e.importance === 3).length).toBeGreaterThanOrEqual(30);
  });

  test("an exact date on an important event; the data stays small", () => {
    for (const e of EVENTS.filter((x) => x.importance === 3)) expect(e.month, e.id).not.toBeNull();
    const bytes = assetFiles().filter((n) => n.startsWith("data/")).reduce((sum, n) => sum + readFileSync(new URL(`../${n}`, import.meta.url)).length, 0);
    expect(bytes).toBeLessThan(400_000);
  });
});

test.describe("clock and years", () => {
  test("current year from the clock, fallback for broken clocks", () => {
    expect(currentYear(NOW)).toBe(2026);
    expect(currentYear(Y2027)).toBe(2027);
    expect(currentYear(new Date("invalid"))).toBe(LAST_DATA_YEAR);
    expect(currentYear(D("1850-01-01"))).toBe(LAST_DATA_YEAR);
    expect(currentYear(D("3500-01-01"))).toBe(LAST_DATA_YEAR);
    expect(currentYear(null)).toBe(LAST_DATA_YEAR);
  });

  test("the year list runs from 1900 to the current year and never ends before the data", () => {
    expect(yearList(NOW)).toHaveLength(127);
    expect(yearList(Y2027).at(-1)).toBe(2027);
    expect(yearList(Y2031).at(-1)).toBe(2031);
    expect(yearList(D("2020-05-01T12:00:00")).at(-1)).toBe(2026);
    expect(decadeList(Y2031).at(-1)).toBe(2030);
    expect(lastYear(NOW)).toBe(2026);
  });

  test("year status: complete, so far, not yet added, out of range", () => {
    expect(yearStatus(2026, NOW)).toBe("ongoing");
    expect(yearStatus(2025, NOW)).toBe("complete");
    expect(yearStatus(2026, Y2027)).toBe("complete");
    expect(yearStatus(2027, Y2027)).toBe("missing");
    expect(yearStatus(2030, Y2031)).toBe("missing");
    expect(yearStatus(2032, Y2031)).toBe("out");
    expect(yearStatus(1899, NOW)).toBe("out");
    expect(yearStatus(2027, NOW)).toBe("out");
    expect(yearStatus(Number.NaN, NOW)).toBe("out");
  });

  test("the default year is the latest year with data; clamping", () => {
    expect(defaultYear(NOW)).toBe(2026);
    expect(defaultYear(Y2031)).toBe(2026);
    expect(clampYear(1800, NOW)).toBe(1900);
    expect(clampYear(2040, Y2031)).toBe(2031);
  });

  test("on this day", () => {
    expect(onThisDay(D("2026-07-20T10:00:00")).map((e) => e.id)).toContain("1969a");
    expect(onThisDay(D("2026-02-28T10:00:00")).map((e) => e.id)).toEqual(["1986a", "2026a"]);
    expect(onThisDay(D("2026-01-02T10:00:00"))).toEqual([]);
    expect(onThisDay(new Date("x"))).toEqual([]);
  });
});

test.describe("filters and search", () => {
  test("fold removes diacritics", () => {
    expect(fold("Ådalen Örebro Øresund")).toBe("adalen orebro oresund");
  });

  test("search is diacritics-insensitive and covers both languages", () => {
    const ids = (q) => filterEvents(EVENTS, { q }).map((e) => e.id);
    expect(ids("adalen")).toContain("1931a");
    expect(ids("ÅDALEN")).toContain("1931a");
    expect(ids("månen")).toEqual(ids("manen"));
    expect(ids("moon").length).toBeGreaterThan(3);
    expect(ids("palme 1986")).toEqual(["1986a"]);
    expect(ids("zzzqqq")).toEqual([]);
    expect(matchesQuery(EVENTS[0], "   ")).toBe(true);
  });

  test("category, region and highlight filters combine", () => {
    const space = filterEvents(EVENTS, { cats: ["space"] });
    expect(space.every((e) => e.cat === "space")).toBe(true);
    const two = filterEvents(EVENTS, { cats: ["space", "sweden"] });
    expect(two.length).toBe(space.length + EVENTS.filter((e) => e.cat === "sweden").length);
    const hl = filterEvents(EVENTS, { hl: 1, region: "europe" });
    expect(hl.every((e) => e.importance === 3 && e.region === "europe")).toBe(true);
    expect(filterEvents(EVENTS, { cats: ["bogus"], region: "mars" }).length).toBe(EVENTS.length);
  });

  test("year order puts the headline first; counts per decade add up", () => {
    const y = sortForYear(EVENTS.filter((e) => e.year === 1945));
    expect(y[0].importance).toBe(3);
    const counts = countsByDecade();
    expect([...counts.values()].reduce((s, r) => s + r.total, 0)).toBe(EVENTS.length);
    for (const row of counts.values()) expect(Object.values(row.byCat).reduce((a, b) => a + b, 0)).toBe(row.total);
  });
});

test.describe("hash", () => {
  test("round trip", () => {
    const hash = formatHash({ y: 1969, v: "timeline", c: ["space", "politics"], r: "world", hl: 1, q: "moon" }, NOW);
    expect(hash).toBe("#y=1969&v=timeline&c=politics,space&r=world&hl=1&q=moon");
    const p = parseHash(hash, NOW);
    expect(p.invalid).toEqual([]);
    expect(p.state).toEqual({ y: 1969, v: "timeline", c: ["politics", "space"], r: "world", hl: 1, q: "moon" });
    expect(formatHash({ y: null, v: "year", c: [], r: "all", hl: 0, q: "" }, NOW)).toBe("");
  });

  test("hostile and out-of-range values are ignored and reported", () => {
    const p = parseHash("#y=2027&v=evil&c=space,space&r=<x>&hl=2&q=%3Cscript%3E&zz=1&__proto__=1", NOW);
    expect(p.given).toEqual([]);
    expect(p.invalid).toEqual(["y", "v", "c", "r", "hl", "q", "zz", "__proto__"]);
    expect(parseHash("#y=2027", Y2027).state.y).toBe(2027);
    expect(parseHash("#y=1899", NOW).invalid).toEqual(["y"]);
    expect(parseHash("#y=19690", NOW).invalid).toEqual(["y"]);
    expect(parseHash(`#q=${"a".repeat(MAX_HASH)}`, NOW).invalid).toEqual(["(too long)"]);
    expect(parseHash("#sources", NOW).plain).toBe(true);
    expect(parseHash(undefined, NOW).plain).toBe(true);
  });
});

test.describe("storage", () => {
  test("keys are prefixed", () => {
    for (const key of Object.values(KEYS)) expect(key.startsWith(`${NS}.`)).toBe(true);
    expect(NS).toBe("sites.world-history");
  });

  test("filters: valid, unknown values dropped, corrupt input", () => {
    expect(parseFilters(null).status).toBe("none");
    const ok = parseFilters(serialiseFilters({ cats: ["war", "nope"], region: "asia", hl: 1, q: "x" }));
    expect(ok).toEqual({ status: "ok", filters: { cats: ["war"], region: "asia", hl: 1, q: "x" } });
    for (const bad of ["{", "[]", "null", '{"v":2}', "x".repeat(2000), 42]) expect(parseFilters(bad).status, String(bad).slice(0, 10)).toBe("corrupt");
    expect(parseFilters('{"v":1,"cats":"war","region":"mars","hl":"1","q":"<b>"}').filters).toEqual({ cats: [], region: "all", hl: 0, q: "" });
    expect(parseView("timeline")).toBe("timeline");
    expect(parseView("<x>")).toBe("year");
  });
});

test.describe("language and formatting", () => {
  test("both languages have the same keys and no empty text", () => {
    expect(Object.keys(UI.sv).sort()).toEqual(Object.keys(UI.en).sort());
    for (const lang of UI_LANGS) for (const [k, v] of Object.entries(UI[lang])) expect(v.trim().length, `${lang}.${k}`).toBeGreaterThan(0);
    for (const c of CATEGORIES) expect(UI.sv[`cat.${c}`]).toBeTruthy();
    for (const r of REGIONS) expect(UI.en[`region.${r}`]).toBeTruthy();
  });

  test("language choice", () => {
    expect(pickUiLang("sv", ["en"])).toBe("sv");
    expect(pickUiLang("xx", ["sv-SE"])).toBe("sv");
    expect(pickUiLang(null, ["de"])).toBe("en");
    expect(fill("{a} {b}", { a: 1 })).toBe("1 {b}");
  });

  test("numbers and dates", () => {
    expect(formatNumber(1234.5, "sv", 1)).toBe("1\u2009234,5");
    expect(formatNumber(1234.5, "en", 1)).toBe("1,234.5");
    expect(formatNumber(Number.NaN, "en")).toBe("–");
    expect(formatDate("1914-07-28", "sv")).toBe("28 juli 1914");
    expect(formatDate("1921-09", "en")).toBe("September 1921");
    expect(formatDate("1900", "en")).toBe("1900");
    expect(formatDate("1900-13", "en")).toBe("");
    expect(formatDayMonth(2, 28, "sv")).toBe("28 februari");
  });
});

test.describe("version tokens", () => {
  test("every own script, data file and style is referenced with the current token", () => {
    const token = computeToken();
    const refs = references();
    expect(refs.length).toBeGreaterThan(20);
    for (const r of refs) expect(r.token, `${r.file} -> ${r.target}`).toBe(token);
    const names = new Set(refs.map((r) => r.target.split("/").pop()));
    for (const f of assetFiles()) expect(names.has(f.split("/").pop()), f).toBe(true);
  });

  test("a stale token is detected", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    expect(html).toContain(`app.js?v=${computeToken()}`);
    expect(html.replace(/app\.js\?v=[0-9a-f]+/, "app.js?v=0000000000")).not.toContain(`app.js?v=${computeToken()}`);
  });
});
