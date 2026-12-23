// Turns the recording of random scripts into the small fixture txn-fuzz.json: one short digest per
// case instead of the full text. Usage: node txn-digest.mjs fuzz-real.json > ../txn-fuzz.json
import { readFileSync } from "node:fs";
import { digest } from "../txn-text.mjs";

const real = JSON.parse(readFileSync(process.argv[2], "utf8"));
const cases = {};
for (const [key, { results, orders }] of Object.entries(real.runs)) {
  const [seed, engine, level] = key.split("/");
  const [[order, value]] = Object.entries(orders);
  const [index, ...waits] = value.split(" ");
  (cases[`${engine}/${level}`] ??= [])[seed - 1] = digest(order, results[Number(index)], waits.join(" "));
}
const lines = Object.entries(cases).map(([key, list]) => ` ${JSON.stringify(key)}: ${JSON.stringify(list.join(""))}`);
process.stdout.write(`{\n "note": "Recorded by tests/record/txn.py from random scripts (tests/txn-fuzz.mjs, seeds 1, 2, …); 8 hex digits per case. Do not edit by hand.",\n "versions": ${JSON.stringify(real.versions)},\n${lines.join(",\n")}\n}\n`);
