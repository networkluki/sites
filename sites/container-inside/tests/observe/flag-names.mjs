// The flags that real docker and podman programs list for "run", and the ones that an older or newer docker takes
// without listing or does not have. No daemon is needed.
// usage: node flag-names.mjs <podman> <docker> <older docker> ... > ../flag-names.json
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const home = mkdtempSync(join(tmpdir(), "flags-"));
const help = (program) => [...run(program, "run", "--help").stdout.split("Options:")[1].matchAll(/^ {2,}(?:-(\w), )? *--([\w-]+)(.*)$/gm)].map(([, short, name, rest]) => `${name} ${short ?? "-"} ${/^ \S/.test(rest) ? "v" : "b"}`).sort();
const run = (docker, ...args) => spawnSync(docker, args, { encoding: "utf8", env: { ...process.env, HOME: home, DOCKER_HOST: "tcp://127.0.0.1:1" } });
const [podman, docker, ...older] = process.argv.slice(2);
const listed = help(docker);
const names = (list) => list.map((line) => line.split(" ")[0]);
const version = (program) => run(program, "--version").stdout.match(/version ([\d.]+)/)[1];
// Does the program know the flag? An unknown one is refused before anything else.
const takes = (program, name) => !/unknown flag/.test(run(program, "run", `--${name}=1`, "x:1").stderr);
const old = older.map((program) => ({ program, list: help(program) }));
const gone = [...new Set(old.flatMap(({ list }) => list).filter((line) => !names(listed).includes(line.split(" ")[0])))].concat(["kernel-memory - v"].filter((line) => takes(docker, line.split(" ")[0])));
const out = {
  made: `Every flag of "docker run --help" (${version(docker)}) and "podman run --help" (${version(podman)}): name, short form, and "b" for a switch or "v" for one that takes a value. hidden: flags that ${version(docker)} takes but does not list. missing: listed flags that an older docker refuses`,
  docker: listed,
  podman: help(podman),
  hidden: [...new Set(gone)].filter((line) => takes(docker, line.split(" ")[0])).sort(),
  missing: Object.fromEntries(old.map(({ program }) => [version(program), names(listed).filter((name) => !takes(program, name))])),
};
console.log(JSON.stringify(out, null, 0).replaceAll('","', '",\n"'));
