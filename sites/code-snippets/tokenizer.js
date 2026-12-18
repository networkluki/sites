// A small syntax highlighter: one table of rules per language and one scanner. Pure, so the unit
// tests run it in Node. It never loses or duplicates a character: joining the token texts always
// gives the input back (tested on every snippet). The page turns tokens into text nodes and
// <span class="tok-..."> elements built with textContent, never into HTML strings.
//
// Token kinds: comment, string, number, keyword, type, function, plain.

export const KINDS = Object.freeze(["comment", "string", "number", "keyword", "type", "function", "plain"]);
export const MAX_TOKENIZE = 200_000; // longer input is returned as one plain token

const words = (text) => new Set(text.split(/\s+/).filter(Boolean));

// --- Language tables -------------------------------------------------------------------------------

const C_LIKE_TYPES = "void char short int long float double signed unsigned bool size_t ptrdiff_t FILE int8_t int16_t int32_t int64_t uint8_t uint16_t uint32_t uint64_t _Bool _Generic";

const LANGS = {
  python: {
    line: ["#"],
    keywords: words("and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case None True False self cls"),
    types: words("int float str bool list dict set tuple bytes object type complex frozenset range"),
    strings: "python",
  },
  javascript: {
    line: ["//"],
    block: [["/*", "*/"]],
    keywords: words("async await break case catch class const continue debugger default delete do else export extends finally for from function get if import in instanceof let new of return set static super switch this throw try typeof var void while with yield null undefined true false NaN Infinity"),
    types: words("Array Map Set Promise Object String Number Boolean Error Date RegExp Math JSON Symbol BigInt Intl"),
    strings: "js",
    regex: true,
    dollar: true,
  },
  typescript: {
    line: ["//"],
    block: [["/*", "*/"]],
    keywords: words("abstract as async await break case catch class const continue declare default delete do else enum export extends finally for from function get if implements import in infer instanceof interface is keyof let namespace new of override private protected public readonly return satisfies set static super switch this throw try type typeof unique var void while yield null undefined true false never unknown any"),
    types: words("number string boolean bigint symbol object Array Map Set Promise Record Partial Readonly ReadonlyArray Required Pick Omit Error Date RegExp Math JSON Intl"),
    strings: "js",
    regex: true,
    dollar: true,
  },
  go: {
    line: ["//"],
    block: [["/*", "*/"]],
    keywords: words("break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var nil true false iota"),
    types: words("bool byte complex64 complex128 error float32 float64 int int8 int16 int32 int64 rune string uint uint8 uint16 uint32 uint64 uintptr any comparable"),
    strings: "go",
  },
  rust: {
    line: ["//"],
    block: [["/*", "*/"]],
    nested: true,
    keywords: words("as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while"),
    types: words("i8 i16 i32 i64 i128 isize u8 u16 u32 u64 u128 usize f32 f64 bool char str String Vec Option Result Box Some None Ok Err HashMap HashSet BTreeMap BTreeSet"),
    strings: "rust",
    macros: true,
  },
  c: {
    line: ["//"],
    block: [["/*", "*/"]],
    keywords: words("auto break case const continue default do else enum extern for goto if inline register restrict return sizeof static struct switch typedef union volatile while NULL true false"),
    types: words(C_LIKE_TYPES),
    strings: "c",
    preprocessor: true,
  },
  cpp: {
    line: ["//"],
    block: [["/*", "*/"]],
    keywords: words("alignas alignof auto break case catch class concept const consteval constexpr constinit const_cast continue co_await co_return co_yield decltype default delete do dynamic_cast else enum explicit export extern false final for friend goto if inline mutable namespace new noexcept nullptr operator override private protected public reinterpret_cast requires return sizeof static static_assert static_cast struct switch template this throw true try typedef typename union using virtual volatile while"),
    types: words(`${C_LIKE_TYPES} wchar_t char8_t char16_t char32_t string string_view vector map set array optional pair tuple`),
    strings: "cpp",
    preprocessor: true,
  },
  java: {
    line: ["//"],
    block: [["/*", "*/"]],
    keywords: words("abstract assert break case catch class const continue default do else enum extends final finally for goto if implements import instanceof interface native new package permits private protected public record return sealed static strictfp super switch synchronized this throw throws transient try var void volatile when while yield null true false"),
    types: words("boolean byte char double float int long short"),
    strings: "java",
    annotations: true,
  },
  csharp: {
    line: ["//"],
    block: [["/*", "*/"]],
    keywords: words("abstract and as async await base break case catch checked class const continue default delegate do else enum event explicit extern false finally fixed for foreach get goto if implicit in init interface internal is lock namespace new not null operator or out override params partial private protected public readonly record ref required return sealed set sizeof static struct switch this throw true try typeof unchecked unsafe using var virtual void volatile when where while with yield"),
    types: words("bool byte char decimal double float int long object sbyte short string uint ulong ushort nint nuint dynamic"),
    strings: "csharp",
    preprocessor: true,
  },
  kotlin: {
    line: ["//"],
    block: [["/*", "*/"]],
    nested: true,
    keywords: words("abstract annotation as break by catch class companion const constructor continue data do else enum false final finally for fun get if import in infix init inline interface internal is lateinit null object open operator out override package private protected public reified return sealed set super suspend tailrec this throw true try typealias val var vararg when where while"),
    types: words("Int Long Short Byte Double Float Boolean Char String Unit Any Nothing List MutableList Map MutableMap Set MutableSet Array Pair Triple"),
    strings: "kotlin",
    annotations: true,
  },
  swift: {
    line: ["//"],
    block: [["/*", "*/"]],
    nested: true,
    keywords: words("actor any as associatedtype async await break case catch class continue convenience default defer deinit didSet do else enum extension fallthrough false fileprivate final for func get guard if import in indirect init inout internal is lazy let mutating nil nonisolated open operator override private protocol public repeat rethrows return self Self set some static struct subscript super switch throw throws true try typealias var weak where while willSet"),
    types: words("Int Int8 Int16 Int32 Int64 UInt UInt8 UInt16 UInt32 UInt64 Double Float Bool String Character Array Dictionary Set Optional Void Error"),
    strings: "swift",
    annotations: true,
  },
  php: {
    line: ["//", "#"],
    block: [["/*", "*/"]],
    keywords: words("abstract and array as break callable case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile enum extends final finally fn for foreach function global goto if implements include include_once instanceof insteadof interface isset list match namespace new or print private protected public readonly require require_once return static switch throw trait try unset use var while xor yield null true false self parent"),
    types: words("int float string bool void mixed never object iterable"),
    strings: "php",
    dollar: true,
  },
  ruby: {
    line: ["#"],
    keywords: words("alias and begin break case class def defined? do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield require require_relative attr_reader attr_writer attr_accessor include extend raise puts p print lambda proc"),
    types: words(""),
    strings: "ruby",
    regex: true,
  },
  bash: {
    line: ["#"],
    keywords: words("if then else elif fi case esac for select while until do done in function time return local declare readonly export unset shift break continue exit trap source true false set echo printf read mapfile let"),
    types: words(""),
    strings: "bash",
  },
  lua: {
    line: ["--"],
    keywords: words("and break do else elseif end false for function goto if in local nil not or repeat return then true until while"),
    types: words(""),
    strings: "lua",
  },
  sql: {
    line: ["--"],
    block: [["/*", "*/"]],
    keywords: words("select from where and or not null is in as on join left right inner outer cross union all except intersect insert into values update set delete create table view index primary key unique check default foreign references with recursive order by group having limit offset distinct case when then else end cast exists between like glob begin commit rollback transaction conflict do nothing replace if over partition asc desc true false strict without rowid"),
    types: words("integer int real text blob numeric boolean varchar"),
    strings: "sql",
    caseless: true,
  },
};

export const TOKENIZER_LANGS = Object.freeze(Object.keys(LANGS));

// --- Scanner helpers ---------------------------------------------------------------------------------

const isIdStart = (ch, dollar) => /[A-Za-z_]/.test(ch) || (dollar && ch === "$") || ch > "\u007f";
const isIdPart = (ch, dollar) => /[A-Za-z0-9_]/.test(ch) || (dollar && ch === "$") || ch > "\u007f";
const isDigit = (ch) => ch >= "0" && ch <= "9";

/** End index (exclusive) of a number literal starting at i. */
function scanNumber(code, i) {
  const rest = code.slice(i);
  // The fraction needs a digit after the dot, so "1..3" (a range) stops at "1".
  const m = /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*)?\.?\d[\d_]*(?:[eE][+-]?\d+)?)[A-Za-z0-9_]*/.exec(rest);
  return i + Math.max(1, m ? m[0].length : 1);
}

/** Scans a quoted string from i (at the opening delimiter); returns the end index (exclusive). */
function scanQuoted(code, i, open, close, { escape = "\\", multiline = false, doubled = false, interp = null, lang = null } = {}) {
  let j = i + open.length;
  while (j < code.length) {
    if (code.startsWith(close, j)) {
      if (doubled && code.startsWith(close + close, j) && close.length === 1) {
        j += 2;
        continue;
      }
      return j + close.length;
    }
    const ch = code[j];
    if (interp?.skipDouble && code.startsWith(interp.open + interp.open, j)) {
      j += interp.open.length * 2; // {{ is a literal brace
      continue;
    }
    if (interp && code.startsWith(interp.open, j)) {
      j = scanInterpolation(code, j + interp.open.length, interp.close, lang);
      continue;
    }
    if (escape && ch === escape) {
      j += 2;
      continue;
    }
    if (!multiline && ch === "\n") return j; // unterminated: stop at the end of the line
    j += 1;
  }
  return code.length;
}

/** Skips an interpolated expression (balanced brackets, nested strings); returns the index after its end. */
function scanInterpolation(code, j, close, lang) {
  const openOf = { "}": "{", ")": "(" }[close];
  let depth = 1;
  while (j < code.length) {
    const ch = code[j];
    if (ch === "\n" && lang !== "js" && lang !== "kotlin" && lang !== "ruby" && lang !== "csharp" && lang !== "python" && lang !== "swift") return j;
    if (ch === openOf) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) return j + 1;
    } else if (ch === '"' || ch === "'" || ch === "`") {
      const end = lang ? STRING_SCANNERS[lang](code, j, true) : 0;
      if (end > j) {
        j = end;
        continue;
      }
    }
    j += 1;
  }
  return code.length;
}

// Each returns the end of a string literal starting at i, or 0 when there is none at i.
const STRING_SCANNERS = {
  python(code, i) {
    const m = /^(?:[rRbBuUfF]{1,2})?('''|"""|'|")/.exec(code.slice(i, i + 6));
    if (!m) return 0;
    const prefix = m[0].length - m[1].length;
    const q = m[1];
    const isF = /[fF]/.test(code.slice(i, i + prefix));
    return scanQuoted(code, i + prefix, q, q, {
      multiline: q.length === 3,
      interp: isF ? { open: "{", close: "}", skipDouble: true } : null,
      lang: "python",
    }) ;
  },
  js(code, i) {
    const ch = code[i];
    if (ch === "`") return scanQuoted(code, i, "`", "`", { multiline: true, interp: { open: "${", close: "}" }, lang: "js" });
    if (ch === '"' || ch === "'") return scanQuoted(code, i, ch, ch);
    return 0;
  },
  go(code, i) {
    const ch = code[i];
    if (ch === "`") return scanQuoted(code, i, "`", "`", { escape: null, multiline: true });
    if (ch === '"' || ch === "'") return scanQuoted(code, i, ch, ch);
    return 0;
  },
  rust(code, i) {
    const raw = /^b?r(#*)"/.exec(code.slice(i, i + 12));
    if (raw && !(i > 0 && isIdPart(code[i - 1]))) {
      const hashes = raw[1];
      return scanQuoted(code, i + raw[0].length - 1, '"', `"${hashes}`, { escape: null, multiline: true });
    }
    const ch = code[i];
    if (ch === "b" && code[i + 1] === '"' && !(i > 0 && isIdPart(code[i - 1]))) return scanQuoted(code, i + 1, '"', '"', { multiline: true });
    if (ch === '"') return scanQuoted(code, i, '"', '"', { multiline: true });
    if (ch === "'") {
      // A char literal ('a', '\n', '\u{1F600}') - otherwise a lifetime such as 'static.
      const m = /^'(?:\\(?:u\{[0-9a-fA-F]+\}|x[0-9a-fA-F]{2}|.)|[^\\'\n])'/u.exec(code.slice(i, i + 12));
      return m ? i + m[0].length : 0;
    }
    return 0;
  },
  c(code, i) {
    const m = /^(?:u8|u|U|L)?("|')/.exec(code.slice(i, i + 3));
    if (!m || (m[0].length > 1 && i > 0 && isIdPart(code[i - 1]))) return 0;
    const prefix = m[0].length - 1;
    return scanQuoted(code, i + prefix, m[1], m[1]);
  },
  cpp(code, i) {
    const raw = /^(?:u8|u|U|L)?R"([^()\\\s"]{0,16})\(/.exec(code.slice(i, i + 24));
    if (raw && !(i > 0 && isIdPart(code[i - 1]))) {
      const end = code.indexOf(`)${raw[1]}"`, i + raw[0].length);
      return end < 0 ? code.length : end + raw[1].length + 2;
    }
    return STRING_SCANNERS.c(code, i);
  },
  java(code, i) {
    if (code.startsWith('"""', i)) return scanQuoted(code, i, '"""', '"""', { multiline: true });
    const ch = code[i];
    if (ch === '"' || ch === "'") return scanQuoted(code, i, ch, ch);
    return 0;
  },
  csharp(code, i) {
    const m = /^(\$*)(@?)(\$*)("""|")/.exec(code.slice(i, i + 8));
    if (m && !(m[0].length > 1 && i > 0 && isIdPart(code[i - 1]))) {
      const dollars = m[1].length + m[3].length;
      const verbatim = m[2] === "@";
      const q = m[4];
      const start = i + m[0].length - q.length;
      const interp = dollars ? { open: "{", close: "}", skipDouble: true } : null;
      if (q === '"""') return scanQuoted(code, start, '"""', '"""', { escape: null, multiline: true, interp, lang: "csharp" });
      if (verbatim) return scanQuoted(code, start, '"', '"', { escape: null, multiline: true, doubled: true, interp, lang: "csharp" });
      return scanQuoted(code, start, '"', '"', { interp, lang: "csharp" });
    }
    if (code[i] === "'") return scanQuoted(code, i, "'", "'");
    return 0;
  },
  kotlin(code, i) {
    if (code.startsWith('"""', i)) return scanQuoted(code, i, '"""', '"""', { escape: null, multiline: true, interp: { open: "${", close: "}" }, lang: "kotlin" });
    if (code[i] === '"') return scanQuoted(code, i, '"', '"', { interp: { open: "${", close: "}" }, lang: "kotlin" });
    if (code[i] === "'") return scanQuoted(code, i, "'", "'");
    return 0;
  },
  swift(code, i) {
    const m = /^(#*)("""|"|\/)/.exec(code.slice(i, i + 12));
    if (!m) return 0;
    const hashes = m[1];
    const q = m[2];
    if (q === "/") {
      if (!hashes) return 0; // a bare / is division; regex literals here use #/.../#
      const end = code.indexOf(`/${hashes}`, i + hashes.length + 1);
      return end < 0 ? 0 : end + 1 + hashes.length;
    }
    const start = i + hashes.length;
    const interp = { open: hashes ? `\\${hashes}(` : "\\(", close: ")" };
    return scanQuoted(code, start, q, q + hashes, { escape: hashes ? null : "\\", multiline: q === '"""', interp, lang: "swift" });
  },
  php(code, i) {
    const here = /^<<<[ \t]*(['"]?)([A-Za-z_]\w*)\1\r?\n/.exec(code.slice(i, i + 40));
    if (here) {
      const re = new RegExp(`\\n[ \\t]*${here[2]}\\b`, "g");
      re.lastIndex = i + here[0].length - 1;
      const m = re.exec(code);
      return m ? m.index + m[0].length : code.length;
    }
    const ch = code[i];
    if (ch === "'") return scanQuoted(code, i, "'", "'", { multiline: true });
    if (ch === '"') return scanQuoted(code, i, '"', '"', { multiline: true, interp: { open: "{$", close: "}" }, lang: "php" });
    return 0;
  },
  ruby(code, i) {
    const pct = /^%[wWiIqQ]?([[({<|!\/])/.exec(code.slice(i, i + 4));
    if (pct && /[[({<]/.test(pct[1])) {
      const closer = { "[": "]", "(": ")", "{": "}", "<": ">" }[pct[1]];
      return scanQuoted(code, i + pct[0].length - 1, pct[1], closer, { multiline: true });
    }
    const ch = code[i];
    if (ch === "'") return scanQuoted(code, i, "'", "'", { multiline: true });
    if (ch === '"' || ch === "`") return scanQuoted(code, i, ch, ch, { multiline: true, interp: { open: "#{", close: "}" }, lang: "ruby" });
    return 0;
  },
  bash(code, i) {
    const here = /^<<(-?)[ \t]*(['"]?)([A-Za-z_]\w*)\2/.exec(code.slice(i, i + 40));
    if (here && code[i + 2] !== "<" && code[i - 1] !== "<") {
      const lineEnd = code.indexOf("\n", i);
      if (lineEnd < 0) return 0;
      const re = new RegExp(`\\n[\\t]*${here[3]}(?=\\n|$)`, "g");
      re.lastIndex = lineEnd;
      const m = re.exec(code);
      // The rest of the first line stays code; the body (from the next line) is the string.
      return m ? -(m.index + m[0].length) : -code.length;
    }
    const ch = code[i];
    if (ch === "'") return scanQuoted(code, i, "'", "'", { escape: null, multiline: true });
    if (ch === "$" && code[i + 1] === "'") return scanQuoted(code, i + 1, "'", "'", { multiline: true });
    if (ch === '"') return scanQuoted(code, i, '"', '"', { multiline: true, interp: { open: "$(", close: ")" }, lang: "bash" });
    return 0;
  },
  lua(code, i) {
    const long = /^\[(=*)\[/.exec(code.slice(i, i + 12));
    if (long) {
      const close = `]${long[1]}]`;
      const end = code.indexOf(close, i + long[0].length);
      return end < 0 ? code.length : end + close.length;
    }
    const ch = code[i];
    if (ch === '"' || ch === "'") return scanQuoted(code, i, ch, ch);
    return 0;
  },
  sql(code, i) {
    if (code[i] === "'") return scanQuoted(code, i, "'", "'", { escape: null, multiline: true, doubled: true });
    return 0;
  },
};

/** True when a / at this point starts a regular expression rather than a division. */
function regexAllowed(prev) {
  if (!prev) return true;
  if (prev.kind === "keyword") return /^(return|typeof|case|do|else|in|of|new|delete|void|throw|yield|await|when|if|unless|and|or|not)$/.test(prev.text);
  if (prev.kind !== "plain") return false;
  const last = prev.text.trimEnd().slice(-1);
  return last === "" || "(,=:[!&|?{};+-*%<>~^".includes(last);
}

function scanRegex(code, i) {
  let j = i + 1;
  let inClass = false;
  while (j < code.length) {
    const ch = code[j];
    if (ch === "\n") return 0;
    if (ch === "\\") {
      j += 2;
      continue;
    }
    if (ch === "[") inClass = true;
    else if (ch === "]") inClass = false;
    else if (ch === "/" && !inClass) {
      j += 1;
      while (j < code.length && /[a-z]/.test(code[j])) j += 1;
      return j;
    }
    j += 1;
  }
  return 0;
}

/** End of a block comment starting at i (nested ones counted when the language allows them). */
function scanBlockComment(code, i, open, close, nested) {
  let depth = 0;
  let j = i;
  while (j < code.length) {
    if (code.startsWith(open, j)) {
      depth += 1;
      j += open.length;
      if (!nested && depth > 1) depth = 1;
      continue;
    }
    if (code.startsWith(close, j)) {
      depth -= 1;
      j += close.length;
      if (depth === 0) return j;
      continue;
    }
    j += 1;
  }
  return code.length;
}

// --- The scanner ---------------------------------------------------------------------------------------

/**
 * Splits code into tokens: [{ kind, text }]. Unknown languages and very long input give a single
 * plain token. Adjacent plain tokens are merged.
 */
export function tokenize(code, lang) {
  const text = typeof code === "string" ? code : "";
  const spec = LANGS[lang];
  if (!spec || text.length > MAX_TOKENIZE) return text ? [{ kind: "plain", text }] : [];
  const tokens = [];
  const push = (kind, part) => {
    if (!part) return;
    const last = tokens[tokens.length - 1];
    if (kind === "plain" && last && last.kind === "plain") last.text += part;
    else tokens.push({ kind, text: part });
  };
  const prevSignificant = () => {
    for (let k = tokens.length - 1; k >= 0; k--) {
      if (tokens[k].kind === "comment") continue;
      if (tokens[k].kind === "plain" && !tokens[k].text.trim()) continue;
      return tokens[k];
    }
    return null;
  };
  const scanString = STRING_SCANNERS[spec.strings];
  const atLineStart = (i) => {
    let k = i - 1;
    while (k >= 0 && (text[k] === " " || text[k] === "\t")) k -= 1;
    return k < 0 || text[k] === "\n";
  };

  let i = 0;
  while (i < text.length) {
    const ch = text[i];

    // Ruby =begin ... =end block comments.
    if (lang === "ruby" && ch === "=" && atLineStart(i) && text.startsWith("=begin", i)) {
      const end = text.indexOf("\n=end", i);
      const stop = end < 0 ? text.length : end + 5;
      push("comment", text.slice(i, stop));
      i = stop;
      continue;
    }

    // Block comments (Lua: --[[ ... ]] and --[==[ ... ]==]).
    if (lang === "lua" && text.startsWith("--[", i)) {
      const long = /^--\[(=*)\[/.exec(text.slice(i, i + 16));
      if (long) {
        const close = `]${long[1]}]`;
        const end = text.indexOf(close, i + long[0].length);
        const stop = end < 0 ? text.length : end + close.length;
        push("comment", text.slice(i, stop));
        i = stop;
        continue;
      }
    }
    const block = spec.block?.find(([open]) => text.startsWith(open, i));
    if (block) {
      const stop = scanBlockComment(text, i, block[0], block[1], spec.nested);
      push("comment", text.slice(i, stop));
      i = stop;
      continue;
    }

    // Line comments. In Bash a # only starts a comment at the start of a word; PHP's #[ is an attribute.
    const line = spec.line?.find((marker) => text.startsWith(marker, i));
    if (line) {
      const bashWord = lang !== "bash" || i === 0 || /[\s;|&(]/.test(text[i - 1]);
      const phpAttr = lang === "php" && text.startsWith("#[", i);
      if (bashWord && !phpAttr) {
        const end = text.indexOf("\n", i);
        const stop = end < 0 ? text.length : end;
        push("comment", text.slice(i, stop));
        i = stop;
        continue;
      }
    }

    // PHP's opening tag.
    if (lang === "php" && text.startsWith("<?php", i)) {
      push("keyword", "<?php");
      i += 5;
      continue;
    }

    // Preprocessor lines (#include, #define ...) and C# directives.
    if (spec.preprocessor && ch === "#" && atLineStart(i)) {
      const m = /^#[ \t]*[A-Za-z_]+/.exec(text.slice(i, i + 32));
      if (m) {
        push("keyword", m[0]);
        i += m[0].length;
        const header = /^[ \t]*<[^>\n]*>/.exec(text.slice(i, i + 200));
        if (header && /include$/.test(m[0])) {
          const lead = header[0].indexOf("<");
          push("plain", header[0].slice(0, lead));
          push("string", header[0].slice(lead));
          i += header[0].length;
        }
        continue;
      }
    }

    // Strings (a negative end from the Bash scanner means: a here-document whose body starts on the next line).
    const end = scanString(text, i);
    if (end < 0) {
      const lineEnd = text.indexOf("\n", i);
      push("plain", text.slice(i, lineEnd));
      push("string", text.slice(lineEnd, -end));
      i = -end;
      continue;
    }
    if (end > i) {
      push("string", text.slice(i, end));
      i = end;
      continue;
    }

    // Regular expression literals (JavaScript, TypeScript, Ruby).
    if (spec.regex && ch === "/" && regexAllowed(prevSignificant())) {
      const stop = scanRegex(text, i);
      if (stop > i) {
        push("string", text.slice(i, stop));
        i = stop;
        continue;
      }
    }

    // Annotations and attributes: @Override, @Serializable, #[derive(...)].
    if (spec.annotations && ch === "@" && isIdStart(text[i + 1] ?? "")) {
      let j = i + 1;
      while (j < text.length && isIdPart(text[j])) j += 1;
      push("keyword", text.slice(i, j));
      i = j;
      continue;
    }
    if (lang === "rust" && text.startsWith("#[", i)) {
      const close = text.indexOf("]", i);
      const stop = close < 0 ? i + 2 : close + 1;
      push("keyword", text.slice(i, stop));
      i = stop;
      continue;
    }
    if (lang === "python" && ch === "@" && atLineStart(i)) {
      const m = /^@[\w.]+/.exec(text.slice(i, i + 64));
      if (m) {
        push("keyword", m[0]);
        i += m[0].length;
        continue;
      }
    }

    // Numbers (not when the digit is part of an identifier).
    if ((isDigit(ch) || (ch === "." && isDigit(text[i + 1] ?? ""))) && !(i > 0 && isIdPart(text[i - 1], spec.dollar))) {
      const stop = scanNumber(text, i);
      push("number", text.slice(i, stop));
      i = stop;
      continue;
    }

    // Ruby symbols (:name) - but not :: or a ternary's ": x".
    if (lang === "ruby" && ch === ":" && /[A-Za-z_]/.test(text[i + 1] ?? "") && text[i - 1] !== ":" && !/[\w)\]]/.test(text[i - 1] ?? "")) {
      let j = i + 1;
      while (j < text.length && isIdPart(text[j])) j += 1;
      push("string", text.slice(i, j));
      i = j;
      continue;
    }

    // Identifiers and keywords.
    if (isIdStart(ch, spec.dollar) || (lang === "ruby" && ch === "@")) {
      let j = i + 1;
      while (j < text.length && isIdPart(text[j], spec.dollar)) j += 1;
      if (lang === "ruby" && /[?!]/.test(text[j] ?? "") && text[j + 1] !== "=") j += 1;
      const word = text.slice(i, j);
      if (spec.macros && text[j] === "!" && text[j + 1] !== "=") {
        push("function", text.slice(i, j + 1));
        i = j + 1;
        continue;
      }
      const lookup = spec.caseless ? word.toLowerCase() : word;
      let kind = "plain";
      if (spec.keywords.has(lookup)) kind = "keyword";
      else if (spec.types.has(lookup)) kind = "type";
      else if (text[j] === "(" && !word.startsWith("$")) kind = "function";
      else if (lang !== "sql" && lang !== "bash" && /^[A-Z][A-Za-z0-9_]*[a-z][A-Za-z0-9_]*$/.test(word)) kind = "type";
      push(kind, word);
      i = j;
      continue;
    }

    push("plain", ch);
    i += 1;
  }
  return tokens;
}

/** Number of tokens of each kind (used by the tests). */
export function countKinds(tokens) {
  const counts = Object.fromEntries(KINDS.map((k) => [k, 0]));
  for (const t of tokens) counts[t.kind] += 1;
  return counts;
}
