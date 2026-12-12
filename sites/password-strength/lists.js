// Loading and validating the vendored word lists in data/ (see data/NOTICE.txt).
// The parsers are pure; loadText takes fetch as a parameter.

export const COMMON_PASSWORDS_URL = "data/10k-most-common.txt";
export const EFF_WORDS_URL = "data/eff_large_wordlist.txt";
export const EFF_WORD_COUNT = 7776;
const LOAD_TIMEOUT_MS = 10_000;
const MAX_LIST_CHARS = 1_000_000;

// Used when the full list cannot be loaded: 20 of the most common entries of
// the same SecLists file (in its order), so the most obvious passwords are
// still caught.
export const FALLBACK_COMMON_PASSWORDS = Object.freeze([
  "password", "123456", "12345678", "1234", "qwerty", "12345", "dragon", "baseball", "football", "letmein",
  "monkey", "696969", "abc123", "mustang", "michael", "shadow", "master", "jennifer", "111111", "jordan",
]);

export class ListError extends Error {
  constructor(message) {
    super(message);
    this.name = "ListError";
  }
}

function splitLines(text) {
  if (typeof text !== "string" || text.length === 0 || text.length > MAX_LIST_CHARS) throw new ListError("the file is empty or too large");
  const lines = text.split("\n").map((line) => (line.endsWith("\r") ? line.slice(0, -1) : line));
  if (lines[lines.length - 1] === "") lines.pop();
  return lines;
}

// One printable ASCII password per line, most common first.
export function parseCommonPasswords(text) {
  const lines = splitLines(text);
  if (lines.length < 1000 || lines.length > 20_000) throw new ListError(`unexpected number of entries (${lines.length})`);
  for (const line of lines) {
    if (!/^[\x21-\x7e]{1,64}$/.test(line)) throw new ListError("the file contains an invalid line");
  }
  return lines;
}

// "11111<TAB>abacus" ... "66666<TAB>zoom": exactly 7,776 lines, dice codes in
// order, unique lower-case words.
export function parseEffWordList(text) {
  const lines = splitLines(text);
  if (lines.length !== EFF_WORD_COUNT) throw new ListError(`expected ${EFF_WORD_COUNT} words, found ${lines.length}`);
  const words = [];
  const seen = new Set();
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^([1-6]{5})\t([a-z](?:[a-z-]{0,14}[a-z])?)$/.exec(lines[index]);
    if (!match) throw new ListError(`invalid line ${index + 1}`);
    let expected = "";
    let n = index;
    for (let d = 0; d < 5; d += 1) {
      expected = String((n % 6) + 1) + expected;
      n = Math.floor(n / 6);
    }
    if (match[1] !== expected) throw new ListError(`dice code out of order on line ${index + 1}`);
    if (seen.has(match[2])) throw new ListError(`duplicate word "${match[2]}"`);
    seen.add(match[2]);
    words.push(match[2]);
  }
  return words;
}

export async function loadText(url, { fetchImpl = globalThis.fetch, timeoutMs = LOAD_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, { signal: controller.signal, credentials: "same-origin" });
    if (!response.ok) throw new ListError(`HTTP ${response.status}`);
    const length = Number(response.headers.get("Content-Length"));
    if (length > MAX_LIST_CHARS * 4) throw new ListError("the file is too large");
    return await response.text();
  } catch (error) {
    if (error instanceof ListError) throw error;
    throw new ListError(controller.signal.aborted ? "loading timed out" : "network error");
  } finally {
    clearTimeout(timer);
  }
}
