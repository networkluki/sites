// Silver by weight: a pair of scales, a task and a heap of coins and cut silver. Pure and seeded.
// Weights: a legal dirham was 2.97 g; a mark is reckoned here as 210 g = 8 öre = 24 örtugar. Real
// weights from different towns differ by several per cent, so the scales accept a small error.
import { makeRandom } from "./prng.js?v=655997b2db";

export const DIRHAM = 2.97;
export const MARK = 210;
export const ORE = MARK / 8;
export const ORTUG = MARK / 24;
export const TOLERANCE = 0.03; // share of the weight
export const MAX_PIECES = 24;
export const MIN_CUT = 1; // g: smaller pieces are not cut again
/** The tasks: a weight in öre or örtugar. ox: the price the Forsa ring is often read to give (see claims). */
export const TASKS = Object.freeze([
  { id: "ortug", grams: ORTUG },
  { id: "ore", grams: ORE },
  { id: "ox", grams: 2 * ORE },
  { id: "half", grams: MARK / 2 },
]);
export const TASK_IDS = Object.freeze(TASKS.map((t) => t.id));
export const taskOf = (id) => TASKS.find((t) => t.id === id) ?? TASKS[0];
const tenth = (g) => Math.round(g * 10) / 10;

/** The heap for a task: [{ id, kind, grams }]. kind: dirham, half (a cut coin), ring, rod, brooch. */
export function heap(taskId, seed) {
  const random = makeRandom(seed);
  const need = taskOf(taskId).grams;
  const pieces = [];
  const add = (kind, grams) => pieces.push({ id: pieces.length + 1, kind, grams: tenth(grams) });
  for (let i = 0; i < 5; i += 1) add("dirham", DIRHAM * (0.88 + random() * 0.22));
  for (let i = 0; i < 2; i += 1) add("half", DIRHAM * (0.35 + random() * 0.25));
  add("rod", need * (0.3 + random() * 0.2));
  add("ring", need * (0.55 + random() * 0.3));
  add("brooch", Math.max(4, need * (0.12 + random() * 0.15)));
  return pieces;
}
export const weigh = (pieces, chosen) => pieces.filter((p) => chosen.has(p.id)).reduce((sum, p) => sum + p.grams, 0);
/** "light", "heavy" or "even", and how far the beam tilts (−1 … 1; positive: the silver is heavier). */
export function balance(grams, taskId) {
  const need = taskOf(taskId).grams;
  const off = (grams - need) / need;
  return { off, tilt: Math.max(-1, Math.min(1, off * 2.5)), state: Math.abs(off) <= TOLERANCE ? "even" : off < 0 ? "light" : "heavy" };
}
/** Cuts a piece in two unequal-by-a-tenth halves; the weight stays the same. Returns a new list. */
export function cut(pieces, id) {
  const piece = pieces.find((p) => p.id === id);
  if (!piece || piece.grams < 2 * MIN_CUT || pieces.length >= MAX_PIECES) return pieces;
  const first = tenth(piece.grams / 2);
  const kind = piece.kind === "dirham" ? "half" : piece.kind === "half" ? "bit" : "hack";
  const next = Math.max(...pieces.map((p) => p.id)) + 1;
  return pieces.flatMap((p) => (p.id === id ? [{ id: p.id, kind, grams: first }, { id: next, kind, grams: tenth(piece.grams - first) }] : [p]));
}
