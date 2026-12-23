// Crosses: gametes, Punnett squares by exact counting, simulated families and how well they fit. Pure.
import { makeRandom } from "./prng.js?v=a922cbabc8";

// A genotype is a text such as "Pp", "CrCw", "NnYy" or, for the X-linked trait, "XNXn" or "XnY".
// loci: per gene the genotypes a parent can have, each as [allele, allele].
const auto = (big, small) => ({ [big + big]: [big, big], [big + small]: [big, small], [small + small]: [small, small] });
const X = { mother: { XNXN: ["XN", "XN"], XNXn: ["XN", "Xn"], XnXn: ["Xn", "Xn"] }, father: { XNY: ["XN", "Y"], XnY: ["Xn", "Y"] } };
const same = (loci) => ({ mother: loci, father: loci });
/** rank: the order the alleles are written in. pheno(genotypes) names the phenotype. focus is the one that is counted per family. */
export const TRAITS = Object.freeze({
  flower: { genes: [same(auto("P", "p"))], rank: ["P", "p"], phenotypes: ["purple", "white"], pheno: ([g]) => (g.includes("P") ? "purple" : "white"), focus: "white", start: ["Pp", "Pp"] },
  snap: { genes: [same(auto("R", "W"))], rank: ["R", "W"], phenotypes: ["red", "pink", "whiteSnap"], pheno: ([g]) => ({ RR: "red", RW: "pink", WW: "whiteSnap" })[g], focus: "pink", start: ["RW", "RW"] },
  blood: { genes: [same(auto("A", "B"))], rank: ["A", "B"], phenotypes: ["bloodA", "bloodAB", "bloodB"], pheno: ([g]) => ({ AA: "bloodA", AB: "bloodAB", BB: "bloodB" })[g], focus: "bloodAB", start: ["AB", "AB"] },
  recessive: { genes: [same(auto("N", "n"))], rank: ["N", "n"], phenotypes: ["none", "carrier", "condition"], pheno: ([g]) => ({ NN: "none", Nn: "carrier", nn: "condition" })[g], focus: "condition", start: ["Nn", "Nn"] },
  vision: { genes: [X], rank: ["XN", "Xn", "Y"], phenotypes: ["girlUsual", "girlCarrier", "girlRg", "boyUsual", "boyRg"], pheno: ([g]) => ({ XNXN: "girlUsual", XNXn: "girlCarrier", XnXn: "girlRg", XNY: "boyUsual", XnY: "boyRg" })[g], focus: "boyRg", start: ["XNXn", "XNY"] },
  peas: { genes: [same(auto("R", "r")), same(auto("Y", "y"))], rank: ["R", "r", "Y", "y"], phenotypes: ["roundYellow", "roundGreen", "wrinkledYellow", "wrinkledGreen"], pheno: ([g, h]) => (g.includes("R") ? "round" : "wrinkled") + (h.includes("Y") ? "Yellow" : "Green"), focus: "wrinkledGreen", start: ["RrYy", "RrYy"] },
});
export const TRAIT_IDS = Object.freeze(Object.keys(TRAITS));

/** The genotypes a parent can have. */
export function genotypes(trait, parent) {
  return TRAITS[trait].genes.reduce((list, gene) => list.flatMap((start) => Object.keys(gene[parent]).map((g) => start + g)), [""]);
}
function allelesOf(trait, parent, genotype) {
  let rest = genotype;
  return TRAITS[trait].genes.map((gene) => {
    const key = Object.keys(gene[parent]).find((g) => rest.startsWith(g));
    rest = rest.slice(key.length);
    return gene[parent][key];
  });
}
/** The gametes of a parent, all equally likely: 2 for one gene, 4 for two genes. Each is a list of alleles. */
export function gametes(trait, parent, genotype) {
  return allelesOf(trait, parent, genotype).reduce((list, pair) => list.flatMap((start) => pair.map((allele) => [...start, allele])), [[]]);
}
function join(trait, a, b) {
  const { rank, pheno } = TRAITS[trait];
  const parts = a.map((allele, i) => [allele, b[i]].sort((x, y) => rank.indexOf(x) - rank.indexOf(y)).join(""));
  return { genotype: parts.join(""), phenotype: pheno(parts) };
}
const tally = (list) => {
  const out = {};
  for (const key of list) out[key] = (out[key] ?? 0) + 1;
  return out;
};
/** The square: rows are the mother’s gametes, columns the father’s; and exact counts out of `total`. */
export function punnett(trait, mother, father) {
  const rows = gametes(trait, "mother", mother);
  const columns = gametes(trait, "father", father);
  const cells = rows.map((row) => columns.map((column) => join(trait, row, column)));
  const flat = cells.flat();
  return { rows: rows.map((g) => g.join("")), columns: columns.map((g) => g.join("")), cells, total: flat.length, genotypes: tally(flat.map((c) => c.genotype)), phenotypes: tally(flat.map((c) => c.phenotype)) };
}

export const MAX_FAMILIES = 2000;
/**
 * Families where every child gets one random gamete from each parent. Returns { counts (per
 * phenotype), focus: [number of families with 0, 1, … children of the focus phenotype], first: [the
 * phenotypes of the first children] }.
 */
export function simulateFamilies(trait, mother, father, { families, size, seed }) {
  const random = makeRandom(seed);
  const square = punnett(trait, mother, father);
  const counts = Object.fromEntries(TRAITS[trait].phenotypes.map((p) => [p, 0]));
  const focus = Array(size + 1).fill(0);
  const first = [];
  for (let i = 0; i < families; i += 1) {
    let hits = 0;
    for (let k = 0; k < size; k += 1) {
      const row = Math.floor(random() * square.rows.length);
      const column = Math.floor(random() * square.columns.length);
      const { phenotype } = square.cells[row][column];
      counts[phenotype] += 1;
      if (phenotype === TRAITS[trait].focus) hits += 1;
      if (first.length < 240) first.push(phenotype);
    }
    focus[hits] += 1;
  }
  return { counts, focus, first, children: families * size };
}

/* --- Statistics ------------------------------------------------------------------------------------------- */
const LANCZOS = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
export function logGamma(x) {
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  let sum = 0.99999999999980993;
  LANCZOS.forEach((c, i) => (sum += c / (x + i)));
  const t = x + LANCZOS.length - 1.5;
  return 0.5 * Math.log(2 * Math.PI) + (x - 0.5) * Math.log(t) - t + Math.log(sum);
}
/** The chance that a chi-square with df degrees of freedom is at least x (upper incomplete gamma function). */
export function chiSquareTail(x, df) {
  if (!(x > 0)) return 1;
  const [a, z] = [df / 2, x / 2];
  const front = Math.exp(a * Math.log(z) - z - logGamma(a));
  if (z < a + 1) {
    let term = 1 / a;
    let sum = term;
    for (let n = 1; n < 500 && Math.abs(term) > Math.abs(sum) * 1e-16; n += 1) sum += term *= z / (a + n);
    return Math.max(0, 1 - sum * front);
  }
  let b = z + 1 - a;
  let c = 1e300;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 500; i += 1) {
    const an = -i * (i - a);
    b += 2;
    d = 1 / (an * d + b);
    c = b + an / c;
    h *= d * c;
    if (Math.abs(d * c - 1) < 1e-15) break;
  }
  return front * h;
}
export const MIN_EXPECTED = 5;
/**
 * How well counts fit the expected shares. Returns { x2, df, p, status }: status is "ok", "one" (only
 * one outcome is possible, nothing to test) or "few" (an expected count under 5: the test cannot be trusted).
 */
export function fit(counts, shares, total) {
  const keys = Object.keys(shares).filter((k) => shares[k] > 0);
  let x2 = 0;
  let least = Infinity;
  for (const key of keys) {
    const expected = shares[key] * total;
    least = Math.min(least, expected);
    if (expected > 0) x2 += ((counts[key] ?? 0) - expected) ** 2 / expected;
  }
  const df = keys.length - 1;
  if (df < 1) return { x2: 0, df: 0, p: null, status: "one" };
  if (least < MIN_EXPECTED) return { x2, df, p: null, status: "few" };
  return { x2, df, p: chiSquareTail(x2, df), status: "ok" };
}
/** The chance of exactly k hits in n tries. */
export function binomial(n, k, p) {
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  let ways = 1;
  for (let i = 1; i <= k; i += 1) ways = (ways * (n - k + i)) / i;
  return ways * p ** k * (1 - p) ** (n - k);
}

/* --- Blood groups --------------------------------------------------------------------------------------------- */
export const GROUPS_ABO = Object.freeze(["A", "B", "AB", "O"]);
const GROUP_OF = { AA: "A", AO: "A", BB: "B", BO: "B", AB: "AB", OO: "O" };
/** What can be chosen for a parent, and the genotypes it may stand for. */
export const ABO_CHOICES = Object.freeze({ A: ["AA", "AO"], AA: ["AA"], AO: ["AO"], B: ["BB", "BO"], BB: ["BB"], BO: ["BO"], AB: ["AB"], O: ["OO"], any: ["AA", "AO", "BB", "BO", "AB", "OO"] });
/** Returns { possible: groups a child can have, chances: { group: quarters } or null when a genotype is not known, pairs }. */
export function bloodGroups(mother, father) {
  const pairs = ABO_CHOICES[mother].flatMap((m) => ABO_CHOICES[father].map((f) => {
    const quarters = { A: 0, B: 0, AB: 0, O: 0 };
    for (const a of m) for (const b of f) quarters[GROUP_OF[[a, b].sort().join("")]] += 1;
    return { mother: m, father: f, quarters };
  }));
  return { possible: GROUPS_ABO.filter((g) => pairs.some((p) => p.quarters[g])), chances: pairs.length === 1 ? pairs[0].quarters : null, pairs };
}
