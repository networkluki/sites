// Turns the recorded plans (tests/plans.json, written by plans.py) into the small module that the
// page shows. Usage: node plans-page.mjs > ../../plans-real.js
import { readFileSync } from "node:fs";

const real = JSON.parse(readFileSync(new URL("../plans.json", import.meta.url), "utf8"));
const NAMES = { pg: "PostgreSQL", my: "MySQL", lite: "SQLite" };
const parts = Object.entries(NAMES).map(([db, name]) => {
  const { version, plans, chosen } = real[db];
  const lines = Object.entries(chosen).map(([query, list]) => `      ${query}: "${list.map((i) => (i === null ? "-" : i.toString(36))).join("")}",`);
  return `  ${db}: {\n    name: "${name} ${version.split(/[ -]/)[0]}",\n    plans: [\n${plans.map((p) => `      ${JSON.stringify(p)},`).join("\n")}\n    ],\n    chosen: {\n${lines.join("\n")}\n    },\n  },`;
});
process.stdout.write(`// Written by tests/record/plans-page.mjs: what three real databases answered to EXPLAIN for every
// query of the index lab and every set of its indexes. Do not edit by hand. For each query there
// is one character per set of indexes (bit i of its place = index i): the number of the plan in
// base 36, or "-" where the database has no such index.
export const REAL = Object.freeze({\n${parts.join("\n")}\n});
/** The words of the database for a query and a set of indexes, or null. */
export function realPlan(db, query, mask) {
  const sign = REAL[db].chosen[query][mask];
  return sign === "-" ? null : REAL[db].plans[parseInt(sign, 36)];
}
`);
