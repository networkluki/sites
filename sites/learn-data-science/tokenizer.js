// A small syntax highlighter for the two languages shown on this page: Python and SQL. Pure, so
// the unit tests run it in Node. It never loses or duplicates a character: joining the token texts
// gives the input back. The page turns tokens into <span class="tok-…"> elements with
// textContent, never into HTML strings. (Same approach as the tokenizer in the code-snippets site,
// reduced to what this page needs.)

export const KINDS = Object.freeze(["comment", "string", "number", "keyword", "function", "plain"]);
export const TOKENIZER_LANGS = Object.freeze(["python", "sql"]);
export const MAX_TOKENIZE = 50_000; // longer input is returned as one plain token

const words = (text) => new Set(text.split(/\s+/).filter(Boolean));

const PYTHON_KEYWORDS = words(
  "and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield None True False",
);
const SQL_KEYWORDS = words(
  "select from where and or not null is in as on join left right inner outer union all insert into values update set delete create table primary key unique default order by group having limit offset distinct case when then else end between like asc desc integer real text",
);

const isIdentStart = (ch) => /[A-Za-z_]/.test(ch);
const isIdent = (ch) => /[A-Za-z0-9_]/.test(ch);
const isDigit = (ch) => ch >= "0" && ch <= "9";

/** End index (exclusive) of the Python string that opens at i with the quote at q. */
function pythonStringEnd(code, q) {
  const quote = code[q];
  if (code.startsWith(quote.repeat(3), q)) {
    const end = code.indexOf(quote.repeat(3), q + 3);
    return end === -1 ? code.length : end + 3;
  }
  let j = q + 1;
  while (j < code.length && code[j] !== quote && code[j] !== "\n") j += code[j] === "\\" ? 2 : 1;
  return Math.min(code.length, j + 1);
}

/** End index of the SQL string that opens at i ('' is an escaped quote). */
function sqlStringEnd(code, i) {
  let j = i + 1;
  while (j < code.length) {
    if (code[j] === "'" && code[j + 1] === "'") j += 2;
    else if (code[j] === "'") return j + 1;
    else j += 1;
  }
  return code.length;
}

function numberEnd(code, i) {
  let j = i;
  while (j < code.length && /[0-9_.]/.test(code[j])) j += 1;
  if (/[eE]/.test(code[j] ?? "") && /[-+0-9]/.test(code[j + 1] ?? "")) {
    j += 2;
    while (j < code.length && isDigit(code[j])) j += 1;
  }
  return j;
}

/** Splits code into tokens: [{ kind, text }]. An unknown language gives one plain token. */
export function tokenize(code, lang) {
  if (typeof code !== "string" || code === "") return [];
  if (!TOKENIZER_LANGS.includes(lang) || code.length > MAX_TOKENIZE) return [{ kind: "plain", text: code }];
  const tokens = [];
  let plain = "";
  const push = (kind, text) => {
    if (kind === "plain") {
      plain += text;
      return;
    }
    if (plain) tokens.push({ kind: "plain", text: plain });
    plain = "";
    tokens.push({ kind, text });
  };
  const python = lang === "python";
  const comment = python ? "#" : "--";
  let i = 0;
  while (i < code.length) {
    const ch = code[i];
    if (code.startsWith(comment, i)) {
      let end = code.indexOf("\n", i);
      if (end === -1) end = code.length;
      push("comment", code.slice(i, end));
      i = end;
    } else if (python && (ch === '"' || ch === "'")) {
      const end = pythonStringEnd(code, i);
      push("string", code.slice(i, end));
      i = end;
    } else if (!python && ch === "'") {
      const end = sqlStringEnd(code, i);
      push("string", code.slice(i, end));
      i = end;
    } else if (isDigit(ch) || (ch === "." && isDigit(code[i + 1] ?? ""))) {
      const end = numberEnd(code, i);
      push("number", code.slice(i, end));
      i = end;
    } else if (isIdentStart(ch)) {
      let end = i + 1;
      while (end < code.length && isIdent(code[end])) end += 1;
      const word = code.slice(i, end);
      const quote = code[end] ?? "";
      if (python && /^[rRbBfFuU]{1,2}$/.test(word) && (quote === '"' || quote === "'")) {
        const stringEnd = pythonStringEnd(code, end);
        push("string", code.slice(i, stringEnd));
        i = stringEnd;
        continue;
      }
      let kind = "plain";
      if (python ? PYTHON_KEYWORDS.has(word) : SQL_KEYWORDS.has(word.toLowerCase())) kind = "keyword";
      else if (code[end] === "(") kind = "function";
      push(kind, word);
      i = end;
    } else {
      push("plain", ch);
      i += 1;
    }
  }
  if (plain) tokens.push({ kind: "plain", text: plain });
  return tokens;
}
