// What the page keeps in this browser, and how it is read back. Pure: the localStorage calls live
// in app.js, wrapped in try/catch. Stored data is untrusted and validated here.
import { QUIZ } from "./quiz.js?v=57f6e233dd";
import { ROUNDS_MAX } from "./game.js?v=57f6e233dd";

export const NS = "sites.life-on-earth";
export const KEYS = Object.freeze({ lang: `${NS}.lang`, progress: `${NS}.progress`, backup: `${NS}.progress.backup` });
export const MAX_STORED = 4000;
export const emptyProgress = () => ({ answers: {}, solved: 0 });
const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/**
 * Reads the saved quiz answers and the number of solved rounds: { status: "none" | "ok" |
 * "corrupt", progress }. Unknown ids and impossible answers are dropped; another shape is corrupt.
 */
export function parseProgress(raw) {
  if (raw === null || raw === undefined) return { status: "none", progress: emptyProgress() };
  if (typeof raw === "string" && raw.length <= MAX_STORED) {
    try {
      const value = JSON.parse(raw);
      if (isPlainObject(value) && value.v === 1 && isPlainObject(value.answers) && Number.isInteger(value.solved) && value.solved >= 0) {
        const answers = {};
        for (const q of QUIZ) {
          const choice = Object.hasOwn(value.answers, q.id) ? value.answers[q.id] : null;
          if (Number.isInteger(choice) && choice >= 0 && choice < q.en.options.length) answers[q.id] = choice;
        }
        return { status: "ok", progress: { answers, solved: Math.min(value.solved, ROUNDS_MAX) } };
      }
    } catch {
      // Not JSON: corrupt.
    }
  }
  return { status: "corrupt", progress: emptyProgress() };
}
export const formatProgress = ({ answers, solved }) => JSON.stringify({ v: 1, answers, solved });
