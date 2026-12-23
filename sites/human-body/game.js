// The game "name the part": pure and seeded, so that a round can be repeated in the tests.
import { sides } from "./figure.js?v=6dd9f9a108";
import { LAYERS, PARTS, partsOf } from "./parts.js?v=6dd9f9a108";
import { makeRandom, shuffle } from "./prng.js?v=6dd9f9a108";

export const ROUND = 10;
export const MODES = Object.freeze(["name", "find"]);
/** Parts that cannot be pointed at fairly on the figure (they cover it, or are a pattern of dots). */
export const NOT_FOUND = Object.freeze(["skin", "capillaries", "sweat-glands", "subcutaneous", "bone-marrow", "lymph-nodes", "nails"]);

/** A round: ROUND questions { part, options } with four different names, the others from the same layer when it is large enough. */
export function makeRound(seed, mode, layer = "all") {
  if (!MODES.includes(mode)) throw new RangeError("unknown mode");
  if (layer !== "all" && !LAYERS.includes(layer)) throw new RangeError("unknown layer");
  const random = makeRandom(seed);
  const pool = (layer === "all" ? PARTS : partsOf(layer)).filter((p) => mode === "name" || !NOT_FOUND.includes(p.id));
  return shuffle(pool, random).slice(0, ROUND).map((part) => {
    // When the choices are numbered on the figure, all four must be seen from the same side.
    const side = sides(part.id).front ? "front" : "back";
    const fits = (p) => p.id !== part.id && (mode === "name" || (sides(p.id)[side] && !NOT_FOUND.includes(p.id)));
    const same = shuffle(partsOf(part.layer).filter(fits), random);
    const others = shuffle(PARTS.filter((p) => p.layer !== part.layer && fits(p)), random);
    return Object.freeze({ part: part.id, options: Object.freeze(shuffle([part, ...same, ...others].slice(0, 4), random).map((p) => p.id)) });
  });
}
/** A clicked part counts as found if it is the right one. */
export const isRight = (question, id) => question.part === id;
