// Markdown export of a topic. Pure, so the unit tests check the exact text.
import { LANGUAGE_BY_ID } from "./languages.js?v=a3bd692390";
import { TOPIC_BY_ID } from "./topics.js?v=a3bd692390";

const FENCE_LANG = Object.freeze({
  python: "python",
  javascript: "javascript",
  typescript: "typescript",
  go: "go",
  rust: "rust",
  c: "c",
  cpp: "cpp",
  java: "java",
  csharp: "csharp",
  kotlin: "kotlin",
  swift: "swift",
  php: "php",
  ruby: "ruby",
  bash: "bash",
  lua: "lua",
  sql: "sql",
});

/** A code fence longer than any run of backticks in the code, so the code cannot end it early. */
export function fenceFor(code) {
  const longest = Math.max(0, ...[...String(code).matchAll(/`+/g)].map((m) => m[0].length));
  return "`".repeat(Math.max(3, longest + 1));
}

function block(code, info) {
  const fence = fenceFor(code);
  return `${fence}${info}\n${code}\n${fence}`;
}

/** Text from the snippets is plain text in Markdown too: escape characters that would format it. */
export function escapeInline(text) {
  return String(text).replace(/([\\`*_{}[\]()#+!|<>~])/g, "\\$1");
}

/** A file name for the export: code-snippets-<topic>.md. */
export const exportFileName = (topicId) => `code-snippets-${topicId}.md`;

/**
 * The topic in the given languages as Markdown. entries: Map lang -> entry (snippet or "na").
 * status(entry) returns the toolchain that ran it, or null; date is the day of that run. ui is
 * the UI text table and uiLang picks the language of the explanations.
 */
export function topicToMarkdown({ topicId, langs, entries, status, date, ui, uiLang }) {
  const topic = TOPIC_BY_ID[topicId];
  // Paragraphs and code blocks, joined by one blank line. Code is never changed.
  const parts = [`# ${escapeInline(topic.title[uiLang])}`, escapeInline(topic.text[uiLang])];
  for (const langId of langs) {
    const lang = LANGUAGE_BY_ID[langId];
    const entry = entries.get(langId);
    parts.push(`## ${escapeInline(lang.name)}`);
    if (!entry) continue;
    if (entry.na) {
      parts.push(`${ui.notApplicable}: ${escapeInline(entry.reason[uiLang])}`);
      continue;
    }
    if (entry.version) parts.push(escapeInline(entry.version));
    for (const file of entry.files) parts.push(`${ui.fileLabel}: ${escapeInline(file.name)}`, block(file.code, FENCE_LANG[langId]));
    parts.push(`${ui.fileLabel}: ${escapeInline(lang.file)}`, block(entry.code, FENCE_LANG[langId]));
    if (entry.args.length) parts.push(`${ui.argsLabel} ${escapeInline(entry.args.join(" "))}`);
    if (entry.stdin) parts.push(`${ui.stdinLabel} ${escapeInline(entry.stdin)}`);
    parts.push(`${ui.outputLabel}:`, block(entry.out, "text"));
    if (entry.outre) parts.push(escapeInline(ui.outputVaries));
    if (entry.note) parts.push(`${ui.noteLabel}: ${escapeInline(entry.note[uiLang])}`);
    const tool = status(entry);
    parts.push(escapeInline(tool ? ui.verifiedOk(tool, date) : ui.verifiedNo));
  }
  return `${parts.join("\n\n")}\n`;
}
