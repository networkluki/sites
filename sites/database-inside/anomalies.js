// Did it go wrong? Reads the end of a run of the transaction lab, and works out for every
// isolation level whether any order of the steps can go wrong. Pure.
import { SCENARIOS, allows, setupOf } from "./scenarios.js?v=f84f24b8a6";
import { LEVELS, allOrders, committedRows, play } from "./txn.js?v=f84f24b8a6";

const reads = (world, name) => world.log.filter((e) => e.session === name && e.result.kind === "rows").map((e) => JSON.stringify(e.result.rows));
const committed = (world, name) => world.sessions[name].failed === null && world.sessions[name].state === "done";
const valueOf = (world, id, col) => committedRows(world).find((row) => row.id === id)?.[col];
const TESTS = {
  // B saw 600, a value that never was: A took it back.
  dirty: (world) => reads(world, "B").includes("[[600]]"),
  nonrepeatable: (world) => differ(reads(world, "A")),
  phantom: (world) => differ(reads(world, "A")),
  mixed: (world) => differ(reads(world, "A")),
  // Two deposits of 100 and 50 were confirmed, but only one is in the account.
  lost: (world) => committed(world, "A") && committed(world, "B") && valueOf(world, 1, "balance") !== 650,
  locked: (world) => committed(world, "A") && committed(world, "B") && valueOf(world, 1, "balance") !== 650,
  skew: (world) => committed(world, "A") && committed(world, "B") && committedRows(world).every((row) => row.on_call === 0),
  deadlock: (world) => world.log.some((e) => ["40P01", "1213"].includes(e.result.code)),
  bloat: (world) => world.log.some((e) => e.result.kind === "vacuum" && e.result.kept > 0),
};
const differ = (list) => new Set(list).size > 1;

export const finished = (world) => Object.values(world.sessions).every((s) => s.state === "done" || s.state === "failed");
export const happened = (scenario, world) => TESTS[scenario](world);
/**
 * "running", "happened", or how it was prevented: "error" (someone was stopped), "wait" (someone
 * had to wait) or "snapshot" (everybody saw a fitting version; or the order was harmless).
 */
export function verdictOf(scenario, world) {
  if (happened(scenario, world) && (scenario !== "dirty" || finished(world))) return finished(world) || ["deadlock", "nonrepeatable", "phantom", "mixed", "bloat"].includes(scenario) ? "happened" : "running";
  if (!finished(world)) return "running";
  if (world.log.some((e) => e.result.kind === "error")) return "error";
  return world.log.some((e) => e.result.kind === "wait") ? "wait" : "snapshot";
}

/** The rows of the big table. The standard names the first three only. */
export const MATRIX = Object.freeze(["dirty", "nonrepeatable", "phantom", "lost", "skew"]);
/** What the SQL standard allows at each level; null: not mentioned there. */
export const STANDARD = Object.freeze({
  dirty: { ru: true, rc: false, rr: false, ser: false },
  nonrepeatable: { ru: true, rc: true, rr: false, ser: false },
  phantom: { ru: true, rc: true, rr: true, ser: false },
  lost: null,
  skew: null,
});
const cache = new Map();
/** Can it happen in any order of the steps? */
export function possible(scenario, engine, level) {
  const key = `${scenario}/${engine}/${level}`;
  if (!allows(scenario, engine)) return null;
  if (!cache.has(key)) {
    const setup = setupOf(scenario, engine, level);
    cache.set(key, allOrders(setup).some((order) => happened(scenario, play(setup, order).world)));
  }
  return cache.get(key);
}
export const matrix = () => MATRIX.map((scenario) => ({ scenario, standard: STANDARD[scenario], ...Object.fromEntries(["pg", "my"].map((engine) => [engine, Object.fromEntries(LEVELS.map((level) => [level, possible(scenario, engine, level)]))])) }));
export const suggested = (scenario) => SCENARIOS[scenario].start;
