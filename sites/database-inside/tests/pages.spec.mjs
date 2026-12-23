// The page model against PostgreSQL's own pages (read with pageinspect), the buffer pool against a
// plain reference, and what the order of keys does.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { KEY_ORDERS, arrival, growth } from "../keys.js";
import { MAX_NOTE, PAGE_SIZE, createHeap, deleteRow, freeBytes, insertRow, rowSize, rowsPerPage, usage, vacuumHeap } from "../pages.js";
import { MAX_USE, POLICIES, TABLE_PAGES, WORKLOADS, createPool, hitRate, rate, request, workload } from "../pool.js";
import { makeRandom } from "../prng.js";
import { apply, heapText, heapWork } from "./heap-work.mjs";

const real = JSON.parse(readFileSync(new URL("./pages.json", import.meta.url), "utf8"));
const short = (text) => createHash("sha256").update(text).digest("hex").slice(0, 8);

test(`600 tables with random work: every line pointer is where PostgreSQL ${real.version.split(" ")[0]} has it`, () => {
  let compared = 0;
  const wrong = [];
  real.runs.forEach((run, i) => {
    const work = heapWork(i + 1);
    const heap = createHeap(work);
    work.ops.forEach((op, at) => {
      apply(heap, op);
      if (at % 15 !== 14) return;
      const n = (at - 14) / 15;
      compared += 1;
      if (run.pages) expect(heapText(heap)).toBe(run.pages[n]); // the first table in full, to see a difference
      if (short(heapText(heap)) !== run.digest.slice(n * 8, n * 8 + 8)) wrong.push(`table ${i + 1}, after ${at + 1} changes`);
    });
  });
  expect(wrong).toEqual([]);
  expect(compared).toBe(3600);
});

test("sizes: short and long texts, TOAST, fill factor and impossible values", () => {
  expect(rowSize(0).length).toBeLessThan(rowSize(126).length);
  expect(rowSize(127).length - rowSize(126).length, "a text from 127 bytes on has a header of four bytes").toBeGreaterThan(1);
  expect(rowSize(1000).chunks).toBe(0);
  expect(rowSize(8000).chunks).toBe(Math.ceil(8000 / 1996));
  expect(rowSize(MAX_NOTE).chunks).toBe(Math.ceil(MAX_NOTE / 1996));
  expect(rowsPerPage(100, 100)).toBeGreaterThan(rowsPerPage(100, 50) * 1.8);
  const heap = createHeap({ fillFactor: 100 });
  for (let i = 0; i < 300; i += 1) insertRow(heap, 100, 3);
  expect(heap.pages).toHaveLength(3);
  expect(insertRow(heap, 100, 3), "no more pages than allowed").toBeNull();
  for (const page of heap.pages) {
    const u = usage(page);
    expect(u.header + u.pointers + u.rows + u.dead + u.free, "the parts make a whole page").toBe(PAGE_SIZE);
    expect(freeBytes(page)).toBeGreaterThanOrEqual(0);
  }
  expect(deleteRow(heap, 0, 0)).toBe(true);
  expect(deleteRow(heap, 0, 0), "only once").toBe(false);
  expect(vacuumHeap(heap)).toBe(1);
  expect(insertRow(heap, 100, 3)).toMatchObject({ page: 0, slot: 0 });
});

test("the buffer pool gives the hits of a plain reference, for both rules", () => {
  for (const policy of POLICIES) for (const size of [1, 2, 7, 20, 60]) for (const kind of WORKLOADS) {
    const pool = createPool(policy, size);
    let list = []; // lru: the pages, most recent last. clock: [page, counter] per frame
    let hand = 0;
    for (const page of workload(kind, 1500, makeRandom(size))) {
      let hit;
      if (policy === "lru") {
        hit = list.includes(page);
        list = [...list.filter((x) => x !== page), page].slice(-size);
      } else {
        const at = list.findIndex(([x]) => x === page);
        hit = at >= 0;
        if (hit) list[at][1] = Math.min(MAX_USE, list[at][1] + 1);
        else if (list.length < size) list.push([page, 1]);
        else {
          while (list[hand][1] > 0) {
            list[hand][1] -= 1;
            hand = (hand + 1) % size;
          }
          list[hand] = [page, 1];
          hand = (hand + 1) % size;
        }
      }
      if (request(pool, page).hit !== hit) throw new Error(`${policy} ${size} ${kind}: page ${page}`);
    }
    expect(new Set(pool.frames.filter(Boolean).map((f) => f.page)).size, "no page twice").toBe(pool.where.size);
    expect(hitRate(pool)).toBeGreaterThanOrEqual(0);
  }
});

test("what the page says about the workloads is true", () => {
  const requests = (kind) => workload(kind, 2000, makeRandom(5));
  for (const policy of POLICIES) {
    expect(rate(policy, 30, requests("hot")), "the mission can be solved").toBeGreaterThanOrEqual(0.8);
    expect(rate(policy, 20, requests("hot"))).toBeLessThan(0.75);
    for (const size of [10, 50, 90]) expect(rate(policy, size, requests("scan")), "a pool smaller than the table is no help for a scan").toBe(0);
    expect(rate(policy, TABLE_PAGES, requests("scan"))).toBeCloseTo(0.95, 5);
  }
  for (const bad of [["fifo", 3], ["lru", 0], ["lru", 1.5]]) expect(() => createPool(...bad)).toThrow(RangeError);
});

test("keys in order fill the pages; random keys split them in the middle and need more of them in memory", () => {
  const rows = Object.fromEntries(KEY_ORDERS.map((kind) => [kind, growth(kind)]));
  for (const kind of KEY_ORDERS) {
    expect(new Set(arrival(kind)).size).toBe(5000);
    expect(rows[kind].sorted).toBe(true);
  }
  expect(rows.sequence.fill).toBeGreaterThan(0.88);
  expect(rows.uuid7.fill).toBeGreaterThan(0.85);
  expect(rows.uuid4.fill).toBeLessThan(0.75);
  expect(rows.uuid4.leaves).toBeGreaterThan(rows.uuid7.leaves * 1.2);
  expect(rows.uuid4.reads).toBeGreaterThan(rows.sequence.reads * 10);
  expect(rows.uuid7.reads).toBeLessThan(rows.uuid4.reads / 5);
});
