// The language, the machine and the courses.
import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { LEVELS } from "../levels.js";
import { ASKS, block, insert, LIMIT, makeMaze, makeRobot, read, readMap, rows, size, toCode, write } from "../model.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";

const run = (lines, text) => {
  const w = makeRobot(lines, read(text));
  w.finish();
  return w;
};
const room = ["#####", "#...#", "#.>.#", "#..*#", "#####"];

for (const l of LEVELS) test(`the solution works: ${l.id}`, () => {
  const p = read(l.solution);
  expect(write(p)).toBe(l.solution);
  expect(size(p)).toBeLessThan(l.ok);
  for (const m of l.maps) expect(run(m, l.solution).state).toBe("won");
  const used = rows(p, ["a", "b"]).filter((r) => r.kind === "block").map(({ x }) => (x.op === "call" ? x.name : x.other ? "ifelse" : x.op));
  for (const u of used) expect(l.blocks).toContain(u);
});
test("courses are closed, have one robot and cannot be won by doing nothing", () => {
  expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
  for (const l of LEVELS) for (const m of l.maps) {
    const w = readMap(m);
    expect([...m.join("")].filter((c) => ">v<^S".includes(c)), l.id).toHaveLength(1);
    expect(w.goal !== null || w.gems.size > 0).toBe(true);
    expect(run(m, "").state).toBe("end");
    for (const line of m) expect(line).toHaveLength(m[0].length);
  }
});
test("courses with several maps cannot be solved by counting steps for one of them", () => {
  for (const l of LEVELS.filter((x) => x.maps.length > 1)) {
    const w = makeRobot(l.maps[0], read(l.solution));
    let log = "";
    while (!w.over()) {
      const before = [w.x, w.y, w.dir, w.gems.size];
      w.step();
      log += w.gems.size < before[3] ? "p" : w.dir === (before[2] + 1) % 4 ? "r" : w.dir === (before[2] + 3) % 4 ? "l" : "f";
    }
    if (log.length <= 80) expect(run(l.maps[0], log).state, l.id).toBe("won");
    expect(l.maps.slice(1).every((m) => run(m, log.slice(0, 80)).state === "won"), l.id).toBe(false);
  }
});

test("the robot moves, turns, picks up and stops at walls", () => {
  expect(run(room, "f")).toMatchObject({ x: 3, y: 2, dir: 0, state: "end" });
  expect(run(room, "l")).toMatchObject({ x: 2, y: 2, dir: 3 });
  expect(run(room, "ff")).toMatchObject({ x: 3, y: 2, state: "crash", moves: 2 });
  expect(run(room, "p").state).toBe("nothing");
  expect(run(room, "frfp")).toMatchObject({ x: 3, y: 3, state: "won", taken: ["3,3"] });
  for (const turn of ["l", "r"]) expect(run(room, turn.repeat(4)).dir).toBe(0);
});
test("loops, conditions and functions", () => {
  expect(run(room, "3[r]").dir).toBe(3);
  expect(run(room, "2[2[r]]").dir).toBe(0);
  expect(run(room, "w:clear[f]").x).toBe(3);
  expect(run(room, "fw:clear[f]").moves).toBe(1);
  expect(run(room, "i:gem[p|r]").dir).toBe(1);
  expect(run(room, "i:gem[p]").moves).toBe(0);
  expect(run(room, "ab;f;l")).toMatchObject({ x: 3, dir: 3 });
});
test("programs that never end are stopped", () => {
  expect(run(room, "w:goal[l]")).toMatchObject({ state: "limit" });
  expect(run(room, "w:goal[]").steps).toBeLessThanOrEqual(LIMIT + 1);
  expect(run(room, "a;a").state).toBe("deep");
  expect(run(room, "9[9[9[9[9[]]]]]").state).toBe("limit");
});
test("one step shows one thing and says which block is running", () => {
  const p = read("fr");
  const w = makeRobot(room, p);
  w.step();
  expect(w).toMatchObject({ x: 3, dir: 0, at: p.main[0].id, state: "run" });
  w.step();
  expect(w).toMatchObject({ x: 3, dir: 1, at: p.main[1].id });
  w.step();
  expect(w.state).toBe("end");
  expect(w.step()).toBe(false);
});

test("only well-formed programs are read", () => {
  for (const bad of ["x", "3[f", "f]", "10[f]", "0[f]", "w:wat[f]", "i:goal[f]", "w:clear[f|r]", "f;f;f;f", "f".repeat(81), "2[".repeat(8) + "]".repeat(8), "constructor", null, 7, "f".repeat(3000)]) expect(read(bad), String(bad).slice(0, 20)).toBe(null);
  for (const good of ["", "f", "a;f", "a;;f", "i:gem[p|3[f]]", "w:goal[i:clear[f|r]]"]) expect(write(read(good))).toBe(good);
  expect(write(read(" 2[ f r ] "))).toBe("2[fr]");
});
test("blocks are inserted where the cursor is", () => {
  const p = read("fr");
  const row = (key) => rows(p, ["a", "b"]).find((r) => r.key === key);
  const loop = block("repeat");
  insert(p, row(`n${p.main[0].id}`), loop);
  expect(write(p)).toBe("f2[]r");
  insert(p, row(`n${loop.id}`), block("left"));
  expect(write(p)).toBe("f2[l]r");
  insert(p, row(`z${loop.id}`), block("pick"));
  expect(write(p)).toBe("f2[l]pr");
  insert(p, row("main"), block("a"));
  insert(p, row("a"), block("forward"));
  expect(write(p)).toBe("af2[l]pr;f");
  const choice = block("ifelse");
  insert(p, row("main"), choice);
  insert(p, row(`e${choice.id}`), block("left"));
  expect(write(p)).toBe("i:clear[|l]af2[l]pr;f");
});
test("everything the editor allows can be read back", () => {
  const p = read("");
  let at = "main";
  for (let i = 0; i < 12; i += 1) {
    const x = block("repeat");
    if (!insert(p, rows(p, []).find((r) => r.key === at), x)) break;
    at = `n${x.id}`;
  }
  expect(size(p)).toBe(7);
  expect(read(write(p))).not.toBe(null);
  while (insert(p, rows(p, [])[0], block("forward")));
  expect(size(p)).toBe(80);
  expect(read(write(p))).not.toBe(null);
});

test("every random maze is a tree and is solved by the right-hand rule", () => {
  const { solution } = LEVELS.at(-1);
  for (let seed = 1; seed <= 60; seed += 1) {
    const maze = makeMaze(seed, 7);
    const open = maze.join("").replaceAll("#", "").length;
    expect(open).toBe(2 * 49 - 1);
    expect(run(maze, solution).state, String(seed)).toBe("won");
  }
  expect(makeMaze(3)).toEqual(makeMaze(3));
});

test("the Python is real Python and the JavaScript is real JavaScript, and both drive the same way", () => {
  // The robot's functions only write down what they are called with, on a map the code knows nothing about.
  const text = "ab3[fi:gem[p|l]]2[];3[r];";
  const names = ["a", "b"];
  const js = toCode(read(text), names, "js").map((l) => l[0]).join("\n");
  const log = [];
  const does = { forward: "f", turnLeft: "l", turnRight: "r", pickUp: "p" };
  new Function(...Object.keys(does), "onGem", js)(...Object.values(does).map((c) => () => log.push(c)), () => log.length % 2 === 0);
  const py = toCode(read(text), names, "python").map((l) => l[0]).join("\n");
  const head = "log = []\ndef forward(): log.append('f')\ndef turn_left(): log.append('l')\ndef turn_right(): log.append('r')\ndef pick_up(): log.append('p')\ndef on_gem(): return len(log) % 2 == 0\n";
  const out = execFileSync("python3", ["-I", "-c", `${head}${py}\nprint(''.join(log))`], { encoding: "utf8", timeout: 20000 });
  expect(out.trim()).toBe(log.join(""));
  expect(log.join("")).toMatch(/^rrrf[lp]f[lp]f[lp]$/);
  for (const l of LEVELS) expect(() => new Function(toCode(read(l.solution), names, "js").map((x) => x[0]).join("\n"))).not.toThrow();
});
test("every level, block and question has words in both languages", () => {
  for (const t of [SV, EN]) {
    expect(Object.keys(t.levels).sort()).toEqual(LEVELS.map((l) => l.id).sort());
    expect(Object.keys(t.asks)).toEqual([...ASKS]);
    for (const b of LEVELS.flatMap((l) => l.blocks)) expect(t.blocks[b]).toBeTruthy();
    for (const s of ["won", "end", "crash", "nothing", "limit", "deep"].filter((x) => x !== "end")) expect(t.say[s]).toBeTruthy();
  }
});
