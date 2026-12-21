// Unit tests of the pure modules (no browser): the species records and their venom status, texts,
// sources, first aid, filter/search/sort, the scale, the hash, stored progress, drawings, language
// files and version tokens.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { BACKGROUNDS, PATTERNS, SHAPES, VIEW, drawSnake } from "../art.js";
import { MOVE_SHAPES, STATUS_ICONS } from "../diagrams.js";
import { BITE_DO, BITE_DONT, FACTS, MOVES, MYTHS, RECORDS, SWEDISH_ROWS } from "../facts.js";
import { formatDate, formatNumber } from "../format.js";
import { GLOSSARY, searchGlossary } from "../glossary.js";
import { UI, UI_LANGS, fill, pickUiLang } from "../i18n.js";
import { MAX_COMPARE, MAX_QUERY, addToCompare, filterSpecies, fold, matchesQuery, neighbour, scaleBars, sortSpecies } from "../logic.js";
import { QUESTIONS } from "../quiz.js";
import { READ, SOURCES, SOURCE_IDS, getSource, isSafeUrl } from "../sources.js";
import { ACTIVITY, FAMILIES, IDS, IUCN, REGIONS, REPRO, SPECIES, STATUSES, SWEDISH_IDS, UPDATED, getSpecies, nameOf } from "../species.js";
import { KEYS, MAX_STORED, NS, parseProgress, score, serialiseProgress } from "../storage.js";
import { MAX_HASH, defaultState, formatHash, parseHash } from "../urlstate.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, SITE), "utf8");
const ids = (list) => list.map((x) => x.id);
const state = (over = {}) => ({ ...defaultState(), ...over });
const byStatus = (status) => SPECIES.filter((x) => x.status === status);

test.describe("species records", () => {
  test("45–60 species with unique safe ids and scientific names", () => {
    expect(SPECIES.length).toBeGreaterThanOrEqual(45);
    expect(SPECIES.length).toBeLessThanOrEqual(60);
    expect(new Set(IDS).size).toBe(SPECIES.length);
    expect(new Set(SPECIES.map((x) => x.sci)).size).toBe(SPECIES.length);
    for (const x of SPECIES) {
      expect(x.id).toMatch(/^[a-z]+-[a-z]+$/);
      expect(x.sci, x.id).toMatch(/^[A-Z][a-z]+ [a-z]+$/);
      expect(x.id).toBe(x.sci.toLowerCase().replace(" ", "-"));
    }
  });

  test("known values only, and every value in the filters is used", () => {
    for (const x of SPECIES) {
      expect(STATUSES, x.id).toContain(x.status);
      expect(FAMILIES, x.id).toContain(x.family);
      expect(REPRO, x.id).toContain(x.repro);
      if (x.activity !== null) expect(ACTIVITY, x.id).toContain(x.activity);
      expect(x.regions.length, x.id).toBeGreaterThan(0);
      expect(new Set(x.regions).size, x.id).toBe(x.regions.length);
      for (const r of x.regions) expect(REGIONS, x.id).toContain(r);
      if (x.iucn) {
        expect(IUCN, x.id).toContain(x.iucn.category);
        expect(x.iucn.year, x.id).toBeGreaterThan(1995);
        expect(x.iucn.year, x.id).toBeLessThanOrEqual(Number(UPDATED.slice(0, 4)));
      }
    }
    for (const s of STATUSES) expect(byStatus(s).length, s).toBeGreaterThan(0);
    for (const r of REGIONS) expect(SPECIES.some((x) => x.regions.includes(r)), r).toBe(true);
    for (const f of FAMILIES) expect(SPECIES.some((x) => x.family === f), f).toBe(true);
  });

  test("lengths are plausible: from ≤ to ≤ max, 5–800 cm", () => {
    for (const { id, length } of SPECIES) {
      for (const v of [length.from, length.to, length.max]) expect(Number.isInteger(v), id).toBe(true);
      expect(length.from, id).toBeGreaterThanOrEqual(5);
      expect(length.from, id).toBeLessThanOrEqual(length.to);
      expect(length.to, id).toBeLessThanOrEqual(length.max);
      expect(length.max, id).toBeLessThanOrEqual(800);
    }
  });

  test("both languages: names, facts and 2–5 sentence descriptions that differ", () => {
    for (const x of SPECIES) {
      expect(x.en.name, x.id).toBeTruthy();
      expect(x.sv.name === null || x.sv.name.length > 3, x.id).toBe(true);
      for (const lang of UI_LANGS) {
        const text = x[lang];
        for (const key of ["where", "habitat", "diet", "text", "fact"]) expect(text[key]?.length, `${x.id} ${lang} ${key}`).toBeGreaterThan(2);
        const sentences = text.text.split(/[.!?](?:\s|$)/).filter((s) => s.trim().length > 3).length;
        expect(sentences, `${x.id} ${lang}`).toBeGreaterThanOrEqual(2);
        expect(sentences, `${x.id} ${lang}`).toBeLessThanOrEqual(5);
        expect(JSON.stringify(text), `${x.id} ${lang}`).not.toMatch(/undefined|[<>]/);
      }
      expect(x.sv.text).not.toBe(x.en.text);
    }
  });

  test("every species has a source that exists", () => {
    for (const x of SPECIES) {
      expect(x.src.length, x.id).toBeGreaterThan(0);
      for (const id of x.src) expect(getSource(id), `${x.id}: ${id}`).toBeTruthy();
    }
  });
});

test.describe("venom status (safety)", () => {
  // Written out by hand on purpose: a changed status in the data must be a deliberate change here too.
  const DANGEROUS = [
    "vipera-ammodytes", "vipera-aspis", "ophiophagus-hannah", "naja-naja", "naja-nigricollis", "dendroaspis-polylepis", "dendroaspis-angusticeps",
    "oxyuranus-microlepidotus", "oxyuranus-scutellatus", "pseudonaja-textilis", "notechis-scutatus", "acanthophis-antarcticus", "echis-carinatus",
    "daboia-russelii", "bungarus-caeruleus", "bitis-arietans", "bitis-gabonica", "dispholidus-typus", "crotalus-adamanteus", "crotalus-atrox",
    "crotalus-cerastes", "micrurus-fulvius", "lachesis-muta", "bothrops-asper", "bothriechis-schlegelii", "hydrophis-platurus", "laticauda-colubrina",
    "agkistrodon-piscivorus", "rhabdophis-tigrinus",
  ];
  const VENOMOUS = ["vipera-berus", "agkistrodon-contortrix"];
  const MILD = ["malpolon-monspessulanus", "thamnophis-sirtalis", "heterodon-platirhinos", "chrysopelea-paradisi", "ahaetulla-prasina", "boiga-dendrophila", "boiga-irregularis"];

  test("each species has the status it was checked against", () => {
    expect(ids(byStatus("dangerous")).sort()).toEqual([...DANGEROUS].sort());
    expect(ids(byStatus("venomous")).sort()).toEqual([...VENOMOUS].sort());
    expect(ids(byStatus("mild")).sort()).toEqual([...MILD].sort());
    expect(byStatus("none")).toHaveLength(SPECIES.length - DANGEROUS.length - VENOMOUS.length - MILD.length);
  });

  test("vipers and elapids are never listed as mild or without venom", () => {
    for (const x of SPECIES) if (["Viperidae", "Elapidae"].includes(x.family)) expect(["dangerous", "venomous"], x.id).toContain(x.status);
  });

  test("the three Swedish species, only the adder venomous", () => {
    expect(SWEDISH_IDS).toEqual(["vipera-berus", "natrix-natrix", "coronella-austriaca"]);
    expect(SWEDISH_IDS.map((id) => getSpecies(id).status)).toEqual(["venomous", "none", "none"]);
    expect(SWEDISH_IDS.map((id) => getSpecies(id).sv.name)).toEqual(["Huggorm", "Vanlig snok", "Hasselsnok"]);
    for (const id of SWEDISH_IDS) expect(getSpecies(id).regions).toContain("europe");
  });

  test("no venomous species is called harmless in either language", () => {
    const claims = /\b(harmless|ofarlig\w*|safe to (touch|handle|hold)|(is|are) not dangerous|not a danger|(är|ar) inte farlig\w*|inget gift|no venom|non-?venomous|giftfri\w*)\b/i;
    // The only allowed mentions: other species that look like the coral snake, and a claim in some
    // sources about the garter snake that the same sentence corrects.
    const allowed = {
      "micrurus-fulvius": /^(Flera giftfria ormar har liknande ringar|Several non-venomous snakes have similar rings)\./,
      "thamnophis-sirtalis": /(Många källor kallar den giftfri, men saliven är svagt giftig|Many sources call it non-?venomous, but its saliva is mildly toxic)/,
    };
    for (const x of SPECIES.filter((y) => y.status !== "none")) {
      for (const lang of UI_LANGS) for (const key of ["text", "fact"]) expect(x[lang][key].replace(allowed[x.id] ?? "", ""), `${x.id} ${lang} ${key}`).not.toMatch(claims);
    }
    for (const s of ["dangerous", "venomous", "mild"]) for (const lang of UI_LANGS) expect(`${UI[lang].statusName[s]} ${UI[lang].statusShort[s]}`).not.toMatch(claims);
  });

  test("texts do not tell people to handle snakes or use head shape and rhymes for identification", () => {
    for (const x of SPECIES) for (const lang of UI_LANGS) expect(`${x[lang].text} ${x[lang].fact}`, x.id).not.toMatch(/red (on|touch|and) yellow|pick (it|them) up|triangular head|trekantigt huvud/i);
    for (const id of ["rhyme", "head"]) expect(ids(MYTHS)).toContain(id);
  });
});

test.describe("first aid, facts and myths", () => {
  test("the first-aid lists hold the required points, each with a source", () => {
    expect(ids(BITE_DO)).toEqual(["call", "away", "calm", "still", "tight", "care", "look"]);
    expect(ids(BITE_DONT)).toEqual(["cut", "suck", "tourniquet", "ice", "chase", "remedy"]);
    for (const x of [...BITE_DO, ...BITE_DONT]) {
      expect(x.src.length, x.id).toBeGreaterThan(0);
      for (const id of x.src) expect(getSource(id), id).toBeTruthy();
    }
    for (const x of BITE_DONT) {
      expect(x.en, x.id).toMatch(/^Do not /);
      expect(x.sv, x.id).toMatch(/\binte\b/);
    }
    for (const lang of UI_LANGS) {
      expect(BITE_DO[0][lang]).toContain("112");
      expect(UI[lang].urgent).toContain("112");
      expect(UI[lang].biteGic.replace(/\s/g, " ")).toContain("010-456 67 00");
    }
    expect(UI.en.biteDisclaimer).toContain("not medical advice");
    expect(UI.sv.biteDisclaimer).toContain("inte medicinsk rådgivning");
  });

  test("facts, 4 ways of moving, 8+ myths and records in both languages with sources", () => {
    expect(FACTS.length).toBeGreaterThanOrEqual(10);
    expect(ids(MOVES)).toEqual(["lateral", "rectilinear", "concertina", "sidewinding"]);
    expect(MYTHS.length).toBeGreaterThanOrEqual(8);
    for (const list of [FACTS, MOVES, MYTHS]) {
      expect(new Set(ids(list)).size).toBe(list.length);
      for (const x of list) {
        for (const lang of UI_LANGS) expect(Math.min(x[lang].title.length, x[lang].text.length), `${x.id} ${lang}`).toBeGreaterThan(5);
        expect(x.src.length, x.id).toBeGreaterThan(0);
        for (const id of x.src) expect(getSource(id), `${x.id}: ${id}`).toBeTruthy();
      }
    }
    for (const r of RECORDS) {
      expect(getSpecies(r.species), r.id).toBeTruthy();
      for (const id of r.src) expect(getSource(id), `${r.id}: ${id}`).toBeTruthy();
    }
    expect(RECORDS.find((r) => r.id === "toxic").en.text).toContain("not the same as the most dangerous");
    for (const m of MOVES) expect(MOVE_SHAPES[m.id].length, m.id).toBeGreaterThan(2);
  });

  test("the Swedish table has a label and three cells per row", () => {
    for (const row of SWEDISH_ROWS) for (const lang of UI_LANGS) expect(row[lang], row.id).toHaveLength(1 + SWEDISH_IDS.length);
    expect(SWEDISH_ROWS[0].sv.slice(1)).toEqual(["Ja. Sök alltid vård efter ett bett", "Nej", "Nej"]);
  });
});

test.describe("filter, search and sort", () => {
  test("default: every species by name in the page's language", () => {
    for (const lang of UI_LANGS) {
      const names = filterSpecies(defaultState(), lang).map((x) => nameOf(x, lang));
      expect(names).toHaveLength(SPECIES.length);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, lang)));
    }
  });

  test("status, continent and family filters combine", () => {
    const list = filterSpecies(state({ status: "dangerous", region: "africa", family: "Elapidae" }));
    expect(ids(list).sort()).toEqual(["dendroaspis-angusticeps", "dendroaspis-polylepis", "hydrophis-platurus", "naja-nigricollis"]);
    expect(ids(filterSpecies(state({ region: "sea" }))).sort()).toEqual(["hydrophis-platurus", "laticauda-colubrina"]);
    expect(filterSpecies(state({ status: "none", family: "Viperidae" }))).toEqual([]);
  });

  test("sort by length, both ways", () => {
    const long = sortSpecies(SPECIES, "long");
    expect(long[0].id).toBe("malayopython-reticulatus");
    const short = sortSpecies(SPECIES, "short");
    expect(short[0].id).toBe("tetracheilostoma-carlae");
    for (let i = 1; i < long.length; i++) {
      expect(long[i - 1].length.max).toBeGreaterThanOrEqual(long[i].length.max);
      expect(short[i - 1].length.max).toBeLessThanOrEqual(short[i].length.max);
    }
  });

  test("search: Swedish, English and scientific names, without case or accents", () => {
    const find = (q) => ids(filterSpecies(state({ q })));
    expect(fold("  Äskulapsnok  ÖVER ")).toBe("askulapsnok over");
    expect(find("askulapsnok")).toEqual(["zamenis-longissimus"]);
    expect(find("ÄSKULAPSNOK")).toEqual(["zamenis-longissimus"]);
    expect(find("huggorm")).toContain("vipera-berus");
    expect(find("black mamba")).toEqual(["dendroaspis-polylepis"]);
    expect(find("mamba svart")).toEqual(["dendroaspis-polylepis"]);
    expect(find("vipera berus")).toEqual(["vipera-berus"]);
    expect(find("skallerorm").length).toBeGreaterThanOrEqual(3);
    expect(find("russell’s")).toEqual(["daboia-russelii"]);
    expect(find("zzqx")).toEqual([]);
    expect(matchesQuery(SPECIES[0], "")).toBe(true);
    expect(find("<script>")).toEqual([]);
    expect(filterSpecies(state({ q: "a".repeat(MAX_QUERY * 100) }))).toEqual([]);
  });

  test("hostile filter values fail closed", () => {
    expect(filterSpecies({ status: "__proto__" })).toEqual([]);
    expect(filterSpecies({ region: "moon" })).toEqual([]);
    expect(filterSpecies(null)).toHaveLength(SPECIES.length);
  });

  test("neighbours wrap around", () => {
    expect(neighbour(["a", "b", "c"], "c", 1)).toBe("a");
    expect(neighbour(["a", "b", "c"], "a", -1)).toBe("c");
    expect(neighbour(["a"], "x", 1)).toBeNull();
    expect(neighbour([], "x", 1)).toBeNull();
  });
});

test.describe("comparison", () => {
  test("bars share one scale of whole metres that holds the longest snake and the person", () => {
    const pick = (...list) => scaleBars(list.map(getSpecies));
    const big = pick("vipera-berus", "malayopython-reticulatus");
    expect(big.metres).toBe(8);
    expect(big.person).toBeCloseTo(180 / 800);
    expect(big.bars[0]).toEqual({ id: "vipera-berus", typical: 0.1, max: 90 / 800 });
    expect(big.bars[1].max).toBeCloseTo(770 / 800);
    const small = pick("vipera-berus", "tetracheilostoma-carlae");
    expect(small.metres).toBe(2);
    expect(small.person).toBeCloseTo(0.9);
    for (const x of SPECIES) {
      const { bars } = scaleBars([x]);
      expect(bars[0].typical, x.id).toBeLessThanOrEqual(bars[0].max);
      expect(bars[0].max, x.id).toBeLessThanOrEqual(1);
    }
  });

  test("adding to the comparison: no duplicates, at most three", () => {
    expect(addToCompare([], "a")).toEqual(["a"]);
    expect(addToCompare(["a"], "a")).toEqual(["a"]);
    expect(addToCompare(["a", "b", "c"], "d")).toEqual(["a", "b", "d"]);
    expect(MAX_COMPARE).toBe(3);
  });
});

test.describe("hash", () => {
  test("round trip and defaults", () => {
    const s = state({ status: "none", region: "asia", family: "Pythonidae", q: "python å", sort: "long", view: "table", c: "vipera-berus,natrix-natrix", s: "python-regius" });
    expect(parseHash(formatHash(s)).state).toEqual(s);
    expect(formatHash(defaultState())).toBe("");
    expect(parseHash("#s=vipera-berus").state.s).toBe("vipera-berus");
  });

  test("plain links are not state", () => {
    for (const h of ["#quiz", "", undefined, null, 7]) expect(parseHash(h).plain).toBe(true);
  });

  test("hostile input is ignored and reported", () => {
    const bad = parseHash("#s=nope&status=__proto__&region=moon&family=constructor&q=%3Cimg%3E&sort=up&view=x&c=a,b&evil<b>=1");
    expect(bad.state).toEqual(defaultState());
    expect(bad.invalid).toEqual(["s", "status", "region", "family", "q", "sort", "view", "c", "evil?b?"]);
    expect(parseHash(`#q=${"a".repeat(MAX_HASH)}`).invalid).toEqual(["(too long)"]);
    expect(parseHash("#s=javascript:alert(1)").state.s).toBe("");
    expect(parseHash("#s=../../etc/passwd").state.s).toBe("");
    expect(parseHash("#s=vipera-berus&s=naja-naja").state.s).toBe("vipera-berus");
    for (const c of ["vipera-berus,vipera-berus", "vipera-berus,naja-naja,boa-constrictor,python-regius", "vipera-berus,", ",", "vipera-berus,<b>"]) expect(parseHash(`#c=${c}`).state.c, c).toBe("");
    expect(formatHash({ status: "evil", s: "<b>", c: 5 })).toBe("");
  });
});

test.describe("stored quiz progress", () => {
  test("keys are namespaced", () => {
    expect(NS).toBe("sites.snake-species");
    for (const key of Object.values(KEYS)) expect(key.startsWith("sites.snake-species.")).toBe(true);
  });

  test("valid progress is read; unknown ids and bad answers are dropped", () => {
    const raw = JSON.stringify({ v: 1, answers: { q1: 1, q2: 9, nope: 0, q3: "0", q4: -1 } });
    expect(parseProgress(raw)).toEqual({ status: "ok", answers: { q1: 1 } });
    expect(parseProgress(serialiseProgress({ q1: 1, q4: 1, constructor: 1 })).answers).toEqual({ q1: 1, q4: 1 });
  });

  test("corrupt or hostile data is reported as corrupt", () => {
    for (const raw of ["{", "[]", "null", '"x"', '{"v":2,"answers":{}}', '{"v":1,"answers":[]}', "x".repeat(MAX_STORED + 1), 5]) expect(parseProgress(raw).status, String(raw).slice(0, 20)).toBe("corrupt");
    expect(parseProgress(null).status).toBe("none");
  });

  test("score counts correct answers", () => {
    const all = Object.fromEntries(QUESTIONS.map((q) => [q.id, q.answer]));
    expect(score(all)).toEqual({ answered: 10, correct: 10, total: 10 });
    expect(score({}).answered).toBe(0);
  });
});

test.describe("quiz, glossary and sources", () => {
  test("10 questions with valid answers, links and sources in both languages", () => {
    expect(QUESTIONS).toHaveLength(10);
    const html = read("index.html");
    for (const q of QUESTIONS) {
      expect(q.answer).toBeLessThan(q.options);
      for (const lang of UI_LANGS) {
        expect(q[lang].options).toHaveLength(q.options);
        expect(q[lang].explain.length, q.id).toBeGreaterThan(10);
      }
      expect(getSource(q.src), q.id).toBeTruthy();
      const species = /^#s=(.+)$/.exec(q.link);
      if (species) expect(IDS).toContain(species[1]);
      else expect(html, q.link).toContain(`<section id="${q.link.slice(1)}"`);
    }
  });

  test("glossary has 25+ unique terms and searches both languages", () => {
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(25);
    expect(new Set(ids(GLOSSARY)).size).toBe(GLOSSARY.length);
    expect(ids(searchGlossary("ANTIVENOM"))).toContain("antivenom");
    expect(ids(searchGlossary("ogonfjall"))).toEqual(["brille"]);
    expect(searchGlossary("")).toHaveLength(GLOSSARY.length);
    expect(searchGlossary("zzqx")).toEqual([]);
  });

  test("sources are unique, https, and every one is used", () => {
    expect(new Set(SOURCE_IDS).size).toBe(SOURCES.length);
    for (const s of SOURCES) {
      expect(isSafeUrl(s.url), s.id).toBe(true);
      expect(s.title.length * s.publisher.length, s.id).toBeGreaterThan(0);
    }
    const used = new Set([...SPECIES, ...FACTS, ...MOVES, ...MYTHS, ...RECORDS, ...BITE_DO, ...BITE_DONT].flatMap((x) => x.src));
    const app = read("app.js") + read("quiz.js");
    expect(SOURCE_IDS.filter((id) => !used.has(id) && !app.includes(`"${id}"`))).toEqual([]);
    for (const id of READ) expect(getSource(id), id).toBeTruthy();
    for (const url of ["javascript:alert(1)", "http://who.int/", "https://user:pw@who.int/", "", null]) expect(isSafeUrl(url)).toBe(false);
  });
});

test.describe("drawings", () => {
  test("every species draws inside the frame with finite numbers", () => {
    for (const x of SPECIES) {
      expect(PATTERNS, x.id).toContain(x.art.pattern);
      expect(Object.keys(SHAPES), x.id).toContain(x.art.shape);
      expect(Object.keys(BACKGROUNDS), x.id).toContain(x.art.bg);
      const shapes = drawSnake(x.art);
      expect(shapes.length, x.id).toBeGreaterThan(4);
      const text = JSON.stringify(shapes);
      expect(text, x.id).not.toMatch(/NaN|null|undefined|Infinity/);
      // The head and tail are placed with translate(x y); the untransformed body path uses absolute points.
      const points = shapes.flatMap(([, props]) => (props.transform ? [...props.transform.matchAll(/translate\(([-\d.]+) ([-\d.]+)\)/g)] : [...String(props.d ?? "").matchAll(/([-\d.]+)[ ,]([-\d.]+)/g)]).map((m) => [Number(m[1]), Number(m[2])]));
      expect(points.length, x.id).toBeGreaterThan(20);
      expect(points.filter(([px, py]) => px < 0 || py < 0 || px > VIEW.width || py > VIEW.height), x.id).toEqual([]);
    }
  });

  test("each status has its own icon shape", () => {
    expect(Object.keys(STATUS_ICONS).sort()).toEqual([...STATUSES].sort());
    expect(new Set(Object.values(STATUS_ICONS).map((s) => JSON.stringify(s))).size).toBe(STATUSES.length);
  });
});

test.describe("language and formatting", () => {
  test("both language files have the same keys and no empty strings", () => {
    const flat = (o, prefix = "") => Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[prefix + k, v]] : flat(v, `${prefix}${k}.`)));
    const keys = (lang) => flat(UI[lang]).map(([k]) => k).sort();
    expect(keys("sv")).toEqual(keys("en"));
    for (const lang of UI_LANGS) for (const [k, v] of flat(UI[lang])) expect(v.length, `${lang}.${k}`).toBeGreaterThan(0);
    expect(Object.keys(UI.sv.statusName).sort()).toEqual([...STATUSES].sort());
    expect(Object.keys(UI.sv.regionName).sort()).toEqual([...REGIONS].sort());
    expect(Object.keys(UI.sv.familyName).sort()).toEqual([...FAMILIES].sort());
  });

  test("every data-i18n key in the page exists", () => {
    const used = [...read("index.html").matchAll(/data-i18n(?:-label|-placeholder)?="(\w+)"/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(50);
    for (const k of used) expect(typeof UI.en[k], k).toBe("string");
  });

  test("placeholders match between languages", () => {
    const holes = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const k of Object.keys(UI.en)) if (typeof UI.en[k] === "string") expect(holes(UI.sv[k]), k).toEqual(holes(UI.en[k]));
  });

  test("language choice: stored, browser, default", () => {
    expect(pickUiLang("sv", ["en-US"])).toBe("sv");
    expect(pickUiLang("xx", ["sv-SE"])).toBe("sv");
    expect(pickUiLang(null, ["de"])).toBe("en");
    expect(fill("{a} {b}", { a: 1 })).toBe("1 {b}");
  });

  test("dates and numbers", () => {
    expect(formatDate("2026-12-21", "en")).toBe("21 December 2026");
    expect(formatDate("2026-12-21", "sv")).toBe("21 december 2026");
    expect(formatNumber(4000, "en", 0)).toBe("4,000");
    expect(formatNumber(4000, "sv", 0)).toBe("4\u202f000");
    expect(formatNumber(NaN, "sv")).toBe("–");
  });
});

test.describe("page file and version tokens", () => {
  test("strict content security policy, no other hosts, no HTML from strings", () => {
    const html = read("index.html");
    expect(html).toContain(`content="default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'"`);
    expect(html).not.toMatch(/(src|href)="(https?:)?\/\//);
    for (const name of assetFiles().filter((n) => n.endsWith(".js"))) expect(read(name), name).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|\beval\(|new Function|\bfetch\(|XMLHttpRequest/);
  });

  test("every own script and style reference carries the current token", () => {
    const token = computeToken();
    const refs = references();
    expect(refs.length).toBeGreaterThan(10);
    for (const r of refs) expect(r.token, `${r.file} -> ${r.target}`).toBe(token);
    const targets = new Set(refs.map((r) => r.target.replace(/^\.\//, "")));
    for (const name of assetFiles()) expect(targets.has(name), `${name} is loaded with a token`).toBe(true);
  });
});
