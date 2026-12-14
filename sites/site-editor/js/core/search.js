// Project-wide search and replace with case, whole-word and regex options. Regular
// expressions are validated: length-limited, compiled safely, and patterns with nested
// quantifiers or quantified backreferences (classic catastrophic backtracking) are
// rejected. The UI additionally runs searches in a worker with a time limit.

export const SEARCH_LIMITS = { maxPattern: 300, maxMatches: 5000, maxFileChars: 2_000_000, maxPreview: 160 };

export function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Heuristic check for patterns that can backtrack exponentially:
 * a quantified group that itself contains a quantifier, e.g. (a+)+, (a|aa)*, (\w*)*, (.*a){20}.
 */
export function isCatastrophic(pattern) {
  const src = String(pattern);
  const stack = [];
  let escaped = false;
  let inClass = false;
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (escaped) { escaped = false; continue; }
    if (ch === "\\") {
      escaped = true;
      if (/[1-9]/.test(src[i + 1] || "") && /^[*+{?]/.test(src.slice(i + 2))) return true; // quantified backreference
      continue;
    }
    if (inClass) { if (ch === "]") inClass = false; continue; }
    if (ch === "[") { inClass = true; continue; }
    if (ch === "(") { stack.push({ quantified: false, alternation: false }); continue; }
    if (ch === "|" && stack.length) { stack[stack.length - 1].alternation = true; continue; }
    if (ch === ")") {
      const group = stack.pop() || { quantified: false, alternation: false };
      const next = src[i + 1] || "";
      const quantifiedGroup = next === "*" || next === "+" || (next === "{" && /^\{\d*,?\d*\}/.test(src.slice(i + 1)) && !/^\{[01]\}/.test(src.slice(i + 1)));
      if (quantifiedGroup && (group.quantified || group.alternation)) return true;
      if (stack.length && (group.quantified || quantifiedGroup)) stack[stack.length - 1].quantified = true;
      continue;
    }
    if ((ch === "*" || ch === "+" || ch === "{") && stack.length) stack[stack.length - 1].quantified = true;
  }
  return false;
}

/** Build a RegExp for the query, or return { error }. */
export function buildMatcher({ query, regex = false, caseSensitive = false, wholeWord = false }) {
  const q = String(query ?? "");
  if (!q) return { error: "Type something to search for." };
  if (q.length > SEARCH_LIMITS.maxPattern) return { error: `The search is longer than ${SEARCH_LIMITS.maxPattern} characters.` };
  let source = regex ? q : escapeRegExp(q);
  if (regex && isCatastrophic(q)) return { error: "This pattern has nested repetition such as (a+)+ and could take very long. Simplify it." };
  if (wholeWord) source = `(?<![\\p{L}\\p{N}_])(?:${source})(?![\\p{L}\\p{N}_])`;
  try {
    const re = new RegExp(source, `gu${caseSensitive ? "" : "i"}`);
    if (re.test("")) return { error: "The pattern matches empty text; make it more specific." };
    re.lastIndex = 0;
    return { re };
  } catch (error) {
    return { error: `Invalid regular expression: ${String(error.message).replace(/^Invalid regular expression: /, "")}` };
  }
}

function lineIndex(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i += 1) if (text[i] === "\n") starts.push(i + 1);
  return starts;
}

function lineAt(starts, offset) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= offset) lo = mid; else hi = mid - 1;
  }
  return lo;
}

/**
 * Search files ({ path: text }). Returns { matches: [{ path, index, length, line, column, preview,
 * previewStart, previewEnd }], truncated, error }.
 */
export function searchFiles(files, options) {
  const { re, error } = buildMatcher(options);
  if (error) return { matches: [], truncated: false, error };
  const matches = [];
  let truncated = false;
  for (const path of Object.keys(files).sort()) {
    const text = files[path];
    if (typeof text !== "string" || text.length > SEARCH_LIMITS.maxFileChars) continue;
    const starts = lineIndex(text);
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      if (m[0] === "") { re.lastIndex += 1; continue; }
      const li = lineAt(starts, m.index);
      const lineStart = starts[li];
      const lineEnd = li + 1 < starts.length ? starts[li + 1] - 1 : text.length;
      const lineText = text.slice(lineStart, lineEnd);
      const col = m.index - lineStart;
      const from = Math.max(0, col - 50);
      const preview = lineText.slice(from, from + SEARCH_LIMITS.maxPreview);
      matches.push({
        path, index: m.index, length: m[0].length, line: li + 1, column: col + 1,
        preview, previewStart: col - from, previewEnd: Math.min(col - from + m[0].length, preview.length),
      });
      if (matches.length >= SEARCH_LIMITS.maxMatches) { truncated = true; break; }
    }
    if (truncated) break;
  }
  return { matches, truncated, error: null };
}

/** Expand $1, $&, $<name> in a replacement like String.prototype.replace does. */
function expand(template, m) {
  return template.replace(/\$(\$|&|`|'|\d{1,2}|<[^>]*>)/g, (all, token) => {
    if (token === "$") return "$";
    if (token === "&") return m[0];
    if (token === "`" || token === "'") return "";
    if (token[0] === "<") return (m.groups && m.groups[token.slice(1, -1)]) ?? "";
    const n = Number(token);
    return n > 0 && n < m.length ? m[n] ?? "" : all;
  });
}

/**
 * Replace matches in one file. `only` (optional) is a match index to replace a single match.
 * Returns { text, count }.
 */
export function replaceInText(text, options, replacement, only = null) {
  const { re, error } = buildMatcher(options);
  if (error) throw new Error(error);
  const rep = String(replacement ?? "");
  let count = 0;
  let out = "";
  let last = 0;
  re.lastIndex = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m[0] === "") { re.lastIndex += 1; continue; }
    if (only === null || only === m.index) {
      out += text.slice(last, m.index) + (options.regex ? expand(rep, m) : rep);
      last = m.index + m[0].length;
      count += 1;
      if (only !== null) break;
    }
  }
  out += text.slice(last);
  return { text: out, count };
}

/** Replace across files; returns { changes: [{ path, before, after, count }], total }. */
export function replaceInFiles(files, options, replacement) {
  const changes = [];
  let total = 0;
  for (const path of Object.keys(files).sort()) {
    const before = files[path];
    if (typeof before !== "string" || before.length > SEARCH_LIMITS.maxFileChars) continue;
    const { text, count } = replaceInText(before, options, replacement);
    if (count) { changes.push({ path, before, after: text, count }); total += count; }
  }
  return { changes, total };
}
