// The facts, the models and the stored data, without a browser: every statement has a known label and
// source, later texts never count as evidence from the time, dates agree everywhere, both languages
// say the same numbers, and the travel times and runes agree with a second implementation (verify-facts.py).
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { CLAIMS, TOPICS, claimsAt } from "../claims.js";
import { FRAME_CAP_MS, RUN, advance, nextStop, previousStop, reached } from "../clock.js";
import { EVIDENCE, EVIDENCE_IDS, isNear } from "../evidence.js";
import { daySpan, fill, fixed, monthSpan, roughDays, roughKm } from "../format.js";
import { LEGS, PLACE_AT } from "../geo-routes.js";
import { GLOSSARY, searchGlossary } from "../glossary.js";
import { UI, pickUiLang } from "../i18n.js";
import { LEXICON } from "../lexicon.js";
import { MISSIONS } from "../missions.js";
import { MYTHS, VERDICTS } from "../myths.js";
import { PLACES } from "../places.js";
import { project } from "../projection.js";
import { QUESTIONS_ASKED, QUESTION_IDS } from "../questions.js";
import { QUESTIONS } from "../quiz.js";
import { DOTTED, ELDER, MAX_TEXT, RUNE_IDS, YOUNGER, canSpell, clean, hear, matches, parseRunes, spell, spellable, squeeze, units } from "../runes.js";
import { BUILD_STEPS, SHIPS } from "../ships.js";
import { DIRHAM, MAX_PIECES, ORE, TASK_IDS, balance, cut, heap, weigh } from "../silver.js";
import { HOW, SOURCES, SOURCE_IDS, sourceNumber } from "../sources.js";
import { COUNTED, SPELLINGS, TESTED } from "../spelling.js";
import { STONES } from "../stones.js";
import { emptyProgress, formatProgress, formatRunesSaved, parseProgress, parseRunesSaved, score, startRunes } from "../storage.js";
import { BORDERS, EVENTS, PERIOD } from "../timeline.js";
import { MAX_HASH, ROUTE_IDS, START, defaultState, formatHash, parseHash, plainTarget } from "../urlstate.js";
import { CHECKS, NIGHTS, PORTAGES, SHIP_IDS, SPEED, WINDS, at, between, runCheck, stopShares, voyage } from "../voyage.js";
import { computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, SITE), "utf8");
const FIXTURES = JSON.parse(read("tests/fixtures.json"));

/** Everything that carries evidence and sources, with its texts in both languages. */
const LABELLED = [
  ...CLAIMS.map((c) => ({ ...c, where: `claim ${c.id}`, en: [c.en], sv: [c.sv] })),
  ...EVENTS.map((e) => ({ ...e, where: `event ${e.id}`, en: [e.en], sv: [e.sv] })),
  ...MYTHS.map((m) => ({ ...m, where: `myth ${m.id}` })),
  ...QUESTIONS.map((q) => ({ ...q, where: `quiz ${q.id}`, en: [q.en.q, ...q.en.options, q.en.why], sv: [q.sv.q, ...q.sv.options, q.sv.why] })),
  ...Object.entries(PLACES).map(([id, p]) => ({ ...p, id, where: `place ${id}`, en: UI.en.places[id], sv: UI.sv.places[id] })),
];
/** The rest of the texts in both languages. */
const OTHER = [
  ...QUESTIONS_ASKED.map((q) => ({ where: `question ${q.id}`, en: Object.values(q.en), sv: Object.values(q.sv) })),
  ...GLOSSARY.map((g) => ({ where: `word ${g.id}`, en: [g.en.text], sv: [g.sv.text] })),
  ...STONES.map((x) => ({ where: `stone ${x.id}`, en: [x.en, x.noteEn], sv: [x.sv, x.noteSv] })),
  ...MISSIONS.map((m) => ({ where: `mission ${m.id}`, en: m.en, sv: m.sv })),
];

// --- Evidence -------------------------------------------------------------------------------------------------

test("every statement has at least one known label and one known source, and says something in both languages", () => {
  expect(LABELLED.length).toBeGreaterThan(220);
  const ids = new Set();
  for (const item of LABELLED) {
    expect(ids.has(item.where), `${item.where} twice`).toBe(false);
    ids.add(item.where);
    expect(item.evidence.length, item.where).toBeGreaterThan(0);
    for (const id of item.evidence) expect(EVIDENCE_IDS, `${item.where}: label ${id}`).toContain(id);
    expect(item.sources.length, item.where).toBeGreaterThan(0);
    for (const id of item.sources) expect(SOURCE_IDS, `${item.where}: source ${id}`).toContain(id);
    expect(item.en.length, item.where).toBe(item.sv.length);
    for (const [en, sv] of item.en.map((text, i) => [text, item.sv[i]])) {
      expect(typeof en === "string" && typeof sv === "string", item.where).toBe(true);
      expect(Boolean(en.trim()), `${item.where}: only in one language`).toBe(Boolean(sv.trim()));
    }
  }
  // Something that rests only on memory says so. (These three years were seen in search results: see the source.)
  const SEEN = [800, 907, 960];
  for (const item of LABELLED) {
    const onlyMemory = item.sources.every((id) => SOURCES.find((x) => x.id === id).how === "memory");
    if (onlyMemory && !SEEN.includes(item.year)) expect(item.memory, `${item.where} rests on memory`).toBe(true);
  }
});

test("later texts never count as evidence from the time itself", () => {
  // Written down more than a lifetime after what they tell of.
  const LATE = ["ari", "landnama", "vinlandsagas", "snorri", "codex", "ingvarsaga", "nestor", "john", "worm"];
  for (const id of LATE) expect(SOURCE_IDS, id).toContain(id);
  const using = LABELLED.filter((x) => x.sources.some((id) => LATE.includes(id)));
  expect(using.length).toBeGreaterThan(15);
  for (const item of using) {
    expect(item.evidence.some((id) => ["later", "research", "myth"].includes(id)), `${item.where} uses a later text`).toBe(true);
    expect(isNear(item.evidence), item.where).toBe(false);
  }
  // And whatever names a saga or Snorri as the one who tells it is not labelled as from the time.
  for (const c of CLAIMS.filter((x) => x.near)) expect(c.en, c.id).not.toMatch(/Snorri|the sagas? (say|tell)|according to Ari/i);
  // "Written at the time" needs a text from the time (or the runic database, for the stones).
  const WRITTEN = ["alcuin", "ulster", "bertin", "photius", "orosius", "rimbert", "widukind", "dai", "fadlan", "khordadbeh", "tartushi", "adam", "general", "world", "unesco", "price"];
  for (const item of LABELLED.filter((x) => x.evidence.includes("written"))) expect(item.sources.some((id) => WRITTEN.includes(id)), `${item.where}: ${item.sources}`).toBe(true);
  for (const item of LABELLED.filter((x) => x.evidence.includes("rune"))) expect(item.sources.some((id) => ["rundata", "raa", "natmus"].includes(id)), `${item.where}: ${item.sources}`).toBe(true);
  expect(EVIDENCE.filter((e) => e.near).map((e) => e.id)).toEqual(["arch", "rune", "written"]);
  // Every label has its own shape and word: colour is never needed.
  for (const key of ["shape", "en", "sv"]) expect(new Set(EVIDENCE.map((e) => e[key])).size).toBe(EVIDENCE.length);
});

test("the filter changes the picture for every question", () => {
  expect(QUESTION_IDS.length).toBeGreaterThanOrEqual(8);
  for (const q of QUESTIONS_ASKED) {
    const claims = claimsAt(q.id);
    expect(claims.length, q.id).toBeGreaterThanOrEqual(4);
    expect(claims.some((c) => c.near), `${q.id}: something is left`).toBe(true);
    expect(claims.some((c) => !c.near), `${q.id}: something disappears`).toBe(true);
    for (const lang of ["en", "sv"]) expect(q[lang].all).not.toBe(q[lang].near);
  }
  // The picture from the time itself does not lean on names that only later texts know.
  const vinland = QUESTIONS_ASKED.find((q) => q.id === "vinland");
  expect(`${vinland.en.near} ${vinland.sv.near}`).toContain("1021");
  for (const q of QUESTIONS_ASKED) expect(`${q.en.near} ${q.sv.near}`, q.id).not.toMatch(/Leif|Karlsefni|Yggdrasil|Ragnar|Ingólf|Balder|Ynglinga/);
});

test("every place for statements is used, and every source is used and says how it was seen", () => {
  const places = new Set([...QUESTION_IDS, ...ROUTE_IDS, ...SHIPS.map((x) => `ship-${x.id}`), "ship-more", "build", "runes", "misuse", "silver", ...TOPICS]);
  for (const c of CLAIMS) expect(places.has(c.place), `${c.id} at ${c.place}`).toBe(true);
  for (const place of places) expect(claimsAt(place).length, place).toBeGreaterThan(0);
  expect(claimsAt("build").length).toBe(BUILD_STEPS);
  const used = new Set([...LABELLED.flatMap((x) => x.sources), "vsm", "edberg", "naturalearth", "historiska", "general", "philippsen"]);
  for (const x of SOURCES) {
    expect(used.has(x.id), `source ${x.id} is never used`).toBe(true);
    expect(HOW, x.id).toContain(x.how);
    expect(sourceNumber(x.id)).toBe(SOURCE_IDS.indexOf(x.id) + 1);
    if (x.url) expect(x.url).toMatch(/^https:\/\/[\w./-]+/);
    if (x.note) expect(Boolean(x.note.en && x.note.sv), x.id).toBe(true);
  }
  for (const how of HOW) expect(Boolean(UI.en.how[how] && UI.sv.how[how])).toBe(true);
});

// --- The same facts everywhere -----------------------------------------------------------------------------------

test("dates agree between timeline, statements, myths, quiz, places and glossary", () => {
  const texts = [...LABELLED, ...OTHER].flatMap((x) => x.en.map((text, i) => ({ where: x.where, year: x.year, text: `${text} ${x.sv[i]}` })));
  const years = (text) => [...text.matchAll(/(?<![\d,.\u00a0 ]\d?|\d)(\d{3,4})(?![\d]|,\d|\s?(?:grams?|ton|sat|metres|meter|excavated|undersökta|graves|gravar|runes|runor|stones|stenar))/g)].map((m) => Number(m[1])).filter((n) => n > 600 && n < 1200);
  // What is named: the years that may stand beside it, and in how many places it must be found.
  const FACTS = [
    [/L’Anse aux Meadows/, [1021, 993], 3],
    [/Lindisfarne/, [793, 1066], 2],
    [/Oseberg/, [834], 2],
    [/Gokstad/, [890, 900], 2],
    [/\bRhos\b/, [839], 2],
    [/Stamford Bridge/, [1066, 793], 1],
    [/Ibn Fadlan/, [921, 922], 2],
    [/Ansgar/, [829, 852], 2],
    [/Harald (Bluetooth|Blåtand)/, [965], 2],
    [/Olof Skötkonung/, [995], 1],
    [/Salme/, [750], 1],
    [/Diamond Sutra/, [868], 1],
    [/Photius|Photios|Fotios/, [860], 1],
    [/Rurik/, [862], 1],
  ];
  for (const [name, allowed, least] of FACTS) {
    const found = texts.filter((x) => name.test(x.text));
    expect(found.length, String(name)).toBeGreaterThanOrEqual(least);
    for (const x of found) for (const year of [...years(x.text), ...(x.year ? [x.year] : [])]) expect(allowed, `${x.where}: ${year} beside ${name}`).toContain(year);
  }
  // A few single facts that stand in several files.
  const event = (id) => EVENTS.find((e) => e.id === id).year;
  expect([event("newfoundland"), event("lindisfarne"), event("stamford"), event("oseberg"), event("fadlan"), event("rhos")]).toEqual([1021, 793, 1066, 834, 922, 839]);
  expect(BORDERS.find((b) => /Lindisfarne/.test(b.en))).toMatchObject({ from: 793, to: 1066 });
  expect(UI.en.places.birka[1]).toContain(`${event("birka")}–${event("birkaend")}`);
  expect(GLOSSARY.find((g) => g.id === "birka").sv.text).toContain(`${event("birka")}–${event("birkaend")}`);
  expect(UI.en.places.paris[1]).toContain(String(event("paris")));
});

test("the timeline is in order, and covers what happened elsewhere too", () => {
  expect(EVENTS.length).toBeGreaterThanOrEqual(30);
  const all = EVENTS.map((e) => e.year);
  expect(all).toEqual([...all].sort((a, b) => a - b));
  for (const e of EVENTS) expect(e.year >= PERIOD[0] && e.year <= PERIOD[1] && ["north", "world"].includes(e.side), e.id).toBe(true);
  expect(EVENTS.filter((e) => e.side === "world").length).toBeGreaterThanOrEqual(8);
  expect(BORDERS.length).toBeGreaterThanOrEqual(3);
  expect(new Set(BORDERS.map((b) => `${b.from}-${b.to}`)).size).toBe(BORDERS.length);
});

test("both languages say the same numbers", () => {
  // Digits only, with separators taken away: "2,500" = "2 500", "0.5" = "0,5".
  const digits = (text) => [...text.replace(/kol-14/g, "").replace(/(\d)[,.\u00a0 ](?=\d)/g, "$1").matchAll(/\d+/g)].map((m) => m[0]).sort();
  for (const x of [...LABELLED, ...OTHER]) x.en.forEach((text, i) => {
    const [a, b] = [digits(text), digits(x.sv[i])];
    // "the 11th century" is "1000-talet": centuries are checked by moving them to the Swedish way.
    const en = [...text.matchAll(/(\d+)(?:st|nd|rd|th)(?: (?:and|to) (\d+)(?:st|nd|rd|th))?/g)];
    const moved = en.length ? digits(text.replace(/(\d+)(?:st|nd|rd|th)/g, (_, n) => `${(Number(n) - 1) * 100}`)) : a;
    expect(moved, `${x.where}: “${text}” / “${x.sv[i]}”`).toEqual(b);
  });
});

test("the two languages have the same words in the same places", () => {
  const compare = (a, b, path) => {
    expect(typeof a, path).toBe(typeof b);
    if (Array.isArray(a)) expect(a.length, path).toBe(b.length);
    if (typeof a === "object") {
      expect(Object.keys(a), path).toEqual(Object.keys(b));
      for (const key of Object.keys(a)) compare(a[key], b[key], `${path}.${key}`);
    } else {
      const holes = (text) => [...text.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
      expect(holes(a), path).toEqual(holes(b));
      if (a.replace(/\{\w+\}/g, "").match(/[a-z]{3,}/gi)?.length > 2 && !/places\.\w+\.0$/.test(path)) expect(a, `${path} is not translated`).not.toBe(b);
    }
  };
  compare(UI.en, UI.sv, "ui");
  expect(pickUiLang("sv", ["en"])).toBe("sv");
  expect(pickUiLang("xx", ["de-DE", "sv-SE"])).toBe("sv");
  expect(pickUiLang(null, ["de"])).toBe("en");
  // Every key that the page asks for is there.
  const keys = [...read("index.html").matchAll(/data-i18n(?:-label)?="(\w+)"/g)].map((m) => m[1]);
  expect(keys.length).toBeGreaterThan(60);
  for (const key of keys) expect(typeof UI.en[key], key).toBe("string");
});

test("no English words are left in the Swedish texts", () => {
  const walk = (value) => (typeof value === "string" ? [value] : Object.values(value).flatMap(walk));
  const texts = [...walk(UI.sv), ...[...LABELLED, ...OTHER].flatMap((x) => x.sv), ...SOURCES.flatMap((x) => (x.note ? [x.note.sv] : []))];
  for (const text of texts) expect(text.replace(/\{\w+\}/g, "")).not.toMatch(/\b(the|and|with|from|they|were|was|this|that|which|because|stone|ship|ships)\b(?!”)/i);
});

// --- Content that was asked for ------------------------------------------------------------------------------------

test("there is enough of everything", () => {
  expect(MYTHS.length).toBe(12);
  expect(MISSIONS.length).toBe(8);
  expect(QUESTIONS.length).toBe(12);
  expect(GLOSSARY.length).toBeGreaterThanOrEqual(35);
  expect(STONES.length).toBeGreaterThanOrEqual(10);
  expect(new Set(GLOSSARY.map((g) => g.id)).size).toBe(GLOSSARY.length);
  for (const m of MYTHS) expect(VERDICTS).toContain(m.verdict);
  for (const q of QUESTIONS) {
    expect(q.en.options.length, q.id).toBe(q.sv.options.length);
    expect(q.answer < q.en.options.length, q.id).toBe(true);
    expect(new Set(q.en.options).size).toBe(q.en.options.length);
  }
  // The right answer is not always in the same place.
  expect(new Set(QUESTIONS.map((q) => q.answer)).size).toBeGreaterThan(2);
  const html = read("index.html");
  for (const m of MISSIONS) expect(html, m.id).toContain(`id="${m.target}"`);
  for (const lang of ["en", "sv"]) {
    expect(searchGlossary("", lang).length).toBe(GLOSSARY.length);
    expect(searchGlossary("THRALL träl".split(" ")[lang === "sv" ? 1 : 0], lang).length).toBeGreaterThan(0);
    expect(searchGlossary("zzz", lang)).toEqual([]);
  }
  for (const [slug] of UI.en.more) expect(readdirSync(new URL("../", SITE)), slug).toContain(slug);
});

test("what is not known about a ship is said to be unknown, and never drawn as known", () => {
  for (const x of SHIPS) {
    expect(x.length > 10 && x.length < 40 && x.beam > 2 && x.beam < 7, x.id).toBe(true);
    for (const key of ["oars", "crew", "cargo", "sail"]) expect(x[key] === null || (Array.isArray(x[key]) ? x[key][0] > 0 && x[key][0] <= x[key][1] : x[key] > 0), `${x.id}.${key}`).toBe(true);
  }
  expect(SHIPS.find((x) => x.id === "oseberg").sail).toBeNull();
  expect(SHIPS.find((x) => x.id === "gokstad").sail).toBeNull();
});

// --- The travel-time model ---------------------------------------------------------------------------------------------

test("distances and times agree with a second implementation in Python", () => {
  expect(Object.keys(FIXTURES.km).sort()).toEqual([...ROUTE_IDS].sort());
  for (const [route, km] of Object.entries(FIXTURES.km)) {
    const legs = voyage({ route, ship: "long", wind: "fair", night: "harbour", portage: "drag" }).legs;
    expect(legs.length).toBe(km.length);
    legs.forEach((leg, i) => expect(leg.km, `${route} ${i}`).toBeCloseTo(km[i], 2));
  }
  let compared = 0;
  for (const route of ROUTE_IDS) for (const ship of SHIP_IDS) for (const wind of WINDS) for (const night of NIGHTS) for (const portage of PORTAGES) {
    const key = [route, ship, wind, night, portage].join("/");
    const { days } = voyage({ route, ship, wind, night, portage });
    days.forEach((d, i) => expect(d, key).toBeCloseTo(FIXTURES.days[key][i], 2));
    expect(days[0], key).toBeLessThan(days[1]);
    compared += 1;
  }
  expect(compared).toBe(Object.keys(FIXTURES.days).length);
  for (const ratio of Object.values(FIXTURES.ellipsoid)) expect(Math.abs(ratio - 1)).toBeLessThan(0.005);
});

test("the model behaves as it should, and fits what was written down", () => {
  const go = (extra) => voyage({ route: "atlantic", ship: "cargo", wind: "fair", night: "harbour", portage: "drag", ...extra }).days;
  for (const i of [0, 1]) {
    expect(go({ wind: "mixed" })[i]).toBeGreaterThan(go({})[i]);
    expect(go({ wind: "against" })[i]).toBeGreaterThan(go({ wind: "mixed" })[i]);
    expect(go({ night: "through" })[i]).toBeLessThan(go({})[i]);
    expect(go({ ship: "long" })[i]).toBeLessThan(go({})[i]);
  }
  for (const ship of SHIP_IDS) for (const wind of WINDS) expect(SPEED[ship][wind][0]).toBeLessThan(SPEED[ship][wind][1]);
  expect(CHECKS.map((c) => c.id)).toEqual(["wulfstan", "ohthere1", "ohthere2", "stallion"]);
  for (const check of CHECKS) expect(runCheck(check).fits, check.id).toBe(true);
  // Well-known distances: Stockholm–Istanbul about 2,170 km, Bergen–Reykjavik about 1,460 km.
  expect(Math.abs(between([18.07, 59.33], [28.98, 41.01]) - 2170)).toBeLessThan(25);
  expect(Math.abs(between([5.32, 60.39], [-21.94, 64.15]) - 1465)).toBeLessThan(25);
});

test("routes hang together: each leg starts where the last one ended, at a place with a name", () => {
  for (const [route, legs] of Object.entries(LEGS)) {
    legs.forEach((leg, i) => {
      expect(["sea", "up", "down", "portage", "land"]).toContain(leg.kind);
      for (const id of [leg.from, leg.to]) expect(Boolean(UI.en.places[id] && UI.sv.places[id] && PLACES[id]), id).toBe(true);
      if (i) expect(leg.from, route).toBe(legs[i - 1].to);
      if (i) expect(between(leg.line[0], legs[i - 1].line.at(-1)), `${route} ${leg.from}`).toBeLessThan(1);
      if (PLACE_AT[leg.to]) expect(between(leg.line.at(-1), PLACE_AT[leg.to]), `${route} ${leg.to}`).toBeLessThan(40);
      for (const point of leg.line) for (const v of project(point)) expect(Math.abs(v)).toBeLessThan(800);
    });
  }
  expect(LEGS.volga.at(-1).to).toBe("baghdad");
  expect(LEGS.atlantic.at(-1).to).toBe("lanse");
  // The projection keeps north up and east to the right near the middle.
  expect(project([5, 70])[1]).toBeLessThan(project([5, 40])[1]);
  expect(project([30, 55])[0]).toBeGreaterThan(project([0, 55])[0]);
});

test("the ship goes from the first stop to the last, and never beyond", () => {
  for (const route of ROUTE_IDS) {
    const settings = { ...START.voyage, route };
    const shares = stopShares(settings);
    expect(shares.length).toBe(LEGS[route].length + 1);
    expect([shares[0], shares.at(-1)]).toEqual([0, 1]);
    shares.forEach((x, i) => i && expect(x).toBeGreaterThan(shares[i - 1]));
    const total = voyage(settings).days;
    expect(at(settings, 0).point).toEqual(LEGS[route][0].line[0]);
    expect(between(at(settings, 1).point, LEGS[route].at(-1).line.at(-1))).toBeLessThan(0.01);
    at(settings, 1).days.forEach((d, i) => expect(d).toBeCloseTo(total[i], 6));
    let last = -1;
    for (let share = 0; share <= 1; share += 0.05) {
      const [low, high] = at(settings, share).days;
      expect(low).toBeGreaterThanOrEqual(last);
      expect(high).toBeGreaterThanOrEqual(low);
      last = low;
    }
    for (const bad of [NaN, -3, 7, undefined, Infinity]) for (const v of at(settings, bad).point) expect(Number.isFinite(v)).toBe(true);
  }
  const shares = [0, 0.4, 1];
  expect([nextStop(shares, 0), nextStop(shares, 0.4), nextStop(shares, 1)]).toEqual([0.4, 1, 1]);
  expect([previousStop(shares, 1), previousStop(shares, 0.4), previousStop(shares, 0)]).toEqual([0.4, 0, 0]);
  expect([reached(shares, 0.39), reached(shares, 0.4), reached(shares, 1)]).toEqual([0, 1, 2]);
  expect(advance(0, 60000)).toBeCloseTo(FRAME_CAP_MS / 1000 / RUN, 9);
  for (const bad of [NaN, -5, "9", null, Infinity]) expect(advance(0.5, bad)).toBe(0.5);
  expect(advance(0.9999, 100)).toBe(1);
});

test("numbers are rounded as coarsely as a guess deserves, and never read NaN", () => {
  expect([0.2, 1.3, 7.4, 23, 143].map(roughDays)).toEqual([0.5, 1.5, 7, 25, 140]);
  expect(daySpan([6.1, 15.8], "sv").replace(/\u2060/g, "")).toBe("6–16\u00a0dygn");
  expect(daySpan([120, 900], "en")).toBe("120\u00a0days – more than a year");
  expect(daySpan([1, 1], "en")).toBe("1\u00a0day");
  expect(monthSpan([90, 310], "sv").replace(/\u2060/g, "")).toBe("3–10\u00a0månader");
  expect(monthSpan([3, 20], "en")).toBe("");
  expect(roughKm(3752, "en")).toBe("3,800\u00a0km");
  expect([fixed(NaN, "sv"), fixed(Infinity, "en"), roughKm(NaN, "sv")]).toEqual(["–", "–", "–"]);
  expect(fill("{a} {b}", { a: 1 })).toBe("1 {b}");
});

// --- Runes ------------------------------------------------------------------------------------------------------------------

test("the rows are right: 16 runes and 24 runes, and every rune can stand for something", () => {
  expect(RUNE_IDS.join("")).toBe("fuþorkhniastbmlR");
  expect(ELDER.map((r) => r.id).join("")).toBe("fuþarkgwhnijïpzstbemlŋdo");
  for (const r of YOUNGER) expect(r.sounds.length, r.id).toBeGreaterThan(0);
  for (const [id, d] of Object.entries(DOTTED)) expect(RUNE_IDS, id).toContain(d.of);
  // The two directions agree: a rune that is used for a sound is listed with that sound (single letters).
  for (const sound of "fþrkhnasbmltdpgui") for (const { runes, why } of units(sound)[0].options) {
    if (runes.length !== 1 || !RUNE_IDS.includes(runes) || why === "late") continue;
    const listed = YOUNGER.find((r) => r.id === runes).sounds;
    if (!listed.includes(sound)) expect(["nasal", "voice", "one", "end", "vowel"], `${sound} → ${runes}`).toContain(why);
  }
  for (const lang of ["en", "sv"]) for (const why of new Set("aæeiouyøþðvgkdtpbfszxmnlrRh".split("").flatMap((x) => units(x)[0].options.map((o) => o.why)))) expect(typeof UI[lang].whys[why], why).toBe("string");
});

test("the transliterator allows what carvers really wrote (published transliterations)", () => {
  const { sample, stones, counted } = FIXTURES.runes;
  expect(counted).toEqual({ ...COUNTED });
  expect(sample.length).toBe(400);
  const plain = (word) => word.replace(/[œǫáéíóúýwj]/g, (c) => ({ œ: "ø", ǫ: "o", á: "a", é: "e", í: "i", ó: "o", ú: "u", ý: "y", w: "v", j: "i" })[c]);
  const inside = sample.filter(([, runes, word]) => canSpell(units(plain(word)), runes.replace(/A/g, "a").replace(/O/g, "o").replace(/p/g, "b")) || canSpell(units(plain(word)), runes)).length / sample.length;
  // The page says how often this works in all pairs; the sample must agree with that.
  expect(Math.abs(inside - TESTED.inside)).toBeLessThan(0.05);
  expect(TESTED.inside).toBeGreaterThan(0.8);
  // The words that the page shows from the stones stand next to each other in the published text.
  for (const x of STONES) {
    const want = x.words.map(([runes]) => runes).join(" ").replace(/[:·]/g, " ");
    expect(stones[x.signum].some((text) => ` ${text} `.includes(` ${want} `)), `${x.signum}: ${want}`).toBe(true);
    for (const w of x.words) expect(w.length, x.signum).toBe(4);
  }
  const words = STONES.flatMap((x) => x.words);
  expect(words.filter(([runes, normal]) => spellable(normal, runes)).length / words.length).toBeGreaterThan(0.75);
  for (const w of LEXICON) expect(canSpell(w.units, w.runes), `${w.word} = ${w.runes} (${w.signum})`).toBe(true);
  for (const w of SPELLINGS) expect(w.top.reduce((sum, [, n]) => sum + n, 0)).toBeLessThanOrEqual(w.total);
});

test("one spelling, many sounds: the answers are lists, not certainties", () => {
  const king = spell("kunungR".toLowerCase().replace(/r$/, "r"));
  expect(king.ways).toBeGreaterThan(5);
  expect(canSpell(units("kunungR"), "kunukR")).toBe(true);
  expect(matches("kunukR", LEXICON).map((w) => w.word)).toContain("kunungR");
  expect(hear("kunukR").ways).toBeGreaterThan(50);
  expect(spell("Sigrid").guess).toBe("sikrit");
  expect(spell("Gudrun").guess).toBe("kutrun");
  expect(spell("Åsa").sounds).toBe("asa");
  expect(spell("Harald").guess).toMatch(/^haral/);
  expect(canSpell(units("sun"), "faþur")).toBe(false);
  expect(canSpell(units("stæin"), "stain") && canSpell(units("stæin"), "stin") && canSpell(units("stæin"), "sten")).toBe(true);
  expect(squeeze("allan")).toBe("alan");
  expect(clean("Åke & Ylva 7 ❤").words).toEqual(["Åke", "Ylva"]);
  expect(clean("Åke & Ylva 7").dropped).toEqual(["&", "7"]);
  expect(clean("x".repeat(500)).words[0].length).toBe(MAX_TEXT);
  expect(clean(null).words).toEqual([]);
  expect(parseRunes("ᚴᚢᚾᚢᚴᛦ").runes).toBe("kunukR");
  expect(parseRunes("ᛅᚢᚴ ·stain").runes).toBe("auk stain");
  expect(parseRunes("dag<b>")).toEqual({ runes: "tagb", changed: [{ from: "d", to: "t" }] });
});

test("long and hostile text takes no time", () => {
  const start = performance.now();
  for (const text of ["a".repeat(60), "ng".repeat(30), "æi".repeat(30), "au".repeat(30), "iæ".repeat(30)]) {
    const s = spell(text);
    expect(s.ways).toBeLessThanOrEqual(1e6);
    for (let i = 0; i < 40; i += 1) canSpell(s.units, s.guess);
    matches("a".repeat(60), LEXICON);
  }
  // Far longer than the page lets anybody write: the work grows with the length, not faster.
  const cost = (n) => {
    const list = units("anda".repeat(n));
    const runes = "ant".repeat(n);
    const t = performance.now();
    for (let i = 0; i < 5; i += 1) canSpell(list, runes);
    return performance.now() - t;
  };
  cost(500);
  expect(cost(4000)).toBeLessThan(2000);
  expect(performance.now() - start).toBeLessThan(6000);
});

// --- Silver --------------------------------------------------------------------------------------------------------------------

test("the scales can always be made even, and cutting never changes the weight", () => {
  expect(ORE).toBeCloseTo(26.25, 9);
  expect(DIRHAM).toBe(2.97);
  for (const task of TASK_IDS) for (let seed = 1; seed <= 25; seed += 1) {
    expect(heap(task, seed)).toEqual(heap(task, seed));
    let pieces = heap(task, seed);
    const sum = pieces.reduce((n, p) => n + p.grams, 0);
    // Try every choice of pieces; when none is even, cut the largest one and try again.
    const even = () => {
      for (let mask = 1; mask < 2 ** pieces.length; mask += 1) {
        const chosen = new Set(pieces.filter((_, i) => mask & (1 << i)).map((p) => p.id));
        if (balance(weigh(pieces, chosen), task).state === "even") return true;
      }
      return false;
    };
    let cuts = 0;
    while (!even() && cuts < 4) {
      pieces = cut(pieces, [...pieces].sort((a, b) => b.grams - a.grams)[0].id);
      cuts += 1;
    }
    expect(cuts, `${task} ${seed}`).toBeLessThan(4);
    const more = cut(pieces, pieces[0].id);
    expect(more.length).toBe(pieces.length + 1);
    pieces = more;
    expect(pieces.reduce((n, p) => n + p.grams, 0)).toBeCloseTo(sum, 6);
    expect(pieces.length).toBeLessThanOrEqual(MAX_PIECES);
  }
  expect(balance(0, "ore").state).toBe("light");
  expect(balance(500, "ore")).toMatchObject({ tilt: 1, state: "heavy" });
});

// --- Links and stored data --------------------------------------------------------------------------------------------------------

test("links: every state survives the trip, and what is wrong is ignored and reported", () => {
  expect(formatHash(defaultState())).toBe("");
  const state = { ...defaultState(), voyage: { route: "volga", ship: "long", wind: "against", night: "through", portage: "change" }, only: true, stone: "u112", question: "gods" };
  const hash = formatHash(state);
  expect(hash.length).toBeLessThan(MAX_HASH);
  expect(parseHash(hash)).toEqual({ state, invalid: [], plain: false });
  expect(parseHash("#r=moon&w=fair")).toMatchObject({ invalid: ["r"], state: { voyage: { route: "dnieper", wind: "fair" } } });
  expect(parseHash("#r=__proto__&stone=constructor&q=toString").state).toBeNull();
  expect(parseHash("#<img>=1").invalid[0]).not.toContain("<");
  expect(parseHash(`#r=volga&${"x".repeat(300)}`).state).toBeNull();
  expect(parseHash("#quiz")).toEqual({ state: null, invalid: [], plain: true });
  expect([plainTarget("#quiz"), plainTarget("#<b>"), plainTarget("")]).toEqual(["quiz", null, null]);
  // The reader's own words are never in a link.
  expect(formatHash({ ...state, runes: { to: "hemligt" } })).toBe(hash);
});

test("stored data is checked, and what is broken is reported", () => {
  expect(parseProgress(null)).toEqual({ status: "none", value: emptyProgress() });
  const good = { answers: { saga: 1 }, missions: ["filter"] };
  expect(parseProgress(formatProgress(good))).toEqual({ status: "ok", value: good });
  expect(parseProgress('{"v":1,"answers":{"saga":99,"zzz":1},"missions":["nope"]}').value).toEqual(emptyProgress());
  for (const bad of ["", "{", "[]", "null", '{"v":2}', '{"v":1,"answers":[],"missions":[]}', "x".repeat(9000)]) expect(parseProgress(bad), bad.slice(0, 20)).toEqual({ status: "corrupt", value: emptyProgress() });
  const mine = { direction: "from", style: "short", to: "Ylva", from: "ulfr" };
  expect(parseRunesSaved(formatRunesSaved(mine))).toEqual({ status: "ok", value: mine });
  for (const bad of ["{", '{"v":1}', JSON.stringify({ v: 1, ...mine, to: "x".repeat(61) }), JSON.stringify({ v: 1, ...mine, style: "bold" })]) expect(parseRunesSaved(bad)).toEqual({ status: "corrupt", value: startRunes() });
  expect(score({ saga: 1, horns: 0, zzz: 1 }).total).toBe(12);
  expect(score({ saga: 1 })).toMatchObject({ answered: 1, correct: 1 });
});

// --- The files ----------------------------------------------------------------------------------------------------------------------

test("every reference to an own script or style carries the current version", () => {
  const token = computeToken();
  const refs = references();
  expect(refs.length).toBeGreaterThan(40);
  for (const ref of refs) expect(ref.token, `${ref.file} → ${ref.target}: run node sites/viking-age/tests/version.mjs --write`).toBe(token);
});

test("the page is plain: a strict policy, no inline code, no markup from data, nothing private", () => {
  const html = read("index.html");
  expect(html).toContain("default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'");
  expect(html).not.toMatch(/<style|\sstyle=|\son\w+=|<script(?![^>]*src=)/i);
  for (const name of readdirSync(SITE).filter((n) => /\.(js|css|html|json)$/.test(n))) {
    const text = read(name);
    expect(text, name).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/);
    expect(text, name).not.toMatch(/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource/);
    expect(text, name).not.toMatch(/\/(?:home|tmp|root|Users)\/|[\w.]+@[\w-]+\.\w+/);
    expect(text, name).not.toMatch(/style\.(?!setProperty)\w+\s*=/);
  }
  expect(html).toContain('<html lang="en">');
  expect(html).toContain('href="../../"');
});
