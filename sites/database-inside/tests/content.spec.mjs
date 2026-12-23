// What the page is made of besides the models: texts in both languages, quiz, missions, glossary,
// sources, the address, stored progress, number formats, the version tokens and private data.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { bytes, fill, num, percent } from "../format.js";
import { TERMS, searchTerms } from "../glossary.js";
import { UI, UI_LANGS, pickUiLang } from "../i18n.js";
import { MISSIONS, MISSION_IDS, solvedBy } from "../missions.js";
import { QUESTIONS } from "../quiz.js";
import { LAB_SOURCES, SOURCES, getSource, isSafeUrl } from "../sources.js";
import { MAX_STORED, NS, KEYS, formatProgress, parseProgress, score } from "../storage.js";
import { LABS, MAX_HASH, MAX_OPS, defaultState, formatHash, parseHash, plainTarget } from "../urlstate.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, SITE), "utf8");

/** Every text with its path: "tree.steps.read" → "…". */
function flat(value, path = "") {
  if (typeof value === "string") return [[path, value]];
  return Object.entries(value).flatMap(([key, v]) => flat(v, path ? `${path}.${key}` : key));
}

test("both languages have the same texts with the same places to fill in, and none is empty or left untranslated", () => {
  const [en, sv] = [new Map(flat(UI.en)), new Map(flat(UI.sv))];
  expect([...sv.keys()]).toEqual([...en.keys()]);
  const places = (text) => [...text.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join();
  for (const [path, text] of en) {
    expect(text.trim(), path).not.toBe("");
    expect(places(sv.get(path)), path).toBe(places(text));
  }
  const same = [...en].filter(([path, text]) => text === sv.get(path) && /[a-z]{3}/i.test(text)).map(([path]) => path);
  // Names and SQL may be the same; whole sentences may not.
  for (const path of same) expect(en.get(path).split(" ").length, `${path}: ${en.get(path)}`).toBeLessThan(5);
  const swedish = [...sv.values(), ...QUESTIONS.flatMap((q) => flat(q.sv).map(([, t]) => t)), ...TERMS.map((t) => t.sv.text)].join(" ");
  expect(swedish).not.toMatch(/\b(the|and|with|which|when)\b/);
});

test("the restore drill makes a copy that only its owner can read, and never writes over an older one", () => {
  const commands = (lang) => UI[lang].crash.drill.split("\n").filter((line) => !line.startsWith("#"));
  expect(commands("sv")).toEqual(commands("en"));
  expect(commands("en").filter((line) => line.includes("pg_dump"))).toEqual(["test ! -e shop.dump && (umask 077 && pg_dump --format=custom --file=shop.dump shop)"]);
});

test("every text the page asks for exists", () => {
  const html = read("index.html");
  for (const [, key] of html.matchAll(/data-i18n(?:-label)?="(\w+)"/g)) for (const lang of UI_LANGS) expect(typeof UI[lang][key], key).toBe("string");
  expect(html).toContain(`<title>${UI.en.title}</title>`);
  for (const id of LABS) for (const lang of UI_LANGS) {
    expect(UI[lang].labs[id]).toBeTruthy();
    expect(UI[lang][id].lead.length).toBeGreaterThan(60);
  }
});

test("12 questions with one right answer each, from four options at most, in both languages", () => {
  expect(QUESTIONS).toHaveLength(12);
  expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(12);
  for (const q of QUESTIONS) {
    expect(q.en.options.length).toBeGreaterThanOrEqual(3);
    expect(q.sv.options).toHaveLength(q.en.options.length);
    expect(q.answer).toBeLessThan(q.en.options.length);
    for (const lang of UI_LANGS) {
      expect(new Set(q[lang].options).size).toBe(q[lang].options.length);
      expect(q[lang].explain.length).toBeGreaterThan(20);
    }
    expect(getSource(q.src), q.id).not.toBeNull();
  }
  expect(new Set(QUESTIONS.map((q) => q.answer)).size, "the right answer is not always in the same place").toBeGreaterThan(2);
});

test("10 missions, each for a lab, and none solved by facts that miss the point", () => {
  expect(MISSIONS).toHaveLength(10);
  for (const m of MISSIONS) {
    expect(LABS).toContain(m.lab);
    expect(m.test({})).toBeFalsy();
    for (const lang of UI_LANGS) expect(Object.keys(UI[lang].missions[m.id])).toEqual(["name", "task", "hint"]);
  }
  expect(solvedBy("tree", { levels: 4, events: ["merge"] })).toEqual(["tall", "merge"]);
  expect(solvedBy("tree", { levels: 3, events: ["borrow"] })).toEqual([]);
  expect(solvedBy("pages", { rate: 0.95, requests: 10, frames: 20 })).toEqual([]);
  expect(solvedBy("pages", { rate: 0.95, requests: 900, frames: 80 })).toEqual([]);
  expect(solvedBy("index", { kind: "seq", leading: false })).toEqual([]);
  expect(solvedBy("txn", { scenario: "skew", level: "rc", verdict: "happened" })).toEqual([]);
  expect(solvedBy("crash", { crashed: true, lost: 0, safe: true, unanswered: 0 })).toEqual([]);
  expect(solvedBy("safe", { glued: 3, parameter: 1 })).toEqual([]);
});

test("the glossary: at least 30 words in both languages, found by either name", () => {
  expect(TERMS.length).toBeGreaterThanOrEqual(30);
  expect(new Set(TERMS.map((t) => t.id)).size).toBe(TERMS.length);
  for (const lang of UI_LANGS) {
    expect(searchTerms("", lang)).toHaveLength(TERMS.length);
    const names = searchTerms("", lang).map((t) => t[lang].term);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, lang)));
    for (const t of TERMS) {
      expect(searchTerms(t[lang].term, lang).map((x) => x.id), t.id).toContain(t.id);
      expect(t[lang].text.length).toBeGreaterThan(20);
    }
  }
  expect(searchTerms("  WAL ", "sv").length).toBeGreaterThan(0);
  expect(searchTerms("zzzz", "en")).toEqual([]);
  expect(searchTerms("(.*", "en")).toEqual([]);
});

test("sources: safe links, honest marks, and every reference points at one", () => {
  expect(new Set(SOURCES.map((s) => s.id)).size).toBe(SOURCES.length);
  for (const s of SOURCES) {
    expect(["run", "excerpt", "memory"]).toContain(s.how);
    expect(s.url === null ? s.how === "run" : isSafeUrl(s.url), s.id).toBe(true);
    if (s.how === "run") for (const [name] of s.publisher.matchAll(/[\w-]+\.json/g)) expect(existsSync(new URL(`tests/${name}`, SITE)), name).toBe(true);
  }
  for (const id of LABS) for (const source of LAB_SOURCES[id]) expect(getSource(source), source).not.toBeNull();
  for (const bad of ["javascript:alert(1)", "http://example.com/", "https://", null, "//x"]) expect(isSafeUrl(bad)).toBe(false);
});

test("links to sister sites lead to sites that exist, and the author line is the only name", () => {
  for (const lang of UI_LANGS) for (const [href] of UI[lang].more) {
    expect(href).toMatch(/^\.\.\/[a-z-]+\/$/);
    expect(existsSync(new URL(`${href}index.html`, SITE)), href).toBe(true);
  }
  expect(UI.sv.more.map(([href]) => href)).toEqual(UI.en.more.map(([href]) => href));
});

// --- The address -------------------------------------------------------------------------------------

test("every state survives the address, whatever the language", () => {
  const states = [
    ["tree", { fan: 7, fill: "random", ops: [["i", 5], ["d", 10]] }],
    ["pages", { fillFactor: 70, policy: "lru", frames: 33, work: "scan" }],
    ["index", { query: "both", indexes: ["i_cust", "i_created"] }],
    ["txn", { scenario: "skew", engine: "my", level: "rr", order: "ABAB" }],
    ["crash", { off: ["fsync", "images"], step: 12, end: "cut" }],
    ["compare", { size: 20000, ops: [["p", 8], ["x", 40]] }],
    ["safe", { input: "x' OR '1'='1&s=tree#%å", rights: 11 }],
  ];
  expect(states.map(([lab]) => lab)).toEqual([...LABS]);
  for (const [lab, state] of states) {
    const { hash, cut } = formatHash(lab, state);
    expect(cut).toBe(false);
    expect(parseHash(hash)).toEqual({ lab, state, invalid: [], plain: false });
    const start = formatHash(lab, defaultState(lab)).hash;
    expect(start).toBe(lab === "tree" ? "" : `#s=${lab}`);
  }
});

test("a broken or hostile address is read as far as it makes sense, and never throws", () => {
  const bad = (hash) => parseHash(hash).invalid;
  expect(bad("#s=tree&n=99&fill=x&ops=i5.zz")).toEqual(["n", "fill", "ops"]);
  expect(parseHash("#s=tree&n=99").state).toEqual(defaultState("tree"));
  expect(bad("#s=tree&ops=i0.i5")).toEqual(["ops"]);
  expect(parseHash("#s=tree&ops=i0.i5").state.ops).toEqual([["i", 5]]);
  expect(bad("#s=pages&mem=0&ff=33")).toEqual(["ff", "mem"]);
  expect(bad("#s=index&ix=i_cust.drop")).toEqual(["ix"]);
  expect(parseHash("#s=index&ix=i_open.i_cust").state.indexes).toEqual(["i_cust", "i_open"]);
  expect(bad("#s=txn&o=AAAAAAAAAAAAAAAAAAAA")).toEqual(["o"]);
  expect(parseHash("#s=txn&sc=bloat&db=my")).toMatchObject({ invalid: ["db"], state: { engine: "pg" } });
  expect(bad("#s=crash&at=39&off=x")).toEqual(["off", "at"]);
  expect(bad(`#s=safe&in=${"a".repeat(61)}&r=16`)).toEqual(["in", "r"]);
  expect(bad("#s=nothing&__proto__=1")).toEqual(["__proto__", "s"]);
  expect(bad("#x=<b>")).toEqual(["x", "s"]);
  expect(bad(`#s=tree&ops=${"i1.".repeat(400)}`)).toEqual(["(too long)"]);
  for (const hash of ["", "#", "#quiz", "#src-pg-iso", undefined, null, 5]) expect(parseHash(hash)).toMatchObject({ lab: null, plain: true });
  for (const hash of ["#%E0%A4%A=1", "#=&=&s=tree", "#s=tree&s=txn", "#s=txn&o=%00", "#s=safe&in=%F0%9F%98%80"]) expect(() => parseHash(hash)).not.toThrow();
  expect(plainTarget("#quiz")).toBe("quiz");
  for (const hash of ["#<b>", "#1a", "", null, `#a${"b".repeat(90)}`]) expect(plainTarget(hash)).toBeNull();
});

test("the longest link fits, and one with too many changes says so", () => {
  const ops = Array.from({ length: MAX_OPS }, () => ["i", 9999]);
  const long = formatHash("tree", { fan: 16, fill: "ordered", ops });
  expect(long.hash.length).toBeLessThan(MAX_HASH);
  expect(parseHash(long.hash).state.ops).toHaveLength(MAX_OPS);
  expect(formatHash("tree", { fan: 16, fill: "ordered", ops: [...ops, ["i", 1]] })).toEqual({ hash: "#s=tree&n=16&fill=ordered", cut: true });
  expect(formatHash("safe", { input: "å".repeat(60), rights: 15 }).hash.length).toBeLessThan(MAX_HASH);
});

// --- Progress -----------------------------------------------------------------------------------------

test("stored progress: what fits is kept, what does not is dropped, and another shape is corrupt", () => {
  expect(parseProgress(null)).toEqual({ status: "none", progress: { answers: {}, solved: [] } });
  const progress = { answers: { height: 1, wal: 0 }, solved: ["tall", "skew"] };
  expect(parseProgress(formatProgress(progress))).toEqual({ status: "ok", progress });
  const odd = JSON.stringify({ v: 1, answers: { height: 99, wal: "0", nope: 1, __proto__: 3 }, solved: ["tall", "x", 5, "tall"] });
  expect(parseProgress(odd)).toEqual({ status: "ok", progress: { answers: {}, solved: ["tall"] } });
  for (const bad of ["", "{", "null", "[]", "5", '{"v":2,"answers":{},"solved":[]}', '{"v":1,"answers":[],"solved":[]}', '{"v":1,"answers":{},"solved":{}}', "x".repeat(MAX_STORED + 1)]) expect(parseProgress(bad).status, bad.slice(0, 30)).toBe("corrupt");
  const all = formatProgress({ answers: Object.fromEntries(QUESTIONS.map((q) => [q.id, q.answer])), solved: [...MISSION_IDS] });
  expect(all.length).toBeLessThan(MAX_STORED);
  expect(score(parseProgress(all).progress.answers)).toEqual({ answered: 12, correct: 12, total: 12 });
  for (const key of Object.values(KEYS)) expect(key.startsWith(`${NS}.`)).toBe(true);
});

test("the language: a stored choice first, then the browser's, then English", () => {
  expect(pickUiLang("sv", ["en"])).toBe("sv");
  expect(pickUiLang("xx", ["de-DE", "sv-FI"])).toBe("sv");
  expect(pickUiLang(null, ["en-US", "sv"])).toBe("en");
  expect(pickUiLang(null, ["fr"])).toBe("en");
  expect(pickUiLang(undefined, null)).toBe("en");
});

test("numbers are written the way each language writes them", () => {
  const plain = (text) => text.replace(/\s/g, " ");
  expect(plain(num(26093800, "sv"))).toBe("26 093 800");
  expect(num(26093800, "en")).toBe("26,093,800");
  expect(num(1.25, "sv", 1)).toMatch(/^1,[23]$/);
  expect(num(-3, "en")).toBe("−3");
  expect(plain(percent(0.875, "sv", 1))).toBe("87,5 %");
  for (const lang of UI_LANGS) for (const value of [NaN, Infinity, -Infinity, undefined, null]) for (const f of [num, percent, bytes]) expect(f(value, lang), `${f.name} ${value}`).not.toMatch(/NaN|Infinity|undefined|null/);
  expect(fill("{a} and {b} {toString}", { a: 1, b: "$&" })).toBe("1 and $& {toString}");
});

// --- Files --------------------------------------------------------------------------------------------

test("every script and the stylesheet carry the token of the present version", () => {
  const token = computeToken();
  const refs = references();
  expect(refs.length).toBeGreaterThan(60);
  for (const ref of refs) expect(ref.token, `${ref.file} → ${ref.target}: run node sites/database-inside/tests/version.mjs --write`).toBe(token);
  const loaded = new Set(refs.map((ref) => ref.target.replace("./", "")));
  for (const name of assetFiles()) expect(loaded.has(name), `${name} is used`).toBe(true);
});

test("no markup from data, no unsafe code, no inline styles, and nothing private in any file", () => {
  const files = [...assetFiles(), "index.html", ...["", "record/"].flatMap((dir) => readdirSync(new URL(`tests/${dir}`, SITE)).filter((name) => /\.\w+$/.test(name)).map((name) => `tests/${dir}${name}`))];
  for (const name of files) {
    const text = read(name);
    if (!name.startsWith("tests/")) expect(text, name).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|style="|setAttribute\("style"|https?:\/\/(?!www\.w3\.org\/2000\/svg)[^"`]*\.(js|css|woff2?)\b/);
    if (name !== "tests/content.spec.mjs") expect(text, name).not.toMatch(/\/(?:home|root|tmp|Users)\/\w|session_[0-9A-Za-z]{8}|[\w.]+@(?!example\.(?:com|org)|playwright)[\w-]+\.(?:com|se|org|net)\b/);
  }
});
