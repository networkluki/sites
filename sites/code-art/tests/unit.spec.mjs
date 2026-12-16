// Unit tests of the pure modules (no browser): tokenizer, hashing and randomness, the art
// scenes, the SVG builder, the spider-web geometry and physics, the URL hash, stored data and
// the Swedish/English text.
import { test, expect } from "@playwright/test";
import { analyze } from "../analyze.js";
import { STYLES, artSeed, buildArt } from "../art.js";
import { createRng, fnv1a32, hex8, mix32, mulberry32, valueNoise } from "../hash.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";
import { LANGS, pickLang } from "../i18n.js";
import { COLOR_KEYS, PALETTES, PALETTE_NAMES, SIZES, SIZE_NAMES } from "../palettes.js";
import { createSim, grab, isSettled, pluckEdge, pluckThread, settle, step } from "../physics.js";
import { SAMPLES } from "../samples.js";
import { ORB_ONLY, WEB_PARAMS, WEB_TYPES, buildWeb, defaultWebParams, nearestEdge, webScene } from "../spiderweb.js";
import { KEYS, isBackupKey, isRemembered, parseStoredCode, serialiseCode } from "../storage.js";
import { sceneToSvg, svgNumber } from "../svg.js";
import { K, KINDS, LANGUAGES, MAX_CHARS, detectLanguage, limitInput, lineStarts, tokenize } from "../tokenizer.js";
import { KEYS as HASH_KEYS, MAX_HASH, SPEC, defaults, formatHash, parseHash, parseValue } from "../urlstate.js";

const TAU = Math.PI * 2;

/** [text, kind] of every token that is not whitespace. */
function kinds(code, lang) {
  return tokenize(code, lang)
    .filter((t) => t.kind !== K.space)
    .map((t) => [code.slice(t.start, t.end), KINDS[t.kind]]);
}

/** Tokens must cover the (limited) input exactly, in order, with no gaps or overlaps. */
function expectCoverage(input, lang) {
  const { text } = limitInput(input);
  const tokens = tokenize(input, lang);
  let at = 0;
  let problem = null;
  for (const t of tokens) {
    if (t.start !== at || t.end <= t.start || KINDS[t.kind] === undefined) {
      problem = `bad token ${JSON.stringify(t)} at ${at}`;
      break;
    }
    at = t.end;
  }
  if (!problem && at !== text.length) problem = `tokens end at ${at}, text at ${text.length}`;
  expect(problem, `${lang}: ${JSON.stringify(String(input).slice(0, 40))}`).toBeNull();
  return tokens;
}

// --- Tokenizer -----------------------------------------------------------------------------------

test.describe("tokenizer", () => {
  test("JavaScript: keywords, names, strings, numbers, comments, operators", () => {
    expect(kinds('const s = "a\\"b"; // note', "javascript")).toEqual([
      ["const", "keyword"], ["s", "identifier"], ["=", "operator"], ['"a\\"b"', "string"], [";", "operator"], ["// note", "comment"],
    ]);
    expect(kinds("let x = 0x1F + 1.5e-3 === y", "javascript")).toEqual([
      ["let", "keyword"], ["x", "identifier"], ["=", "operator"], ["0x1F", "number"], ["+", "operator"], ["1.5e-3", "number"], ["===", "operator"], ["y", "identifier"],
    ]);
    expect(kinds("`a\n${b}`\n/* c\nd */ $el", "javascript")).toEqual([["`a\n${b}`", "string"], ["/* c\nd */", "comment"], ["$el", "identifier"]]);
  });

  test("Python: triple-quoted strings, # comments, decorators", () => {
    expect(kinds('@dataclass\ndef f(x):\n    """doc\n    more"""\n    return None # done', "python")).toEqual([
      ["@dataclass", "identifier"], ["def", "keyword"], ["f", "identifier"], ["(", "operator"], ["x", "identifier"], [")", "operator"], [":", "operator"],
      ['"""doc\n    more"""', "string"], ["return", "keyword"], ["None", "keyword"], ["# done", "comment"],
    ]);
  });

  test("Go: raw strings span lines", () => {
    expect(kinds("func main() { s := `a\nb` }", "go")).toEqual([
      ["func", "keyword"], ["main", "identifier"], ["(", "operator"], [")", "operator"], ["{", "operator"], ["s", "identifier"], [":=", "operator"], ["`a\nb`", "string"], ["}", "operator"],
    ]);
  });

  test("Rust: lifetimes are names, character literals are strings", () => {
    expect(kinds("fn f<'a>(c: char) { let x = 'z'; let n = '\\n'; }", "rust")).toEqual([
      ["fn", "keyword"], ["f", "identifier"], ["<", "operator"], ["'a", "identifier"], [">", "operator"], ["(", "operator"], ["c", "identifier"], [":", "operator"], ["char", "identifier"], [")", "operator"],
      ["{", "operator"], ["let", "keyword"], ["x", "identifier"], ["=", "operator"], ["'z'", "string"], [";", "operator"], ["let", "keyword"], ["n", "identifier"], ["=", "operator"], ["'\\n'", "string"], [";", "operator"], ["}", "operator"],
    ]);
  });

  test("C: preprocessor directives and block comments", () => {
    expect(kinds("#include <stdio.h>\n/* hi */ int main(void) { return 0; }", "c").slice(0, 3)).toEqual([["#include", "keyword"], ["<", "operator"], ["stdio", "identifier"]]);
    expect(kinds("/* hi */ int", "c")).toEqual([["/* hi */", "comment"], ["int", "keyword"]]);
  });

  test("Bash: # starts a comment only at the start of a word", () => {
    expect(kinds('echo "$HOME" ${#arr} # note', "bash")).toEqual([
      ["echo", "keyword"], ['"$HOME"', "string"], ["$", "identifier"], ["{", "operator"], ["#", "operator"], ["arr", "identifier"], ["}", "operator"], ["# note", "comment"],
    ]);
  });

  test("HTML/CSS: comments, tags, attribute strings; an apostrophe in text is not a string", () => {
    expect(kinds('<!-- c --><div class="x">It\'s</div>', "html")).toEqual([
      ["<!-- c -->", "comment"], ["<", "operator"], ["div", "keyword"], ["class", "identifier"], ["=", "operator"], ['"x"', "string"], [">", "operator"],
      ["It", "identifier"], ["'", "operator"], ["s", "identifier"], ["</", "operator"], ["div", "keyword"], [">", "operator"],
    ]);
    expect(kinds("@media (min-width: 40rem) { .a { font-size: 2px } }", "html").slice(0, 4)).toEqual([["@media", "keyword"], ["(", "operator"], ["min-width", "identifier"], [":", "operator"]]);
  });

  test("SQL: case-insensitive keywords, '' inside strings, -- comments", () => {
    expect(kinds("SELECT name FROM t WHERE a = 'it''s' -- why", "sql")).toEqual([
      ["SELECT", "keyword"], ["name", "identifier"], ["FROM", "keyword"], ["t", "identifier"], ["WHERE", "keyword"], ["a", "identifier"], ["=", "operator"], ["'it'", "string"], ["'s'", "string"], ["-- why", "comment"],
    ]);
  });

  test("unterminated strings end at the line, unterminated comments and templates at the end", () => {
    expect(kinds('x = "abc\nnext', "javascript")).toEqual([["x", "identifier"], ["=", "operator"], ['"abc', "string"], ["next", "identifier"]]);
    const line = tokenize('x = "abc\nnext', "javascript").find((t) => t.kind === K.identifier && t.start > 5);
    expect(line.line).toBe(1);
    expect(kinds("a /* never closed\nstill", "c")).toEqual([["a", "identifier"], ["/* never closed\nstill", "comment"]]);
    expect(kinds("`open\nforever", "javascript")).toEqual([["`open\nforever", "string"]]);
    expect(kinds('"""open', "python")).toEqual([['"""open', "string"]]);
    expect(kinds("x = 'a\\", "python")).toEqual([["x", "identifier"], ["=", "operator"], ["'a\\", "string"]]);
  });

  test("NUL and other control characters, emoji and right-to-left text", () => {
    expect(kinds("a\0\0b", "javascript")).toEqual([["a", "identifier"], ["\0\0", "operator"], ["b", "identifier"]]);
    // Emoji are whole code points, never split surrogate pairs.
    expect(kinds("😀🕷️x", "javascript")).toEqual([["😀", "operator"], ["🕷", "operator"], ["\ufe0f", "operator"], ["x", "identifier"]]);
    expect(kinds("שלום = 1; مرحبا", "python")).toEqual([["שלום", "identifier"], ["=", "operator"], ["1", "number"], [";", "operator"], ["مرحبا", "identifier"]]);
    expect(kinds("naïve_ñ", "javascript")).toEqual([["naïve_ñ", "identifier"]]);
  });

  test("never throws, and tokens always cover the input exactly", () => {
    const alphabet = ['"', "'", "`", "/", "*", "#", "-", "<", "!", "\\", "\n", "\r", " ", "a", "1", ".", "e", "+", "$", "{", "}", "\0", "😀", "\ud800", "\udc00", "ש", "@", "x"];
    const rng = mulberry32(7);
    for (let i = 0; i < 400; i++) {
      let s = "";
      const len = Math.floor(rng() * 80);
      for (let j = 0; j < len; j++) s += alphabet[Math.floor(rng() * alphabet.length)];
      for (const lang of [...LANGUAGES, "nonsense"]) expectCoverage(s, lang);
    }
    for (const bad of [null, undefined, 42, {}, ["x"]]) expect(tokenize(bad)).toEqual([]);
  });

  test("lines: \\n, \\r\\n and a lone \\r all end a line", () => {
    expect(lineStarts("a\nb\r\nc\rd")).toEqual([0, 2, 5, 7]);
    const tokens = tokenize("a\nb\r\nc\rd", "javascript").filter((t) => t.kind === K.identifier);
    expect(tokens.map((t) => t.line)).toEqual([0, 1, 2, 3]);
  });

  test("input is capped at MAX_CHARS without splitting an emoji", () => {
    expect(MAX_CHARS).toBe(200_000);
    const long = "a".repeat(MAX_CHARS - 1) + "😀" + "b".repeat(10);
    const cut = limitInput(long);
    expect(cut.truncated).toBe(true);
    expect(cut.length).toBe(long.length);
    expect(cut.text.length).toBe(MAX_CHARS - 1);
    expect(limitInput("short")).toEqual({ text: "short", truncated: false, length: 5 });
    const tokens = tokenize("x".repeat(MAX_CHARS + 5000));
    expect(tokens.at(-1).end).toBe(MAX_CHARS);
  });

  test("huge and pathological inputs finish within a time bound", () => {
    test.setTimeout(120_000);
    const rng = mulberry32(99);
    let binary = "";
    for (let i = 0; i < MAX_CHARS; i++) binary += String.fromCharCode(Math.floor(rng() * 65536));
    const cases = {
      binary,
      openComment: "/*" + "a".repeat(MAX_CHARS),
      quotes: '"'.repeat(MAX_CHARS),
      backslashes: "\\".repeat(MAX_CHARS),
      newlines: "\n".repeat(MAX_CHARS),
      operators: "=".repeat(MAX_CHARS),
      nul: "\0".repeat(MAX_CHARS),
      emoji: "😀".repeat(MAX_CHARS / 2),
      rtl: "שלום ".repeat(MAX_CHARS / 5),
      oneLongWord: "a".repeat(MAX_CHARS),
      rustQuotes: "'a".repeat(MAX_CHARS / 2),
    };
    for (const [name, text] of Object.entries(cases)) {
      for (const lang of LANGUAGES) {
        const start = performance.now();
        const tokens = expectCoverage(text, lang);
        const ms = performance.now() - start;
        expect(ms, `${name} as ${lang} took ${Math.round(ms)} ms`).toBeLessThan(1500);
        expect(tokens.length).toBeGreaterThan(0);
      }
      const start = performance.now();
      detectLanguage(text);
      expect(performance.now() - start, `detecting ${name}`).toBeLessThan(1500);
    }
  });

  test("language detection recognises every sample, and gives JavaScript when unsure", () => {
    for (const sample of SAMPLES) expect(detectLanguage(sample.code), sample.id).toBe(sample.id);
    expect(detectLanguage("")).toBe("javascript");
    expect(detectLanguage("hello world")).toBe("javascript");
    expect(SAMPLES.map((s) => s.id).sort()).toEqual([...LANGUAGES].sort());
  });
});

// --- Hashing and randomness ---------------------------------------------------------------------------

test.describe("hashing and randomness", () => {
  test("FNV-1a is deterministic and spreads different inputs", () => {
    expect(fnv1a32("")).toBe(0x811c9dc5);
    expect(fnv1a32("spider")).toBe(fnv1a32("spider"));
    expect(fnv1a32("spider")).not.toBe(fnv1a32("spideR"));
    expect(fnv1a32("a\u0100")).not.toBe(fnv1a32("a\u0001"));
    const seen = new Set();
    for (let i = 0; i < 20_000; i++) seen.add(fnv1a32(`line ${i}`));
    expect(seen.size).toBe(20_000);
    expect(hex8(0)).toBe("00000000");
    expect(hex8(0xdeadbeef)).toBe("deadbeef");
    expect(fnv1a32(null)).toBe(0x811c9dc5);
  });

  test("the PRNG repeats exactly for a seed and differs between seeds", () => {
    const a = mulberry32(1234);
    const b = mulberry32(1234);
    const c = mulberry32(1235);
    const sa = Array.from({ length: 1000 }, a);
    expect(Array.from({ length: 1000 }, b)).toEqual(sa);
    expect(Array.from({ length: 1000 }, c)).not.toEqual(sa);
    for (const v of sa) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    const mean = sa.reduce((s, v) => s + v, 0) / sa.length;
    expect(Math.abs(mean - 0.5)).toBeLessThan(0.05);
    const rng = createRng(5);
    const ints = new Set(Array.from({ length: 500 }, () => rng.int(2, 4)));
    expect([...ints].sort()).toEqual([2, 3, 4]);
    expect(mix32(1, 2)).toBe(mix32(1, 2));
    expect(mix32(1, 2)).not.toBe(mix32(2, 1));
    expect(valueNoise(1.5, 2.5, 9)).toBe(valueNoise(1.5, 2.5, 9));
  });
});

// --- Analysis and art -----------------------------------------------------------------------------

const MARKER = "zebraMarker42";
const CODE = `function ${MARKER}() {\n  const secret = "${MARKER}-value"; // ${MARKER}\n  return 42;\n}\n`;

function badNumbers(value, path = "scene", out = []) {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) out.push(path);
  } else if (Array.isArray(value) || ArrayBuffer.isView(value)) {
    for (let i = 0; i < value.length; i++) badNumbers(value[i], `${path}[${i}]`, out);
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) badNumbers(v, `${path}.${k}`, out);
  }
  return out;
}

test.describe("analysis and art", () => {
  test("the analysis holds numbers only, never text from the code", () => {
    const A = analyze(CODE, "auto");
    expect(A.lang).toBe("javascript");
    expect(JSON.stringify(A)).not.toContain(MARKER);
    expect(JSON.stringify(A)).not.toContain("secret");
    expect(A.counts.comment).toBe(1);
    expect(A.ids.find((id) => id.count === 1 && id.hash === fnv1a32(MARKER))).toBeTruthy();
    expect(A.hash).toBe(fnv1a32(CODE));
  });

  test("the same code and settings always give the same scene; other code or settings change it", () => {
    const A = analyze(CODE);
    for (const style of STYLES) {
      const one = JSON.stringify(buildArt(A, { style, palette: "midnight", size: "square", variation: 3 }));
      const two = JSON.stringify(buildArt(analyze(CODE), { style, palette: "midnight", size: "square", variation: 3 }));
      expect(two, style).toBe(one);
      expect(JSON.stringify(buildArt(analyze(CODE + "x"), { style, palette: "midnight", size: "square", variation: 3 })), style).not.toBe(one);
      expect(JSON.stringify(buildArt(A, { style, palette: "midnight", size: "square", variation: 4 })), style).not.toBe(one);
      // The palette only recolours: the shapes are the same.
      const a = buildArt(A, { style, palette: "neon", size: "square", variation: 3 });
      const b = buildArt(A, { style, palette: "paper", size: "square", variation: 3 });
      expect(JSON.stringify(a.items)).toBe(JSON.stringify(b.items));
    }
    expect(artSeed(1, "web", 0)).not.toBe(artSeed(1, "flow", 0));
    expect(artSeed(1, "web", 0)).not.toBe(artSeed(1, "web", 1));
  });

  test("every style draws finite numbers with known colours, for every size, sample and empty code", () => {
    test.setTimeout(60_000);
    const inputs = [...SAMPLES.map((s) => s.code), "", "\n\n\n", "x"];
    for (const code of inputs) {
      const A = analyze(code);
      for (const style of STYLES) {
        for (const size of SIZE_NAMES) {
          const scene = buildArt(A, { style, size, palette: "midnight" });
          expect([scene.width, scene.height]).toEqual([...SIZES[size]]);
          expect(badNumbers(scene.items), `${style} ${size}`).toEqual([]);
          const colours = scene.items.flatMap((item) => [item.s, item.f]).filter(Boolean);
          expect(colours.filter((c) => !COLOR_KEYS.includes(c))).toEqual([]);
        }
      }
    }
  });

  test("a 200 kB input is analysed and drawn quickly", () => {
    let big = "";
    while (big.length < 250_000) big += SAMPLES[big.length % SAMPLES.length].code;
    const start = performance.now();
    const A = analyze(big);
    expect(A.truncated).toBe(true);
    expect(A.chars).toBe(MAX_CHARS);
    for (const style of STYLES) sceneToSvg(buildArt(A, { style, palette: "ocean" }), PALETTES.ocean);
    expect(performance.now() - start).toBeLessThan(5000);
  });
});

// --- SVG builder ----------------------------------------------------------------------------------

const SVG_TAGS = {
  svg: ["xmlns", "width", "height", "viewBox"],
  defs: [],
  radialGradient: ["id", "gradientUnits", "cx", "cy", "r"],
  stop: ["offset", "stop-color"],
  rect: ["x", "y", "width", "height", "rx", "fill", "fill-opacity"],
  g: ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin"],
  line: ["x1", "y1", "x2", "y2", "stroke", "stroke-width", "stroke-opacity"],
  path: ["d", "fill", "fill-opacity", "stroke", "stroke-width", "stroke-opacity"],
  circle: ["cx", "cy", "r", "fill", "fill-opacity", "stroke", "stroke-width", "stroke-opacity"],
};
const NUMBER = /^-?\d+(\.\d+)?$/;
const COLOUR = /^#[0-9a-f]{6}$/;

function attributeOk(name, value) {
  if (["fill", "stroke", "stop-color"].includes(name)) return COLOUR.test(value) || value === "none" || (name === "fill" && value === "url(#bg)");
  if (name === "d") return /^M[MLQZ0-9 .-]*$/.test(value);
  if (name === "xmlns") return value === "http://www.w3.org/2000/svg";
  if (name === "viewBox") return /^0 0 \d+ \d+$/.test(value);
  if (name === "id") return value === "bg";
  if (name === "gradientUnits") return value === "userSpaceOnUse";
  if (name === "stroke-linecap" || name === "stroke-linejoin") return value === "round";
  return NUMBER.test(value);
}

/**
 * A strict check for the SVG subset the builder writes: well-formed, known tags and attributes
 * only. Returns { count, problems }.
 */
function scanSvg(svg) {
  const problems = [];
  const head = '<?xml version="1.0" encoding="UTF-8"?>\n';
  if (!svg.startsWith(head)) problems.push("no XML declaration");
  const re = /<(\/?)([A-Za-z]+)((?:\s+[A-Za-z-]+="[^"<>&]*")*)\s*(\/?)>|([^<]+)/y;
  const stack = [];
  let count = 0;
  re.lastIndex = head.length;
  while (re.lastIndex < svg.length && problems.length < 5) {
    const at = re.lastIndex;
    const m = re.exec(svg);
    if (!m) {
      problems.push(`unexpected markup at ${at}: ${svg.slice(at, at + 40)}`);
      break;
    }
    if (m[5] !== undefined) {
      if (m[5].trim() !== "") problems.push(`text outside tags: ${m[5].slice(0, 40)}`);
      continue;
    }
    const [, close, tag, attrs, self] = m;
    if (!SVG_TAGS[tag]) {
      problems.push(`unknown tag ${tag}`);
      continue;
    }
    if (close) {
      if (stack.pop() !== tag) problems.push(`unbalanced </${tag}>`);
      continue;
    }
    count++;
    for (const [, name, value] of attrs.matchAll(/([A-Za-z-]+)="([^"]*)"/g)) {
      if (!SVG_TAGS[tag].includes(name)) problems.push(`${tag} has ${name}`);
      else if (!attributeOk(name, value)) problems.push(`${tag} ${name}="${value.slice(0, 40)}"`);
    }
    if (!self) stack.push(tag);
  }
  if (stack.length) problems.push(`unclosed ${stack.join(",")}`);
  return { count, problems };
}

function checkSvg(svg) {
  const { count, problems } = scanSvg(svg);
  expect(problems).toEqual([]);
  return count;
}

test.describe("SVG builder", () => {
  test("art SVGs are well-formed, use only known tags, numbers and palette colours, and hold no code", () => {
    test.setTimeout(60_000);
    const nasty = `${CODE}\n</svg><script>alert("${MARKER}")</script>\n"); alert(1); //\n\${alert(1)} <!-- --> &amp; ]]>`;
    const A = analyze(nasty);
    for (const style of STYLES) {
      for (const palette of PALETTE_NAMES) {
        const svg = sceneToSvg(buildArt(A, { style, palette, size: "phone" }), PALETTES[palette]);
        expect(checkSvg(svg)).toBeGreaterThan(3);
        for (const word of [MARKER, "script", "alert", "secret", "&", "CDATA", "<!--"]) expect(svg, `${style} ${palette} ${word}`).not.toContain(word);
        const colours = svg.match(/#[0-9a-f]{6}/g);
        const allowed = new Set(Object.values(PALETTES[palette]).filter((v) => typeof v === "string"));
        for (const c of colours) expect(allowed.has(c), c).toBe(true);
      }
    }
  });

  test("web SVGs are well-formed for every type and size", () => {
    for (const type of WEB_TYPES) {
      for (const size of SIZE_NAMES) {
        const web = buildWeb({ type, dew: 0.6 }, size);
        const svg = sceneToSvg(webScene(web, PALETTES.neon, { thickness: 1.5, highlight: 0 }), PALETTES.neon);
        expect(checkSvg(svg)).toBeGreaterThan(5);
        expect(svg).toContain(`viewBox="0 0 ${SIZES[size][0]} ${SIZES[size][1]}"`);
      }
    }
  });

  test("anything that is not a finite number or a known colour key is refused (fail closed)", () => {
    const base = { width: 10, height: 10, background: { cx: 5, cy: 5, r: 5, inner: "bg2", outer: "bg" } };
    const bad = [
      { t: "L", x1: '"/><script>alert(1)</script>', y1: 0, x2: 1, y2: 1, s: "fg", w: 1, a: 1 },
      { t: "L", x1: NaN, y1: 0, x2: 1, y2: 1, s: "fg", w: 1, a: 1 },
      { t: "L", x1: Infinity, y1: 0, x2: 1, y2: 1, s: "fg", w: 1, a: 1 },
      { t: "C", x: 1, y: 1, r: 1, f: "red", fa: 1 },
      { t: "C", x: 1, y: 1, r: 1, f: "__proto__", fa: 1 },
      { t: "P", p: [0, 0, "1", 1], s: "fg", w: 1 },
      { t: "S", seg: [0, 0, 1], s: "fg", w: 1 },
      { t: "CS", c: [0, 0], f: "fg" },
      { t: "text", x: 0, y: 0 },
    ];
    for (const item of bad) expect(() => sceneToSvg({ ...base, items: [item] }, PALETTES.midnight), JSON.stringify(item)).toThrow();
    expect(() => sceneToSvg({ ...base, items: [] }, { ...PALETTES.midnight, bg: "red;<script>" })).toThrow();
    expect(svgNumber(-0)).toBe("0");
    expect(svgNumber(1.23456)).toBe("1.23");
    expect(checkSvg(sceneToSvg({ ...base, items: [] }, PALETTES.paper))).toBe(7);
  });
});

// --- Spider webs --------------------------------------------------------------------------------

/** Points of a web (nodes and drawn circles) that lie outside the picture. */
function outside(web) {
  const out = [];
  const check = (x, y, what) => {
    if (!(x >= 0 && x <= web.width && y >= 0 && y <= web.height)) out.push(`${what} ${x.toFixed(1)},${y.toFixed(1)}`);
  };
  for (let i = 0; i < web.x.length; i++) check(web.x[i], web.y[i], `node ${i}`);
  const scene = webScene(web, PALETTES.midnight, { thickness: 3 });
  for (const item of scene.items) {
    if (item.t !== "CS") continue;
    for (let i = 0; i < item.c.length; i += 3) check(item.c[i], item.c[i + 1], "circle");
  }
  return out.slice(0, 5);
}

const angleDiff = (a, b) => Math.abs(((a - b + Math.PI) % TAU + TAU) % TAU - Math.PI);

test.describe("spider-web geometry", () => {
  test("radials are evenly spaced, moved by no more than the irregularity allows", () => {
    for (const irregularity of [0, 0.3, 0.6, 1]) {
      for (const radials of [6, 28, 64]) {
        for (const seed of [1, 2, 3]) {
          const web = buildWeb({ type: "orb", radials, irregularity, seed });
          const { angles, a0, step } = web.meta.orb;
          expect(angles.length).toBe(radials);
          expect(step).toBeCloseTo(TAU / radials, 12);
          const worst = Math.max(...angles.map((a, j) => angleDiff(a, a0 + j * step)));
          expect(worst).toBeLessThanOrEqual(irregularity * 0.35 * step + 1e-9);
          if (irregularity === 0) expect(worst).toBeLessThan(1e-9);
        }
      }
    }
  });

  test("the capture spiral moves outwards: radii grow along every radial and along the spiral", () => {
    for (const spacing of [0.5, 1, 2]) {
      for (const irregularity of [0, 0.5, 1]) {
        for (const [radials, turns] of [[6, 3], [28, 26], [64, 60]]) {
          const web = buildWeb({ type: "orb", radials, turns, spacing, irregularity, seed: 77 });
          const { spiral } = web.meta.orb;
          expect(spiral.r.length).toBe(radials * turns);
          const last = new Map();
          const wrong = [];
          for (let s = 0; s < spiral.r.length; s++) {
            if (s > 0 && !(spiral.u[s] > spiral.u[s - 1])) wrong.push(`u at ${s}`);
            const j = spiral.radial[s];
            if (last.has(j) && !(spiral.r[s] > last.get(j))) wrong.push(`radial ${j} step ${s}`);
            last.set(j, spiral.r[s]);
          }
          expect(wrong.slice(0, 5), `spacing ${spacing} irregularity ${irregularity} ${radials}x${turns}`).toEqual([]);
          // The spiral stays outside the hub and free zone.
          const hubAndFree = Math.min(...spiral.r);
          expect(hubAndFree).toBeGreaterThan(0);
        }
      }
    }
  });

  test("every web stays inside the picture, for every type, size and extreme setting", () => {
    test.setTimeout(120_000);
    const extremes = [{}, ...Object.entries(WEB_PARAMS).flatMap(([key, s]) => [{ [key]: s.min }, { [key]: s.max }])];
    for (const type of WEB_TYPES) {
      for (const size of SIZE_NAMES) {
        for (const extra of [...extremes, { radials: 64, turns: 60, irregularity: 1, dew: 1 }]) {
          for (const seed of [0, 4294967295]) expect(outside(buildWeb({ type, seed, ...extra }, size)), `${type} ${size} ${JSON.stringify(extra)} ${seed}`).toEqual([]);
        }
      }
    }
  });

  test("webs are deterministic, and the seed and settings change them", () => {
    for (const type of WEB_TYPES) {
      const one = buildWeb({ type, seed: 5 });
      expect(JSON.stringify(sceneToSvg(webScene(buildWeb({ type, seed: 5 }), PALETTES.ink), PALETTES.ink))).toBe(JSON.stringify(sceneToSvg(webScene(one, PALETTES.ink), PALETTES.ink)));
      expect(Array.from(buildWeb({ type, seed: 6 }).x)).not.toEqual(Array.from(one.x));
      expect(Array.from(buildWeb({ type, seed: 5, radials: 20 }).x)).not.toEqual(Array.from(one.x));
    }
  });

  test("dew, broken sections and threads", () => {
    for (const type of WEB_TYPES) {
      expect(buildWeb({ type, dew: 0 }).meta.drops).toBe(0);
      expect(buildWeb({ type, dew: 1 }).meta.drops).toBeGreaterThan(buildWeb({ type, dew: 0.2 }).meta.drops);
      const web = buildWeb({ type });
      // Every edge belongs to a thread, and threads are listed in keyboard order.
      for (let e = 0; e < web.ea.length; e++) expect(web.threads[web.thread[e]].edges).toContain(e);
      expect(web.threads.every((t) => t.edges.length > 0)).toBe(true);
    }
    const whole = buildWeb({ type: "orb", broken: 0, radials: 20, turns: 10 });
    expect(whole.meta.broken).toBe(0);
    expect(whole.threads.filter((t) => t.kind === "spiral").reduce((n, t) => n + t.edges.length, 0)).toBe(20 * 10 - 1);
    expect(buildWeb({ type: "orb", broken: 1 }).meta.broken).toBeGreaterThan(0.1);
    expect(whole.threads[0].kind).toBe("radial");
    expect(whole.threads.filter((t) => t.kind === "radial").length).toBe(20);
    expect(ORB_ONLY).toEqual(["spacing", "hub", "freezone"]);
    expect(defaultWebParams().type).toBe("orb");
  });

  test("nearestEdge finds the thread under a point", () => {
    const web = buildWeb({ type: "orb" });
    const e = 100;
    const mx = (web.x[web.ea[e]] + web.x[web.eb[e]]) / 2;
    const my = (web.y[web.ea[e]] + web.y[web.eb[e]]) / 2;
    expect(nearestEdge(web, web.x, web.y, mx, my, 5)).toBe(e);
    expect(nearestEdge(web, web.x, web.y, -500, -500, 10)).toBe(-1);
  });
});

test.describe("web physics", () => {
  test("a pluck moves the web, anchors stay put, and it settles again", () => {
    const web = buildWeb({ type: "orb" });
    const sim = createSim(web);
    pluckThread(sim, 3);
    let energy = step(sim, 1 / 120);
    expect(energy).toBeGreaterThan(1e-6);
    let maxD = 0;
    let fixedMoved = 0;
    for (let i = 0; i < 60 * 12; i++) {
      energy = step(sim, 1 / 120);
      for (let n = 0; n < sim.n; n++) {
        const d = Math.hypot(sim.dx[n], sim.dy[n]);
        if (web.fixed[n] && d !== 0) fixedMoved++;
        maxD = Math.max(maxD, d);
      }
    }
    expect(fixedMoved).toBe(0);
    expect(maxD).toBeGreaterThan(0);
    expect(maxD).toBeLessThanOrEqual(sim.maxD + 1e-9);
    expect(isSettled(energy)).toBe(true);
    settle(sim);
    expect(Array.from(sim.px)).toEqual(Array.from(web.x));
  });

  test("dragging holds a node; wind keeps the web moving", () => {
    const web = buildWeb({ type: "cosmic" });
    const sim = createSim(web);
    const node = web.ea[5];
    grab(sim, node, 1e6, 0);
    step(sim, 1 / 60);
    expect(sim.dx[node]).toBeCloseTo(sim.maxD, 6);
    grab(sim, -1);
    pluckEdge(sim, 2, 0.3);
    let energy = 0;
    for (let i = 0; i < 2000; i++) energy = step(sim, 1 / 60, 1);
    expect(isSettled(energy)).toBe(false);
  });
});

// --- URL hash -------------------------------------------------------------------------------------

test.describe("URL hash", () => {
  test("valid values are read; defaults fill the rest", () => {
    const { values, given, invalid } = parseHash("#view=web&type=cosmic&radials=40&spacing=1.25&theme=neon&seed=123&style=flow&var=17&fp=0a1b2c3d&syntax=rust");
    expect(invalid).toEqual([]);
    expect(given.sort()).toEqual(["fp", "radials", "seed", "spacing", "style", "syntax", "theme", "type", "var", "view"]);
    expect(values).toMatchObject({ view: "web", type: "cosmic", radials: 40, spacing: 1.25, theme: "neon", seed: 123, style: "flow", var: 17, fp: "0a1b2c3d", syntax: "rust" });
    expect(values.turns).toBe(WEB_PARAMS.turns.def);
    expect(values.palette).toBeNull();
  });

  test("invalid values are rejected and reported, unknown keys ignored (fail closed)", () => {
    const bad = {
      view: ["admin", ""], style: ["<script>", "WEB"], palette: ["red"], size: ["huge"], var: ["-1", "10000", "1e3", "0x10", " 5", "05"],
      fp: ["0A1B2C3D", "123", "zzzzzzzz"], type: ["funnel"], radials: ["5", "65", "28.5", "NaN", "Infinity"], spacing: ["0.4", "2.01", "1,5", ".5"],
      irregularity: ["-0", "1.1"], seed: ["4294967296", "-1", "99999999999"], syntax: ["perl"], theme: ["constructor"],
    };
    for (const [key, values] of Object.entries(bad)) {
      for (const raw of values) {
        const parsed = parseHash(`#${key}=${encodeURIComponent(raw)}`);
        expect(parsed.invalid, `${key}=${raw}`).toEqual([key]);
        expect(parsed.values[key]).toEqual(SPEC[key].def);
      }
    }
    const mixed = parseHash("#radials=999&type=evil&seed=42&__proto__=1&constructor=x&hasOwnProperty=1");
    expect(mixed.invalid.sort()).toEqual(["radials", "type"]);
    expect(mixed.given).toEqual(["seed"]);
    expect(Object.getPrototypeOf(mixed.values)).toBe(Object.prototype);
    expect(parseHash("#radials=30&radials=40").values.radials).toBe(30);
  });

  test("plain fragments, empty and over-long hashes", () => {
    expect(parseHash("#main")).toEqual({ values: defaults(), given: [], invalid: [] });
    expect(parseHash("")).toEqual({ values: defaults(), given: [], invalid: [] });
    expect(parseHash(null).given).toEqual([]);
    const long = parseHash(`#seed=1&x=${"a".repeat(MAX_HASH)}`);
    expect(long.given).toEqual([]);
    expect(long.invalid).toEqual(["(too long)"]);
  });

  test("format and parse round-trip, and no key can carry free text such as code", () => {
    const values = { ...defaults(), view: "web", type: "sheet", radials: 12, spacing: 0.75, palette: "ink", seed: 4294967295, fp: "deadbeef", var: 9999 };
    const hash = formatHash(values);
    expect(hash.startsWith("#view=web&")).toBe(true);
    expect(parseHash(hash).values).toEqual(values);
    expect(formatHash({ ...values, code: "console.log(1)", palette: "<b>" })).not.toMatch(/code|console|<b>|%3Cb/);
    for (const key of HASH_KEYS) expect(parseValue(key, `const x = "${MARKER}";`).ok, key).toBe(false);
  });
});

// --- Stored data ----------------------------------------------------------------------------------

test.describe("stored data", () => {
  test("stored code is validated; anything else is reported as corrupt", () => {
    expect(KEYS.code).toBe("sites.code-art.code");
    expect(KEYS.remember).toBe("sites.code-art.remember");
    expect(Object.values(KEYS).filter((k) => typeof k === "string").every((k) => k.startsWith("sites.code-art."))).toBe(true);
    expect(KEYS.backup(5)).toBe("sites.code-art.code.backup-5");
    expect(isBackupKey(KEYS.backup(1765000000000))).toBe(true);
    for (const key of [KEYS.code, KEYS.remember, KEYS.lang, "sites.code-art.code.backup-", "sites.code-art.code.backup-1x", "other.code.backup-1", null]) {
      expect(isBackupKey(key), String(key)).toBe(false);
    }
    expect(parseStoredCode(null)).toEqual({ status: "none", code: "" });
    expect(parseStoredCode(serialiseCode("let a = 1;"))).toEqual({ status: "ok", code: "let a = 1;" });
    for (const raw of ["{", "[]", "null", '"text"', '{"v":2,"code":"x"}', '{"v":1,"code":5}', JSON.stringify({ v: 1, code: "x".repeat(MAX_CHARS + 1) })]) {
      expect(parseStoredCode(raw).status, raw.slice(0, 20)).toBe("corrupt");
    }
    expect(JSON.parse(serialiseCode("y".repeat(MAX_CHARS + 10))).code.length).toBe(MAX_CHARS);
    expect(isRemembered("1")).toBe(true);
    for (const raw of [null, "", "true", "0", "yes"]) expect(isRemembered(raw)).toBe(false);
  });
});

// --- Text -----------------------------------------------------------------------------------------

function shape(value) {
  if (typeof value === "function") return "function";
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((k) => [k, shape(value[k])]));
  return typeof value;
}

function strings(value, path, out) {
  if (typeof value === "string") out.push([path, value]);
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) strings(v, `${path}.${k}`, out);
  return out;
}

test.describe("Swedish and English text", () => {
  test("both languages have the same keys and types, and no empty text", () => {
    expect(shape(SV)).toEqual(shape(EN));
    for (const [path, text] of [...strings(EN, "en", []), ...strings(SV, "sv", [])]) expect(text.trim(), path).not.toBe("");
    for (const t of [EN, SV]) {
      for (const style of STYLES) expect(t.styles[style] && t.styleHints[style]).toBeTruthy();
      for (const p of PALETTE_NAMES) expect(t.palettes[p]).toBeTruthy();
      for (const s of SIZE_NAMES) expect(t.sizes[s]).toBeTruthy();
      for (const k of KINDS) expect(t.kinds[k]).toBeTruthy();
      for (const l of LANGUAGES) expect(t.languages[l]).toBeTruthy();
      for (const w of WEB_TYPES) expect(t.webTypes[w] && t.webTypeHints[w]).toBeTruthy();
      for (const p of Object.keys(WEB_PARAMS)) expect(t.params[p]).toBeTruthy();
    }
  });

  test("text functions give sentences in each language", () => {
    const args = { style: "S", lines: "12", lineCount: 12, lang: "Go", counts: "c", palette: "P", size: "Z" };
    expect(EN.artDesc(args)).toBe("S made from 12 lines of Go: c. Palette: P. Z.");
    expect(SV.artDesc(args)).toBe("S av 12 rader Go: c. Färgskala: P. Z.");
    expect(EN.artDesc({ ...args, lines: "1", lineCount: 1 })).toContain("1 line of");
    expect(SV.codeStats("1", "5", 1)).toBe("1 rad · 5 tecken");
    expect(EN.kindCount("string", "1", 1)).toBe("1 string");
    expect(EN.kindCount("string", "2", 2)).toBe("2 strings");
    expect(SV.kindCount("comment", "3", 3)).toBe("3 kommentarer");
    expect(EN.joinList(["a", "b", "c"])).toBe("a, b and c");
    expect(SV.joinList(["a", "b", "c"])).toBe("a, b och c");
    for (const type of WEB_TYPES) {
      for (const t of [EN, SV]) {
        const text = t.webDesc({ kind: type, type: "T", radials: "1", turns: "2", drops: "3", broken: "4 %", theme: "M", size: "Z" });
        expect(text).toMatch(/^T .+\. .+: M\. Z\.$/);
      }
    }
  });

  test("language choice: stored, then browser, then English", () => {
    expect(LANGS).toEqual(["sv", "en"]);
    expect(pickLang("sv", ["en-US"])).toBe("sv");
    expect(pickLang(null, ["de-DE", "sv-SE"])).toBe("sv");
    expect(pickLang("xx", ["fi"])).toBe("en");
    expect(pickLang(undefined, undefined)).toBe("en");
  });
});

test("samples are distinct and short", () => {
  const prints = new Set(SAMPLES.map((s) => fnv1a32(s.code)));
  expect(prints.size).toBe(SAMPLES.length);
  for (const sample of SAMPLES) {
    expect(sample.code.split("\n").length).toBeLessThanOrEqual(30);
    expect(analyze(sample.code).tokenCount).toBeGreaterThan(40);
  }
});

test("every own script and style URL carries the current version token", async () => {
  // A deploy must give the page new URLs for changed code, or a browser may run new HTML with
  // cached old scripts (that broke a page here once). See tests/version.mjs.
  const { computeToken, references } = await import("./version.mjs");
  const token = computeToken();
  const refs = references();
  expect(refs.filter((r) => r.file === "index.html").map((r) => r.target).sort()).toEqual(["app.js", "style.css"]);
  expect(refs.length).toBeGreaterThan(20);
  const stale = refs.filter((r) => r.token !== token).map((r) => `${r.file}: ${r.target}?v=${r.token ?? "(none)"}`);
  expect(stale, `run: node sites/code-art/tests/version.mjs --write  (expected ?v=${token})`).toEqual([]);
});
