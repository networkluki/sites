// Pure catalogue logic: turns library-data.js into snippet objects with templates,
// and provides search, fuzzy matching and unbiased random picks. No DOM access.

import { GROUPS, MASTER_IDEA_MARKER, MASTER_PROMPT_LINES, NOTES, STARTERS } from "./library-data.js";
import { parseTemplate } from "./template.js";

export const ELLIPSIS = "...";
export const STARTER_GROUP_ID = "starters";
export const CUSTOM_GROUP_ID = "custom";

// Name of the blank, chosen from the word just before the trailing "...".
const NAME_BY_WORD = Object.freeze({
  for: "purpose",
  that: "what-it-does",
  of: "subject",
  to: "goal",
  on: "topic",
  about: "topic",
  investigate: "question",
  within: "field",
  where: "scenario",
  using: "method",
  involving: "subject",
  into: "result",
  by: "rules",
  between: "elements",
  under: "conditions",
  testing: "hypothesis",
  solving: "problem",
  solve: "problem",
  showing: "process",
  improve: "aspect",
  exploring: "theme",
  existing: "technology",
  containing: "contents",
  connects: "systems",
  combining: "elements",
  and: "component",
});

export function placeholderFor(stem) {
  const words = stem.trim().split(/\s+/);
  const last = (words.at(-1) || "").toLowerCase().replace(/[^a-z-]/g, "");
  if (last === "of" && (words.at(-2) || "").toLowerCase() === "capable") return "capability";
  return NAME_BY_WORD[last] || "details";
}

// "Build a SaaS platform for..." -> { stem: "Build a SaaS platform for", name: "purpose",
// template: "Build a SaaS platform for {purpose}" }
export function lineToTemplate(line) {
  if (!line.endsWith(ELLIPSIS)) return { stem: line, name: null, template: line };
  const stem = line.slice(0, -ELLIPSIS.length);
  const name = placeholderFor(stem);
  return { stem, name, template: `${stem} {${name}}` };
}

// Inverse of lineToTemplate for templates with one trailing blank: used by the tests to
// prove that every source line is still present word for word.
export function templateToLine(template) {
  return template.replace(/ \{[A-Za-z0-9-]+\}$/, ELLIPSIS);
}

export function lowerFirst(text) {
  return text ? text[0].toLowerCase() + text.slice(1) : text;
}

export function article(word) {
  return /^[aeiou]/i.test(word) ? "an" : "a";
}

export function comboTemplate(fields, system) {
  const target = lowerFirst(system);
  return `Combine ${fields} into ${article(target)} ${target} for {purpose}`;
}

export const MASTER_TEMPLATE = MASTER_PROMPT_LINES.join("\n").replace(MASTER_IDEA_MARKER, "{idea}");

// FNV-1a, 32 bit: short stable ids, so favourites survive reordering of the data.
export function hash32(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function libId(groupId, text) {
  return `l-${hash32(`${groupId}\n${text}`).toString(36).padStart(7, "0")}`;
}

// Lower-case and strip accents so "resume" finds "résumé" and "omraden" finds "områden".
export function fold(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

function finish(item) {
  const parsed = parseTemplate(item.template);
  if (!parsed.ok) throw new Error(`Bad built-in template ${item.id}: ${parsed.error}`);
  item.parts = parsed.parts;
  item.names = parsed.names;
  item.long ??= [];
  item.builtin = item.builtin ?? true;
  item.search = fold(
    [item.title, item.template, item.description, item.example, item.kind, item.groupName, item.label, item.labelEn, item.fields, item.system]
      .filter(Boolean)
      .join("\n"),
  );
  return Object.freeze(item);
}

function starterItems() {
  return STARTERS.map((s) =>
    finish({
      id: s.id,
      groupId: STARTER_GROUP_ID,
      groupName: "Starter snippets",
      title: s.text,
      text: s.text,
      template: `${s.text} {${s.placeholder}}`,
      description: s.description,
      example: s.example,
      kind: s.kind,
      link: s.link,
    }),
  );
}

function groupItems(group) {
  const base = { groupId: group.id, groupName: group.name };
  switch (group.kind) {
    case "list":
    case "sentences":
      return group.items.map((line) => finish({ ...base, id: libId(group.id, line), title: line, text: line, template: lineToTemplate(line).template }));
    case "universal":
      return group.rows.map(([line, label, labelEn]) =>
        finish({ ...base, id: libId(group.id, line), title: line, text: line, template: lineToTemplate(line).template, label, labelEn }),
      );
    case "combos":
      return group.rows.map(([fields, system]) =>
        finish({ ...base, id: libId(group.id, `${fields}\n${system}`), title: `${fields} → ${system}`, text: comboTemplate(fields, system), template: comboTemplate(fields, system), fields, system }),
      );
    case "master":
      return [
        finish({
          ...base,
          id: "m-universal-master",
          title: "Universal Master Prompt",
          text: MASTER_PROMPT_LINES[0],
          template: MASTER_TEMPLATE,
          long: ["idea"],
          master: true,
        }),
      ];
    default:
      throw new Error(`Unknown group kind ${group.kind}`);
  }
}

// Build the whole built-in catalogue once. Returns { groups, items, byId }.
export function buildCatalogue() {
  const groups = [
    { id: STARTER_GROUP_ID, name: "Starter snippets", batch: 0, kind: "starters", items: starterItems() },
    ...GROUPS.map((g) => ({
      id: g.id,
      name: g.name,
      number: g.number,
      batch: g.batch,
      kind: g.kind,
      nameLang: g.nameLang,
      nameEn: g.nameEn,
      nameNote: g.nameNote,
      note: g.note ? NOTES[g.note] : null,
      principle: g.kind === "master" ? NOTES.principle : null,
      items: groupItems(g),
    })),
  ];
  const items = groups.flatMap((g) => g.items);
  const byId = new Map(items.map((item) => [item.id, item]));
  if (byId.size !== items.length) throw new Error("Duplicate snippet ids in the catalogue");
  return { groups, items, byId };
}

// Make a catalogue entry for a stored custom snippet.
export function customItem(snippet) {
  return finish({
    id: snippet.id,
    groupId: CUSTOM_GROUP_ID,
    groupName: "Your snippets",
    title: snippet.template,
    text: snippet.template,
    template: snippet.template,
    description: snippet.description,
    example: snippet.example,
    kind: snippet.kind,
    builtin: false,
  });
}

// Every whitespace-separated term must occur somewhere (case and accents ignored).
export function searchItems(items, query) {
  const terms = fold(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return items.slice();
  return items.filter((item) => terms.every((t) => item.search.includes(t)));
}

// Fold a string character by character, remembering where each folded char came from,
// so match positions can be mapped back for highlighting.
function foldChars(text) {
  const out = [];
  let index = 0;
  for (const ch of String(text)) {
    const f = fold(ch);
    for (const c of f) out.push({ c, i: index, n: ch.length });
    index += ch.length;
  }
  return out;
}

const isWordChar = (c) => /[\p{L}\p{N}]/u.test(c);

// Fuzzy match: every query term must match the target as a substring or, failing that,
// as an in-order subsequence. Higher scores are better. Returns { score, ranges } or null,
// where ranges are [start, end) offsets into the original target string.
export function fuzzyMatch(query, target) {
  const terms = fold(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return { score: 0, ranges: [] };
  const chars = foldChars(target);
  const flat = chars.map((x) => x.c).join("");
  const hits = new Set();
  let score = 0;
  for (const term of terms) {
    const at = flat.indexOf(term);
    if (at >= 0) {
      const wordStart = at === 0 || !isWordChar(flat[at - 1]);
      score += 100 + term.length * 10 + (wordStart ? 40 : 0) - Math.min(at, 200) * 0.1;
      for (let k = at; k < at + term.length; k += 1) hits.add(k);
      continue;
    }
    let pos = 0;
    let prev = -2;
    let termScore = 0;
    for (const c of term) {
      const found = flat.indexOf(c, pos);
      if (found < 0) return null;
      const wordStart = found === 0 || !isWordChar(flat[found - 1]);
      termScore += 5 + (found === prev + 1 ? 8 : 0) + (wordStart ? 10 : 0) - Math.min(found - pos, 30) * 0.5;
      hits.add(found);
      prev = found;
      pos = found + 1;
    }
    score += termScore;
  }
  // Map folded positions back to original ranges.
  const sorted = [...hits].sort((a, b) => a - b);
  const ranges = [];
  for (const k of sorted) {
    const { i, n } = chars[k];
    const last = ranges.at(-1);
    if (last && last[1] >= i) last[1] = Math.max(last[1], i + n);
    else ranges.push([i, i + n]);
  }
  return { score, ranges };
}

// Rank items for the command palette. Returns [{ item, score, ranges }] (ranges are
// offsets into item.title), best first, at most `limit`, plus the total match count.
export function rankItems(items, query, limit = 50) {
  const q = query.trim();
  if (!q) return { results: items.slice(0, limit).map((item) => ({ item, score: 0, ranges: [] })), total: items.length };
  const results = [];
  for (const [order, item] of items.entries()) {
    const own = fuzzyMatch(q, item.title);
    if (own) {
      results.push({ item, score: own.score + 20, ranges: own.ranges, order });
      continue;
    }
    // Fall back to the category, label and other fields, without highlighting.
    const wider = fuzzyMatch(q, `${item.title}\n${item.groupName}\n${item.label ?? ""} ${item.labelEn ?? ""}\n${item.kind ?? ""}`);
    if (wider) results.push({ item, score: wider.score, ranges: [], order });
  }
  results.sort((a, b) => b.score - a.score || a.item.title.length - b.item.title.length || a.order - b.order);
  return { results: results.slice(0, limit), total: results.length };
}

// Uniform random integer in [0, n) from a CSPRNG, without modulo bias.
export function randomIndex(n, fill = (arr) => globalThis.crypto.getRandomValues(arr)) {
  if (!Number.isSafeInteger(n) || n <= 0 || n > 0x100000000) throw new RangeError("n must be a positive integer up to 2^32");
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  for (let tries = 0; tries < 64; tries += 1) {
    fill(buf);
    if (buf[0] < limit) return buf[0] % n;
  }
  return buf[0] % n; // only reachable with a broken generator
}
