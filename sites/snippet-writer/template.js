// Pure template logic: "{placeholder}" parsing, filling and validation of custom snippets.
// No DOM or storage access, so it can be unit-tested in Node.

import { KINDS } from "./library-data.js";

// Placeholder names: ASCII letters, digits and hyphens, starting with a letter or digit.
export const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,31}$/;

export const LIMITS = Object.freeze({
  template: 300, // custom snippet template, characters
  builtinTemplate: 2000,
  description: 160,
  example: 300,
  placeholders: 12,
  value: 300, // single-line blank
  longValue: 10_000, // multi-line blank (master prompt idea)
});

// C0/C1 control characters (except tab/newline, which are normalised separately) and the
// Unicode bidi overrides/isolates that can make text display differently from what it is.
const UNSAFE_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F‪-‮⁦-⁩]/;

export function hasUnsafeChars(text) {
  return UNSAFE_CHARS_RE.test(text);
}

function quote(text, max = 40) {
  const s = String(text);
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

// Split a template into text and slot parts.
// Returns { ok: true, parts, names } or { ok: false, error } (1-based positions in messages).
export function parseTemplate(template) {
  if (typeof template !== "string") return { ok: false, error: "The template must be text." };
  const parts = [];
  const names = [];
  let text = "";
  let i = 0;
  while (i < template.length) {
    const ch = template[i];
    if (ch === "{") {
      const close = template.indexOf("}", i + 1);
      const nextOpen = template.indexOf("{", i + 1);
      if (close < 0 || (nextOpen >= 0 && nextOpen < close)) {
        return { ok: false, error: `Unclosed “{” at position ${i + 1}: every “{” needs a matching “}”.` };
      }
      const name = template.slice(i + 1, close);
      if (!name) return { ok: false, error: `Empty placeholder “{}” at position ${i + 1}: write a name inside the braces.` };
      if (!NAME_RE.test(name)) {
        return {
          ok: false,
          error: `Placeholder “{${quote(name)}}” is not allowed: use letters, digits and hyphens (up to 32, not starting with a hyphen), e.g. {target-audience}.`,
        };
      }
      if (text) parts.push({ type: "text", value: text });
      text = "";
      parts.push({ type: "slot", name });
      if (!names.includes(name)) names.push(name);
      i = close + 1;
    } else if (ch === "}") {
      return { ok: false, error: `Unmatched “}” at position ${i + 1}: it has no opening “{”.` };
    } else {
      text += ch;
      i += 1;
    }
  }
  if (text) parts.push({ type: "text", value: text });
  if (names.length > LIMITS.placeholders) {
    return { ok: false, error: `Too many placeholders (${names.length}); the limit is ${LIMITS.placeholders}.` };
  }
  return { ok: true, parts, names };
}

// Read a value without touching the prototype chain ({constructor} is a valid name).
export function valueOf(values, name) {
  if (!values || typeof values !== "object" || !Object.hasOwn(values, name)) return "";
  const v = values[name];
  return typeof v === "string" ? v : "";
}

export function cleanValue(value, long = false) {
  const s = typeof value === "string" ? value : "";
  if (long) return s.replace(/\r\n?/g, "\n").replace(/[ \t]+$/gm, "").trim();
  return s.replace(/\s+/g, " ").trim();
}

export const blankMarker = (name) => `[${name}]`;

// Fill a parsed template. Returns segments for rendering:
// { type: "text" | "value" | "blank", text, name? }
export function fillSegments(parts, values, { long = [] } = {}) {
  const longSet = new Set(long);
  return parts.map((part) => {
    if (part.type === "text") return { type: "text", text: part.value };
    const value = cleanValue(valueOf(values, part.name), longSet.has(part.name));
    return value ? { type: "value", text: value, name: part.name } : { type: "blank", text: blankMarker(part.name), name: part.name };
  });
}

export function fillTemplate(parts, values, options) {
  return fillSegments(parts, values, options)
    .map((s) => s.text)
    .join("");
}

export function countBlanks(parts, values, options) {
  return fillSegments(parts, values, options).filter((s) => s.type === "blank").length;
}

function singleLine(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

// Validate the form for a custom snippet.
// Returns { ok: true, value: { template, description, example, kind }, names } or { ok: false, error, field }.
export function validateCustomDraft(draft) {
  const raw = draft && typeof draft === "object" ? draft : {};
  const template = singleLine(raw.template);
  const description = singleLine(raw.description ?? "");
  const example = singleLine(raw.example ?? "");
  const kind = raw.kind === undefined || raw.kind === "" ? "Other" : raw.kind;

  if (!template) return { ok: false, field: "template", error: "The snippet text is required." };
  if (template.length > LIMITS.template) {
    return { ok: false, field: "template", error: `The snippet text is longer than ${LIMITS.template} characters (${template.length}).` };
  }
  for (const [field, value] of [["template", template], ["description", description], ["example", example]]) {
    if (hasUnsafeChars(value)) return { ok: false, field, error: `The ${field === "template" ? "snippet text" : field} contains control or invisible direction characters.` };
  }
  const parsed = parseTemplate(template);
  if (!parsed.ok) return { ok: false, field: "template", error: parsed.error };
  const literal = parsed.parts.filter((p) => p.type === "text").map((p) => p.value).join("");
  if (!/[\p{L}\p{N}]/u.test(literal)) {
    return { ok: false, field: "template", error: "Add some words around the placeholders." };
  }
  if (description.length > LIMITS.description) {
    return { ok: false, field: "description", error: `The description is longer than ${LIMITS.description} characters.` };
  }
  if (example.length > LIMITS.example) {
    return { ok: false, field: "example", error: `The example is longer than ${LIMITS.example} characters.` };
  }
  if (typeof kind !== "string" || !KINDS.includes(kind)) {
    return { ok: false, field: "kind", error: `Unknown category; choose one of ${KINDS.join(", ")}.` };
  }
  return { ok: true, value: { template, description, example, kind }, names: parsed.names };
}

// One-line live summary for the custom snippet form.
export function templateSummary(template) {
  const text = typeof template === "string" ? template.replace(/\s+/g, " ").trim() : "";
  if (!text) return "";
  const parsed = parseTemplate(text);
  if (!parsed.ok) return `Problem: ${parsed.error}`;
  if (!parsed.names.length) return "No blanks yet: add one such as {topic}, or keep it as fixed text.";
  return `Blanks: ${parsed.names.map((n) => `{${n}}`).join(", ")}`;
}
