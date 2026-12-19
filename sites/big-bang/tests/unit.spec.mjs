// Unit tests without a browser: formatting, the two languages, the quiz, sources, glossary,
// stored data, the hash, version tokens, colours and a few static rules for the code itself.
// The maths has its own file, math.spec.mjs.
import { readFileSync, readdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { PRESETS } from "../cosmology.js";
import { tidy } from "../dom.js";
import * as f from "../format.js";
import { GLOSSARY, MAX_GLOSSARY_QUERY, fold, searchGlossary } from "../glossary.js";
import { CONTENT, UI, UI_LANGS, pickUiLang } from "../i18n.js";
import { SOURCES, SOURCE_IDS, getSource, isSafeUrl } from "../sources.js";
import { KEYS, MAX_STORED, NS, emptyProgress, parseProgress, serialiseProgress, summarise } from "../storage.js";
import { CMB, COMPOSITION_SOURCES, ELEMENTS, EPOCHS, EPOCH_IDS, KNOWLEDGE_IDS, LINES, MILESTONES, MYTH_IDS, NAV_IDS, OPEN_IDS, QUESTIONS, SECTIONS, SECTION_IDS, TEMPERATURES, getLine, getSection } from "../story.js";
import { MAX_HASH, PARAMS, defaultState, formatHash, parseHash, plainTarget } from "../urlstate.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, SITE), "utf8");
const NN = "\u202f";
const NB = "\u00a0";

test.describe("numbers as text", () => {
  test("Swedish and English number styles", () => {
    expect(f.formatNumber(13800, "en")).toBe("13,800");
    expect(f.formatNumber(13800, "sv")).toBe(`13${NN}800`);
    expect(f.formatNumber(1234567.891, "en", 2)).toBe("1,234,567.89");
    expect(f.formatNumber(1234567.891, "sv", 2)).toBe(`1${NN}234${NN}567,89`);
    expect(f.formatNumber(2.725, "sv", 3)).toBe("2,725");
    expect(f.formatNumber(-3.5, "en", 1)).toBe("−3.5");
    expect(f.formatNumber(-0.0001, "en", 2)).toBe("0.00");
    expect(f.formatNumber(999, "sv")).toBe("999");
    expect(f.groupDigits("1000000", "en")).toBe("1,000,000");
    expect(f.formatPercent(4.9, "en")).toBe("4.9%");
    expect(f.formatPercent(4.9, "sv")).toBe(`4,9${NB}%`);
    expect(f.formatPercent(100, "sv", 0)).toBe(`100${NB}%`);
  });

  test("significant figures and powers of ten", () => {
    expect(f.roundSig(2934.7, 2)).toBe(2900);
    expect(f.roundSig(0.25289, 2)).toBe(0.25);
    expect(f.roundSig(0, 3)).toBe(0);
    expect(f.formatSig(2934.7, "en")).toBe("2,900");
    expect(f.formatSig(2934.7, "sv")).toBe(`2${NN}900`);
    expect(f.formatSig(0.25289, "sv")).toBe("0,25");
    expect(f.formatSig(13.7859, "en", 3)).toBe("13.8");
    expect(f.formatSig(999.6, "en")).toBe("1,000");
    expect(f.formatSig(0.0996, "en")).toBe("0.10");
    expect(f.formatSig(0, "en")).toBe("0");
    expect(f.superscript(-12)).toBe("⁻¹²");
    expect(f.formatPower(26)).toBe("10²⁶");
    expect(f.formatPower(-43)).toBe("10⁻⁴³");
    expect(f.orderOf(2.0e12)).toBe(12);
    expect(f.orderOf(5e12)).toBe(13);
    expect(() => f.orderOf(0)).toThrow(RangeError);
    expect(f.formatSci(4.6e-12, "en")).toBe(`4.6${NB}×${NB}10⁻¹²`);
    expect(f.formatSci(4.6e-12, "sv")).toBe(`4,6${NB}·${NB}10⁻¹²`);
    expect(f.formatSci(9.96e8, "en")).toBe(`1.0${NB}×${NB}10⁹`);
    expect(f.formatSci(0, "en")).toBe("0");
  });

  test("times from the first instants to today", () => {
    const year = 31_557_600;
    expect(f.formatDuration(1e-32, "en")).toBe(`1.0${NB}×${NB}10⁻³²${NB}s`);
    expect(f.formatDuration(1, "sv")).toBe(`1,0${NB}s`);
    expect(f.formatDuration(180, "en")).toBe(`3.0${NB}minutes`);
    expect(f.formatDuration(180, "sv")).toBe(`3,0${NB}minuter`);
    expect(f.formatDuration(5 * 3600, "sv")).toBe(`5,0${NB}timmar`);
    expect(f.formatDuration(40 * 86_400, "en")).toBe(`40${NB}days`);
    expect(f.formatDuration(380_000 * year, "en")).toBe(`380,000${NB}years`);
    expect(f.formatDuration(380_000 * year, "sv")).toBe(`380${NN}000${NB}år`);
    expect(f.formatDuration(2e8 * year, "sv")).toBe(`200${NB}miljoner${NB}år`);
    expect(f.formatDuration(13.7859e9 * year, "en")).toBe(`13.8${NB}billion${NB}years`);
    expect(f.formatDuration(13.7859e9 * year, "sv")).toBe(`13,8${NB}miljarder${NB}år`);
    expect(f.formatDuration(0, "en")).toBe(`0${NB}s`);
  });

  test("temperatures, energies, lengths and the scale factor", () => {
    expect(f.formatTemperature(2.0e12, "en", { order: true })).toBe(`10¹²${NB}K`);
    expect(f.formatTemperature(2934.7, "sv")).toBe(`2${NN}900${NB}K`);
    expect(f.formatTemperature(4.2e8, "en")).toBe(`4.2${NB}×${NB}10⁸${NB}K`);
    expect(f.formatTemperature(2.7255, "en", { digits: 3 })).toBe(`2.73${NB}K`);
    expect(f.formatEnergy(1.75e8, "en", { order: true })).toBe(`100${NB}MeV`);
    expect(f.formatEnergy(8.6e5, "en", { order: true })).toBe(`1${NB}MeV`);
    expect(f.formatEnergy(1.5e11, "en", { order: true })).toBe(`100${NB}GeV`);
    expect(f.formatEnergy(4.8e21, "en", { order: true })).toBe(`10¹³${NB}GeV`);
    expect(f.formatEnergy(0.2529, "sv")).toBe(`0,25${NB}eV`);
    expect(f.formatEnergy(2.35e-4, "en")).toBe(`0.24${NB}meV`);
    expect(f.formatLength(7.06, "en", { order: true })).toBe(`10${NB}m`);
    expect(f.formatLength(2.2e11, "sv", { order: true })).toBe(`100${NB}miljoner${NB}km`);
    expect(f.formatLength(1e9, "sv", { order: true })).toBe(`1${NB}miljon${NB}km`);
    expect(f.formatLength(8.5e16, "en", { order: true })).toBe(`10${NB}light-years`);
    expect(f.formatLength(9.46e15, "en", { order: true })).toBe(`1${NB}light-year`);
    expect(f.formatLength(4.06e23, "en")).toBe(`43${NB}million${NB}light-years`);
    expect(f.formatLength(4.37e26, "sv")).toBe(`46${NB}miljarder${NB}ljusår`);
    expect(f.formatScale(9.29e-4, "en")).toBe("1/1,100");
    expect(f.formatScale(0.326, "sv")).toBe(`33${NB}%`);
    expect(f.formatScale(1, "en")).toBe("100%");
    expect(f.formatScale(5e-16, "en", { order: true })).toBe("10⁻¹⁵");
    expect(f.formatWavelength(1.0634e-3, "sv")).toBe(`1,06${NB}mm`);
    expect(f.formatWavelength(9.659e-7, "en")).toBe(`0.966${NB}µm`);
    expect(f.formatWavelength(1.21567e-7, "en", 4)).toBe(`121.6${NB}nm`);
    expect(f.formatFrequency(1.602e11, "en")).toBe(`160${NB}GHz`);
    expect(f.about("10¹² K", "en")).toBe("about 10¹² K");
    expect(f.about("10¹² K", "sv")).toBe("omkring 10¹² K");
  });

  test("anything that is not a finite number becomes a dash, never NaN", () => {
    for (const bad of [NaN, Infinity, -Infinity, undefined, null, "12", {}]) {
      for (const text of [f.formatNumber(bad, "en"), f.formatSig(bad, "sv"), f.formatSci(bad, "en"), f.formatPercent(bad, "sv"), f.formatDuration(bad, "en"), f.formatTemperature(bad, "en"), f.formatEnergy(bad, "en"), f.formatLength(bad, "en"), f.formatScale(bad, "en"), f.formatWavelength(bad, "en"), f.formatFrequency(bad, "en"), f.formatPower(bad)]) {
        expect(text).toBe("–");
      }
    }
    for (const text of [f.formatTemperature(-5, "en"), f.formatEnergy(0, "en"), f.formatLength(-1, "en"), f.formatScale(0, "en"), f.formatDuration(-1, "en")]) expect(text).toBe("–");
  });

  test("the unit words exist in both languages", () => {
    expect(Object.keys(f.WORDS.sv).sort()).toEqual(Object.keys(f.WORDS.en).sort());
    for (const key of Object.keys(f.WORDS.en)) expect(typeof f.WORDS.sv[key], key).toBe(typeof f.WORDS.en[key]);
  });

  test("running text keeps numbers and units together", () => {
    expect(tidy("at 2.725 K today")).toBe(`at 2.725${NB}K today`);
    expect(tidy("380 000 år")).toBe(`380${NN}000 år`);
    expect(tidy("1 000 000 år")).toBe(`1${NN}000${NN}000 år`);
    expect(tidy("67 till 73 km/s för")).toBe(`67 till 73${NB}km/s för`);
    expect(tidy("ungefär 5 % vanlig")).toBe(`ungefär 5${NB}% vanlig`);
    expect(tidy("20 minutes, 3 minuter")).toBe("20 minutes, 3 minuter");
    expect(tidy("10⁻⁴³ s")).toBe("10⁻⁴³ s");
    expect(tidy("in 1989 and 1992")).toBe("in 1989 and 1992");
    expect(tidy("<b>5 K</b>")).toBe(`<b>5${NB}K</b>`);
  });
});

// The shape of a value: used to check that the two languages have the same structure.
function shape(value) {
  if (Array.isArray(value)) return value.map(shape);
  if (typeof value === "function") return `function/${value.length}`;
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, shape(value[key])]));
  return typeof value;
}

function strings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => strings(v, out));
  return out;
}

test.describe("two languages", () => {
  test("the language is the stored one, else the browser's, else English", () => {
    expect(pickUiLang("sv", ["en"])).toBe("sv");
    expect(pickUiLang("en", ["sv"])).toBe("en");
    expect(pickUiLang(null, ["sv-SE", "en"])).toBe("sv");
    expect(pickUiLang(null, ["de", "sv"])).toBe("sv");
    expect(pickUiLang(null, ["de", "fr"])).toBe("en");
    expect(pickUiLang("xx", [])).toBe("en");
    expect(pickUiLang("<script>", undefined)).toBe("en");
    expect(pickUiLang(undefined, [null, 5, "SV"])).toBe("sv");
    expect(UI_LANGS).toEqual(["sv", "en"]);
  });

  test("every interface string exists in both languages with the same type", () => {
    expect(shape(UI.sv)).toEqual(shape(UI.en));
    expect(Object.keys(UI.en).length).toBeGreaterThan(150);
  });

  test("the story has the same structure in both languages", () => {
    expect(shape(CONTENT.sv)).toEqual(shape(CONTENT.en));
    for (const lang of UI_LANGS) {
      expect(Object.keys(CONTENT[lang].sections)).toEqual(SECTION_IDS);
      expect(Object.keys(CONTENT[lang].epochs)).toEqual(EPOCH_IDS);
      expect(Object.keys(CONTENT[lang].sections.myths.items)).toEqual(MYTH_IDS);
      expect(Object.keys(CONTENT[lang].sections.open.items)).toEqual(OPEN_IDS);
      expect(Object.keys(CONTENT[lang].sections.open.figure.rows)).toEqual(KNOWLEDGE_IDS);
      expect(Object.keys(CONTENT[lang].sections.people.items)).toEqual(MILESTONES.map((m) => m.id));
      expect(Object.keys(CONTENT[lang].status)).toEqual(["open", "tested", "observed"]);
      for (const text of strings(CONTENT[lang])) expect(text.trim().length, text).toBeGreaterThan(0);
    }
  });

  test("no text is left untranslated or carries markup", () => {
    const same = [];
    const walk = (en, sv, path) => {
      if (typeof en === "string") {
        if (en === sv && /[a-z]{4}/i.test(en)) same.push(`${path}: ${en}`);
      } else if (en && typeof en === "object") for (const key of Object.keys(en)) walk(en[key], sv[key], `${path}.${key}`);
    };
    walk(CONTENT.en, CONTENT.sv, "content");
    walk(UI.en, UI.sv, "ui");
    // Names and units that are the same in both languages.
    const allowed = ["Georges Lemaître", "Fred Hoyle", "Edwin Hubble", "km/s per Mpc", "Planck 2018", "Helium-4", "Helium-3", "Deuterium", "Status"];
    expect(same.filter((line) => !allowed.some((name) => line.endsWith(`: ${name}`)))).toEqual([]);
    for (const lang of UI_LANGS) {
      for (const text of [...strings(CONTENT[lang]), ...strings(UI[lang])]) expect(text, text).not.toMatch(/<[a-z/]|&[a-z]+;|\bundefined\b|\bNaN\b/i);
    }
  });

  test("Swedish uses a decimal comma and English a decimal point in the story", () => {
    const sv = strings(CONTENT.sv).join("\n");
    const en = strings(CONTENT.en).join("\n");
    expect(sv).toContain("13,8 miljarder år");
    expect(sv).toContain("2,725 K");
    expect(sv).toContain("380 000 år");
    expect(sv).not.toMatch(/\d\.\d/);
    expect(en).toContain("13.8 billion years");
    expect(en).toContain("380,000 years");
    expect(en).not.toMatch(/\d,\d(?!\d\d)/);
    // The established Swedish terms are used.
    for (const term of ["rödförskjutning", "kosmiska bakgrundsstrålningen", "mörk materia", "mörk energi", "rekombinationen", "nukleosyntesen", "Inflationen", "stora smällen"]) expect(sv, term).toContain(term);
  });

  test("the story names its own key numbers the same way in both languages", () => {
    for (const lang of UI_LANGS) {
      const text = strings(CONTENT[lang]).join("\n").replaceAll(",", ".").replaceAll("\u202f", "").replace(/(\d) (?=\d{3})/g, "$1");
      for (const number of ["13.8", "13.787", "2.725", "380.000", "380000", "46 ", "67", "73", "1927", "1929", "1948", "1949", "1964", "1965", "1989", "1992", "1998", "2018", "4.567"]) {
        if (number === "380.000" && lang === "sv") continue;
        if (number === "380000" && lang === "en") continue;
        expect(text, `${lang}: ${number}`).toContain(number);
      }
    }
  });
});

test.describe("quiz", () => {
  test("every question has one right answer and an explanation, in both languages", () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
    for (const section of SECTIONS) {
      expect(section.answers.length, section.id).toBeGreaterThanOrEqual(2);
      expect(section.answers.length, section.id).toBeLessThanOrEqual(3);
      for (const lang of UI_LANGS) {
        const quiz = CONTENT[lang].sections[section.id].quiz;
        expect(quiz.length, `${lang} ${section.id}`).toBe(section.answers.length);
        quiz.forEach((q, i) => {
          const [answer, options] = section.answers[i];
          expect(q.options.length, `${lang} ${section.id}.${i}`).toBe(options);
          expect(Number.isInteger(answer) && answer >= 0 && answer < options).toBe(true);
          expect(new Set(q.options).size).toBe(q.options.length);
          expect(q.q.length).toBeGreaterThan(10);
          expect(q.explain.length).toBeGreaterThan(20);
        });
      }
    }
    // The right answers are not always in the same place.
    expect(new Set(QUESTIONS.map((q) => q.answer)).size).toBe(3);
    expect(getSection("what").id).toBe("what");
    expect(getSection("nope")).toBeNull();
  });
});

test.describe("sources", () => {
  // Source ids used directly in the code of the demos: sourceLine(["a", "b"]).
  const inCode = [];
  for (const name of readdirSync(SITE).filter((n) => n.endsWith(".js"))) {
    for (const m of read(name).matchAll(/sourceLine\(\[([^\]]*)\]\)/g)) inCode.push(...[...m[1].matchAll(/"(\w+)"/g)].map((x) => x[1]));
  }
  const used = [
    ...SECTIONS.flatMap((s) => s.sources),
    ...EPOCHS.flatMap((e) => e.sources),
    ...MILESTONES.flatMap((m) => m.sources),
    ...PRESETS.flatMap((p) => p.sources),
    ...TEMPERATURES.flatMap((t) => t.sources),
    ...COMPOSITION_SOURCES,
    ...ELEMENTS.sources,
    ...CMB.sources,
    ...inCode,
  ];

  test("every source is complete and links with https", () => {
    expect(SOURCES.length).toBeGreaterThanOrEqual(30);
    expect(new Set(SOURCE_IDS).size).toBe(SOURCES.length);
    expect(new Set(SOURCES.map((s) => s.url)).size).toBe(SOURCES.length);
    for (const source of SOURCES) {
      expect(source.id).toMatch(/^[a-z][A-Za-z0-9]+$/);
      for (const key of ["short", "title", "publisher"]) expect(source[key].trim().length, `${source.id}.${key}`).toBeGreaterThan(3);
      expect(Number.isInteger(source.year) && source.year >= 1900 && source.year <= 2026, `${source.id} year`).toBe(true);
      expect(isSafeUrl(source.url), source.url).toBe(true);
      expect(source.url).toMatch(/^https:\/\/[a-z0-9.-]+\//);
    }
    expect(getSource("planck2018").year).toBe(2020);
    expect(getSource("nope")).toBeNull();
  });

  test("only plain https links are turned into links", () => {
    for (const bad of ["http://example.org/", "javascript:alert(1)", "data:text/html,x", "//example.org", "ftp://example.org/", "https://user:pw@example.org/", "", null, "not a url"]) expect(isSafeUrl(bad), String(bad)).toBe(false);
    expect(isSafeUrl("https://example.org/a")).toBe(true);
  });

  test("everything that shows a number or a date points to sources that exist, and every source is used", () => {
    expect(inCode.length).toBeGreaterThan(8);
    for (const id of used) expect(SOURCE_IDS, id).toContain(id);
    for (const id of SOURCE_IDS) expect(used, `${id} is not used`).toContain(id);
    for (const item of [...SECTIONS, ...EPOCHS, ...MILESTONES]) expect(item.sources.length, item.id).toBeGreaterThan(0);
    for (const preset of PRESETS.filter((p) => p.id !== "matterOnly")) expect(preset.sources.length).toBeGreaterThan(0);
  });

  test("the fixed numbers of the figures", () => {
    expect(TEMPERATURES.map((t) => t.kelvin)).toEqual([2.725, 3000, 5772]);
    expect(LINES.map((l) => l.nm)).toEqual([121.567, 656.28]);
    expect(getLine("hAlpha").nm).toBe(656.28);
    expect(getLine("nope")).toBeNull();
    expect(CMB.temperature).toBe(2.725);
    expect(CMB.relativeVariation).toBe(1e-5);
    expect(MILESTONES.map((m) => m.year)).toEqual(["1922", "1927", "1929", "1931", "1948", "1949", "1965", "1981", "1989–1992", "1998", "2001", "2009–2013", "2018", "2021"]);
    expect(PRESETS.map((p) => [p.id, p.h0, p.omegaM])).toEqual([["planck2018", 67.66, 0.3111], ["wmap9", 69.32, 0.2865], ["local", 73.04, 0.3111], ["matterOnly", 70, 1]]);
  });
});

test.describe("glossary", () => {
  test("at least 40 terms, complete in both languages", () => {
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(40);
    expect(new Set(GLOSSARY.map((e) => e.id)).size).toBe(GLOSSARY.length);
    for (const entry of GLOSSARY) {
      for (const lang of UI_LANGS) {
        expect(entry[lang].term.trim().length, entry.id).toBeGreaterThan(1);
        expect(entry[lang].def.trim().length, entry.id).toBeGreaterThan(15);
        expect(entry[lang].def).toMatch(/\.$/);
      }
      expect(entry.sv.def, entry.id).not.toBe(entry.en.def);
    }
    for (const lang of UI_LANGS) expect(new Set(GLOSSARY.map((e) => e[lang].term)).size).toBe(GLOSSARY.length);
  });

  test("search ignores case and diacritics and looks in both languages", () => {
    expect(fold("Rödförskjutning")).toBe("rodforskjutning");
    expect(fold("Lemaître")).toBe("lemaitre");
    expect(fold("ÅÄÖ åäö É")).toBe("aao aao e");
    expect(fold(null)).toBe("");
    const ids = (query, lang) => searchGlossary(query, lang).map((e) => e.id);
    expect(ids("rodforskjutning", "en")).toContain("redshift");
    expect(ids("RÖDFÖRSKJUTNING", "sv")).toContain("redshift");
    expect(ids("lemaitre", "sv")).toEqual(["hubble-law"]);
    expect(ids("mork materia", "en")).toContain("dark-matter");
    expect(ids("dark matter", "sv")).toContain("dark-matter");
    expect(ids("aterjonisering", "en")).toEqual(["reionisation"]);
    expect(ids("  ", "en")).toHaveLength(GLOSSARY.length);
    expect(ids("", "sv")).toHaveLength(GLOSSARY.length);
    expect(ids("zzzz", "en")).toEqual([]);
    expect(ids("<img src=x onerror=alert(1)>", "en")).toEqual([]);
    expect(ids(null, "en")).toHaveLength(GLOSSARY.length);
    // A very long query is cut, not refused.
    expect(ids(`kelvin${" ".repeat(MAX_GLOSSARY_QUERY)}zzzz`, "en")).toEqual(ids("kelvin", "en"));
  });

  test("the list is sorted in the page's language", () => {
    const sv = searchGlossary("", "sv").map((e) => e.sv.term);
    const en = searchGlossary("", "en").map((e) => e.en.term);
    expect(sv).toEqual([...sv].sort(new Intl.Collator("sv").compare));
    expect(en).toEqual([...en].sort(new Intl.Collator("en").compare));
    // In Swedish, Å, Ä and Ö come after Z (and the Greek Λ after them).
    expect(sv.indexOf("Återjonisering")).toBeGreaterThan(sv.indexOf("Wiens förskjutningslag"));
    expect(sv.indexOf("Återjonisering")).toBeGreaterThan(sv.indexOf("Väte"));
    expect(en.indexOf("Absolute zero")).toBe(0);
    expect(searchGlossary("", "xx")).toHaveLength(GLOSSARY.length);
  });
});

test.describe("stored answers", () => {
  const first = QUESTIONS[0];
  const stored = (quiz, extra = {}) => JSON.stringify({ v: 1, quiz, ...extra });

  test("keys are namespaced", () => {
    expect(NS).toBe("sites.big-bang");
    for (const key of Object.values(KEYS)) expect(key.startsWith("sites.big-bang.")).toBe(true);
    expect(new Set(Object.values(KEYS)).size).toBe(3);
  });

  test("valid data is read; unknown questions and impossible answers are dropped", () => {
    expect(parseProgress(null)).toEqual({ status: "none", progress: emptyProgress() });
    expect(parseProgress(undefined).status).toBe("none");
    expect(parseProgress(stored({})).status).toBe("ok");
    expect(parseProgress(stored({ [first.id]: 1, "timeline.2": 0 })).progress.quiz).toEqual({ [first.id]: 1, "timeline.2": 0 });
    const mixed = parseProgress(stored({ [first.id]: 99, "what.1": -1, "what.2": 1.5, "nope.0": 0, "timeline.0": "1", "timeline.1": 2, __proto__: 1, constructor: 0 }));
    expect(mixed.status).toBe("ok");
    expect(mixed.progress.quiz).toEqual({ "timeline.1": 2 });
    expect(Object.getPrototypeOf(mixed.progress.quiz)).toBe(Object.prototype);
  });

  test("anything else is corrupt and gives an empty start", () => {
    for (const bad of ["", "{", "null", "[]", "42", '"text"', '{"v":2,"quiz":{}}', '{"v":1}', '{"v":1,"quiz":[]}', '{"v":1,"quiz":"x"}', '{"quiz":{}}', "<script>alert(1)</script>", 42, {}, `{"v":1,"quiz":{},"pad":"${"x".repeat(MAX_STORED)}"}`]) {
      expect(parseProgress(bad), String(bad).slice(0, 30)).toEqual({ status: "corrupt", progress: emptyProgress() });
    }
  });

  test("what is saved can be read back, and only valid answers are saved", () => {
    const progress = { quiz: { [first.id]: 0, "age.2": 1, bogus: 5 } };
    const text = serialiseProgress(progress);
    expect(JSON.parse(text)).toEqual({ v: 1, quiz: { [first.id]: 0, "age.2": 1 } });
    expect(parseProgress(text)).toEqual({ status: "ok", progress: { quiz: { [first.id]: 0, "age.2": 1 } } });
    expect(serialiseProgress(null)).toBe('{"v":1,"quiz":{}}');
    expect(serialiseProgress({ quiz: null })).toBe('{"v":1,"quiz":{}}');
  });

  test("the summary counts answered and right answers", () => {
    const empty = summarise(emptyProgress());
    expect([empty.questions, empty.answered, empty.correct]).toEqual([QUESTIONS.length, 0, 0]);
    expect(empty.sections.map((s) => s.id)).toEqual(SECTION_IDS);
    const all = summarise({ quiz: Object.fromEntries(QUESTIONS.map((q) => [q.id, q.answer])) });
    expect([all.answered, all.correct]).toEqual([QUESTIONS.length, QUESTIONS.length]);
    const some = summarise({ quiz: { "what.0": 1, "what.1": 0, "age.0": 1 } });
    expect([some.answered, some.correct]).toEqual([3, 2]);
    expect(some.sections.find((s) => s.id === "what")).toEqual({ id: "what", questions: 3, answered: 2, correct: 1 });
    expect(empty.sections.reduce((sum, s) => sum + s.questions, 0)).toBe(QUESTIONS.length);
  });
});

test.describe("the hash", () => {
  test("valid settings are read", () => {
    const parsed = parseHash("#s=age&h0=70&om=0.3&z=2.5&rad=0");
    expect(parsed.invalid).toEqual([]);
    expect(parsed.given).toEqual(["s", "h0", "om", "z", "rad"]);
    expect(parsed.state).toMatchObject({ s: "age", h0: 70, om: 0.3, z: 2.5, rad: 0 });
    expect(parseHash("#s=timeline&e=recombination").state).toMatchObject({ s: "timeline", e: "recombination" });
    expect(parseHash("#s=expansion&home=13&a=200&line=hAlpha&zr=1089.8").state).toMatchObject({ home: 13, a: 200, line: "hAlpha", zr: 1089.8 });
    expect(parseHash("#s=evidence&temp=5772").state.temp).toBe(5772);
    expect(parseHash("#temp=2.725").state.temp).toBe(2.725);
    for (const id of NAV_IDS) expect(parseHash(`#s=${id}`).state.s).toBe(id);
  });

  test("anything invalid is ignored and reported, and the rest still applies", () => {
    const bad = {
      s: ["nope", "", "What", "what ", "<script>"],
      e: ["nope", "0", "__proto__"],
      home: ["14", "-1", "1.5", "a", "1e1", "999999"],
      a: ["20", "205", "101", "1.0", "abc"],
      line: ["x", "lymanalpha"],
      zr: ["-1", "10001", "1e3", "1,5", "1.2345", "abc", ""],
      temp: ["0", "0.999", "10001", "3e3", "2.7255", "NaN", "Infinity"],
      h0: ["49.99", "90.01", "70.123", "seventy", "0x46"],
      om: ["0.04", "1.01", "0.31111", ".3"],
      z: ["-0.1", "10000.1", "1.2345"],
      rad: ["2", "-1", "true", "01x"],
    };
    for (const [key, values] of Object.entries(bad)) {
      for (const value of values) {
        const parsed = parseHash(`#${key}=${encodeURIComponent(value)}${key === "s" ? "&temp=300" : "&s=open"}`);
        expect(parsed.invalid, `${key}=${value}`).toEqual([key]);
        expect(parsed.state[key]).toBe(defaultState()[key]);
        // The valid part of the same link still applies.
        if (key === "s") expect(parsed.state.temp).toBe(300);
        else expect(parsed.state.s).toBe("open");
      }
    }
    expect(parseHash("#s=age&evil=1&s=what").given).toEqual(["s"]);
    expect(parseHash("#s=age&evil=1").invalid).toEqual(["evil"]);
    expect(parseHash("#<img onerror=x>=1").invalid).toEqual(["?img?onerror"]);
    expect(parseHash("#=1").invalid).toEqual(["?"]);
    expect(parseHash(`#s=age&x=${"y".repeat(MAX_HASH)}`)).toMatchObject({ invalid: ["(too long)"], given: [] });
    expect(parseHash("#__proto__=1&constructor=2").invalid).toEqual(["__proto__", "constructor"]);
    expect(Object.getPrototypeOf(parseHash("#__proto__=1").state)).toBe(Object.prototype);
  });

  test("a hash without = is a plain link, not state", () => {
    for (const hash of ["", "#", "#main", "#src-planck2018", "#timeline", null, undefined, 42]) {
      const parsed = parseHash(hash);
      expect(parsed.plain, String(hash)).toBe(true);
      expect(parsed.state).toEqual(defaultState());
      expect(parsed.invalid).toEqual([]);
    }
    expect(plainTarget("#src-planck2018")).toBe("src-planck2018");
    expect(plainTarget("#main")).toBe("main");
    for (const bad of ["", "#", "#<img>", "#a b", "#1abc", `#${"a".repeat(80)}`, "#s=age", null]) expect(plainTarget(bad), String(bad)).toBeNull();
  });

  test("a hash is written with the section's own settings only, and reads back the same", () => {
    const state = { ...defaultState(), s: "age", h0: 70, om: 0.3, z: 2, rad: 0, temp: 3000, e: "bbn" };
    expect(formatHash(state)).toBe("#s=age&h0=70&om=0.3&z=2&rad=0");
    expect(formatHash({ ...state, s: "timeline" })).toBe("#s=timeline&e=bbn");
    expect(formatHash({ ...state, s: "evidence" })).toBe("#s=evidence&temp=3000");
    expect(formatHash({ ...state, s: "glossary" })).toBe("#s=glossary");
    expect(formatHash(defaultState())).toBe("#s=what");
    expect(formatHash({ ...defaultState(), s: "bogus", h0: 1e9 })).toBe("#s=what");
    expect(formatHash(null)).toBe("#s=what");
    expect(formatHash({ ...defaultState(), s: "age", h0: "<x>" })).toBe("#s=age");
    for (const section of SECTION_IDS) {
      const full = { ...defaultState(), s: section, e: "quark", home: 5, a: 150, line: "hAlpha", zr: 3.5, temp: 77.5, h0: 73.04, om: 0.2865, z: 1100, rad: 0 };
      const back = parseHash(formatHash(full));
      expect(back.invalid).toEqual([]);
      for (const key of back.given) expect(back.state[key], `${section} ${key}`).toBe(full[key]);
      expect(formatHash(back.state)).toBe(formatHash(full));
    }
    for (const [key, param] of Object.entries(PARAMS)) expect(param.parse(String(param.initial)), key).toBe(param.initial);
  });
});

test.describe("version tokens", () => {
  test("every own script and style is loaded with the current token", () => {
    const token = computeToken();
    expect(token).toMatch(/^[0-9a-f]{10}$/);
    const refs = references();
    expect(refs.length).toBeGreaterThan(40);
    const stale = refs.filter((r) => r.token !== token).map((r) => `${r.file} -> ${r.target}: ${r.token}`);
    expect(stale, "stale tokens: run node sites/big-bang/tests/version.mjs --write").toEqual([]);
    const html = read("index.html");
    expect(html).toContain(`style.css?v=${token}`);
    expect(html).toContain(`app.js?v=${token}`);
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
    for (const name of scripts) {
      const bare = [...read(name).matchAll(/from\s+"(\.\/[\w.-]+\.js)"/g)].map((m) => m[1]);
      expect(bare, `${name} imports without ?v=`).toEqual([]);
    }
  });
});

// --- Colours ------------------------------------------------------------------------------------------

function cssVariables(css, scheme) {
  const light = css.match(/:root\s*\{([^}]*)\}/)[1];
  const dark = css.match(/@media \(prefers-color-scheme: dark\)\s*\{\s*:root\s*\{([^}]*)\}/)[1];
  const vars = {};
  for (const block of scheme === "dark" ? [light, dark] : [light]) {
    for (const m of block.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) vars[m[1]] = m[2];
  }
  return vars;
}

function luminance(hex) {
  const channel = (i) => {
    const v = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test.describe("colours", () => {
  const css = read("style.css");
  for (const scheme of ["light", "dark"]) {
    test(`${scheme}: text at least 4.5:1 and chart marks at least 3:1`, () => {
      const v = cssVariables(css, scheme);
      expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
      const text = [
        ["--fg", "--bg"], ["--fg", "--surface"], ["--fg", "--surface-2"], ["--muted", "--bg"], ["--muted", "--surface"], ["--muted", "--surface-2"],
        ["--accent", "--surface"], ["--accent", "--bg"], ["--accent-fg", "--accent"], ["--fg", "--accent-soft"],
        ["--ok", "--ok-bg"], ["--ok", "--surface-2"], ["--bad", "--bad-bg"], ["--bad", "--surface"], ["--warn", "--warn-bg"],
        ["--muted", "--band-a"], ["--muted", "--band-b"], ["--fg", "--zone-open"],
      ];
      for (const [fg, bg] of text) expect(contrast(v[fg], v[bg]), `${scheme} ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      const marks = [
        ["--chart-line", "--surface"], ["--chart-soft", "--surface"], ["--marker", "--surface"], ["--marker", "--zone-observed"], ["--marker", "--zone-tested"], ["--marker", "--zone-open"],
        ["--chart-line", "--zone-open"], ["--chart-line", "--band-visible"], ["--chart-line", "--band-b"], ["--line-strong", "--surface"],
        ["--part-ordinary", "--surface"], ["--part-dark-matter", "--surface"], ["--part-dark-energy", "--surface"], ["--part-other", "--surface"],
        ["--pattern-mark", "--part-dark-matter"], ["--pattern-mark", "--part-dark-energy"], ["--pattern-mark", "--part-other"],
        ["--accent", "--surface"], ["--chart-soft", "--zone-open"],
      ];
      for (const [fg, bg] of marks) expect(contrast(v[fg], v[bg]), `${scheme} ${fg} on ${bg}`).toBeGreaterThanOrEqual(3);
    });
  }
});

// --- Static rules for the code ------------------------------------------------------------------------

test.describe("the code itself", () => {
  const scripts = readdirSync(SITE).filter((n) => n.endsWith(".js"));
  const html = read("index.html");

  test("the page keeps a strict Content-Security-Policy and has no inline code or styles", () => {
    const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
    expect(csp).toBe("default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'");
    expect(html).toMatch(/<html lang="en">/);
    expect(html).toContain('<link rel="icon" href="data:,">');
    expect(html).toContain('<a class="back" href="../../">');
    expect(html).not.toMatch(/<style|style="|\son[a-z]+="|javascript:/i);
    expect([...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0])).toEqual([expect.stringMatching(/^<script type="module" src="app\.js\?v=[0-9a-f]{10}">$/)]);
    expect(html).not.toMatch(/https?:\/\//);
  });

  test("no HTML from strings, no eval, no network, no dialogs, no new windows", () => {
    for (const name of scripts) {
      const code = read(name);
      expect(code, name).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|DOMParser|\beval\s*\(|new Function|setTimeout\s*\(\s*["'`]/);
      expect(code, name).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts|navigator\.serviceWorker/);
      expect(code, name).not.toMatch(/\b(?:alert|confirm|prompt)\s*\(|window\.open|target\s*[:=]\s*["']_blank/);
      expect(code, name).not.toMatch(/setInterval|setTimeout/);
      if (name !== "sources.js") expect(code.replace("http://www.w3.org/2000/svg", ""), name).not.toMatch(/https?:\/\//);
    }
  });

  test("storage is only touched in app.js, wrapped, and only with this site's keys", () => {
    for (const name of scripts.filter((n) => n !== "app.js")) expect(read(name), name).not.toMatch(/window\.localStorage|localStorage\.|sessionStorage|document\.cookie|indexedDB/);
    const app = read("app.js");
    expect(app.match(/window\.localStorage\.\w+\(/g)).toHaveLength(3);
    expect(app).not.toMatch(/sessionStorage|document\.cookie|indexedDB/);
    for (const m of app.matchAll(/try \{\s*(?:return )?window\.localStorage/g)) expect(m[0]).toBeTruthy();
    expect([...app.matchAll(/try \{\s*(?:return )?window\.localStorage/g)]).toHaveLength(3);
  });

  test("nothing in the files points at a person, a machine or a tool", () => {
    const files = [...scripts, "index.html", "style.css", "site.json", "tests/verify-math.py", "tests/version.mjs", "tests/helpers.mjs", "tests/e2e.spec.mjs", "tests/layout.spec.mjs", "tests/math.spec.mjs"];
    for (const name of files) {
      const text = read(name);
      expect(text, name).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
      expect(text, name).not.toMatch(/\/home\/|\/tmp\/|\/root\/|\/Users\/|api[_-]?key|token\s*[:=]\s*["'][A-Za-z0-9]{16,}/i);
    }
  });
});
