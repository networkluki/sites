// A very small Python highlighter. It only cuts the text into pieces with a kind; the page
// shows the pieces with textContent, so code can never become markup.

const KEYWORDS = new Set(["and", "as", "def", "else", "elif", "for", "from", "if", "import", "in", "is", "lambda", "not", "or", "return", "while", "with", "None", "True", "False", "class", "pass"]);

/** Splits Python source into [{ kind, text }] where kind is one of KINDS. The texts join back to the source. */
export const KINDS = Object.freeze(["plain", "comment", "string", "number", "keyword", "function"]);

export function tokenize(source) {
  const text = String(source);
  const out = [];
  const push = (kind, value) => {
    if (!value) return;
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += value;
    else out.push({ kind, text: value });
  };
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === "#") {
      let j = text.indexOf("\n", i);
      if (j < 0) j = text.length;
      push("comment", text.slice(i, j));
      i = j;
    } else if (c === '"' || c === "'" || ((c === "f" || c === "r") && (text[i + 1] === '"' || text[i + 1] === "'") && !/\w/.test(text[i - 1] ?? " "))) {
      const start = i;
      if (c === "f" || c === "r") i += 1;
      const quote = text[i];
      i += 1;
      while (i < text.length && text[i] !== quote && text[i] !== "\n") i += text[i] === "\\" ? 2 : 1;
      i = Math.min(text.length, i + 1);
      push("string", text.slice(start, i));
    } else if (/\d/.test(c) && !/[\w.]/.test(text[i - 1] ?? " ")) {
      const m = /^\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?/i.exec(text.slice(i));
      push("number", m[0]);
      i += m[0].length;
    } else if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_]\w*/.exec(text.slice(i));
      const word = m[0];
      i += word.length;
      if (KEYWORDS.has(word)) push("keyword", word);
      else if (text[i] === "(") push("function", word);
      else push("plain", word);
    } else {
      push("plain", c);
      i += 1;
    }
  }
  return out;
}
