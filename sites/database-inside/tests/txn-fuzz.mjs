// Random transaction scripts from a seed, used both for recording (tests/record/txn-plan.mjs fuzz)
// and for comparing (txn.spec.mjs). They go beyond the scripts on the page: locking reads by key
// and of the whole table, updates by key and of many rows, several inserts, commit and rollback.
import { available, createWorld, step } from "../txn.js";
import { below, makeRandom } from "../prng.js";

export const FUZZ_ROWS = Object.freeze([{ id: 1, balance: 500 }, { id: 2, balance: 500 }, { id: 3, balance: 300 }]);

/**
 * { setup, order } for a seed: 2 or 3 sessions with 1–3 statements each, in a random order. Two
 * sessions never wait at the same time: when both are set free at once, which one is faster is a
 * race in the real databases that no model can predict.
 */
export function fuzzCase(seed, engine, level) {
  const random = makeRandom(seed);
  for (;;) {
    const found = attempt(random, engine, level);
    if (found) return found;
  }
}

function attempt(random, engine, level) {
  const pick = (list) => list[below(random, list.length)];
  const names = random() < 0.35 ? ["A", "B", "C"] : ["A", "B"];
  const where = () => (random() < 0.7 ? { col: "id", op: "=", value: 1 + below(random, 3) } : { col: "balance", op: ">=", value: 400 });
  let nextId = 4;
  const statement = () => {
    const kind = random();
    if (kind < 0.25) return { k: "read", cols: ["balance"], where: where() };
    if (kind < 0.4) return { k: "read", cols: ["balance"], where: where(), lock: true };
    if (kind < 0.8) return { k: "update", set: { balance: random() < 0.5 ? { col: "balance", add: pick([-200, -100, 100, 200]) } : pick([100, 700]) }, where: where() };
    nextId += 1;
    return { k: "insert", row: { id: nextId, balance: pick([200, 900]) } };
  };
  const scripts = Object.fromEntries(names.map((name) => [name, [{ k: "begin" }, ...Array.from({ length: 1 + below(random, 3) }, statement), { k: random() < 0.8 ? "commit" : "rollback" }]]));
  const setup = { engine, level, table: "accounts", rows: FUZZ_ROWS, scripts };
  const world = createWorld(setup);
  let order = "";
  for (let next = available(world); next.length; next = available(world)) {
    const name = pick(next);
    order += name;
    step(world, name);
    if (Object.values(world.sessions).filter((s) => s.state === "waiting").length > 1) return null;
  }
  return { setup, order };
}
