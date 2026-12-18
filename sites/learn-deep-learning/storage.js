// What the page keeps in this browser, and how it is read back. Pure: the calls to the browser's
// storage live in app.js, wrapped in try/catch. Stored data is untrusted and validated here.
import { CONTENT_EN } from "./content-en.js?v=3b202b7b35";
import { MODULE_IDS, ROADMAP_IDS } from "./modules.js?v=3b202b7b35";

export const NS = "sites.learn-deep-learning";
export const KEYS = Object.freeze({
  uiLang: `${NS}.lang`,
  progress: `${NS}.progress`,
  backup: (stamp) => `${NS}.progress.backup-${stamp}`,
});
const MAX_RAW = 20_000;

/** How many answer options question `index` of a module has, or 0 if there is no such question. */
export function optionCount(moduleId, index) {
  const quiz = Object.hasOwn(CONTENT_EN, moduleId) ? CONTENT_EN[moduleId].quiz : [];
  return Number.isInteger(index) && index >= 0 && index < quiz.length ? quiz[index].a.length : 0;
}

export const QUIZ_TOTAL = MODULE_IDS.reduce((sum, id) => sum + CONTENT_EN[id].quiz.length, 0);

export function emptyProgress() {
  return { done: [], quiz: {}, roadmap: [] };
}

const isPlainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/**
 * Reads stored progress: { status: "none" | "ok" | "corrupt", progress }. Ids that no longer
 * exist are dropped quietly; anything that is not the expected shape is "corrupt".
 */
export function parseProgress(raw) {
  if (raw === null || raw === undefined) return { status: "none", progress: emptyProgress() };
  try {
    const value = typeof raw === "string" && raw.length <= MAX_RAW ? JSON.parse(raw) : null;
    if (isPlainObject(value) && value.v === 1 && Array.isArray(value.done) && Array.isArray(value.roadmap) && isPlainObject(value.quiz)) {
      const progress = emptyProgress();
      progress.done = MODULE_IDS.filter((id) => value.done.includes(id));
      progress.roadmap = ROADMAP_IDS.filter((id) => value.roadmap.includes(id));
      for (const [key, choice] of Object.entries(value.quiz)) {
        const [moduleId, indexText, extra] = key.split(".");
        const index = /^[0-9]$/.test(indexText ?? "") ? Number(indexText) : -1;
        const options = extra === undefined ? optionCount(moduleId, index) : 0;
        if (options > 0 && Number.isInteger(choice) && choice >= 0 && choice < options) progress.quiz[`${moduleId}.${index}`] = choice;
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

/** A new progress object with one module marked done or not done. */
export function setDone(progress, moduleId, done) {
  if (!MODULE_IDS.includes(moduleId)) return progress;
  const set = new Set(progress.done);
  if (done) set.add(moduleId);
  else set.delete(moduleId);
  return { ...progress, done: MODULE_IDS.filter((id) => set.has(id)) };
}

/** A new progress object with the answer to one quiz question recorded. */
export function setAnswer(progress, moduleId, index, choice) {
  const options = optionCount(moduleId, index);
  if (!Number.isInteger(choice) || choice < 0 || choice >= options) return progress;
  return { ...progress, quiz: { ...progress.quiz, [`${moduleId}.${index}`]: choice } };
}

export function setRoadmap(progress, id, checked) {
  if (!ROADMAP_IDS.includes(id)) return progress;
  const set = new Set(progress.roadmap);
  if (checked) set.add(id);
  else set.delete(id);
  return { ...progress, roadmap: ROADMAP_IDS.filter((x) => set.has(x)) };
}

/** Answered and correct counts for one module's quiz. */
export function quizScore(progress, moduleId) {
  const quiz = CONTENT_EN[moduleId]?.quiz ?? [];
  let answered = 0;
  let correct = 0;
  quiz.forEach((question, index) => {
    const choice = progress.quiz[`${moduleId}.${index}`];
    if (choice === undefined) return;
    answered += 1;
    if (choice === question.correct) correct += 1;
  });
  return { total: quiz.length, answered, correct };
}

/** Totals for the progress view. */
export function summary(progress) {
  let correct = 0;
  for (const id of MODULE_IDS) correct += quizScore(progress, id).correct;
  return { modulesDone: progress.done.length, modules: MODULE_IDS.length, quizCorrect: correct, quizTotal: QUIZ_TOTAL, roadmapDone: progress.roadmap.length, roadmap: ROADMAP_IDS.length };
}
