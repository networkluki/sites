// What the page keeps in this browser and how it is read back. Pure: the localStorage calls
// themselves live in app.js, wrapped in try/catch. Stored data is untrusted and validated here.
import { CHECKLIST, MODULES, QUIZ } from "./modules.js?v=e2ef7af342";

export const NS = "sites.learn-machine-learning";
export const KEYS = Object.freeze({
  lang: `${NS}.lang`,
  progress: `${NS}.progress`,
  backup: `${NS}.progress.backup`,
});
export const MAX_STORED = 20000;

export function emptyProgress() {
  return { done: [], quiz: {}, checklist: [] };
}

const isPlain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** A stored quiz answer list for a module: one entry per question, null or an option index. */
function validAnswers(id, list) {
  const key = QUIZ[id];
  if (!key || !Array.isArray(list) || list.length !== key.length) return false;
  return list.every((v, i) => v === null || (Number.isInteger(v) && v >= 0 && v < key[i][1]));
}

/**
 * Reads stored progress: { status: "none" | "ok" | "corrupt", progress }. Anything that is not
 * exactly the expected shape is "corrupt" (the caller backs the raw text up once and starts
 * empty); unknown module ids inside a valid shape are dropped quietly.
 */
export function parseProgress(raw) {
  if (raw === null || raw === undefined) return { status: "none", progress: emptyProgress() };
  if (typeof raw !== "string" || raw.length > MAX_STORED) return { status: "corrupt", progress: emptyProgress() };
  try {
    const value = JSON.parse(raw);
    if (isPlain(value) && value.v === 1 && Array.isArray(value.done) && isPlain(value.quiz) && Array.isArray(value.checklist)) {
      if (value.done.every((x) => typeof x === "string") && value.checklist.every((x) => typeof x === "string")) {
        const quiz = {};
        for (const id of MODULES) {
          if (!Object.hasOwn(value.quiz, id)) continue;
          if (!validAnswers(id, value.quiz[id])) return { status: "corrupt", progress: emptyProgress() };
          quiz[id] = [...value.quiz[id]];
        }
        return {
          status: "ok",
          progress: {
            done: MODULES.filter((id) => value.done.includes(id)),
            quiz,
            checklist: CHECKLIST.filter((id) => value.checklist.includes(id)),
          },
        };
      }
    }
  } catch {
    // Not JSON: reported as corrupt below.
  }
  return { status: "corrupt", progress: emptyProgress() };
}

export function serialiseProgress(progress) {
  const quiz = {};
  for (const id of MODULES) if (validAnswers(id, progress.quiz?.[id])) quiz[id] = [...progress.quiz[id]];
  return JSON.stringify({
    v: 1,
    done: MODULES.filter((id) => progress.done?.includes(id)),
    quiz,
    checklist: CHECKLIST.filter((id) => progress.checklist?.includes(id)),
  });
}

/** Number of quiz questions answered correctly in a module: { right, answered, total }. */
export function quizScore(progress, id) {
  const key = QUIZ[id] ?? [];
  const answers = progress.quiz?.[id] ?? [];
  let right = 0;
  let answered = 0;
  key.forEach(([correct], i) => {
    if (answers[i] === null || answers[i] === undefined) return;
    answered += 1;
    if (answers[i] === correct) right += 1;
  });
  return { right, answered, total: key.length };
}

/** Totals for the progress view. */
export function summarise(progress) {
  let right = 0;
  let total = 0;
  for (const id of MODULES) {
    const score = quizScore(progress, id);
    right += score.right;
    total += score.total;
  }
  return { done: progress.done.length, modules: MODULES.length, right, total, checklist: progress.checklist.length, checklistTotal: CHECKLIST.length };
}
