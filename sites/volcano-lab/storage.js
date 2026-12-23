// What the page keeps in this browser, and how it is read back. Pure: the localStorage calls live
// in app.js, wrapped in try/catch. Stored data is untrusted and validated here.
import { RESULTS } from "./monitor.js?v=6739e8b288";
import { QUESTIONS } from "./quiz.js?v=6739e8b288";

export const NS = "sites.volcano-lab";
export const KEYS = Object.freeze({
  lang: `${NS}.lang`,
  speed: `${NS}.speed`,
  labels: `${NS}.labels`,
  shortcuts: `${NS}.shortcuts`,
  progress: `${NS}.progress`,
  backup: `${NS}.progress.backup`,
});
const MAX_STORED = 4000;
const MAX_COUNT = 1e6;
const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** "1" → true, "0" → false, anything else → fallback. */
export const parseFlag = (raw, fallback) => (raw === "1" ? true : raw === "0" ? false : fallback);
export const formatFlag = (value) => (value ? "1" : "0");
export const emptyTally = () => Object.fromEntries(RESULTS.map((id) => [id, 0]));
export const emptyProgress = () => ({ answers: {}, tally: emptyTally() });

/**
 * Reads the stored quiz answers and game results: { status: "none" | "ok" | "corrupt", progress }.
 * Unknown ids and impossible values are dropped; another shape is corrupt.
 */
export function parseProgress(raw) {
  if (raw === null || raw === undefined) return { status: "none", progress: emptyProgress() };
  if (typeof raw === "string" && raw.length <= MAX_STORED) {
    try {
      const value = JSON.parse(raw);
      if (isPlainObject(value) && value.v === 1 && isPlainObject(value.answers) && isPlainObject(value.tally)) {
        const progress = emptyProgress();
        for (const q of QUESTIONS) {
          const choice = Object.hasOwn(value.answers, q.id) ? value.answers[q.id] : null;
          if (Number.isInteger(choice) && choice >= 0 && choice < q.en.options.length) progress.answers[q.id] = choice;
        }
        for (const id of RESULTS) {
          const n = Object.hasOwn(value.tally, id) ? value.tally[id] : 0;
          if (Number.isInteger(n) && n >= 0 && n <= MAX_COUNT) progress.tally[id] = n;
        }
        return { status: "ok", progress };
      }
    } catch {
      // Not JSON: corrupt.
    }
  }
  return { status: "corrupt", progress: emptyProgress() };
}
export const formatProgress = ({ answers, tally }) => JSON.stringify({ v: 1, answers, tally });

export function score(answers) {
  const answered = QUESTIONS.filter((q) => Object.hasOwn(answers, q.id));
  return { answered: answered.length, correct: answered.filter((q) => answers[q.id] === q.answer).length, total: QUESTIONS.length };
}
