// Unit tests for the pure modules of "Sweden's forests". They run in Node without a browser:
// formatting in both languages, the facts and county tables, text parity between Swedish
// and English, deep links, the map data and its validator, and the news items.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { NBSP, dateText, groupDigits, hectares, isIsoDate, large, millions, num, percent } from "../format.js";
import {
  BEETLE_YEARS, BOUNDS, COUNTIES, COUNTY_BY_CODE, COUNTY_CODES, COUNTY_SOURCE, FACTS, FACT_BY_ID, HEADLINE_FACTS, HISTORY, KINDS, METRICS, METRIC_IDS,
  SCB_TOTALS, SOURCES, SOURCE_BY_ID, SPECIES, SPECIES_IDS, SPECIES_SOURCES, ZONES, ZONE_SOURCES, classOf, countyStats,
} from "../facts.js";
import { factValue, factWhen } from "../factformat.js";
import { SECTION_IDS, countyHash, parseHash, speciesHash } from "../deeplink.js";
import { SWEDEN_BBOX, centre, inSweden, linePath, northToSouth, parseMapData, project, ringsPath, validRing, viewBoxFor } from "../geo.js";
import { ZONE_LABELS, ZONE_LINES } from "../zones.js";
import { NEWS, NEWSROOMS, NEWS_UPDATED } from "../news.js";
import { DEFAULT_LANG, LANGS, UI, pickLang } from "../i18n.js";

const S = NBSP;
const DIR = new URL("../", import.meta.url);
const MAP_JSON = JSON.parse(readFileSync(new URL("sweden-counties.json", DIR), "utf8"));
const HTML = readFileSync(new URL("index.html", DIR), "utf8");
const APP = readFileSync(new URL("app.js", DIR), "utf8");
const clone = (x) => JSON.parse(JSON.stringify(x));

test.describe("format", () => {
  test("numbers use each language's separators", () => {
    expect(num(1613000, "sv")).toBe(`1${S}613${S}000`);
    expect(num(1613000, "en")).toBe("1,613,000");
    expect(num(2373, "sv")).toBe(`2${S}373`);
    expect(num(88.6, "sv", { decimals: 1 })).toBe("88,6");
    expect(num(88.6, "en", { decimals: 1 })).toBe("88.6");
    expect(num(70, "en", { decimals: 1 })).toBe("70");
    expect(num(70, "en", { decimals: 1, keepZeros: true })).toBe("70.0");
    expect(num(-1234, "sv")).toBe(`−1${S}234`);
    expect(num(-0.01, "en")).toBe("0");
    expect(num(NaN, "en")).toBe("–");
    expect(num("12", "en")).toBe("–");
    expect(groupDigits("1234567", ".")).toBe("1.234.567");
  });

  test("percent has a space before % in Swedish only", () => {
    expect(percent(69, "sv")).toBe(`69${S}%`);
    expect(percent(69, "en")).toBe("69%");
    expect(percent(6.2, "sv", 1)).toBe(`6,2${S}%`);
    expect(percent(71, "en", 1, true)).toBe("71.0%");
  });

  test("large numbers use miljon/miljard in Swedish and million/billion in English", () => {
    expect(large(3.6e9, "en")).toBe(`3.6${S}billion`);
    expect(large(3.6e9, "sv")).toBe(`3,6${S}miljarder`);
    expect(large(1e9, "sv")).toBe(`1${S}miljard`);
    expect(large(27.9e6, "sv")).toBe(`27,9${S}miljoner`);
    expect(large(1e6, "sv")).toBe(`1${S}miljon`);
    expect(large(185e9, "en", 0)).toBe(`185${S}billion`);
    expect(large(13800, "en")).toBe("13,800");
    // Swedish "biljon" is 10^12, never a translation of "billion".
    for (const v of [1e9, 3.6e9, 185e9]) expect(large(v, "sv")).not.toMatch(/biljon|billion/);
    expect(millions(0.3e6, "sv")).toBe(`0,3${S}miljoner`);
    expect(millions(87e6, "en", 1, true)).toBe(`87.0${S}million`);
    expect(hectares(27.9e6, "en")).toBe(`27.9${S}million${S}ha`);
    expect(hectares(13800, "sv")).toBe(`13${S}800${S}ha`);
  });

  test("dates are validated and written out in each language", () => {
    expect(dateText("2026-12-16", "en")).toBe("16 December 2026");
    expect(dateText("2026-12-16", "sv")).toBe("16 december 2026");
    expect(dateText("2026-05-27", "sv")).toBe("27 maj 2026");
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2026-2-3")).toBe(false);
    expect(isIsoDate(20261216)).toBe(false);
    expect(dateText("<b>2026</b>", "en")).toBe("–");
  });
});

test.describe("facts table", () => {
  test("every fact has value, unit, year, an https source and a kind", () => {
    const ids = new Set();
    for (const f of FACTS) {
      expect(ids.has(f.id), `duplicate ${f.id}`).toBe(false);
      ids.add(f.id);
      if (typeof f.value === "object") {
        expect(Number.isFinite(f.value.min) && Number.isFinite(f.value.max) && f.value.min < f.value.max, f.id).toBe(true);
      } else {
        expect(Number.isFinite(f.value) && f.value > 0, f.id).toBe(true);
      }
      expect(Number.isInteger(f.year) && f.year >= 1900 && f.year <= 2026, `${f.id} year`).toBe(true);
      expect(KINDS).toContain(f.kind);
      if (f.bound) expect(BOUNDS).toContain(f.bound);
      const source = SOURCE_BY_ID.get(f.source);
      expect(source, `${f.id} source ${f.source}`).toBeTruthy();
      expect(source.url).toMatch(/^https:\/\/[^\s]+$/);
      for (const lang of LANGS) {
        expect(typeof UI[lang].facts[f.id], `${lang} label ${f.id}`).toBe("string");
        expect(typeof UI[lang].units[f.unit], `${lang} unit ${f.unit}`).toBe("function");
        const text = factValue(f, lang);
        expect(text).not.toMatch(/undefined|NaN|–$/);
      }
    }
    for (const id of HEADLINE_FACTS) expect(FACT_BY_ID.has(id)).toBe(true);
  });

  test("sources are unique, https and used by something on the page", () => {
    const ids = SOURCES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const used = new Set([
      ...FACTS.map((f) => f.source),
      ...HISTORY.flatMap((h) => h.sources),
      ...SPECIES_SOURCES,
      ...ZONE_SOURCES,
      COUNTY_SOURCE,
      ...BEETLE_YEARS.map((r) => r.source).filter(Boolean),
      ...[...HTML.matchAll(/data-sources="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/)),
      ...[...APP.matchAll(/"([a-z0-9-]+)"/g)].map((m) => m[1]),
    ]);
    for (const s of SOURCES) {
      expect(s.url, s.id).toMatch(/^https:\/\//);
      expect(s.publisher.length).toBeGreaterThan(1);
      expect(used.has(s.id), `source ${s.id} is never used`).toBe(true);
    }
    for (const m of HTML.matchAll(/data-sources="([^"]+)"/g)) for (const id of m[1].split(/\s+/)) expect(SOURCE_BY_ID.has(id), id).toBe(true);
  });

  test("values format as expected in both languages", () => {
    expect(factValue(FACT_BY_ID.get("standingVolume"), "en")).toBe(`more than 3.6${S}billion m³sk`);
    expect(factValue(FACT_BY_ID.get("standingVolume"), "sv")).toBe(`över 3,6${S}miljarder m³sk`);
    expect(factValue(FACT_BY_ID.get("beetle2018"), "en")).toBe(`3–4${S}million m³sk`);
    expect(factValue(FACT_BY_ID.get("beetle2018"), "sv")).toBe(`3–4${S}miljoner m³sk`);
    expect(factValue(FACT_BY_ID.get("felling2025"), "sv")).toBe(`87,0${S}miljoner m³sk`);
    expect(factValue(FACT_BY_ID.get("privateOwners"), "sv")).toBe(`307${S}665 personer`);
    expect(factValue(FACT_BY_ID.get("exports2024"), "en")).toBe(`about SEK 185${S}billion`);
    expect(factValue(FACT_BY_ID.get("browsingTarget"), "sv")).toBe(`högst 5${S}% av de unga tallarna`);
    expect(factWhen(FACT_BY_ID.get("harvestNfi"))).toBe("2020/21–2024/25");
    expect(factWhen(FACT_BY_ID.get("growth"))).toBe("2026");
  });

  test("calculated remainders add up to 100 per cent", () => {
    const species = ["speciesPine", "speciesSpruce", "speciesBirch", "speciesAspen", "speciesAlder", "speciesOak", "speciesBeech", "speciesOther"];
    expect(species.reduce((s, id) => s + FACT_BY_ID.get(id).value, 0)).toBeCloseTo(100, 6);
    const owners = ["ownIndividuals", "ownCompanies", "ownPublic", "ownOtherPrivate"];
    expect(owners.reduce((s, id) => s + FACT_BY_ID.get(id).value, 0)).toBe(100);
    // 27.9 / 40.7 million ha rounds to 69 %.
    expect(Math.round((FACT_BY_ID.get("forestLand").value / FACT_BY_ID.get("landArea").value) * 100)).toBe(FACT_BY_ID.get("forestShare").value);
  });

  test("the bark beetle series covers consecutive years and marks the gap", () => {
    const years = BEETLE_YEARS.map((r) => r.year);
    years.forEach((y, i) => i && expect(y).toBe(years[i - 1] + 1));
    for (const row of BEETLE_YEARS) {
      if (row.fact) expect(FACT_BY_ID.get(row.fact).year).toBe(row.year);
      else expect(SOURCE_BY_ID.has(row.source)).toBe(true);
    }
    expect(BEETLE_YEARS.at(-1)).toEqual({ year: 2025, fact: null, source: "sks-damage-2025" });
  });
});

test.describe("counties", () => {
  test("all 21 counties are present exactly once", () => {
    expect(COUNTIES).toHaveLength(21);
    expect(new Set(COUNTY_CODES).size).toBe(21);
    expect(COUNTY_CODES).toEqual(["01", "03", "04", "05", "06", "07", "08", "09", "10", "12", "13", "14", "17", "18", "19", "20", "21", "22", "23", "24", "25"]);
    for (const c of COUNTIES) {
      expect(c.sv).toMatch(/ län$/);
      expect(c.en).toMatch(/ County$/);
      expect(c.productive + c.unproductive).toBeLessThan(c.land);
    }
  });

  test("the rows add up to SCB's national totals", () => {
    expect(COUNTIES.reduce((s, c) => s + c.productive, 0)).toBe(SCB_TOTALS.productive);
    expect(COUNTIES.reduce((s, c) => s + c.unproductive, 0)).toBe(SCB_TOTALS.unproductive);
    const forest = COUNTIES.reduce((s, c) => s + countyStats(c).forest, 0);
    const land = COUNTIES.reduce((s, c) => s + c.land, 0);
    expect(Math.round((forest / land) * 100)).toBe(FACT_BY_ID.get("scbForestShare").value);
  });

  test("shares match SCB's published county percentages", () => {
    // SCB "Marken i Sverige": the counties with the highest forest share in 2020.
    const published = { 21: 89, 22: 85, 17: 83, "07": 81, 20: 79, 18: 75, 24: 72, 10: 71, "06": 71, 23: 70, 25: 58, 12: 40 };
    for (const [code, pct] of Object.entries(published)) expect(Math.round(countyStats(COUNTY_BY_CODE.get(code.padStart(2, "0"))).share)).toBe(pct);
  });

  test("metric classes", () => {
    expect(METRIC_IDS).toEqual(["share", "forest", "productiveShare"]);
    expect(classOf(49.9, METRICS.share.breaks)).toBe(0);
    expect(classOf(50, METRICS.share.breaks)).toBe(1);
    expect(classOf(88.6, METRICS.share.breaks)).toBe(4);
    expect(classOf(METRICS.forest.value(COUNTY_BY_CODE.get("25")), METRICS.forest.breaks)).toBe(4);
    expect(classOf(METRICS.share.value(COUNTY_BY_CODE.get("12")), METRICS.share.breaks)).toBe(0);
  });
});

test.describe("texts", () => {
  /** Compares the key structure and value types of two language objects. */
  function shape(a, b, path = "") {
    expect(typeof a, path).toBe(typeof b);
    if (Array.isArray(a)) {
      expect(Array.isArray(b), path).toBe(true);
      expect(a.length, path).toBe(b.length);
      a.forEach((x, i) => shape(x, b[i], `${path}[${i}]`));
    } else if (a && typeof a === "object") {
      expect(Object.keys(a).sort(), path).toEqual(Object.keys(b).sort());
      for (const k of Object.keys(a)) shape(a[k], b[k], `${path}.${k}`);
    } else if (typeof a === "string") {
      expect(a.trim().length, `${path} is empty`).toBeGreaterThan(0);
      expect(b.trim().length, `${path} is empty`).toBeGreaterThan(0);
    } else if (typeof a === "function") {
      expect(a.length, path).toBe(b.length);
    }
  }

  test("Swedish and English have the same keys and types", () => {
    shape(UI.en, UI.sv);
  });

  test("every species, zone, history entry and metric has text in both languages", () => {
    for (const lang of LANGS) {
      const t = UI[lang];
      for (const s of SPECIES) for (const k of ["name", "where", "identify", "uses", "threats"]) expect(t.species[s.id][k].length, `${lang} ${s.id}.${k}`).toBeGreaterThan(2);
      for (const z of ZONES) expect(t.zones[z].name.length).toBeGreaterThan(3);
      for (const h of HISTORY) expect(t.history[h.id].title.length).toBeGreaterThan(3);
      for (const m of METRIC_IDS) expect(t.metrics[m].length).toBeGreaterThan(3);
      expect(t.mapLabel("x")).toContain("21");
      expect(t.beetleReadout(2021, "8")).toContain("2021");
      expect(t.legendRange("50%", "60%")).toContain("50%");
      expect(t.legendRange(null, "50%")).toContain("50%");
      expect(t.legendRange("80%", null)).toContain("80%");
    }
  });

  test("species, history and zone data are consistent", () => {
    for (const s of SPECIES) if (s.share) expect(FACT_BY_ID.get(s.share).unit).toBe("pctVolume");
    for (const h of HISTORY) {
      for (const id of h.sources) expect(SOURCE_BY_ID.has(id), id).toBe(true);
      for (const id of h.facts ?? []) expect(FACT_BY_ID.get(id).year).toBe(h.year);
    }
    expect(ZONE_LABELS.map((z) => z.id).sort()).toEqual([...ZONES].sort());
    for (const z of ZONE_LABELS) {
      expect(inSweden(z.at)).toBe(true);
      expect(["start", "middle", "end"]).toContain(z.anchor);
    }
    for (const line of ZONE_LINES) for (const p of line.points) expect(p[0] >= 10 && p[0] <= 25 && p[1] >= 55 && p[1] <= 70).toBe(true);
  });

  test("the DOM module never uses innerHTML or eval", () => {
    expect(APP).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|eval\(|new Function/);
  });
});

test.describe("language choice", () => {
  test("stored choice, then browser language, then English", () => {
    expect(DEFAULT_LANG).toBe("en");
    expect(pickLang("sv", ["en-GB"])).toBe("sv");
    expect(pickLang("en", ["sv-SE"])).toBe("en");
    expect(pickLang(null, ["sv-SE", "en"])).toBe("sv");
    expect(pickLang(null, ["de-DE", "sv"])).toBe("sv");
    expect(pickLang("fr", ["de-DE"])).toBe("en");
    expect(pickLang("<script>", undefined)).toBe("en");
    expect(pickLang(null, [null, 42])).toBe("en");
  });
});

test.describe("deep links", () => {
  test("valid links", () => {
    expect(parseHash("#map")).toEqual({ section: "map" });
    expect(parseHash("news")).toEqual({ section: "news" });
    expect(parseHash("#county=23")).toEqual({ section: "map", county: "23" });
    expect(parseHash("#species=spruce")).toEqual({ section: "species", species: "spruce" });
    for (const id of SECTION_IDS) expect(parseHash(`#${id}`)).toEqual({ section: id });
    expect(countyHash("09")).toBe("#county=09");
    expect(speciesHash("ash")).toBe("#species=ash");
    for (const id of SPECIES_IDS) expect(parseHash(speciesHash(id))?.species).toBe(id);
    for (const code of COUNTY_CODES) expect(parseHash(countyHash(code))?.county).toBe(code);
  });

  test("anything else is ignored", () => {
    for (const bad of ["", "#", "#nope", "#county=02", "#county=1", "#county=23=1", "#species=Spruce", "#species=<img>", "#county=../", "#MAP", "#map extra", "#" + "a".repeat(41), null, 42, "#species=", "#=spruce", "#constructor", "#species=__proto__"]) {
      expect(parseHash(bad), String(bad)).toBeNull();
    }
    expect(countyHash("99")).toBe("");
    expect(speciesHash("palm")).toBe("");
  });
});

test.describe("map data", () => {
  test("21 counties with closed rings inside Sweden's bounding box", () => {
    expect(MAP_JSON.counties).toHaveLength(21);
    expect(MAP_JSON.counties.map((c) => c.code).sort()).toEqual([...COUNTY_CODES].sort());
    for (const c of MAP_JSON.counties) {
      expect(c.rings.length).toBeGreaterThan(0);
      for (const ring of c.rings) {
        expect(ring.length).toBeGreaterThanOrEqual(4);
        expect(ring[0]).toEqual(ring.at(-1));
        for (const [lon, lat] of ring) {
          expect(lon).toBeGreaterThanOrEqual(10.9);
          expect(lon).toBeLessThanOrEqual(24.2);
          expect(lat).toBeGreaterThanOrEqual(55.3);
          expect(lat).toBeLessThanOrEqual(69.1);
        }
      }
    }
    expect(MAP_JSON.source).toMatch(/Natural Earth/);
    const byCode = parseMapData(MAP_JSON);
    expect(byCode.size).toBe(21);
  });

  test("counties sit roughly where they should", () => {
    const byCode = parseMapData(MAP_JSON);
    const order = northToSouth(byCode);
    expect(order[0]).toBe("25"); // Norrbotten is northernmost
    expect(order.at(-1)).toBe("12"); // Skåne is southernmost
    const [lonG, latG] = centre(byCode.get("09"));
    expect(lonG).toBeGreaterThan(18); // Gotland lies east of the mainland
    expect(latG).toBeGreaterThan(57);
    expect(latG).toBeLessThan(58);
  });

  test("the validator rejects broken or hostile data", () => {
    expect(parseMapData(null)).toBeNull();
    expect(parseMapData({})).toBeNull();
    expect(parseMapData({ counties: "x" })).toBeNull();
    const missing = clone(MAP_JSON);
    missing.counties.pop();
    expect(parseMapData(missing)).toBeNull();
    const dup = clone(MAP_JSON);
    dup.counties[1].code = dup.counties[0].code;
    expect(parseMapData(dup)).toBeNull();
    const unknown = clone(MAP_JSON);
    unknown.counties[0].code = "99";
    expect(parseMapData(unknown)).toBeNull();
    const open = clone(MAP_JSON);
    open.counties[0].rings[0].pop();
    expect(parseMapData(open)).toBeNull();
    const far = clone(MAP_JSON);
    far.counties[0].rings[0][1] = [151.2, -33.9];
    expect(parseMapData(far)).toBeNull();
    const text = clone(MAP_JSON);
    text.counties[0].rings[0][1] = ["18", "59"];
    expect(parseMapData(text)).toBeNull();
    // A valid but absurdly detailed ring (over 20,000 points) is refused.
    const huge = clone(MAP_JSON);
    const ring = Array.from({ length: 20001 }, (_, i) => [18 + (i % 100) / 1000, 59 + Math.floor(i / 100) / 1000]);
    ring.push(ring[0]);
    huge.counties[0].rings = [ring];
    expect(validRing(ring)).toBe(true);
    expect(parseMapData(huge)).toBeNull();
    expect(validRing([[18, 59], [18.1, 59], [18, 59]])).toBe(false);
  });

  test("projection and path strings", () => {
    const [x0] = project([17, 60]);
    expect(x0).toBe(0);
    const [xE] = project([18, 60]);
    expect(xE).toBeCloseTo(50, 6); // cos(60°) × 100
    expect(project([17, 60])[1]).toBeLessThan(project([17, 59])[1]); // north is up
    const d = ringsPath([[[17, 59], [18, 59], [18, 60], [17, 59]]]);
    expect(d).toMatch(/^M[-\d.,L]+Z$/);
    expect(linePath([[17, 59], [18, 60]])).toMatch(/^M[-\d.,]+L[-\d.,]+$/);
    const box = viewBoxFor([...parseMapData(MAP_JSON).values()]);
    expect(box.h / box.w).toBeGreaterThan(2); // Sweden is tall and narrow
    expect(SWEDEN_BBOX.minLat).toBeLessThan(55.3);
  });
});

test.describe("news", () => {
  test("8–15 dated items from 2026, newest first, with https links", () => {
    expect(NEWS.length).toBeGreaterThanOrEqual(8);
    expect(NEWS.length).toBeLessThanOrEqual(15);
    expect(isIsoDate(NEWS_UPDATED)).toBe(true);
    const ids = new Set();
    let previous = "9999-12-31";
    for (const n of NEWS) {
      expect(ids.has(n.id)).toBe(false);
      ids.add(n.id);
      expect(isIsoDate(n.date), n.id).toBe(true);
      expect(n.date.startsWith("2026-"), n.id).toBe(true);
      expect(n.date <= NEWS_UPDATED, n.id).toBe(true);
      expect(n.date <= previous, `${n.id} is out of order`).toBe(true);
      previous = n.date;
      expect(n.url).toMatch(/^https:\/\/[^\s<>"]+$/);
      expect(n.source.length).toBeGreaterThan(2);
      for (const lang of LANGS) {
        expect(n.title[lang].length, `${n.id} ${lang} title`).toBeGreaterThan(10);
        const sentences = n.summary[lang].split(/[.!?](\s|$)/).filter((s) => s && s.trim().length > 2);
        expect(sentences.length, `${n.id} ${lang} summary`).toBeGreaterThanOrEqual(1);
        expect(sentences.length, `${n.id} ${lang} summary`).toBeLessThanOrEqual(2);
        expect(n.summary[lang]).not.toMatch(/[<>]/);
      }
      expect(n.title.sv).not.toBe(n.title.en);
    }
    // Most items are from the last six months.
    expect(NEWS.filter((n) => n.date >= "2026-06-16").length).toBeGreaterThanOrEqual(8);
    for (const r of NEWSROOMS) for (const lang of LANGS) expect(r.url[lang]).toMatch(/^https:\/\//);
  });
});
