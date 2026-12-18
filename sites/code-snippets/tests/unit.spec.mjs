// Unit tests of the pure modules, run in Node without a browser: the snippet data and its
// verification record, the parser, the tokenizer, search, the URL state, favourites storage, the
// Markdown export, the UI texts, the version tokens and the colour contrast of the highlighting.
import { readFileSync, readdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { buildIndex, isSafeFileName, missingPairs, parseSnippetFile, readVerified, snippetHash } from "../data.js";
import { UI, pickUiLang } from "../i18n.js";
import { LANGUAGES, LANGUAGE_IDS, REQUIREMENTS } from "../languages.js";
import { escapeInline, exportFileName, fenceFor, topicToMarkdown } from "../markdown.js";
import { buildSearchIndex, excerpt, normalise, queryWords, search } from "../search.js";
import { MAX_FAVOURITES, isSnippetId, parseFavourites, serialiseFavourites, toggleFavourite } from "../storage.js";
import { KINDS, MAX_TOKENIZE, TOKENIZER_LANGS, tokenize } from "../tokenizer.js";
import { DATA_FILES, GROUPS, TOPICS, TOPIC_IDS } from "../topics.js";
import { MAX_COMPARE, MAX_HASH, VIEWS, defaultState, formatHash, parseHash } from "../urlstate.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const readSite = (name) => readFileSync(new URL(name, SITE), "utf8");

function loadAll() {
  const entries = [];
  const errors = [];
  for (const file of DATA_FILES) {
    const parsed = parseSnippetFile(readSite(`data/${file}.txt`), `${file}.txt`);
    entries.push(...parsed.entries);
    errors.push(...parsed.errors);
  }
  return { entries, errors, index: buildIndex(entries) };
}

const ALL = loadAll();
const SNIPPETS = ALL.entries.filter((e) => !e.na);
const VERIFIED_RAW = JSON.parse(readSite("data/verified.json"));
const VERIFIED = readVerified(VERIFIED_RAW);

// --- Data ----------------------------------------------------------------------------------------

test.describe("snippet data", () => {
  test("every file parses, and every topic x language pair has exactly one entry", () => {
    expect(ALL.errors).toEqual([]);
    expect(ALL.index.errors).toEqual([]);
    expect(missingPairs(ALL.index)).toEqual([]);
    expect(ALL.entries.length).toBe(TOPIC_IDS.length * LANGUAGE_IDS.length);
    expect(new Set(ALL.entries.map((e) => e.id)).size).toBe(ALL.entries.length);
    expect(TOPIC_IDS.length).toBeGreaterThanOrEqual(30);
    expect(LANGUAGE_IDS).toHaveLength(16);
  });

  test("every snippet has code, an expected output and both or neither note", () => {
    for (const s of SNIPPETS) {
      expect(s.code.trim(), s.id).not.toBe("");
      expect(typeof s.out, s.id).toBe("string");
      if (s.note) {
        expect(s.note.en.trim(), s.id).not.toBe("");
        expect(s.note.sv.trim(), s.id).not.toBe("");
      }
      for (const f of s.files) expect(isSafeFileName(f.name), `${s.id} ${f.name}`).toBe(true);
      for (const r of s.requires) expect(Object.keys(REQUIREMENTS), `${s.id} requires ${r}`).toContain(r);
    }
    // Most snippets explain what is special about the language.
    expect(SNIPPETS.filter((s) => s.note).length).toBeGreaterThan(SNIPPETS.length * 0.9);
  });

  test("code and output have no trailing spaces and no carriage returns", () => {
    for (const s of SNIPPETS) {
      for (const text of [s.code, s.out, ...s.files.map((f) => f.code)]) {
        expect(text.split("\n").filter((line) => /[ \t]+$/.test(line)), s.id).toEqual([]);
        expect(text.includes("\r"), s.id).toBe(false);
      }
    }
  });

  test("'not applicable' entries give a reason in both languages, and only where it makes sense", () => {
    const na = ALL.entries.filter((e) => e.na);
    for (const e of na) {
      expect(e.reason.en.length, e.id).toBeGreaterThan(30);
      expect(e.reason.sv.length, e.id).toBeGreaterThan(30);
    }
    // Most are SQL; a handful are languages without the feature in their standard library.
    expect(na.filter((e) => e.lang === "sql").length).toBeGreaterThanOrEqual(10);
    expect(na.filter((e) => e.lang !== "sql").map((e) => e.id).sort()).toEqual(
      ["classes/bash", "generics/bash", "inheritance/bash", "interfaces/bash", "json/c", "json/lua", "tuples/bash"].sort(),
    );
    // Every topic except a few has a snippet in every general-purpose language.
    for (const topic of TOPIC_IDS) {
      const python = ALL.index.byTopic.get(topic).get("python");
      expect(python.na, topic).toBe(false);
    }
  });

  test("topics and languages have both English and Swedish texts", () => {
    for (const t of TOPICS) {
      for (const field of ["title", "text", "keywords"]) {
        expect(t[field].en.trim(), `${t.id} ${field}`).not.toBe("");
        expect(t[field].sv.trim(), `${t.id} ${field}`).not.toBe("");
      }
      expect(GROUPS.map((g) => g.id)).toContain(t.group);
    }
    for (const l of LANGUAGES) {
      for (const field of ["minVersion", "install", "paradigm", "typing", "memory", "use"]) {
        expect(l[field].en.trim(), `${l.id} ${field}`).not.toBe("");
        expect(l[field].sv.trim(), `${l.id} ${field}`).not.toBe("");
      }
      expect(l.docs).toMatch(/^https:\/\/[a-z0-9.-]+\//);
      expect(l.run.length).toBeGreaterThan(0);
    }
    for (const r of Object.values(REQUIREMENTS)) {
      expect(r.en).not.toBe("");
      expect(r.sv).not.toBe("");
    }
  });

  test("the verification record matches the data: every snippet with a toolchain ran and matched", () => {
    expect(VERIFIED.ok).toBe(true);
    // Every recorded hash belongs to an existing snippet ...
    for (const id of Object.keys(VERIFIED_RAW.snippets)) expect(ALL.index.byId.has(id), id).toBe(true);
    // ... and every snippet in a language that has a toolchain is still unchanged since it passed.
    const notVerified = SNIPPETS.filter((s) => VERIFIED.toolchains[s.lang] && !VERIFIED.status(s)).map((s) => s.id);
    expect(notVerified).toEqual([]);
    // Swift could not be run here; it must never be shown as verified.
    expect(VERIFIED.toolchains.swift).toBeUndefined();
    expect(SNIPPETS.filter((s) => s.lang === "swift" && VERIFIED.status(s))).toEqual([]);
    expect(Object.keys(VERIFIED.toolchains).length).toBe(15);
    // The summary on the page uses the recorded totals.
    expect(VERIFIED.total).toBe(SNIPPETS.length);
    expect(VERIFIED.count).toBe(SNIPPETS.filter((s) => VERIFIED.status(s)).length);
  });

  test("snippetHash follows the code and the output, not the notes", () => {
    const s = SNIPPETS[0];
    const base = snippetHash(s);
    expect(base).toMatch(/^[0-9a-f]{16}$/);
    expect(snippetHash({ ...s, note: { en: "other", sv: "annan" } })).toBe(base);
    expect(snippetHash({ ...s, code: `${s.code} ` })).not.toBe(base);
    expect(snippetHash({ ...s, out: `${s.out}x` })).not.toBe(base);
    expect(snippetHash({ ...s, args: ["x"] })).not.toBe(base);
  });

  test("readVerified fails closed on a damaged record", () => {
    const s = SNIPPETS.find((x) => x.lang === "python");
    const good = { date: "2026-01-02", toolchains: { python: "Python 3" }, snippets: { [s.id]: snippetHash(s) } };
    expect(readVerified(good).status(s)).toBe("Python 3");
    for (const bad of [null, [], "x", { ...good, date: "yesterday" }, { ...good, snippets: null }]) {
      expect(readVerified(bad).status(s)).toBeNull();
    }
    expect(readVerified({ ...good, snippets: { [s.id]: "not-a-hash" } }).status(s)).toBeNull();
    expect(readVerified({ ...good, toolchains: {} }).status(s)).toBeNull();
    expect(readVerified({ ...good, snippets: { [s.id]: "0".repeat(16) } }).status(s)).toBeNull();
  });
});

test.describe("data parser", () => {
  const ok = (extra = "") => `@@ hello python\n--- code\nprint(1)\n--- out\n1\n${extra}`;

  test("reads a snippet with headers, files, input and notes", () => {
    const text = [
      "# a comment line before the first entry",
      "@@ args python",
      "version: Python 3.12+",
      "requires: gson, jq",
      "--- file lib/greet.py",
      "def greet(): ...",
      "--- code",
      "print(1)",
      "",
      "",
      "print(2)",
      "--- args",
      "Ada",
      "Lovelace",
      "--- stdin",
      "line",
      "--- out",
      "1",
      "",
      "2",
      "--- note.en",
      "English.",
      "--- note.sv",
      "Svenska.",
      "",
    ].join("\n");
    const { entries, errors } = parseSnippetFile(text, "t");
    expect(errors).toEqual([]);
    const [s] = entries;
    expect(s.id).toBe("args/python");
    expect(s.version).toBe("Python 3.12+");
    expect(s.requires).toEqual(["gson", "jq"]);
    expect(s.files).toEqual([{ name: "lib/greet.py", code: "def greet(): ..." }]);
    expect(s.code).toBe("print(1)\n\n\nprint(2)"); // inner blank lines are kept
    expect(s.args).toEqual(["Ada", "Lovelace"]);
    expect(s.stdin).toBe("line");
    expect(s.out).toBe("1\n\n2");
    expect(s.note).toEqual({ en: "English.", sv: "Svenska." });
  });

  test("rejects broken entries and keeps the good ones", () => {
    const cases = {
      "unknown topic": "@@ nope python\n--- code\nx\n--- out\n1",
      "unknown language": "@@ hello cobol\n--- code\nx\n--- out\n1",
      "missing output": "@@ hello python\n--- code\nx",
      "empty code": "@@ hello python\n--- code\n\n--- out\n1",
      "half a note": ok("--- note.en\nonly English"),
      "duplicate section": ok("--- out\n2"),
      "unknown header": "@@ hello python\ncolour: red\n--- code\nx\n--- out\n1",
      "bad exit": "@@ hello python\nexit: maybe\n--- code\nx\n--- out\n1",
      "outre lines": ok("--- outre\n1\n2"),
      "bad outre": "@@ hello python\n--- code\nx\n--- out\n1\n--- outre\n(",
      "unsafe file": "@@ hello python\n--- file ../etc/passwd\nx\n--- code\nx\n--- out\n1",
      "na with code": "@@ hello sql na\n--- code\nx\n--- reason.en\na\n--- reason.sv\nb",
      "na without reason": "@@ hello sql na\n--- reason.en\nonly",
      "reason on a snippet": ok("--- reason.en\nx\n--- reason.sv\ny"),
      "text outside": "stray text\n" + ok(),
      "bad entry line": "@@ hello\n--- code\nx\n--- out\n1",
    };
    for (const [name, text] of Object.entries(cases)) {
      const { entries, errors } = parseSnippetFile(`${text}\n@@ comments python\n--- code\nx\n--- out\n1`, "t");
      expect(errors.length, name).toBeGreaterThan(0);
      if (name !== "text outside") expect(entries.map((e) => e.id), name).not.toContain("hello/python");
    }
    expect(parseSnippetFile(ok(), "t").errors).toEqual([]);
  });

  test("isSafeFileName allows plain relative names only", () => {
    for (const good of ["greet.py", "greet/Greeter.java", "go.mod", "a_b-c.d"]) expect(isSafeFileName(good), good).toBe(true);
    for (const bad of ["", "../x", "/etc/passwd", "a//b", "a/../b", ".hidden", "a b", "x".repeat(61), null]) expect(isSafeFileName(bad), String(bad)).toBe(false);
  });

  test("duplicate ids are reported", () => {
    const { entries } = parseSnippetFile(`@@ hello python\n--- code\nx\n--- out\n1\n@@ hello python\n--- code\ny\n--- out\n2`, "t");
    const index = buildIndex(entries);
    expect(index.errors).toEqual(["duplicate entry hello/python"]);
    expect(index.byId.get("hello/python").code).toBe("x");
  });
});

// --- Tokenizer -----------------------------------------------------------------------------------

const joined = (tokens) => tokens.map((t) => t.text).join("");
const kinds = (code, lang) => tokenize(code, lang).filter((t) => t.kind !== "plain").map((t) => `${t.kind}:${t.text}`);

/** A small seeded random generator, so the fuzz test is the same on every run. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test.describe("tokenizer", () => {
  test("joining the tokens gives every snippet back, character for character", () => {
    expect([...TOKENIZER_LANGS].sort()).toEqual([...LANGUAGE_IDS].sort());
    // Plain checks in the loop (expect() per token would make this test slow); one expect at the end.
    let checked = 0;
    const problems = [];
    for (const s of SNIPPETS) {
      for (const code of [s.code, ...s.files.map((f) => f.code)]) {
        const tokens = tokenize(code, s.lang);
        if (joined(tokens) !== code) problems.push(`${s.id}: text differs`);
        if (tokens.some((t) => !KINDS.includes(t.kind) || !t.text)) problems.push(`${s.id}: bad token`);
        if (tokens.every((t) => t.kind === "plain")) problems.push(`${s.id}: nothing highlighted`);
        checked += 1;
      }
    }
    expect(problems).toEqual([]);
    expect(checked).toBeGreaterThan(520);
  });

  test("never loses or duplicates characters, even in broken or random input", () => {
    const random = rng(7);
    const alphabet = ` \n\t"'\`\\/#*-=<>[]{}()$@%:;.,!?xyz09_é👍RrbfLu`;
    const samples = ['"unterminated', "/* open comment", "'", "`${", 'r#"x', 'R"(x', "--[==[", "<<EOF\nx", "#{", "\\", '"""', "@\"", "$\"{", "%w["];
    for (let n = 0; n < 300; n++) {
      let s = "";
      const len = 1 + Math.floor(random() * 60);
      for (let i = 0; i < len; i++) s += [...alphabet][Math.floor(random() * [...alphabet].length)];
      samples.push(s);
    }
    const lost = [];
    for (const lang of LANGUAGE_IDS) {
      for (const s of samples) if (joined(tokenize(s, lang)) !== s) lost.push(`${lang}: ${JSON.stringify(s)}`);
    }
    expect(lost).toEqual([]);
  });

  test("strings keep escaped quotes, and comment markers inside strings are not comments", () => {
    expect(kinds('x = "a\\"b # c"  # real', "python")).toEqual(['string:"a\\"b # c"', "comment:# real"]);
    expect(kinds("s = 'it\\'s' // c", "javascript")).toEqual(["string:'it\\'s'", "comment:// c"]);
    expect(kinds("SELECT 'it''s -- not', x -- yes", "sql")).toEqual(["keyword:SELECT", "string:'it''s -- not'", "comment:-- yes"]);
    expect(kinds('echo "a # b" # c', "bash")).toEqual(["keyword:echo", 'string:"a # b"', "comment:# c"]);
  });

  test("template literals, interpolation and nested quotes stay one string", () => {
    expect(kinds("const s = `a ${b + `c${d}`} e`;", "javascript")).toEqual(["keyword:const", "string:`a ${b + `c${d}`} e`"]);
    expect(kinds('print(f"{d["k"]} and {x!r}")', "python")).toEqual(["function:print", 'string:f"{d["k"]} and {x!r}"']);
    expect(kinds('val s = "${m["k"]} $x"', "kotlin")).toEqual(["keyword:val", 'string:"${m["k"]} $x"']);
    expect(kinds('puts "#{h["k"]} b"', "ruby")).toEqual(["keyword:puts", 'string:"#{h["k"]} b"']);
    expect(kinds('Console.WriteLine($"{ages["Ada"]} {{x}}");', "csharp")).toEqual(["type:Console", "function:WriteLine", 'string:$"{ages["Ada"]} {{x}}"']);
    expect(kinds('print("\\(f("x")) y")', "swift")).toEqual(["function:print", 'string:"\\(f("x")) y"']);
  });

  test("raw strings, multi-line strings and here-documents", () => {
    expect(kinds('let s = r#"a "q" b"#;', "rust")).toEqual(["keyword:let", 'string:r#"a "q" b"#']);
    expect(kinds('auto s = R"x(a)" b)x";', "cpp")).toEqual(["keyword:auto", 'string:R"x(a)" b)x"']);
    expect(kinds("s := `C:\\path` + \"x\"", "go")).toEqual(["string:`C:\\path`", 'string:"x"']);
    expect(kinds('var p = @"C:\\dir\\""x";', "csharp")).toEqual(["keyword:var", 'string:@"C:\\dir\\""x"']);
    expect(kinds('s = """a\n"b"\n"""', "python")).toEqual(['string:"""a\n"b"\n"""']);
    expect(kinds('String t = """\n  "q"\n  """;', "java")).toEqual(["type:String", 'string:"""\n  "q"\n  """']);
    expect(kinds("local s = [==[ a ]] b ]==]", "lua")).toEqual(["keyword:local", "string:[==[ a ]] b ]==]"]);
    expect(kinds("cat <<EOF\nhi # not a comment\nEOF\necho x", "bash")).toEqual(["string:\nhi # not a comment\nEOF", "keyword:echo"]);
    expect(kinds("x=$(cat <<< 'y')", "bash")).toEqual(["string:'y'"]);
  });

  test("comments: line, block, nested and language-specific rules", () => {
    expect(kinds("/* a /* b */ c */ x", "rust")).toEqual(["comment:/* a /* b */ c */"]);
    expect(kinds("/* a /* b */ c */ x", "kotlin")).toEqual(["comment:/* a /* b */ c */"]);
    expect(kinds("/* a /* b */ c */ x", "c")[0]).toBe("comment:/* a /* b */");
    expect(kinds("--[[ long\ncomment ]] x -- line", "lua")).toEqual(["comment:--[[ long\ncomment ]]", "comment:-- line"]);
    expect(kinds("=begin\ndoc\n=end\nx", "ruby")).toEqual(["comment:=begin\ndoc\n=end"]);
    expect(kinds("n=$# ${#a[@]} x#y # real", "bash")).toEqual(["comment:# real"]);
    expect(kinds("#[Attr] # c", "php")).toEqual(["type:Attr", "comment:# c"]);
    expect(kinds("#include <stdio.h>", "c")).toEqual(["keyword:#include", "string:<stdio.h>"]);
    expect(kinds("@Override void f()", "java")).toEqual(["keyword:@Override", "keyword:void", "function:f"]);
  });

  test("numbers, keywords, types and functions", () => {
    expect(kinds("x = 0x1F + 1_000 + 3.14e-2 + 7u8", "rust")).toEqual(["number:0x1F", "number:1_000", "number:3.14e-2", "number:7u8"]);
    expect(kinds("for i in 1..=3 {}", "rust")).toEqual(["keyword:for", "keyword:in", "number:1", "number:3"]);
    expect(kinds("let big = 2n ** 64n;", "javascript")).toEqual(["keyword:let", "number:2n", "number:64n"]);
    expect(kinds("x2 = abc1", "python")).toEqual([]);
    expect(kinds("def greet(name: str) -> None:", "python")).toEqual(["keyword:def", "function:greet", "type:str", "keyword:None"]);
    expect(kinds("select count(*) from t", "sql")).toEqual(["keyword:select", "function:count", "keyword:from"]);
    expect(kinds('println!("x");', "rust")).toEqual(["function:println!", 'string:"x"']);
    expect(kinds("val u = User(1)", "kotlin")).toEqual(["keyword:val", "function:User", "number:1"]);
    expect(kinds("List<String> xs", "java")).toEqual(["type:List", "type:String"]);
    expect(kinds("x.empty? && y", "ruby")).toEqual([]);
    expect(kinds("p :sym, a ? :b : c", "ruby")).toEqual(["keyword:p", "string::sym", "string::b"]);
  });

  test("regular expression literals are told apart from division", () => {
    expect(kinds("const r = /a\\/b[/]/g; const d = a / b / c;", "javascript")).toEqual(["keyword:const", "string:/a\\/b[/]/g", "keyword:const"]);
    expect(kinds("x = (a) / 2", "typescript")).toEqual(["number:2"]);
    expect(kinds("t.scan(/\\d+/)", "ruby")).toEqual(["function:scan", "string:/\\d+/"]);
    expect(kinds("let r = #/a\\d/#", "swift")).toEqual(["keyword:let", "string:#/a\\d/#"]);
  });

  test("unknown languages and very long input come back as one plain token", () => {
    expect(tokenize("x = 1", "cobol")).toEqual([{ kind: "plain", text: "x = 1" }]);
    const long = "x".repeat(MAX_TOKENIZE + 1);
    expect(tokenize(long, "python")).toEqual([{ kind: "plain", text: long }]);
    expect(tokenize("", "python")).toEqual([]);
    expect(tokenize(null, "python")).toEqual([]);
  });
});

// --- Search --------------------------------------------------------------------------------------

test.describe("search", () => {
  const records = buildSearchIndex(ALL.entries);
  const topicsOf = (q) => [...new Set(search(records, q).results.map((r) => r.topic))];

  test("normalise folds case and Swedish and other diacritics", () => {
    expect(normalise("  Sträng ÅÄÖ  Café\tNaïve ")).toBe("strang aao cafe naive");
    expect(queryWords("Loop loop  LOOP python")).toEqual(["loop", "python"]);
    expect(queryWords("x".repeat(500))).toEqual(["x".repeat(40)]);
    expect(queryWords("a b c d e f g h i j")).toHaveLength(8);
  });

  test("finds topics by English and Swedish words, with or without diacritics", () => {
    expect(topicsOf("strings")[0]).toBe("strings");
    expect(topicsOf("sträng")[0]).toBe("strings");
    expect(topicsOf("strang")[0]).toBe("strings");
    expect(topicsOf("ordbok")[0]).toBe("maps");
    expect(topicsOf("samtidighet")).toEqual(["concurrency"]);
  });

  test("every word must match; a language name narrows the results", () => {
    const { results } = search(records, "python split");
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((r) => r.lang === "python")).toBe(true);
    expect(results[0].topic).toBe("string-ops");
    expect(search(records, "python zzzqqq").results).toEqual([]);
    expect(search(records, "").results).toEqual([]);
    expect(search(records, "   ").results).toEqual([]);
  });

  test("a topic-title match ranks above a match in code", () => {
    const { results } = search(records, "recursion");
    expect(results[0].topic).toBe("recursion");
    const later = results.filter((r) => r.topic !== "recursion");
    expect(later.every((r) => r.score < results[0].score)).toBe(true);
  });

  test("finds snippet code, and the excerpt marks the matched words", () => {
    const { results, words } = search(records, "strtok");
    expect(results.map((r) => r.id)).toContain("string-ops/c");
    const entry = ALL.index.byId.get("string-ops/c");
    const ex = excerpt(entry.code, words);
    expect(ex.text).toContain("strtok");
    const [s, e] = ex.ranges[0];
    expect(ex.text.slice(s, e)).toBe("strtok");
    const sv = excerpt("const café = 1; // CAFÉ", ["cafe"]);
    expect(sv.ranges.map(([a, b]) => sv.text.slice(a, b))).toEqual(["café", "CAFÉ"]);
    expect(excerpt("nothing here", ["zzz"])).toBeNull();
  });

  test("the count of topics is the number of different topics among the results", () => {
    const r = search(records, "loop");
    expect(r.topics).toBe(new Set(r.results.map((x) => x.topic)).size);
  });
});

// --- URL state -----------------------------------------------------------------------------------

test.describe("URL hash", () => {
  test("reads a valid hash and writes it back", () => {
    const { state, given, invalid } = parseHash("#topic=loops&langs=lua,bash&q=for%20loop");
    expect(invalid).toEqual([]);
    expect(given).toEqual(["topic", "langs", "q"]);
    expect(state).toMatchObject({ view: "topics", topic: "loops", langs: ["lua", "bash"], q: "for loop" });
    expect(parseHash(formatHash(state)).state).toEqual(state);
    expect(formatHash({ ...defaultState(), view: "language", lang: "rust" })).toBe("#view=language&lang=rust");
    expect(formatHash({ ...defaultState(), view: "favourites" })).toBe("#view=favourites");
  });

  test("ignores and reports invalid or unknown parts, keeping the defaults", () => {
    const { state, invalid } = parseHash("#topic=nope&langs=python,klingon&view=admin&evil=%3Cscript%3E&lang=go");
    expect(invalid).toEqual(["topic", "langs", "view", "evil"]);
    expect(state.topic).toBe(defaultState().topic);
    expect(state.langs).toEqual(defaultState().langs);
    expect(state.lang).toBe("go");
  });

  test("rejects too many, repeated or empty language lists and control characters", () => {
    expect(parseHash(`#langs=${LANGUAGE_IDS.slice(0, MAX_COMPARE + 1).join(",")}`).invalid).toEqual(["langs"]);
    expect(parseHash("#langs=python,python").invalid).toEqual(["langs"]);
    expect(parseHash("#langs=").invalid).toEqual(["langs"]);
    expect(parseHash("#q=a%0Ab").invalid).toEqual(["q"]);
    expect(parseHash(`#q=${"x".repeat(101)}`).invalid).toEqual(["q"]);
    expect(parseHash(`#q=${"x".repeat(MAX_HASH)}`).invalid).toEqual(["(too long)"]);
    expect(parseHash(`#q=${"x".repeat(MAX_HASH - 2)}`).invalid).toEqual(["q"]); // at the limit: parsed, not refused whole
  });

  test("every state the page can write reads back the same, even the longest with non-ASCII search words", () => {
    const byLength = (ids) => [...ids].sort((a, b) => b.length - a.length);
    const longTopic = byLength(TOPIC_IDS)[0];
    const longLangs = byLength(LANGUAGE_IDS).slice(0, MAX_COMPARE);
    const queries = [
      "日本語".repeat(33) + "日", // 100 characters, 9 each when encoded
      "😀".repeat(50), // 50 surrogate pairs = 100 code units
      "å ä ö ".repeat(16) + "éüñ ", // spaces and Swedish letters
      "%&=#+,?".repeat(14) + "%&", // characters that mean something in a URL
    ];
    for (const q of queries) {
      expect(q.length).toBe(100);
      for (const view of VIEWS) {
        const state = { view, topic: longTopic, langs: longLangs, lang: longLangs[0], q };
        const hash = formatHash(state);
        expect(hash.length - 1, `${view} with ${q.slice(0, 6)}`).toBeLessThanOrEqual(MAX_HASH);
        const back = parseHash(hash);
        expect(back.invalid, hash).toEqual([]);
        expect(back.state.q).toBe(q);
        expect(formatHash(back.state)).toBe(hash);
      }
    }
  });

  test("a plain fragment link or an empty hash gives the defaults", () => {
    for (const hash of ["", "#", "#main", null, undefined]) {
      const r = parseHash(hash);
      expect(r.state).toEqual(defaultState());
      expect(r.invalid).toEqual([]);
    }
  });

  test("the first occurrence of a repeated key wins", () => {
    expect(parseHash("#topic=sets&topic=maps").state.topic).toBe("sets");
  });
});

// --- Favourites storage --------------------------------------------------------------------------

test.describe("favourites storage", () => {
  test("missing, valid and corrupt stored data", () => {
    expect(parseFavourites(null)).toEqual({ status: "none", ids: [] });
    expect(parseFavourites(serialiseFavourites(["loops/go", "hello/python"]))).toEqual({ status: "ok", ids: ["loops/go", "hello/python"] });
    for (const bad of ["{", "[]", '"x"', "null", '{"v":2,"ids":[]}', '{"v":1,"ids":"loops/go"}', '{"v":1}']) {
      expect(parseFavourites(bad).status, bad).toBe("corrupt");
    }
    const huge = JSON.stringify({ v: 1, ids: Array.from({ length: MAX_FAVOURITES * 2 + 1 }, () => "loops/go") });
    expect(parseFavourites(huge).status).toBe("corrupt");
  });

  test("unknown and duplicate ids are dropped", () => {
    const raw = JSON.stringify({ v: 1, ids: ["loops/go", "loops/go", "nope/go", "loops/cobol", 7, "loops/go/x", "<img>"] });
    expect(parseFavourites(raw)).toEqual({ status: "ok", ids: ["loops/go"] });
    expect(isSnippetId("strings/rust")).toBe(true);
    expect(isSnippetId("strings/rust/")).toBe(false);
  });

  test("toggling adds and removes without changing the input", () => {
    const start = ["loops/go"];
    const added = toggleFavourite(start, "sets/lua");
    expect(added).toEqual(["loops/go", "sets/lua"]);
    expect(start).toEqual(["loops/go"]);
    expect(toggleFavourite(added, "loops/go")).toEqual(["sets/lua"]);
    expect(toggleFavourite(start, "bad")).toEqual(start);
  });
});

// --- Markdown export -----------------------------------------------------------------------------

test.describe("Markdown export", () => {
  const byLang = ALL.index.byTopic.get("recursion");
  const md = (langs, uiLang = "en", status = () => null) =>
    topicToMarkdown({ topicId: "recursion", langs, entries: byLang, status, date: "2026-12-18", ui: UI[uiLang], uiLang });

  test("contains the topic, each language, the exact code and the output", () => {
    const text = md(["python", "sql"], "en", (e) => (e.lang === "python" ? "Python 3.13" : null));
    expect(text.startsWith("# Recursion\n\n")).toBe(true);
    expect(text).toContain("## Python\n\nFile: main.py\n\n```python\n");
    expect(text).toContain(`\n${byLang.get("python").code}\n\`\`\``); // blank lines inside code are kept
    expect(text).toContain("Output:\n\n```text\n120 2432902008176640000\n");
    expect(text).toContain("Ran with Python 3.13 on 2026-12-18; the output matched.");
    expect(text).toContain("## SQL");
    expect(text).toContain("Checked by reading, not run here.");
    expect(text.endsWith("\n")).toBe(true);
    expect(text).not.toMatch(/\n\n\n#/);
  });

  test("uses Swedish texts and lists 'not applicable' entries with their reason", () => {
    const entries = ALL.index.byTopic.get("closures");
    const text = topicToMarkdown({ topicId: "closures", langs: ["sql"], entries, status: () => null, date: "", ui: UI.sv, uiLang: "sv" });
    expect(text).toContain("# Lambdor och closures");
    expect(text).toContain("Gäller inte: SQL har inga funktioner som värden");
  });

  test("code with backticks gets a longer fence, and inline text is escaped", () => {
    expect(fenceFor("no ticks")).toBe("```");
    expect(fenceFor("a ``` b")).toBe("````");
    expect(fenceFor("`````")).toBe("``````");
    expect(escapeInline("a *b* [c](d) <img>")).toBe("a \\*b\\* \\[c\\]\\(d\\) \\<img\\>");
    expect(exportFileName("strings")).toBe("code-snippets-strings.md");
    const tricky = { ...ALL.index.byId.get("strings/javascript"), code: "const md = `\n```js\nx\n```\n`;" };
    const text = topicToMarkdown({ topicId: "strings", langs: ["javascript"], entries: new Map([["javascript", tricky]]), status: () => null, date: "", ui: UI.en, uiLang: "en" });
    expect(text).toContain(`\`\`\`\`javascript\n${tricky.code}\n\`\`\`\`\n`);
  });
});

// --- UI texts --------------------------------------------------------------------------------------

test.describe("UI texts", () => {
  test("Swedish and English have the same keys and types, and functions return text", () => {
    expect(Object.keys(UI.sv).sort()).toEqual(Object.keys(UI.en).sort());
    for (const key of Object.keys(UI.en)) {
      expect(typeof UI.sv[key], key).toBe(typeof UI.en[key]);
      for (const lang of ["en", "sv"]) {
        const value = UI[lang][key];
        const args = key === "verifyMissing" ? [["Swift", "Go"]] : [2, 3, "x"];
        const text = typeof value === "function" ? value(...args) : value;
        expect(typeof text === "string" && text.trim().length > 0, `${lang}.${key}`).toBe(true);
      }
    }
    expect(UI.en.searchCount(1, 1)).toBe("1 match in 1 topic.");
    expect(UI.sv.searchCount(2, 1)).toBe("2 träffar i 1 ämne.");
    expect(UI.sv.verifyMissing(["Swift", "Go", "C"])).toContain("Swift, Go och C");
  });

  test("the UI language comes from storage, then the browser, then English", () => {
    expect(pickUiLang("sv", ["en-GB"])).toBe("sv");
    expect(pickUiLang(null, ["sv-SE", "en"])).toBe("sv");
    expect(pickUiLang("klingon", ["de-DE", "en-US"])).toBe("en");
    expect(pickUiLang(undefined, undefined)).toBe("en");
  });
});

// --- Version tokens, data files and colours ------------------------------------------------------

test.describe("files", () => {
  test("every own script, style and data URL carries the current version token", () => {
    const token = computeToken();
    const refs = references();
    expect(refs.length).toBeGreaterThan(20);
    for (const ref of refs) expect(ref.token, `${ref.file} -> ${ref.target}`).toBe(token);
    const dataRefs = refs.filter((r) => r.target.startsWith("./data/")).map((r) => r.target).sort();
    expect(dataRefs).toEqual([...DATA_FILES.map((f) => `./data/${f}.txt`), "./data/verified.json"].sort());
    expect(assetFiles()).toContain("data/verified.json");
    // No data file is left out of the page.
    const onDisk = readdirSync(new URL("data/", SITE)).filter((n) => n.endsWith(".txt")).map((n) => n.replace(/\.txt$/, ""));
    expect(onDisk.sort()).toEqual([...DATA_FILES].sort());
  });

  test("index.html keeps the CSP, the language, the viewport and the back link", () => {
    const html = readSite("index.html");
    expect(html).toContain(`<html lang="en">`);
    expect(html).toContain(`content="default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'"`);
    expect(html).toContain(`<link rel="icon" href="data:,">`);
    expect(html).toContain(`href="../../"`);
    expect(html).not.toMatch(/<script>|\sstyle="|\son[a-z]+="/);
  });

  test("scripts never build HTML from strings", () => {
    for (const name of assetFiles().filter((n) => n.endsWith(".js"))) {
      const text = readSite(name);
      expect(text, name).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/);
    }
  });

  test("highlighting colours have at least 4.5:1 contrast in light, dark and print", () => {
    const css = readSite("style.css");
    const block = (start) => css.slice(css.indexOf(start), css.indexOf("}", css.indexOf(start)));
    const light = block(":root {");
    const dark = block("@media (prefers-color-scheme: dark) {\n  :root {");
    const print = block("@media print {\n  :root {");
    const lum = (hex) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a, b) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    for (const [name, text] of [["light", light], ["dark", dark], ["print", print]]) {
      const value = (v) => new RegExp(`--${v}:\\s*(#[0-9a-f]{6})`).exec(text)?.[1];
      const bg = value("code-bg");
      expect(bg, name).toBeTruthy();
      for (const v of ["code-fg", "tok-comment", "tok-string", "tok-number", "tok-keyword", "tok-type", "tok-function"]) {
        const fg = value(v);
        expect(fg, `${name} ${v}`).toBeTruthy();
        expect(contrast(fg, bg), `${name} ${v} ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
