// The ordering game: put five events in the right order. Pure and seeded: the same seed gives the
// same round. Only events whose ages cannot overlap are used together, so there is one answer.
export const CARDS = 5;
export const ROUNDS_MAX = 9999;

/** mulberry32, a small seeded random generator. */
export function generator(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
const apart = (a, b) => a.younger > b.older || b.younger > a.older;

/** Five entries in a shuffled order that is never already right. */
export function deal(entries, seed) {
  const random = generator(seed);
  const chosen = [];
  for (const entry of shuffle(entries.filter((e) => e.importance >= 2 && e.certainty !== "hypothesis"), random)) {
    if (chosen.length < CARDS && chosen.every((c) => apart(c, entry))) chosen.push(entry);
  }
  const right = rightOrder(chosen);
  let mixed = shuffle(chosen, random);
  if (mixed.every((e, i) => e === right[i])) mixed = [...mixed.slice(1), mixed[0]];
  return mixed.map((e) => e.id);
}
/** Oldest first. */
export const rightOrder = (entries) => [...entries].sort((a, b) => b.ma - a.ma);
/** For each place: is the card there the right one? */
export const check = (entries) => { const right = rightOrder(entries); return entries.map((e, i) => e.id === right[i].id); };
/** Moves the card at an index one step; returns a new list. */
export function move(ids, index, step) {
  const to = index + step;
  if (index < 0 || index >= ids.length || to < 0 || to >= ids.length) return ids;
  const out = [...ids];
  [out[index], out[to]] = [out[to], out[index]];
  return out;
}
