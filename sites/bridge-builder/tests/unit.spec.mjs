// The model against hand calculations, the levels against real designs, and the fall.
import { expect, test } from "@playwright/test";
import { startFall, stepFall } from "../fall.js";
import * as M from "../model.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";

const level = (id) => M.LEVELS.find((l) => l.id === id);
const bars = (list) => list.map((s) => {
  const [k, ...n] = s.split(" ");
  const [ax, ay, bx, by] = n.map(Number);
  return { a: [ax, ay], b: [bx, by], kind: { w: "wood", s: "steel", c: "cable" }[k] };
});
/** Designs that a person can find, one per level, cheap enough for three stars. */
const GOOD = {
  brook: ["w 1 0 1 1", "w 0 0 1 1", "w 2 0 2 1", "w 2 1 3 0", "w 1 0 2 1", "w 1 1 2 1"],
  river: ["w 0 -1 1 -1", "w 2 -1 2 0", "w 1 -1 2 -1", "w 2 -1 3 -1", "w 4 0 5 -1", "w 0 -1 1 0", "w 1 0 2 -1", "w 4 -1 5 -1", "w 2 0 3 -1", "w 4 -1 4 0", "w 2 -1 3 0", "w 1 -1 1 0"],
  ravine: ["w 1 1 2 1", "w 2 1 3 1", "w 3 0 3 1", "w 3 1 4 1", "w 4 1 5 1", "w 5 1 6 1", "w 6 0 6 1", "s 0 0 1 1", "s 7 0 6 1", "w 1 0 1 1", "w 3 1 4 0", "w 2 1 3 0", "w 5 0 6 1", "w 4 0 5 1", "w 1 1 2 0", "w 4 0 4 1", "w 5 1 6 0", "w 2 0 2 1"],
  ships: ["w 1 1 2 1", "w 2 1 3 1", "w 3 0 3 1", "w 3 1 4 1", "w 4 0 4 1", "w 4 1 5 1", "w 5 0 5 1", "w 5 1 6 1", "w 6 0 6 1", "w 6 1 7 1", "w 7 0 7 1", "w 0 0 1 1", "w 8 0 7 1", "s 2 1 3 0", "w 3 1 4 0", "w 5 1 4 0", "w 6 1 5 0", "w 7 1 6 0", "w 1 0 2 1", "c 0 3 3 0", "c 2 0 3 1"],
  sound: ["w 1 0 1 1", "s 1 1 2 1", "w 2 0 2 1", "s 2 1 3 1", "w 3 0 3 1", "s 3 1 4 1", "w 4 0 4 1", "w 4 1 5 1", "w 5 0 5 1", "w 5 1 6 1", "w 6 0 6 1", "w 6 1 7 1", "w 7 0 7 1", "w 7 1 8 1", "w 8 0 8 1", "w 9 0 9 1", "s 0 0 1 1", "w 10 0 9 1", "w 1 1 2 0", "w 2 1 3 0", "w 3 1 4 0", "w 4 1 5 0", "s 6 1 5 0", "w 8 1 7 0", "w 9 1 8 0", "c 8 1 10 4", "c 0 4 5 1"],
};
const same = (a, b) => ["a", "b"].every((p) => String(a[p]) === String(b[p]));

test("two bars and a joint: the forces are those of the hand calculation", () => {
  // One joint in the middle hangs in two cables at 45 degrees from the banks' towers.
  const l = { id: "x", span: 2, tons: 10, rows: [0, 1], supports: [[0, 1], [2, 1]] };
  const b = bars(["c 0 1 1 0", "c 2 1 1 0"]);
  const r = M.analyse(l, b, null, 0);
  const road = 3 * 4; // kN: half of both pieces of road
  const own = M.MATERIALS.cable.weight * Math.hypot(4, 4); // half of both cables
  for (const m of r.bars.slice(2)) expect(m.force).toBeCloseTo((road + own) / 2 / Math.SQRT1_2, 6);
  for (const m of r.bars.slice(0, 2)) expect(Math.abs(m.force)).toBeLessThan(1e-6);
});
test("the forces in every joint add up to zero", () => {
  const l = level("ravine");
  const b = bars(GOOD.ravine);
  const x = 13;
  const r = M.analyse(l, b, x, l.tons);
  const sums = new Map();
  for (const m of r.bars) {
    const L = M.lengthOf(m);
    for (const [p, q] of [[m.a, m.b], [m.b, m.a]]) {
      const s = sums.get(M.key(p)) ?? [0, 0];
      sums.set(M.key(p), [s[0] + (m.force * (q[0] - p[0]) * M.CELL) / L, s[1] + (m.force * (q[1] - p[1]) * M.CELL) / L]);
    }
  }
  const held = M.fixed(l);
  const free = [...sums].filter(([id]) => !held.has(id));
  for (const [, [h]] of free) expect(Math.abs(h)).toBeLessThan(1e-6);
  // Upwards the bars must carry the truck and their own weight, all of it.
  const load = M.wheels(l, x, l.tons).reduce((s, [, f]) => s + f, 0) + M.weight(b) * 9.81 + 3 * 28;
  const lifted = [...sums].filter(([id]) => held.has(id)).reduce((s, [, [, v]]) => s - v, 0);
  const atBanks = [...r.bars].reduce((s, m) => s + [m.a, m.b].filter((p) => held.has(M.key(p))).length * ((m.kind === "deck" ? 3 : M.MATERIALS[m.kind].weight) * M.lengthOf(m)) / 2, 0);
  expect(lifted + atBanks).toBeCloseTo(load, 3);
});
test("a bar twice as long takes a quarter before it buckles", () => {
  const one = M.limits({ a: [0, 0], b: [0, 2], kind: "steel" });
  const two = M.limits({ a: [0, 0], b: [0, 4], kind: "steel" });
  expect(one.buckles && two.buckles).toBe(true);
  expect(one.push / two.push).toBeCloseTo(4, 6);
  expect(one.pull).toBe(two.pull);
  expect(M.limits({ a: [0, 0], b: [3, 1], kind: "cable" }).push).toBe(0);
});
test("a square folds, a triangle does not", () => {
  const l = level("brook");
  const square = bars(["w 0 0 1 1", "w 1 0 1 1", "w 1 1 2 1", "w 2 0 2 1", "w 2 1 3 0"]);
  expect(M.analyse(l, square, null, 0).stable).toBe(false);
  expect(M.analyse(l, [...square, ...bars(["w 1 0 2 1"])], null, 0).stable).toBe(true);
  expect(M.analyse(l, [], null, 0).stable).toBe(false);
});
test("a cable that would be pushed goes slack", () => {
  const l = level("brook");
  const b = [...bars(GOOD.brook), ...bars(["c 1 1 2 0"])];
  const slack = [2, 6, 10, 14].map((x) => M.analyse(l, b, x, 12).bars.find((m) => m.kind === "cable")).map((m) => m.slack);
  expect(slack).toContain(true);
  for (const x of [2, 6, 10, 14]) expect(M.analyse(l, b, x, 12).bars.every((m) => m.kind !== "cable" || m.force >= 0)).toBe(true);
});
test("the wheels carry the whole truck, but only on the bridge", () => {
  const l = level("ravine");
  expect(M.wheels(l, 14, 40).reduce((s, [, f]) => s + f, 0)).toBeCloseTo(40 * 9.81, 6);
  expect(M.wheels(l, 3, 40)).toHaveLength(1);
  expect(M.wheels(l, -1, 40)).toHaveLength(0);
});
test("bars are refused where they do not belong", () => {
  const l = level("ships");
  const no = (...a) => M.refuse(l, bars(GOOD.ships), ...a);
  expect(no([0, 0], [1, -1], "wood")).toBe("outside");
  expect(no([0, 0], [0, 0], "wood")).toBe("same");
  expect(no([1, 0], [2, 0], "steel")).toBe("road");
  expect(no([1, 0], [3, 1], "wood")).toBe("long");
  expect(no([1, 0], [1, 2], "steel")).toBe("through");
  expect(no([1, 1], [0, 0], "steel")).toBe("exists");
  expect(no([0.5, 0], [1, 1], "wood")).toBe("outside");
  expect(no([1, 0], [2, 2], "paper")).toBe("outside");
  expect(no([1, 0], [2, 2], "steel")).toBe(null);
});
for (const l of M.LEVELS) test(`three stars can be reached: ${l.id}`, () => {
  const b = bars(GOOD[l.id]);
  b.forEach((m, i) => expect(M.refuse(l, b.slice(0, i), m.a, m.b, m.kind)).toBe(null));
  const r = M.crossing(l, b, l.tons);
  expect(r.stable).toBe(true);
  expect(r.use).toBeLessThan(1);
  expect(M.stars(l, b, true)).toBe(3);
  expect(M.stars(l, b, false)).toBe(0);
});
test("every known bridge may be built, stands, and one of them holds on every level", () => {
  for (const l of M.LEVELS) {
    const uses = M.examples(l).flatMap((id) => ["wood", "steel"].map((kind) => {
      const b = M.EXAMPLES[id](l, kind);
      b.forEach((m, i) => expect(M.refuse(l, b.slice(0, i), m.a, m.b, m.kind), `${l.id} ${id} ${m.a}-${m.b}`).toBe(null));
      const r = M.crossing(l, b, l.tons, 2);
      expect(r.stable, `${l.id} ${id}`).toBe(true);
      return r.use;
    }));
    expect(Math.min(...uses)).toBeLessThan(1);
  }
  expect(M.crossing(level("ravine"), M.EXAMPLES.pratt(level("ravine"), "wood"), 40).use).toBeGreaterThan(1);
});
test("in a Pratt the slanting bars are pulled, in a Howe pushed", () => {
  const l = level("ravine");
  for (const [id, sign] of [["pratt", 1], ["howe", -1]]) {
    const r = M.analyse(l, M.EXAMPLES[id](l, "steel"), 17, 40);
    const slanting = r.bars.filter((m) => m.a[0] !== m.b[0] && m.a[1] !== m.b[1] && ![0, 7].includes(m.a[0]));
    expect(slanting).toHaveLength(5);
    expect(slanting.filter((m) => Math.sign(m.force) === sign).length).toBeGreaterThanOrEqual(4);
  }
});
test("a broken bar leaves the others, and a broken road is remembered", () => {
  const l = level("brook");
  const b = bars(GOOD.brook);
  const less = M.without(l, b, b[0]);
  expect(less).toHaveLength(5);
  expect(less.some((m) => same(m, b[0]))).toBe(false);
  const gone = M.without(l, less, M.deck(l)[1]);
  expect([...gone.noRoad]).toEqual([1]);
  expect(M.analyse(l, gone, null, 0).bars.filter((m) => m.kind === "deck")).toHaveLength(2);
});
test("the fall ends below the road, keeps the bars' lengths and never gives nonsense", () => {
  for (const l of M.LEVELS) {
    const b = M.EXAMPLES.pratt(l, "wood");
    const f = startFall(l, M.without(l, b, b.at(-1)), 10, 6);
    for (let i = 0; i < 240; i += 1) stepFall(f, 1 / 60);
    for (const n of [...f.nodes, f.truck.rear, f.truck.front]) {
      expect(Number.isFinite(n.x) && Number.isFinite(n.y)).toBe(true);
      expect(n.y).toBeGreaterThanOrEqual(f.bottom - 1e-9);
      expect(n.y).toBeLessThan(12);
    }
    expect(Math.min(...f.nodes.map((n) => n.y))).toBeLessThan(-3);
    for (const k of f.links) expect(Math.abs(Math.hypot(k.a.x - k.b.x, k.a.y - k.b.y) - k.L)).toBeLessThan(0.6);
  }
});
test("levels, examples and reasons have words in both languages", () => {
  for (const t of [SV, EN]) {
    expect(Object.keys(t.levels)).toEqual(M.LEVELS.map((l) => l.id));
    expect(Object.keys(t.examples).sort()).toEqual(Object.keys(M.EXAMPLES).sort());
    expect(Object.keys(t.no).sort()).toEqual(["exists", "long", "outside", "road", "through"]);
  }
});
