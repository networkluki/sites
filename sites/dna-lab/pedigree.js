// Family trees: which ways of inheriting a trait fit what is seen? Tried exactly, by searching for
// genotypes that explain everyone. Pure and seeded.
//
// The rules are the simple ones of a puzzle: everyone with the genotype shows the trait, nobody else
// does, and nothing new has mutated. Real families break all three now and then.
import { makeRandom } from "./prng.js?v=a922cbabc8";

export const MODES = Object.freeze(["AD", "AR", "XD", "XR", "MT"]);
// Number of altered copies a person can have. A man has one X, and mitochondria come as one kind.
const DOMAIN = { AD: { f: [0, 1, 2], m: [0, 1, 2] }, AR: { f: [0, 1, 2], m: [0, 1, 2] }, XD: { f: [0, 1, 2], m: [0, 1] }, XR: { f: [0, 1, 2], m: [0, 1] }, MT: { f: [0, 1], m: [0, 1] } };
/** Does a person with g altered copies show the trait? */
export function shows(mode, sex, g) {
  if (mode === "AR") return g === 2;
  if (mode === "XR") return sex === "f" ? g === 2 : g === 1;
  return g > 0;
}
const passes = (g) => (g === 0 ? [0] : g === 1 ? [0, 1] : [1]); // what one of two copies can be
/** The genotypes a child can have, with doubles, so that each entry is equally likely. */
export function children(mode, sex, mother, father) {
  if (mode === "MT") return [mother];
  if (mode === "XD" || mode === "XR") return sex === "m" ? passes(mother) : passes(mother).map((a) => a + father);
  return passes(mother).flatMap((a) => passes(father).map((b) => a + b));
}

/**
 * Genotypes that explain the whole family, or null when there are none. people: [{ id, sex, shows
 * (true, false or null for not known), mother, father }], parents before their children.
 */
export function explain(people, mode) {
  const index = new Map(people.map((p, i) => [p.id, i]));
  const found = Array(people.length).fill(null);
  const visit = (i) => {
    if (i === people.length) return true;
    const person = people[i];
    const options = person.mother ? new Set(children(mode, person.sex, found[index.get(person.mother)], found[index.get(person.father)])) : DOMAIN[mode][person.sex];
    for (const g of options) {
      if (person.shows !== null && shows(mode, person.sex, g) !== person.shows) continue;
      found[i] = g;
      if (visit(i + 1)) return true;
    }
    found[i] = null;
    return false;
  };
  return visit(0) ? Object.fromEntries(people.map((p, i) => [p.id, found[i]])) : null;
}
export const possibleModes = (people) => MODES.filter((mode) => explain(people, mode) !== null);

/** Two parents and one child who alone rule the mode out: [mother, father, child] ids, or null when it takes more of the family. */
export function clash(people, mode) {
  for (const child of people) {
    if (!child.mother) continue;
    const trio = [child.mother, child.father, child.id].map((id) => ({ ...people.find((p) => p.id === id) }));
    trio[0].mother = trio[0].father = trio[1].mother = trio[1].father = null;
    if (!explain(trio, mode)) return trio.map((p) => p.id);
  }
  return null;
}

// The shape of every family in the lab: [name, sex, mother, father, place across (0–1), generation].
const SHAPE = [
  ["I-1", "m", null, null, 0.42, 0], ["I-2", "f", null, null, 0.58, 0],
  ["II-1", "f", null, null, 0.06, 1], ["II-2", "m", "I-2", "I-1", 0.22, 1], ["II-3", "f", "I-2", "I-1", 0.5, 1], ["II-4", "f", "I-2", "I-1", 0.74, 1], ["II-5", "m", null, null, 0.9, 1],
  ["III-1", "f", "II-1", "II-2", 0.04, 2], ["III-2", "m", "II-1", "II-2", 0.18, 2], ["III-3", "f", "II-1", "II-2", 0.32, 2],
  ["III-4", "m", "II-4", "II-5", 0.68, 2], ["III-5", "f", "II-4", "II-5", 0.82, 2], ["III-6", "m", "II-4", "II-5", 0.96, 2],
];
/** A family where the listed people show the trait, and those in `unknown` have not told. */
export const family = (affected, unknown = []) => SHAPE.map(([id, sex, mother, father, x, row]) => ({ id, sex, mother, father, x, row, shows: unknown.includes(id) ? null : affected.includes(id) }));
export const PUZZLES = Object.freeze({
  p1: family(["I-1", "II-2", "II-4", "III-1", "III-4", "III-5"]),
  p2: family(["II-3", "III-5"]),
  p3: family(["I-1", "III-4", "III-6"]),
  p4: family(["I-2", "II-2", "II-3", "II-4", "III-4", "III-5", "III-6"]),
  p5: family(["I-1", "II-3", "II-4", "III-5", "III-6"], ["III-3"]),
  p6: family(["I-2", "II-2", "III-1", "III-3"]),
});
export const PUZZLE_IDS = Object.freeze([...Object.keys(PUZZLES), "random"]);

/** An invented family: a way of inheriting is drawn, and then chance deals out the genotypes. Same seed, same family. */
export function randomFamily(seed) {
  const random = makeRandom(seed);
  const pick = (list) => list[Math.floor(random() * list.length)];
  let people = PUZZLES.p1;
  for (let attempt = 0; attempt < 300; attempt += 1) {
    const mode = pick(MODES);
    const genes = {};
    people = family([]).map((p) => {
      const rare = random() < (mode === "AR" || mode === "XR" ? 0.45 : 0.25);
      const options = p.mother ? children(mode, p.sex, genes[p.mother], genes[p.father]) : rare ? DOMAIN[mode][p.sex].slice(1) : [0];
      genes[p.id] = pick(options);
      return { ...p, shows: shows(mode, p.sex, genes[p.id]) };
    });
    const count = people.filter((p) => p.shows).length;
    if (count >= 2 && count <= 9 && possibleModes(people).length <= 3) return people;
  }
  return people;
}
export const getFamily = (puzzle, seed) => (puzzle === "random" ? randomFamily(seed) : PUZZLES[puzzle]);
