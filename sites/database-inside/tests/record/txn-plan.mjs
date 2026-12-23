// Prints the work list for txn.py as JSON: the SQL of every script and the orders to replay.
//   node txn-plan.mjs > plan.json              every order of the scripts on the page
//   node txn-plan.mjs fuzz 1 400 > fuzz.json   random scripts, seeds 1–400, for each engine and level
import { ENGINES, LEVELS, allOrders } from "../../txn.js";
import { SCENARIO_IDS, allows, setupOf, sqlOf } from "../../scenarios.js";
import { fuzzCase } from "../txn-fuzz.mjs";

function job(key, setup, orders) {
  const scripts = Object.fromEntries(Object.entries(setup.scripts).map(([name, steps]) => [name, steps.map((step) => ({ k: step.k, sql: sqlOf(step, setup), into: step.into ?? null, when: step.when ?? null }))]));
  const columns = Object.keys(setup.rows[0]);
  return { key, engine: setup.engine, table: setup.table, columns, rows: setup.rows.map((row) => columns.map((c) => row[c])), scripts, orders };
}

const work = [];
if (process.argv[2] === "fuzz") {
  const [from, to] = process.argv.slice(3).map(Number);
  for (const engine of ENGINES) for (const level of LEVELS) {
    if (engine === "pg" && level === "ru") continue; // the same as read committed
    for (let seed = from; seed <= to; seed += 1) {
      const { setup, order } = fuzzCase(seed, engine, level);
      work.push(job(`${seed}/${engine}/${level}`, setup, [order]));
    }
  }
} else {
  for (const scenario of SCENARIO_IDS) for (const engine of ENGINES) for (const level of LEVELS) {
    if (!allows(scenario, engine)) continue;
    const setup = setupOf(scenario, engine, level);
    let orders = allOrders(setup);
    // Three sessions have thousands of orders: every 25th is replayed.
    if (scenario === "bloat") orders = level === "ru" || level === "ser" ? [] : orders.filter((_, i) => i % 25 === 0);
    if (orders.length) work.push(job(`${scenario}/${engine}/${level}`, setup, orders));
  }
}
process.stdout.write(JSON.stringify({ work }));
