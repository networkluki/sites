// Makes the overlayfs test cases: starting layers and random steps, always the same ones.
// node sites/container-inside/tests/observe/overlay-cases.mjs > cases.json
// Then: unshare -Urm python3 sites/container-inside/tests/observe/overlay-replay.py cases.json > result.json
// tests/overlay-replay.json is one line per case of that, for two kernels that gave the same answers.
import { fileURLToPath } from "node:url";
import { makeRandom } from "./prng.mjs";

const random = makeRandom(20261223);
const pick = (list) => list[Math.floor(random() * list.length)];
const FOLDERS = ["/app", "/app/lib", "/etc", "/log"];
const FILES = ["/app/main", "/app/lib/one", "/app/lib/two", "/etc/conf", "/log/out", "/note"];
const OPS = ["append", "append", "write", "write", "rm", "rm", "rmdir", "mkdir", "read", "commit"];

export const CASES = Array.from({ length: 120 }, () => {
  const layers = Array.from({ length: 1 + Math.floor(random() * 2) }, () => {
    const files = {};
    for (const path of [...FOLDERS, ...FILES]) if (random() < 0.45) files[path] = FOLDERS.includes(path) ? null : `${path.slice(1, 4)}${Math.floor(random() * 90)}\n`;
    return files;
  });
  const steps = Array.from({ length: 16 }, () => {
    const op = pick(OPS);
    if (op === "commit") return [op];
    const path = pick(op === "rmdir" || op === "mkdir" ? FOLDERS : FILES);
    return op === "append" || op === "write" ? [op, path, `${pick(["x", "yy", "zzz"])}\n`] : [op, path];
  });
  return { layers, steps };
});
if (process.argv[1] === fileURLToPath(import.meta.url)) process.stdout.write(JSON.stringify(CASES));
