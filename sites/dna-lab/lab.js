// The methods of the DNA laboratory as simple models: PCR, gels, sequencing and comparing profiles.
// Pure and seeded. All sequences are invented.
import { makeRandom } from "./prng.js?v=7178a18317";

/* --- PCR ------------------------------------------------------------------------------------------------- */
export const MAX_CYCLES = 35;
/** Copies after n cycles when a share `eff` (0–1) of the molecules is copied in each. */
export const copies = (start, n, eff) => start * (1 + eff) ** n;
/**
 * The single strands from one double-stranded start molecule when every strand is copied in every
 * cycle: the 2 originals, the long ones (copied from an original, open at one end) and the ones with
 * exactly the wanted length.
 */
export function strands(n) {
  const all = 2 ** (n + 1);
  return { all, original: 2, long: 2 * n, exact: all - 2 - 2 * n };
}
/** The molecules of the first cycles, for the drawing: pairs of kinds "o" (original), "l" (long), "e" (exact). */
export function molecules(n) {
  let list = [["o", "o"]];
  for (let i = 0; i < n; i += 1) list = list.flatMap(([a, b]) => [[a, a === "o" ? "l" : "e"], [b === "o" ? "l" : "e", b]]);
  return list;
}

/* --- Cutting and gels --------------------------------------------------------------------------------------- */
/** Enzymes that cut DNA where they find their word. at: letters from the start of the word to the cut. */
export const ENZYMES = Object.freeze({ EcoRI: { site: "GAATTC", at: 1 }, BamHI: { site: "GGATCC", at: 1 }, HindIII: { site: "AAGCTT", at: 1 } });
export const ENZYME_IDS = Object.freeze(Object.keys(ENZYMES));
export const GEL_LENGTH = 3000;
/** The invented piece of DNA for the gel: random letters with a few cutting sites put in. */
export function gelDna(seed = 11) {
  const random = makeRandom(seed);
  const letters = Array.from({ length: GEL_LENGTH }, () => "ACGT"[Math.floor(random() * 4)]);
  const put = [["EcoRI", 640], ["EcoRI", 1890], ["BamHI", 1210], ["HindIII", 330], ["HindIII", 1480], ["HindIII", 2510]];
  for (const [name, at] of put) for (let i = 0; i < 6; i += 1) letters[at + i] = ENZYMES[name].site[i];
  return letters.join("");
}
/** Where a linear piece of DNA is cut (indices), and the lengths of the parts from left to right. */
export function digest(dna, names) {
  const cuts = new Set();
  for (const name of names) {
    const { site, at } = ENZYMES[name];
    for (let i = dna.indexOf(site); i >= 0; i = dna.indexOf(site, i + 1)) cuts.add(i + at);
  }
  const places = [...cuts].sort((a, b) => a - b);
  const ends = [0, ...places, dna.length];
  return { cuts: places, parts: ends.slice(1).map((end, i) => end - ends[i]) };
}
export const LADDER = Object.freeze([3000, 2000, 1500, 1000, 700, 500, 400, 300, 200, 100]);
export const GEL_TOP = 6000; // a piece this long hardly moves in the model
export const GEL_TIME = Object.freeze({ min: 10, max: 90, step: 5, def: 45 });
/** How far a piece has moved, as a share of the gel: a straight line against the logarithm of its length. Over 1: it has run out. */
export function migration(size, minutes) {
  return (Math.max(0, Math.log10(GEL_TOP / size)) * minutes) / 100;
}

/** People with made-up profiles: at three places on the chromosomes, two lengths each. The trace is from one of them, or from none. */
export function traceCase(seed) {
  const random = makeRandom(seed);
  const places = [[120, 12, 8], [320, 16, 8], [700, 40, 8]];
  const person = () => places.flatMap(([base, unit, n]) => [0, 1].map(() => base + unit * Math.floor(random() * n)));
  const key = (sizes) => [0, 2, 4].map((i) => sizes.slice(i, i + 2).sort((a, b) => a - b).join("+")).join("|");
  const people = [];
  while (people.length < 4) {
    const next = person();
    if (!people.some((p) => key(p) === key(next))) people.push(next);
  }
  const answer = Math.floor(random() * 4); // 3: a fourth person who is not on the gel
  return { people: people.slice(0, 3), trace: [...people[answer]].reverse(), answer: answer === 3 ? "none" : String(answer + 1) };
}

/* --- Sequencing ------------------------------------------------------------------------------------------------ */
export const SOURCE_LENGTH = 120;
export const OVERLAP = 6; // letters two reads must share to be joined
const REPEAT = 18;
/** The unknown piece; with a repeat, the same 18 letters stand in two places. */
export function readSource(seed, repeat) {
  const random = makeRandom(seed);
  const letters = Array.from({ length: SOURCE_LENGTH }, () => "ACGT"[Math.floor(random() * 4)]);
  if (repeat) for (let i = 0; i < REPEAT; i += 1) letters[78 + i] = letters[24 + i];
  return letters.join("");
}
/** Reads that start at random places: [{ from, text }]. Pieces that hang over an end are shorter. */
export function makeReads(source, { length, count, seed }) {
  const random = makeRandom(seed + 7919);
  const over = Math.floor(length / 2);
  return Array.from({ length: count }, () => {
    const at = Math.floor(random() * (source.length - length + 1 + 2 * over)) - over;
    const from = Math.max(0, at);
    return { from, text: source.slice(from, at + length) };
  });
}
const overlapOf = (a, b) => {
  for (let n = Math.min(a.length, b.length) - 1; n >= OVERLAP; n -= 1) if (a.endsWith(b.slice(0, n))) return n;
  return 0;
};
/**
 * Joins reads by their longest overlaps, one after the other (a greedy method). It only sees the
 * letters, not where they came from. Returns the joined pieces, longest first.
 */
export function assemble(texts) {
  const unique = [...new Set(texts)].filter((a, _, all) => !all.some((b) => b.length > a.length && b.includes(a)));
  const edges = [];
  unique.forEach((a, i) => unique.forEach((b, j) => {
    if (i === j) return;
    const n = overlapOf(a, b);
    if (n) edges.push([n, i, j]);
  }));
  edges.sort((x, y) => y[0] - x[0] || x[1] - y[1] || x[2] - y[2]);
  const next = unique.map(() => null);
  const before = unique.map(() => null);
  const end = unique.map((_, i) => i); // the other end of the chain that starts or ends here
  for (const [n, i, j] of edges) {
    if (next[i] || before[j] !== null || end[i] === j) continue;
    next[i] = [j, n];
    before[j] = i;
    const [head, tail] = [end[i], end[j]];
    end[head] = tail;
    end[tail] = head;
  }
  const out = [];
  unique.forEach((text, i) => {
    if (before[i] !== null) return;
    let joined = text;
    for (let step = next[i]; step; step = next[step[0]]) joined += unique[step[0]].slice(step[1]);
    out.push(joined);
  });
  return out.sort((a, b) => b.length - a.length || (a < b ? -1 : 1));
}
/** What became of it, compared with the source (which a real laboratory would not have). */
export function verdict(source, contigs) {
  if (contigs.some((c) => !source.includes(c))) return "wrong";
  if (contigs.length === 1 && contigs[0] === source) return "complete";
  return contigs.length > 1 ? "gaps" : "short";
}
/** How many times each letter of the source has been read. */
export function coverage(source, reads) {
  const out = Array(source.length).fill(0);
  for (const { from, text } of reads) for (let i = 0; i < text.length; i += 1) out[from + i] += 1;
  return out;
}

/* --- Comparing people ------------------------------------------------------------------------------------------------ */
/** Chance matches when a profile that a share p of people have is looked for among n people it is not from. */
export const chanceMatches = (n, p) => ({ expected: n * p, atLeastOne: -Math.expm1(n * Math.log1p(-p)) });
/** Relatives: [id, steps between them through a shared ancestor, number of such ways]. */
export const RELATIVES = Object.freeze([["parent", 1, 1], ["sibling", 2, 2], ["half", 2, 1], ["grandparent", 2, 1], ["cousin", 4, 2], ["second", 6, 2], ["third", 8, 2]]);
/** The share of DNA two relatives have in common on average: one half for every step, added over the ways. */
export const sharedDna = (steps, ways) => ways * 0.5 ** steps;
