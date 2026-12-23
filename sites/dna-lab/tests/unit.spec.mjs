// Unit tests in Node: the models against independent answers (fixtures.json, made by verify-dna.py
// with Biopython, SciPy and brute force), the statistics of the simulations, the texts, the links
// and the storage.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { SPEEDS, advance, frameTime, nextStep, parseSpeed } from "../clock.js";
import * as code from "../code.js";
import { HISTORY, MYTHS, NUMBERS } from "../content.js";
import * as cross from "../cross.js";
import * as divide from "../divide.js";
import { EXAMPLES, EXAMPLE_IDS } from "../examples.js";
import { fill, fixed, percent, sig } from "../format.js";
import * as dna from "../gene.js";
import { TERMS, searchTerms } from "../glossary.js";
import { MINOR, PER_TURN, backbone } from "../helix.js";
import { UI, UI_LANGS, pickUiLang } from "../i18n.js";
import * as lab from "../lab.js";
import { MISSIONS, MISSION_IDS, solvedBy } from "../missions.js";
import * as mutations from "../mutations.js";
import * as trees from "../pedigree.js";
import * as many from "../polygenic.js";
import { makeRandom } from "../prng.js";
import { QUESTIONS } from "../quiz.js";
import { SCENES, SPECS, TIMED, USES_DNA, defaults, settle } from "../settings.js";
import { HOW, SCENE_SOURCES, SOURCES, getSource, isSafeUrl } from "../sources.js";
import * as storage from "../storage.js";
import { MAX_HASH, formatHash, parseHash, plainTarget } from "../urlstate.js";
import * as cells from "../view-cell.js";
import * as families from "../view-family.js";
import * as viewGene from "../view-gene.js";
import * as viewMutate from "../view-mutate.js";
import * as tools from "../view-tools.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, SITE), "utf8");
const fixtures = JSON.parse(read("tests/fixtures.json"));
const VIEWS = { gene: viewGene, mutate: viewMutate, copy: cells.copy, mitosis: cells.mitosisScene, meiosis: cells.meiosisScene, cross: families.cross, abo: families.abo, pedigree: families.pedigree, many: families.many, pcr: tools.pcr, gel: tools.gel, reads: tools.reads, crispr: tools.crispr, compare: tools.compare };
const near = (a, b, tolerance, what = "") => expect(Math.abs(a - b), `${what}: ${a} and ${b}`).toBeLessThanOrEqual(tolerance);
/** For checks made many thousand times, where expect would take minutes. */
const must = (ok, what) => {
  if (!ok) throw new Error(`not true: ${typeof what === "function" ? what() : what}`);
};
/** Equal to n parts in a billion, also for very small numbers. */
const close = (a, b, what, tolerance = 1e-9) => expect(Math.abs(a - b), `${what}: ${a} and ${b}`).toBeLessThanOrEqual(tolerance * Math.max(Math.abs(b), 1e-250));

/* The same draws as in verify-dna.py. */
function drawer(seed) {
  const random = makeRandom(seed);
  const below = (n) => Math.floor(random() * n);
  return { random, below, dna: (n) => Array.from({ length: n }, () => "ACGT"[below(4)]).join("") };
}
/** Compares lines with the stored sums, block by block; the first lines are stored in full. */
function sameLines(lines, stored) {
  expect(lines.slice(0, 3)).toEqual(stored.first);
  expect(lines).toHaveLength(stored.n);
  const sums = stored.sha256.map((_, i) => createHash("sha256").update(lines.slice(i * 250, (i + 1) * 250).join("\n")).digest("hex"));
  expect(sums.filter((s, i) => s !== stored.sha256[i])).toEqual([]);
}
const make = (scene, change = {}, example = "first") => {
  const settings = settle(scene, { ...defaults(scene), ...change });
  const bench = EXAMPLES[example] ? { kind: "example", example, seq: EXAMPLES[example] } : { kind: "own", seq: example };
  return { scene, settings, dna: bench, world: VIEWS[scene].make(settings, bench) };
};

test.describe("the genetic code", () => {
  test("all 64 codons of tables 1 and 2, the starts and the stops are NCBI's", () => {
    expect(code.TABLE_1).toBe(fixtures.code.table1);
    expect(code.TABLE_2).toBe(fixtures.code.table2);
    expect([...code.TABLE_1_STARTS].sort()).toEqual(fixtures.code.starts1);
    expect([...code.STOPS].sort()).toEqual(fixtures.code.stops1);
    expect(new Set(code.CODONS).size).toBe(64);
    // A few that everybody can look up.
    expect(["AUG", "ATG", "UGG", "UUU", "GAG", "GUG", "UAA", "UGA"].map((c) => code.aminoOf(c))).toEqual(["M", "M", "W", "F", "E", "V", "*", "*"]);
    for (const odd of ["AU", "AUGA", "NNN", "aug", "", null]) expect(code.aminoOf(odd)).toBe("");
  });
  test("20 amino acids: names, masses and hydropathy are Biopython's, and every codon belongs to one", () => {
    expect(Object.keys(code.AMINO_ACIDS).sort()).toEqual(Object.keys(fixtures.code.amino).sort());
    for (const [one, [three, mass, kd]] of Object.entries(fixtures.code.amino)) {
      const a = code.AMINO_ACIDS[one];
      expect(a.three).toBe(three);
      near(a.mass, mass, 0.002, one);
      expect(a.hydropathy, one).toBe(kd);
    }
    expect(Object.values(code.AMINO_ACIDS).reduce((n, a) => n + a.codons.length, 0) + code.STOPS.length).toBe(64);
    expect(Object.values(code.AMINO_ACIDS).filter((a) => a.essential).map((a) => a.one).sort().join("")).toBe("FHIKLMTVW");
  });
  test("mass and charge of 500 random proteins", () => {
    const r = drawer(303);
    for (const [length, mass, net] of fixtures.masses) {
      const p = Array.from({ length: 1 + r.below(120) }, () => "ACDEFGHIKLMNPQRSTVWY"[r.below(20)]).join("");
      expect(p).toHaveLength(length);
      near(code.proteinMass(p), mass, 0.11, p);
      expect(code.charge(p)).toBe(net);
    }
    expect(code.proteinMass("")).toBe(0);
  });
  test("one-letter changes of the 61 codons: 134 silent, 392 missense, 23 nonsense", () => {
    expect(code.substitutionCensus()).toEqual({ silent: 134, missense: 392, nonsense: 23, total: 549 });
  });
});

test.describe("from gene to protein", () => {
  test("4,000 random sequences in all six reading frames, as Biopython reads them", () => {
    const r = drawer(101);
    sameLines(Array.from({ length: 4000 }, () => {
      const seq = r.dna(1 + r.below(600));
      return [seq, ...dna.sixFrames(seq).map((f) => f.aminos)].join("|");
    }), fixtures.frames);
  });
  test("4,000 sequences with introns: either strand, spliced or not, every way to start", () => {
    const r = drawer(202);
    sameLines(Array.from({ length: 4000 }, () => {
      const exons = 1 + r.below(4);
      let seq = "";
      for (let i = 0; i < 2 * exons - 1; i += 1) {
        let part = r.dna(1 + r.below(60));
        if (i % 2) {
          part = part.toLowerCase();
          if (r.random() < 0.7) part = `gt${part}ag`;
        }
        seq += part;
      }
      const splice = r.random() < 0.75;
      const strand = "fr"[r.below(2)];
      const start = ["aug", "1", "2", "3"][r.below(4)];
      const g = dna.express(seq, { splice, strand, start });
      return [seq, Number(splice), strand, start, g.mrna, g.read?.protein ?? "", g.status].join("|");
    }), fixtures.express);
  });
  test("the examples: M-D-N-A-L-I-F-E, the first 30 amino acids of beta-globin, and one without a start", () => {
    expect(dna.express(EXAMPLES.first).read.protein).toBe("MDNALIFE");
    expect(dna.segments(EXAMPLES.first).filter((s) => s.intron).map((s) => s.rule)).toEqual(["gtag", "gtag"]);
    expect(dna.express(EXAMPLES.hbb)).toMatchObject({ status: "nostop", read: { protein: "MVHLTPEEKSAVTALWGKVNVDEVGGEALG" } });
    expect(dna.express(EXAMPLES.silent)).toMatchObject({ status: "nostart", read: null });
    for (const id of EXAMPLE_IDS) expect(dna.isSequence(EXAMPLES[id]), id).toBe(true);
  });
  test("the strands: complement twice is the same, the template pairs with the RNA, the map points home", () => {
    const r = drawer(1);
    for (let i = 0; i < 200; i += 1) {
      const seq = r.dna(1 + r.below(80));
      must(dna.reverseComplement(dna.reverseComplement(seq)) === seq, seq);
      const g = dna.express(`${seq}gtaagtag${seq}`);
      must([...g.mrna].every((b, k) => g.pre[g.map[k]] === b), `map ${seq}`);
      must(dna.transcribe(dna.complement(g.template)) === g.pre, `template ${seq}`);
    }
    // The tRNA for AUG carries CAU, read 5′ to 3′.
    expect(viewGene.anticodon("AUG")).toBe("CAU");
    expect(viewGene.anticodon("GAC")).toBe("GUC");
  });
  test("the steps of the animation: every codon once, in order, and never too many", () => {
    for (const seq of [...Object.values(EXAMPLES), "A", "ATG", "a".repeat(300) + "ATG" + "GCT".repeat(99)]) {
      const g = dna.express(seq);
      const steps = dna.timeline(g);
      expect(steps.filter((s) => "codon" in s).map((s) => s.codon)).toEqual((g.read?.codons ?? []).map((_, i) => i));
      const made = steps.filter((s) => s.kind === "transcribe").map((s) => s.made);
      expect(made.at(-1)).toBe(seq.length);
      expect(made.length).toBeLessThanOrEqual(dna.MAX_TRANSCRIBE_STEPS);
      const p = dna.phases(steps);
      expect([steps[p.dna].kind, steps[p.rna].kind, steps[p.mrna].kind]).toEqual(["dna", "transcribe", "mrna"]);
      expect(["stop", "stall", "nostart"]).toContain(steps[p.protein].kind);
    }
  });
  test("what is typed: spaces and digits are skipped, everything else is reported and never dropped", () => {
    expect(dna.parseDna(" 1 atgGCC\n61 taa\t")).toMatchObject({ ok: true, seq: "atgGCCtaa", skipped: 8, wasLower: false });
    expect(dna.parseDna("atgtaa")).toMatchObject({ ok: true, seq: "ATGTAA", wasLower: true });
    expect(dna.parseDna("ATGNCUX-é😀")).toMatchObject({ ok: false, reason: "letters", bad: 6, errors: [{ char: "N", at: 4 }, { char: "U", at: 6 }, { char: "X", at: 7 }, { char: "-", at: 8 }, { char: "é", at: 9 }] });
    expect(dna.parseDna("")).toMatchObject({ ok: false, reason: "empty" });
    expect(dna.parseDna("12 34")).toMatchObject({ ok: false, reason: "empty" });
    expect(dna.parseDna("A".repeat(600)).ok).toBe(true);
    expect(dna.parseDna("A".repeat(601))).toMatchObject({ ok: false, reason: "long", length: 601 });
    expect(dna.parseDna("A".repeat(dna.MAX_RAW + 1))).toMatchObject({ ok: false, reason: "long" });
    for (const odd of [null, undefined, 5, {}]) expect(dna.parseDna(odd).ok).toBe(false);
    expect([dna.isSequence("ACGT"), dna.isSequence("acgt"), dna.isSequence("ACGU"), dna.isSequence("A C"), dna.isSequence("A\n")]).toEqual([true, false, false, false, false]);
  });
  test("time at the size limit: a pasted text, every model and every change stay fast", () => {
    // Generous limits; what grows with the square of the text would pass them many times over.
    const timed = (limit, what, action) => {
      const from = performance.now();
      action();
      const spent = performance.now() - from;
      expect(spent, what).toBeLessThan(limit);
    };
    timed(300, "parse", () => {
      for (const raw of [" ".repeat(20000), "N".repeat(20000), "1 ".repeat(10000), "A".repeat(20000), "😀".repeat(10000), "a \n".repeat(6600)]) dna.parseDna(raw);
    });
    timed(100, "a megabyte is refused unread", () => dna.parseDna("ACGT\n".repeat(200000)));
    const worst = ["ATG".repeat(200), "A".repeat(600), "Aa".repeat(300), `ATG${"GCT".repeat(199)}`];
    timed(1500, "express and classify", () => {
      for (const seq of worst) {
        for (let i = 0; i < 25; i += 1) {
          dna.timeline(dna.express(seq));
          dna.sixFrames(seq.toUpperCase());
          mutations.classify(seq, mutations.toEdit(seq, { op: "rep", at: 1 + i, n: 12, times: 20 }));
        }
      }
    });
    timed(400, "links and storage", () => {
      parseHash(`#v=gene&${"x=1&".repeat(300)}`.slice(0, MAX_HASH));
      parseHash(`#v=gene&dna=${"A".repeat(1e6)}`);
      storage.parseOwn(`{"v":1,"list":[${"[".repeat(1e6)}`);
    });
    timed(1500, "80 reads, 2,000 families of 12, 60 genes", () => {
      lab.assemble(lab.makeReads(lab.readSource(1, true), { length: 40, count: 80, seed: 1 }).map((r) => r.text));
      cross.simulateFamilies("peas", "RrYy", "RrYy", { families: 2000, size: 12, seed: 1 });
      many.population({ genes: 60, env: 0.5, seed: 1 });
    });
  });
});

test.describe("mutations", () => {
  test("19,158 random changes are sorted as by the independent program, with the same proteins", () => {
    const r = drawer(404);
    const lines = [];
    const tally = {};
    for (let i = 0; i < 20000; i += 1) {
      const n = 6 + r.below(75);
      let seq = r.dna(n);
      if (r.random() < 0.8) {
        const p = r.below(Math.max(1, n - 8));
        seq = `${seq.slice(0, p)}ATG${seq.slice(p + 3)}`.slice(0, n);
        if (r.random() < 0.7) {
          const q = p + 3 * (1 + r.below(Math.max(1, Math.floor((n - p) / 3) - 1)));
          seq = `${seq.slice(0, q)}${["TAA", "TAG", "TGA"][r.below(3)]}${seq.slice(q + 3)}`.slice(0, n);
        }
      }
      const op = ["sub", "ins", "del", "rep"][r.below(4)];
      const at = 1 + r.below(n);
      const base = "ACGT"[r.below(4)];
      const ins = r.dna(1 + r.below(6));
      const k = 1 + r.below(6);
      const times = 1 + r.below(3);
      const edit = mutations.toEdit(seq, { op, at, base, ins, n: k, times });
      if (edit.error) continue;
      const { changed, kind, before, after } = mutations.classify(seq, edit);
      const told = kind === "same" || !before;
      tally[kind] = (tally[kind] ?? 0) + 1;
      lines.push([seq, op, at, base, ins, k, times, changed, kind, told ? "" : before.protein, told ? "" : (after?.protein ?? "")].join("|"));
    }
    expect(tally).toEqual(fixtures.mutations.tally);
    sameLines(lines, fixtures.mutations);
  });
  test("3,739 names (c. and p.) counted from the start codon", () => {
    const r = drawer(505);
    const lines = [];
    for (let k = 0; k < 5000; k += 1) {
      const body = Array.from({ length: 1 + r.below(12) }, () => ["GCT", "CTG", "AAA", "GAG", "TGG", "CCC", "TAT", "CGA", "TCA"][r.below(9)]).join("");
      const lead = r.dna(r.below(9)).replaceAll("ATG", "ACG").replaceAll("A", "C");
      const stop = ["TAA", "TAG", "TGA"][r.below(3)];
      const seq = `${lead}ATG${body}${stop}${r.dna(r.below(9))}`;
      const i = r.below(seq.length);
      const base = "ACGT"[r.below(4)];
      if (base === seq[i]) continue;
      const name = mutations.hgvs(seq, mutations.toEdit(seq, { op: "sub", at: i + 1, base }));
      lines.push(`${seq}|${i + 1}|${base}|${name.c}|${name.p ?? "-"}`);
    }
    sameLines(lines, fixtures.names);
  });
  test("the sickle-cell change: HBB c.20A>T, p.(Glu7Val), counted from the first methionine", () => {
    const { world } = make("mutate", { op: "sub", at: 20, base: "T" }, "hbb");
    expect(world.name).toMatchObject({ c: "c.20A>T", p: "p.(Glu7Val)", number: 7, old: "E", now: "V" });
    expect(world.result).toMatchObject({ kind: "missense", before: { protein: "MVHLTPEEKSAVTALWGKVNVDEVGGEALG" }, after: { protein: "MVHLTPVEKSAVTALWGKVNVDEVGGEALG" } });
    // The old count leaves out the methionine that is cut off: Glu6Val. The page says so.
    for (const lang of UI_LANGS) expect(fill(UI[lang].mutate.numberingOld, { n: world.name.number - 1 })).toContain("6");
  });
  test("every ready-made change does what its name says", () => {
    const kinds = Object.fromEntries(viewMutate.PRESETS.map(([id, example, change]) => [id, make("mutate", change, example).world.result.kind]));
    expect(kinds).toEqual({ sickle: "missense", hbsilent: "silent", stop: "nonsense", shift: "frameshift", three: "inframe", cag: "inframe", start: "startloss", readon: "stoploss", splice: "splice" });
  });
  test("edges of introns are never guessed at, and the middle of one is cut out", () => {
    const seq = "ATGGCTgtaaccttagGCTTAA"; // the intron is letters 7–16
    const kind = (o) => mutations.classify(seq, mutations.toEdit(seq, { base: "A", ins: "A", n: 1, times: 1, ...o }));
    for (const at of [7, 8, 15, 16]) expect(kind({ op: "sub", at, base: seq[at - 1] === "a" ? "C" : "A" }), String(at)).toMatchObject({ kind: "splice", after: null });
    for (const at of [9, 12, 14]) expect(kind({ op: "sub", at, base: "G" }).kind, String(at)).toBe("intron");
    expect(kind({ op: "del", at: 5, n: 4 }).kind).toBe("splice");
    expect(kind({ op: "ins", at: 6, ins: "GG" }).kind).toBe("splice");
    expect(kind({ op: "ins", at: 11, ins: "GG" })).toMatchObject({ kind: "intron", changed: "ATGGCTgtaacggcttagGCTTAA" });
    expect(kind({ op: "sub", at: 5, base: "A" })).toMatchObject({ kind: "missense" });
    // Written out as if nothing were spliced, the same letters are read.
    expect(mutations.classify(seq, mutations.toEdit(seq, { op: "sub", at: 8, base: "A" }), { splice: false }).kind).not.toBe("splice");
  });
  test("what cannot be judged is unknown: no start codon, or after the last whole codon of an open end", () => {
    const kind = (seq, o) => mutations.classify(seq, mutations.toEdit(seq, o));
    expect(kind("CCCTTT", { op: "sub", at: 2, base: "A" })).toMatchObject({ kind: "unknown", why: "nostart" });
    expect(kind("CCCTTT", { op: "sub", at: 2, base: "C" })).toMatchObject({ kind: "same" });
    expect(kind("ATGGCTTA", { op: "sub", at: 8, base: "C" })).toMatchObject({ kind: "unknown", why: "beyond" });
    // Whole codons repeated at the open end: longer, whatever follows.
    expect(kind("ATGGCTGCT", { op: "rep", at: 4, n: 3, times: 2 })).toMatchObject({ kind: "inframe", after: { protein: "MAAAA" } });
    for (const why of ["nostart", "beyond"]) for (const lang of UI_LANGS) expect(UI[lang].mutate.unknowns[why]).toBeTruthy();
  });
  test("impossible changes are refused, and the limits hold", () => {
    const o = { base: "A", ins: "A", n: 1, times: 1 };
    expect(mutations.toEdit("ATG", { ...o, op: "sub", at: 4 }).error).toBe("place");
    expect(mutations.toEdit("ATG", { ...o, op: "del", at: 2, n: 3 }).error).toBe("end");
    expect(mutations.toEdit("ATG", { ...o, op: "del", at: 1, n: 3 }).error).toBe("all");
    expect(mutations.toEdit("A".repeat(600), { ...o, op: "rep", at: 1, n: 12, times: 26 }).error).toBe("long");
    expect(mutations.toEdit("ATG", { ...o, op: "x", at: 1 }).error).toBeTruthy();
    for (const kind of mutations.CLASSES) for (const lang of UI_LANGS) expect(UI[lang].mutate.kinds[kind][0], kind).toBeTruthy();
  });
});

test.describe("copying and dividing", () => {
  test("replication: new strands pair with the old ones, grow only 5′ to 3′, and end as two whole copies", () => {
    for (const length of [1, 7, 8, 9, 32]) {
      const top = drawer(length).dna(length);
      const bottom = dna.complement(top);
      let last = null;
      for (let step = 0; step <= divide.forkSteps(length); step += 1) {
        const f = divide.fork(top, step);
        expect(f.leading).toBe(top.slice(0, f.open));
        f.lagging.forEach((x, i) => {
          if (!x) return;
          must(i < f.open, `only on open DNA: ${i} at ${step}`);
          must(x.base === (x.primer && bottom[i] === "T" ? "U" : bottom[i]), `pair ${i} at ${step}`);
        });
        for (const [k, piece] of f.fragments.entries()) {
          // Starts at its right end (5′) and is filled leftwards without holes.
          for (let i = piece.from; i < piece.to; i += 1) must(Boolean(f.lagging[i]) === i >= piece.to - piece.made, `piece ${k} at ${step}`);
          must(!last || piece.made >= last.fragments[k].made, `piece ${k} shrinks at ${step}`);
          must(!piece.joined || piece.made === piece.to - piece.from, `piece ${k} joined early`);
        }
        last = f;
      }
      expect(last.done).toBe(true);
      expect(last.leading).toBe(top);
      expect(last.lagging.map((x) => x.base).join("")).toBe(bottom);
      expect(last.lagging.some((x) => x.primer)).toBe(false);
    }
  });
  test("mitosis keeps everything; meiosis halves it, and every letter place is shared two and two", () => {
    for (const cell of divide.mitosis(4)) {
      expect(cell).toHaveLength(4);
      for (const [m, f] of cell) expect(`${m.join("")}${f.join("")}`).toBe("m".repeat(12) + "f".repeat(12));
    }
    for (let seed = 1; seed <= 500; seed += 1) {
      const { pairs, gametes } = divide.meiosis({ pairs: 4, crossing: seed % 2 === 0, seed });
      expect(gametes).toHaveLength(4);
      pairs.forEach(({ chromatids, crossings }, k) => {
        // The four sex cells together hold exactly the four chromatids.
        const all = (list) => list.map((c) => c.join("")).sort().join();
        must(all(gametes.map((g) => g[k])) === all(chromatids), `chromatids, seed ${seed}`);
        for (let i = 0; i < divide.LOCI; i += 1) must(gametes.filter((g) => g[k][i] === "m").length === 2, `two and two, seed ${seed}`);
        must(seed % 2 ? crossings.length === 0 : crossings.length > 0, `crossings, seed ${seed}`);
        for (const { a, b } of crossings) must(a < 2 && b >= 2, `between the two chromosomes of the pair, seed ${seed}`);
        if (seed % 2) for (const g of gametes) must(new Set(g[k]).size === 1, `whole chromosomes, seed ${seed}`);
        // At the centromere, cells 1 and 2 come from one end of the first division and 3 and 4 from the other.
        const [a, b, c, d] = gametes.map((g) => g[k][0]);
        if (seed % 2) must(a === b && c === d && a !== c, `ends, seed ${seed}`);
      });
    }
  });
  test("independent assortment: 8 combinations of 3 pairs are equally common (chi-square)", () => {
    const counts = {};
    for (let seed = 1; seed <= 4000; seed += 1) {
      const key = divide.meiosis({ pairs: 3, crossing: false, seed }).gametes[0].map((c) => c[0]).join("");
      counts[key] = (counts[key] ?? 0) + 1;
    }
    const shares = Object.fromEntries(["m", "f"].flatMap((a) => ["m", "f"].flatMap((b) => ["m", "f"].map((c) => [a + b + c, 1 / 8]))));
    const { p, df, status } = cross.fit(counts, shares, 4000);
    expect([status, df]).toEqual(["ok", 7]);
    expect(p).toBeGreaterThan(0.001);
    expect(divide.combinations(23)).toEqual({ cell: 8388608, child: 70368744177664 });
    expect(divide.combinations(1)).toEqual({ cell: 2, child: 4 });
  });
  test("the double helix is right-handed, with 10.5 pairs per turn and a narrow and a wide groove", () => {
    // Along +x the angle must grow counter-clockwise seen from +x: (y, z) turns from y towards z.
    for (const strand of [0, 1]) {
      const [a, b] = [backbone(0, strand), backbone(1, strand)];
      expect(a.y * b.z - a.z * b.y).toBeGreaterThan(0);
      const c = backbone(PER_TURN, strand);
      near(c.y, a.y, 1e-9);
      near(c.z, a.z, 1e-9);
    }
    expect(MINOR).toBeGreaterThan(0);
    expect(MINOR).toBeLessThan(Math.PI);
  });
});

test.describe("inheritance", () => {
  const share = (n, total) => {
    const gcd = (a, b) => (b ? gcd(b, a % b) : a);
    const d = gcd(n, total);
    return total === d ? String(n / d) : `${n / d}/${total / d}`;
  };
  test("every pair of parents for every trait: exact shares as when all gametes are laid out", () => {
    let pairs = 0;
    for (const trait of cross.TRAIT_IDS) {
      for (const m of cross.genotypes(trait, "mother")) {
        for (const f of cross.genotypes(trait, "father")) {
          const { phenotypes, genotypes, total } = cross.punnett(trait, m, f);
          expect(Object.fromEntries(Object.entries(phenotypes).map(([k, n]) => [k, share(n, total)]).sort()), `${trait} ${m} ${f}`).toEqual(fixtures.crosses[`${trait}:${m}:${f}`]);
          expect(Object.values(genotypes).reduce((a, b) => a + b, 0)).toBe(total);
          pairs += 1;
        }
      }
    }
    expect(pairs).toBe(Object.keys(fixtures.crosses).length);
    expect(cross.punnett("peas", "RrYy", "RrYy").phenotypes).toEqual({ roundYellow: 9, roundGreen: 3, wrinkledYellow: 3, wrinkledGreen: 1 });
    expect(cross.punnett("vision", "XNXn", "XNY").phenotypes).toEqual({ girlUsual: 1, girlCarrier: 1, boyUsual: 1, boyRg: 1 });
  });
  test("simulated families follow the shares: 60 crosses, chi-square, and the families the binomial", () => {
    let low = 0;
    let tests = 0;
    for (let seed = 1; seed <= 20; seed += 1) {
      for (const [trait, m, f] of [["flower", "Pp", "Pp"], ["peas", "RrYy", "RrYy"], ["vision", "XNXn", "XnY"]]) {
        const sim = cross.simulateFamilies(trait, m, f, { families: 2000, size: 4, seed });
        const { phenotypes, total } = cross.punnett(trait, m, f);
        const shares = Object.fromEntries(Object.entries(phenotypes).map(([k, n]) => [k, n / total]));
        expect(Object.values(sim.counts).reduce((a, b) => a + b, 0)).toBe(8000);
        expect(sim.focus.reduce((a, b) => a + b, 0)).toBe(2000);
        expect(sim.focus.reduce((sum, n, k) => sum + n * k, 0)).toBe(sim.counts[cross.TRAITS[trait].focus]);
        const wanted = Object.fromEntries(sim.focus.map((_, k) => [k, cross.binomial(4, k, shares[cross.TRAITS[trait].focus] ?? 0)]));
        for (const result of [cross.fit(sim.counts, shares, 8000), cross.fit(sim.focus, wanted, 2000)]) {
          if (result.status !== "ok") continue;
          tests += 1;
          if (result.p < 0.01) low += 1;
          expect(result.p).toBeGreaterThan(1e-5);
        }
      }
    }
    // About one in a hundred should be under 0.01.
    expect(tests).toBeGreaterThan(75);
    expect(low).toBeLessThanOrEqual(5);
    const again = { families: 50, size: 3, seed: 7 };
    expect(cross.simulateFamilies("flower", "Pp", "Pp", again)).toEqual(cross.simulateFamilies("flower", "Pp", "Pp", again));
  });
  test("chi-square tails and binomial shares are SciPy's", () => {
    for (const [x, df, p] of fixtures.statistics.chi2sf) close(cross.chiSquareTail(x, df), p, `chi2 ${x} ${df}`, 1e-8);
    for (const [n, k, p, value] of fixtures.statistics.binom) close(cross.binomial(n, k, p), value, `binom ${n} ${k} ${p}`);
    expect([cross.chiSquareTail(0, 1), cross.binomial(3, 0, 0), cross.binomial(3, 3, 1)]).toEqual([1, 1, 1]);
    // Too few children, or only one outcome: no p-value is given.
    expect(cross.fit({ a: 3, b: 1 }, { a: 0.75, b: 0.25 }, 4)).toMatchObject({ p: null, status: "few" });
    expect(cross.fit({ a: 4 }, { a: 1 }, 4)).toMatchObject({ p: null, status: "one" });
    // Mendel's first count from 1866, as every textbook gives it: 5,474 round and 1,850 wrinkled.
    near(cross.fit({ r: 5474, w: 1850 }, { r: 0.75, w: 0.25 }, 7324).x2, 0.263, 0.001);
  });
  test("blood groups: all 36 pairs of genotypes, and choices that stand for several", () => {
    for (const [pair, quarters] of Object.entries(fixtures.abo)) {
      const [m, f] = [pair.slice(0, 2), pair.slice(2)].map((g) => (g === "OO" ? "O" : g));
      expect(cross.bloodGroups(m, f).chances, pair).toEqual(quarters);
    }
    expect(cross.bloodGroups("A", "B")).toMatchObject({ possible: ["A", "B", "AB", "O"], chances: null });
    expect(cross.bloodGroups("AB", "O")).toMatchObject({ possible: ["A", "B"], chances: { A: 2, B: 2, AB: 0, O: 0 } });
    expect(cross.bloodGroups("O", "O").possible).toEqual(["O"]);
    expect(cross.bloodGroups("any", "any").possible).toEqual(["A", "B", "AB", "O"]);
  });
  test("family trees: 1,500 patterns and the puzzles against every possible set of genotypes", () => {
    const ids = trees.family([]).map((p) => p.id);
    const pick = (bits) => ids.filter((_, i) => (bits >> i) & 1);
    for (const [affected, hidden, fits] of fixtures.pedigrees.rows) {
      const people = trees.family(pick(affected), pick(hidden));
      expect(trees.MODES.map((m) => Number(trees.explain(people, m) !== null)).join(""), `${affected} ${hidden}`).toBe(fits);
    }
    for (const [id, modes] of Object.entries(fixtures.pedigrees.puzzles)) expect(trees.possibleModes(trees.PUZZLES[id]), id).toEqual(modes);
    expect(Object.keys(trees.PUZZLES)).toEqual(Object.keys(fixtures.pedigrees.puzzles));
  });
  test("an explanation really explains, and three people who clash really do", () => {
    for (let seed = 1; seed <= 150; seed += 1) {
      const people = trees.randomFamily(seed);
      const modes = trees.possibleModes(people);
      expect(modes.length, `seed ${seed}`).toBeGreaterThan(0);
      expect(modes.length).toBeLessThanOrEqual(3);
      for (const mode of trees.MODES) {
        const genes = trees.explain(people, mode);
        if (genes) {
          for (const p of people) {
            must(trees.shows(mode, p.sex, genes[p.id]) === p.shows, `${p.id} ${mode}, seed ${seed}`);
            must(!p.mother || trees.children(mode, p.sex, genes[p.mother], genes[p.father]).includes(genes[p.id]), `${p.id} inherits ${mode}, seed ${seed}`);
          }
        } else {
          const trio = trees.clash(people, mode);
          if (trio) expect(people.find((p) => p.id === trio[2])).toMatchObject({ mother: trio[0], father: trio[1] });
        }
      }
    }
  });
  test("many genes: the shares are the binomial, the curve SciPy's mixture, and the people follow it", () => {
    for (const [n, pmf] of Object.entries(fixtures.statistics.copies)) many.shares(Number(n)).forEach((p, k) => close(p, pmf[k], `${n} genes, ${k}`));
    for (const [key, expected] of Object.entries(fixtures.statistics.mixed)) {
      const [genes, env] = key.split(":").map(Number);
      const { bins } = many.population({ genes, env, seed: 1 });
      bins.forEach((b, i) => near(b.expected, expected[i], 0.001, `${key} bin ${i}`));
    }
    for (const env of [0, 0.5, 0.9]) {
      for (let seed = 1; seed <= 5; seed += 1) {
        const p = many.population({ genes: 10, env, seed });
        expect(p.bins.reduce((sum, b) => sum + b.count, 0)).toBe(many.PEOPLE);
        near(p.bins.reduce((sum, b) => sum + b.expected, 0), many.PEOPLE, 1e-6);
        near(p.mean, 0, 0.1);
        near(p.sd, 1, 0.07);
        const x2 = p.bins.filter((b) => b.expected >= 5).reduce((sum, b) => sum + (b.count - b.expected) ** 2 / b.expected, 0);
        expect(x2).toBeLessThan(60);
      }
    }
  });
});

test.describe("the laboratory", () => {
  test("PCR: the strands of 16 cycles as when every single one is followed", () => {
    fixtures.pcr.forEach(([all, original, long, exact], n) => expect(lab.strands(n), `cycle ${n}`).toEqual({ all, original, long, exact }));
    for (let n = 0; n <= 4; n += 1) {
      const flat = lab.molecules(n).flat();
      expect(flat).toHaveLength(2 ** (n + 1));
      expect([..."ole"].map((k) => flat.filter((x) => x === k).length)).toEqual(fixtures.pcr[n].slice(1));
    }
    expect(lab.copies(1, 30, 1)).toBe(2 ** 30);
    close(lab.copies(10, 20, 0.9), 10 * 1.9 ** 20, "90 percent");
  });
  test("enzymes cut where Biopython cuts, 300 pieces and the one on the gel", () => {
    for (const [name, site] of Object.entries(fixtures.enzymes.sites)) expect(lab.ENZYMES[name].site).toBe(site);
    const sets = Object.keys(fixtures.enzymes.gel).map((k) => k.split("+"));
    const r = drawer(707);
    sameLines(Array.from({ length: 300 }, () => {
      let seq = "";
      for (let k = r.below(6); k > 0; k -= 1) {
        seq += r.dna(r.below(40));
        seq += ["GAATTC", "GGATCC", "AAGCTT", "GAATTGGATTC"][r.below(4)];
      }
      seq += r.dna(1 + r.below(40));
      return [seq, ...sets.map((s) => lab.digest(seq, s).parts.join(","))].join("|");
    }), fixtures.enzymes);
    const gel = lab.gelDna();
    expect(createHash("sha256").update(gel).digest("hex")).toBe(fixtures.enzymes.gelSha256);
    for (const s of sets) expect(lab.digest(gel, s).parts, s.join()).toEqual(fixtures.enzymes.gel[s.join("+")]);
    expect(lab.digest(gel, []).parts).toEqual([3000]);
  });
  test("a gel: short pieces go further, always, and time only stretches it", () => {
    for (const minutes of [10, 45, 90]) for (let bp = 60; bp < 5000; bp += 37) must(lab.migration(bp, minutes) > lab.migration(bp + 37, minutes), `${bp} bp`);
    close(lab.migration(300, 90), 2 * lab.migration(300, 45), "twice the time");
    // Equal steps for equal ratios.
    close(lab.migration(100, 45) - lab.migration(200, 45), lab.migration(500, 45) - lab.migration(1000, 45), "ratios");
    expect(lab.migration(9000, 45)).toBe(0);
  });
  test("the trace: exactly one person fits, or nobody on the gel", () => {
    const answers = { 1: 0, 2: 0, 3: 0, none: 0 };
    const key = (sizes) => [0, 2, 4].map((i) => sizes.slice(i, i + 2).sort((a, b) => a - b).join()).join("|");
    for (let seed = 1; seed <= 400; seed += 1) {
      const { people, trace, answer } = lab.traceCase(seed);
      const fits = people.flatMap((p, i) => ([...p].sort().join() === [...trace].sort().join() ? [String(i + 1)] : []));
      expect(fits, `seed ${seed}`).toEqual(answer === "none" ? [] : [answer]);
      expect(new Set(people.map(key)).size).toBe(3);
      answers[answer] += 1;
    }
    for (const n of Object.values(answers)) expect(n).toBeGreaterThan(60);
  });
  test("sequencing: reads come from the source, and a joined piece is never called right when it is not", () => {
    const seen = {};
    for (let seed = 1; seed <= 200; seed += 1) {
      for (const [repeat, length, count] of [[false, 25, 24], [true, 16, 60], [false, 40, 80]]) {
        const source = lab.readSource(seed, repeat);
        const reads = lab.makeReads(source, { length, count, seed });
        for (const { from, text } of reads) must(source.startsWith(text, from), `read, seed ${seed}`);
        const contigs = lab.assemble(reads.map((r) => r.text));
        // Every read is inside a joined piece.
        for (const { text } of reads) must(contigs.some((c) => c.includes(text)), `lost read, seed ${seed}`);
        const verdict = lab.verdict(source, contigs);
        seen[verdict] = (seen[verdict] ?? 0) + 1;
        if (verdict === "complete") expect(contigs).toEqual([source]);
        if (verdict !== "wrong") for (const c of contigs) must(source.includes(c), `piece, seed ${seed}`);
        const depth = lab.coverage(source, reads);
        expect(depth.reduce((a, b) => a + b, 0)).toBe(reads.reduce((sum, r) => sum + r.text.length, 0));
      }
    }
    expect(Object.keys(seen).sort()).toEqual(expect.arrayContaining(["complete", "gaps", "wrong"]));
    expect(lab.assemble(["ACGTACGG", "TACGGTTA", "CGTACG"])).toHaveLength(2); // five letters in common are too few
    expect(lab.assemble(["CCACGTAC", "ACGTACGG"])).toEqual(["CCACGTACGG"]);
  });
  test("comparing people: twice the kinship of the family tree, and chance matches as exact as SciPy's logs", () => {
    for (const [id, steps, ways] of lab.RELATIVES) {
      const [a, b = 1] = fixtures.relatives[id].split("/").map(Number);
      expect(lab.sharedDna(steps, ways), id).toBe(a / b);
    }
    for (const [n, r, expected, any] of fixtures.matches) {
      const m = lab.chanceMatches(10 ** n, 10 ** -r);
      close(m.expected, expected, `${n} ${r}`);
      close(m.atLeastOne, any, `${n} ${r}`);
    }
  });
});

test.describe("the clock and numbers", () => {
  test("the same time gives the same place at any frame rate, and odd frames count for nothing", () => {
    for (const speed of SPEEDS) {
      const run = (dt) => {
        let pos = 0;
        for (let i = 0; i < Math.round(1000 / dt); i += 1) pos = advance(pos, dt, speed, 2, 1000);
        return pos;
      };
      close(run(10), run(50), `speed ${speed}`);
      close(run(50), 2 * speed, `speed ${speed}`);
    }
    for (const odd of [NaN, Infinity, -5, "9", null]) expect(frameTime(odd)).toBe(0);
    expect([frameTime(5000), advance(9.9, 100, 8, 5, 10), nextStep(2.4, 9), nextStep(9, 9)]).toEqual([100, 10, 3, 9]);
    expect(() => advance(0, 1, 3, 1, 1)).toThrow(RangeError);
    expect([parseSpeed("0.25"), parseSpeed("3"), parseSpeed(null), parseSpeed("1.0")]).toEqual([0.25, null, null, null]);
  });
  test("numbers as text in both languages, never NaN", () => {
    expect([fixed(1234.5, "en", 1), fixed(-3, "en")]).toEqual(["1,234.5", "−3"]);
    expect(fixed(1234.5, "sv", 1)).toMatch(/^1\s234,5$/);
    expect([percent(0.25, "en"), percent(0.25, "sv")]).toEqual(["25.0\u00a0%", "25,0\u00a0%"].map((x, i) => (percent(0.25, "en").includes("\u00a0") || i ? x : "25.0%")));
    for (const odd of [NaN, Infinity, undefined]) for (const f of [fixed, sig, percent]) expect(f(odd, "en")).not.toMatch(/NaN|Infinity|undefined/);
    expect(fill("{a} of {b} {c}", { a: 1, b: 0 })).toBe("1 of 0 {c}");
  });
  test("the names in the workshop stay inside the picture, from the first letter to the last", () => {
    let drawn = [];
    const target = { textAlign: "left", measureText: (words) => ({ width: String(words).length * 7 }) };
    target.fillText = (words, x) => drawn.push({ words, x, align: target.textAlign });
    const ctx = new Proxy(target, { get: (o, key) => (key in o ? o[key] : () => {}) });
    const seen = new Set();
    for (const example of ["first", "hbb"]) for (const lang of UI_LANGS) for (const w of [296, 366, 720]) {
      const world = viewGene.make({ ...defaults("gene") }, { seq: EXAMPLES[example] });
      const { polymerase, spliceosome } = UI[lang].gene;
      for (world.pos = 0; world.pos < world.count; world.pos += 0.5) {
        drawn = [];
        viewGene.draw({ ctx, w, h: 260 }, { world, t: UI[lang], calm: false });
        for (const { words, x, align } of drawn.filter((d) => d.words === polymerase || d.words === spliceosome)) {
          seen.add(words);
          const half = words.length * 3.5;
          must(align === "center" && x - half >= 0 && x + half <= w, `${words} at ${x} of ${w}, step ${world.pos}`);
        }
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
  test("the same seed gives the same draws, and they are even", () => {
    const [a, b] = [makeRandom(5), makeRandom(5)];
    const counts = Array(10).fill(0);
    for (let i = 0; i < 20000; i += 1) {
      const x = a();
      must(b() === x && x >= 0 && x < 1, `draw ${i}`);
      counts[Math.floor(x * 10)] += 1;
    }
    for (const n of counts) near(n, 2000, 200);
  });
});

test.describe("scenes and missions", () => {
  test("no scene ever shows a broken number, in either language and at every step", () => {
    const odd = /NaN|undefined|Infinity|null|\[object|\{\w+\}/;
    const variants = {
      gene: [{}, { strand: "r" }, { splice: false, start: "3" }], mutate: [{}, { op: "del", at: 80, n: 12 }, { op: "rep", at: 5, n: 12, times: 20 }, { op: "ins", at: 1, ins: "ACGTACGTACGT" }], copy: [{}], mitosis: [{ pairs: 1 }, { pairs: 4 }], meiosis: [{}, { pairs: 4, crossing: false, n: 1 }],
      cross: cross.TRAIT_IDS.map((trait) => ({ trait })).concat({ trait: "flower", mother: "PP", father: "PP", size: 1, families: 1 }), abo: [{}, { mother: "any", father: "O" }], pedigree: [{}, { puzzle: "p5" }, { puzzle: "random", seed: 9 }], many: [{}, { genes: 60, env: 90 }, { genes: 1 }],
      pcr: [{}, { start: 1000, eff: 50 }], gel: [{}, { EcoRI: false }, { show: "trace" }], reads: [{}, { length: 12, count: 4 }, { length: 40, count: 80, repeat: true }], crispr: [{}], compare: [{}, { people: 8, rare: 3 }, { people: 3, rare: 12 }],
    };
    expect(Object.keys(variants)).toEqual([...SCENES]);
    for (const scene of SCENES) {
      for (const change of variants[scene]) {
        for (const example of USES_DNA.includes(scene) ? [...EXAMPLE_IDS, "A", "TTTATG"] : ["first"]) {
          const state = make(scene, change, example);
          for (const lang of UI_LANGS) {
            const s = { ...state, t: UI[lang], lang, dnaName: "x", limits: state.world.limits, calm: true, turn: 0 };
            for (let pos = 0; pos <= (TIMED.includes(scene) ? state.world.count : 0); pos += 1) {
              state.world.pos = pos;
              const words = JSON.stringify([VIEWS[scene].look(s), VIEWS[scene].readings(s)]);
              must(!odd.test(words), () => `${scene} ${JSON.stringify(change)} ${example} ${lang} ${pos}: ${words.slice(0, 300)}`);
            }
          }
        }
      }
    }
  });
  test("ten missions, none solved by just opening a scene", () => {
    expect(MISSIONS).toHaveLength(10);
    expect(new Set(MISSION_IDS).size).toBe(10);
    for (const scene of SCENES) for (const example of USES_DNA.includes(scene) ? EXAMPLE_IDS : ["first"]) {
      if (scene === "gene" && example === "frames") continue; // see the next test
      expect(solvedBy(make(scene, {}, example)), `${scene} ${example}`).toEqual([]);
    }
    for (const lang of UI_LANGS) expect(Object.keys(UI[lang].missions).sort()).toEqual([...MISSION_IDS].sort());
  });
  test("every mission can be solved, and near misses do not count", () => {
    const solves = (id, state) => expect(solvedBy(state), id).toContain(id);
    const fails = (id, state) => expect(solvedBy(state), id).not.toContain(id);
    solves("own", make("gene", {}, "ATGGCTGCTGCTGCTTAA"));
    fails("own", make("gene", {}, "ATGGCTGCTGCTTAA"));
    fails("own", make("gene", {}, "ATGGCTGCTGCTGCT"));
    fails("hidden", make("gene", {}, "frames"));
    const ways = ["f", "r"].flatMap((strand) => ["aug", "1", "2", "3"].map((start) => make("gene", { strand, start }, "frames"))).filter((s) => solvedBy(s).includes("hidden"));
    expect(ways.length).toBeGreaterThan(0);
    solves("silent", make("mutate", { op: "sub", at: 18, base: "C" }, "hbb"));
    fails("silent", make("mutate", { op: "sub", at: 18, base: "T" }, "hbb"));
    solves("sickle", make("mutate", { op: "sub", at: 20, base: "T" }, "hbb"));
    fails("sickle", make("mutate", { op: "sub", at: 20, base: "C" }, "hbb"));
    solves("exact", make("mutate", { op: "del", at: 19, n: 3 }, "hbb"));
    fails("exact", make("mutate", { op: "del", at: 19, n: 6 }, "hbb"));
    solves("four", make("cross", { trait: "peas", mother: "RrYy", father: "rryy" }));
    fails("four", make("cross", { trait: "peas", mother: "RrYy", father: "RrYy" }));
    const seeds = Array.from({ length: 30 }, (_, i) => make("cross", { families: 2000, size: 12, seed: i + 1 })).filter((s) => solvedBy(s).includes("ratio"));
    expect(seeds.length).toBeGreaterThan(15);
    const tree = make("pedigree", { puzzle: "p1" });
    tree.world.checked = true;
    tree.world.guess = new Set(["AD"]);
    fails("tree", tree);
    tree.world.guess = new Set(["AR", "AD"]);
    solves("tree", tree);
    const trace = make("gel", { show: "trace" });
    trace.world.guess = trace.world.answer;
    solves("trace", trace);
    expect(Array.from({ length: 40 }, (_, i) => make("reads", { repeat: true, length: 16, count: 60, seed: i + 1 })).some((s) => solvedBy(s).includes("fooled"))).toBe(true);
  });
});

test.describe("links and storage", () => {
  test("every state is written and read back", () => {
    const r = drawer(9);
    for (const scene of SCENES) {
      for (let i = 0; i < 60; i += 1) {
        const settings = settle(scene, Object.fromEntries(Object.entries(SPECS[scene]).map(([key, spec]) => [key, spec.type === "flag" ? r.random() < 0.5 : spec.type === "pick" ? spec.options[r.below(spec.options.length)] : spec.type === "dna" ? r.dna(1 + r.below(spec.max)) : spec.min + spec.step * r.below(Math.floor((spec.max - spec.min) / spec.step) + 1)])));
        const bench = i % 2 ? { example: EXAMPLE_IDS[i % EXAMPLE_IDS.length] } : { seq: `${r.dna(1 + r.below(300))}acgt${r.dna(200)}` };
        const hash = formatHash(scene, settings, bench) || `#v=${scene}`;
        expect(hash.length).toBeLessThanOrEqual(MAX_HASH);
        const back = parseHash(hash);
        expect(back, hash).toMatchObject({ scene, invalid: [], settings });
        if (USES_DNA.includes(scene)) expect(back.dna ?? { example: "first" }).toEqual(bench);
      }
    }
    expect(formatHash("gene", defaults("gene"), { example: "first" })).toBe("");
  });
  test("hostile values are rejected one by one and reported, and the rest is used", () => {
    expect(parseHash("#v=cross&trait=peas&mother=XnY&father=RrYy&families=1e3&seed=5")).toMatchObject({ scene: "cross", invalid: expect.arrayContaining(["mother", "families"]), settings: { trait: "peas", father: "RrYy", seed: 5, families: 60 } });
    for (const [hash, bad] of [["v=gene&dna=ATGU", "dna"], ["v=gene&dna=", "dna"], ["v=gene&dna=acgt", "dna"], ["v=gene&ex=__proto__", "ex"], ["v=gene&splice=yes", "splice"], ["v=mutate&at=0", "at"], ["v=mutate&at=601", "at"], ["v=mutate&ins=ACGTACGTACGTA", "ins"], ["v=mutate&op=constructor", "op"], ["v=many&env=7", "env"], ["v=pcr&dna=ATG", "dna"], ["v=abo&mother=-1", "mother"], ["v=gel&x%3Cb%3E=1", "x?b?"]]) expect(parseHash(`#${hash}`).invalid, hash).toEqual([bad]);
    expect(parseHash("#v=nope")).toMatchObject({ scene: null, invalid: ["v"] });
    expect(parseHash(`#v=gene&dna=${"A".repeat(600)}`).dna.seq).toHaveLength(600);
    expect(parseHash(`#v=gene&dna=${"A".repeat(601)}`)).toMatchObject({ dna: null, invalid: ["dna"] });
    for (const odd of [null, undefined, 5, "", "#quiz"]) expect(parseHash(odd).plain).toBe(true);
    expect([plainTarget("#quiz"), plainTarget("#a b"), plainTarget("#<x>")]).toEqual(["quiz", null, null]);
  });
  test("own sequences are written and read back; a bad list is corrupt, and a full one pushes nothing out", () => {
    let list = [];
    for (let i = 0; i < storage.MAX_OWN; i += 1) list = storage.putOwn(list, `k${i}`, "ACGT".repeat(150));
    expect(storage.putOwn(list, "k9", "ACGT")).toBe(null);
    expect(storage.putOwn(list, "k3", "TTT").map((e) => e.seq.length)).toEqual([600, 600, 600, 3, 600, 600, 600, 600]);
    expect(storage.formatOwn(list).length).toBeLessThan(storage.MAX_STORED);
    expect(storage.parseOwn(storage.formatOwn(list))).toEqual({ status: "ok", list });
    expect(storage.parseOwn(null)).toEqual({ status: "none", list: [] });
    for (const bad of ["", "{", "[]", '{"v":2,"list":[]}', '{"v":1,"list":{}}', '{"v":1,"list":[{"id":"a","seq":"XYZ"}]}', '{"v":1,"list":[{"id":"A b","seq":"ACGT"}]}', '{"v":1,"list":[{"id":"a","seq":"ACGT"},{"id":"a","seq":"AC"}]}', "x".repeat(storage.MAX_STORED + 1)]) expect(storage.parseOwn(bad).status, bad.slice(0, 40)).toBe("corrupt");
  });
  test("progress is written and read back; another shape is corrupt", () => {
    for (const key of Object.values(storage.KEYS)) expect(key.startsWith("sites.dna-lab.")).toBe(true);
    const progress = { answers: { q1: 1 }, solved: ["silent"] };
    expect(storage.parseProgress(storage.formatProgress(progress))).toEqual({ status: "ok", progress });
    expect(storage.parseProgress(null)).toEqual({ status: "none", progress: storage.emptyProgress() });
    for (const bad of ["", "{", "[]", "null", '{"v":2,"answers":{},"solved":[]}', '{"v":1,"answers":[],"solved":[]}', 5]) expect(storage.parseProgress(bad).status, String(bad)).toBe("corrupt");
    expect(storage.parseProgress('{"v":1,"answers":{"q1":9,"q2":"1","zz":0,"q3":0},"solved":["silent","x",3]}').progress).toEqual({ answers: { q3: 0 }, solved: ["silent"] });
    expect([storage.parseFlag("1", false), storage.parseFlag("0", true), storage.parseFlag("x", true)]).toEqual([true, false, true]);
    expect(storage.score({ q1: QUESTIONS[0].answer, q2: (QUESTIONS[1].answer + 1) % 3 })).toEqual({ answered: 2, correct: 1, total: 12 });
  });
});

test.describe("content", () => {
  const shape = (value) => (Array.isArray(value) ? value.map(shape) : value !== null && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)])) : typeof value);
  const texts = (value, path = "") => (typeof value === "string" ? [[path, value]] : value === null || typeof value !== "object" ? [] : Object.entries(value).flatMap(([k, v]) => texts(v, `${path}.${k}`)));
  const holes = (text) => (text.match(/\{\w+\}/g) ?? []).sort();

  test("both languages have the same keys and places to fill in, and the same numbers", () => {
    expect(shape(UI.sv)).toEqual(shape(UI.en));
    const en = Object.fromEntries(texts(UI.en));
    // Digits as they stand: 8,388,608 and 8 388 608 are the same number, and so are 3.4 and 3,4.
    // Blood group O is written 0 in Swedish, so a 0 that stands alone is left out.
    const numbers = (text) => (text.replace(/(?<![\d,.\s]|\d )0(?![\d,.])|\s0(?![\d,.]\d|\d)/g, "").replace(/(\d)[,.\s](?=\d)/g, "$1").match(/\d+/g) ?? []).sort();
    for (const [path, text] of texts(UI.sv)) {
      expect(Boolean(text.trim()), path).toBe(Boolean(en[path].trim()));
      expect(holes(text), path).toEqual(holes(en[path]));
      if (!path.startsWith(".abo.")) expect(numbers(text), `${path}: ${text} / ${en[path]}`).toEqual(numbers(en[path]));
      expect(`${text}${en[path]}`, path).not.toMatch(/undefined|TODO|lorem/i);
      expect(text, `${path}: decimal comma`).not.toMatch(/\d\.\d/);
    }
    for (const list of [NUMBERS, MYTHS, HISTORY, QUESTIONS]) {
      for (const x of list) {
        expect(shape(x.sv), JSON.stringify(x.en).slice(0, 60)).toEqual(shape(x.en));
        const [a, b] = [x.en, x.sv].map((v) => numbers(texts(v).map(([, s]) => s).join(" | ")));
        expect(b, JSON.stringify(x.sv)).toEqual(a);
      }
    }
  });
  test("every scene, trait, enzyme, way of inheriting and page part has words", () => {
    for (const t of Object.values(UI)) {
      for (const scene of SCENES) expect(t.scenes[scene].name && t.scenes[scene].label && t.model[scene], scene).toBeTruthy();
      for (const mode of trees.MODES) expect(t.pedigree.modes[mode].length).toBeGreaterThan(1);
      for (const one of Object.keys(code.AMINO_ACIDS)) expect(t.amino[one], one).toBeTruthy();
      for (const id of EXAMPLE_IDS) expect(t.examples[id].every(Boolean)).toBe(true);
      expect(t.mitosis.stages).toBeTruthy();
      for (const [stages, words] of [[divide.MITOSIS, t.mitosis.stages], [divide.MEIOSIS, t.meiosis.stages]]) for (const s of stages) expect(words[s].every(Boolean), s).toBe(true);
    }
    const html = read("index.html");
    for (const [, key] of html.matchAll(/data-i18n(?:-label)?="(\w+)"/g)) for (const lang of UI_LANGS) expect(typeof UI[lang][key], `${lang} ${key}`).toBe("string");
  });
  test("no advice about anyone's health: it says so, and points to 1177 and genetic counselling", () => {
    expect(UI.en.adviceNote).toMatch(/1177/);
    expect(UI.sv.adviceNote).toMatch(/1177/);
    expect(UI.en.adviceNote).toMatch(/genetic counsel/i);
    expect(UI.sv.adviceNote).toMatch(/genetisk vägledning/i);
    const all = JSON.stringify([UI, NUMBERS, MYTHS, HISTORY, QUESTIONS, TERMS]);
    expect(all).not.toMatch(/you should (take|stop|start|get tested)|your risk is|din risk är|du bör (ta|sluta|testa dig)/i);
  });
  test("ten numbers, ten myths, history, quiz and glossary are complete, with sources that exist", () => {
    expect([NUMBERS.length, MYTHS.length, QUESTIONS.length]).toEqual([10, 10, 12]);
    expect(HISTORY.length).toBeGreaterThanOrEqual(10);
    expect(JSON.stringify(HISTORY)).toContain("Rosalind Franklin");
    for (const x of [...NUMBERS, ...MYTHS, ...HISTORY]) {
      const from = [x.src].flat();
      expect(from.length).toBeGreaterThan(0);
      for (const id of from) expect(getSource(id), id).toBeTruthy();
    }
    for (const q of QUESTIONS) {
      expect(getSource(q.src), q.id).toBeTruthy();
      expect(q.answer).toBeLessThan(q.en.options.length);
      for (const lang of UI_LANGS) expect(new Set(q[lang].options).size).toBe(q[lang].options.length);
    }
    for (const n of [0, 1, 2]) expect(QUESTIONS.filter((q) => q.answer === n).length).toBeGreaterThanOrEqual(3);
    expect(TERMS.length).toBeGreaterThanOrEqual(35);
    expect(new Set(TERMS.map((x) => x.id)).size).toBe(TERMS.length);
    for (const lang of UI_LANGS) {
      for (const x of TERMS) expect(x[lang].term && x[lang].text, x.id).toBeTruthy();
      expect(searchTerms("", lang)).toHaveLength(TERMS.length);
      expect(searchTerms("CRISPR", lang).length).toBeGreaterThan(0);
      expect(searchTerms("(.*", lang)).toEqual([]);
    }
  });
  test("sources: unique, https, marked with how they were seen, and every one is used", () => {
    expect(new Set(SOURCES.map((s) => s.id)).size).toBe(SOURCES.length);
    expect(Object.keys(SCENE_SOURCES)).toEqual([...SCENES]);
    const used = new Set([...Object.values(SCENE_SOURCES).flat(), ...[...NUMBERS, ...MYTHS, ...HISTORY, ...QUESTIONS].flatMap((x) => x.src), "v1177"]);
    for (const id of used) expect(getSource(id), id).toBeTruthy();
    for (const s of SOURCES) {
      expect(isSafeUrl(s.url), s.id).toBe(true);
      expect(HOW).toContain(s.how);
      expect(used.has(s.id), `${s.id} is used`).toBe(true);
    }
    for (const bad of ["javascript:alert(1)", "http://example.com", "https://a@example.com/", "x", null]) expect(isSafeUrl(bad)).toBe(false);
  });
  test("the language: a valid stored choice, then the browser, then English", () => {
    expect(pickUiLang("sv", ["en"])).toBe("sv");
    expect(pickUiLang("xx", ["fr", "sv-FI", "en"])).toBe("sv");
    expect(pickUiLang(null, [])).toBe("en");
    expect(pickUiLang({}, null)).toBe("en");
  });
});

test.describe("version tokens", () => {
  test("every own script and style URL carries the current token", () => {
    const token = computeToken();
    const all = references();
    expect(all.length).toBeGreaterThan(20);
    const stale = all.filter((ref) => ref.token !== token).map((ref) => `${ref.file} → ${ref.target} (${ref.token})`);
    expect(stale, "stale tokens: run node sites/dna-lab/tests/version.mjs --write").toEqual([]);
  });
  test("every script is reachable from index.html", () => {
    const all = references();
    const seen = new Set(["app.js"]);
    for (const file of seen) for (const ref of all.filter((r) => r.file === file)) seen.add(ref.target.replace("./", ""));
    expect([...seen].sort()).toEqual(assetFiles().filter((name) => name.endsWith(".js")));
    expect(all.filter((r) => r.file === "index.html").map((r) => r.target).sort()).toEqual(["app.js", "style.css"]);
  });
});

test.describe("static rules", () => {
  const scripts = assetFiles().filter((name) => name.endsWith(".js"));

  test("no innerHTML, eval, network calls or inline styles in the page's code", () => {
    for (const name of scripts) {
      expect(read(name).match(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|importScripts|\.cssText|setAttribute\(\s*["']style/g) ?? [], name).toEqual([]);
    }
    const html = read("index.html");
    expect(html).toContain(`content="default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'"`);
    expect(html).not.toMatch(/\sstyle=|<style|\son\w+=|https?:\/\//);
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('href="../../"');
    for (const site of ["evolution-sim", "life-on-earth", "human-body"]) for (const lang of UI_LANGS) expect(UI[lang].more.map((m) => m[0])).toContain(`../${site}/`);
    expect(read("style.css")).not.toMatch(/url\(|@import|scroll-behavior/);
  });
  test("storage is only touched in app.js, inside try/catch", () => {
    for (const name of scripts.filter((n) => n !== "app.js")) expect(/[^.\w]localStorage\.|sessionStorage|document\.cookie/.test(read(name)), name).toBe(false);
    const app = read("app.js");
    expect(app.match(/localStorage/g)).toHaveLength(2);
    // As booleans: a failed match on a whole file would print the file.
    expect(/try \{\s*return window\.localStorage\.getItem\(key\);\s*\} catch/.test(app)).toBe(true);
    expect(/try \{\s*window\.localStorage\.setItem\(key, value\);/.test(app)).toBe(true);
    expect(/sessionStorage|document\.cookie/.test(app)).toBe(false);
  });
  test("site.json describes the site", () => {
    const meta = JSON.parse(read("site.json"));
    expect([meta.title, meta.status]).toEqual(["DNA Lab", "done"]);
    expect(meta.tags).toEqual(["biology", "genetics", "education", "simulation", "bilingual"]);
  });
});
