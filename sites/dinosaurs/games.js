// The rules of the two games. Pure: the random numbers come from outside.
import { EXTINCT } from "./animals.js?v=f4486934cb";
import { compareAges } from "./periods.js?v=f4486934cb";

export const GUESS_ROUNDS = 8;
export const ORDER_ROUNDS = 4;
export const ORDER_SIZE = 5;
export const GUESS_LIMITS = Object.freeze({ low: 0.2, high: 45 }); // metres, on a logarithmic slider
export const SLIDER = 1000;
export const NEAR = 0.15;
export const FAR = 0.4;
export const fromSlider = (raw) => GUESS_LIMITS.low * (GUESS_LIMITS.high / GUESS_LIMITS.low) ** (raw / SLIDER);
export const toSlider = (metres) => Math.round((SLIDER * Math.log(metres / GUESS_LIMITS.low)) / Math.log(GUESS_LIMITS.high / GUESS_LIMITS.low));

/** 3 inside the range of the sources, 2 and 1 for the two margins outside it, else 0. */
export function guessPoints(guess, [low, high]) {
  if (guess >= low && guess <= high) return 3;
  if (guess >= low * (1 - NEAR) && guess <= high * (1 + NEAR)) return 2;
  return guess >= low * (1 - FAR) && guess <= high * (1 + FAR) ? 1 : 0;
}
export function shuffled(list, random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
export const guessDeck = (random) => shuffled(EXTINCT.map((a) => a.id), random).slice(0, GUESS_ROUNDS);

const apart = (a, b) => compareAges(a.age, b.age).gap > 0;
/** Five dinosaurs whose ranges never overlap, in a mixed order that is never the right one. */
export function orderRound(random) {
  for (;;) {
    const chosen = [];
    for (const animal of shuffled(EXTINCT, random)) if (chosen.length < ORDER_SIZE && chosen.every((c) => apart(c, animal))) chosen.push(animal);
    if (chosen.length < ORDER_SIZE) continue;
    const ids = chosen.map((a) => a.id);
    if (rightPlaces(ids) < ORDER_SIZE) return ids;
  }
}
const ageOf = (id) => EXTINCT.find((a) => a.id === id).age[0];
/** The same animals with the oldest first. */
export const rightOrder = (ids) => [...ids].sort((a, b) => ageOf(b) - ageOf(a));
export function rightPlaces(ids) {
  const right = rightOrder(ids);
  return ids.filter((id, i) => right[i] === id).length;
}
/** The list with one animal moved a step up (-1) or down (1). */
export function moved(ids, id, step) {
  const from = ids.indexOf(id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= ids.length) return ids;
  const copy = [...ids];
  [copy[from], copy[to]] = [copy[to], copy[from]];
  return copy;
}
