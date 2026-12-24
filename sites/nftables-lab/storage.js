// What the page keeps in this browser, and how it is read back. Pure: the localStorage calls live in
// app.js, wrapped in try/catch. The reader's own text is kept only while a box is ticked. Stored data is
// untrusted and checked here.
import { MAX_INPUT } from "./lexer.js?v=7b76a23bcf";
import { isExample } from "./examples.js?v=7b76a23bcf";
import { MISSION_IDS } from "./missions.js?v=7b76a23bcf";
import { describePacket, makePacket } from "./packet.js?v=7b76a23bcf";
import { QUESTIONS } from "./quiz.js?v=7b76a23bcf";
import { MAX_TESTS, readTest } from "./suite.js?v=7b76a23bcf";

export const NS = "sites.nftables-lab";
export const KEYS = Object.freeze({
  lang: `${NS}.lang`,
  progress: `${NS}.progress`,
  progressBackup: `${NS}.progress.backup`,
  own: `${NS}.own`, // rules, tests and settings, only with the reader's permission
  ownBackup: `${NS}.own.backup`,
});
const MAX_PROGRESS = 4000;
const MAX_OWN = 2 * MAX_INPUT + 100_000;
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const json = (raw, max) => {
  if (typeof raw !== "string" || raw.length > max) return null;
  try {
    const value = JSON.parse(raw);
    return isObject(value) && value.v === 1 ? value : null;
  } catch {
    return null;
  }
};

export const emptyProgress = () => ({ answers: {}, solved: [] });
/** { status: "none" | "ok" | "corrupt", progress }: unknown ids and impossible answers are dropped. */
export function parseProgress(raw) {
  if (raw === null || raw === undefined) return { status: "none", progress: emptyProgress() };
  const value = json(raw, MAX_PROGRESS);
  if (!value || !isObject(value.answers) || !Array.isArray(value.solved)) return { status: "corrupt", progress: emptyProgress() };
  const answers = {};
  for (const q of QUESTIONS) {
    const choice = Object.hasOwn(value.answers, q.id) ? value.answers[q.id] : null;
    if (Number.isInteger(choice) && choice >= 0 && choice < q.en.options.length) answers[q.id] = choice;
  }
  return { status: "ok", progress: { answers, solved: MISSION_IDS.filter((id) => value.solved.includes(id)) } };
}
export const formatProgress = ({ answers, solved }) => JSON.stringify({ v: 1, answers, solved });

/** The interface, address and port for the review: each is checked by itself. */
export function readSettings(value) {
  const v = isObject(value) ? value : {};
  const text = (s, max) => (typeof s === "string" && s.length <= max ? s : "");
  const port = Number(v.port);
  return { iif: text(v.iif, 15), admin: text(v.admin, 45), port: Number.isInteger(port) && port >= 1 && port <= 65535 ? port : 22 };
}
/** { status, own: { text, old, origin, tests, settings, packet } }. */
export function parseOwn(raw) {
  if (raw === null || raw === undefined) return { status: "none", own: null };
  const value = json(raw, MAX_OWN);
  if (!value || typeof value.text !== "string" || value.text.length > MAX_INPUT || !Array.isArray(value.tests)) return { status: "corrupt", own: null };
  return {
    status: "ok",
    own: {
      text: value.text,
      old: typeof value.old === "string" && value.old.length <= MAX_INPUT ? value.old : "",
      origin: isExample(value.origin) ? value.origin : null,
      tests: value.tests.slice(0, MAX_TESTS).map(readTest).filter(Boolean),
      settings: readSettings(value.settings),
      packet: makePacket(value.packet).packet,
    },
  };
}
export const formatOwn = ({ text, old, origin, tests, settings, packet }) =>
  JSON.stringify({ v: 1, text, old, origin, settings, packet: packet ? describePacket(packet) : null, tests: tests.map((t) => ({ name: t.name, want: t.want, packet: describePacket(t.packet) })) });

export function score(answers) {
  const answered = QUESTIONS.filter((q) => Object.hasOwn(answers, q.id));
  return { answered: answered.length, correct: answered.filter((q) => answers[q.id] === q.answer).length, total: QUESTIONS.length };
}
