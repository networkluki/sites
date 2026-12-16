// Splits any text into kinds of tokens for the art. The text is never run or evaluated: the
// tokenizer only compares characters. It makes one pass with no backtracking regular
// expressions, so the time grows linearly with the input, and any input (binary-looking text,
// NUL characters, emoji, right-to-left text, unterminated strings and comments) gives tokens
// without throwing. Input longer than MAX_CHARS is cut first.

export const KINDS = Object.freeze(["keyword", "identifier", "string", "number", "comment", "operator", "space"]);
export const K = Object.freeze({ keyword: 0, identifier: 1, string: 2, number: 3, comment: 4, operator: 5, space: 6 });
export const LANGUAGES = Object.freeze(["javascript", "python", "go", "rust", "c", "bash", "html", "sql"]);
export const MAX_CHARS = 200_000;

const words = (text) => new Set(text.split(/\s+/).filter(Boolean));

// Keywords, plus a few built-in names that read as keywords. SQL and HTML/CSS are matched
// without regard to case, so their sets are lower case.
const KEYWORDS = {
  javascript: words(`async await break case catch class const continue debugger default delete do else export
    extends false finally for from function get if import in instanceof let new null of return set static super
    switch this throw true try typeof undefined var void while with yield`),
  python: words(`False None True and as assert async await break case class continue def del elif else except
    finally for from global if import in is lambda match nonlocal not or pass raise return try while with yield
    self print len range`),
  go: words(`break case chan const continue default defer else fallthrough for func go goto if import interface
    map package range return select struct switch type var nil true false iota make new len append string int
    int64 float64 bool byte rune error`),
  rust: words(`as async await break const continue crate dyn else enum extern false fn for if impl in let loop
    match mod move mut pub ref return self Self static struct super trait true type unsafe use where while i32
    i64 u8 u32 u64 usize f32 f64 bool str String Vec Option Some None Result Ok Err`),
  c: words(`auto break case char const continue default do double else enum extern float for goto if inline int
    long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile
    while bool true false NULL size_t uint8_t uint32_t #include #define #ifdef #ifndef #endif #if #else #pragma`),
  bash: words(`if then else elif fi case esac for select while until do done in function time return exit local
    export readonly declare unset shift echo printf read cd test source set trap true false`),
  html: words(`html head body title meta link script style div span a p img ul ol li nav header footer main
    section article aside h1 h2 h3 h4 h5 h6 button input form label select option textarea table tr td th
    canvas svg template slot doctype color background display grid flex margin padding border width height
    font position top left right bottom transform transition animation opacity content gap @media @import
    @keyframes @font-face @supports var calc`),
  sql: words(`select from where insert into values update set delete create table drop alter add column primary
    key foreign references index view join inner left right outer full on as and or not null is in between
    like order by group having limit offset distinct union all case when then else end exists count sum avg
    min max integer int text varchar char boolean date timestamp default unique check with returning asc desc`),
};
const CASE_INSENSITIVE = new Set(["sql", "html"]);

// String modes: single line or multi line, with or without backslash escapes.
const S_LINE = 1; // ends at the end of the line when unterminated
const S_MULTI = 2;
const S_RAW = 3; // multi line, no escapes
const S_RAW_LINE = 4;

const SYNTAX = {
  javascript: { line: ["//"], block: [["/*", "*/"]], strings: { '"': S_LINE, "'": S_LINE, "`": S_MULTI }, dollar: true },
  python: { line: ["#"], block: [], strings: { '"': S_LINE, "'": S_LINE }, triple: true, prefix: "@" },
  go: { line: ["//"], block: [["/*", "*/"]], strings: { '"': S_LINE, "'": S_LINE, "`": S_RAW } },
  rust: { line: ["//"], block: [["/*", "*/"]], strings: { '"': S_MULTI }, rustChar: true },
  c: { line: ["//"], block: [["/*", "*/"]], strings: { '"': S_LINE, "'": S_LINE }, prefix: "#" },
  bash: { line: ["#"], block: [], strings: { '"': S_MULTI, "'": S_RAW, "`": S_MULTI }, dollar: true, hashAtWordStart: true },
  html: { line: [], block: [["<!--", "-->"], ["/*", "*/"]], strings: { '"': S_LINE, "'": S_LINE }, prefix: "@", hyphen: true, tagStrings: true },
  sql: { line: ["--"], block: [["/*", "*/"]], strings: { "'": S_RAW, '"': S_RAW, "`": S_RAW_LINE } },
};

const LETTER = /^\p{L}$/u;
const ID_PART = /^[\p{L}\p{M}\p{N}\p{Pc}]$/u;
const OPERATOR_RUN = new Set("=+-*/%<>!&|^~?:.".split("").map((c) => c.charCodeAt(0)));

const isDigit = (c) => c >= 48 && c <= 57;
const isAsciiLetter = (c) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122);

function isSpace(c) {
  return (
    c === 32 || (c >= 9 && c <= 13) || c === 0xa0 || c === 0x1680 || (c >= 0x2000 && c <= 0x200a) ||
    c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x3000 || c === 0xfeff
  );
}

const isControl = (c) => (c < 32 && !isSpace(c)) || (c >= 0x7f && c <= 0x9f);

/** The code point at i (a lone surrogate counts as itself). */
function codePoint(text, i) {
  const c = text.charCodeAt(i);
  if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) {
    const d = text.charCodeAt(i + 1);
    if (d >= 0xdc00 && d <= 0xdfff) return (c - 0xd800) * 0x400 + (d - 0xdc00) + 0x10000;
  }
  return c;
}

const cpLength = (cp) => (cp > 0xffff ? 2 : 1);

function isIdStart(cp, syn) {
  if (cp < 128) return isAsciiLetter(cp) || cp === 95 || (cp === 36 && Boolean(syn.dollar));
  return LETTER.test(String.fromCodePoint(cp));
}

function isIdPart(cp, syn) {
  if (cp < 128) return isAsciiLetter(cp) || isDigit(cp) || cp === 95 || (cp === 36 && Boolean(syn.dollar));
  return ID_PART.test(String.fromCodePoint(cp));
}

/** Cuts text to MAX_CHARS without splitting a surrogate pair. Non-strings become "". */
export function limitInput(input) {
  const text = typeof input === "string" ? input : "";
  if (text.length <= MAX_CHARS) return { text, truncated: false, length: text.length };
  let end = MAX_CHARS;
  const last = text.charCodeAt(end - 1);
  if (last >= 0xd800 && last <= 0xdbff) end -= 1;
  return { text: text.slice(0, end), truncated: true, length: text.length };
}

/** Start offsets of every line. A line ends at "\n", "\r\n" or a lone "\r". */
export function lineStarts(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 10) starts.push(i + 1);
    else if (c === 13 && text.charCodeAt(i + 1) !== 10) starts.push(i + 1);
  }
  return starts;
}

function countLines(text, from, to) {
  let lines = 0;
  for (let i = from; i < to; i++) {
    const c = text.charCodeAt(i);
    if (c === 10 || (c === 13 && text.charCodeAt(i + 1) !== 10)) lines++;
  }
  return lines;
}

/** End (exclusive) of a string that opens at i with `quote`. */
function scanString(text, i, quote, mode) {
  const n = text.length;
  const escapes = mode === S_LINE || mode === S_MULTI;
  const singleLine = mode === S_LINE || mode === S_RAW_LINE;
  const q0 = quote.charCodeAt(0);
  let j = i + quote.length;
  while (j < n) {
    const d = text.charCodeAt(j);
    if (escapes && d === 92) {
      j += 2;
      continue;
    }
    if (singleLine && (d === 10 || d === 13)) return j;
    if (d === q0 && (quote.length === 1 || text.startsWith(quote, j))) return j + quote.length;
    j++;
  }
  return n;
}

/**
 * Splits text into tokens: { kind, start, end, line }, where kind is an index into KINDS,
 * start/end are UTF-16 offsets and line is the 0-based line where the token starts.
 */
export function tokenize(input, lang = "javascript") {
  const { text } = limitInput(input);
  const syn = SYNTAX[lang] ?? SYNTAX.javascript;
  const keywords = KEYWORDS[lang] ?? KEYWORDS.javascript;
  const lower = CASE_INSENSITIVE.has(lang);
  const n = text.length;
  const out = [];
  let i = 0;
  let line = 0;
  let lastSig = 10; // the last character of the last token that was not whitespace
  let inTag = false;

  const commentAt = (j) => {
    for (const open of syn.line) {
      if (!text.startsWith(open, j)) continue;
      if (syn.hashAtWordStart && open === "#") {
        const prev = j === 0 ? 10 : text.charCodeAt(j - 1);
        if (!(isSpace(prev) || prev === 59 || prev === 40)) continue;
      }
      return { open, close: null };
    }
    for (const [open, close] of syn.block) if (text.startsWith(open, j)) return { open, close };
    return null;
  };

  const push = (kind, start, end, startLine) => {
    out.push({ kind, start, end, line: startLine });
    if (kind !== K.space) lastSig = text.charCodeAt(end - 1);
  };

  while (i < n) {
    const c = text.charCodeAt(i);
    const start = i;
    const startLine = line;

    // Whitespace and line breaks.
    if (isSpace(c)) {
      while (i < n && isSpace(text.charCodeAt(i))) {
        const d = text.charCodeAt(i);
        if (d === 10 || (d === 13 && text.charCodeAt(i + 1) !== 10)) line++;
        i++;
      }
      push(K.space, start, i, startLine);
      continue;
    }

    // Comments.
    const comment = commentAt(i);
    if (comment) {
      if (comment.close === null) {
        while (i < n) {
          const d = text.charCodeAt(i);
          if (d === 10 || d === 13) break;
          i++;
        }
      } else {
        const close = text.indexOf(comment.close, i + comment.open.length);
        i = close < 0 ? n : close + comment.close.length;
        line += countLines(text, start, i);
      }
      push(K.comment, start, i, startLine);
      continue;
    }

    // Strings.
    const ch = text[i];
    if (syn.triple && (text.startsWith('"""', i) || text.startsWith("'''", i))) {
      i = scanString(text, i, text.slice(i, i + 3), S_MULTI);
      line += countLines(text, start, i);
      push(K.string, start, i, startLine);
      continue;
    }
    if (syn.rustChar && c === 39) {
      const next = i + 1 < n ? codePoint(text, i + 1) : 0;
      const after = i + 1 + cpLength(next);
      if (next === 92 || (next && next !== 10 && next !== 13 && text.charCodeAt(after) === 39)) {
        i = scanString(text, i, "'", S_LINE);
        push(K.string, start, i, startLine);
        continue;
      }
      if (next && isIdStart(next, syn)) {
        i += 1;
        while (i < n && isIdPart(codePoint(text, i), syn)) i += cpLength(codePoint(text, i));
        push(K.identifier, start, i, startLine);
        continue;
      }
    }
    const mode = syn.strings[ch];
    if (mode && (!syn.tagStrings || inTag || "=:(,[".includes(String.fromCharCode(lastSig)))) {
      i = scanString(text, i, ch, mode);
      line += countLines(text, start, i);
      push(K.string, start, i, startLine);
      continue;
    }

    // Numbers.
    if (isDigit(c) || (c === 46 && isDigit(text.charCodeAt(i + 1)))) {
      const hex = c === 48 && (text.charCodeAt(i + 1) | 32) === 120;
      i++;
      while (i < n) {
        const d = text.charCodeAt(i);
        if (isDigit(d) || isAsciiLetter(d) || d === 95) i++;
        else if (d === 46 && text.charCodeAt(i + 1) !== 46) i++;
        else if ((d === 43 || d === 45) && !hex && (text.charCodeAt(i - 1) | 32) === 101) i++;
        else break;
      }
      push(K.number, start, i, startLine);
      continue;
    }

    // Words: keywords and names, with an optional prefix such as "#include" or "@media".
    const cp = codePoint(text, i);
    const prefixed = syn.prefix && ch === syn.prefix && i + 1 < n && isIdStart(codePoint(text, i + 1), syn);
    if (prefixed || isIdStart(cp, syn)) {
      i += prefixed ? 1 : 0;
      while (i < n) {
        const p = codePoint(text, i);
        if (isIdPart(p, syn)) i += cpLength(p);
        else if (syn.hyphen && p === 45 && i + 1 < n && isIdStart(codePoint(text, i + 1), syn)) i++;
        else break;
      }
      const word = text.slice(start, i);
      push(keywords.has(lower ? word.toLowerCase() : word) ? K.keyword : K.identifier, start, i, startLine);
      continue;
    }

    // Control characters (binary-looking input): one token per run, at most 64 long.
    if (isControl(c)) {
      while (i < n && i - start < 64 && isControl(text.charCodeAt(i))) i++;
      push(K.operator, start, i, startLine);
      continue;
    }

    // Operators and punctuation. Runs such as "===" or "->" are one token, up to 3 long.
    if (OPERATOR_RUN.has(c)) {
      i++;
      while (i < n && i - start < 3 && OPERATOR_RUN.has(text.charCodeAt(i)) && !commentAt(i)) i++;
    } else {
      i += cpLength(cp);
    }
    if (syn.tagStrings) {
      const tagOpen = c === 60 && i < n && (isAsciiLetter(text.charCodeAt(i)) || text.charCodeAt(i) === 47 || text.charCodeAt(i) === 33);
      if (tagOpen) inTag = true;
      else if (text.slice(start, i).includes(">")) inTag = false;
    }
    push(K.operator, start, i, startLine);
  }
  return out;
}

// --- Language detection --------------------------------------------------------------------------
// Simple weighted signals over the first 20 000 characters. Every pattern is linear: no nested
// or overlapping quantifiers, and whitespace runs never touch a neighbouring class that also
// matches whitespace.

const SIGNALS = {
  javascript: [
    [/\bfunction\b/g, 2], [/\bconst [\w$]/g, 2], [/\blet [\w$]/g, 2], [/=>/g, 2], [/\bconsole\./g, 4],
    [/\b(?:document|window)\./g, 4], [/===|!==/g, 3], [/\bfrom ["']/g, 3], [/\bexport (?:default|const|function)\b/g, 3],
  ],
  python: [
    [/^[ \t]*def [A-Za-z_]\w*\(/gm, 5], [/^[ \t]*(?:from [\w.]+ )?import [\w.]+/gm, 2], [/\belif\b/g, 5],
    [/\bself\./g, 3], [/\b(?:None|True|False)\b/g, 2], [/:[ \t]*$/gm, 1], [/\bprint\(/g, 2], [/"""|'''/g, 3],
  ],
  go: [
    [/^package [a-z]/gm, 8], [/\bfunc /g, 4], [/:=/g, 3], [/\bfmt\./g, 5], [/\b(?:chan|defer)\b/g, 3], [/\bgo func\b/g, 3],
  ],
  rust: [
    [/\bfn [a-z_]/g, 4], [/\blet mut\b/g, 6], [/\bimpl\b/g, 4], [/\b[a-z_]+!\(/g, 3], [/&str\b|&mut\b/g, 4],
    [/\bpub fn\b/g, 5], [/\buse [a-z_]+::/g, 5], [/::/g, 1],
  ],
  c: [
    [/^#include\b/gm, 8], [/\bint main\(/g, 6], [/\bprintf\(/g, 4], [/\b(?:malloc|free|sizeof)\(/g, 4],
    [/\b(?:unsigned|struct|typedef)\b/g, 3], [/\bchar \*/g, 4], [/\bNULL\b/g, 2], [/->/g, 1],
  ],
  bash: [
    [/^#![^\n]*\b(?:bash|sh|zsh)\b/gm, 10], [/\bfi\b/g, 4], [/\bdone\b/g, 2], [/\bthen\b/g, 2], [/\becho\b/g, 3],
    [/\$\{?[A-Za-z_]/g, 2], [/\$\(/g, 3], [/\besac\b/g, 6], [/\[\[ /g, 3],
  ],
  html: [
    [/<!DOCTYPE html/gi, 10], [/<\/?[a-zA-Z][\w-]*/g, 1.5], [/\b(?:class|href|src|id)="/g, 2],
    [/^[ \t]*[a-z-]+:[ \t][^;\n]*;/gm, 2], [/@media\b/g, 4], [/<\//g, 2],
  ],
  sql: [
    [/\bSELECT\b/gi, 4], [/\bFROM\b/gi, 2], [/\bWHERE\b/gi, 3], [/\bINSERT INTO\b/gi, 6], [/\bCREATE TABLE\b/gi, 8],
    [/\bJOIN\b/gi, 3], [/\b(?:GROUP|ORDER) BY\b/gi, 5], [/--[ \t]/g, 2],
  ],
};

const MAX_MATCHES = 200;

function countMatches(re, text) {
  re.lastIndex = 0;
  let count = 0;
  while (count < MAX_MATCHES) {
    const m = re.exec(text);
    if (!m) break;
    count++;
    if (m[0].length === 0) re.lastIndex++;
  }
  return count;
}

/** Scores for every language (higher is more likely). */
export function languageScores(input) {
  const { text } = limitInput(input);
  const sample = text.slice(0, 20_000);
  const scores = {};
  for (const lang of LANGUAGES) {
    let score = 0;
    for (const [re, weight] of SIGNALS[lang]) score += countMatches(re, sample) * weight;
    scores[lang] = score;
  }
  return scores;
}

/** The most likely language, or "javascript" when nothing stands out. */
export function detectLanguage(input) {
  const scores = languageScores(input);
  let best = "javascript";
  let bestScore = 0;
  for (const lang of LANGUAGES) {
    if (scores[lang] > bestScore) {
      best = lang;
      bestScore = scores[lang];
    }
  }
  return best;
}
