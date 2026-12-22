// What the page keeps in this browser, and how it is read back. Pure: the localStorage calls live
// in app.js, wrapped in try/catch. Stored data is untrusted and validated here.
import { CHALLENGE_IDS } from "./challenges.js?v=37965fda08";
import { QUESTIONS } from "./quiz.js?v=37965fda08";

export const NS = "sites.physics-playground";
export const KEYS = Object.freeze({
  lang: `${NS}.lang`,
  speed: `${NS}.speed`,
  arrows: `${NS}.arrows`,
  shortcuts: `${NS}.shortcuts`,
  progress: `${NS}.progress`,
  backup: `${NS}.progress.backup`,
});
export const MAX_STORED = 4000;
const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** "1" → true, "0" → false, anything else → fallback. */
export const parseFlag = (raw, fallback) => (raw === "1" ? true : raw === "0" ? false : fallback);
export const formatFlag = (value) => (value ? "1" : "0");
export const emptyProgress = () => ({ answers: {}, solved: [] });

/**
 * Reads the stored quiz answers and solved challenges: { status: "none" | "ok" | "corrupt",
 * progress }. Unknown ids and impossible answers are dropped; another shape is corrupt.
 */
export function parseProgress(raw) {
  if (raw === null || raw === undefined) return { status: "none", progress: emptyProgress() };
  if (typeof raw === "string" && raw.length <= MAX_STORED) {
    try {
      const value = JSON.parse(raw);
      if (isPlainObject(value) && value.v === 1 && isPlainObject(value.answers) && Array.isArray(value.solved)) {
        const answers = {};
        for (const q of QUESTIONS) {
          const choice = Object.hasOwn(value.answers, q.id) ? value.answers[q.id] : null;
          if (Number.isInteger(choice) && choice >= 0 && choice < q.en.options.length) answers[q.id] = choice;
        }
        return { status: "ok", progress: { answers, solved: CHALLENGE_IDS.filter((id) => value.solved.includes(id)) } };
      }
    } catch {
      // Not JSON: corrupt.
    }
  }
  return { status: "corrupt", progress: emptyProgress() };
}
export const formatProgress = ({ answers, solved }) => JSON.stringify({ v: 1, answers, solved });

export function score(answers) {
  const answered = QUESTIONS.filter((q) => Object.hasOwn(answers, q.id));
  return { answered: answered.length, correct: answered.filter((q) => answers[q.id] === q.answer).length, total: QUESTIONS.length };
}
