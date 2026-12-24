// What net-run.sh, undo-run.sh and six-run.sh printed → tests/net-real.json. The other way to write rules is kept as it is there.
// node net-parse.mjs <iptables | nftables> <the folder that net-cases.mjs wrote> <output>
// node net-parse.mjs <older version> <that folder, without the lines with ip6tables> <output>      keeps what went another way
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { FIREWALLS, FROM, PUBLISH } from "../../net.js";

const [backend, folder, output] = process.argv.slice(2);
const file = new URL("../net-real.json", import.meta.url);
const real = JSON.parse(readFileSync(file, "utf8"));
const text = readFileSync(output, "utf8");
const went = new Map([...text.matchAll(/^R (\w+) (\w+) (\w+) (open|closed)$/gm)].map(([, fw, publish, from, answer]) => [`${fw} ${publish} ${from}`, answer]));
if (went.size !== FIREWALLS.length * PUBLISH.length * FROM.length) throw new Error(`${went.size} answers`);
for (const [, which, kind, what] of text.matchAll(/^six-(with|without) (dhcpv6|mld) (.+)$/gm)) ((real.six ??= {})[which] ??= {})[kind] = what;
const straight = /^also forward-open none near (open|closed)$/m.exec(text)?.[1];
if (!["iptables", "nftables"].includes(backend)) {
  const newest = FIREWALLS.flatMap((fw) => PUBLISH.flatMap((publish) => FROM.map((from) => `${fw} ${publish} ${from}`)));
  const other = newest.filter((name, i) => (went.get(name) === "open") !== (real.iptables[i] === "o")).map((name) => `${name} ${went.get(name)}`);
  real.older = { ...real.older, [backend]: { other, forwardOpen: straight } };
  writeFileSync(file, `${JSON.stringify(real, null, 1)}\n`);
  process.exit();
}
const runFiles = FIREWALLS.flatMap((fw) => [`${fw}.up`, `${fw}.down`]).map((name) => readFileSync(`${folder}/${name}`, "utf8"));
real.rules[backend] = createHash("sha256").update(runFiles.join("")).digest("hex").slice(0, 16);
real[backend] = FIREWALLS.flatMap((fw) => PUBLISH.flatMap((publish) => FROM.map((from) => (went.get(`${fw} ${publish} ${from}`) === "open" ? "o" : "c")))).join("");
const timer = [...text.matchAll(/^timer-([\w-]+) (.+)$/gm)].map(([, when, what]) => [when, what]);
if (straight) real.forwardOpen = straight;
if (timer.length) real.timer = { lines: ["set", "stop"].map((name) => readFileSync(`${folder}/timer.${name}`, "utf8").trimEnd().split("\n")), went: Object.fromEntries(timer) };
writeFileSync(file, `${JSON.stringify(real, null, 1)}\n`);
