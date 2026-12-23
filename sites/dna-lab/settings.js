// The scenes of the lab and what can be set in each: kinds of values, limits and starting values. Pure.
import { ABO_CHOICES, MAX_FAMILIES, TRAITS, TRAIT_IDS, genotypes } from "./cross.js?v=a922cbabc8";
import { MAX_PAIRS } from "./divide.js?v=a922cbabc8";
import { MAX_BASES } from "./gene.js?v=a922cbabc8";
import { GEL_TIME } from "./lab.js?v=a922cbabc8";
import { OPS } from "./mutations.js?v=a922cbabc8";
import { PUZZLE_IDS } from "./pedigree.js?v=a922cbabc8";

/** The five benches and their scenes. */
export const GROUPS = Object.freeze({
  gene: ["gene"],
  mutate: ["mutate"],
  cell: ["copy", "mitosis", "meiosis"],
  family: ["cross", "abo", "pedigree", "many"],
  tools: ["pcr", "gel", "reads", "crispr", "compare"],
});
export const GROUP_IDS = Object.freeze(Object.keys(GROUPS));
export const SCENES = Object.freeze(Object.values(GROUPS).flat());
export const groupOf = (scene) => GROUP_IDS.find((g) => GROUPS[g].includes(scene));
export const DEFAULT_SCENE = "gene";
export const TIMED = Object.freeze(["gene", "copy", "mitosis", "meiosis", "pcr", "crispr"]); // with Play and Step
export const USES_DNA = Object.freeze(["gene", "mutate", "copy"]); // these work on the sequence in the text field

const int = (min, max, def, step = 1) => ({ type: "int", min, max, def, step });
const pick = (options, def) => ({ type: "pick", options, def });
const flag = (def) => ({ type: "flag", def });
const SEED = int(1, 9999, 1);
const EVERY_GENOTYPE = Object.freeze([...new Set(TRAIT_IDS.flatMap((t) => [...genotypes(t, "mother"), ...genotypes(t, "father")]))]);

export const SPECS = Object.freeze({
  gene: { splice: flag(true), strand: pick(["f", "r"], "f"), start: pick(["aug", "1", "2", "3"], "aug") },
  mutate: { op: pick(OPS, "sub"), at: int(1, MAX_BASES, 13), base: pick(["A", "C", "G", "T"], "A"), ins: { type: "dna", max: 12, def: "A" }, n: int(1, 12, 1), times: int(1, 20, 1) },
  copy: {},
  mitosis: { pairs: int(1, MAX_PAIRS, 2) },
  meiosis: { pairs: int(1, MAX_PAIRS, 3), crossing: flag(true), seed: SEED, n: int(1, 23, 23) },
  cross: { trait: pick(TRAIT_IDS, "flower"), mother: pick(EVERY_GENOTYPE, "Pp"), father: pick(EVERY_GENOTYPE, "Pp"), size: int(1, 12, 4), families: int(1, MAX_FAMILIES, 60), seed: SEED },
  abo: { mother: pick(Object.keys(ABO_CHOICES), "A"), father: pick(Object.keys(ABO_CHOICES), "B") },
  pedigree: { puzzle: pick(PUZZLE_IDS, "p1"), seed: SEED },
  many: { genes: int(1, 60, 3), env: int(0, 90, 0, 5), seed: SEED },
  pcr: { start: int(1, 1000, 1), eff: int(50, 100, 100) },
  gel: { show: pick(["cut", "trace"], "cut"), EcoRI: flag(true), BamHI: flag(false), HindIII: flag(false), time: int(GEL_TIME.min, GEL_TIME.max, GEL_TIME.def, GEL_TIME.step), seed: SEED },
  reads: { length: int(12, 40, 25), count: int(4, 80, 24), repeat: flag(false), seed: SEED },
  crispr: {},
  compare: { people: int(3, 8, 6), rare: int(3, 12, 6) }, // powers of ten
});
/** The value if it is allowed, else null. */
export function valid(spec, value) {
  if (spec.type === "flag") return typeof value === "boolean" ? value : null;
  if (spec.type === "pick") return spec.options.includes(value) ? value : null;
  if (spec.type === "dna") return typeof value === "string" && value.length >= 1 && value.length <= spec.max && /^[ACGT]+$/.test(value) ? value : null;
  return Number.isInteger(value) && value >= spec.min && value <= spec.max && (value - spec.min) % spec.step === 0 ? value : null;
}
export const defaults = (scene) => Object.fromEntries(Object.entries(SPECS[scene]).map(([key, spec]) => [key, spec.def]));

/** Makes settings fit together: another trait needs parents who can have it. */
export function settle(scene, settings) {
  if (scene !== "cross") return settings;
  const { start } = TRAITS[settings.trait];
  const ok = (parent) => genotypes(settings.trait, parent).includes(settings[parent]);
  return { ...settings, mother: ok("mother") ? settings.mother : start[0], father: ok("father") ? settings.father : start[1] };
}
