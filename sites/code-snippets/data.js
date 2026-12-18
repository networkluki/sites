// The snippet data format and its parser. Pure: no DOM and no fetch, so Node (the unit tests and
// tests/verify-snippets.mjs) and the page share one parser.
//
// The snippets live in plain-text files (data/*.txt) so that code never needs escaping. A file is
// a list of entries; each entry starts with a header line and has named sections:
//
//   @@ <topic> <language>            a snippet, or
//   @@ <topic> <language> na         "not applicable" (needs reason.en and reason.sv)
//   version: 3.10+                   optional header lines right after "@@" (see HEADER_KEYS)
//   --- code                         the main file, shown on the page (required for a snippet)
//   --- file greet.py                more files, shown above the main file (optional)
//   --- prelude / --- postlude       hidden code around the main file, for running only
//   --- args                         command-line arguments, one per line
//   --- stdin                        text sent to standard input
//   --- out                          the expected standard output (required for a snippet)
//   --- outre                        optional: one regular expression per output line, for output
//                                    that differs between runs (the page shows "out" as an example)
//   --- note.en / --- note.sv        optional language-specific note, in both languages or neither
//   --- reason.en / --- reason.sv    why a topic does not apply (only for "na" entries)
//
// Everything here treats the text as untrusted: unknown keys, sections and duplicates are errors.

import { LANGUAGE_IDS } from "./languages.js?v=a3bd692390";
import { TOPIC_IDS } from "./topics.js?v=a3bd692390";

export const HEADER_KEYS = Object.freeze(["version", "requires", "stderr", "exit"]);
const SECTION_RE = /^--- (code|prelude|postlude|args|stdin|out|outre|note\.en|note\.sv|reason\.en|reason\.sv|file [A-Za-z0-9_][A-Za-z0-9_./-]*)$/;
const ENTRY_RE = /^@@ ([a-z0-9-]+) ([a-z]+)( na)?$/;
const HEADER_RE = /^([a-z]+): (.+)$/;
const MAX_FILE_NAME = 60;

/** Removes blank lines at the end of a list of lines and joins them. */
function joinBody(lines) {
  let end = lines.length;
  while (end > 0 && lines[end - 1].trim() === "") end -= 1;
  let start = 0;
  while (start < end && lines[start].trim() === "") start += 1;
  return lines.slice(start, end).join("\n");
}

/** A safe relative file name: no "..", no leading "/", at most three folders deep. */
export function isSafeFileName(name) {
  if (typeof name !== "string" || !name || name.length > MAX_FILE_NAME) return false;
  if (!/^[A-Za-z0-9_][A-Za-z0-9_./-]*$/.test(name)) return false;
  const parts = name.split("/");
  return parts.length <= 4 && parts.every((part) => part && part !== "." && part !== "..");
}

/**
 * Parses one data file. Returns { entries, errors }: entries in file order, errors as
 * "file:line: message" strings. An entry with errors is left out.
 */
export function parseSnippetFile(text, fileName = "data") {
  const entries = [];
  const errors = [];
  const lines = String(text ?? "").replace(/\r\n?/g, "\n").split("\n");
  let current = null;
  let section = null;
  let sectionLine = 0;
  let body = [];

  const fail = (line, message) => {
    errors.push(`${fileName}:${line}: ${message}`);
    if (current) current.bad = true;
  };

  const closeSection = () => {
    if (!current || !section) return;
    const value = joinBody(body);
    if (section.startsWith("file ")) {
      const name = section.slice(5);
      if (!isSafeFileName(name)) fail(sectionLine, `unsafe file name ${JSON.stringify(name)}`);
      else if (current.files.some((f) => f.name === name)) fail(sectionLine, `duplicate file ${name}`);
      else current.files.push({ name, code: value });
    } else if (Object.hasOwn(current.sections, section)) {
      fail(sectionLine, `duplicate section ${section}`);
    } else {
      current.sections[section] = value;
    }
    section = null;
    body = [];
  };

  const closeEntry = () => {
    closeSection();
    if (!current) return;
    const entry = finishEntry(current, (message) => fail(current.line, message));
    if (entry && !current.bad) entries.push(entry);
    current = null;
  };

  lines.forEach((line, index) => {
    const lineNo = index + 1;
    const head = ENTRY_RE.exec(line);
    if (line.startsWith("@@")) {
      closeEntry();
      if (!head) {
        fail(lineNo, `bad entry line ${JSON.stringify(line.slice(0, 60))}`);
        current = { line: lineNo, bad: true, headers: {}, sections: {}, files: [], topic: "", lang: "", na: false };
        return;
      }
      current = { line: lineNo, topic: head[1], lang: head[2], na: Boolean(head[3]), headers: {}, sections: {}, files: [], bad: false };
      return;
    }
    if (line.startsWith("--- ") && SECTION_RE.test(line)) {
      if (!current) {
        fail(lineNo, "section outside an entry");
        return;
      }
      closeSection();
      section = line.slice(4);
      sectionLine = lineNo;
      return;
    }
    if (!current) {
      if (line.trim() !== "" && !line.startsWith("#")) fail(lineNo, "text outside an entry");
      return;
    }
    if (!section) {
      if (line.trim() === "") return;
      const header = HEADER_RE.exec(line);
      if (!header || !HEADER_KEYS.includes(header[1])) fail(lineNo, `unknown header ${JSON.stringify(line.slice(0, 40))}`);
      else if (Object.hasOwn(current.headers, header[1])) fail(lineNo, `duplicate header ${header[1]}`);
      else current.headers[header[1]] = header[2].trim();
      return;
    }
    body.push(line);
  });
  closeEntry();
  return { entries, errors };
}

/** Checks one raw entry and turns it into a snippet or a "not applicable" record. */
function finishEntry(raw, fail) {
  if (raw.bad) return null;
  if (!TOPIC_IDS.includes(raw.topic)) {
    fail(`unknown topic ${raw.topic}`);
    return null;
  }
  if (!LANGUAGE_IDS.includes(raw.lang)) {
    fail(`unknown language ${raw.lang}`);
    return null;
  }
  const s = raw.sections;
  const id = `${raw.topic}/${raw.lang}`;
  if (raw.na) {
    const extra = Object.keys(s).filter((k) => !k.startsWith("reason."));
    if (extra.length || raw.files.length || Object.keys(raw.headers).length) {
      fail(`${id}: a "na" entry has only reason.en and reason.sv`);
      return null;
    }
    if (!s["reason.en"] || !s["reason.sv"]) {
      fail(`${id}: a "na" entry needs reason.en and reason.sv`);
      return null;
    }
    return Object.freeze({ id, topic: raw.topic, lang: raw.lang, na: true, reason: Object.freeze({ en: s["reason.en"], sv: s["reason.sv"] }) });
  }
  if (s["reason.en"] !== undefined || s["reason.sv"] !== undefined) {
    fail(`${id}: only "na" entries have a reason`);
    return null;
  }
  if (!s.code) {
    fail(`${id}: empty or missing code`);
    return null;
  }
  if (s.out === undefined) {
    fail(`${id}: missing expected output (--- out)`);
    return null;
  }
  if ((s["note.en"] === undefined) !== (s["note.sv"] === undefined) || s["note.en"] === "" || s["note.sv"] === "") {
    fail(`${id}: a note needs both note.en and note.sv, neither empty`);
    return null;
  }
  if (s.outre !== undefined) {
    const patterns = s.outre.split("\n");
    if (patterns.length !== s.out.split("\n").length) {
      fail(`${id}: outre needs one pattern per output line`);
      return null;
    }
    for (const p of patterns) {
      try {
        new RegExp(`^(?:${p})$`, "u");
      } catch {
        fail(`${id}: bad pattern in outre: ${p}`);
        return null;
      }
    }
  }
  const h = raw.headers;
  if (h.exit !== undefined && !/^[0-9]{1,3}$/.test(h.exit)) {
    fail(`${id}: exit must be a number`);
    return null;
  }
  if (h.stderr !== undefined && h.stderr !== "allowed") {
    fail(`${id}: stderr can only be "allowed"`);
    return null;
  }
  return Object.freeze({
    id,
    topic: raw.topic,
    lang: raw.lang,
    na: false,
    version: h.version ?? "",
    requires: h.requires ? Object.freeze(h.requires.split(",").map((x) => x.trim()).filter(Boolean)) : Object.freeze([]),
    stderrAllowed: h.stderr === "allowed",
    exitCode: h.exit === undefined ? 0 : Number(h.exit),
    code: s.code,
    files: Object.freeze(raw.files.map((f) => Object.freeze(f))),
    prelude: s.prelude ?? "",
    postlude: s.postlude ?? "",
    args: s.args ? Object.freeze(s.args.split("\n")) : Object.freeze([]),
    stdin: s.stdin ?? "",
    out: s.out,
    outre: s.outre ?? null,
    note: s["note.en"] === undefined ? null : Object.freeze({ en: s["note.en"], sv: s["note.sv"] }),
  });
}

/**
 * Builds the lookup structure from parsed entries: { byId, byTopic, errors }. Duplicate ids are
 * errors (the first one wins).
 */
export function buildIndex(entries) {
  const byId = new Map();
  const byTopic = new Map(TOPIC_IDS.map((t) => [t, new Map()]));
  const errors = [];
  for (const entry of entries) {
    if (byId.has(entry.id)) {
      errors.push(`duplicate entry ${entry.id}`);
      continue;
    }
    byId.set(entry.id, entry);
    byTopic.get(entry.topic).set(entry.lang, entry);
  }
  return { byId, byTopic, errors };
}

/** Every topic x language pair with no entry at all (neither a snippet nor "na"). */
export function missingPairs(index) {
  const missing = [];
  for (const topic of TOPIC_IDS) {
    for (const lang of LANGUAGE_IDS) if (!index.byTopic.get(topic).has(lang)) missing.push(`${topic}/${lang}`);
  }
  return missing;
}

// --- Verification status ------------------------------------------------------------------------

/** FNV-1a, 32 bits, over the UTF-16 code units of a string, from a given basis. */
function fnv(text, basis) {
  let h = basis >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * A fingerprint of everything that decides whether a snippet runs and what it prints: the code,
 * the extra files, the hidden harness, the input and the expected output. Notes are not part of
 * it. Sixteen hex digits (two FNV-1a hashes with different bases); this detects edits, it is not
 * a security hash.
 */
export function snippetHash(snippet) {
  const parts = [
    snippet.lang,
    snippet.code,
    ...snippet.files.flatMap((f) => [f.name, f.code]),
    snippet.prelude,
    snippet.postlude,
    snippet.args.join("\n"),
    snippet.stdin,
    snippet.out,
    snippet.outre ?? "",
    snippet.requires.join(","),
    String(snippet.exitCode),
    snippet.stderrAllowed ? "stderr" : "",
  ];
  const text = parts.map((p) => `${p.length}:${p}`).join("|");
  const a = fnv(text, 0x811c9dc5).toString(16).padStart(8, "0");
  const b = fnv(text, 0x050c5d1f).toString(16).padStart(8, "0");
  return a + b;
}

/**
 * Validates the verification record (data/verified.json) and returns a function telling, for a
 * snippet, which toolchain ran it with matching output - or null when it was not run, or was
 * changed after the run. Invalid records verify nothing (fail closed).
 */
export function readVerified(raw) {
  const empty = { ok: false, date: "", toolchains: {}, total: 0, count: 0, status: () => null };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return empty;
  const { date, toolchains, snippets } = raw;
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return empty;
  if (!toolchains || typeof toolchains !== "object" || !snippets || typeof snippets !== "object") return empty;
  const tools = {};
  for (const lang of LANGUAGE_IDS) {
    const t = toolchains[lang];
    if (typeof t === "string" && t.length > 0 && t.length <= 120) tools[lang] = t;
  }
  const hashes = new Map();
  for (const [id, hash] of Object.entries(snippets)) {
    if (typeof hash === "string" && /^[0-9a-f]{16}$/.test(hash)) hashes.set(id, hash);
  }
  const total = Number.isInteger(raw.total) && raw.total >= 0 && raw.total <= 10_000 ? raw.total : 0;
  return {
    ok: true,
    date,
    toolchains: tools,
    total, // snippets in the data when the record was written
    count: hashes.size, // snippets that ran and matched then
    status(snippet) {
      if (!snippet || snippet.na || !tools[snippet.lang]) return null;
      return hashes.get(snippet.id) === snippetHash(snippet) ? tools[snippet.lang] : null;
    },
  };
}
