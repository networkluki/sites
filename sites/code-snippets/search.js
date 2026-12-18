// Search across topics, languages, snippet code, notes and explanations. Pure. Matching ignores case
// and diacritics ("strang" finds "sträng"), every word of the query must match somewhere, and the
// results are ranked by where the words matched (topic title first, code last).
import { LANGUAGES, LANGUAGE_BY_ID } from "./languages.js?v=888af46467";
import { TOPICS, TOPIC_BY_ID } from "./topics.js?v=888af46467";

export const MAX_QUERY = 100;
const WEIGHTS = Object.freeze({ title: 12, lang: 10, keywords: 6, text: 3, note: 3, code: 2 });

/** Lower case, without diacritics (å -> a, é -> e) and with single spaces. */
export function normalise(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** The words of a query: normalised, at most 8, each at most 40 characters, no duplicates. */
export function queryWords(query) {
  const text = normalise(String(query ?? "").slice(0, MAX_QUERY));
  const words = text.split(" ").filter(Boolean).map((w) => w.slice(0, 40));
  return [...new Set(words)].slice(0, 8);
}

/** Builds the searchable records for the loaded entries (snippets and "not applicable" ones). */
export function buildSearchIndex(entries) {
  const topicOrder = new Map(TOPICS.map((t, i) => [t.id, i]));
  const langOrder = new Map(LANGUAGES.map((l, i) => [l.id, i]));
  return entries.map((entry) => {
    const topic = TOPIC_BY_ID[entry.topic];
    const lang = LANGUAGE_BY_ID[entry.lang];
    const code = entry.na ? "" : [entry.code, ...entry.files.map((f) => `${f.name}\n${f.code}`)].join("\n");
    return {
      id: entry.id,
      topic: entry.topic,
      lang: entry.lang,
      order: topicOrder.get(entry.topic) * 100 + langOrder.get(entry.lang),
      code,
      fields: {
        title: normalise(`${topic.title.en} ${topic.title.sv}`),
        lang: normalise(`${lang.name} ${lang.aliases.join(" ")}`),
        keywords: normalise(`${topic.keywords.en} ${topic.keywords.sv}`),
        text: normalise(`${topic.text.en} ${topic.text.sv}`),
        note: normalise(entry.na ? `${entry.reason.en} ${entry.reason.sv}` : entry.note ? `${entry.note.en} ${entry.note.sv}` : ""),
        code: normalise(code),
      },
    };
  });
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** How well one word matches a field: 0 (no match), 1 (inside a word) or 2 (at the start of a word). */
function wordMatch(field, word) {
  if (!field.includes(word)) return 0;
  return new RegExp(`(^|[^a-z0-9])${escapeRe(word)}`).test(field) ? 2 : 1;
}

/**
 * Searches the records. Returns { words, results, topics } where results are
 * { id, topic, lang, score } sorted by score (then learning order), and topics is the number of
 * different topics among them. An empty query gives no results.
 */
export function search(records, query) {
  const words = queryWords(query);
  if (!words.length) return { words, results: [], topics: 0 };
  const results = [];
  for (const record of records) {
    let score = 0;
    let all = true;
    for (const word of words) {
      let best = 0;
      for (const [field, weight] of Object.entries(WEIGHTS)) {
        const m = wordMatch(record.fields[field], word);
        if (m) best = Math.max(best, weight * m);
      }
      if (!best) {
        all = false;
        break;
      }
      score += best;
    }
    if (all) results.push({ id: record.id, topic: record.topic, lang: record.lang, score, order: record.order });
  }
  results.sort((a, b) => b.score - a.score || a.order - b.order);
  return { words, results: results.map(({ order, ...r }) => r), topics: new Set(results.map((r) => r.topic)).size };
}

/**
 * A short line of code to show with a result: the first line that contains one of the words,
 * trimmed to max characters around the match. Returns { text, ranges } where ranges are
 * [start, end] pairs of matched words in text (for <mark>), or null when no line matches.
 */
export function excerpt(code, words, max = 90) {
  if (!code || !words.length) return null;
  for (const raw of code.split("\n")) {
    const line = raw.trim();
    const folded = normaliseKeepLength(line);
    const hit = words.map((w) => folded.indexOf(w)).filter((i) => i >= 0);
    if (!hit.length) continue;
    const first = Math.min(...hit);
    let start = 0;
    if (line.length > max) start = Math.max(0, Math.min(first - 20, line.length - max));
    const text = (start > 0 ? "…" : "") + line.slice(start, start + max) + (start + max < line.length ? "…" : "");
    const shift = start > 0 ? 1 - start : 0;
    const ranges = [];
    for (const w of words) {
      let at = folded.indexOf(w);
      while (at >= 0) {
        const s = at + shift;
        const e = s + w.length;
        if (s >= (start > 0 ? 1 : 0) && e <= text.length) ranges.push([s, e]);
        at = folded.indexOf(w, at + w.length);
      }
    }
    ranges.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const r of ranges) {
      const last = merged[merged.length - 1];
      if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
      else merged.push([...r]);
    }
    return { text, ranges: merged };
  }
  return null;
}

/** Like normalise, but keeps one character per input character so positions line up. */
function normaliseKeepLength(text) {
  let out = "";
  for (const ch of text) {
    const base = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const one = base.length === ch.length ? base : ch.toLowerCase().length === ch.length ? ch.toLowerCase() : ch;
    out += /\s/.test(one) ? " " : one;
  }
  return out;
}
