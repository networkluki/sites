// What the page keeps in this browser, and how it is read back. Pure: the calls to the browser's
// storage live in app.js, wrapped in try/catch. Stored data is untrusted and validated here.
import { CONTENT_EN } from "./content-en.js?v=4fe26551bd";
import { SECTION_IDS } from "./sections.js?v=4fe26551bd";

export const NS = "sites.black-holes";
export const KEYS = Object.freeze({
  uiLang: `${NS}.lang`,
  progress: `${NS}.progress`,
  backup: (stamp) => `${NS}.progress.backup-${stamp}`,
});
export const MAX_RAW = 20_000;

/** How many answer options question `index` of a section has, or 0 if there is no such question. */
export function optionCount(sectionId, index) {
  const quiz = Object.hasOwn(CONTENT_EN, sectionId) ? CONTENT_EN[sectionId].quiz : [];
  return Number.isInteger(index) && index >= 0 && index < quiz.length ? quiz[index].a.length : 0;
}

export const QUIZ_TOTAL = SECTION_IDS.reduce((sum, id) => sum + CONTENT_EN[id].quiz.length, 0);

export function emptyProgress() {
  return { quiz: {} };
}

const isPlainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/**
 * Reads stored progress: { status: "none" | "ok" | "corrupt", progress }. Answers to questions
 * that no longer exist are dropped quietly; anything that is not the expected shape is "corrupt".
 */
export function parseProgress(raw) {
  if (raw === null || raw === undefined) return { status: "none", progress: emptyProgress() };
  try {
    const value = typeof raw === "string" && raw.length <= MAX_RAW ? JSON.parse(raw) : null;
    if (isPlainObject(value) && value.v === 1 && isPlainObject(value.quiz)) {
      const progress = emptyProgress();
      for (const [key, choice] of Object.entries(value.quiz)) {
        const [sectionId, indexText, extra] = key.split(".");
        const index = /^[0-9]$/.test(indexText ?? "") ? Number(indexText) : -1;
        const options = extra === undefined && SECTION_IDS.includes(sectionId) ? optionCount(sectionId, index) : 0;
        if (options > 0 && Number.isInteger(choice) && choice >= 0 && choice < options) progress.quiz[`${sectionId}.${index}`] = choice;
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

/** A new progress object with the answer to one quiz question recorded. */
export function setAnswer(progress, sectionId, index, choice) {
  const options = SECTION_IDS.includes(sectionId) ? optionCount(sectionId, index) : 0;
  if (!Number.isInteger(choice) || choice < 0 || choice >= options) return progress;
  return { ...progress, quiz: { ...progress.quiz, [`${sectionId}.${index}`]: choice } };
}

/** Answered and correct counts for one section's quiz. */
export function quizScore(progress, sectionId) {
  const quiz = CONTENT_EN[sectionId]?.quiz ?? [];
  let answered = 0;
  let correct = 0;
  quiz.forEach((question, index) => {
    const choice = progress.quiz[`${sectionId}.${index}`];
    if (choice === undefined) return;
    answered += 1;
    if (choice === question.correct) correct += 1;
  });
  return { total: quiz.length, answered, correct };
}

/** A section counts as done when every question in it has been answered. */
export function isDone(progress, sectionId) {
  const score = quizScore(progress, sectionId);
  return score.total > 0 && score.answered === score.total;
}

/** Totals for the progress view. */
export function summary(progress) {
  let correct = 0;
  let answered = 0;
  let done = 0;
  for (const id of SECTION_IDS) {
    const score = quizScore(progress, id);
    correct += score.correct;
    answered += score.answered;
    if (isDone(progress, id)) done += 1;
  }
  return { sectionsDone: done, sections: SECTION_IDS.length, quizCorrect: correct, quizAnswered: answered, quizTotal: QUIZ_TOTAL };
}
