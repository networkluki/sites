// The scripts for the transaction lab, as data: which statements each session runs. The words
// (titles, what to look for) are in the text files. Pure.
import { LEVEL_SQL, createWorld } from "./txn.js?v=f84f24b8a6";

const begin = Object.freeze({ k: "begin" });
const commit = Object.freeze({ k: "commit" });
const rollback = Object.freeze({ k: "rollback" });
const id = (value) => ({ col: "id", op: "=", value });
const balance = (n, extra = {}) => ({ k: "read", cols: ["balance"], where: id(n), ...extra });
const change = (n, add) => ({ k: "update", set: { balance: { col: "balance", add } }, where: id(n) });
const count = { k: "read", agg: "count", cols: ["*"], where: { col: "balance", op: ">=", value: 400 } };
const onCall = { k: "read", agg: "count", cols: ["*"], where: { col: "on_call", op: "=", value: 1 }, into: "n" };
const goHome = (n) => ({ k: "update", set: { on_call: 0 }, where: id(n), when: { from: "n", min: 2 } });

const accounts = { table: "accounts", rows: [{ id: 1, balance: 500 }, { id: 2, balance: 500 }] };
const SCENARIOS_BY_ID = {
  dirty: { ...accounts, scripts: { A: [begin, change(1, 100), rollback], B: [begin, balance(1), balance(1), commit] }, start: "AABB" },
  nonrepeatable: { ...accounts, scripts: { A: [begin, balance(1), balance(1), commit], B: [begin, change(1, -100), commit] }, start: "AABBBA" },
  phantom: { ...accounts, scripts: { A: [begin, count, count, commit], B: [begin, { k: "insert", row: { id: 3, balance: 900 } }, commit] }, start: "AABBBA" },
  mixed: { ...accounts, scripts: { A: [begin, count, { k: "update", set: { balance: { col: "balance", add: 1 } }, where: count.where }, count, commit], B: [begin, { k: "insert", row: { id: 3, balance: 900 } }, commit] }, start: "AABBBAA" },
  lost: { ...accounts, scripts: { A: [begin, balance(1, { into: "a" }), { k: "update", set: { balance: { from: "a", add: 100 } }, where: id(1) }, commit], B: [begin, balance(1, { into: "b" }), { k: "update", set: { balance: { from: "b", add: 50 } }, where: id(1) }, commit] }, start: "ABABAABB" },
  locked: { ...accounts, scripts: { A: [begin, balance(1, { into: "a", lock: true }), { k: "update", set: { balance: { from: "a", add: 100 } }, where: id(1) }, commit], B: [begin, balance(1, { into: "b", lock: true }), { k: "update", set: { balance: { from: "b", add: 50 } }, where: id(1) }, commit] }, start: "ABABAABB" },
  skew: { table: "doctors", rows: [{ id: 1, on_call: 1 }, { id: 2, on_call: 1 }], scripts: { A: [begin, onCall, goHome(1), commit], B: [begin, onCall, goHome(2), commit] }, start: "ABABABAB" },
  deadlock: { ...accounts, scripts: { A: [begin, change(1, -100), change(2, 100), commit], B: [begin, change(2, -50), change(1, 50), commit] }, start: "ABABAB" },
  bloat: { ...accounts, engines: ["pg"], scripts: { A: [begin, { k: "read", agg: "sum", cols: ["balance"], where: null }, { k: "read", agg: "sum", cols: ["balance"], where: null }, commit], B: [change(1, 10), change(1, 10), change(2, 10), change(1, 10)], C: [{ k: "vacuum" }, { k: "vacuum" }] }, start: "AABBBC" },
};
export const SCENARIOS = Object.freeze(SCENARIOS_BY_ID);
export const SCENARIO_IDS = Object.freeze(Object.keys(SCENARIOS_BY_ID));
export const allows = (scenario, engine) => (SCENARIOS[scenario].engines ?? ["pg", "my"]).includes(engine);

export const setupOf = (scenario, engine, level) => {
  const { table, rows, scripts } = SCENARIOS[scenario];
  return { engine, level, table, rows, scripts };
};
export const open = (scenario, engine, level) => createWorld(setupOf(scenario, engine, level));

const whereSql = (where) => (where ? ` WHERE ${where.col} ${where.op} ${where.value}` : "");
/**
 * The SQL of a step. Values the application has read earlier are written as {name} or
 * {name+add}; `vars` fills them in when they are known.
 */
export function sqlOf(step, { engine, level, table }, vars = null) {
  const known = (name, add) => (vars && Number.isFinite(vars[name]) ? String(vars[name] + add) : add ? `{${name}+${add}}` : `{${name}}`);
  switch (step.k) {
    case "begin":
      return engine === "pg" ? `BEGIN ISOLATION LEVEL ${LEVEL_SQL[level]};` : `SET TRANSACTION ISOLATION LEVEL ${LEVEL_SQL[level]}; START TRANSACTION;`;
    case "commit":
      return "COMMIT;";
    case "rollback":
      return "ROLLBACK;";
    case "vacuum":
      return `VACUUM ${table};`;
    case "read": {
      const what = step.agg === "count" ? "count(*)" : step.agg === "sum" ? `sum(${step.cols[0]})` : step.cols.join(", ");
      return `SELECT ${what} FROM ${table}${whereSql(step.where)}${step.lock ? " FOR UPDATE" : ""};`;
    }
    case "update": {
      const set = Object.entries(step.set).map(([col, e]) => `${col} = ${typeof e === "number" ? e : e.from ? known(e.from, e.add) : `${col} ${e.add < 0 ? "-" : "+"} ${Math.abs(e.add)}`}`);
      return `UPDATE ${table} SET ${set.join(", ")}${whereSql(step.where)};`;
    }
    default:
      return `INSERT INTO ${table} (${Object.keys(step.row).join(", ")}) VALUES (${Object.values(step.row).join(", ")});`;
  }
}

/** One result as a short text for comparing with a recording: "ok", "=500", "#1", "wait", "!40001", "skip". */
export function shortResult(result) {
  switch (result.kind) {
    case "rows":
      return `=${result.rows.map((row) => row.join(",")).join(";")}`;
    case "count":
      return `#${result.n}`;
    case "error":
      return `!${result.code}`;
    case "wait":
      return "wait";
    case "skipped":
      return "skip";
    default:
      return "ok";
  }
}
