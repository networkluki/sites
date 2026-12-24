// Brings the output of hand-run.sh and the views of walls.js to the same short form, so that they can be compared.
// node hand-parse.mjs <folder from hand-cases.mjs that was run> runs.txt [more.txt] > ../hand-runs.json
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PARTS } from "../../commands.js";
import { VIEWS, hostView, insideView } from "../../walls.js";
import { digestOf } from "./hand-cases.mjs";

const tidy = (line) => line.trim().replace(/\s+/g, " ");
/** One view as a list of short lines: what differs between machines (process numbers, link numbers, IPv6) is left out. */
function short(side, view, lines) {
  const rows = lines.map(tidy).filter(Boolean);
  switch (view) {
    case "ps": return [...new Set(rows.map((r) => r.split(" ")).filter((r) => ["web", "ps", "sshd"].includes(r[2])).map((r) => `${r[1]} ${r[2]}${side === "in" && r[0] === "1" ? " as process 1" : ""}`)), ...rows.filter((r) => /^(\$\$ )?\d+$/.test(r)).map((r) => (r.endsWith(" 1") || r === "1" ? "$$ is 1" : "$$ is a number of the machine"))];
    case "net": return rows.map((r) => r.replace(/@if\d+/, "").split(" ").slice(0, 3).join(" ")).map((r) => r.replace(/ (fe80|::1).*/, "")).sort();
    case "files": return side === "host" ? [rows.find((r) => /^\d+ \/.*test$/.test(r)) ?? "nothing there"] : [rows.some((r) => /\bboot\b/.test(r)) ? "the root of the machine" : "a root of its own", ...rows.filter((r) => /secret|only for root/.test(r)), ...rows.filter((r) => /^touch/.test(r))];
    case "user": return rows.filter((r) => r !== "UID COMMAND");
    case "limits": return side === "in" ? rows.filter((r) => /pids\.max|^\d+$/.test(r)) : rows.some((r) => /No such/.test(r)) ? ["none"] : rows;
    case "rights": return rows.filter((r) => !r.startsWith("CapBnd"));
    case "ipc": return rows.filter((r) => r.startsWith("0x")).map((r) => r.split(" ").slice(0, 5).join(" "));
    default: return rows;
  }
}
/** What walls.js says about these walls, in the short form. */
export function fromModel(walls) {
  const pick = (side, lines, view) => {
    const text = lines.filter((l) => l.kind !== "cmd").map((l) => l.text);
    if (view === "files" && side === "in" && text.at(-1) === "") text[text.length - 1] = "touched";
    return short(side, view, text);
  };
  return Object.fromEntries(["in", "host"].map((side) => [side, Object.fromEntries(VIEWS.map((view) => [view, pick(side, (side === "in" ? insideView : hostView)(walls, view), view)]))]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , folder, ...outputs] = process.argv;
  const runs = {};
  const commands = {};
  const left = {}; // what was not as before on the machine afterwards
  for (const file of outputs) {
    for (const part of readFileSync(file, "utf8").split(/^=== /m).slice(1)) {
      const [bits, ...rest] = part.split("\n");
      const raw = { in: {}, host: {} };
      let list = null;
      for (const line of rest) {
        const m = /^(@@?)([a-z]+)$/.exec(line);
        if (m) list = raw[m[1] === "@@" ? "host" : "in"][m[2]] = [];
        else if (list && line !== "done") list.push(line);
      }
      if (!raw.host.after) continue; // the run was cut off
      const real = Object.fromEntries(["in", "host"].map((side) => [side, Object.fromEntries(VIEWS.map((view) => [view, short(side, view, raw[side][view])]))]));
      runs[bits] = real;
      left[bits] = raw.host.after.filter((line) => line && line !== "ip_forward 0 accept_redirects 0");
      commands[bits] = digestOf(Object.fromEntries(PARTS.map((part) => [part, readFileSync(`${folder}/${bits}/${part}`, "utf8")])));
    }
  }
  console.log(JSON.stringify({ made: "Linux 6.8.0 (Ubuntu 24.04) in a virtual machine, util-linux 2.39.3, iproute2 6.1.0, nftables 1.0.9", commands, left, runs }));
}
