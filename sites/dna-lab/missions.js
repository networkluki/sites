// Ten missions. Each has a scene, and a check of what is on the bench. Pure.
import { hgvs } from "./mutations.js?v=7178a18317";

const near = (a, b, by) => Math.abs(a - b) <= by;
export const MISSIONS = Object.freeze([
  // A complete protein of at least five amino acids from the reader's own letters.
  { id: "own", scene: "gene", check: ({ dna, world }) => dna.kind === "own" && world.gene.start === "aug" && world.gene.status === "complete" && world.gene.read.protein.length >= 5 },
  { id: "hidden", scene: "gene", check: ({ dna, world }) => dna.example === "frames" && world.gene.status === "complete" && world.gene.read.protein.includes("MTECLDPCKA") },
  { id: "silent", scene: "mutate", check: ({ settings, world }) => settings.op === "sub" && world.result?.kind === "silent" },
  { id: "sickle", scene: "mutate", check: ({ dna, world }) => dna.example === "hbb" && world.edit && hgvs(world.seq, world.edit)?.p === "p.(Glu7Val)" },
  { id: "exact", scene: "mutate", check: ({ world }) => world.result?.kind === "inframe" && world.result.before.protein.length - (world.result.after?.protein.length ?? 0) === 1 },
  { id: "four", scene: "cross", check: ({ settings, world }) => settings.trait === "peas" && Object.keys(world.shares).length === 4 && Object.values(world.shares).every((x) => x === 0.25) },
  // Enough children for the counts to settle within half a percentage point of 3 to 1.
  { id: "ratio", scene: "cross", check: ({ world }) => world.focus === "white" && world.shares.white === 0.25 && world.sim.children >= 5000 && near(world.sim.counts.white / world.sim.children, 0.25, 0.005) },
  { id: "tree", scene: "pedigree", check: ({ world }) => world.checked && world.guess.size === world.modes.length && world.modes.every((m) => world.guess.has(m)) },
  { id: "trace", scene: "gel", check: ({ settings, world }) => settings.show === "trace" && world.guess === world.answer },
  { id: "fooled", scene: "reads", check: ({ world }) => world.verdict === "wrong" },
]);
export const MISSION_IDS = Object.freeze(MISSIONS.map((m) => m.id));
/** The missions that what is on the bench solves. state: { scene, settings, dna, world }. */
export const solvedBy = (state) => MISSIONS.filter((m) => m.scene === state.scene && m.check(state)).map((m) => m.id);
