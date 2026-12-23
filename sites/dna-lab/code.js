// The genetic code (NCBI table 1, "standard") and the 20 amino acids. Pure data and lookups.
export const BASES = "TCAG"; // the order NCBI uses in its tables
/** NCBI translation table 1: one letter per codon, TTT, TTC, TTA … GGG; * is a stop. */
export const TABLE_1 = "FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG";
/** Table 2, the code of the mitochondria of vertebrates: four codons mean something else. */
export const TABLE_2 = "FFLLSSSSYY**CCWWLLLLPPPPHHQQRRRRIIMMTTTTNNKKSS**VVVVAAAADDEEGGGG";
/** Codons that table 1 lists as possible starts. The lab only starts at ATG (AUG). */
export const TABLE_1_STARTS = Object.freeze(["TTG", "CTG", "ATG"]);

const place = (base) => BASES.indexOf(base === "U" ? "T" : base);
/** The amino acid of a codon written in capitals with T or U; "" when it is not a codon. */
export function aminoOf(codon, table = TABLE_1) {
  if (typeof codon !== "string" || codon.length !== 3) return "";
  const [a, b, c] = [place(codon[0]), place(codon[1]), place(codon[2])];
  return a < 0 || b < 0 || c < 0 ? "" : table[16 * a + 4 * b + c];
}
/** All 64 codons (with T) in the order of the table. */
export const CODONS = Object.freeze(Array.from({ length: 64 }, (_, i) => BASES[i >> 4] + BASES[(i >> 2) & 3] + BASES[i & 3]));

// letter: [three letters, average mass of the free amino acid in g/mol, Kyte–Doolittle hydropathy, group, essential for adults]
const AMINO = {
  A: ["Ala", 89.0932, 1.8, "nonpolar", false], R: ["Arg", 174.201, -4.5, "positive", false], N: ["Asn", 132.1179, -3.5, "polar", false],
  D: ["Asp", 133.1027, -3.5, "negative", false], C: ["Cys", 121.1582, 2.5, "polar", false], Q: ["Gln", 146.1445, -3.5, "polar", false],
  E: ["Glu", 147.1293, -3.5, "negative", false], G: ["Gly", 75.0666, -0.4, "nonpolar", false], H: ["His", 155.1546, -3.2, "positive", true],
  I: ["Ile", 131.1729, 4.5, "nonpolar", true], L: ["Leu", 131.1729, 3.8, "nonpolar", true], K: ["Lys", 146.1876, -3.9, "positive", true],
  M: ["Met", 149.2113, 1.9, "nonpolar", true], F: ["Phe", 165.1891, 2.8, "nonpolar", true], P: ["Pro", 115.1305, -1.6, "nonpolar", false],
  S: ["Ser", 105.0926, -0.8, "polar", false], T: ["Thr", 119.1192, -0.7, "polar", true], W: ["Trp", 204.2252, -0.9, "nonpolar", true],
  Y: ["Tyr", 181.1885, -1.3, "polar", false], V: ["Val", 117.1463, 4.2, "nonpolar", true],
};
export const AMINO_ACIDS = Object.freeze(Object.fromEntries(Object.entries(AMINO).map(([one, [three, mass, hydropathy, group, essential]]) => [one, Object.freeze({ one, three, mass, hydropathy, group, essential, codons: Object.freeze(CODONS.filter((c) => aminoOf(c) === one)) })])));
export const GROUPS = Object.freeze(["nonpolar", "polar", "positive", "negative"]);
export const STOPS = Object.freeze(CODONS.filter((c) => aminoOf(c) === "*"));
export const three = (one) => (one === "*" ? "Ter" : (AMINO_ACIDS[one]?.three ?? "?"));

const WATER = 18.01528;
/** Average mass in g/mol of a chain of amino acids: a water molecule is lost at every bond. */
export function proteinMass(protein) {
  if (!protein.length) return 0;
  let sum = 0;
  for (const one of protein) sum += AMINO_ACIDS[one].mass;
  return sum - (protein.length - 1) * WATER;
}
/** Side chains with a full charge at pH 7: lysine and arginine +1, aspartic and glutamic acid −1. */
export function charge(protein) {
  let sum = 0;
  for (const one of protein) sum += one === "K" || one === "R" ? 1 : one === "D" || one === "E" ? -1 : 0;
  return sum;
}

/** Every change of one letter in the 61 codons that mean an amino acid, sorted by what it does. */
export function substitutionCensus(table = TABLE_1) {
  const out = { silent: 0, missense: 0, nonsense: 0, total: 0 };
  for (const codon of CODONS) {
    const from = aminoOf(codon, table);
    if (from === "*") continue;
    for (let i = 0; i < 3; i += 1) {
      for (const base of BASES) {
        if (base === codon[i]) continue;
        const to = aminoOf(codon.slice(0, i) + base + codon.slice(i + 1), table);
        out[to === from ? "silent" : to === "*" ? "nonsense" : "missense"] += 1;
        out.total += 1;
      }
    }
  }
  return out;
}
