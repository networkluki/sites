// What the page keeps in this browser and how it is read back. Stored data is checked here before it is used.
import { MISSION_IDS, QUESTIONS } from './learn.js?v=e5c169374e';
import { MAX_TEXT } from './parse.js?v=e5c169374e';

export const NS = 'sites.systemd-lab';
export const KEYS = { lang: `${NS}.lang`, version: `${NS}.version`, progress: `${NS}.progress`, backup: `${NS}.progress.backup`, keep: `${NS}.keep`, text: `${NS}.text`, old: `${NS}.text.old`, open: `${NS}.text.open` };
const MAX_STORED = 4000;
const plain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
export const emptyProgress = () => ({ answers: {}, solved: [] });

/** { status: "none" | "ok" | "corrupt", progress }. Unknown ids and impossible answers are dropped. */
export function parseProgress(raw) {
  if (raw === null || raw === undefined) return { status: 'none', progress: emptyProgress() };
  if (typeof raw === 'string' && raw.length <= MAX_STORED) {
    try {
      const value = JSON.parse(raw);
      if (plain(value) && value.v === 1 && plain(value.answers) && Array.isArray(value.solved)) {
        const answers = {};
        for (const { id, en } of QUESTIONS) {
          const choice = Object.hasOwn(value.answers, id) ? value.answers[id] : null;
          if (Number.isInteger(choice) && choice >= 0 && choice < en.options.length) answers[id] = choice;
        }
        return { status: 'ok', progress: { answers, solved: MISSION_IDS.filter((id) => value.solved.includes(id)) } };
      }
    } catch { /* not JSON: corrupt */ }
  }
  return { status: 'corrupt', progress: emptyProgress() };
}
export const formatProgress = ({ answers, solved }) => JSON.stringify({ v: 1, answers, solved });
export const parseText = (raw) => (typeof raw === 'string' && raw.length <= MAX_TEXT ? raw : '');

/** How many earlier texts of the reader the page keeps. */
export const MAX_OLD = 5;
/** The earlier texts, the latest last. What is not a list of texts gives an empty list. */
export function parseOld(raw) {
  if (typeof raw !== 'string' || raw.length > MAX_OLD * (MAX_TEXT + 10) * 2) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.filter((text) => parseText(text).trim() !== '').slice(-MAX_OLD) : [];
  } catch { return []; }
}
/**
 * Adds a text to the earlier ones. The same text is only kept once, and the oldest goes when there are too many. `latest`: it was
 * in the box until an example or a link took its place, so it is still the one to show the next time.
 */
export const addOld = (list, text, latest = false) => (text.trim() === '' ? list : [...list.filter((item) => item.text !== text), { text, stored: true, latest }].slice(-MAX_OLD));

/**
 * Two tabs can be open at once and remember in the same place. `theirs`: all texts that are stored now. `seen`: those this tab
 * left there. A text that is new comes from another tab and is taken in among the earlier ones. One that is gone was emptied or
 * changed there, so this tab does not store it again. `own`: the text in the box of this tab.
 */
export function mergeOld(list, theirs, seen, own) {
  const gone = (text) => seen.includes(text) && !theirs.includes(text);
  const kept = list.filter(({ text, other }) => !(other && gone(text))).map((item) => (gone(item.text) ? { ...item, stored: false } : item));
  const added = theirs.filter((text) => text.trim() !== '' && text !== own && !seen.includes(text) && !list.some((item) => item.text === text)).map((text) => ({ text, stored: true, other: true }));
  // the latest text of this tab stays last: it is the one to show the next time
  const last = kept.at(-1)?.latest ? kept.slice(-1) : [];
  return [...kept.slice(0, kept.length - last.length), ...added, ...last].slice(-MAX_OLD);
}

export function score(answers) {
  const answered = QUESTIONS.filter(({ id }) => Object.hasOwn(answers, id));
  return { answered: answered.length, correct: answered.filter(({ id, answer }) => answers[id] === answer).length, total: QUESTIONS.length };
}

/** localStorage, or plain memory when the browser blocks it. Only strings go in and out. */
export function openStore(find = () => window.localStorage) {
  const memory = new Map();
  let real = null;
  try {
    real = find();
    real.setItem(`${NS}.test`, '1');
    real.removeItem(`${NS}.test`);
  } catch { real = null; }
  const attempt = (work, instead) => { try { return real ? work(real) : instead(); } catch { return instead(); } };
  return {
    get: (key) => attempt((store) => store.getItem(key), () => memory.get(key) ?? null),
    set: (key, value) => { memory.set(key, value); return attempt((store) => { store.setItem(key, value); return true; }, () => false); },
    remove: (key) => { memory.delete(key); attempt((store) => store.removeItem(key), () => null); },
  };
}
