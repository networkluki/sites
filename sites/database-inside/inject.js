// The security corner: what a database reads when text from a user is glued into a statement, and
// what it reads when the text is sent beside it as a parameter. Pure.
//
// Nothing is run: a small reader for one SELECT on a table of three made-up rows works out the
// answer. tests/inject.spec.mjs compares it with recordings from a real SQLite. Input that the
// reader does not understand is reported as "other", never guessed.
export const USERS = Object.freeze([{ id: 1, name: "anna" }, { id: 2, name: "bo" }, { id: 3, name: "O'Brien" }]);
export const MAX_INPUT = 60;
export const EXAMPLES = Object.freeze(["anna", "O'Brien", "x' OR '1'='1", "anna' --"]);
export const PARTS = Object.freeze(["SELECT id, name FROM users WHERE name = '", "';"]);
export const PARAMETER_SQL = "SELECT id, name FROM users WHERE name = ?;";

const WORDS = new Set(["SELECT", "FROM", "WHERE", "AND", "OR", "NOT"]);
/**
 * Splits SQL into tokens: { kind: word | name | string | number | sign | comment | broken, text, value }.
 * `broken` is a string without an end.
 */
export function tokens(sql) {
  const out = [];
  let i = 0;
  while (i < sql.length) {
    const rest = sql.slice(i);
    let m;
    if ((m = /^\s+/.exec(rest))) i += m[0].length;
    else if ((m = /^--[^\n]*/.exec(rest)) || (m = /^\/\*[\s\S]*?(?:\*\/|$)/.exec(rest))) {
      out.push({ kind: "comment", text: m[0] });
      i += m[0].length;
    } else if (rest[0] === "'") {
      m = /^'((?:[^']|'')*)'/.exec(rest); // two quotes inside a string mean one
      if (!m) {
        out.push({ kind: "broken", text: rest });
        break;
      }
      out.push({ kind: "string", text: m[0], value: m[1].replaceAll("''", "'") });
      i += m[0].length;
    } else if ((m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest))) {
      out.push({ kind: WORDS.has(m[0].toUpperCase()) ? "word" : "name", text: m[0] });
      i += m[0].length;
    } else if ((m = /^\d+(?![\w.])/.exec(rest))) {
      out.push({ kind: "number", text: m[0], value: Number(m[0]) });
      i += m[0].length;
    } else {
      m = /^(?:<>|!=|<=|>=|\|\||==)/.exec(rest);
      const text = m ? m[0] : rest[0];
      out.push({ kind: "sign", text });
      i += text.length;
    }
  }
  return out;
}

export const glued = (input) => PARTS.join(input);
/** The rows the parameter finds: a plain comparison of values, whatever the text looks like. */
export const withParameter = (input) => USERS.filter((user) => user.name === input);

/**
 * What the glued statement does: { kind: "rows", rows } | { kind: "error" } | { kind: "other" }.
 * Understands comparisons with = and <> joined by AND, OR, NOT and brackets.
 */
export function withGlue(input) {
  const list = tokens(glued(input)).filter((token) => token.kind !== "comment");
  if (list.some((token) => token.kind === "broken")) return { kind: "error" }; // a string without an end
  let at = 7; // after SELECT id , name FROM users WHERE
  const peek = () => list[at];
  const isWord = (word) => peek()?.kind === "word" && peek().text.toUpperCase() === word;
  const isSign = (text) => peek()?.kind === "sign" && peek().text === text;
  const stop = () => {
    throw new RangeError("other");
  };
  const value = () => {
    const token = peek();
    if (token?.kind === "string" || token?.kind === "number") {
      at += 1;
      return () => token.value;
    }
    if (token?.kind === "name" && ["id", "name"].includes(token.text.toLowerCase())) {
      at += 1;
      return (row) => row[token.text.toLowerCase()];
    }
    return stop();
  };
  const comparison = () => {
    if (isWord("NOT")) {
      at += 1;
      const inner = comparison();
      return (row) => !inner(row);
    }
    if (isSign("(")) {
      at += 1;
      const inner = either();
      if (!isSign(")")) stop();
      at += 1;
      return inner;
    }
    const left = value();
    const same = isSign("=");
    if (!same && !isSign("<>")) stop();
    at += 1;
    const right = value();
    // Two values of different kinds are never equal here; databases differ in what they do then.
    return (row) => {
      const [a, b] = [left(row), right(row)];
      if (typeof a !== typeof b) stop();
      return (a === b) === same;
    };
  };
  const both = () => {
    let all = comparison();
    while (isWord("AND")) {
      at += 1;
      const [a, b] = [all, comparison()];
      all = (row) => a(row) && b(row);
    }
    return all;
  };
  const either = () => {
    let any = both();
    while (isWord("OR")) {
      at += 1;
      const [a, b] = [any, both()];
      any = (row) => a(row) || b(row);
    }
    return any;
  };
  try {
    const test = either();
    if (isSign(";")) at += 1;
    if (at < list.length) stop();
    return { kind: "rows", rows: USERS.filter((row) => test(row)) };
  } catch (error) {
    if (error instanceof RangeError) return { kind: "other" };
    throw error;
  }
}
/**
 * What gluing does to the text: "stays" (the same value), "changes" (still one value, but another:
 * two quotes are read as one), "breaks" (a string without an end) or "escapes" (part of it is SQL).
 */
export function effect(input) {
  const list = tokens(glued(input));
  if (list.length === 11 && list[9].kind === "string" && list[10].text === ";") return list[9].value === input ? "stays" : "changes";
  return withGlue(input).kind === "error" ? "breaks" : "escapes";
}
