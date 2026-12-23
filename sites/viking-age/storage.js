// What the page keeps in this browser, and how it is read back. Pure: the localStorage calls live in
// app.js, wrapped in try/catch. Stored data is untrusted and validated here.
import { MISSION_IDS } from "./missions.js?v=655997b2db";
import { QUESTIONS } from "./quiz.js?v=655997b2db";
import { MAX_TEXT } from "./runes.js?v=655997b2db";

export const NS = "sites.viking-age";
export const KEYS = Object.freeze({
  lang: `${NS}.lang`,
  runes: `${NS}.runes`,
  runesBackup: `${NS}.runes.backup`,
  progress: `${NS}.progress`,
  backup: `${NS}.progress.backup`,
});
const MAX_STORED = 4000;
const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
function read(raw, check) {
  if (raw === null || raw === undefined) return { status: "none", value: null };
  if (typeof raw === "string" && raw.length <= MAX_STORED) {
    try {
      const value = check(JSON.parse(raw));
      if (value) return { status: "ok", value };
    } catch {
      // Not JSON: corrupt.
    }
  }
  return { status: "corrupt", value: null };
}

export const emptyProgress = () => ({ answers: {}, missions: [] });
/** { status: "none" | "ok" | "corrupt", value } with unknown ids and impossible answers dropped. */
export function parseProgress(raw) {
  const out = read(raw, (value) => {
    if (!isPlainObject(value) || value.v !== 1 || !isPlainObject(value.answers) || !Array.isArray(value.missions)) return null;
    const progress = emptyProgress();
    for (const q of QUESTIONS) {
      const choice = Object.hasOwn(value.answers, q.id) ? value.answers[q.id] : null;
      if (Number.isInteger(choice) && choice >= 0 && choice < q.en.options.length) progress.answers[q.id] = choice;
    }
    progress.missions = MISSION_IDS.filter((id) => value.missions.includes(id));
    return progress;
  });
  return { status: out.status, value: out.value ?? emptyProgress() };
}
export const formatProgress = ({ answers, missions }) => JSON.stringify({ v: 1, answers, missions });

export const RUNE_DIRECTIONS = Object.freeze(["to", "from"]);
export const RUNE_STYLES = Object.freeze(["long", "short"]);
export const startRunes = () => ({ direction: "to", style: "long", to: "Sigrid", from: "kunukR" });
/** The reader's own words in the transliterator. */
export function parseRunesSaved(raw) {
  const out = read(raw, (value) => {
    if (!isPlainObject(value) || value.v !== 1) return null;
    const text = (t) => typeof t === "string" && t.length <= MAX_TEXT;
    if (!RUNE_DIRECTIONS.includes(value.direction) || !RUNE_STYLES.includes(value.style) || !text(value.to) || !text(value.from)) return null;
    return { direction: value.direction, style: value.style, to: value.to, from: value.from };
  });
  return { status: out.status, value: out.value ?? startRunes() };
}
export const formatRunesSaved = ({ direction, style, to, from }) => JSON.stringify({ v: 1, direction, style, to, from });

export function score(answers) {
  const answered = QUESTIONS.filter((q) => Object.hasOwn(answers, q.id));
  return { answered: answered.length, correct: answered.filter((q) => answers[q.id] === q.answer).length, total: QUESTIONS.length };
}
