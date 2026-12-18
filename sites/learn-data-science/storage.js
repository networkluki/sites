// What the page keeps in this browser, and how it is read back. Pure: the localStorage calls live
// in app.js, wrapped in try/catch. Stored data is untrusted and validated here.
import { MODULE_IDS, QUESTIONS, ROADMAP_IDS } from "./modules.js?v=ccb688fcc4";

export const NS = "sites.learn-data-science";
export const KEYS = Object.freeze({
  lang: `${NS}.lang`,
  progress: `${NS}.progress`,
  backup: `${NS}.progress.backup`,
});
export const MAX_STORED = 20_000;

export const emptyProgress = () => ({ done: [], quiz: {}, roadmap: [] });

const isPlainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const QUESTION_BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]));

/**
 * Reads stored progress: { status: "none" | "ok" | "corrupt", progress }. Unknown module, question
 * and roadmap ids (for example from an older version of the page) are dropped quietly, and so are
 * answers outside a question's options; anything that is not the expected shape is "corrupt".
 */
export function parseProgress(raw) {
  if (raw === null || raw === undefined) return { status: "none", progress: emptyProgress() };
  if (typeof raw !== "string" || raw.length > MAX_STORED) return { status: "corrupt", progress: emptyProgress() };
  try {
    const value = JSON.parse(raw);
    if (isPlainObject(value) && value.v === 1 && Array.isArray(value.done) && Array.isArray(value.roadmap) && isPlainObject(value.quiz)) {
      const progress = emptyProgress();
      progress.done = MODULE_IDS.filter((id) => value.done.includes(id));
      progress.roadmap = ROADMAP_IDS.filter((id) => value.roadmap.includes(id));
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
  return JSON.stringify({ v: 1, ...parseProgress(JSON.stringify({ v: 1, ...progress })).progress });
}

/** Counts for the progress view. */
export function summarise(progress) {
  const answered = QUESTIONS.filter((q) => Object.hasOwn(progress.quiz, q.id));
  return {
    modulesDone: progress.done.length,
    modulesTotal: MODULE_IDS.length,
    answered: answered.length,
    correct: answered.filter((q) => progress.quiz[q.id] === q.answer).length,
    questions: QUESTIONS.length,
    roadmapDone: progress.roadmap.length,
    roadmapTotal: ROADMAP_IDS.length,
  };
}

/** The same counts for one module. */
export function summariseModule(progress, moduleId) {
  const questions = QUESTIONS.filter((q) => q.module === moduleId);
  const answered = questions.filter((q) => Object.hasOwn(progress.quiz, q.id));
  return {
    done: progress.done.includes(moduleId),
    questions: questions.length,
    answered: answered.length,
    correct: answered.filter((q) => progress.quiz[q.id] === q.answer).length,
  };
}

export function toggle(list, id, on) {
  const without = list.filter((x) => x !== id);
  return on ? [...without, id] : without;
}
