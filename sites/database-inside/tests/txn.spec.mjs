// The transaction model against recordings of real databases: every order of the stories on the
// page, and random scripts that go beyond them.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { MATRIX, STANDARD, finished, matrix, possible, suggested, verdictOf } from "../anomalies.js";
import { SCENARIO_IDS, allows, setupOf } from "../scenarios.js";
import { ENGINES, LEVELS, allOrders, available, committedRows, createWorld, horizon, locksOf, play, sees, step } from "../txn.js";
import { fuzzCase } from "./txn-fuzz.mjs";
import { digest, runKey, runText } from "./txn-text.mjs";

const load = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
const real = load("./txn-real.json");
const fuzz = load("./txn-fuzz.json");
export const RUNS = { orders: 2768, scripts: 4200 };

test(`every order of the stories: the same answers, waits, errors and rows as PostgreSQL ${real.versions.pg.split(" ")[0]} and MySQL ${real.versions.my.split("-")[0]}`, () => {
  const wrong = [];
  let runs = 0;
  for (const [key, { results, orders }] of Object.entries(real.runs)) {
    for (const [order, value] of Object.entries(orders)) {
      const [index, ...waits] = value.split(" ");
      const model = runKey(key, order);
      runs += 1;
      if (model.text !== results[Number(index)] || model.waits !== waits.join(" ")) wrong.push(`${key} ${order}: real ${results[Number(index)]} [${waits.join(" ")}], model ${model.text} [${model.waits}]`);
    }
  }
  expect(wrong.slice(0, 5)).toEqual([]);
  expect(runs).toBe(RUNS.orders);
});

test("the recordings hold every order that the lab allows, for every story, database and level", () => {
  for (const scenario of SCENARIO_IDS) {
    if (scenario === "bloat") continue; // three sessions: every 25th order was recorded
    for (const engine of ENGINES) for (const level of LEVELS) {
      if (!allows(scenario, engine)) continue;
      const orders = allOrders(setupOf(scenario, engine, level));
      expect(Object.keys(real.runs[`${scenario}/${engine}/${level}`].orders).sort(), `${scenario} ${engine} ${level}`).toEqual(orders.sort());
    }
  }
});

test("4200 random scripts with two or three sessions: the same answers, waits, errors and rows", () => {
  const wrong = [];
  let runs = 0;
  for (const [key, digests] of Object.entries(fuzz)) {
    if (!key.includes("/")) continue;
    const [engine, level] = key.split("/");
    for (let seed = 1; seed <= digests.length / 8; seed += 1) {
      const { setup, order } = fuzzCase(seed, engine, level);
      const { text, waits } = runText(setup, order);
      runs += 1;
      if (digest(order, text, waits) !== digests.slice((seed - 1) * 8, seed * 8)) wrong.push(`${key} seed ${seed}: ${order} ${text} [${waits}]`);
    }
  }
  expect(wrong.slice(0, 5)).toEqual([]);
  expect(runs).toBe(RUNS.scripts);
});

test("the big table: worked out from every order, and the same answer from the real runs", () => {
  const table = Object.fromEntries(matrix().map((row) => [row.scenario, row]));
  expect(Object.keys(table)).toEqual([...MATRIX]);
  const marks = (row) => (row ? LEVELS.map((level) => (row[level] ? "x" : "-")).join("") : null);
  expect(Object.fromEntries(MATRIX.map((id) => [id, [marks(STANDARD[id]), marks(table[id].pg), marks(table[id].my)]]))).toEqual({
    dirty: ["x---", "----", "x---"],
    nonrepeatable: ["xx--", "xx--", "xx--"],
    phantom: ["xxx-", "xx--", "xx--"],
    lost: [null, "xx--", "xxx-"],
    skew: [null, "xxx-", "xxx-"],
  });
  // The same question to the recordings, without the model: did an account end up with one payment only?
  const lostIn = (key) => Object.values(real.runs[key].orders).some((value) => {
    const text = real.runs[key].results[Number(value.split(" ")[0])];
    const [a, b, rows] = text.split(" | ");
    return a.endsWith(" ok") && b.endsWith(" ok") && !rows.startsWith("1,650;");
  });
  for (const engine of ENGINES) for (const level of LEVELS) expect(lostIn(`lost/${engine}/${level}`), `${engine} ${level}`).toBe(possible("lost", engine, level));
  const skewIn = (key) => real.runs[key].results.some((text) => /\| 1,0;2,0$/.test(text));
  for (const engine of ENGINES) for (const level of LEVELS) expect(skewIn(`skew/${engine}/${level}`), `${engine} ${level}`).toBe(possible("skew", engine, level));
  expect(possible("bloat", "my", "rr")).toBeNull();
});

test("the usual order of every story shows what the story is about", () => {
  const ends = {};
  for (const scenario of SCENARIO_IDS) {
    for (const engine of ENGINES) {
      if (!allows(scenario, engine)) continue;
      ends[`${scenario}/${engine}`] = LEVELS.map((level) => {
        const world = createWorld(setupOf(scenario, engine, level));
        let rest = suggested(scenario);
        for (let free = available(world); free.length; free = available(world)) {
          const at = [...rest].findIndex((name) => free.includes(name));
          step(world, at < 0 ? free[0] : rest[at]);
          if (at >= 0) rest = rest.slice(at + 1);
        }
        expect(finished(world), `${scenario}/${engine}/${level} comes to an end`).toBe(true);
        return verdictOf(scenario, world);
      }).join(" ");
    }
  }
  expect(ends["dirty/my"]).toBe("happened snapshot snapshot wait");
  expect(ends["dirty/pg"]).toBe("snapshot snapshot snapshot snapshot");
  for (const key of ["nonrepeatable/pg", "nonrepeatable/my", "phantom/pg", "phantom/my"]) expect(ends[key], key).toMatch(/^happened happened (snapshot|wait|error) (snapshot|wait|error)$/);
  expect(ends["lost/pg"]).toBe("happened happened error error");
  expect(ends["skew/pg"]).toBe("happened happened happened error");
  expect(ends["deadlock/pg"]).toBe("happened happened happened happened");
  expect(ends["deadlock/my"]).toBe("happened happened happened happened");
  expect(ends["locked/pg"]).not.toContain("happened");
  expect(ends["locked/my"]).not.toContain("happened");
  expect(ends["bloat/pg"]).toMatch(/happened/);
});

test("the picture agrees with the model: versions seen, locks held, and nothing left over at the end", () => {
  let runs = 0;
  for (const scenario of SCENARIO_IDS) for (const engine of ENGINES) for (const level of LEVELS) {
    if (!allows(scenario, engine)) continue;
    const setup = setupOf(scenario, engine, level);
    for (const order of allOrders(setup, 40)) {
      const { world } = play(setup, order);
      if (locksOf(world).length || horizon(world) <= 100 || !committedRows(world).length) throw new Error(`${scenario} ${engine} ${level} ${order}: something is left over`);
      const { world: half } = play(setup, order.slice(0, Math.ceil(order.length / 2)));
      for (const name of Object.keys(half.sessions)) {
        const rows = sees(half, name).map((n) => half.versions.find((v) => v.n === n).row.id);
        if (new Set(rows).size !== rows.length) throw new Error(`${scenario} ${engine} ${level} ${order}: ${name} sees a row twice`);
      }
      runs += 1;
    }
  }
  expect(runs).toBeGreaterThan(1500);
});
