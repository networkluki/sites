// Quiz built only from facts shown on the page. Question texts and options are in i18n.js
// (quiz.<id>); here is the structure: which fact each question rests on and the right option.

export const QUIZ = [
  { id: "users", fact: "users", answer: 2 },
  { id: "ipv4", fact: "ipv4", answer: 1 },
  { id: "kibi", fact: "iecKibi", answer: 3 },
  { id: "datasphere", fact: "datasphere", answer: 0 },
  { id: "cables", fact: "cables", answer: 1 },
  { id: "pue", fact: "pueAverage", answer: 3 },
  { id: "roots", fact: "rootIdentities", answer: 1 },
  { id: "fibre", fact: "fibreIndex", answer: 2 },
  { id: "ipv4date", fact: "ipv4Exhausted", answer: 0 },
  { id: "dcshare", fact: "dcShare", answer: 1 },
  { id: "decix", fact: "decix2025", answer: 3 },
  { id: "quetta", fact: "siQuetta", answer: 2 },
];
export const OPTIONS_PER_QUESTION = 4;

/** Counts correct answers. `answers` maps question id → chosen option index. */
export function score(answers) {
  let correct = 0;
  for (const q of QUIZ) if (answers[q.id] === q.answer) correct += 1;
  return { correct, total: QUIZ.length };
}
