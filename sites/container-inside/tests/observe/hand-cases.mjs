// Writes the script of commands.js for many combinations of walls, for hand-run.sh.
// node hand-cases.mjs <folder> [all]: per case a folder named after the walls with one file for every part of the script
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { partText, script } from "../../commands.js";
import { ALL, DOCKER, NONE, WALLS, decodeWalls, encodeWalls, setWall } from "../../walls.js";

const single = WALLS.filter((id) => id !== "seccomp");
export const CASES = [...new Map([
  NONE, ALL, DOCKER,
  ...single.map((id) => setWall(NONE, id, true)), ...single.map((id) => setWall(ALL, id, false)), ...single.map((id) => setWall(setWall(NONE, "mnt", true), id, true)),
  ...["mnt", "pid", "net", "uts"].map((id) => setWall(setWall(NONE, "user", true), id, true)), setWall(setWall(ALL, "pid", false), "cg", false), setWall(setWall(ALL, "mnt", false), "user", false), setWall(setWall(ALL, "mnt", false), "pid", false),
].map((walls) => setWall(walls, "seccomp", false)).filter((walls) => walls.mnt || !walls.ro).map((walls) => [encodeWalls(walls), walls])).values()];

/** The commands of one case as files: { name: text }, and a short name for their contents. */
export const filesOf = (walls) => Object.fromEntries(Object.entries(script(walls)).map(([name, lines]) => [name, `${partText(name, lines)}\n`]));
export const digestOf = (files) => createHash("sha256").update(Object.values(files).join("")).digest("hex").slice(0, 16);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // With "all": every script that differs, for hand-fail.sh.
  const all = [...new Map(Array.from({ length: 2048 }, (_, i) => decodeWalls(i.toString(2).padStart(11, "0"))).filter((walls) => !walls.seccomp).map((walls) => [digestOf(filesOf(walls)), walls])).values()];
  const cases = process.argv[3] === "all" ? all : CASES;
  for (const walls of cases) {
    const folder = `${process.argv[2]}/${encodeWalls(walls)}`;
    mkdirSync(folder, { recursive: true });
    for (const [name, text] of Object.entries(filesOf(walls))) writeFileSync(`${folder}/${name}`, text);
  }
  console.log(cases.length, "cases");
}
