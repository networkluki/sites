// What hand-fail.sh printed → tests/hand-fails.json: which sets of commands were pasted after an unshare that failed,
// and how many of them left anything changed on the machine.
// node fail-parse.mjs <how>=<output> [<how>=<output> …] > ../hand-fails.json
import { readFileSync } from "node:fs";
import { decodeWalls } from "../../walls.js";
import { digestOf, filesOf } from "./hand-cases.mjs";

const cases = new Set();
const how = {};
for (const arg of process.argv.slice(2)) {
  const [name, file] = arg.split("=");
  // One set of commands can belong to more than one choice of walls. It counts once.
  const seen = new Map();
  for (const [, walls, went, stopped] of readFileSync(file, "utf8").matchAll(/^([01]{11}) (same|DIFFERS)(?:, stopped (\d+))?$/gm)) {
    const digest = digestOf(filesOf(decodeWalls(walls)));
    cases.add(digest);
    seen.set(digest, { changed: went !== "same" || seen.get(digest)?.changed, stopped: Number(stopped ?? 0) });
  }
  const all = [...seen.values()];
  how[name] = { tried: all.length, changed: all.filter((x) => x.changed).length, saidStopped: all.filter((x) => x.stopped > 0).length };
}
console.log(JSON.stringify({ made: "Linux 6.8.0 (Ubuntu 24.04) in a virtual machine: host name, mounts, network cards, addresses, routes, nftables rules, ip_forward, accept_redirects, the group and the files, before and after", how, cases: [...cases].sort() }).replaceAll('","', '",\n"'));
