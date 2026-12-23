// The B+tree against a reference (a plain set) in tens of thousands of seeded operations, its own
// rules after every single one, and the size formula against real PostgreSQL indexes.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import * as B from "../btree.js";
import { KEY_TYPES, PAGE_SIZE, shape } from "../levels.js";
import { below, makeRandom, shuffled } from "../prng.js";
import { treeLayout } from "../tree-layout.js";

const BYTES = { int: 4, ...KEY_TYPES };
const sizes = JSON.parse(readFileSync(new URL("./index-size.json", import.meta.url), "utf8"));

test("60 random trees: 90 000 operations give the answers of a plain set and never break a rule", () => {
  const seen = {};
  let operations = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    const random = makeRandom(seed);
    const tree = B.createTree(3 + below(random, 14));
    const reference = new Set();
    const span = [30, 200, 900][seed % 3];
    for (let i = 0; i < 1500; i += 1) {
      const key = 1 + below(random, span);
      const emit = (event) => (seen[event.type] = (seen[event.type] ?? 0) + 1);
      const growing = Math.floor(i / 300) % 2 === 0;
      if (random() < (growing ? 0.7 : 0.3)) {
        if (B.insert(tree, key, emit) === reference.has(key)) throw new Error(`insert ${key}, seed ${seed}, step ${i}`);
        reference.add(key);
      } else {
        if (B.remove(tree, key, emit) !== reference.has(key)) throw new Error(`remove ${key}, seed ${seed}, step ${i}`);
        reference.delete(key);
      }
      operations += 1;
      const faults = B.faults(tree);
      if (faults.length) throw new Error(`seed ${seed}, order ${tree.order}, step ${i}: ${faults.join("; ")}`);
      if (i % 10) continue;
      const from = 1 + below(random, span);
      const to = from + below(random, span);
      const want = [...reference].filter((k) => k >= from && k <= to).sort((a, b) => a - b);
      if (B.range(tree, from, to).join() !== want.join()) throw new Error(`range ${from}–${to}, seed ${seed}, step ${i}`);
      if (B.lookup(tree, from) !== reference.has(from)) throw new Error(`lookup ${from}, seed ${seed}, step ${i}`);
    }
    expect(B.allKeys(tree)).toEqual([...reference].sort((a, b) => a - b));
    expect(tree.size).toBe(reference.size);
  }
  expect(operations).toBe(90_000);
  // Every kind of step was exercised, many times.
  for (const kind of ["split", "newRoot", "borrow", "merge", "low", "parent", "exists", "absent"]) expect(seen[kind], kind).toBeGreaterThan(500);
});

test("the check of the rules sees a broken tree", () => {
  const grown = () => {
    const tree = B.createTree(4);
    for (const key of shuffled(60, makeRandom(3))) B.insert(tree, key);
    expect(B.faults(tree)).toEqual([]);
    return tree;
  };
  const breaks = [
    (tree) => B.leaves(tree)[2].keys.reverse(),
    (tree) => B.leaves(tree)[1].keys.pop() && B.leaves(tree)[1].keys.splice(0),
    (tree) => (B.leaves(tree)[0].next = B.leaves(tree)[2].id),
    (tree) => (B.levels(tree)[0][0].keys[0] += 25),
    (tree) => B.leaves(tree)[3].keys.push(9999),
    (tree) => (tree.size += 1),
  ];
  for (const damage of breaks) {
    const tree = grown();
    damage(tree);
    expect(B.faults(tree).length, damage.toString()).toBeGreaterThan(0);
  }
});

test("a look-up reads one page per level, a range follows the leaves, and small trees behave", () => {
  const tree = B.createTree(4);
  expect(B.height(tree)).toBe(1);
  expect(B.lookup(tree, 1)).toBe(false);
  expect(B.range(tree, 1, 10)).toEqual([]);
  expect(B.remove(tree, 5)).toBe(false);
  for (let key = 1; key <= 100; key += 1) B.insert(tree, key);
  const events = [];
  expect(B.lookup(tree, 57, (e) => events.push(e))).toBe(true);
  expect(B.touched(events).read).toHaveLength(B.height(tree));
  expect(B.touched(events).written).toHaveLength(0);
  const steps = [];
  expect(B.range(tree, 20, 40, (e) => steps.push(e))).toHaveLength(21);
  expect(B.touched(steps).read.length).toBeLessThan(B.height(tree) + 14);
  expect(B.range(tree, 20, 40, () => {}, 5)).toEqual([20, 21, 22, 23, 24]);
  for (const order of [2, 2.5, 513, NaN, "4"]) expect(() => B.createTree(order)).toThrow(RangeError);
  for (let key = 100; key >= 1; key -= 1) expect(B.remove(tree, key)).toBe(true);
  expect(B.stats(tree)).toMatchObject({ keys: 0, levels: 1, pages: 1 });
});

test("the drawing keeps the pages of a level apart, inside the picture, for every size of tree", () => {
  for (const [order, n] of [[3, 1], [3, 60], [3, 500], [4, 200], [16, 500]]) {
    const tree = B.createTree(order);
    for (const key of shuffled(n, makeRandom(n))) B.insert(tree, key);
    const rows = B.snapshot(tree);
    const plan = treeLayout(rows, order);
    expect(plan.boxes).toHaveLength(B.stats(tree).pages);
    for (const row of rows) {
      const boxes = row.map(({ id }) => plan.boxes.find((box) => box.id === id));
      boxes.forEach((box, i) => {
        const fine = [box.x, box.y, box.width, box.height].every(Number.isFinite) && box.x >= 0 && box.x + box.width <= plan.width + 0.01 && (!i || box.x >= boxes[i - 1].x + boxes[i - 1].width);
        if (!fine) throw new Error(`order ${order}, ${n} keys: ${JSON.stringify(box)}`);
      });
    }
  }
});

test(`index sizes agree to the page with PostgreSQL ${sizes.version.split(" ")[0]}, up to ten million rows`, () => {
  expect(sizes.built).toHaveLength(25);
  expect(Math.max(...sizes.built.map((x) => x.rows))).toBe(10_000_000);
  for (const real of sizes.built) {
    if (!(real.key in BYTES)) throw new Error(real.key);
    const plan = shape(real.rows, BYTES[real.key]);
    expect({ levels: plan.levels, leaves: plan.pages[0], inner: plan.pages.slice(1).reduce((a, b) => a + b, 0) }, `${real.rows} ${real.key}`).toEqual({ levels: real.levels, leaves: real.leaves, inner: real.inner });
    expect(plan.bytes + PAGE_SIZE, "PostgreSQL has one more page, with facts about the index").toBe(real.bytes);
  }
  // The answers that the page shows.
  expect(shape(1e9, KEY_TYPES.bigint)).toMatchObject({ levels: 4, perLeaf: 366, perInner: 284 });
  expect(shape(1e9, KEY_TYPES.text36).levels).toBe(5);
  for (const rows of [0, -1, NaN, 1e14]) expect(() => shape(rows, 8)).toThrow(RangeError);
});
