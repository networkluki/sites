// Password strength estimator: pattern matching plus a search for the
// "most guessable" way to split the password into patterns. The approach,
// constants and score thresholds follow zxcvbn (Dropbox, MIT licence); this is
// a smaller re-implementation, not a copy. All maths is done with log10
// values so long passwords cannot overflow.
//
// Pure module: no DOM, no storage, no network.

import { KEYBOARDS } from "./keyboards.js";

export const MAX_ANALYSED_LENGTH = 128;

const BRUTEFORCE_CARDINALITY = 10;
const MIN_GUESSES_BEFORE_GROWING_SEQUENCE = 10_000;
const MIN_SUBMATCH_GUESSES_SINGLE_CHAR = 10;
const MIN_SUBMATCH_GUESSES_MULTI_CHAR = 50;
const MIN_YEAR_SPACE = 20;
const DATE_MIN_YEAR = 1000;
const DATE_MAX_YEAR = 2050;
const SEQUENCE_MAX_DELTA = 5;

// zxcvbn's score thresholds: < 10^3, 10^6, 10^8, 10^10 guesses (+5).
const SCORE_THRESHOLDS_LOG10 = [1e3 + 5, 1e6 + 5, 1e8 + 5, 1e10 + 5].map(Math.log10);
export const SCORE_LABELS = ["Very weak", "Weak", "Fair", "Good", "Strong"];

// Attack scenarios (guesses per second), as used by zxcvbn. Rough orders of
// magnitude, not measurements of any particular system.
export const SCENARIOS = Object.freeze([
  { id: "online-throttled", label: "Online attack, with rate limiting", rate: 100 / 3600, rateText: "≈ 100 guesses per hour" },
  { id: "online-unthrottled", label: "Online attack, no rate limiting", rate: 10, rateText: "≈ 10 guesses per second" },
  { id: "offline-slow", label: "Offline attack, slow password hash", rate: 1e4, rateText: "≈ 10⁴ guesses per second (bcrypt, scrypt, Argon2, PBKDF2)" },
  { id: "offline-fast", label: "Offline attack, fast hash", rate: 1e10, rateText: "≈ 10¹⁰ guesses per second (unsalted MD5/SHA-1, many GPUs)" },
]);

// Common leet substitutions: letter -> characters that replace it.
export const LEET_TABLE = Object.freeze({
  a: ["4", "@"],
  b: ["8"],
  e: ["3"],
  g: ["6", "9"],
  i: ["1", "!", "|"],
  l: ["1", "|", "7"],
  o: ["0"],
  s: ["$", "5"],
  t: ["+", "7"],
  z: ["2"],
});

const LEET_TO_LETTERS = (() => {
  const map = new Map();
  for (const [letter, subs] of Object.entries(LEET_TABLE)) {
    for (const sub of subs) map.set(sub, [...(map.get(sub) ?? []), letter]);
  }
  return map;
})();

const SHIFTED_RE = /[~!@#$%^&*()_+QWERTYUIOP{}|ASDFGHJKL:"ZXCVBNM<>?]/;
const YEAR_RE = /19\d\d|20[0-5]\d/g;
const DATE_NO_SEPARATOR_RE = /^\d{4,8}$/;
const DATE_WITH_SEPARATOR_RE = /^(\d{1,4})([\s/\\_.-])(\d{1,2})\2(\d{1,4})$/;
const DATE_SPLITS = {
  4: [[1, 2], [2, 3]],
  5: [[1, 3], [2, 3]],
  6: [[1, 2], [2, 4], [4, 5]],
  7: [[1, 3], [2, 3], [4, 5], [4, 6]],
  8: [[2, 4], [4, 6]],
};

// --- maths helpers ---------------------------------------------------------

const LOG10_FACTORIAL = (() => {
  const table = [0];
  for (let i = 1; i <= MAX_ANALYSED_LENGTH + 1; i += 1) table.push(table[i - 1] + Math.log10(i));
  return table;
})();

function logAdd(a, b) {
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return hi + Math.log10(1 + 10 ** (lo - hi));
}

export function nCk(n, k) {
  if (k > n) return 0;
  if (k === 0) return 1;
  let r = 1;
  let m = n;
  for (let d = 1; d <= k; d += 1) {
    r *= m;
    r /= d;
    m -= 1;
  }
  return r;
}

// Lower-case per UTF-16 unit, keeping the length so indexes stay aligned.
function lowerSameLength(text) {
  let out = "";
  for (const ch of text.split("")) {
    const lower = ch.toLowerCase();
    out += lower.length === 1 ? lower : ch;
  }
  return out;
}

// --- dictionaries ------------------------------------------------------------

// words: iterable in rank order (most common first). flatRank gives every word
// the same rank, for unordered lists such as the EFF passphrase list.
export function createDictionary(name, words, { flatRank = null, label = name } = {}) {
  const ranks = new Map();
  let maxLength = 0;
  for (const raw of words) {
    if (typeof raw !== "string") continue;
    const word = lowerSameLength(raw);
    if (!word || ranks.has(word)) continue;
    ranks.set(word, flatRank ?? ranks.size + 1);
    maxLength = Math.max(maxLength, word.length);
  }
  return Object.freeze({ name, label, ranks, maxLength, size: ranks.size });
}

// --- matchers ----------------------------------------------------------------

function dictionaryMatch(password, dictionaries, lookup) {
  const matches = [];
  const n = password.length;
  for (const dict of dictionaries) {
    for (let i = 0; i < n; i += 1) {
      const end = Math.min(n, i + dict.maxLength);
      for (let j = i; j < end; j += 1) {
        const word = lookup.slice(i, j + 1);
        const rank = dict.ranks.get(word);
        if (rank !== undefined) {
          matches.push({
            pattern: "dictionary", i, j, token: password.slice(i, j + 1),
            matchedWord: word, rank, dictionary: dict.name, dictionaryLabel: dict.label,
            reversed: false, l33t: false,
          });
        }
      }
    }
  }
  return matches;
}

function reversedDictionaryMatch(password, dictionaries) {
  const reversed = password.split("").reverse().join("");
  const n = password.length;
  return dictionaryMatch(reversed, dictionaries, lowerSameLength(reversed))
    .filter((m) => m.token.length > 2)
    .map((m) => ({
      ...m,
      i: n - 1 - m.j,
      j: n - 1 - m.i,
      token: password.slice(n - 1 - m.j, n - m.i),
      reversed: true,
    }));
}

function enumerateLeetSubs(password) {
  const present = [...new Set(password.split(""))].filter((ch) => LEET_TO_LETTERS.has(ch));
  if (present.length === 0) return [];
  let subs = [{}];
  for (const ch of present) {
    const next = [];
    for (const sub of subs) for (const letter of LEET_TO_LETTERS.get(ch)) next.push({ ...sub, [ch]: letter });
    subs = next;
  }
  return subs;
}

function leetMatch(password, dictionaries, lower) {
  const seen = new Set();
  const matches = [];
  for (const sub of enumerateLeetSubs(password)) {
    const translated = lower.split("").map((ch) => sub[ch] ?? ch).join("");
    for (const m of dictionaryMatch(password, dictionaries, translated)) {
      if (m.token.length <= 1) continue;
      const tokenSub = {};
      for (const ch of m.token) if (sub[ch]) tokenSub[ch] = sub[ch];
      if (Object.keys(tokenSub).length === 0) continue; // nothing was substituted
      const key = `${m.dictionary}:${m.i}:${m.j}:${m.matchedWord}`;
      if (seen.has(key)) continue;
      seen.add(key);
      matches.push({ ...m, l33t: true, sub: tokenSub });
    }
  }
  return matches;
}

function spatialMatch(password) {
  const matches = [];
  for (const keyboard of Object.values(KEYBOARDS)) {
    const { graph } = keyboard;
    let i = 0;
    while (i < password.length - 1) {
      let j = i + 1;
      let lastDirection = null;
      let turns = 0;
      let shiftedCount = keyboard.shiftable && SHIFTED_RE.test(password[i]) ? 1 : 0;
      for (;;) {
        const neighbours = graph[password[j - 1]] ?? [];
        let found = false;
        if (j < password.length) {
          const cur = password[j];
          for (let direction = 0; direction < neighbours.length; direction += 1) {
            const adj = neighbours[direction];
            const index = adj ? adj.indexOf(cur) : -1;
            if (index === -1) continue;
            found = true;
            if (index === 1) shiftedCount += 1;
            if (lastDirection !== direction) {
              turns += 1;
              lastDirection = direction;
            }
            break;
          }
        }
        if (found) {
          j += 1;
        } else {
          if (j - i > 2) {
            matches.push({ pattern: "spatial", i, j: j - 1, token: password.slice(i, j), keyboard: keyboard.name, keyboardLabel: keyboard.label, turns, shiftedCount });
          }
          i = j;
          break;
        }
      }
    }
  }
  return matches;
}

function sequenceMatch(password) {
  if (password.length < 2) return [];
  const matches = [];
  const add = (i, j, delta) => {
    if (j - i > 1 || Math.abs(delta) === 1) {
      const abs = Math.abs(delta);
      if (abs > 0 && abs <= SEQUENCE_MAX_DELTA) {
        const token = password.slice(i, j + 1);
        let name = "unicode";
        if (/^[a-z]+$/.test(token)) name = "lowercase letters";
        else if (/^[A-Z]+$/.test(token)) name = "uppercase letters";
        else if (/^\d+$/.test(token)) name = "digits";
        matches.push({ pattern: "sequence", i, j, token, sequenceName: name, ascending: delta > 0 });
      }
    }
  };
  let i = 0;
  let lastDelta = null;
  for (let k = 1; k < password.length; k += 1) {
    const delta = password.charCodeAt(k) - password.charCodeAt(k - 1);
    if (lastDelta === null) lastDelta = delta;
    if (delta === lastDelta) continue;
    const j = k - 1;
    add(i, j, lastDelta);
    i = j;
    lastDelta = delta;
  }
  add(i, password.length - 1, lastDelta);
  return matches;
}

function repeatMatch(password, analyse) {
  const matches = [];
  const greedy = /([\s\S]+)\1+/g;
  const lazy = /([\s\S]+?)\1+/g;
  const lazyAnchored = /^([\s\S]+?)\1+$/;
  let lastIndex = 0;
  while (lastIndex < password.length) {
    greedy.lastIndex = lastIndex;
    lazy.lastIndex = lastIndex;
    const greedyMatch = greedy.exec(password);
    const lazyMatch = lazy.exec(password);
    if (!greedyMatch) break;
    let match;
    let base;
    if (greedyMatch[0].length > lazyMatch[0].length) {
      match = greedyMatch;
      base = lazyAnchored.exec(match[0])[1];
    } else {
      match = lazyMatch;
      base = match[1];
    }
    const i = match.index;
    const j = match.index + match[0].length - 1;
    const baseAnalysis = analyse(base);
    matches.push({
      pattern: "repeat", i, j, token: match[0], baseToken: base,
      baseGuessesLog10: baseAnalysis.guessesLog10, repeatCount: match[0].length / base.length,
    });
    lastIndex = j + 1;
  }
  return matches;
}

function yearMatch(password) {
  const matches = [];
  for (const m of password.matchAll(YEAR_RE)) {
    matches.push({ pattern: "year", i: m.index, j: m.index + m[0].length - 1, token: m[0], year: Number(m[0]) });
  }
  return matches;
}

function twoToFourDigitYear(year) {
  if (year > 99) return year;
  if (year > 50) return year + 1900;
  return year + 2000;
}

function mapIntsToDayMonth([a, b]) {
  for (const [day, month] of [[a, b], [b, a]]) {
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) return { day, month };
  }
  return null;
}

export function mapIntsToDate(ints) {
  if (ints[1] > 31 || ints[1] <= 0) return null;
  let over12 = 0;
  let over31 = 0;
  let under1 = 0;
  for (const value of ints) {
    if ((value > 99 && value < DATE_MIN_YEAR) || value > DATE_MAX_YEAR) return null;
    if (value > 31) over31 += 1;
    if (value > 12) over12 += 1;
    if (value <= 0) under1 += 1;
  }
  if (over31 >= 2 || over12 === 3 || under1 >= 2) return null;
  const splits = [[ints[2], [ints[0], ints[1]]], [ints[0], [ints[1], ints[2]]]];
  for (const [year, rest] of splits) {
    if (year >= DATE_MIN_YEAR && year <= DATE_MAX_YEAR) {
      const dm = mapIntsToDayMonth(rest);
      return dm ? { year, ...dm } : null;
    }
  }
  for (const [year, rest] of splits) {
    const dm = mapIntsToDayMonth(rest);
    if (dm) return { year: twoToFourDigitYear(year), ...dm };
  }
  return null;
}

function dateMatch(password, referenceYear) {
  const matches = [];
  const n = password.length;
  for (let i = 0; i <= n - 4; i += 1) {
    for (let j = i + 3; j <= i + 7 && j < n; j += 1) {
      const token = password.slice(i, j + 1);
      if (!DATE_NO_SEPARATOR_RE.test(token)) continue;
      let best = null;
      for (const [k, l] of DATE_SPLITS[token.length]) {
        const dmy = mapIntsToDate([Number(token.slice(0, k)), Number(token.slice(k, l)), Number(token.slice(l))]);
        if (dmy && (!best || Math.abs(dmy.year - referenceYear) < Math.abs(best.year - referenceYear))) best = dmy;
      }
      if (best) matches.push({ pattern: "date", i, j, token, separator: "", ...best });
    }
  }
  for (let i = 0; i <= n - 6; i += 1) {
    for (let j = i + 5; j <= i + 9 && j < n; j += 1) {
      const token = password.slice(i, j + 1);
      const rx = DATE_WITH_SEPARATOR_RE.exec(token);
      if (!rx) continue;
      const dmy = mapIntsToDate([Number(rx[1]), Number(rx[3]), Number(rx[4])]);
      if (dmy) matches.push({ pattern: "date", i, j, token, separator: rx[2], ...dmy });
    }
  }
  // Drop dates that sit inside a longer date match.
  return matches.filter((m) => !matches.some((o) => o !== m && o.i <= m.i && o.j >= m.j));
}

// --- guess estimates (log10) ------------------------------------------------

function uppercaseVariations(token) {
  if (!/[A-Z]/.test(token)) return 1;
  if (/^[A-Z][^A-Z]+$/.test(token) || /^[^A-Z]+[A-Z]$/.test(token) || /^[^a-z]+$/.test(token)) return 2;
  const upper = (token.match(/[A-Z]/g) ?? []).length;
  const lower = (token.match(/[a-z]/g) ?? []).length;
  let variations = 0;
  for (let i = 1; i <= Math.min(upper, lower); i += 1) variations += nCk(upper + lower, i);
  return variations;
}

function leetVariations(match) {
  if (!match.l33t) return 1;
  const chars = lowerSameLength(match.token).split("");
  let variations = 1;
  for (const [subbed, letter] of Object.entries(match.sub)) {
    const s = chars.filter((ch) => ch === subbed).length;
    const u = chars.filter((ch) => ch === letter).length;
    if (s === 0 || u === 0) {
      variations *= 2;
    } else {
      let possibilities = 0;
      for (let i = 1; i <= Math.min(s, u); i += 1) possibilities += nCk(s + u, i);
      variations *= possibilities;
    }
  }
  return variations;
}

function spatialGuesses(match) {
  const keyboard = KEYBOARDS[match.keyboard];
  const s = keyboard.startingPositions;
  const d = keyboard.averageDegree;
  const length = match.token.length;
  let guesses = 0;
  for (let i = 2; i <= length; i += 1) {
    const possibleTurns = Math.min(match.turns, i - 1);
    for (let j = 1; j <= possibleTurns; j += 1) guesses += nCk(i - 1, j - 1) * s * d ** j;
  }
  if (match.shiftedCount) {
    const shifted = match.shiftedCount;
    const unshifted = length - shifted;
    if (unshifted === 0) {
      guesses *= 2;
    } else {
      let variations = 0;
      for (let i = 1; i <= Math.min(shifted, unshifted); i += 1) variations += nCk(length, i);
      guesses *= variations;
    }
  }
  return guesses;
}

function sequenceGuesses(match) {
  const first = match.token[0];
  let base;
  if (["a", "A", "z", "Z", "0", "1", "9"].includes(first)) base = 4;
  else if (/\d/.test(first)) base = 10;
  else base = 26;
  if (!match.ascending) base *= 2;
  return base * match.token.length;
}

function patternGuessesLog10(match, referenceYear) {
  switch (match.pattern) {
    case "bruteforce": {
      const min = match.token.length === 1 ? MIN_SUBMATCH_GUESSES_SINGLE_CHAR + 1 : MIN_SUBMATCH_GUESSES_MULTI_CHAR + 1;
      return Math.max(match.token.length * Math.log10(BRUTEFORCE_CARDINALITY), Math.log10(min));
    }
    case "dictionary":
      match.uppercaseVariations = uppercaseVariations(match.token);
      match.leetVariations = leetVariations(match);
      return Math.log10(match.rank) + Math.log10(match.uppercaseVariations) + Math.log10(match.leetVariations) + (match.reversed ? Math.log10(2) : 0);
    case "spatial":
      return Math.log10(spatialGuesses(match));
    case "repeat":
      return match.baseGuessesLog10 + Math.log10(match.repeatCount);
    case "sequence":
      return Math.log10(sequenceGuesses(match));
    case "year":
      return Math.log10(Math.max(Math.abs(match.year - referenceYear), MIN_YEAR_SPACE));
    case "date":
      return Math.log10(Math.max(Math.abs(match.year - referenceYear), MIN_YEAR_SPACE) * 365 * (match.separator ? 4 : 1));
    default:
      throw new Error(`unknown pattern ${match.pattern}`);
  }
}

function estimateLog10(match, passwordLength, referenceYear) {
  if (match.guessesLog10 === undefined) {
    let min = 0;
    if (match.token.length < passwordLength) {
      min = Math.log10(match.token.length === 1 ? MIN_SUBMATCH_GUESSES_SINGLE_CHAR : MIN_SUBMATCH_GUESSES_MULTI_CHAR);
    }
    match.guessesLog10 = Math.max(patternGuessesLog10(match, referenceYear), min);
  }
  return match.guessesLog10;
}

// --- minimum-guesses search -------------------------------------------------
//
// Finds the non-overlapping sequence of matches (gaps filled with bruteforce)
// that minimises  l! * product(guesses) + D^(l-1),  l = number of matches.

function mostGuessableSequence(password, matches, referenceYear) {
  const n = password.length;
  if (n === 0) return { guessesLog10: 0, sequence: [] };
  const byEnd = Array.from({ length: n }, () => []);
  for (const m of matches) byEnd[m.j].push(m);
  for (const list of byEnd) list.sort((a, b) => a.i - b.i);

  const best = Array.from({ length: n }, () => ({ m: new Map(), pi: new Map(), g: new Map() }));
  const logD = Math.log10(MIN_GUESSES_BEFORE_GROWING_SEQUENCE);

  const update = (m, l) => {
    const k = m.j;
    let pi = estimateLog10(m, n, referenceYear);
    if (l > 1) pi += best[m.i - 1].pi.get(l - 1);
    const g = logAdd(LOG10_FACTORIAL[l] + pi, (l - 1) * logD);
    for (const [otherL, otherG] of best[k].g) {
      if (otherL <= l && otherG <= g) return;
    }
    best[k].g.set(l, g);
    best[k].m.set(l, m);
    best[k].pi.set(l, pi);
  };

  const bruteforce = (i, j) => ({ pattern: "bruteforce", i, j, token: password.slice(i, j + 1) });

  for (let k = 0; k < n; k += 1) {
    for (const m of byEnd[k]) {
      if (m.i > 0) {
        for (const l of [...best[m.i - 1].m.keys()]) update(m, l + 1);
      } else {
        update(m, 1);
      }
    }
    update(bruteforce(0, k), 1);
    for (let i = 1; i <= k; i += 1) {
      const m = bruteforce(i, k);
      for (const [l, last] of [...best[i - 1].m]) {
        if (last.pattern !== "bruteforce") update(m, l + 1);
      }
    }
  }

  let bestL = 0;
  let bestG = Infinity;
  for (const [l, g] of best[n - 1].g) {
    if (g < bestG) {
      bestL = l;
      bestG = g;
    }
  }
  const sequence = [];
  let k = n - 1;
  let l = bestL;
  while (k >= 0) {
    const m = best[k].m.get(l);
    sequence.unshift(m);
    k = m.i - 1;
    l -= 1;
  }
  return { guessesLog10: bestG, sequence };
}

// --- public API -------------------------------------------------------------

export function scoreFromLog10(guessesLog10) {
  let score = 0;
  while (score < SCORE_THRESHOLDS_LOG10.length && guessesLog10 >= SCORE_THRESHOLDS_LOG10[score]) score += 1;
  return score;
}

export function characterClasses(password) {
  const chars = Array.from(password);
  const count = (re) => chars.filter((ch) => re.test(ch)).length;
  return {
    length: chars.length,
    lowercase: count(/^[a-z]$/u),
    uppercase: count(/^[A-Z]$/u),
    digits: count(/^[0-9]$/u),
    symbols: count(/^[\x20-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e]$/u),
    other: count(/^[^\x20-\x7e]$/u),
  };
}

// Guesses if every character had been picked at random from the classes it
// uses. Only meaningful for random passwords; null for non-ASCII input.
export function naiveClassLog10(classes) {
  if (classes.other > 0 || classes.length === 0) return null;
  const pool = (classes.lowercase ? 26 : 0) + (classes.uppercase ? 26 : 0) + (classes.digits ? 10 : 0) + (classes.symbols ? 33 : 0);
  return classes.length * Math.log10(pool);
}

// Analyse a password. options.dictionaries: from createDictionary();
// options.referenceYear: defaults to the current year.
export function analysePassword(input, { dictionaries = [], referenceYear = new Date().getFullYear() } = {}) {
  const full = typeof input === "string" ? input : "";
  const password = full.slice(0, MAX_ANALYSED_LENGTH);
  const memo = new Map();

  const analyse = (text) => {
    if (memo.has(text)) return memo.get(text);
    const lower = lowerSameLength(text);
    const matches = [
      ...dictionaryMatch(text, dictionaries, lower),
      ...reversedDictionaryMatch(text, dictionaries),
      ...leetMatch(text, dictionaries, lower),
      ...spatialMatch(text),
      ...sequenceMatch(text),
      ...yearMatch(text),
      ...dateMatch(text, referenceYear),
      ...repeatMatch(text, analyse),
    ];
    const result = mostGuessableSequence(text, matches, referenceYear);
    memo.set(text, result);
    return result;
  };

  const { guessesLog10, sequence } = analyse(password);
  const score = password.length === 0 ? 0 : scoreFromLog10(guessesLog10);
  return {
    length: Array.from(full).length,
    truncated: full.length > MAX_ANALYSED_LENGTH,
    guessesLog10,
    score,
    label: SCORE_LABELS[score],
    sequence,
    classes: characterClasses(full),
    crackTimes: crackTimes(guessesLog10),
    feedback: buildFeedback(score, sequence, password.length),
  };
}

// --- crack times -----------------------------------------------------------

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const YEAR = 365.25 * DAY;
const MONTH = YEAR / 12;
const CENTURY = 100 * YEAR;
const UNITS = [
  [YEAR, "year"],
  [MONTH, "month"],
  [DAY, "day"],
  [HOUR, "hour"],
  [MINUTE, "minute"],
  [1, "second"],
];

// Human-readable duration. Rounds down, so it never overstates the time.
export function formatDuration(seconds) {
  if (Number.isNaN(seconds) || seconds < 0) return "unknown";
  if (seconds < 1) return "less than a second";
  if (seconds >= CENTURY) return "centuries";
  for (const [size, name] of UNITS) {
    if (seconds >= size) {
      const value = Math.floor(seconds / size);
      return `${value} ${name}${value === 1 ? "" : "s"}`;
    }
  }
  return "less than a second";
}

export function crackTimes(guessesLog10) {
  return SCENARIOS.map((scenario) => {
    const secondsLog10 = guessesLog10 - Math.log10(scenario.rate);
    const seconds = secondsLog10 > 15 ? Infinity : 10 ** secondsLog10;
    return { ...scenario, seconds, display: formatDuration(seconds) };
  });
}

// --- feedback --------------------------------------------------------------

function buildFeedback(score, sequence, length) {
  if (length === 0) return { warnings: [], suggestions: [] };
  const warnings = [];
  const suggestions = [];
  const patterns = sequence.filter((m) => m.pattern !== "bruteforce");
  const has = (fn) => patterns.some(fn);

  if (has((m) => m.pattern === "dictionary" && m.dictionary === "passwords" && m.token.length === length)) {
    warnings.push("This is one of the most common passwords. Attackers try these first.");
  } else if (has((m) => m.pattern === "dictionary" && m.dictionary === "passwords")) {
    warnings.push("It contains a common password.");
  }
  if (has((m) => m.pattern === "dictionary" && m.dictionary !== "passwords")) {
    warnings.push(patterns.length === 1 && length === patterns[0].token.length ? "A single word is easy to guess." : "It contains dictionary words.");
  }
  if (has((m) => m.l33t)) suggestions.push("Predictable substitutions such as “@” for “a” or “0” for “o” do not help much.");
  if (has((m) => m.pattern === "dictionary" && m.uppercaseVariations > 1 && m.uppercaseVariations <= 2)) {
    suggestions.push("Capitalising the first letter, or every letter, does not help much.");
  }
  if (has((m) => m.reversed)) suggestions.push("Reversed words are not much harder to guess.");
  if (has((m) => m.pattern === "spatial")) warnings.push("Keyboard patterns such as “qwerty” or “1qaz2wsx” are easy to guess.");
  if (has((m) => m.pattern === "repeat")) warnings.push("Repeats such as “aaa” or “abcabc” are barely harder to guess than the part that repeats.");
  if (has((m) => m.pattern === "sequence")) warnings.push("Sequences such as “abc” or “6543” are easy to guess.");
  if (has((m) => m.pattern === "year" || m.pattern === "date")) {
    warnings.push("Years and dates are easy to guess, especially ones connected to you.");
  }

  if (score <= 2) {
    suggestions.push("Make it longer: length helps most. A passphrase of five or more random words is long and still memorable (see the generator below).");
    if (patterns.length > 0) suggestions.push("Avoid the patterns listed above; uncommon words in an unpredictable combination are much harder to guess.");
  } else if (score === 3) {
    suggestions.push("Good against online guessing. For accounts that matter, add a few more random words or characters.");
  } else {
    suggestions.push("Hard to guess under these assumptions. Use it for one account only and keep it in a password manager.");
  }
  return { warnings, suggestions };
}
