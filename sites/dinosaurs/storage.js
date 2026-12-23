// What the page keeps in this browser, and how it is read back. Pure: the localStorage calls live in
// app.js, wrapped in try/catch. Stored data is untrusted and validated here.
import { cleanState } from "./lineup.js?v=f4486934cb";
import { QUESTIONS } from "./quiz.js?v=f4486934cb";

export const NS = "sites.dinosaurs";
export const KEYS = Object.freeze({
  lang: `${NS}.lang`,
  lineup: `${NS}.lineup`,
  progress: `${NS}.progress`,
  lineupBackup: `${NS}.lineup.backup`,
  progressBackup: `${NS}.progress.backup`,
});
const MAX_STORED = 6000;
const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
function read(raw, ok) {
  if (raw === null || raw === undefined) return { status: "none", value: null };
  if (typeof raw === "string" && raw.length <= MAX_STORED) {
    try {
      const value = JSON.parse(raw);
      if (isPlainObject(value) && value.v === 1 && ok(value)) return { status: "ok", value };
    } catch {
      // Not JSON: corrupt.
    }
  }
  return { status: "corrupt", value: null };
}
/** { status: "none" | "ok" | "corrupt", state } */
export function parseLineup(raw) {
  const { status, value } = read(raw, (v) => Array.isArray(v.items));
  return { status, state: value && cleanState(value) };
}
export const formatLineup = (state) => JSON.stringify({ v: 1, ...state });

export const MAX_GUESS = 24; // eight rounds, three points each
export const MAX_ORDER = 20; // four rounds of five
export const emptyProgress = () => ({ answers: {}, guess: null, order: null });
export function parseProgress(raw) {
  const { status, value } = read(raw, (v) => isPlainObject(v.answers));
  const progress = emptyProgress();
  if (value) {
    for (const q of QUESTIONS) {
      const choice = Object.hasOwn(value.answers, q.id) ? value.answers[q.id] : null;
      if (Number.isInteger(choice) && choice >= 0 && choice < q.en.options.length) progress.answers[q.id] = choice;
    }
    for (const [key, max] of [["guess", MAX_GUESS], ["order", MAX_ORDER]]) if (Number.isInteger(value[key]) && value[key] >= 0 && value[key] <= max) progress[key] = value[key];
  }
  return { status, progress };
}
export const formatProgress = ({ answers, guess, order }) => JSON.stringify({ v: 1, answers, guess, order });
export function score(answers) {
  const answered = QUESTIONS.filter((q) => Object.hasOwn(answers, q.id));
  return { answered: answered.length, correct: answered.filter((q) => answers[q.id] === q.answer).length, total: QUESTIONS.length };
}
