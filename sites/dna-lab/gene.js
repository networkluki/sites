// From DNA to protein: reading the text, transcription, splicing, translation and reading frames.
// Pure. The text is the coding strand, 5′ to 3′: CAPITALS are exons and small letters are introns.
import { AMINO_ACIDS, aminoOf } from "./code.js?v=7178a18317";

export const MAX_BASES = 600;
export const MAX_RAW = 20000; // a longer paste is refused without being read
const MAX_ERRORS = 5;

/**
 * Reads what was typed or pasted. Spaces, line breaks and digits (as in database listings) are
 * skipped; every other character than A, C, G and T is an error, never dropped in silence.
 * Returns { ok, seq, reason, errors: [{ char, at }], bad, skipped, wasLower }. One pass over the text.
 */
export function parseDna(raw) {
  const out = { ok: false, seq: "", reason: null, errors: [], bad: 0, skipped: 0, wasLower: false };
  if (typeof raw !== "string") return { ...out, reason: "empty" };
  if (raw.length > MAX_RAW) return { ...out, reason: "long" };
  const kept = [];
  let capitals = 0;
  let at = 0;
  for (const char of raw) {
    at += 1;
    if ("ACGT".includes(char)) {
      kept.push(char);
      capitals += 1;
    } else if ("acgt".includes(char)) kept.push(char);
    else if (/[\s\d]/.test(char)) out.skipped += 1;
    else {
      out.bad += 1;
      if (out.errors.length < MAX_ERRORS) out.errors.push({ char, at });
    }
  }
  if (out.bad) return { ...out, reason: "letters" };
  if (!kept.length) return { ...out, reason: "empty" };
  if (kept.length > MAX_BASES) return { ...out, reason: "long", length: kept.length };
  let seq = kept.join("");
  // All small letters: people often write DNA that way. It is read as one exon, and the page says so.
  if (!capitals) {
    seq = seq.toUpperCase();
    out.wasLower = true;
  }
  return { ...out, ok: true, seq };
}
/** A sequence that parseDna would give back unchanged. */
export const isSequence = (text) => typeof text === "string" && text.length <= MAX_BASES && /^[ACGTacgt]+$/.test(text) && /[ACGT]/.test(text);

const PAIR = { A: "T", T: "A", G: "C", C: "G", a: "t", t: "a", g: "c", c: "g" };
export const complement = (seq) => Array.from(seq, (b) => PAIR[b]).join("");
export const reverseComplement = (seq) => Array.from(seq, (b) => PAIR[b]).reverse().join("");
/** The RNA has the same letters as the coding strand, with U for T. */
export const transcribe = (coding) => coding.replace(/T/g, "U").replace(/t/g, "u");
const isIntron = (base) => base >= "a";

/**
 * The exons and introns in order: { intron, from, to, rule }. rule is null for an exon; for an intron
 * "gtag" (starts with GT, ends with AG), "other", or "edge" (no exon on one of its sides).
 */
export function segments(seq) {
  const out = [];
  for (let from = 0; from < seq.length; ) {
    const intron = isIntron(seq[from]);
    let to = from + 1;
    while (to < seq.length && isIntron(seq[to]) === intron) to += 1;
    const text = seq.slice(from, to);
    const rule = !intron ? null : from === 0 || to === seq.length ? "edge" : to - from >= 4 && text.startsWith("gt") && text.endsWith("ag") ? "gtag" : "other";
    out.push({ intron, from, to, rule });
    from = to;
  }
  return out;
}
/** Removes the introns: the spliced sequence, and for each of its letters the place in the original. */
export function splice(seq) {
  const kept = [];
  const map = [];
  for (let i = 0; i < seq.length; i += 1) {
    if (isIntron(seq[i])) continue;
    kept.push(seq[i]);
    map.push(i);
  }
  return { seq: kept.join(""), map };
}

/**
 * Reads codons from `start` to the first stop codon. rna is in capitals (U or T).
 * Returns { start, codons, protein, complete, end, rest }: end is the index after the stop codon
 * (or null), rest the number of letters left over when the text ends first.
 */
export function translate(rna, start) {
  const codons = [];
  const protein = [];
  let i = start;
  for (; i + 3 <= rna.length; i += 3) {
    const codon = rna.slice(i, i + 3);
    const amino = aminoOf(codon);
    codons.push({ at: i, codon, amino });
    if (amino === "*") return { start, codons, protein: protein.join(""), complete: true, end: i + 3, rest: 0 };
    protein.push(amino);
  }
  return { start, codons, protein: protein.join(""), complete: false, end: null, rest: rna.length - i };
}
export const firstStart = (rna) => rna.replace(/T/g, "U").indexOf("AUG");

/** One reading frame straight through, stops as *: how a computer prints a frame. */
export function readFrame(seq, offset) {
  const out = [];
  for (let i = offset; i + 3 <= seq.length; i += 3) out.push(aminoOf(seq.slice(i, i + 3)));
  return out.join("");
}
/** The longest stretch from M to a stop in a frame that was read straight through: { from, length } in codons. */
export function longestOpen(aminos) {
  let best = { from: -1, length: 0 };
  let start = -1;
  for (let i = 0; i < aminos.length; i += 1) {
    if (aminos[i] === "M" && start < 0) start = i;
    else if (aminos[i] === "*") {
      if (start >= 0 && i - start > best.length) best = { from: start, length: i - start };
      start = -1;
    }
  }
  return best;
}
/** The six reading frames of a sequence in capitals: three on this strand, three on the other. */
export function sixFrames(seq) {
  const other = reverseComplement(seq);
  return [seq, other].flatMap((strand, s) => [0, 1, 2].map((offset) => {
    const aminos = readFrame(strand, offset);
    return { name: `${s ? "−" : "+"}${offset + 1}`, strand: s ? "r" : "f", offset, aminos, open: longestOpen(aminos) };
  }));
}

/**
 * The whole way. options: splice (remove the introns), strand "f" or "r" (which strand is the coding
 * one), start "aug" (at the first AUG) or "1", "2", "3" (a fixed frame from the first letter).
 */
export function express(seq, { splice: cut = true, strand = "f", start = "aug" } = {}) {
  const coding = strand === "r" ? reverseComplement(seq) : seq;
  const pre = transcribe(coding);
  const { seq: joined, map } = splice(pre);
  const mrna = cut ? joined : pre.toUpperCase();
  const at = start === "aug" ? firstStart(mrna) : Number(start) - 1;
  const read = at < 0 || at > mrna.length ? null : translate(mrna, at);
  const status = !read ? "nostart" : read.complete ? "complete" : "nostop";
  return { coding, template: complement(coding), pre, mrna, map: cut ? map : Array.from(mrna, (_, i) => i), parts: segments(coding), read, status, cut, start };
}

export const MAX_TRANSCRIBE_STEPS = 60;
/** The steps of the animation: [{ kind, … }]. The first one is the DNA before anything has happened. */
export function timeline(gene) {
  const steps = [{ kind: "dna" }];
  const length = gene.pre.length;
  const stride = Math.max(1, Math.ceil(length / MAX_TRANSCRIBE_STEPS));
  for (let made = stride; made < length + stride; made += stride) steps.push({ kind: "transcribe", made: Math.min(length, made) });
  if (gene.cut) gene.parts.forEach((part, i) => part.intron && steps.push({ kind: "loop", part: i }, { kind: "cut", part: i }));
  steps.push({ kind: "mrna" });
  if (gene.read) {
    gene.read.codons.forEach((codon, i) => steps.push({ kind: codon.amino === "*" ? "stop" : i ? "codon" : "start", codon: i }));
    if (!gene.read.complete) steps.push({ kind: "stall" });
  } else steps.push({ kind: "nostart" });
  return steps;
}
/** The steps where each phase begins, for the buttons that jump. */
export function phases(steps) {
  const at = (kinds) => steps.findIndex((s) => kinds.includes(s.kind));
  return { dna: 0, rna: 1, mrna: at(["mrna"]), protein: steps.length - 1 };
}
export const hydropathyMean = (protein) => (protein ? Array.from(protein, (one) => AMINO_ACIDS[one].hydropathy).reduce((a, b) => a + b, 0) / protein.length : null);
export const gcShare = (seq) => (seq.length ? (seq.match(/[GC]/gi)?.length ?? 0) / seq.length : 0);
