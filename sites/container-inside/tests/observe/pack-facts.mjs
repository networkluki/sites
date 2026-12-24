// Turns what facts-run.sh, podman-run.sh and nginx-run.sh printed into tests/docker-facts.json, podman-facts.json and nginx-runs.json.
// usage: node pack-facts.mjs <version>=<facts.txt> [<version>=<more.txt> ...]        newest version first
//        node pack-facts.mjs podman <what podman-run.sh printed>
//        node pack-facts.mjs nginx <nginx.txt> <the example line that nginx-run.sh was given>
// Older versions are stored as what went another way than in the newest one.
import { readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const read = (file) => readFileSync(file, "utf8");
const rows = (text) => text.split("\n").filter(Boolean).map((line) => line.split("\t"));
const save = (name, value) => writeFileSync(new URL(`../${name}.json`, import.meta.url), `${JSON.stringify(value, null, 1)}\n`);

if (args[0] === "nginx") {
  const [nginx, example] = args.slice(1).map(read);
  const runs = rows(nginx).map(([flags, page, upload, state, error]) => ({ flags: flags.replace(/^N /, "").trim(), page: page === "page", upload: upload === "200", state, error }));
  save("nginx-runs", {
    made: "nginx 1.24.0 in Docker 29.9.3 on Linux 6.8.0 in a virtual machine; every run reads one page and uploads 200,000 bytes",
    how: "tests/observe/nginx-run.sh",
    runs: runs.filter((run) => run.flags !== "example"),
    example: { line: example.trimEnd(), ...runs.find((run) => run.flags === "example"), flags: undefined },
  });
} else if (args[0] === "podman") {
  const { server, ...facts } = Object.fromEntries(rows(read(args[1])));
  save("podman-facts", { made: `Podman ${server} as root, with crun 1.14.1, netavark 1.4.0 and slirp4netns 1.2.1, on Linux 6.8.0 in a virtual machine, without AppArmor or SELinux`, how: "tests/observe/podman-run.sh", facts });
} else {
  const seen = {};
  for (const arg of args) {
    const [version, file] = arg.split("=");
    for (const [name, what] of rows(read(file))) if (name !== "server") (seen[version] ??= {})[name] = what.trim();
  }
  const [newest, ...older] = Object.keys(seen);
  const names = Object.keys(seen[newest]).sort();
  for (const version of older) if (Object.keys(seen[version]).sort().join() !== names.join()) throw new Error(`${version} answered other questions than ${newest}`);
  save("docker-facts", {
    made: `Docker ${newest}, ${older.join(" and ")}, and Docker Compose 2.40.3, on Linux 6.8.0 in a virtual machine, without AppArmor or SELinux`,
    how: "tests/observe/facts-run.sh, and for the ways out a program that is not published",
    facts: Object.fromEntries(names.map((name) => [name, seen[newest][name]])),
    older: Object.fromEntries(older.map((version) => [version, Object.fromEntries(names.filter((name) => seen[version][name] !== seen[newest][name]).map((name) => [name, seen[version][name]]))])),
  });
}
