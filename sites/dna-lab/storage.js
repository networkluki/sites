// What the page keeps in this browser, and how it is read back. Pure: the localStorage calls live in
// app.js, wrapped in try/catch. Stored data is untrusted and checked here.
import { isSequence } from "./gene.js?v=a922cbabc8";
import { MISSION_IDS } from "./missions.js?v=a922cbabc8";
import { QUESTIONS } from "./quiz.js?v=a922cbabc8";

export const NS = "sites.dna-lab";
export const KEYS = Object.freeze({
  lang: `${NS}.lang`, speed: `${NS}.speed`, shortcuts: `${NS}.shortcuts`,
  progress: `${NS}.progress`, progressBackup: `${NS}.progress.backup`,
  own: `${NS}.sequences`, ownBackup: `${NS}.sequences.backup`,
});
export const MAX_STORED = 12000;
export const MAX_OWN = 8; // sequences of the reader's own; the ninth is not stored, and the page says so
const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
function parse(raw) {
  if (typeof raw !== "string" || raw.length > MAX_STORED) return null;
  try {
    const value = JSON.parse(raw);
    return isPlainObject(value) && value.v === 1 ? value : null;
  } catch {
    return null;
  }
}
/** "1" → true, "0" → false, anything else → fallback. */
export const parseFlag = (raw, fallback) => (raw === "1" ? true : raw === "0" ? false : fallback);
export const formatFlag = (value) => (value ? "1" : "0");
export const emptyProgress = () => ({ answers: {}, solved: [] });

/** The stored answers and missions: { status: "none" | "ok" | "corrupt", progress }. Unknown ids are dropped. */
export function parseProgress(raw) {
  if (raw === null || raw === undefined) return { status: "none", progress: emptyProgress() };
  const value = parse(raw);
  if (!value || !isPlainObject(value.answers) || !Array.isArray(value.solved)) return { status: "corrupt", progress: emptyProgress() };
  const answers = {};
  for (const q of QUESTIONS) {
    const choice = Object.hasOwn(value.answers, q.id) ? value.answers[q.id] : null;
    if (Number.isInteger(choice) && choice >= 0 && choice < q.en.options.length) answers[q.id] = choice;
  }
  return { status: "ok", progress: { answers, solved: MISSION_IDS.filter((id) => value.solved.includes(id)) } };
}
export const formatProgress = ({ answers, solved }) => JSON.stringify({ v: 1, answers, solved });

/** The reader's own sequences: { status, list: [{ id, seq }] }. One bad entry makes the whole corrupt, so that it is backed up. */
export function parseOwn(raw) {
  if (raw === null || raw === undefined) return { status: "none", list: [] };
  const value = parse(raw);
  const good = (e) => isPlainObject(e) && typeof e.id === "string" && /^[a-z0-9]{1,12}$/.test(e.id) && isSequence(e.seq);
  if (!value || !Array.isArray(value.list)) return { status: "corrupt", list: [] };
  const list = [];
  for (const e of value.list.slice(0, MAX_OWN)) if (good(e) && !list.some((x) => x.id === e.id)) list.push({ id: e.id, seq: e.seq });
  return { status: list.length === value.list.length ? "ok" : "corrupt", list };
}
export const formatOwn = (list) => JSON.stringify({ v: 1, list });
/** The list with one sequence added or changed, or null when it is full. Nothing else is ever pushed out. */
export function putOwn(list, id, seq) {
  if (list.some((e) => e.id === id)) return list.map((e) => (e.id === id ? { id, seq } : e));
  return list.length >= MAX_OWN ? null : [...list, { id, seq }];
}

export function score(answers) {
  const answered = QUESTIONS.filter((q) => Object.hasOwn(answers, q.id));
  return { answered: answered.length, correct: answered.filter((q) => answers[q.id] === q.answer).length, total: QUESTIONS.length };
}
