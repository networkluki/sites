// Full-text search over all sections: case-insensitive, every word must match (in the title
// or the text), with highlight ranges for the title and a short snippet. Pure functions only;
// the page renders the ranges with <mark> elements built through the DOM.
import { sectionText } from "./richtext.js";

export const MAX_QUERY_LENGTH = 100;
export const MAX_TERMS = 8;
const SNIPPET_RADIUS = 60;

/**
 * Lower-cases text one character at a time and keeps characters whose lower-case form has a
 * different length, so positions in the folded text are positions in the original text.
 */
export function fold(text) {
  let out = "";
  for (const ch of String(text ?? "")) {
    const lower = ch.toLowerCase();
    out += lower.length === ch.length ? lower : ch;
  }
  return out;
}

/** Splits a query into unique, folded words (at most MAX_TERMS, from at most MAX_QUERY_LENGTH characters). */
export function queryTerms(query) {
  const trimmed = String(query ?? "").slice(0, MAX_QUERY_LENGTH).trim();
  if (!trimmed) return [];
  const terms = [];
  for (const word of trimmed.split(/\s+/u)) {
    const term = fold(word);
    if (term && !terms.includes(term)) terms.push(term);
    if (terms.length === MAX_TERMS) break;
  }
  return terms;
}

/** Sorts ranges and merges the ones that overlap or touch. */
export function mergeRanges(ranges) {
  const sorted = ranges.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const merged = [];
  for (const [a, b] of sorted) {
    const last = merged[merged.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else merged.push([a, b]);
  }
  return merged;
}

/** [start, end) ranges of every occurrence of every term in text, merged. */
export function findRanges(text, terms) {
  const hay = fold(text);
  const ranges = [];
  for (const term of terms) {
    if (!term) continue;
    let from = 0;
    for (;;) {
      const at = hay.indexOf(term, from);
      if (at === -1) break;
      ranges.push([at, at + term.length]);
      from = at + term.length;
    }
  }
  return mergeRanges(ranges);
}

/** Splits text into marked and unmarked parts for rendering. */
export function splitByRanges(text, ranges) {
  const parts = [];
  let pos = 0;
  for (const [a, b] of ranges) {
    if (a > pos) parts.push({ text: text.slice(pos, a), mark: false });
    parts.push({ text: text.slice(a, b), mark: true });
    pos = b;
  }
  if (pos < text.length) parts.push({ text: text.slice(pos), mark: false });
  return parts;
}

// Box-drawing characters make poor snippets; search ignores them.
const BOX_DRAWING = /[─-╿]+/gu;

/** Precomputes the searchable text of each section. */
export function buildIndex(sections) {
  return sections.map((section, order) => {
    const body = sectionText(section).replace(BOX_DRAWING, " ").replace(/\s+/gu, " ").trim();
    return {
      id: section.id,
      cat: section.cat,
      icon: section.icon,
      title: section.title,
      order,
      body,
      foldedTitle: fold(section.title),
      foldedBody: fold(body),
    };
  });
}

/** A short piece of the body around the first match, with ranges for every term. */
export function makeSnippet(body, terms, radius = SNIPPET_RADIUS) {
  const folded = fold(body);
  let first = -1;
  let firstLength = 0;
  for (const term of terms) {
    const at = folded.indexOf(term);
    if (at !== -1 && (first === -1 || at < first)) {
      first = at;
      firstLength = term.length;
    }
  }
  let start = first === -1 ? 0 : Math.max(0, first - radius);
  let end = first === -1 ? Math.min(body.length, radius * 2) : Math.min(body.length, first + firstLength + radius);
  if (start > 0) {
    const space = body.indexOf(" ", start);
    if (space !== -1 && space < (first === -1 ? end : first)) start = space + 1;
  }
  if (end < body.length) {
    const space = body.lastIndexOf(" ", end);
    if (space > (first === -1 ? start : first + firstLength)) end = space;
  }
  const prefix = start > 0 ? "…" : "";
  const suffix = end < body.length ? "…" : "";
  const core = body.slice(start, end);
  const ranges = findRanges(core, terms).map(([a, b]) => [a + prefix.length, b + prefix.length]);
  return { text: prefix + core + suffix, ranges };
}

/**
 * Searches the index. A section matches when every word of the query occurs in its title or
 * text. Sections with the words in the title come first; otherwise document order is kept.
 */
export function search(index, query) {
  const terms = queryTerms(query);
  if (!terms.length) return [];
  const hits = [];
  for (const entry of index) {
    let inTitle = 0;
    let all = true;
    for (const term of terms) {
      const t = entry.foldedTitle.includes(term);
      if (!t && !entry.foldedBody.includes(term)) {
        all = false;
        break;
      }
      if (t) inTitle += 1;
    }
    if (!all) continue;
    const score = (inTitle === terms.length ? 1000 : 0) + inTitle * 10 + (entry.foldedTitle.startsWith(terms[0]) ? 5 : 0);
    hits.push({ entry, score });
  }
  hits.sort((a, b) => b.score - a.score || a.entry.order - b.entry.order);
  return hits.map(({ entry }) => ({
    id: entry.id,
    cat: entry.cat,
    icon: entry.icon,
    title: entry.title,
    titleRanges: findRanges(entry.title, terms),
    snippet: makeSnippet(entry.body, terms),
  }));
}
