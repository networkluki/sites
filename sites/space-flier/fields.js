// Editable flier fields: validation and storage parsing. Pure module (no DOM).

export const FIELDS = {
  title: { label: "Title", max: 60, fallback: "Fernhollow Star Night" },
  date: { label: "Date", max: 60, fallback: "Saturday · date to be announced" },
  place: { label: "Place", max: 80, fallback: "Fernhollow Green (a fictional venue)" },
};
export const FIELD_NAMES = Object.keys(FIELDS);
export const STORE_VERSION = 1;
export const PAPERS = ["a4", "letter"];

// Control characters, and invisible bidirectional overrides that could make
// printed text read differently from what was typed.
const FORBIDDEN = /[\u0000-\u001f\u007f-\u009f‎‏‪-‮⁦-⁩]/u;

export function defaults() {
  return Object.fromEntries(FIELD_NAMES.map((name) => [name, FIELDS[name].fallback]));
}

/** Trim and collapse runs of spaces (but not other characters). */
export function normalizeText(value) {
  return String(value).replace(/[ \t ]+/g, " ").trim();
}

/** Validate one field. Returns { ok: true, value } or { ok: false, error }. */
export function validateField(name, raw) {
  const spec = FIELDS[name];
  if (!spec || !Object.hasOwn(FIELDS, name)) return { ok: false, error: "Unknown field." };
  if (typeof raw !== "string") return { ok: false, error: `${spec.label} must be text.` };
  if (FORBIDDEN.test(raw)) return { ok: false, error: `${spec.label} contains characters that cannot be printed.` };
  const value = normalizeText(raw);
  if (value === "") return { ok: false, error: `${spec.label} is required.` };
  const length = Array.from(value).length;
  if (length > spec.max) return { ok: false, error: `${spec.label} can be at most ${spec.max} characters (now ${length}).` };
  return { ok: true, value };
}

/**
 * Parse stored fields defensively. Never throws.
 * Returns { fields, invalid: [names], error } where fields always holds a
 * valid value for every name (falling back to the defaults).
 */
export function parseStoredFields(raw) {
  const fields = defaults();
  if (raw === null || raw === undefined) return { fields, invalid: [], error: null };
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { fields, invalid: [...FIELD_NAMES], error: "not valid JSON" };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return { fields, invalid: [...FIELD_NAMES], error: "not an object" };
  if (data.version !== STORE_VERSION) return { fields, invalid: [...FIELD_NAMES], error: `unsupported version ${String(data.version).slice(0, 10)}` };
  const invalid = [];
  for (const name of FIELD_NAMES) {
    if (!Object.hasOwn(data, name)) continue;
    const result = validateField(name, data[name]);
    if (result.ok) fields[name] = result.value;
    else invalid.push(name);
  }
  return { fields, invalid, error: invalid.length ? `invalid ${invalid.join(", ")}` : null };
}

export function serializeFields(fields) {
  const out = { version: STORE_VERSION };
  for (const name of FIELD_NAMES) out[name] = fields[name];
  return JSON.stringify(out);
}

/** Display preferences: ink saver and paper size. Invalid data falls back quietly. */
export function parsePrefs(raw) {
  const prefs = { inkSaver: false, paper: "a4" };
  if (typeof raw !== "string") return prefs;
  try {
    const data = JSON.parse(raw);
    if (data && typeof data === "object") {
      if (typeof data.inkSaver === "boolean") prefs.inkSaver = data.inkSaver;
      if (PAPERS.includes(data.paper)) prefs.paper = data.paper;
    }
  } catch {
    // keep defaults
  }
  return prefs;
}

export function serializePrefs(prefs) {
  return JSON.stringify({ inkSaver: Boolean(prefs.inkSaver), paper: PAPERS.includes(prefs.paper) ? prefs.paper : "a4" });
}
