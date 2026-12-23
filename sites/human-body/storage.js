// What the page keeps in this browser, and how it is read back. Pure: the localStorage calls live
// in app.js, wrapped in try/catch. Stored data is untrusted and validated here.
import { FORMULAS, readNumber } from "./numbers.js?v=6dd9f9a108";
import { QUESTIONS } from "./quiz.js?v=6dd9f9a108";

export const NS = "sites.human-body";
export const KEYS = Object.freeze({
  lang: `${NS}.lang`,
  speed: `${NS}.speed`,
  shortcuts: `${NS}.shortcuts`,
  progress: `${NS}.progress`,
  backup: `${NS}.progress.backup`,
  numbers: `${NS}.numbers`, // only when the box "Remember my numbers" is ticked
});
export const MAX_STORED = 4000;
const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** "1" → true, "0" → false, anything else → fallback. */
export const parseFlag = (raw, fallback) => (raw === "1" ? true : raw === "0" ? false : fallback);
export const formatFlag = (value) => (value ? "1" : "0");

function readObject(raw) {
  if (typeof raw !== "string" || raw.length > MAX_STORED) return null;
  try {
    const value = JSON.parse(raw);
    return isPlainObject(value) && value.v === 1 ? value : null;
  } catch {
    return null;
  }
}
/**
 * Reads the stored quiz answers: { status: "none" | "ok" | "corrupt", answers }. Unknown questions and
 * impossible answers are dropped; another shape is corrupt.
 */
export function parseProgress(raw) {
  if (raw === null || raw === undefined) return { status: "none", answers: {} };
  const value = readObject(raw);
  if (!value || !isPlainObject(value.answers)) return { status: "corrupt", answers: {} };
  const answers = {};
  for (const q of QUESTIONS) {
    const choice = Object.hasOwn(value.answers, q.id) ? value.answers[q.id] : null;
    if (Number.isInteger(choice) && choice >= 0 && choice < q.en.options.length) answers[q.id] = choice;
  }
  return { status: "ok", answers };
}
export const formatProgress = (answers) => JSON.stringify({ v: 1, answers });

/** The remembered numbers as texts for the form, or null. Anything the calculator would refuse becomes "". */
export function parseNumbers(raw) {
  const value = readObject(raw);
  if (!value) return null;
  const text = (field) => {
    const stored = typeof value[field] === "string" ? value[field].slice(0, 9) : "";
    return readNumber(stored, field).error ? "" : stored;
  };
  return { age: text("age"), height: text("height"), weight: text("weight"), formula: FORMULAS.includes(value.formula) ? value.formula : "both" };
}
export const formatNumbers = ({ age, height, weight, formula }) => JSON.stringify({ v: 1, age, height, weight, formula });

export function score(answers) {
  const answered = QUESTIONS.filter((q) => Object.hasOwn(answers, q.id));
  return { answered: answered.length, correct: answered.filter((q) => answers[q.id] === q.answer).length, total: QUESTIONS.length };
}
