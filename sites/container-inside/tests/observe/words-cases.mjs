// How many words does a real bash make of a line? Random lines of quotes, variables, commands, braces and patterns, each
// with three values in the variables. unit.spec.mjs wants every word that can become several, or none, to be marked.
// usage: node words-cases.mjs <how many> <seed> > ../words-real.json      nothing in the lines does more than echo
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeRandom } from "./prng.mjs";

const PIECES = [
  "a", "-v", "x=", "b", ":", "''", '""', '"a b"', "\\ ", "~", "$X", "${X}", '"$X"', "'$X'", "$E", '"$E"', "${E:-p q}", '"${E:-p q}"', "${X:+--rm -d}", '${X:+"--rm" -d}', "${X%% *}", '"${X%% *}"', "$1", "$#", "$?", "${#X}", "$((1+1))",
  '"$@"', '"$*"', "$@", '"${@:2}"', "${ARGS[@]}", '"${ARGS[@]}"', '"${ARGS[*]}"', '"${!ARGS[@]}"', '"${!AR@}"', '"pre${ARGS[@]}post"', '"${ARGS[@]:0:1}"', '"${ARGS[@]/q/z}"',
  "$(echo u v)", '"$(echo u v)"', "`echo u v`", '"`echo u v`"', "{a,b}", "{1..3}", "'{a,b}'", "{a}", "{}", "\\{a,b\\}", "{a,'b c'}", "{x,$X}", '{"a,b",c}', '{a","b}', "{a.b}", "a{,b}", "*", "f?", "'*'", "\\*", "[f]1", "[f]*", "$'a b'", '$"a b"',
];
const [count, seed] = process.argv.slice(2).map(Number);
const random = makeRandom(seed);
const one = (list) => list[Math.floor(random() * list.length)];
const lines = [...PIECES, ...Array.from({ length: count }, () => Array.from({ length: 1 + Math.floor(random() * 3) }, () => `${one(PIECES)}${random() < 0.4 ? one(PIECES) : ""}`).join(" "))];
const dir = mkdtempSync(join(tmpdir(), "words-"));
for (const name of ["f1", "f2"]) writeFileSync(join(dir, name), "");
const answers = ["'s t'", "''", "one"].map((x) => {
  writeFileSync(join(dir, ".s"), `n() { printf '%s\\0' "$@"; printf '\\1'; }\nset -- one 'two three'\nX=${x}; E=; ARGS=(p 'q r')\n${lines.map((line, i) => `n ${i} ${line}`).join("\n")}\n`);
  const text = spawnSync("bash", ["--norc", ".s"], { cwd: dir, encoding: "utf8", maxBuffer: 1e8 }).stdout;
  return new Map(text.split("\u0001").filter(Boolean).map((part) => [Number(part.split("\0")[0]), part.split("\0").slice(1, -1)]));
});
const made = spawnSync("bash", ["--version"], { encoding: "utf8" }).stdout.split("\n")[0];
rmSync(dir, { recursive: true });
// A line that bash itself refuses has no answer.
const cases = lines.flatMap((line, i) => (answers.every((a) => a.has(i)) ? [[line, answers.map((a) => a.get(i).length), answers[0].get(i)]] : []));
console.log(`{"made":${JSON.stringify(made)},"cases":[\n${cases.map((x) => JSON.stringify(x)).join(",\n")}\n]}`);
