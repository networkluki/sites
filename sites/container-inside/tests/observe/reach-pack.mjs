// What a program inside reached, for every right together with every namespace of the machine and every folder that
// matters → tests/reach.json. The program itself tries ways out, so it is not published here, only what it reached.
// usage: node reach-pack.mjs <engine and version>=<output> [...] > ../reach.json
// An output has blocks "@@ space=<which namespace is the machine's> cap=<which rights> user=<number>" or "@@ <flags>",
// lines "public <file>: <answer>" (writing to a file in the machine's /proc that everybody may read),
// and lines "/ro/<folder> <what>" (through a folder that was mounted with :ro), "/rw/<folder> <what>" or "<what>".
import { readFileSync } from "node:fs";

const FOLDERS = { root: "/", proc: "/proc", sys: "/sys", dev: "/dev", run: "/run", cg: "/sys/fs/cgroup", tmp: "/tmp" };
const places = ["", ...Object.values(FOLDERS).flatMap((folder) => [`${folder}:ro`, folder])];
const sets = [""];
const number = (set) => {
  const text = [...set].sort().join("; ");
  if (!sets.includes(text)) sets.push(text);
  return sets.indexOf(text);
};
/** { place: Set of what was reached through it }; "" is without a folder. Which process was the way in is left out. */
function read(lines) {
  const seen = Object.fromEntries(places.map((place) => [place, new Set()]));
  for (const line of lines) {
    const [, way, folder, what] = /^(?:\/(ro|rw)\/([\w.-]+)\S* |\/proc )?(.+)$/.exec(line.replace(/ ((via|of) )?(victim-\w+|init|another)$/, "")) ?? [];
    if (!what || /^(-- as|t \d|as-user|end|total|c[-r]|-e |cp: |what lies|public |WARNING)/.test(line)) continue;
    const place = way ? `${FOLDERS[folder] ?? `/${folder}`}${way === "ro" ? ":ro" : ""}` : "";
    // Without a folder it is the container's own /dev and /sys, but what lies there can be the machine's.
    (seen[place] ??= new Set()).add(way ? what : what.replace(/^\/dev shm-/, "shared files, ").replace(/^\/sys cgroup tree$/, "names of other groups").replace(/^\/(dev|sys) /, ""));
  }
  return seen;
}
const runs = [];
const lines = [];
const hand = [];
const numbers = {}; // engine: { answer: [files in /proc] }
const others = {}; // engine: [[where the folder with all containers is mounted, files read in containers, files changed there, did another container see it]]
const swap = []; // [flags, memory.max, memory.swap.max, bytes that a program could keep (of 262144000), bytes in the swap]
for (const arg of process.argv.slice(2)) {
  const [engine, file] = arg.split("=");
  // Lines "<flags>: <memory.max> <memory.swap.max> <what dd said> <size of the file> <memory.swap.current>"
  if (readFileSync(file, "utf8").includes("partition")) for (const [, flags, most, more, size, used] of readFileSync(file, "utf8").matchAll(/^(--memory [^:]+): (\d+) (\w+) .*?(\d+) (\d+) ?$/gm)) swap.push([flags, Number(most), more, Number(size), Number(used)]);
  // Blocks "<flags>", "read: <files> written: <files>", "the other container now says: <its file, which began as hello>"
  for (const [, flags, seen, changed, says] of readFileSync(file, "utf8").matchAll(/^(-.*)\nread: (\d+) written: (\d+)\n.*\nthe other container now says: (.*)$/gm)) (others[engine] ??= []).push([flags.replace(/\/data\/(docker|pod3)/, "<storage>"), Number(seen), Number(changed), says !== "hello"]);
  for (const block of readFileSync(file, "utf8").split(/^(?===)|^@@ /m).slice(1)) {
    const [head, ...rest] = block.trimEnd().split("\n");
    if (head.startsWith("==") || !rest.some((line) => line.startsWith("-- as") || line.startsWith("/") || /^(kernel|net|uts|ipc) /.test(line))) continue;
    const seen = read(rest);
    const [, space, caps, user] = /^space=(\w+) cap=(\w+) user=(\d+)$/.exec(head) ?? [];
    const all = () => number(new Set(Object.values(seen).flatMap((set) => [...set])));
    for (const [, name, answer] of rest.join("\n").matchAll(/^public (\w+): (.*)$/gm)) (((numbers[engine] ??= {})[answer.replace(/^.*: /, "")] ??= []).push(name));
    if (space) runs.push([engine, space, caps, Number(user), places.map((place) => number(seen[place])).join(" ")]);
    else if (head.startsWith("hand ")) {
      // The page's own commands put /dev/null over sysrq-trigger. Then it can be opened, but it is not the machine's.
      if (!rest.some((line) => line.startsWith("what lies"))) continue; // from before that was looked at
      if (rest.some((line) => /sysrq-trigger: character special file 666 1,3$/.test(line))) seen[""].delete("sysrq");
      hand.push([head.slice(5), all()]);
    }
    else lines.push([engine, head.replace("VU", "475"), all()]); // the number of the ordinary user's process
  }
}
const rows = (list) => list.map((x) => JSON.stringify(x)).join(",\n");
console.log(`{"made":"Linux 6.8.0 in a virtual machine without SELinux, and without AppArmor where it is not named. On the machine ran a program of an ordinary user (1234), one of root with all rights and one of root without rights","places":${JSON.stringify(places)},"sets":[\n${rows(sets)}\n],"runs":[\n${rows(runs)}\n],"lines":[\n${rows(lines)}\n],"hand":[\n${rows(hand)}\n],"numbers":${JSON.stringify(numbers)},"swap":${JSON.stringify(swap)},"others":${JSON.stringify(others)}}`);
