// What the page keeps in this browser, and how it is read back. Pure: the localStorage calls live
// in app.js, wrapped in try/catch. Stored data is untrusted and validated here.
import { QUESTIONS } from "./quiz.js?v=1f8c5b05c1";

export const NS = "sites.exoplanet-timeline";
export const KEYS = Object.freeze({
  lang: `${NS}.lang`,
  quiz: `${NS}.quiz`,
  backup: `${NS}.quiz.backup`,
});
export const MAX_STORED = 2000;

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const BY_ID = new Map(QUESTIONS.map((x) => [x.id, x]));

/**
 * Reads stored quiz answers: { status: "none" | "ok" | "corrupt", answers }. Unknown ids and
 * answers outside a question's options are dropped; anything not of the expected shape is corrupt.
 */
export function parseProgress(raw) {
  if (raw === null || raw === undefined) return { status: "none", answers: {} };
  if (typeof raw !== "string" || raw.length > MAX_STORED) return { status: "corrupt", answers: {} };
  try {
    const value = JSON.parse(raw);
    if (isPlainObject(value) && value.v === 1 && isPlainObject(value.answers)) {
      const answers = {};
      for (const [id, choice] of Object.entries(value.answers)) {
        const question = BY_ID.get(id);
        if (question && Number.isInteger(choice) && choice >= 0 && choice < question.options) answers[id] = choice;
      }
      return { status: "ok", answers };
    }
  } catch {
    // Not JSON: corrupt.
  }
  return { status: "corrupt", answers: {} };
}

export function serialiseProgress(answers) {
  const clean = parseProgress(JSON.stringify({ v: 1, answers: answers ?? {} })).answers;
  return JSON.stringify({ v: 1, answers: clean });
}

export function score(answers) {
  const ids = Object.keys(answers);
  return { answered: ids.length, correct: ids.filter((id) => BY_ID.get(id)?.answer === answers[id]).length, total: QUESTIONS.length };
}
