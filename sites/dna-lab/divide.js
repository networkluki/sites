// Copying DNA, dividing a cell and making sex cells. Pure and seeded.
import { complement } from "./gene.js?v=a922cbabc8";
import { makeRandom } from "./prng.js?v=a922cbabc8";

/* --- Replication ------------------------------------------------------------------------------------ */
export const FRAGMENT = 8; // letters per Okazaki fragment here; in human cells 100–200
export const PRIMER = 2; // letters of RNA that start each fragment here
const GROW = 2; // letters a fragment grows per step

const pieces = (length) => Array.from({ length: Math.ceil(length / FRAGMENT) }, (_, i) => ({ from: i * FRAGMENT, to: Math.min(length, (i + 1) * FRAGMENT) }));
export const forkSteps = (length) => length + FRAGMENT / GROW + 2;
/**
 * The fork after `step` steps. top is the strand that runs 5′→3′ from left to right; the fork opens
 * from the left. Returns { open, top, bottom, leading, lagging }: leading is the new strand on the
 * bottom one (text from the left), lagging one entry per letter place: null or { base, primer }, and
 * fragments with { from, to, made, joined }. New strands only ever grow from their 5′ to their 3′ end.
 */
export function fork(top, step) {
  const length = top.length;
  const open = Math.max(0, Math.min(length, Math.floor(step)));
  const bottom = complement(top);
  const all = pieces(length).map(({ from, to }, i, list) => {
    const begins = to; // the stretch has to be open before its primer can be laid
    const made = open < to ? 0 : Math.min(to - from, GROW * Math.max(1, Math.floor(step) - begins + 1));
    return { from, to, made, full: made === to - from, last: i === list.length - 1 };
  });
  const finished = Math.floor(step) >= forkSteps(length);
  // A primer is swapped for DNA and the gap is sealed when the next fragment (or the end) reaches it.
  const fragments = all.map((f, i) => ({ from: f.from, to: f.to, made: f.made, joined: f.full && (f.last ? finished : all[i + 1].full) }));
  const lagging = Array(length).fill(null);
  for (const f of fragments) {
    for (let k = 0; k < f.made; k += 1) {
      const at = f.to - 1 - k; // it starts at the fork and grows away from it
      const primer = k < PRIMER && !f.joined;
      lagging[at] = { base: primer && bottom[at] === "T" ? "U" : bottom[at], primer };
    }
  }
  return { open, top, bottom, leading: top.slice(0, open), lagging, fragments, done: finished };
}

/* --- Mitosis and meiosis ------------------------------------------------------------------------------ */
export const LOCI = 12; // places along a chromosome that are followed
export const MITOSIS = Object.freeze(["g1", "s", "prophase", "metaphase", "anaphase", "telophase", "done"]);
export const MEIOSIS = Object.freeze(["g1", "s", "prophase1", "metaphase1", "anaphase1", "telophase1", "metaphase2", "anaphase2", "done"]);
export const MAX_PAIRS = 4;
const whole = (from) => Array(LOCI).fill(from);

/** Both daughter cells of a mitosis: each gets one copy of every chromosome. */
export function mitosis(pairs) {
  const cell = () => Array.from({ length: pairs }, () => [whole("m"), whole("f")]);
  return [cell(), cell()];
}
/**
 * One meiosis. For every pair: four chromatids (0, 1 from the grandmother’s side "m"; 2, 3 from the
 * grandfather’s "f"), the crossings [{ at, a, b }] (the tails from place `at` are swapped between a and
 * b), which way the pair faces at the first division, and which way each half faces at the second.
 * gametes[i][pair] is the chromatid that ends up in sex cell i.
 */
export function meiosis({ pairs, crossing, seed }) {
  const random = makeRandom(seed);
  const list = [];
  for (let k = 0; k < pairs; k += 1) {
    const chromatids = [whole("m"), whole("m"), whole("f"), whole("f")];
    const crossings = [];
    const flip = random() < 0.5; // the pair turns either way, whatever the other pairs do
    const second = [random() < 0.5, random() < 0.5];
    // The same random numbers are drawn with crossing-over on and off, so that only it differs.
    const count = random() < 0.5 ? 1 : 2;
    const places = [1 + Math.floor(random() * (LOCI / 2 - 1)), LOCI / 2 + Math.floor(random() * (LOCI / 2 - 1))];
    const partners = [[Math.floor(random() * 2), 2 + Math.floor(random() * 2)], [Math.floor(random() * 2), 2 + Math.floor(random() * 2)]];
    const single = random() < 0.5 ? 0 : 1;
    if (crossing) {
      for (const i of count === 2 ? [0, 1] : [single]) {
        const at = places[i];
        const [a, b] = partners[i];
        const [tailA, tailB] = [chromatids[a].slice(at), chromatids[b].slice(at)];
        chromatids[a] = [...chromatids[a].slice(0, at), ...tailB];
        chromatids[b] = [...chromatids[b].slice(0, at), ...tailA];
        crossings.push({ at, a, b });
      }
    }
    list.push({ chromatids, crossings, flip, second });
  }
  const gametes = [0, 1, 2, 3].map((cell) => list.map(({ chromatids, flip, second }) => {
    const pole = cell < 2 ? 0 : 1;
    const half = (pole === 0) !== flip ? 0 : 1; // 0: the grandmother's chromosome
    const sister = (cell % 2 === 1) !== second[half] ? 1 : 0;
    return chromatids[2 * half + sister];
  }));
  return { pairs: list, gametes };
}
/** In how many ways n pairs can be dealt out to a sex cell, and to a child of two parents. No crossing-over. */
export const combinations = (n) => ({ cell: 2 ** n, child: 4 ** n });
