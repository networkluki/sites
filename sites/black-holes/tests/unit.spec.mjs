// Unit tests of the pure modules that are not maths, run in Node without a browser: number
// formatting, the texts in both languages, the story's structure, quiz data, sources, glossary,
// the URL hash, stored progress, version tokens, colour contrast and rules for the source files.
import { readFileSync, readdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { AU, LIGHT_YEAR, M_SUN, R_EARTH, R_SUN } from "../constants.js";
import { lightBand, sizeComparison, tidalVerdict } from "../demos.js";
import { ANATOMY_PARTS, KIND_RANGES } from "../figures.js";
import { MISSING, formatDuration, formatFixed, formatLength, formatQuantity, formatSci, formatSig, linkNumber, parseNumber, superscript, trimZeros, withUnit } from "../format.js";
import { GLOSSARY } from "../glossary-data.js";
import { MAX_GLOSSARY_QUERY, fold, searchGlossary } from "../glossary.js";
import { CONTENT, UI, UI_LANGS, pickUiLang } from "../i18n.js";
import { schwarzschildRadius, solarMassesToKg } from "../physics.js";
import { HAWKING_PRESETS, KIND_EXAMPLES, LADDER, OBJECTS, OBJECT_IDS, ORBIT_PRESETS, ORBIT_PRESET_IDS, SIZE_PRESETS, SIZE_RANGE_SOLAR, TIDAL_PRESETS } from "../presets.js";
import { EVIDENCE, EVIDENCE_IDS, EXTRA_IDS, FIGURES, FIGURE_IDS, FIGURE_SOURCES, MILESTONES, MILESTONE_IDS, MYTH_IDS, MYTH_SOURCES, SECTION_IDS, SECTION_SOURCES, VIEW_IDS } from "../sections.js";
import { SOURCES, SOURCE_HOSTS, SOURCE_IDS, sourceNumber } from "../sources.js";
import { KEYS, NS, QUIZ_TOTAL, emptyProgress, isDone, optionCount, parseProgress, quizScore, serialiseProgress, setAnswer, summary } from "../storage.js";
import { spoken, splitSubscripts } from "../ui.js";
import { MAX_HASH, defaultState, formatHash, parseDecimal, parseHash, parseMass } from "../urlstate.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const source = (name) => readFileSync(new URL(name, SITE), "utf8");
const NBSP = "\u00a0";

test.describe("number formatting", () => {
  test("fixed decimals and significant digits in both languages", () => {
    expect(formatFixed(0.70710678, 3, "en")).toBe("0.707");
    expect(formatFixed(0.70710678, 3, "sv")).toBe("0,707");
    expect(formatFixed(12345.678, 1, "en")).toBe("12,345.7");
    expect(formatFixed(12345.678, 1, "sv")).toBe(`12${NBSP}345,7`);
    expect(formatFixed(-2.5, 1, "en")).toBe("−2.5");
    expect(formatFixed(-0.0001, 2, "sv")).toBe("0,00"); // no "−0,00"
    expect(formatSig(2953.25, 3, "en")).toBe("2,950");
    expect(formatSig(2953.25, 3, "sv")).toBe(`2${NBSP}950`);
    expect(formatSig(0.00887, 3, "sv")).toBe("0,00887");
    expect(formatSig(999.96, 3, "en")).toBe("1,000");
    expect(formatSig(0, 3, "en")).toBe("0");
    expect(formatSig(4, 1, "en")).toBe("4");
  });

  test("powers of ten use superscripts, × in English and · in Swedish", () => {
    expect(formatSci(6.17026e-8, 3, "en")).toBe("6.17 × 10⁻⁸");
    expect(formatSci(6.17026e-8, 3, "sv")).toBe("6,17 · 10⁻⁸");
    expect(formatSci(2.0955e67, 2, "en")).toBe("2.1 × 10⁶⁷");
    expect(formatSci(1e19, 1, "en")).toBe("10¹⁹");
    expect(formatSci(3e8, 1, "en")).toBe("3 × 10⁸");
    expect(formatSci(9.999e5, 3, "en")).toBe("1.00 × 10⁶");
    expect(formatSci(0, 3, "en")).toBe("0");
    expect(superscript(-12)).toBe("⁻¹²");
    expect(superscript(100)).toBe("¹⁰⁰");
  });

  test("readable quantities: digits, then words, then powers of ten", () => {
    expect(formatQuantity(42.4264, "en")).toBe("42.4");
    expect(formatQuantity(1560, "sv")).toBe(`1${NBSP}560`);
    expect(formatQuantity(4_242_071, "en")).toBe("4.24 million");
    expect(formatQuantity(4_242_071, "sv")).toBe("4,24 miljoner");
    expect(formatQuantity(6.5e9, "en", 2)).toBe("6.5 billion");
    expect(formatQuantity(6.5e9, "sv", 2)).toBe("6,5 miljarder"); // a Swedish "miljard" is an English "billion"
    expect(formatQuantity(9.46e12, "sv")).toBe("9,46 biljoner");
    expect(formatQuantity(9.46e12, "en")).toBe("9.46 trillion");
    expect(formatQuantity(1e6, "sv", 1)).toBe("1 miljon");
    expect(formatQuantity(1e9, "sv", 1)).toBe("1 miljard");
    expect(formatQuantity(999_999.9, "en")).toBe("1.00 million");
    expect(formatQuantity(2.0955e67, "en")).toBe("2.10 × 10⁶⁷");
    expect(formatQuantity(1.14e-4, "sv", 2)).toBe("1,1 · 10⁻⁴");
    expect(formatQuantity(0, "en")).toBe("0");
  });

  test("given values lose the zeros at the end of their decimals, and nothing else", () => {
    expect(trimZeros("4.30 million", "en")).toBe("4.3 million");
    expect(trimZeros("4,30 miljoner", "sv")).toBe("4,3 miljoner");
    expect(trimZeros("1.00 solar mass", "en")).toBe("1 solar mass");
    expect(trimZeros("66,0 miljarder", "sv")).toBe("66 miljarder");
    expect(trimZeros("1.00 × 10⁻⁶", "en")).toBe("1 × 10⁻⁶");
    expect(trimZeros("16.05", "en")).toBe("16.05");
    expect(trimZeros("0.050", "en")).toBe("0.05");
    // Thousands are not decimals: an English comma group and a Swedish space group stay.
    expect(trimZeros("2,300", "en")).toBe("2,300");
    expect(trimZeros("1,030", "en")).toBe("1,030");
    expect(trimZeros(`1${NBSP}030`, "sv")).toBe(`1${NBSP}030`);
    expect(trimZeros("100 billion", "en")).toBe("100 billion");
    expect(trimZeros(`1,000${NBSP}AU`, "sv")).toBe(`1${NBSP}AU`);
    expect(trimZeros("–", "en")).toBe("–");
  });

  test("lengths pick a fitting unit, with a space before it", () => {
    expect(formatLength(0.00887, "en")).toBe(`8.87${NBSP}mm`);
    expect(formatLength(0.00887, "sv")).toBe(`8,87${NBSP}mm`);
    expect(formatLength(0.0177, "en")).toBe(`1.77${NBSP}cm`);
    expect(formatLength(2953.25, "en")).toBe(`2.95${NBSP}km`);
    expect(formatLength(2953.25, "sv")).toBe(`2,95${NBSP}km`);
    expect(formatLength(1.27e10, "en")).toBe(`12.7 million${NBSP}km`);
    expect(formatLength(1.27e10, "sv")).toBe(`12,7 miljoner${NBSP}km`);
    expect(formatLength(128 * AU, "en")).toBe(`128${NBSP}AU`);
    expect(formatLength(2 * LIGHT_YEAR, "sv")).toBe(`2,00${NBSP}ljusår`);
    expect(formatLength(1.5e-27, "en")).toBe(`1.50 × 10⁻²⁷${NBSP}m`);
    expect(formatLength(12, "en")).toBe(`12.0${NBSP}m`);
    expect(formatLength(0, "en")).toBe(`0${NBSP}m`);
  });

  test("durations pick a fitting unit", () => {
    expect(formatDuration(3600 * Math.SQRT1_2, "en")).toBe(`42.4${NBSP}minutes`);
    expect(formatDuration(3600 * Math.SQRT1_2, "sv")).toBe(`42,4${NBSP}minuter`);
    expect(formatDuration(30, "en")).toBe(`30.0${NBSP}s`);
    expect(formatDuration(7200, "sv")).toBe(`2,00${NBSP}timmar`);
    expect(formatDuration(86_400 * 3, "sv")).toBe(`3,00${NBSP}dygn`);
    expect(formatDuration(6.6e74, "en")).toBe(`2.09 × 10⁶⁷${NBSP}years`);
    expect(formatDuration(31_557_600 * 13.8e9, "sv")).toBe(`13,8 miljarder${NBSP}år`);
  });

  test("never NaN or Infinity: anything that is not a finite number is a dash", () => {
    for (const bad of [NaN, Infinity, -Infinity, undefined, null, "12", {}]) {
      for (const text of [formatFixed(bad, 2, "en"), formatSig(bad, 3, "sv"), formatSci(bad, 3, "en"), formatQuantity(bad, "sv"), formatLength(bad, "en"), formatDuration(bad, "sv"), withUnit(formatSig(bad), "K")]) {
        expect(text).toBe(MISSING);
      }
    }
    expect(formatLength(-1, "en")).toBe(MISSING);
    expect(formatDuration(-1, "en")).toBe(MISSING);
    expect(withUnit("2.7", "K")).toBe(`2.7${NBSP}K`);
  });

  test("typed numbers: decimal comma or point, digit groups and powers of ten; everything else is refused", () => {
    expect(parseNumber("4.3e6", 1e-6, 1e11)).toBe(4.3e6);
    expect(parseNumber("4,3e6", 1e-6, 1e11)).toBe(4.3e6);
    expect(parseNumber(" 1 000 000 ", 1e-6, 1e11)).toBe(1e6);
    expect(parseNumber(`1${NBSP}030`, 0.001, 1e6)).toBe(1030);
    expect(parseNumber("0,000003", 1e-6, 1e11)).toBe(0.000003);
    expect(parseNumber("16.05", 0.001, 1e6)).toBe(16.05);
    expect(parseNumber(".5", 0.01, 1e6)).toBe(0.5);
    expect(parseNumber("2E3", 0.01, 1e6)).toBe(2000);
    for (const bad of ["", " ", "abc", "1e", "e5", "1.2.3", "1,2,3", "--1", "+1", "NaN", "Infinity", "0x10", "1e999", "<img src=x onerror=alert(1)>", "1;2", "12345678901234567", null, undefined, 5]) {
      expect(parseNumber(bad, -1e300, 1e300), String(bad)).toBe(null);
    }
    expect(parseNumber("0.5", 1, 10)).toBe(null); // below the range
    expect(parseNumber("11", 1, 10)).toBe(null); // above the range
    expect(parseNumber("−3", -10, 10)).toBe(-3); // the typographic minus is accepted
  });

  test("numbers in links are plain decimals", () => {
    expect(linkNumber(16.05)).toBe("16.05");
    expect(linkNumber(1030)).toBe("1030");
    expect(linkNumber(0.88)).toBe("0.88");
    expect(linkNumber(1 / 3)).toBe("0.333333");
    expect(linkNumber(1e-9)).toBe("");
    expect(linkNumber(NaN)).toBe("");
    expect(linkNumber(-2)).toBe("");
  });

  test("r_s is split into a symbol with a subscript, and read as letters", () => {
    expect(splitSubscripts("At 2 r_s the factor")).toEqual(["At 2 ", { base: "r", sub: "s" }, " the factor"]);
    expect(splitSubscripts("T = ħc³ / (8π G M k_B)")).toEqual(["T = ħc³ / (8π G M ", { base: "k", sub: "B" }, ")"]);
    expect(splitSubscripts("no symbols here")).toEqual(["no symbols here"]);
    expect(splitSubscripts("snake_case_name and a_long_one")).toEqual(["snake_case_name and a_long_one"]);
    expect(spoken("1.5 r_s")).toBe("1.5 r s");
  });
});

test.describe("demo helpers", () => {
  test("size comparisons follow the radius", () => {
    const rs = (solar) => schwarzschildRadius(solarMassesToKg(solar));
    expect(sizeComparison(rs(1e-6))[0]).toBe("marble");
    expect(sizeComparison(rs(OBJECTS.earth.massSolar))[0]).toBe("marble");
    expect(sizeComparison(1e-5)[0]).toBe("tiny");
    expect(sizeComparison(rs(0.01))[0]).toBe("room");
    expect(sizeComparison(rs(1))[0]).toBe("city");
    expect(sizeComparison(rs(21.2))[0]).toBe("earth");
    const sgra = sizeComparison(rs(4.3e6));
    expect(sgra[0]).toBe("sun");
    expect(sgra[1]).toBeCloseTo(rs(4.3e6) / R_SUN, 9);
    expect(sgra[1]).toBeCloseTo(18.3, 1);
    expect(sgra[2]).toBeCloseTo(0.0849, 3);
    const m87 = sizeComparison(rs(6.5e9));
    expect(m87[0]).toBe("neptune");
    expect(m87[1]).toBeCloseTo(4.27, 1);
    expect(sizeComparison(rs(1e9))[0]).toBe("orbit");
    expect(sizeComparison(rs(1e9))[1]).toBeCloseTo(19.7, 1);
    expect(sizeComparison(0.5 * R_EARTH)).toEqual(["earth", 0.5]);
  });

  test("light bands and tidal verdicts", () => {
    expect(lightBand(500e-9)).toBe("green");
    expect(lightBand(707e-9)).toBe("red");
    expect(lightBand(400e-9)).toBe("violet");
    expect(lightBand(5e-6)).toBe("infrared");
    expect(lightBand(5e-3)).toBe("microwave");
    expect(lightBand(5)).toBe("radio");
    expect(lightBand(100e-9)).toBe("ultraviolet");
    expect(lightBand(NaN)).toBe("none");
    expect(lightBand(0)).toBe("none");
    expect(tidalVerdict(2.1e9)).toBe("lethal");
    expect(tidalVerdict(10)).toBe("lethal");
    expect(tidalVerdict(1)).toBe("between");
    expect(tidalVerdict(1.1e-4)).toBe("gentle");
    expect(tidalVerdict(0.01)).toBe("gentle");
  });
});

// --- Texts -----------------------------------------------------------------------------------------

/** The shape of a value: types of every key, functions with their arity, array lengths. */
function shape(value) {
  if (typeof value === "function") return `function/${value.length}`;
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]));
  return typeof value;
}

/** Every string in a value, with functions called with placeholder arguments. */
function strings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (typeof value === "function") strings(value(...Array.from({ length: value.length }, (_, i) => `ARG${i}`)), out);
  else if (Array.isArray(value)) for (const v of value) strings(v, out);
  else if (value && typeof value === "object") for (const v of Object.values(value)) strings(v, out);
  return out;
}

test.describe("interface texts", () => {
  test("every key exists in both languages with the same type", () => {
    expect(shape(UI.sv)).toEqual(shape(UI.en));
    expect(UI_LANGS).toEqual(["sv", "en"]);
  });

  test("no text is empty, a leftover placeholder or broken", () => {
    for (const lang of UI_LANGS) {
      for (const text of strings(UI[lang])) {
        expect(text.trim().length, `${lang}: empty text`).toBeGreaterThan(0);
        expect(text, lang).not.toMatch(/undefined|\bNaN\b|\[object|TODO|FIXME|lorem ipsum/);
      }
    }
  });

  test("the two languages really differ, and Swedish uses its own conventions", () => {
    const en = strings(UI.en);
    const sv = strings(UI.sv);
    expect(en.length).toBe(sv.length);
    const same = en.filter((text, i) => text === sv[i]);
    // Names (Cygnus X-1, M87*, TON 618 …), units and symbols are the same in both.
    expect(same.length).toBeLessThan(en.length * 0.12);
    expect(UI.sv.fig.size.fieldHint).toContain("4,3e6");
    expect(UI.sv.units.solar("2", false)).toBe("2 solmassor");
    expect(UI.sv.units.solar("1", true)).toBe("1 solmassa");
    expect(UI.en.units.solar("1", true)).toBe("1 solar mass");
  });

  test("the language is picked from the stored choice, then the browser, then English", () => {
    expect(pickUiLang("sv", ["en-US"])).toBe("sv");
    expect(pickUiLang("en", ["sv-SE"])).toBe("en");
    expect(pickUiLang(null, ["sv-SE", "en"])).toBe("sv");
    expect(pickUiLang(null, ["de-DE", "sv"])).toBe("sv");
    expect(pickUiLang("de", ["fr"])).toBe("en");
    expect(pickUiLang("<script>", [])).toBe("en");
    expect(pickUiLang(undefined, undefined)).toBe("en");
    expect(pickUiLang(null, [null, 5, "SV-fi"])).toBe("sv");
  });

  test("every object, preset and figure has its texts", () => {
    for (const lang of UI_LANGS) {
      const t = UI[lang];
      for (const id of OBJECT_IDS) {
        expect(typeof t.objects[id], `${lang} ${id}`).toBe("string");
        expect(typeof t.objectsShort[id], `${lang} ${id}`).toBe("string");
      }
      for (const id of FIGURE_IDS) expect(typeof t.fig[id].title, `${lang} ${id}`).toBe("string");
      for (const id of ANATOMY_PARTS) expect(Object.keys(t.fig.anatomy.parts[id]).sort()).toEqual(["name", "what", "where"]);
      for (const kind of [...Object.keys(KIND_RANGES), "primordial"]) expect(typeof t.fig.kinds.kinds[kind].name).toBe("string");
      for (const item of LADDER) expect(typeof t.fig.size.ladder[item.id], item.id).toBe("string");
      for (const id of ORBIT_PRESET_IDS) expect(typeof t.fig.orbit.presetNames[id]).toBe("string");
      for (const id of EXTRA_IDS) {
        expect(typeof t.views[id]).toBe("string");
        expect(typeof t[id].lead).toBe("string");
      }
      for (const key of ["tiny", "marble", "room", "city", "earth", "sun", "orbit", "neptune"]) expect(typeof t.fig.size.compare[key]).toBe("function");
      for (const band of ["none", "ultraviolet", "violet", "blue", "green", "yellow", "orange", "red", "infrared", "microwave", "radio"]) expect(typeof t.fig.time.bands[band]).toBe("string");
    }
  });
});

test.describe("the story", () => {
  test("ten sections, the same in both languages, each with text, a how-do-we-know and a certainty box", () => {
    expect(SECTION_IDS).toHaveLength(10);
    expect(VIEW_IDS).toEqual([...SECTION_IDS, ...EXTRA_IDS]);
    for (const lang of UI_LANGS) {
      expect(Object.keys(CONTENT[lang])).toEqual([...SECTION_IDS]);
      for (const id of SECTION_IDS) {
        const section = CONTENT[lang][id];
        for (const key of ["nav", "title", "lead"]) expect(section[key].trim().length, `${lang} ${id} ${key}`).toBeGreaterThan(3);
        expect(section.blocks.length, `${lang} ${id}`).toBeGreaterThan(0);
        expect(section.how.length, `${lang} ${id}`).toBeGreaterThan(0);
        expect(Object.keys(section.status)).toEqual(["known", "inferred", "unknown"]);
        for (const text of Object.values(section.status)) expect(text.length).toBeGreaterThan(10);
      }
    }
  });

  test("the block types, figures and their order match between the languages", () => {
    const skeleton = (lang) => SECTION_IDS.map((id) => CONTENT[lang][id].blocks.map(([type, value]) => (type === "fig" ? `fig:${value}` : type === "ul" ? `ul:${value.length}` : type)));
    expect(skeleton("sv")).toEqual(skeleton("en"));
    expect(shape(CONTENT.sv)).toEqual(shape(CONTENT.en));
    for (const id of SECTION_IDS) {
      const figures = CONTENT.en[id].blocks.filter(([type]) => type === "fig").map(([, value]) => value);
      expect(figures, id).toEqual(FIGURES[id]);
    }
    const known = ["p", "h", "ul", "f", "note", "fig", "evidence", "myths", "milestones", "seealso"];
    for (const lang of UI_LANGS) for (const id of SECTION_IDS) for (const [type] of CONTENT[lang][id].blocks) expect(known, `${lang} ${id}`).toContain(type);
  });

  test("no raw underscore reaches the screen: every r_s and k_B is recognised as a symbol", () => {
    for (const lang of UI_LANGS) {
      for (const text of [...strings(CONTENT[lang]), ...strings(UI[lang]), ...GLOSSARY.flatMap((e) => [e[lang].term, e[lang].def])]) {
        const left = splitSubscripts(text).filter((part) => typeof part === "string").join("");
        expect(left, `${lang}: ${text.slice(0, 60)}`).not.toContain("_");
      }
    }
  });

  test("formulas are identical in both languages", () => {
    const formulas = (lang) => SECTION_IDS.flatMap((id) => CONTENT[lang][id].blocks.filter(([type]) => type === "f").map(([, value]) => value));
    expect(formulas("sv")).toEqual(formulas("en"));
    expect(formulas("en")).toEqual(["r_s = 2GM / c²", "dτ/dt = √(1 − r_s / r)", "Δa ≈ 2GM · h / r³", "M = 4π² a³ / (G T²)", "T = ħc³ / (8π G M k_B)", "t ≈ 5120π G²M³ / (ħc⁴)"]);
  });

  test("evidence, misconceptions and milestones have their texts in both languages", () => {
    expect(MYTH_IDS).toHaveLength(6);
    expect(MILESTONES.length).toBeGreaterThanOrEqual(10);
    expect(EVIDENCE).toHaveLength(5);
    for (const lang of UI_LANGS) {
      expect(Object.keys(CONTENT[lang].evidence.evidence)).toEqual([...EVIDENCE_IDS]);
      for (const item of Object.values(CONTENT[lang].evidence.evidence)) expect(Object.keys(item)).toEqual(["title", "predicted", "measured"]);
      expect(Object.keys(CONTENT[lang].myths.myths)).toEqual([...MYTH_IDS]);
      for (const item of Object.values(CONTENT[lang].myths.myths)) expect(Object.keys(item)).toEqual(["claim", "verdict", "text"]);
      expect(Object.keys(CONTENT[lang].history.milestones)).toEqual([...MILESTONE_IDS]);
    }
    // Years appear in order.
    const years = MILESTONES.map((m) => Number(m.year.slice(0, 4)));
    expect([...years].sort((a, b) => a - b)).toEqual(years);
  });

  test("the numbers named in the brief are in the text of both languages", () => {
    const all = (lang) => strings(CONTENT[lang]).join(" ");
    for (const piece of ["11.2 km/s", "618 km/s", "8.9 mm", "2.95 km", "4.3 million", "6.5 billion", "0.71", "42 minutes", "1.75 arcseconds", "36 and 29", "14 September 2015", "11 February 2016", "1.3 billion light-years", "16 years", "0.158", "6 × 10⁻⁸ K", "2 × 10⁶⁷ years", "13.8 billion", "about 142", "85 and 66", "1,560 light-years"]) {
      expect(all("en"), piece).toContain(piece);
    }
    for (const piece of ["11,2 km/s", "618 km/s", "8,9 mm", "2,95 km", "4,3 miljoner", "6,5 miljarder", "0,71", "42 minuter", "1,75 bågsekunder", "36 och 29", "14 september 2015", "11 februari 2016", "1,3 miljarder ljusår", "16 år", "0,158", "6 · 10⁻⁸ K", "2 · 10⁶⁷ år", "13,8 miljarder", "cirka 142", "85 och 66", "1 560 ljusår"]) {
      expect(all("sv"), piece).toContain(piece);
    }
    // English decimal points do not leak into the Swedish text, nor Swedish commas into the English.
    expect(all("sv")).not.toMatch(/\d\.\d/);
    expect(all("en")).not.toMatch(/\d,\d(?!\d\d)/);
  });

  test("Swedish uses the established terms, with the English term in parentheses once", () => {
    const sv = strings(CONTENT.sv).join(" ");
    for (const term of ["svart hål", "händelsehorisont", "singularitet", "Schwarzschildradie", "ackretionsskiva", "gravitationsvågor", "flyktfart", "tidsdilatation", "spagettifiering", "rödförskjut", "fotonsfär", "ergosfär", "tidvattenkraft"]) {
      expect(sv.toLowerCase(), term).toContain(term.toLowerCase());
    }
    for (const english of ["(event horizon)", "(escape velocity)", "(singularity)", "(accretion disk)", "(time dilation)", "(spaghettification)", "(gravitational waves)", "(tidal force)"]) {
      expect(sv.split(english).length - 1, english).toBe(1);
    }
    const en = strings(CONTENT.en).join(" ");
    expect(en).not.toMatch(/[åäöÅÄÖ]/);
  });
});

test.describe("quiz", () => {
  test("two or three questions per section, each with exactly one right answer among three", () => {
    for (const id of SECTION_IDS) {
      const quiz = CONTENT.en[id].quiz;
      expect(quiz.length, id).toBeGreaterThanOrEqual(2);
      expect(quiz.length, id).toBeLessThanOrEqual(3);
      for (const lang of UI_LANGS) {
        for (const [i, question] of CONTENT[lang][id].quiz.entries()) {
          expect(question.a, `${lang} ${id} ${i}`).toHaveLength(3);
          expect(new Set(question.a).size, `${lang} ${id} ${i}: answers differ`).toBe(3);
          expect(Number.isInteger(question.correct) && question.correct >= 0 && question.correct < 3, `${lang} ${id} ${i}`).toBe(true);
          expect(question.q.length).toBeGreaterThan(10);
          expect(question.why.length).toBeGreaterThan(10);
        }
      }
    }
    expect(QUIZ_TOTAL).toBe(29);
  });

  test("the right answer is the same one in both languages, and not always in the same place", () => {
    const positions = [];
    for (const id of SECTION_IDS) {
      CONTENT.en[id].quiz.forEach((question, i) => {
        expect(CONTENT.sv[id].quiz[i].correct, `${id} ${i}`).toBe(question.correct);
        positions.push(question.correct);
      });
    }
    for (const place of [0, 1, 2]) expect(positions.filter((p) => p === place).length, `answers in place ${place}`).toBeGreaterThanOrEqual(5);
  });
});

test.describe("sources", () => {
  test("every source has authors, a title, a publisher, a year and a link to an allowed host (or none)", () => {
    expect(SOURCE_IDS.length).toBeGreaterThanOrEqual(30);
    for (const [id, s] of Object.entries(SOURCES)) {
      for (const key of ["authors", "title", "publisher"]) expect(typeof s[key] === "string" && s[key].length > 2, `${id} ${key}`).toBe(true);
      expect(Number.isInteger(s.year) && s.year >= 1780 && s.year <= 2026, `${id} year`).toBe(true);
      if (s.url === null) continue;
      const url = new URL(s.url);
      expect(url.protocol, id).toBe("https:");
      expect(SOURCE_HOSTS, `${id}: ${url.host}`).toContain(url.host);
      expect(url.username + url.password, id).toBe("");
    }
    expect(Object.values(SOURCES).filter((s) => s.url === null).length).toBeLessThanOrEqual(3);
    expect(sourceNumber(SOURCE_IDS[0])).toBe(1);
    expect(sourceNumber("nope")).toBe(0);
  });

  test("every reference points to a source, and every source is used", () => {
    const used = new Set();
    const check = (ids, where) => {
      expect(Array.isArray(ids) && ids.length > 0, `${where}: no sources`).toBe(true);
      for (const id of ids) {
        expect(SOURCE_IDS, `${where}: ${id}`).toContain(id);
        used.add(id);
      }
      expect(new Set(ids).size, `${where}: duplicates`).toBe(ids.length);
    };
    for (const id of SECTION_IDS) check(SECTION_SOURCES[id], `section ${id}`);
    for (const id of [...FIGURE_IDS, "hero"]) check(FIGURE_SOURCES[id], `figure ${id}`);
    expect(Object.keys(FIGURE_SOURCES).sort()).toEqual([...FIGURE_IDS, "hero"].sort());
    for (const item of MILESTONES) check(item.sources, `milestone ${item.id}`);
    for (const item of EVIDENCE) check(item.sources, `evidence ${item.id}`);
    for (const id of MYTH_IDS) check(MYTH_SOURCES[id], `myth ${id}`);
    for (const id of OBJECT_IDS) check(OBJECTS[id].sources, `object ${id}`);
    for (const id of ORBIT_PRESET_IDS) check(ORBIT_PRESETS[id].sources, `orbit ${id}`);
    for (const item of LADDER) if (!item.unit) check(item.sources, `ladder ${item.id}`);
    expect(SOURCE_IDS.filter((id) => !used.has(id)), "unused sources").toEqual([]);
  });

  test("a demo lists the sources of every object it shows", () => {
    const sourcesOf = (ids) => new Set(ids.flatMap((id) => OBJECTS[id].sources));
    for (const [figure, ids] of [["size", SIZE_PRESETS], ["tidal", TIDAL_PRESETS], ["kinds", KIND_EXAMPLES]]) {
      for (const id of sourcesOf(ids)) expect(FIGURE_SOURCES[figure], `${figure}: ${id}`).toContain(id);
    }
    for (const preset of Object.values(ORBIT_PRESETS)) for (const id of preset.sources) expect(FIGURE_SOURCES.orbit).toContain(id);
    for (const id of HAWKING_PRESETS) expect(OBJECT_IDS).toContain(id);
  });

  test("the objects' masses are the rounded values from the sources", () => {
    expect(OBJECTS.sun.massSolar).toBe(1);
    expect(OBJECTS.earth.massSolar).toBeCloseTo(3.0035e-6, 9);
    expect(OBJECTS.cygx1.massSolar).toBe(21.2);
    expect(OBJECTS.gw150914.massSolar).toBe(62);
    expect(OBJECTS.gw190521.massSolar).toBe(142);
    expect(OBJECTS.sgra.massSolar).toBe(4.3e6);
    expect(OBJECTS.m87.massSolar).toBe(6.5e9);
    expect(OBJECTS.ton618.massSolar).toBe(6.6e10);
    expect(OBJECTS.ton618.estimate).toBe(true);
    for (const id of OBJECT_IDS) expect(OBJECTS[id].massSolar >= SIZE_RANGE_SOLAR[0] && OBJECTS[id].massSolar <= SIZE_RANGE_SOLAR[1], id).toBe(true);
    expect(ORBIT_PRESETS.s2).toMatchObject({ period: 16.05, axis: 1030, eccentricity: 0.88 });
    expect(M_SUN).toBeCloseTo(1.98841e30, -26);
  });
});

test.describe("glossary", () => {
  test("at least 40 terms, each in both languages and tied to a section", () => {
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(40);
    expect(new Set(GLOSSARY.map((e) => e.id)).size).toBe(GLOSSARY.length);
    for (const entry of GLOSSARY) {
      expect(entry.id).toMatch(/^[a-z0-9-]+$/);
      expect(SECTION_IDS, entry.id).toContain(entry.section);
      for (const lang of UI_LANGS) {
        expect(entry[lang].term.length, `${entry.id} ${lang}`).toBeGreaterThan(1);
        expect(entry[lang].def.length, `${entry.id} ${lang}`).toBeGreaterThan(15);
        expect(entry[lang].def.endsWith("."), `${entry.id} ${lang}`).toBe(true);
      }
    }
    for (const lang of UI_LANGS) expect(new Set(GLOSSARY.map((e) => e[lang].term)).size, lang).toBe(GLOSSARY.length);
    for (const term of ["Svart hål", "Händelsehorisont", "Singularitet", "Schwarzschildradie", "Ackretionsskiva", "Gravitationsvågor", "Flyktfart", "Spagettifiering"]) {
      expect(GLOSSARY.some((e) => e.sv.term === term), term).toBe(true);
    }
  });

  test("search ignores case and diacritics, matches both languages and every word", () => {
    expect(fold("Händelsehorisont")).toBe("handelsehorisont");
    expect(fold("RÖNTGEN")).toBe("rontgen");
    expect(fold(null)).toBe("");
    expect(searchGlossary("", "en")).toHaveLength(GLOSSARY.length);
    expect(searchGlossary("handelsehorisont", "en").map((e) => e.id)).toEqual(["event-horizon"]);
    expect(searchGlossary("HÄNDELSEHORISONT", "sv").map((e) => e.id)).toContain("event-horizon");
    expect(searchGlossary("event horizon", "sv").map((e) => e.id)).toContain("event-horizon");
    expect(searchGlossary("rontgen", "sv").map((e) => e.id)).toContain("x-ray-binary");
    expect(searchGlossary("zzzz", "en")).toEqual([]);
    expect(searchGlossary("tunnel never", "en").map((e) => e.id)).toEqual(["wormhole"]);
    expect(searchGlossary("<img onerror=1>", "en")).toEqual([]);
    expect(searchGlossary("a".repeat(500), "en")).toEqual(searchGlossary("a".repeat(MAX_GLOSSARY_QUERY), "en"));
    expect(searchGlossary(undefined, "en")).toHaveLength(GLOSSARY.length);
  });

  test("results are sorted alphabetically in the chosen language (å, ä, ö last in Swedish)", () => {
    const en = searchGlossary("", "en").map((e) => e.en.term);
    expect(en).toEqual([...en].sort(new Intl.Collator("en", { sensitivity: "base" }).compare));
    const sv = searchGlossary("", "sv").map((e) => e.sv.term);
    expect(sv).toEqual([...sv].sort(new Intl.Collator("sv", { sensitivity: "base" }).compare));
    expect(sv.indexOf("Ackretionsskiva")).toBeLessThan(sv.indexOf("Bågsekund"));
    expect(sv.indexOf("Vitt hål")).toBeLessThan(sv.indexOf("Händelsehorisont") + sv.length); // a plain sanity check
  });
});

test.describe("URL hash", () => {
  test("a full link round-trips for every section's own settings", () => {
    expect(parseHash("#s=size&m=sgra").state).toMatchObject({ s: "size", m: "sgra" });
    expect(parseHash("#s=size&m=6.63").state.m).toBe(6.63);
    expect(parseHash("#s=size&m=-5.5").state.m).toBe(-5.5);
    expect(parseHash("#s=time&r=2").state).toMatchObject({ s: "time", r: 2 });
    expect(parseHash("#s=falling&t=m87").state.t).toBe("m87");
    expect(parseHash("#s=evidence&o=s2").state.o).toBe("s2");
    expect(parseHash("#s=evidence&p=16.05&a=1030&e=0.88").state).toMatchObject({ p: 16.05, a: 1030, e: 0.88 });
    expect(parseHash("#s=hawking&h=30.3").state.h).toBe(30.3);
    expect(formatHash({ ...defaultState(), s: "size", m: "sgra" })).toBe("#s=size&m=sgra");
    expect(formatHash({ ...defaultState(), s: "size", m: 6.633 })).toBe("#s=size&m=6.63");
    expect(formatHash({ ...defaultState(), s: "time", r: 2.5 })).toBe("#s=time&r=2.5");
    expect(formatHash({ ...defaultState(), s: "evidence", p: 16.05, a: 1030, e: 0.88 })).toBe("#s=evidence&p=16.05&a=1030&e=0.88");
    expect(formatHash({ ...defaultState(), s: "evidence", o: "s2", p: 1, a: 1, e: 0 })).toBe("#s=evidence&o=s2");
    expect(formatHash({ ...defaultState(), s: "hawking", h: 30.3 })).toBe("#s=hawking&h=30.3");
    for (const hash of ["#s=size&m=sgra", "#s=time&r=2.5", "#s=falling&t=m87", "#s=evidence&o=earth", "#s=evidence&p=16.05&a=1030&e=0.88", "#s=hawking&h=30.3"]) {
      expect(formatHash(parseHash(hash).state), hash).toBe(hash);
    }
  });

  test("settings of other sections are left out of a section's link", () => {
    expect(formatHash({ ...defaultState(), s: "what", m: "sgra", r: 2, t: "m87", o: "s2", h: 20 })).toBe("#s=what");
    expect(formatHash({ ...defaultState(), s: "glossary", m: "sgra" })).toBe("#s=glossary");
    expect(formatHash({ ...defaultState(), s: "nope" })).toBe("#s=what");
    expect(formatHash({ ...defaultState(), s: "time", r: 1e9 })).toBe("#s=time");
  });

  test("plain fragments are not state; unknown and invalid parts are ignored and reported", () => {
    expect(parseHash("")).toEqual({ state: defaultState(), given: [], invalid: [] });
    expect(parseHash("#main")).toEqual({ state: defaultState(), given: [], invalid: [] });
    expect(parseHash("#src-codata2018").invalid).toEqual([]);
    expect(parseHash(null).state).toEqual(defaultState());
    const bad = parseHash("#s=nope&m=1e5&r=abc&t=earth&o=s3&p=-1&a=0&e=0.99&h=50&x=1");
    expect(bad.state).toEqual(defaultState());
    expect(bad.given).toEqual([]);
    expect(bad.invalid).toEqual(["s", "m", "r", "t", "o", "p", "a", "e", "h", "x"]);
    const mixed = parseHash("#s=time&r=2&zzz=%3Cimg%3E");
    expect(mixed.state).toMatchObject({ s: "time", r: 2 });
    expect(mixed.invalid).toEqual(["zzz"]);
    expect(parseHash(`#s=size&m=${"9".repeat(200)}`).invalid).toEqual(["(too long)"]);
    expect(parseHash(`#${"a=".repeat(MAX_HASH)}`).invalid).toEqual(["(too long)"]);
    // A repeated key: the first one counts.
    expect(parseHash("#s=size&s=time").state.s).toBe("size");
    // Unknown keys are cut short in the report.
    expect(parseHash(`#${"k".repeat(60)}=1`).invalid[0]).toHaveLength(20);
    expect(parseHash("#__proto__=1&constructor=2").invalid).toEqual(["__proto__", "constructor"]);
    expect(Object.keys(parseHash("#__proto__=1").state)).toEqual(Object.keys(defaultState()));
  });

  test("numbers in a link are plain decimals inside the allowed ranges", () => {
    expect(parseDecimal("16.05", 0.001, 1e6)).toBe(16.05);
    for (const bad of ["", "1e3", "-1", "+1", " 1", "1.", ".5", "1,5", "0x1", "NaN", "12345678", "1.1234567", null, 5]) expect(parseDecimal(bad, 0, 1e9), String(bad)).toBe(null);
    expect(parseDecimal("0.0001", 0.001, 1e6)).toBe(null);
    expect(parseDecimal("2000000", 0.001, 1e6)).toBe(null);
    expect(parseMass("sun")).toBe("sun");
    expect(parseMass("gw150914")).toBe(null); // an object, but not one of the size demo's presets
    expect(parseMass("11")).toBe(11);
    expect(parseMass("-6")).toBe(-6);
    for (const bad of ["11.01", "-6.01", "6.633", "1e1", "", "constructor", null]) expect(parseMass(bad), String(bad)).toBe(null);
    expect(parseHash("#s=time&r=0.5").state.r).toBe(0.5); // inside the horizon is a valid setting: the page explains it
    expect(parseHash("#s=evidence&e=0.95").state.e).toBe(0.95);
    expect(parseHash("#s=evidence&e=0.96").invalid).toEqual(["e"]);
    expect(parseHash("#s=hawking&h=7.9").invalid).toEqual(["h"]);
  });
});

test.describe("stored progress", () => {
  test("round trip, scores and totals; the helpers return new objects", () => {
    let p = emptyProgress();
    const start = p;
    p = setAnswer(p, "what", 0, CONTENT.en.what.quiz[0].correct);
    p = setAnswer(p, "what", 1, (CONTENT.en.what.quiz[1].correct + 1) % 3);
    expect(start).toEqual(emptyProgress());
    expect(quizScore(p, "what")).toEqual({ total: 3, answered: 2, correct: 1 });
    expect(isDone(p, "what")).toBe(false);
    p = setAnswer(p, "what", 2, 0);
    expect(isDone(p, "what")).toBe(true);
    expect(summary(p)).toEqual({ sectionsDone: 1, sections: 10, quizCorrect: 1, quizAnswered: 3, quizTotal: QUIZ_TOTAL });
    const { status, progress } = parseProgress(serialiseProgress(p));
    expect(status).toBe("ok");
    expect(progress).toEqual(p);
    expect(JSON.parse(serialiseProgress(p)).v).toBe(1);
  });

  test("nothing stored, corrupt data and wrong shapes", () => {
    expect(parseProgress(null)).toEqual({ status: "none", progress: emptyProgress() });
    expect(parseProgress(undefined)).toEqual({ status: "none", progress: emptyProgress() });
    for (const raw of ["", "{", "null", "[]", "42", '"x"', '{"v":2,"quiz":{}}', '{"v":1,"quiz":[]}', '{"v":1}', '{"quiz":{}}', `{"v":1,"quiz":{},"x":"${"a".repeat(30_000)}"}`, 5, {}]) {
      expect(parseProgress(raw), String(raw).slice(0, 40)).toEqual({ status: "corrupt", progress: emptyProgress() });
    }
  });

  test("unknown ids and impossible answers are dropped, the rest is kept", () => {
    const raw = JSON.stringify({ v: 1, quiz: { "what.0": 1, "what.9": 0, "what.1": 7, "what.2": "1", "nope.0": 0, "what.0.1": 0, "constructor.0": 0, "__proto__.0": 0, "what.-1": 0, "what.1.5": 0, "myths.2": 0, "glossary.0": 0 }, extra: "<img>" });
    expect(parseProgress(raw)).toEqual({ status: "ok", progress: { quiz: { "what.0": 1 } } });
    expect(setAnswer(emptyProgress(), "what", 0, 5)).toEqual(emptyProgress());
    expect(setAnswer(emptyProgress(), "what", 12, 0)).toEqual(emptyProgress());
    expect(setAnswer(emptyProgress(), "nope", 0, 0)).toEqual(emptyProgress());
    expect(setAnswer(emptyProgress(), "constructor", 0, 0)).toEqual(emptyProgress());
    expect(optionCount("constructor", 0)).toBe(0);
    expect(optionCount("what", 0)).toBe(3);
    expect(optionCount("myths", 2)).toBe(0);
  });

  test("keys are namespaced", () => {
    expect(NS).toBe("sites.black-holes");
    for (const key of [KEYS.uiLang, KEYS.progress, KEYS.backup(1)]) expect(key.startsWith("sites.black-holes.")).toBe(true);
    expect(KEYS.backup(5)).not.toBe(KEYS.progress);
  });
});

test.describe("version tokens", () => {
  test("every own script and style is referenced with the current token", () => {
    const token = computeToken();
    expect(token).toMatch(/^[0-9a-f]{10}$/);
    const found = references();
    expect(found.length).toBeGreaterThan(30);
    for (const ref of found) expect(ref.token, `${ref.file} -> ${ref.target} (run: node sites/black-holes/tests/version.mjs --write)`).toBe(token);
    const html = source("index.html");
    expect(html).toContain(`style.css?v=${token}`);
    expect(html).toContain(`app.js?v=${token}`);
  });

  test("every script is reached from index.html, and nothing is imported from outside the folder", () => {
    const files = assetFiles();
    const reached = new Set(references().map((ref) => ref.target.replace("./", "")));
    for (const name of files) expect(reached.has(name), `${name} is not referenced`).toBe(true);
    for (const name of files.filter((n) => n.endsWith(".js"))) {
      const text = source(name);
      expect(text, name).not.toMatch(/from\s+["'](?!\.\/)[^"']+["']/);
      expect(text, name).not.toMatch(/import\s*\(/);
    }
  });
});

test.describe("colours", () => {
  const css = source("style.css");
  const block = (start) => {
    const from = css.indexOf(start);
    const open = css.indexOf("{", css.indexOf(":root", from));
    return Object.fromEntries([...css.slice(open, css.indexOf("}", open)).matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)].map((m) => [m[1], m[2]]));
  };
  const light = block(":root {");
  const dark = { ...light, ...block("@media (prefers-color-scheme: dark)") };
  const luminance = (hex) => {
    const channel = (i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  };
  const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  for (const [name, theme] of [["light", light], ["dark", dark]]) {
    test(`${name}: text at least 4.5:1, chart marks and control borders at least 3:1`, () => {
      for (const bg of ["--bg", "--surface", "--surface-2"]) {
        expect(contrast(theme["--fg"], theme[bg]), `fg on ${bg}`).toBeGreaterThanOrEqual(7);
        expect(contrast(theme["--muted"], theme[bg]), `muted on ${bg}`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(theme["--accent"], theme[bg]), `accent on ${bg}`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(theme["--bad"], theme[bg]), `bad on ${bg}`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(theme["--ok"], theme[bg]), `ok on ${bg}`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(theme["--warn"], theme[bg]), `warn on ${bg}`).toBeGreaterThanOrEqual(4.5);
        for (const c of ["--c1", "--c2", "--c3", "--line-strong"]) expect(contrast(theme[c], theme[bg]), `${c} on ${bg}`).toBeGreaterThanOrEqual(3);
      }
      expect(contrast(theme["--accent-fg"], theme["--accent"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme["--ok"], theme["--ok-bg"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme["--bad"], theme["--bad-bg"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme["--warn"], theme["--warn-bg"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme["--fg"], theme["--accent-soft"])).toBeGreaterThanOrEqual(7);
      expect(contrast(theme["--fg"], theme["--zone"])).toBeGreaterThanOrEqual(7);
      // The black disc is told from its background by its fill or by its outline.
      expect(Math.max(contrast(theme["--hole"], theme["--surface"]), contrast(theme["--hole-edge"], theme["--surface"]))).toBeGreaterThanOrEqual(3);
      // The curve and the marker on it are different colours and are also different shapes.
      expect(theme["--c1"]).not.toBe(theme["--c2"]);
    });
  }

  test("the hero illustration's colours stand out against its dark sky in both themes", () => {
    const sky = css.match(/\.hero-sky\s*\{\s*fill:\s*(#[0-9a-f]{6})/i)[1];
    const disk = css.match(/\.hero-disk\s*\{[^}]*stroke:\s*(#[0-9a-f]{6})/i)[1];
    expect(contrast(disk, sky)).toBeGreaterThanOrEqual(3);
  });
});

test.describe("source rules", () => {
  const scripts = assetFiles().filter((name) => name.endsWith(".js"));

  test("no HTML parsing, no eval, no dialogs, no network and no timers that run forever", () => {
    for (const name of scripts) {
      const text = source(name);
      expect(text, name).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|DOMParser/);
      expect(text, name).not.toMatch(/\beval\s*\(|new Function|setInterval/);
      expect(text, name).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|importScripts/);
      expect(text, name).not.toMatch(/window\.(alert|confirm|prompt)\s*\(|\balert\s*\(/);
      expect(text, name).not.toMatch(/\.style\s*=|setAttribute\(\s*["']style["']/);
    }
    const html = source("index.html");
    expect(html).toContain("default-src 'self'");
    expect(html).not.toMatch(/unsafe-inline|unsafe-eval|style=|onclick=|<style/);
    expect(html).toContain('href="../../"');
    expect(html).toContain('<html lang="en">');
  });

  test("storage is only touched in app.js, inside try/catch", () => {
    for (const name of scripts) {
      const count = (source(name).match(/localStorage|sessionStorage/g) ?? []).length;
      if (name === "app.js") expect(count).toBe(3);
      else expect(count, name).toBe(0);
    }
  });

  test("the only links out are the sources, and the one link to the sibling simulation", () => {
    for (const name of [...scripts, "index.html", "style.css"]) {
      const urls = source(name).match(/https?:\/\/[^\s"'`)<>]+/g) ?? [];
      if (name === "sources.js") {
        for (const url of urls) expect(SOURCE_HOSTS, url).toContain(new URL(url).host);
      } else if (name === "ui.js") {
        expect(urls).toEqual(["http://www.w3.org/2000/svg"]); // the SVG namespace, not a request
      } else {
        expect(urls, name).toEqual([]);
      }
    }
    const sibling = scripts.flatMap((name) => source(name).match(/\.\.\/[a-z-]+\//g) ?? []);
    expect(sibling).toEqual(["../black-hole-sim/"]);
  });

  test("nothing private or machine-specific is in any file", () => {
    const names = [...readdirSync(SITE).filter((n) => !n.startsWith(".") && n !== "tests"), ...readdirSync(new URL("tests/", SITE)).map((n) => `tests/${n}`)];
    const self = "tests/unit.spec.mjs";
    for (const name of names) {
      if (name === self) continue;
      const text = source(name);
      expect(text, name).not.toMatch(/\/tmp\/|\/home\/|\/root\/|scratchpad|session_[0-9A-Za-z]{6}|[\w.+-]+@[\w-]+\.[a-z]{2,}/);
      expect(text, name).not.toMatch(/\b(claude|anthropic|chatgpt|openai|gpt-\d|copilot|gemini|llm)\b/i);
      expect(text, name).not.toMatch(/(api[_-]?key|secret|password|bearer)\s*[:=]/i);
    }
  });
});
