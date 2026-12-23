// The teaching planner against the plans and costs that PostgreSQL gave for every question and
// every set of indexes, and the sizes it reckons with against the real files.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { INDEXES, INDEX_IDS, QUERIES, QUERY_IDS, ROWS, holds, indexSql, makeOrders, querySql } from "../orders.js";
import { facts, fit, indexSet, maskOf, pagesTouched, pagesWritten, plan, queryById } from "../planner.js";
import { REAL, realPlan } from "../plans-real.js";

const real = JSON.parse(readFileSync(new URL("./plans.json", import.meta.url), "utf8"));
const { pg } = real;

/** The plan in the words that the recordings use. */
const modelName = (p) => ({ seq: "Seq Scan", sort: "Limit < Sort < Seq Scan", index: `Index Scan ${p.indexes[0]}`, only: `Index Only Scan ${p.indexes[0]}`, bitmap: `Bitmap Heap Scan < Bitmap Index Scan ${p.indexes[0]}`, and: `BitmapAnd ${p.indexes.join("+")}` })[p.kind];
const realName = (text) => {
  if (text.startsWith("Limit < Index Scan")) return `Index Scan ${text.split(" ").at(-1)}`;
  if (text.includes("BitmapAnd")) return `BitmapAnd ${[...text.matchAll(/i_\w+/g)].map((m) => m[0]).sort((a, b) => INDEX_IDS.indexOf(a) - INDEX_IDS.indexOf(b)).join("+")}`;
  return text.replace(/ \(.*$/, "");
};

test(`3584 cases: the same way as PostgreSQL ${pg.version.split(" ")[0]} in 3568, and near ties in the other 16`, () => {
  const other = [];
  let cases = 0;
  let worst = 0;
  for (const query of QUERIES) {
    for (let mask = 0; mask < 2 ** INDEXES.length; mask += 1) {
      const best = plan(query, indexSet(mask)).plans[0];
      const [want, cost] = [realName(pg.plans[pg.chosen[query.id][mask]]), pg.costs[query.id][mask]];
      cases += 1;
      worst = Math.max(worst, Math.abs(best.cost / cost - 1));
      if (modelName(best) !== want) other.push({ query: query.id, model: modelName(best), want, gap: Math.abs(best.cost / cost - 1) });
    }
  }
  expect(cases).toBe(3584);
  expect(other).toHaveLength(16);
  // All of one kind: two indexes that both begin with the customer.
  for (const one of other) expect(one).toMatchObject({ query: "customer", model: "Bitmap Heap Scan < Bitmap Index Scan i_cust_created", want: "Bitmap Heap Scan < Bitmap Index Scan i_cust_amount" });
  expect(Math.max(...other.map((x) => x.gap))).toBeLessThan(0.05);
  expect(worst, "the costs differ by at most 9 %").toBeLessThan(0.09);
});

test("the table, the indexes and the guesses have the sizes of the real ones", () => {
  const f = facts();
  expect(f.pages).toBe(pg.pages.orders);
  for (const [id, index] of Object.entries(f.indexes)) expect(index.pages, id).toBe(pg.pages[id]);
  for (const [column, { correlation }] of Object.entries(f.columns)) if (pg.correlation[column] !== undefined) expect(correlation, column).toBeCloseTo(pg.correlation[column], 1);
  const rows = makeOrders();
  expect(rows).toHaveLength(ROWS);
  expect(rows).toEqual(makeOrders());
  for (const query of QUERIES) {
    const count = rows.filter((row) => query.where.every((c) => holds(row, c))).length;
    if (!query.limit) expect(count, query.id).toBe(pg.rows[query.id].actual);
    // For LIKE the lab counts the rows; PostgreSQL guesses 77 (the page says so).
    if (["prefix", "suffix"].includes(query.id)) {
      expect(pg.rows[query.id].estimated).toBe(77);
      continue;
    }
    const guess = plan(query, []).plans[0].rows;
    expect(Math.abs(guess - pg.rows[query.id].estimated), `${query.id}: ${guess} and ${pg.rows[query.id].estimated}`).toBeLessThanOrEqual(Math.max(3, 0.05 * pg.rows[query.id].estimated));
  }
});

test("a better index never makes the best plan dearer, and every plan has sane numbers", () => {
  for (const query of QUERIES) {
    const costs = Array.from({ length: 256 }, (_, mask) => plan(query, indexSet(mask)).plans);
    costs.forEach((plans, mask) => {
      plans.forEach((p, i) => {
        if (![p.cost, p.rows, p.pages, p.looked].every((v) => Number.isFinite(v) && v >= 0)) throw new Error(`${query.id} ${mask}: ${JSON.stringify(p)}`);
        if (i && p.cost < plans[i - 1].cost) throw new Error(`${query.id} ${mask}: not sorted`);
      });
      for (let bit = 0; bit < 8; bit += 1) if (!((mask >> bit) & 1) && costs[mask | (1 << bit)][0].cost > plans[0].cost + 1e-9) throw new Error(`${query.id} ${mask} + ${bit}`);
    });
  }
  expect(pagesTouched(1, 183)).toBe(1);
  expect(pagesTouched(1e6, 183)).toBe(183);
  expect(maskOf(indexSet(173))).toBe(173);
});

test("why an index is refused: function, leading %, partial, wrong first column", () => {
  const reason = (index, query) => fit(INDEXES.find((x) => x.id === index), queryById(query)).refused ?? plan(queryById(query), [index]).refused[0]?.reason ?? null;
  expect(reason("i_email", "lower")).toBe("function");
  expect(reason("i_email", "suffix")).toBe("suffix");
  expect(reason("i_open", "customer")).toBe("partial");
  expect(reason("i_status", "customer")).toBe("column");
  expect(reason("i_lower", "lower")).toBeNull();
  expect(reason("i_cust_created", "customer")).toBeNull();
  // The real databases agree that these four cannot be used.
  for (const [index, query] of [["i_email", "lower"], ["i_email", "suffix"], ["i_open", "customer"], ["i_status", "customer"]]) for (const db of ["pg", "my", "lite"]) {
    const text = realPlan(db, query, maskOf([index]));
    if (text !== null && index !== "i_email") expect(text, `${db} ${query}`).not.toContain(index);
    if (text !== null && index === "i_email") expect(text, `${db} ${query}`).not.toMatch(/^(SEARCH|ref|Index Scan|Bitmap)/);
  }
});

test("the plans shown on the page are the recorded ones", () => {
  for (const db of ["pg", "my", "lite"]) {
    expect(REAL[db].name).toContain(real[db].version.split(/[ -]/)[0]);
    for (const query of QUERY_IDS) for (let mask = 0; mask < 256; mask += 1) {
      const index = real[db].chosen[query][mask];
      if (realPlan(db, query, mask) !== (index === null ? null : real[db].plans[index])) throw new Error(`${db} ${query} ${mask}`);
    }
  }
});

test("the pages a new row changes, and the SQL", () => {
  expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => pagesWritten(INDEX_IDS.slice(0, n)))).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 9]);
  expect(pagesWritten(["i_open"], { status: "open" })).toBe(3);
  expect(indexSql(INDEXES.find((x) => x.id === "i_open"))).toMatch(/^CREATE INDEX i_open ON orders \(created\) WHERE status = 'open';$/);
  expect(querySql(queryById("covered"))).toMatch(/^SELECT customer_id, amount FROM orders WHERE customer_id = \d+;$/);
});
