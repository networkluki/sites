// Unit tests of the pure modules (no browser): the data, filter/search/sort logic, the hash, stored
// progress, formatting, language files and version tokens.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { CATEGORIES, COUNT_MILESTONES, ENTRIES, METHODS, NUM_KEYS, NUM_RANGES, STARS, STATUSES, UPDATED } from "../entries.js";
import { formatDate, formatNumber } from "../format.js";
import { GLOSSARY, searchGlossary } from "../glossary.js";
import { UI, UI_LANGS, fill, pickUiLang } from "../i18n.js";
import { DECADES, countsByYear, entriesByMethod, filterEntries, fold, matchesQuery, sortEntries } from "../logic.js";
import { DIAGRAMS, METHOD_ORDER } from "../methods.js";
import { QUESTIONS } from "../quiz.js";
import { SOURCES, SOURCE_IDS, getSource, isSafeUrl } from "../sources.js";
import { KEYS, MAX_STORED, NS, parseProgress, score, serialiseProgress } from "../storage.js";
import { MAX_HASH, defaultState, formatHash, parseHash, plainTarget } from "../urlstate.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, SITE), "utf8");
const fixtures = JSON.parse(read("tests/fixtures.json"));
const ids = (list) => list.map((e) => e.id);
const state = (over = {}) => ({ ...defaultState(), ...over });

test.describe("timeline data", () => {
  test("has at least 50 entries with unique ids", () => {
    expect(ENTRIES.length).toBeGreaterThanOrEqual(50);
    expect(new Set(ids(ENTRIES)).size).toBe(ENTRIES.length);
    for (const e of ENTRIES) expect(e.id).toMatch(/^[a-z0-9]{2,20}$/i);
  });

  test("dates are ISO-like, real and not after the update date", () => {
    for (const e of ENTRIES) {
      expect(e.date, e.id).toMatch(/^\d{4}(-\d{2}(-\d{2})?)?$/);
      const [y, m = "01", d = "01"] = e.date.split("-");
      const date = new Date(`${y}-${m}-${d}T00:00:00Z`);
      expect(date.getUTCDate(), `${e.id} real day`).toBe(Number(d));
      expect(Number(y)).toBeGreaterThanOrEqual(1992);
      expect(`${y}-${m}-${d}` <= UPDATED, e.id).toBe(true);
    }
  });

  test("categories, methods, statuses and stars are known", () => {
    for (const e of ENTRIES) {
      expect(e.cats.length, e.id).toBeGreaterThan(0);
      expect(new Set(e.cats).size).toBe(e.cats.length);
      for (const c of e.cats) expect(CATEGORIES, e.id).toContain(c);
      expect(METHODS, e.id).toContain(e.method);
      expect(STATUSES, e.id).toContain(e.status);
      if (e.star !== null) expect(STARS, e.id).toContain(e.star);
      expect(typeof e.highlight).toBe("boolean");
      expect(e.mission.length).toBeGreaterThan(1);
      // Events (launches, counts) have no planet status; planet entries do.
      if (e.cats.includes("mission")) expect(e.status, e.id).toBe("event");
      if (e.cats.includes("disputed")) expect(["disputed", "retracted"], e.id).toContain(e.status);
    }
    for (const c of CATEGORIES) expect(ENTRIES.some((e) => e.cats.includes(c)), c).toBe(true);
    for (const m of METHOD_ORDER) expect(ENTRIES.some((e) => e.method === m), m).toBe(true);
  });

  test("every entry has at least one existing source", () => {
    for (const e of ENTRIES) {
      expect(e.src.length, e.id).toBeGreaterThan(0);
      for (const id of e.src) expect(getSource(id), `${e.id} -> ${id}`).not.toBeNull();
    }
  });

  test("both languages are present, different and of a sensible length", () => {
    for (const e of ENTRIES) {
      for (const lang of UI_LANGS) {
        expect(e[lang].title.length, `${e.id} ${lang}`).toBeGreaterThan(5);
        expect(e[lang].title.length).toBeLessThan(110);
        expect(e[lang].text.length, `${e.id} ${lang}`).toBeGreaterThan(80);
        expect(e[lang].text.length).toBeLessThan(600);
        // 2–4 sentences.
        const sentences = e[lang].text.split(/[.!?](?:\s|$)/).filter((s) => s.trim().length > 3).length;
        expect(sentences, `${e.id} ${lang} sentences`).toBeGreaterThanOrEqual(2);
        expect(sentences, `${e.id} ${lang} sentences`).toBeLessThanOrEqual(4);
      }
      expect(e.sv.text).not.toBe(e.en.text);
    }
  });

  test("Swedish text uses decimal comma and thin-space thousands", () => {
    for (const e of ENTRIES) {
      expect(e.sv.text, e.id).not.toMatch(/\d\.\d/);
      expect(e.sv.text, e.id).not.toMatch(/\d,\d{3}\b/);
      expect(e.sv.text, e.id).not.toMatch(/\d \d{3}\b/);
    }
  });

  test("numbers are finite, known and in range", () => {
    for (const e of ENTRIES) {
      for (const [key, value] of Object.entries(e.nums)) {
        expect(NUM_KEYS, e.id).toContain(key);
        expect(Number.isFinite(value), `${e.id}.${key}`).toBe(true);
        const [min, max] = NUM_RANGES[key];
        expect(value, `${e.id}.${key}`).toBeGreaterThanOrEqual(min);
        expect(value, `${e.id}.${key}`).toBeLessThanOrEqual(max);
      }
    }
  });

  test("required discoveries and milestones are present", () => {
    for (const id of ["psr1257", "51peg", "hd209458", "hd209458atm", "2m1207", "hr8799", "fomalhautb", "fomalhaut2020", "kepler", "kepler16b", "kepler22b", "kepler186f", "kepler452b", "proximab", "trappist7", "tess", "4000", "5000", "6000", "wasp39co2", "wasp39so2", "trappist1b", "trappist1c", "k218b2023", "k218dms", "k218reanalysis", "lhs475b", "55cnce", "gaia4b", "gj581g", "alfcenbb", "barnardb2018", "barnardb2024", "barnard4"]) {
      expect(ids(ENTRIES), id).toContain(id);
    }
    expect(ENTRIES.find((e) => e.id === "k218dms").status).toBe("disputed");
    expect(ENTRIES.find((e) => e.id === "barnardb2018").status).toBe("retracted");
  });

  test("the count milestones rise and cite sources", () => {
    for (let i = 1; i < COUNT_MILESTONES.length; i++) {
      expect(COUNT_MILESTONES[i].date > COUNT_MILESTONES[i - 1].date).toBe(true);
      expect(COUNT_MILESTONES[i].count).toBeGreaterThan(COUNT_MILESTONES[i - 1].count);
    }
    for (const m of COUNT_MILESTONES) expect(getSource(m.src)).not.toBeNull();
  });
});

test.describe("sources", () => {
  test("ids are unique, fields complete, links https", () => {
    expect(new Set(SOURCE_IDS).size).toBe(SOURCES.length);
    for (const s of SOURCES) {
      expect(s.title.length, s.id).toBeGreaterThan(3);
      expect(s.publisher.length, s.id).toBeGreaterThan(3);
      expect(s.year).toBeGreaterThanOrEqual(1992);
      expect(s.year).toBeLessThanOrEqual(2026);
      expect(isSafeUrl(s.url), s.id).toBe(true);
    }
  });
  test("every source is used somewhere", () => {
    const used = new Set([...ENTRIES.flatMap((e) => e.src), ...COUNT_MILESTONES.map((m) => m.src), "nasaMethods"]);
    expect(SOURCE_IDS.filter((id) => !used.has(id))).toEqual([]);
  });
  test("isSafeUrl rejects other schemes and credentials", () => {
    for (const bad of ["javascript:alert(1)", "http://example.org", "data:text/html,x", "https://u:p@example.org/", "", "not a url"]) expect(isSafeUrl(bad), bad).toBe(false);
  });
});

test.describe("filter, search and sort", () => {
  test("fold removes accents and case", () => {
    expect(fold("  Gáspár  ÅÄÖ é ")).toBe("gaspar aao e");
    expect(fold(null)).toBe("");
  });
  test("search matches both languages, without diacritics", () => {
    const by = (q) => ids(filterEntries(state({ q })));
    expect(by("beboelig")).toContain("kepler186f");
    expect(by("habitable")).toContain("kepler186f");
    expect(by("gaspar")).toContain("fomalhaut2020");
    expect(by("Gáspár")).toEqual(by("gaspar"));
    expect(by("barnards stjarna")).toContain("barnard4");
    expect(by("webb koldioxid")).toContain("wasp39co2");
    expect(by("zzzz-nothing")).toEqual([]);
    expect(by("")).toHaveLength(ENTRIES.length);
  });
  test("category, method, decade and highlight filters combine", () => {
    const list = filterEntries(state({ cat: "habitable", m: "transit", d: 2010 }));
    expect(list.length).toBeGreaterThan(2);
    for (const e of list) {
      expect(e.cats).toContain("habitable");
      expect(e.method).toBe("transit");
      expect(e.date.slice(0, 3)).toBe("201");
    }
    const hl = filterEntries(state({ hl: 1 }));
    expect(hl.length).toBeGreaterThan(10);
    expect(hl.length).toBeLessThan(ENTRIES.length);
    expect(hl.every((e) => e.highlight)).toBe(true);
    expect(filterEntries(state({ cat: "disputed" })).every((e) => e.cats.includes("disputed"))).toBe(true);
  });
  test("sorting is by date, both ways, and stable", () => {
    const asc = filterEntries(state());
    for (let i = 1; i < asc.length; i++) expect(asc[i].date >= asc[i - 1].date).toBe(true);
    expect(ids(filterEntries(state({ sort: "desc" })))).toEqual(ids(asc).reverse());
    expect(sortEntries([...ENTRIES].reverse()).map((e) => e.date)).toEqual(asc.map((e) => e.date));
    // Same date: curated order is kept.
    const same = ids(asc).filter((id) => ["hr8799", "fomalhautb"].includes(id));
    expect(same).toEqual(["hr8799", "fomalhautb"]);
    expect(asc[0].id).toBe("psr1257");
  });
  test("matchesQuery caps very long queries", () => {
    expect(matchesQuery(ENTRIES[0], "a".repeat(10000))).toBe(false);
  });
  test("counts per year add up to the number of entries", () => {
    const years = countsByYear();
    expect(years.reduce((s, y) => s + y.total, 0)).toBe(ENTRIES.length);
    expect(years[0].year).toBe(1992);
    expect(years.find((y) => y.year === 1993).total).toBe(0);
  });
  test("entriesByMethod lists entries oldest first", () => {
    const list = entriesByMethod("astrometry");
    expect(list).toContain("gaia4b");
    expect(entriesByMethod("timing")[0]).toBe("psr1257");
  });
  test("decades cover every entry", () => {
    for (const e of ENTRIES) expect(DECADES).toContain(Math.floor(Number(e.date.slice(0, 4)) / 10) * 10);
  });
});

test.describe("hash", () => {
  test("round trip", () => {
    const s = state({ cat: "habitable", m: "transit", d: 2010, q: "kepler", sort: "desc", hl: 1 });
    const hash = formatHash(s);
    expect(hash).toBe("#cat=habitable&m=transit&d=2010&q=kepler&sort=desc&hl=1");
    const back = parseHash(hash);
    expect(back.state).toEqual(s);
    expect(back.invalid).toEqual([]);
    expect(formatHash(defaultState())).toBe("");
    expect(parseHash(formatHash(state({ q: "Gliese 581 & ö" }))).state.q).toBe("Gliese 581 & ö");
  });
  test("hostile hashes fall back to defaults and are reported", () => {
    for (const hash of fixtures.hostileHashes) {
      const { state: s, invalid } = parseHash(hash);
      expect(Object.keys(s).sort()).toEqual(Object.keys(defaultState()).sort());
      expect(["all", ...CATEGORIES]).toContain(s.cat);
      expect([0, ...DECADES]).toContain(s.d);
      expect(s.q).not.toMatch(/[<>]/);
      if (hash !== "#cat=habitable&cat=disputed") expect(invalid.length, hash).toBeGreaterThan(0);
    }
    expect(parseHash("#cat=habitable&cat=disputed").state.cat).toBe("habitable");
    expect(parseHash(`#q=${"a".repeat(MAX_HASH)}`).invalid).toEqual(["(too long)"]);
    expect(parseHash("#m=none").invalid).toEqual(["m"]);
    expect(Object.getPrototypeOf(parseHash("#__proto__=1").state)).toBe(Object.prototype);
  });
  test("a hash without = is a plain link", () => {
    expect(parseHash("#sources").plain).toBe(true);
    expect(parseHash("").plain).toBe(true);
    expect(parseHash(undefined).plain).toBe(true);
    expect(plainTarget("#src-mayor1995")).toBe("src-mayor1995");
    expect(plainTarget("#a b")).toBeNull();
    expect(plainTarget("#<x>")).toBeNull();
  });
});

test.describe("stored progress", () => {
  test("valid progress is read", () => {
    expect(parseProgress(fixtures.validProgress)).toEqual({ status: "ok", answers: { q1: 1, q2: 0 } });
    expect(parseProgress(null).status).toBe("none");
  });
  test("corrupt or wrong-shaped data is reported, never thrown", () => {
    for (const raw of [fixtures.corruptProgress, fixtures.wrongShape, "null", "[]", "1", "x".repeat(MAX_STORED + 1), 42]) {
      expect(parseProgress(raw).status, String(raw).slice(0, 20)).toBe("corrupt");
      expect(parseProgress(raw).answers).toEqual({});
    }
  });
  test("hostile values are dropped", () => {
    const { status, answers } = parseProgress(fixtures.hostileProgress);
    expect(status).toBe("ok");
    expect(answers).toEqual({ q2: 0 });
    expect(Object.getPrototypeOf(answers)).toBe(Object.prototype);
  });
  test("serialise round trip and score", () => {
    const raw = serialiseProgress({ q1: 1, q2: 2, bad: 1 });
    expect(JSON.parse(raw)).toEqual({ v: 1, answers: { q1: 1, q2: 2 } });
    expect(score({ q1: 1, q2: 2 })).toEqual({ answered: 2, correct: 1, total: QUESTIONS.length });
  });
  test("keys are prefixed", () => {
    expect(NS).toBe("sites.exoplanet-timeline");
    for (const key of Object.values(KEYS)) expect(key.startsWith(`${NS}.`)).toBe(true);
  });
});

test.describe("quiz and glossary", () => {
  test("8–10 questions with valid answers and linked entries, both languages", () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(8);
    expect(QUESTIONS.length).toBeLessThanOrEqual(10);
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
    for (const q of QUESTIONS) {
      expect(ids(ENTRIES), q.id).toContain(q.entry);
      expect(q.answer).toBeLessThan(q.options);
      for (const lang of UI_LANGS) {
        expect(q[lang].options).toHaveLength(q.options);
        expect(q[lang].q.length).toBeGreaterThan(10);
        expect(q[lang].explain.length).toBeGreaterThan(10);
      }
    }
  });
  test("glossary has 25+ unique terms and search works in both languages", () => {
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(25);
    expect(new Set(GLOSSARY.map((g) => g.id)).size).toBe(GLOSSARY.length);
    expect(searchGlossary("beboelig").map((g) => g.id)).toContain("hz");
    expect(searchGlossary("habitable").map((g) => g.id)).toContain("hz");
    expect(searchGlossary("RADIALHASTIGHET").map((g) => g.id)).toContain("rv");
    expect(searchGlossary("").length).toBe(GLOSSARY.length);
    expect(searchGlossary("qqqqq")).toEqual([]);
  });
  test("every method has a diagram", () => {
    for (const m of METHOD_ORDER) expect(DIAGRAMS[m].length).toBeGreaterThan(1);
  });
});

test.describe("language and formatting", () => {
  const shape = (value) => (value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)])) : typeof value);
  test("both interface files have the same keys", () => {
    expect(shape(UI.sv)).toEqual(shape(UI.en));
    for (const c of CATEGORIES) expect(UI.sv.cat[c]).toBeTruthy();
    for (const m of METHODS) expect(UI.sv.methodName[m]).toBeTruthy();
    for (const s of STATUSES) expect(UI.sv.statusName[s]).toBeTruthy();
    for (const s of STARS) expect(UI.en.starName[s]).toBeTruthy();
  });
  test("placeholders match between languages", () => {
    for (const key of Object.keys(UI.en)) {
      if (typeof UI.en[key] !== "string") continue;
      const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      expect(ph(UI.sv[key]), key).toEqual(ph(UI.en[key]));
    }
    expect(fill("{a} {b}", { a: 1 })).toBe("1 {b}");
  });
  test("pickUiLang", () => {
    expect(pickUiLang("sv", ["en"])).toBe("sv");
    expect(pickUiLang("xx", ["sv-SE", "en"])).toBe("sv");
    expect(pickUiLang(null, ["de"])).toBe("en");
    expect(pickUiLang(undefined, undefined)).toBe("en");
  });
  test("numbers in Swedish and English", () => {
    expect(formatNumber(4003, "sv", 0)).toBe("4\u2009003");
    expect(formatNumber(4003, "en", 0)).toBe("4,003");
    expect(formatNumber(1.27, "sv")).toBe("1,27");
    expect(formatNumber(1.27, "en")).toBe("1.27");
    expect(formatNumber(4.2, "sv", 1)).toBe("4,2");
    expect(formatNumber(NaN, "en")).toBe("–");
    expect(formatNumber(-1500, "sv", 0)).toBe("−1\u2009500");
  });
  test("dates", () => {
    expect(formatDate("1995-10-06", "en")).toBe("6 October 1995");
    expect(formatDate("1995-10-06", "sv")).toBe("6 oktober 1995");
    expect(formatDate("1999-11", "sv")).toBe("november 1999");
    expect(formatDate("1992", "en")).toBe("1992");
    expect(formatDate("bad", "en")).toBe("");
  });
});

test.describe("code rules", () => {
  test("no innerHTML, eval or Function, and no network calls in the scripts", () => {
    for (const name of assetFiles().filter((n) => n.endsWith(".js"))) {
      const text = read(name);
      expect(text, name).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|\beval\(|new Function|fetch\(|XMLHttpRequest|document\.write/);
    }
  });
  test("CSP is kept", () => {
    expect(read("index.html")).toContain(`content="default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'"`);
  });
});

test.describe("version tokens", () => {
  test("every own script and style is loaded with the current token", () => {
    const token = computeToken();
    expect(token).toMatch(/^[0-9a-f]{10}$/);
    const refs = references();
    expect(refs.length).toBeGreaterThan(15);
    const stale = refs.filter((r) => r.token !== token).map((r) => `${r.file} -> ${r.target}: ${r.token}`);
    expect(stale, "stale tokens: run node sites/exoplanet-timeline/tests/version.mjs --write").toEqual([]);
    expect(read("index.html")).toContain(`style.css?v=${token}`);
    expect(read("index.html")).toContain(`app.js?v=${token}`);
  });
  test("every script is reachable from index.html, and nothing unversioned is imported", () => {
    const scripts = assetFiles().filter((n) => n.endsWith(".js"));
    const reached = new Set(["app.js"]);
    const queue = ["app.js"];
    while (queue.length) {
      const name = queue.pop();
      for (const ref of references().filter((r) => r.file === name)) {
        const target = ref.target.replace("./", "");
        if (!reached.has(target)) {
          reached.add(target);
          queue.push(target);
        }
      }
    }
    expect([...reached].sort()).toEqual(scripts);
    for (const name of scripts) expect([...read(name).matchAll(/from\s+"(\.\/[\w.-]+\.js)"/g)].map((m) => m[1]), name).toEqual([]);
  });
});
