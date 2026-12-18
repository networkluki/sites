// A small Python tokenizer for syntax colouring. It returns pieces of the original text with a
// type each; the page turns them into <span> elements with textContent (never HTML).

const KEYWORDS = new Set(["and", "as", "assert", "break", "class", "continue", "def", "del", "elif", "else", "except", "finally", "for", "from", "if", "import", "in", "is", "lambda", "not", "or", "pass", "raise", "return", "try", "while", "with", "yield", "None", "True", "False"]);
const BUILTINS = new Set(["print", "range", "len", "sum", "float", "int", "str", "list", "dict", "zip", "enumerate", "next", "iter", "sorted", "min", "max", "abs"]);
export const TOKEN_TYPES = Object.freeze(["plain", "comment", "string", "number", "keyword", "builtin", "function"]);
export const MAX_CODE = 20_000;

// Order matters: comments and strings first, so that keywords inside them are left alone.
const PATTERN = new RegExp(
  [
    "(#[^\\n]*)", // 1 comment
    "((?:[fFrRbB]{0,2})(?:\"\"\"[\\s\\S]*?\"\"\"|'''[\\s\\S]*?'''|\"(?:\\\\.|[^\"\\\\\\n])*\"|'(?:\\\\.|[^'\\\\\\n])*'))", // 2 string
    "(\\b\\d+(?:\\.\\d*)?(?:[eE][+-]?\\d+)?\\b)", // 3 number
    "([A-Za-z_][A-Za-z0-9_]*)", // 4 name
  ].join("|"),
  "g",
);

/** Splits Python source into [{ type, text }]; the texts joined give back the source exactly. */
export function tokenizePython(source) {
  const code = String(source ?? "").slice(0, MAX_CODE);
  const out = [];
  let last = 0;
  let afterDef = false;
  const push = (type, text) => {
    if (!text) return;
    const prev = out[out.length - 1];
    if (prev && prev.type === type && type === "plain") prev.text += text;
    else out.push({ type, text });
  };
  for (const match of code.matchAll(PATTERN)) {
    push("plain", code.slice(last, match.index));
    const [text, comment, string, number, name] = match;
    if (comment !== undefined) push("comment", text);
    else if (string !== undefined) push("string", text);
    else if (number !== undefined) push("number", text);
    else if (KEYWORDS.has(name)) push("keyword", text);
    else if (BUILTINS.has(name)) push("builtin", text);
    else if (afterDef) push("function", text);
    else push("plain", text);
    // The name right after "def" or "class" is the thing being defined.
    afterDef = name === "def" || name === "class";
    last = match.index + text.length;
  }
  push("plain", code.slice(last));
  return out;
}
