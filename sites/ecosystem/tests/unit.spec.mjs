// Plants that grow, animals that eat, and a forest that hangs together.
import { expect, test } from "@playwright/test";
import { ANIMALS, CUT, END, H, KEYS, KINDS, makeForest, outcome, STARTS, summer, TESTS, W, wet, YEAR } from "../model.js";
import { COLOURS } from "../scene.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";

const run = (f, years) => {
  for (let i = 0; i < years * YEAR; i += 1) f.step();
  return f.now();
};

test("plants alone fill the forest, and nothing leaves its bounds", () => {
  const f = makeForest({ start: STARTS.plants });
  const n = run(f, 15);
  expect(n.trees).toBeGreaterThan(95);
  expect(n.trees).toBeLessThanOrEqual(100);
  expect(n.grass).toBeGreaterThan(35);
  expect(f.grass.every((v) => v >= 0 && v <= 1)).toBe(true);
  expect(f.grass.every((v, i) => !wet((i % W) + 0.5, Math.floor(i / W) + 0.5) || v === 0)).toBe(true);
});
test("everyone lives on for twenty years with all kinds in place", () => {
  for (const seed of [1, 2, 3, 4]) {
    const f = makeForest({ seed });
    const n = run(f, 20);
    for (const k of ANIMALS) expect(n[k], `${k} ${seed}`).toBeGreaterThan(0);
    expect(n.trees).toBeGreaterThan(25);
    expect(n.deer).toBeLessThan(200);
  }
});
test("without the wolf the deer multiply and the young trees go", () => {
  for (const seed of [1, 2, 3]) {
    const [a, b] = [makeForest({ seed }), makeForest({ seed, start: STARTS.noWolf })].map((f) => run(f, 18));
    expect(b.deer).toBeGreaterThan(a.deer * 1.8);
    expect(b.trees).toBeLessThan(a.trees * 0.7);
  }
});
test("predators without prey starve, and prey without food do not outnumber the forest", () => {
  const f = makeForest({ start: STARTS.hunters });
  expect(run(f, 6)).toMatchObject({ fox: 0, wolf: 0 });
  expect(f.events.sort()).toEqual(["fox", "wolf"]);
  const hares = makeForest({ start: STARTS.hares });
  let most = 0;
  for (let y = 0; y < 12; y += 1) most = Math.max(most, run(hares, 1).hare);
  expect(most).toBeGreaterThan(200);
  expect(most).toBeLessThan(700);
});
test("no animal is ever outside the forest or in the lake", () => {
  const f = makeForest({ seed: 9 });
  for (let i = 0; i < 200; i += 1) {
    f.step();
    if (f.animals.some((a) => !(a.x >= 0 && a.x < W && a.y >= 0 && a.y < H) || wet(Math.floor(a.x) + 0.5, Math.floor(a.y) + 0.5) || !(a.e > 0))) throw new Error("an animal is where it cannot be");
  }
});
test("the same seed gives the same forest, another seed another", () => {
  const [a, b, c] = [makeForest({ seed: 5 }), makeForest({ seed: 5 }), makeForest({ seed: 6 })].map((f) => run(f, 2));
  expect(a).toEqual(b);
  expect(a).not.toEqual(c);
});
test("animals can be let out near a place, never too many and never in the lake", () => {
  const f = makeForest({ start: STARTS.plants });
  f.add("deer", 5, [10, 10]);
  expect(f.count("deer")).toBe(5);
  expect(f.animals.every((a) => Math.abs(a.x - 10) < 3 && Math.abs(a.y - 10) < 3)).toBe(true);
  f.add("wolf", 5, [34, 9]);
  expect(f.count("wolf")).toBe(0);
  f.add("wolf", 500);
  expect(f.count("wolf")).toBe(KINDS.wolf.most);
  f.remove("wolf");
  expect(f.count("wolf")).toBe(0);
});
test("planting and burning change only what is near", () => {
  const f = makeForest({ start: STARTS.plants });
  const old = f.trees[29 * W + 47];
  f.plant("fire", [10, 10], 4);
  expect(f.trees[10 * W + 10]).toBeCloseTo(0.02, 5);
  f.plant("trees", [10, 10], 2);
  expect(f.trees[10 * W + 10]).toBeCloseTo(0.8, 5);
  expect(f.trees[10 * W + 13]).toBeCloseTo(0.02, 5);
  expect(f.trees[29 * W + 47]).toBe(old);
});
test("winter stops the growth and hard winters cost more", () => {
  const year = Array.from({ length: YEAR }, (_, w) => summer(w));
  expect(Math.min(...year)).toBe(0);
  expect(year.indexOf(Math.max(...year))).toBeGreaterThan(18);
  expect(year.indexOf(Math.max(...year))).toBeLessThan(30);
  // Energy left in the bodies at the end of the first winter, before the spring evens it out.
  const [mild, hard] = [false, true].map((winter) => {
    const f = makeForest({ start: STARTS.whole, winter });
    for (let i = 0; i < 48; i += 1) f.step();
    return f.animals.reduce((sum, a) => sum + a.e, 0) / f.animals.length;
  });
  expect(hard).toBeLessThan(mild);
});
test("the outcome compares the years before with the years after", () => {
  const log = [];
  for (let w = 14; w <= END; w += 4) log.push([w, { deer: w > CUT ? 300 : 100, hare: w > CUT ? 10 : 100, fox: w > CUT ? 21 : 20, wolf: 0 }]);
  expect(outcome(log, "deer")).toMatchObject({ before: 100, after: 300, what: "more" });
  expect(outcome(log, "hare").what).toBe("fewer");
  expect(outcome(log, "fox").what).toBe("same");
});
test("every kind and every experiment has words in both languages", () => {
  for (const t of [SV, EN]) {
    expect(Object.keys(t.kinds)).toEqual(KEYS);
    expect(Object.keys(t.the)).toEqual([...ANIMALS]);
    expect(Object.keys(t.tests)).toEqual(["free", ...TESTS.map((x) => x.id)]);
    expect(Object.keys(t.starts)).toEqual(Object.keys(STARTS));
  }
  expect(Object.keys(COLOURS)).toEqual(KEYS);
  for (const x of TESTS) expect(x.ask).not.toContain(x.gone);
});
