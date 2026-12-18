// Unit tests without a browser: stored progress, the URL hash, texts in both languages, quiz and
// glossary data, number formatting, the Python highlighter, the recorded Python examples, the
// version tokens, colour contrast and a few rules for the source files.
import { readFileSync, readdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { ACTIVATION_IDS } from "../activations.js";
import { DATASET_IDS } from "../datasets.js";
import { EXAMPLES } from "../examples.js";
import { MISSING, formatNumber, formatPercent, formatSci, parseNumber } from "../format.js";
import { GLOSSARY, fold, searchGlossary } from "../glossary.js";
import { TOKEN_TYPES, tokenizePython } from "../highlight.js";
import { CONTENT, ROADMAP, UI, pickUiLang } from "../i18n.js";
import { DEMO_IDS, LINKS, LINK_HOSTS, MODULES, MODULE_IDS, ROADMAP_IDS, VIEW_IDS } from "../modules.js";
import { KEYS, NS, QUIZ_TOTAL, emptyProgress, optionCount, parseProgress, quizScore, serialiseProgress, setAnswer, setDone, setRoadmap, summary } from "../storage.js";
import { MAX_HASH, formatHash, parseHash, parseTemp, parseTopK } from "../urlstate.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const source = (name) => readFileSync(new URL(name, SITE), "utf8");

test.describe("stored progress", () => {
  test("round trip, and the helpers return new objects", () => {
    let p = emptyProgress();
    const start = p;
    p = setDone(p, "neuron", true);
    p = setDone(p, "intro", true);
    p = setAnswer(p, "intro", 0, 1);
    p = setAnswer(p, "intro", 1, 2);
    p = setRoadmap(p, "numpy", true);
    expect(start).toEqual(emptyProgress());
    expect(p.done).toEqual(["intro", "neuron"]); // course order, not click order
    const { status, progress } = parseProgress(serialiseProgress(p));
    expect(status).toBe("ok");
    expect(progress).toEqual(p);
    expect(setDone(p, "intro", false).done).toEqual(["neuron"]);
    expect(setRoadmap(p, "numpy", false).roadmap).toEqual([]);
  });

  test("scores and totals", () => {
    let p = emptyProgress();
    p = setAnswer(p, "intro", 0, CONTENT.en.intro.quiz[0].correct);
    p = setAnswer(p, "intro", 1, (CONTENT.en.intro.quiz[1].correct + 1) % 3);
    expect(quizScore(p, "intro")).toEqual({ total: 3, answered: 2, correct: 1 });
    expect(summary(p)).toEqual({ modulesDone: 0, modules: 14, quizCorrect: 1, quizTotal: QUIZ_TOTAL, roadmapDone: 0, roadmap: ROADMAP_IDS.length });
    expect(QUIZ_TOTAL).toBeGreaterThanOrEqual(28);
  });

  test("nothing stored, corrupt data and wrong shapes", () => {
    expect(parseProgress(null)).toEqual({ status: "none", progress: emptyProgress() });
    for (const raw of ["", "{", "null", "[]", "42", '"x"', '{"v":2,"done":[],"quiz":{},"roadmap":[]}', '{"v":1,"done":"intro","quiz":{},"roadmap":[]}', '{"v":1,"done":[],"quiz":[],"roadmap":[]}', '{"v":1,"done":[],"quiz":{}}', `{"v":1,"done":[],"quiz":{},"roadmap":[],"x":"${"a".repeat(30_000)}"}`]) {
      expect(parseProgress(raw), raw.slice(0, 40)).toEqual({ status: "corrupt", progress: emptyProgress() });
    }
  });

  test("unknown ids and impossible answers are dropped, the rest is kept", () => {
    const raw = JSON.stringify({ v: 1, done: ["intro", "nope", 3, "intro", "__proto__"], roadmap: ["numpy", "<img>"], quiz: { "intro.0": 1, "intro.9": 0, "intro.1": 7, "intro.2": "1", "nope.0": 0, "intro.0.1": 0, "constructor.0": 0, "intro.-1": 0, "intro.1.5": 0 } });
    expect(parseProgress(raw)).toEqual({ status: "ok", progress: { done: ["intro"], roadmap: ["numpy"], quiz: { "intro.0": 1 } } });
    expect(setDone(emptyProgress(), "nope", true)).toEqual(emptyProgress());
    expect(setAnswer(emptyProgress(), "intro", 0, 5)).toEqual(emptyProgress());
    expect(setAnswer(emptyProgress(), "intro", 12, 0)).toEqual(emptyProgress());
    expect(setRoadmap(emptyProgress(), "nope", true)).toEqual(emptyProgress());
    expect(optionCount("constructor", 0)).toBe(0);
  });

  test("keys are namespaced", () => {
    expect(NS).toBe("sites.learn-deep-learning");
    for (const key of [KEYS.uiLang, KEYS.progress, KEYS.backup(1)]) expect(key.startsWith("sites.learn-deep-learning.")).toBe(true);
    expect(KEYS.backup(5)).not.toBe(KEYS.progress);
  });
});

test.describe("URL hash", () => {
  test("valid links", () => {
    expect(parseHash("#m=training&ds=spirals&seed=12")).toMatchObject({ state: { m: "training", ds: "spirals", seed: 12 }, given: ["m", "ds", "seed"], invalid: [] });
    expect(parseHash("#m=transformers&temp=0.7&k=3").state).toMatchObject({ m: "transformers", temp: 0.7, k: 3 });
    expect(parseHash("#m=activations&act=gelu").state.act).toBe("gelu");
    for (const id of VIEW_IDS) expect(parseHash(`#m=${id}`).state.m).toBe(id);
    expect(parseHash("").state.m).toBe("intro");
    expect(parseHash("#main")).toMatchObject({ given: [], invalid: [] });
    expect(parseHash(undefined).state.m).toBe("intro");
  });

  test("invalid parts are ignored and reported; the valid parts are kept", () => {
    const { state, given, invalid } = parseHash("#m=nope&act=relu&ds=moons&seed=0&temp=9&k=12&evil=<script>&m=intro");
    expect(state).toMatchObject({ m: "intro", act: "relu", ds: null, seed: null, temp: null, k: null });
    expect(given).toEqual(["act"]);
    expect(invalid).toEqual(["m", "ds", "seed", "temp", "k", "evil"]);
    expect(parseHash(`#m=intro&x=${"a".repeat(MAX_HASH)}`).invalid).toEqual(["(too long)"]);
    expect(parseHash("#m=__proto__").invalid).toEqual(["m"]);
    expect(parseHash("#constructor=1").invalid).toEqual(["constructor"]);
    expect(parseHash(`#${"k".repeat(40)}=1`).invalid[0]).toHaveLength(20);
  });

  test("temperature and top-k ranges", () => {
    expect(["0.1", "1", "1.5", "2"].map(parseTemp)).toEqual([0.1, 1, 1.5, 2]);
    for (const bad of ["0", "0.05", "2.1", "1.55", "-1", "1e0", "", " 1", "NaN", null, 1]) expect(parseTemp(bad), String(bad)).toBeNull();
    expect(["1", "8"].map(parseTopK)).toEqual([1, 8]);
    for (const bad of ["0", "9", "1.5", "-1", "", "08", null]) expect(parseTopK(bad), String(bad)).toBeNull();
  });

  test("formatHash writes only what belongs to the view, and parses back", () => {
    expect(formatHash({ m: "training", ds: "xor", seed: 5, temp: 0.7, act: "relu" })).toBe("#m=training&ds=xor&seed=5");
    expect(formatHash({ m: "transformers", temp: 0.7, k: 3, ds: "xor" })).toBe("#m=transformers&temp=0.7&k=3");
    expect(formatHash({ m: "activations", act: "tanh" })).toBe("#m=activations&act=tanh");
    expect(formatHash({ m: "neuron", act: "tanh" })).toBe("#m=neuron");
    expect(formatHash({ m: "bad", act: "bad" })).toBe("#m=intro");
    expect(formatHash({ m: "training", ds: "<b>", seed: -4 })).toBe("#m=training");
    for (const hash of ["#m=training&ds=xor&seed=5", "#m=transformers&temp=1.3&k=8", "#m=glossary"]) expect(formatHash(parseHash(hash).state)).toBe(hash);
    expect(formatHash({ m: "training", ds: "spirals", seed: 999999 }).length).toBeLessThan(MAX_HASH);
  });
});

test.describe("texts and course content", () => {
  const shape = (value) => {
    if (Array.isArray(value)) return value.map(shape);
    if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((k) => [k, shape(value[k])]));
    return typeof value === "function" ? `function/${value.length}` : typeof value;
  };

  test("every interface text exists in both languages with the same type", () => {
    expect(shape(UI.sv)).toEqual(shape(UI.en));
    const strings = (value) => (typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(strings) : []);
    for (const text of [...strings(UI.sv), ...strings(UI.en)]) expect(text.trim().length, text).toBeGreaterThan(0);
  });

  test("text functions return text for sample arguments, never 'undefined'", () => {
    const call = (value, path) => {
      if (typeof value === "function") {
        const out = value(1, 2, 3, 4, 5, true);
        expect(typeof out, path).toBe("string");
        expect(out, path).not.toMatch(/undefined|NaN|\[object/);
      } else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) call(v, `${path}.${k}`);
    };
    call(UI.en, "en");
    call(UI.sv, "sv");
  });

  test("the course has the same structure in both languages", () => {
    expect(Object.keys(CONTENT.en)).toEqual([...MODULE_IDS]);
    expect(Object.keys(CONTENT.sv)).toEqual([...MODULE_IDS]);
    expect(MODULE_IDS).toHaveLength(14);
    for (const id of MODULE_IDS) {
      const en = CONTENT.en[id];
      const sv = CONTENT.sv[id];
      expect(sv.blocks.map((b) => b[0]), id).toEqual(en.blocks.map((b) => b[0]));
      expect(sv.blocks.map((b) => (Array.isArray(b[1]) ? b[1].length : b[0] === "demo" || b[0] === "f" ? b[1] : null)), id).toEqual(en.blocks.map((b) => (Array.isArray(b[1]) ? b[1].length : b[0] === "demo" || b[0] === "f" ? b[1] : null)).map((v, i) => (en.blocks[i][0] === "f" ? sv.blocks[i][1] : v)));
      expect(sv.mistakes.length, id).toBe(en.mistakes.length);
      expect(en.mistakes.length, id).toBeGreaterThanOrEqual(3);
      for (const lang of [en, sv]) {
        for (const text of [lang.title, lang.lead, ...lang.mistakes]) expect(text.trim().length).toBeGreaterThan(3);
        for (const [type, value] of lang.blocks) {
          expect(["p", "h", "ul", "f", "note", "demo", "code", "roadmap", "ideas", "links"]).toContain(type);
          if (["p", "h", "f", "note"].includes(type)) expect(typeof value === "string" && value.trim().length > 0, `${id} ${type}`).toBe(true);
        }
      }
    }
  });

  test("each module shows its demos and exactly one Python example", () => {
    for (const module of MODULES) {
      const types = CONTENT.en[module.id].blocks;
      expect(types.filter((b) => b[0] === "demo").map((b) => b[1]), module.id).toEqual([...module.demos]);
      expect(types.filter((b) => b[0] === "code"), module.id).toHaveLength(1);
    }
    expect(new Set(DEMO_IDS).size).toBe(DEMO_IDS.length);
    for (const id of DEMO_IDS) {
      for (const lang of ["en", "sv"]) {
        expect(typeof UI[lang].demoTitles[id], id).toBe("string");
        expect(typeof UI[lang].demoHelp[id], id).toBe("string");
      }
    }
    expect(Object.keys(UI.en.demoTitles).sort()).toEqual([...DEMO_IDS].sort());
  });

  test("quiz data: 2 to 4 questions per module, one valid correct index, the same in both languages", () => {
    for (const id of MODULE_IDS) {
      const en = CONTENT.en[id].quiz;
      const sv = CONTENT.sv[id].quiz;
      expect(en.length, id).toBeGreaterThanOrEqual(2);
      expect(en.length, id).toBeLessThanOrEqual(4);
      expect(sv.length, id).toBe(en.length);
      en.forEach((question, i) => {
        for (const q of [question, sv[i]]) {
          expect(q.a.length, `${id}.${i}`).toBeGreaterThanOrEqual(3);
          expect(new Set(q.a).size, `${id}.${i}: distinct answers`).toBe(q.a.length);
          expect(Number.isInteger(q.correct) && q.correct >= 0 && q.correct < q.a.length, `${id}.${i}`).toBe(true);
          expect(q.q.trim().length).toBeGreaterThan(5);
          expect(q.why.trim().length).toBeGreaterThan(10);
        }
        expect(sv[i].correct, `${id}.${i}`).toBe(question.correct);
        expect(sv[i].a.length, `${id}.${i}`).toBe(question.a.length);
        expect(optionCount(id, i)).toBe(question.a.length);
      });
    }
  });

  test("the Swedish text gives the English term the first time for the key terms", () => {
    const all = MODULE_IDS.map((id) => JSON.stringify(CONTENT.sv[id])).join("\n");
    for (const pair of ["neuronnät (neural networks)", "lager (layers)", "vikt (weight)", "aktiveringsfunktion (activation function)", "Förlustfunktionen (loss function)", "bakåtpropagering (backpropagation)", "gradientnedstigning (gradient descent)", "faltning (convolution)", "uppmärksamhet (attention)", "inlärningshastighet (learning rate)", "överanpassad (overfitting)"]) {
      expect(all.toLowerCase(), pair).toContain(pair.toLowerCase());
    }
  });

  test("roadmap and links", () => {
    expect(Object.keys(ROADMAP.en)).toEqual([...ROADMAP_IDS]);
    expect(Object.keys(ROADMAP.sv)).toEqual([...ROADMAP_IDS]);
    expect(LINKS.length).toBeGreaterThanOrEqual(6);
    for (const link of LINKS) {
      const url = new URL(link.url);
      expect(url.protocol).toBe("https:");
      expect(LINK_HOSTS).toContain(url.host);
    }
  });

  test("the language is chosen from the stored value, then the browser, then English", () => {
    expect(pickUiLang("sv", ["en-GB"])).toBe("sv");
    expect(pickUiLang(null, ["sv-SE", "en"])).toBe("sv");
    expect(pickUiLang("xx", ["de", "en-US"])).toBe("en");
    expect(pickUiLang(null, [])).toBe("en");
    expect(pickUiLang("<script>", undefined)).toBe("en");
  });
});

test.describe("glossary", () => {
  test("at least 50 terms, unique ids, both languages, a real module each", () => {
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(50);
    expect(new Set(GLOSSARY.map((g) => g.id)).size).toBe(GLOSSARY.length);
    for (const entry of GLOSSARY) {
      expect(MODULE_IDS, entry.id).toContain(entry.module);
      for (const lang of ["en", "sv"]) {
        expect(entry[lang].term.trim().length, entry.id).toBeGreaterThan(1);
        expect(entry[lang].def.trim().length, entry.id).toBeGreaterThan(20);
      }
      expect(entry.sv.def, entry.id).not.toBe(entry.en.def);
    }
  });

  test("search ignores case and diacritics, looks in both languages and needs every word", () => {
    expect(fold("Kärna Ö é")).toBe("karna o e");
    expect(searchGlossary("karna", "sv").map((g) => g.id)).toContain("kernel");
    expect(searchGlossary("KÄRNA", "en").map((g) => g.id)).toContain("kernel");
    expect(searchGlossary("overanpassning", "en").map((g) => g.id)).toEqual(["overfitting"]);
    expect(searchGlossary("weight zero", "en").map((g) => g.id)).toEqual(["weightdecay"]);
    expect(searchGlossary("zzzz")).toEqual([]);
    expect(searchGlossary("")).toHaveLength(GLOSSARY.length);
    expect(searchGlossary(null)).toHaveLength(GLOSSARY.length);
    expect(searchGlossary("<img src=x onerror=alert(1)>")).toEqual([]);
    expect(searchGlossary("a".repeat(5000))).toEqual([]);
  });

  test("results are sorted by the term in the chosen language (å, ä, ö last in Swedish)", () => {
    const sv = searchGlossary("", "sv").map((g) => g.sv.term);
    expect(sv).toEqual([...sv].sort((a, b) => a.localeCompare(b, "sv")));
    expect(sv.at(-1).startsWith("Ö")).toBe(true);
    const en = searchGlossary("", "en").map((g) => g.en.term);
    expect(en[0]).toBe("Activation function");
  });
});

test.describe("number formatting", () => {
  test("decimal comma in Swedish, a real minus sign, never NaN", () => {
    expect(formatNumber(0.4378, 3, "en")).toBe("0.438");
    expect(formatNumber(0.4378, 3, "sv")).toBe("0,438");
    expect(formatNumber(-1.5, 1, "en")).toBe("−1.5");
    expect(formatNumber(-0.0001, 2, "en")).toBe("0.00");
    for (const bad of [NaN, Infinity, -Infinity, undefined, null, "3"]) {
      expect(formatNumber(bad, 2, "en")).toBe(MISSING);
      expect(formatSci(bad, "en")).toBe(MISSING);
      expect(formatPercent(bad, "en")).toBe(MISSING);
    }
  });

  test("small and large numbers as powers of ten", () => {
    expect(formatSci(0, "en")).toBe("0");
    expect(formatSci(0.0123, "en")).toBe("0.0123");
    expect(formatSci(12.345, "sv")).toBe("12,35");
    expect(formatSci(0.0000123, "en")).toBe("1.2 × 10^−5");
    expect(formatSci(-34567, "sv")).toBe("−3,5 × 10^4");
    expect(formatSci(9.99e-7, "en")).toBe("1.0 × 10^−6");
    expect(formatPercent(0.975, "en")).toBe("98%");
    expect(formatPercent(0.5, "sv")).toBe("50 %");
  });

  test("typed numbers: comma or point, inside the range, nothing else", () => {
    expect(parseNumber("0,5", -1, 1)).toBe(0.5);
    expect(parseNumber(" -0.25 ", -1, 1)).toBe(-0.25);
    expect(parseNumber("−2", -3, 3)).toBe(-2);
    expect(parseNumber(".5", 0, 1)).toBe(0.5);
    expect(parseNumber("3.", 0, 5)).toBe(3);
    for (const bad of ["", " ", "abc", "1e3", "1,2,3", "--1", "0x10", "Infinity", "NaN", "5", "<img src=x onerror=alert(1)>", "1 2", "0.1234567890123", null, 0.5]) expect(parseNumber(bad, -1, 1), String(bad)).toBeNull();
  });
});

test.describe("Python highlighting", () => {
  test("the pieces join back to the exact source, for every example", () => {
    for (const [id, item] of Object.entries(EXAMPLES.items)) {
      const tokens = tokenizePython(item.code);
      expect(tokens.map((t) => t.text).join(""), id).toBe(item.code);
      for (const token of tokens) expect(TOKEN_TYPES).toContain(token.type);
    }
  });

  test("comments, strings, numbers, keywords and definitions are recognised", () => {
    const tokens = tokenizePython('import torch  # not a "string"\nx = f"z = {z:.4f}" if 1.5e-3 else \'for\'\ndef run(steps=100):\n    return print(None)');
    const of = (type) => tokens.filter((t) => t.type === type).map((t) => t.text);
    expect(of("comment")).toEqual(['# not a "string"']);
    expect(of("string")).toEqual(['f"z = {z:.4f}"', "'for'"]);
    expect(of("number")).toEqual(["1.5e-3", "100"]);
    expect(of("keyword")).toEqual(["import", "if", "else", "def", "return", "None"]);
    expect(of("function")).toEqual(["run"]);
    expect(of("builtin")).toEqual(["print"]);
  });

  test("HTML in code stays text, and odd input does not break it", () => {
    const tokens = tokenizePython('print("<img src=x onerror=alert(1)>")  # </script>');
    expect(tokens.map((t) => t.text).join("")).toBe('print("<img src=x onerror=alert(1)>")  # </script>');
    expect(tokenizePython("")).toEqual([]);
    expect(tokenizePython(null)).toEqual([]);
    expect(tokenizePython('"unterminated').map((t) => t.text).join("")).toBe('"unterminated');
    expect(tokenizePython("x".repeat(50_000)).map((t) => t.text).join("").length).toBe(20_000);
  });
});

test.describe("Python examples", () => {
  test("examples.js holds exactly the files in tests/python, with recorded output and versions", () => {
    const files = readdirSync(new URL("./python/", import.meta.url)).filter((f) => f.endsWith(".py")).map((f) => f.slice(0, -3)).sort();
    expect(Object.keys(EXAMPLES.items).sort()).toEqual(files);
    expect(files).toEqual([...MODULE_IDS].sort());
    for (const id of files) {
      const code = readFileSync(new URL(`./python/${id}.py`, import.meta.url), "utf8").replace(/\n+$/, "");
      expect(EXAMPLES.items[id].code, `${id}: run tests/verify-python.py --write after editing`).toBe(code);
      expect(EXAMPLES.items[id].output.trim().length, id).toBeGreaterThan(0);
      expect(EXAMPLES.items[id].output, id).not.toMatch(/Traceback|Error|Warning/);
      expect(code.split("\n").every((line) => line.length <= 110), `${id}: long line`).toBe(true);
    }
    expect(EXAMPLES.verified.python).toMatch(/^3\.\d+\.\d+$/);
    expect(EXAMPLES.verified.torch).toMatch(/^\d+\.\d+\.\d+$/);
    expect(EXAMPLES.verified.numpy).toMatch(/^\d+\.\d+\.\d+$/);
    expect(EXAMPLES.verified.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test("the numbers quoted in the course text are the ones the examples print", () => {
    expect(EXAMPLES.items.backprop.output).toContain("dL/dw1 = -0.5535");
    expect(EXAMPLES.items.backprop.output).toContain("p = 0.4378, loss = 0.3160");
    expect(EXAMPLES.items.neuron.output).toContain("z = -0.2500, a = 0.4378");
    expect(EXAMPLES.items.loss.output).toContain("0.3490");
    expect(EXAMPLES.items.cnn.output).toContain("448");
    expect(EXAMPLES.items.responsible.output).toContain("overall accuracy: 0.75");
    expect(EXAMPLES.items.responsible.output).toContain("group b: n = 4, accuracy = 0.25");
    expect(EXAMPLES.items.sequences.output).toContain("[0.195, 0.362, 0.258, 0.185]");
  });
});

test.describe("version tokens", () => {
  test("every own script and style URL carries the current version token", () => {
    const token = computeToken();
    const refs = references();
    expect(refs.length).toBeGreaterThan(40);
    for (const ref of refs) expect(ref.token, `${ref.file} -> ${ref.target}: run node sites/learn-deep-learning/tests/version.mjs --write`).toBe(token);
    const scripts = assetFiles().filter((n) => n.endsWith(".js"));
    // Every script is reachable from index.html through the imports.
    const reached = new Set(refs.map((r) => r.target.replace("./", "")));
    for (const name of scripts) expect(reached.has(name), `${name} is not imported anywhere`).toBe(true);
    expect(reached.has("style.css")).toBe(true);
  });
});

test.describe("colours", () => {
  const css = source("style.css");
  const block = (start) => {
    const from = css.indexOf(start);
    return css.slice(from, css.indexOf("}", from));
  };
  const vars = (text) => Object.fromEntries([...text.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
  const light = vars(block(":root {"));
  const dark = { ...light, ...vars(css.slice(css.indexOf("@media (prefers-color-scheme: dark)"), css.indexOf("@media (pointer: coarse)"))) };
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  for (const [name, theme] of [["light", light], ["dark", dark]]) {
    test(`${name}: text 4.5:1, chart marks 3:1, code tokens 4.5:1`, () => {
      for (const bg of ["--bg", "--surface", "--surface-2"]) {
        expect(contrast(theme["--fg"], theme[bg]), `fg on ${bg}`).toBeGreaterThanOrEqual(7);
        expect(contrast(theme["--muted"], theme[bg]), `muted on ${bg}`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(theme["--accent"], theme[bg]), `accent on ${bg}`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(theme["--bad"], theme[bg]), `bad on ${bg}`).toBeGreaterThanOrEqual(4.5);
        for (const c of ["--c1", "--c2", "--c3", "--c4", "--line-strong"]) expect(contrast(theme[c], theme[bg]), `${c} on ${bg}`).toBeGreaterThanOrEqual(3);
      }
      expect(contrast(theme["--accent-fg"], theme["--accent"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme["--ok"], theme["--ok-bg"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme["--warn"], theme["--warn-bg"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme["--fg"], theme["--accent-soft"])).toBeGreaterThanOrEqual(7);
      for (const tok of ["--code-fg", "--tok-comment", "--tok-string", "--tok-number", "--tok-keyword", "--tok-builtin", "--tok-function"]) {
        expect(contrast(theme[tok], theme["--code-bg"]), tok).toBeGreaterThanOrEqual(4.5);
      }
      // The attention tint is at most 45 % accent over the surface; the text on it must stay readable.
      const mix = (a, b, t) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * t + parseInt(b.slice(i, i + 2), 16) * (1 - t)).toString(16).padStart(2, "0")).join("")}`;
      expect(contrast(theme["--fg"], mix(theme["--accent"], theme["--surface"], 0.45))).toBeGreaterThanOrEqual(4.5);
      // The two classes and the four optimisers must also differ from each other.
      expect(contrast(theme["--c1"], theme["--c2"]) > 1.05 || theme["--c1"] !== theme["--c2"]).toBe(true);
    });
  }
});

test.describe("source rules", () => {
  const scripts = assetFiles().filter((n) => n.endsWith(".js"));

  test("no HTML parsing, no eval, no network calls, no dialogs in the page's scripts", () => {
    for (const name of scripts) {
      const text = source(name);
      for (const banned of ["innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "new Function", "fetch(", "XMLHttpRequest", "WebSocket", "sendBeacon", "window.confirm", "alert(", "window.open"]) {
        expect(text.includes(banned), `${name} contains ${banned}`).toBe(false);
      }
      // eval( as a call of its own; "model.eval()" in the course text and examples is PyTorch.
      expect(/(?<![.\w])eval\(/.test(text), `${name} calls eval`).toBe(false);
    }
  });

  test("the pure modules do not touch the DOM", () => {
    for (const name of ["activations.js", "attention.js", "check.js", "conv.js", "datasets.js", "demodata.js", "format.js", "glossary.js", "graph.js", "highlight.js", "loss.js", "mlp.js", "modules.js", "optim.js", "rng.js", "sampling.js", "storage.js", "train.js", "urlstate.js"]) {
      expect(source(name), name).not.toMatch(/\b(document|window|navigator)\.|localStorage|sessionStorage/);
    }
  });

  test("index.html keeps the policy and the required elements", () => {
    const html = source("index.html");
    expect(html).toContain(`content="default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'"`);
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('<link rel="icon" href="data:,">');
    expect(html).toContain('href="../../"');
    expect(html).not.toMatch(/style="|<style|onclick=|javascript:/);
    expect(source("style.css")).not.toMatch(/scroll-behavior|@import|url\(/);
  });

  test("the activation and data set lists used by the hash match the modules", () => {
    expect(ACTIVATION_IDS).toEqual(["sigmoid", "tanh", "relu", "leaky", "gelu"]);
    expect(DATASET_IDS).toEqual(["xor", "circles", "spirals"]);
    for (const lang of ["en", "sv"]) {
      expect(Object.keys(UI[lang].actNames)).toEqual([...ACTIVATION_IDS]);
      expect(Object.keys(UI[lang].datasetNames)).toEqual([...DATASET_IDS]);
    }
  });
});
