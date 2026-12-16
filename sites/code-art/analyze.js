// Turns code into the numbers the art is drawn from. The result holds no text from the code:
// only kinds, lengths, columns, line numbers, counts and hashes of names. So nothing the
// visitor typed can reach the canvas, the SVG export or the share link.
import { fnv1a32 } from "./hash.js?v=b61332b924";
import { K, KINDS, LANGUAGES, detectLanguage, limitInput, lineStarts, tokenize } from "./tokenizer.js?v=b61332b924";

/**
 * @param {string} code  any text
 * @param {string} langSetting  "auto" or one of LANGUAGES
 * @returns {{ lang, auto, chars, length, truncated, hash, lineCount, lines, lineLen, maxLineLen,
 *   counts, tokenCount, ids }}
 *   lines[i] is an array of { k, n, c, id } for the line's tokens that are not whitespace:
 *   k = kind index, n = length on the token's first line (at least 1), c = column,
 *   id = index into ids for names (-1 otherwise). ids[j] = { hash, count, first } where first
 *   is the line of the first use.
 */
export function analyze(code, langSetting = "auto") {
  const { text, truncated, length } = limitInput(code);
  const auto = !LANGUAGES.includes(langSetting);
  const lang = auto ? detectLanguage(text) : langSetting;
  const tokens = tokenize(text, lang);
  const starts = lineStarts(text);
  const lineCount = starts.length;
  const lines = Array.from({ length: lineCount }, () => []);
  const lineLen = new Array(lineCount);
  let maxLineLen = 0;
  for (let i = 0; i < lineCount; i++) {
    const end = i + 1 < lineCount ? starts[i + 1] : text.length;
    let len = end - starts[i];
    // Leave the line break out of the length.
    while (len > 0 && (text.charCodeAt(starts[i] + len - 1) === 10 || text.charCodeAt(starts[i] + len - 1) === 13)) len--;
    lineLen[i] = len;
    if (len > maxLineLen) maxLineLen = len;
  }

  const counts = Object.fromEntries(KINDS.map((k) => [k, 0]));
  const idIndex = new Map();
  const ids = [];
  let tokenCount = 0;
  for (const token of tokens) {
    counts[KINDS[token.kind]]++;
    if (token.kind === K.space) continue;
    tokenCount++;
    const row = token.line;
    let n = token.end - token.start;
    const lineEnd = row + 1 < lineCount ? starts[row + 1] : text.length;
    if (token.end > lineEnd) n = Math.max(1, lineEnd - token.start - 1);
    let id = -1;
    if (token.kind === K.identifier) {
      const name = text.slice(token.start, token.end);
      id = idIndex.get(name);
      if (id === undefined) {
        id = ids.length;
        idIndex.set(name, id);
        ids.push({ hash: fnv1a32(name), count: 0, first: row });
      }
      ids[id].count++;
    }
    lines[row].push({ k: token.kind, n: Math.max(1, n), c: token.start - starts[row], id });
  }
  return { lang, auto, chars: text.length, length, truncated, hash: fnv1a32(text), lineCount, lines, lineLen, maxLineLen, counts, tokenCount, ids };
}
