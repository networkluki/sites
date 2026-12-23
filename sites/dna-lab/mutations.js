// Mutations: making them, and sorting them by what they do to the protein. Pure.
import { AMINO_ACIDS, three } from "./code.js?v=7178a18317";
import { firstStart, segments, splice, transcribe, translate } from "./gene.js?v=7178a18317";

export const OPS = Object.freeze(["sub", "ins", "del", "rep"]);
export const MAX_AFTER = 900; // letters after the change
export const CLASSES = Object.freeze(["same", "silent", "missense", "nonsense", "frameshift", "inframe", "startloss", "stoploss", "newstart", "utr", "intron", "splice", "unknown"]);

/** The change as { p, d, ins } (from index p, remove d letters, put in ins), or { error }. o.at is counted from 1. */
export function toEdit(seq, o) {
  const at = o.at;
  if (!Number.isInteger(at) || at < 1 || at > seq.length) return { error: "place" };
  const small = (i) => seq[i] >= "a";
  if (o.op === "sub") return { p: at - 1, d: 1, ins: small(at - 1) ? o.base.toLowerCase() : o.base };
  if (o.op === "ins") return { p: at, d: 0, ins: small(at - 1) ? o.ins.toLowerCase() : o.ins }; // after letter `at`
  if (at - 1 + o.n > seq.length) return { error: "end" };
  if (o.op === "del") return o.n >= seq.length ? { error: "all" } : { p: at - 1, d: o.n, ins: "" };
  if (o.op === "rep") return seq.length + o.n * o.times > MAX_AFTER ? { error: "long" } : { p: at - 1 + o.n, d: 0, ins: seq.slice(at - 1, at - 1 + o.n).repeat(o.times) };
  return { error: "op" };
}
export const applyEdit = (seq, { p, d, ins }) => seq.slice(0, p) + ins + seq.slice(p + d);

/** The same change with everything that is equal on both sides taken away, placed as far to the right as it goes. */
function trimmed(before, after) {
  let p = 0;
  while (p < before.length && p < after.length && before[p] === after[p]) p += 1;
  let tail = 0;
  while (tail < before.length - p && tail < after.length - p && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail += 1;
  return { p, d: before.length - p - tail, n: after.length - p - tail };
}

/** Sorts a change of a finished mRNA (capitals, U). Returns { kind, why, start, before, after }. */
export function classifyRna(before, after) {
  const s = firstStart(before);
  if (s < 0) return { kind: before === after ? "same" : "unknown", why: "nostart", before: null, after: null };
  const a = translate(before, s);
  const next = firstStart(after);
  const read = (from) => (from < 0 ? null : translate(after, from));
  if (before === after) return { kind: "same", before: a, after: a };
  const { p, d, n } = trimmed(before, after);
  const delta = n - d;
  if (p < s + 3) {
    // In front of the start codon, or in it. Is the whole message from the start codon on still there?
    const moved = s + delta;
    if (moved >= 0 && after.slice(moved) === before.slice(s)) {
      if (next < moved) return { kind: "newstart", before: a, after: read(next) };
      return { kind: "utr", before: a, after: read(moved) };
    }
    return { kind: "startloss", before: a, after: read(next) };
  }
  const b = translate(after, s);
  const result = (kind, why = null) => ({ kind, why, before: a, after: b });
  if (a.end === null) {
    // The text ends before a stop codon, so nothing is known about what follows.
    const known = s + 3 * a.codons.length;
    if (p >= known) {
      // Whole codons put in right after the last known one lengthen the protein whatever follows.
      const whole = delta > 0 && delta % 3 === 0 && !b.complete && after.slice(known + delta) === before.slice(known);
      return whole ? result("inframe") : result("unknown", "beyond");
    }
    if (delta % 3) return result("frameshift");
    if (b.complete) return result("nonsense");
    if (a.protein === b.protein) return result("silent");
    return result(d === 1 && n === 1 ? "missense" : "inframe");
  }
  if (p >= a.end) return result("utr");
  if (b.complete && a.protein === b.protein) return result("silent");
  const stop = a.end + delta; // where the old stop codon ends now
  const passes = b.end === null || b.end > stop;
  if (p >= a.end - 3) return result(passes ? "stoploss" : "inframe");
  if (delta % 3) return result("frameshift");
  if (passes) return result("stoploss");
  if (b.end < stop) return result("nonsense");
  return result(d === 1 && n === 1 ? "missense" : "inframe");
}

/**
 * The effect of a change on a sequence with exons (capitals) and introns (small letters). The introns
 * are cut out when options.splice is on. What a change at the edge of an intron does to the splicing
 * cannot be told from the text; it is reported as "splice", not guessed.
 */
export function classify(seq, edit, { splice: cut = true } = {}) {
  const changed = applyEdit(seq, edit);
  const rna = (text) => transcribe(cut ? splice(text).seq : text.toUpperCase());
  const before = rna(seq);
  const after = rna(changed);
  const out = { changed, rnaBefore: before, rnaAfter: after };
  if (seq.toUpperCase() === changed.toUpperCase()) return { ...out, ...classifyRna(before, before) };
  if (cut) {
    const { p, d } = edit;
    for (const part of segments(seq)) {
      if (!part.intron) continue;
      const touches = d ? p < part.to && p + d > part.from : p >= part.from && p <= part.to;
      if (!touches) continue;
      const inside = d ? p >= part.from + 2 && p + d <= part.to - 2 : p >= part.from + 2 && p <= part.to - 2;
      const plain = !/[ACGT]/.test(edit.ins); // a repeat may carry letters of an exon with it
      const kind = inside && plain ? "intron" : "splice";
      const base = classifyRna(before, before);
      if (base.kind === "unknown") return { ...out, ...base };
      return { ...out, kind, why: null, before: base.before, after: kind === "intron" ? base.before : null };
    }
    if (/[acgt]/.test(edit.ins)) return { ...out, ...classifyRna(before, before), kind: "splice", after: null };
  }
  return { ...out, ...classifyRna(before, after) };
}

/**
 * The names used in databases for a change of one letter, counted as HGVS does: c. from the A of the
 * start codon, p. from the first methionine. null when there is no such name to give.
 */
export function hgvs(seq, edit, { splice: cut = true } = {}) {
  if (edit.d !== 1 || edit.ins.length !== 1 || (cut && seq[edit.p] >= "a")) return null;
  const upper = (text) => (cut ? splice(text).seq : text.toUpperCase());
  const at = cut ? splice(seq.slice(0, edit.p)).seq.length : edit.p;
  const dna = upper(seq);
  const rna = transcribe(dna);
  const s = firstStart(rna);
  if (s < 0) return null;
  const read = translate(rna, s);
  const [from, to] = [dna[at], edit.ins.toUpperCase()];
  if (from === to) return null;
  if (at < s) return { c: `c.-${s - at}${from}>${to}`, p: null };
  if (read.end === null && at >= s + 3 * read.codons.length) return { c: `c.${at - s + 1}${from}>${to}`, p: null };
  if (read.end !== null && at >= read.end) return { c: `c.*${at - read.end + 1}${from}>${to}`, p: null };
  const number = Math.floor((at - s) / 3);
  const changed = transcribe(upper(applyEdit(seq, edit)));
  const old = read.codons[number].amino;
  const now = translate(changed.slice(s + 3 * number, s + 3 * number + 3), 0).codons[0].amino;
  const p = number === 0 ? "p.(Met1?)" : old === now ? `p.(${three(old)}${number + 1}=)` : old === "*" ? `p.(Ter${number + 1}${three(now)}ext*?)` : `p.(${three(old)}${number + 1}${three(now)})`;
  return { c: `c.${at - s + 1}${from}>${to}`, p, number: number + 1, old, now };
}
/** How much a swap changes the character of the place: same group or not, and the step in hydropathy. */
export function swap(from, to) {
  const [a, b] = [AMINO_ACIDS[from], AMINO_ACIDS[to]];
  return a && b ? { from: a, to: b, sameGroup: a.group === b.group, step: b.hydropathy - a.hydropathy } : null;
}
