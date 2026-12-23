// Writes a run of the transaction model in the same short form as the recordings in txn-real.json:
// what each statement answered per session, the table afterwards, and who waited from which step
// to which.
import { createHash } from "node:crypto";
import { committedRows, play } from "../txn.js";
import { setupOf, shortResult } from "../scenarios.js";

/** The recordings list rows sorted as text, because a table has no order of its own. */
const inOrder = (text) => (text.startsWith("=") ? `=${text.slice(1).split(";").sort().join(";")}` : text);

/** { text, waits } for one order of a set-up from scenarios.js or a test. */
export function runText(setup, order) {
  const { world, steps } = play(setup, order);
  const out = Object.fromEntries(Object.keys(setup.scripts).map((name) => [name, []]));
  const waiting = {};
  const waits = [];
  steps.forEach(({ entries }, at) => {
    for (const { session, result } of entries) {
      if (result.kind === "wait") {
        waiting[session] = at;
        continue;
      }
      out[session].push(result.kind === "vacuum" ? `v${result.left}` : inOrder(shortResult(result)));
      if (waiting[session] !== undefined) {
        if (at > waiting[session]) waits.push(`${session}${waiting[session]}>${at}`);
        delete waiting[session];
      }
    }
  });
  const rows = committedRows(world).map((row) => Object.values(row).join(","));
  return { text: `${Object.entries(out).map(([name, list]) => `${name} ${list.join(" ")}`).join(" | ")} | ${rows.join(";")}`, waits: waits.sort().join(" "), world };
}
export const runKey = (key, order) => runText(setupOf(...key.split("/")), order);
export const digest = (order, text, waits) => createHash("sha256").update(`${order}|${text}|${waits}`).digest("hex").slice(0, 8);
