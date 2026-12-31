// The network, the trains and the computer that never lets two of them have the same piece.
import { expect, test } from "@playwright/test";
import { dice } from "../paint.js";
import { LATE, LEVELS, LONG, makeRailway, network } from "../model.js";
import { COLOURS, hit, post } from "../scene.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";

const level = (id) => LEVELS.find((l) => l.id === id);
const run = (l, { computer = false, each = () => {}, until = 400 } = {}) => {
  const w = makeRailway(l);
  w.computer = computer;
  while (!w.over && w.time < until) {
    each(w);
    w.step(0.25);
  }
  return w;
};

for (const l of LEVELS) test(`the network hangs together: ${l.id}`, () => {
  const net = network(l);
  for (const [id, near] of Object.entries(net.next)) expect(near.length, id).toBe(l.switches[id] ? 3 : l.crossings?.[id] ? 4 : near.length === 1 ? 1 : 2);
  for (const [id, arms] of Object.entries(l.switches)) expect([...arms].sort()).toEqual([...net.next[id]].sort());
  for (const [id, from] of Object.entries(l.signals)) expect(net.next[id]).toContain(from);
  for (const [, from, to, , via] of l.trains) {
    expect(net.route(from, net.next[from][0], to, via), `${from} ${to}`).not.toBe(null);
    expect(COLOURS[to]).toBeTruthy();
    expect(l.trains.some((t) => t[1] === to || t[2] === from)).toBe(false);
  }
  expect(Object.keys(l.switches).length + Object.keys(l.signals).length).toBeLessThanOrEqual(9);
});
for (const l of LEVELS) test(`the computer gets everyone through as fast as promised: ${l.id}`, () => {
  const w = run(l, { computer: true });
  expect(w).toMatchObject({ over: "won", done: l.trains.length });
  expect(Math.abs(w.mean() - l.par)).toBeLessThan(1);
  expect(w.stars()).toBe(3);
});
for (const l of LEVELS) test(`doing nothing never wins: ${l.id}`, () => {
  expect(run(l).over).toMatch(/wrong|late/);
});
test("only green signals lead to collisions where tracks meet", () => {
  for (const id of ["merge", "cross", "knot", "rush"]) {
    const w = run(level(id), { each: (x) => {
      for (const g of Object.keys(x.green)) x.green[g] = true;
    } });
    expect(w.over, id).toBe("crash");
    expect(w.crash.every(Number.isFinite)).toBe(true);
  }
});
test("the computer is safe with any timetable", () => {
  const random = dice(11);
  for (const l of LEVELS) for (let k = 0; k < 4; k += 1) {
    const kinds = l.trains.map((t) => t.slice(1));
    const trains = Array.from({ length: 8 }, (_, i) => [i * 5 + random() * 8, ...kinds[Math.floor(random() * kinds.length)]]).sort((a, b) => a[0] - b[0]);
    const w = run({ ...l, trains }, { computer: true });
    expect(w.over, `${l.id} ${k} ${JSON.stringify(trains)}`).toMatch(/won|late/);
    expect(w.trains.every((t) => t.v >= 0)).toBe(true);
  }
});

test("a train stops at red, goes at green and cannot stop for a signal that changes too late", () => {
  const l = { ...level("merge"), trains: [[0, "M", "O"]] };
  const w = makeRailway(l);
  w.step(10);
  expect(w.trains[0].v).toBe(0);
  const [x] = w.spot(w.trains[0], 0);
  expect(x).toBeGreaterThan(9.5);
  expect(x).toBeLessThan(11);
  expect(w.toggle("g")).toBe(true);
  w.step(3);
  expect(w.trains[0].path).toContain("a");
  const fast = makeRailway(l);
  fast.toggle("g");
  while (fast.spot(fast.trains[0] ?? { path: ["M", "g"], s: 0 }, 0)[0] < 10.3) fast.step(0.05);
  fast.toggle("g");
  fast.step(3);
  expect(fast.trains[0].path).toContain("a");
});
test("a train follows the switch, and the switch cannot be moved under it", () => {
  const l = { ...level("fork"), trains: [[0, "I", "B"]] };
  const w = makeRailway(l);
  w.toggle("s");
  while (!w.locked("s")) w.step(0.1);
  expect(w.toggle("s")).toBe(false);
  while (w.locked("s")) w.step(0.1);
  expect(w.toggle("s")).toBe(true);
  while (!w.over) w.step(0.5);
  expect(w.over).toBe("won");
  const wrong = makeRailway(l);
  while (!wrong.over) wrong.step(0.5);
  expect(wrong).toMatchObject({ over: "wrong", wrong: { to: "B", at: "A" } });
});
test("a fast train behind a slow one brakes instead of running into it", () => {
  const w = run({ ...level("fork"), trains: [[0, "I", "A", 0.4], [9, "I", "A", 1.6]] }, { each: (x) => {
    if (x.trains.length === 2) {
      const [a, b] = x.trains.map((t) => x.spot(t, 0)[0]);
      if (a - b < LONG) throw new Error("too close");
    }
  } });
  expect(w.over).toBe("won");
});
test("a train is as long everywhere, also through a switch", () => {
  const w = makeRailway(level("fork"));
  for (let i = 0; i < 60; i += 1) {
    w.step(0.2);
    for (const t of w.trains) {
      const b = w.body(t);
      for (let k = 1; k < b.length; k += 1) if (Math.hypot(b[k][0] - b[k - 1][0], b[k][1] - b[k - 1][1]) > 0.61) throw new Error("the train came apart");
    }
  }
  expect(LATE).toBeGreaterThan(60);
});
test("every control can be pointed at", () => {
  for (const l of LEVELS) {
    for (const id of Object.keys(l.switches)) expect(hit(l, l.nodes[id]), `${l.id} ${id}`).toBe(id);
    for (const id of Object.keys(l.signals)) expect(hit(l, [post(l, id).x, post(l, id).y]), `${l.id} ${id}`).toBe(id);
    expect(hit(l, [20, -9])).toBe(null);
  }
});
test("every line has words in both languages", () => {
  for (const t of [SV, EN]) expect(Object.keys(t.levels)).toEqual(LEVELS.map((l) => l.id));
});
