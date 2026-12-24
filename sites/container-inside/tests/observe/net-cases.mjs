// Writes net-run.sh's inputs from net.js: for every firewall the commands to put it up and to take it away.
// node net-cases.mjs <folder> <iptables | nftables>
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FIREWALLS, firewallRules, timedUndo, undoRules } from "../../net.js";

// The containers in net-run.sh use one port each, 8080 to 8083: the rules for "port 8080" are made for all of them.
const PORTS = [8080, 8081, 8082, 8083];
const spread = (line) => (line.includes("8080") ? PORTS.map((port) => line.replace("8080", port)) : [line]);
/** { "<firewall>.up": text, "<firewall>.down": text, … } */
export const filesOf = (backend) => Object.fromEntries(FIREWALLS.flatMap((fw) => {
  const up = firewallRules(fw, backend).map(({ how, lines }) => (how === "nft" ? `nft -f - <<'N'\n${lines.flatMap(spread).join("\n")}\nN` : lines.flatMap(spread).join("\n"))).join("\n");
  return [[`${fw}.up`, `set -e\n${up}\n`], [`${fw}.down`, `${undoRules(fw, backend).flatMap(spread).join("\n")}\n`]];
}));
/** A short name for all of them; tests/net-real.json has the one of the rules that were run. */
export const digestOf = (files) => createHash("sha256").update(Object.values(files).join("")).digest("hex").slice(0, 16);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [folder, backend] = process.argv.slice(2);
  mkdirSync(folder, { recursive: true });
  for (const [name, text] of Object.entries(filesOf(backend))) writeFileSync(`${folder}/${name}`, text);
  for (const [name, lines] of Object.entries(timedUndo("input"))) writeFileSync(`${folder}/timer.${name}`, `${lines.join("\n")}\n`);
  console.log(digestOf(filesOf(backend)));
}
