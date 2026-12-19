// What the page keeps in this browser, and how it is read back. Pure: the localStorage calls live
// in app.js, wrapped in try/catch. Stored data is untrusted and validated here.
import { QUESTIONS, SECTION_IDS } from "./story.js?v=e6bed3822c";

export const NS = "sites.big-bang";
export const KEYS = Object.freeze({
  lang: `${NS}.lang`,
  quiz: `${NS}.quiz`,
  backup: `${NS}.quiz.backup`,
});
export const MAX_STORED = 5000;

export const emptyProgress = () => ({ quiz: {} });

const isPlainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const QUESTION_BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]));

/**
 * Reads stored quiz answers: { status: "none" | "ok" | "corrupt", progress }. Unknown question ids
 * (for example from an older version of the page) and answers outside a question's options are
 * dropped quietly; anything that is not the expected shape is "corrupt".
 */
export function parseProgress(raw) {
  if (raw === null || raw === undefined) return { status: "none", progress: emptyProgress() };
  if (typeof raw !== "string" || raw.length > MAX_STORED) return { status: "corrupt", progress: emptyProgress() };
  try {
    const value = JSON.parse(raw);
    if (isPlainObject(value) && value.v === 1 && isPlainObject(value.quiz)) {
      const progress = emptyProgress();
      for (const [id, choice] of Object.entries(value.quiz)) {
        const question = QUESTION_BY_ID.get(id);
        if (question && Number.isInteger(choice) && choice >= 0 && choice < question.options) progress.quiz[id] = choice;
      }
      return { status: "ok", progress };
    }
  } catch {
    // Not JSON: reported as corrupt below.
  }
  return { status: "corrupt", progress: emptyProgress() };
}

export function serialiseProgress(progress) {
  return JSON.stringify({ v: 1, ...parseProgress(JSON.stringify({ v: 1, quiz: progress?.quiz ?? {} })).progress });
}

/** Counts for the progress view: overall and per section. */
export function summarise(progress) {
  const count = (questions) => {
    const answered = questions.filter((q) => Object.hasOwn(progress.quiz, q.id));
    return { questions: questions.length, answered: answered.length, correct: answered.filter((q) => progress.quiz[q.id] === q.answer).length };
  };
  return { ...count(QUESTIONS), sections: SECTION_IDS.map((id) => ({ id, ...count(QUESTIONS.filter((q) => q.section === id)) })) };
}
