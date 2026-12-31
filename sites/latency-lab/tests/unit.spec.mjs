// The simulation against queueing theory, and that every scenario tells the truth.
import { expect, test } from "@playwright/test";
import { anySlow, DEFAULTS, erlangC, makeService, meanTime, numbers, percentile, SCENARIOS, usage } from "../model.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";

/** Runs a scenario second by second and keeps the numbers. */
function play(id, seconds = 60, change = {}, seed = 7) {
  const { set, event } = SCENARIOS[id];
  const w = makeService({ ...set, ...change }, seed);
  const rows = [];
  for (let t = 1; t <= seconds; t += 1) {
    if (event && t - 1 === event.at) w.happen(event.id, event.seconds);
    w.step(1);
    rows.push(numbers(w));
  }
  return { w, rows, end: rows.at(-1) };
}

test("Erlang C matches known values", () => {
  expect(erlangC(1, 0.5)).toBeCloseTo(0.5, 9);
  expect(erlangC(2, 1)).toBeCloseTo(1 / 3, 9);
  expect(erlangC(3, 3)).toBe(1);
  expect(meanTime(1, 0.1, 0.5)).toBeCloseTo(0.2, 9);
  expect(meanTime(4, 0.1, 1)).toBe(Infinity);
});
for (const [servers, rho] of [[1, 0.5], [1, 0.7], [4, 0.8], [8, 0.9]]) test(`the mean time agrees with theory: ${servers} servers at ${rho * 100} %`, () => {
  const w = makeService({ load: (servers * rho) / 0.12, servers, timeout: 1e9 }, 11);
  let [n, sum] = [0, 0];
  for (let i = 0; i < 6000; i += 1) {
    w.step(1);
    for (const [, d] of w.done.splice(0)) {
      n += 1;
      sum += d;
    }
  }
  const theory = meanTime(servers, 0.12, rho);
  expect(Math.abs(sum / n / theory - 1)).toBeLessThan(0.12);
  // Little's law: how many are inside equals how many arrive per second times how long they stay.
  expect(Math.abs(w.area / w.now / ((n / w.now) * (sum / n)) - 1)).toBeLessThan(0.02);
});
test("the same seed gives the same day", () => {
  expect(play("busy").rows).toEqual(play("busy").rows);
  expect(play("busy", 60, {}, 8).rows).not.toEqual(play("busy").rows);
});
test("no request is lost from the books", () => {
  for (const id of Object.keys(SCENARIOS)) {
    const { w } = play(id, 40);
    const { asked, ok, failed, tries, retried } = w.count;
    expect(ok + failed, id).toBeLessThanOrEqual(asked);
    // A retry that waits for its turn is counted before it is tried.
    expect(asked + retried - tries, id).toBeGreaterThanOrEqual(0);
    expect(asked + retried - tries, id).toBeLessThan(80);
    expect(w.busy.length).toBeLessThanOrEqual(w.set.servers);
    expect(new Set(w.busy.map((a) => a.server)).size).toBe(w.busy.length);
  }
});
test("a calm day is fast and rush hour is slower but holds", () => {
  const [calm, busy] = ["calm", "busy"].map((id) => play(id));
  const mean = (rows) => rows.slice(10).reduce((s, r) => s + r.p99, 0) / (rows.length - 10);
  expect(calm.w.count.failed).toBe(0);
  expect(usage(calm.w.set)).toBeLessThan(0.5);
  expect(usage(busy.w.set)).toBeGreaterThan(0.85);
  expect(usage(busy.w.set)).toBeLessThan(1);
  expect(mean(busy.rows)).toBeGreaterThan(1.3 * mean(calm.rows));
  for (const seed of [7, 8, 9]) expect(play("busy", 300, {}, seed).w.count.failed, String(seed)).toBeLessThan(90); // of about 8,700
});
test("too many visitors end with nobody getting an answer", () => {
  const { end } = play("full");
  expect(end.good).toBeLessThan(1);
  expect(end.lost).toBeGreaterThan(0.95);
  expect(end.dead).toBeGreaterThan(50);
});
test("a short queue gives answers even with too many visitors", () => {
  const { end } = play("full", 60, { limit: 20 });
  expect(end.good).toBeGreaterThan(25);
  expect(end.p99).toBeLessThan(2);
});
for (const seed of [7, 8, 9]) test(`the storm stays after the fault is gone, and the protection ends it (seed ${seed})`, () => {
  const storm = play("storm", 90, {}, seed);
  expect(usage(storm.w.set)).toBeLessThan(0.7);
  expect(storm.rows[10].lost).toBe(0);
  expect(storm.end.slow).toBe(false);
  expect(storm.end.good).toBeLessThan(1);
  expect(storm.end.tried).toBeGreaterThan(3 * 22);
  const shield = play("shield", 90, {}, seed);
  expect(shield.rows[35].lost).toBeLessThan(0.02);
  expect(shield.end.good).toBeGreaterThan(17);
});
test("without retries the same fault heals", () => {
  expect(play("storm", 60, { tries: 0, drop: true }).end.good).toBeGreaterThan(17);
});
test("the storm ends when the visitors stop trying again", () => {
  const { w } = play("storm", 40);
  Object.assign(w.set, { tries: 0, drop: true });
  w.step(20);
  expect(numbers(w).good).toBeGreaterThan(17);
});
test("an emptied cache is felt and fills again", () => {
  const { w, rows } = play("cold", 80);
  expect(rows[10].queue).toBeLessThan(10);
  expect(Math.max(...rows.slice(12, 25).map((r) => r.queue))).toBeGreaterThan(40);
  expect(w.warm).toBeGreaterThan(0.95);
  expect(rows.at(-1).lost).toBe(0);
});
test("the queue never grows without end", () => {
  const w = makeService({ load: 120, servers: 1, job: 0.4, tries: 5, timeout: 0.5 });
  w.step(60);
  expect(w.queue.length).toBeLessThanOrEqual(5000);
  expect(w.show.length).toBeLessThanOrEqual(400);
  expect(w.attempts.length).toBeLessThan(120 * 6 * 8 * 1.3);
});
test("percentiles and the tail", () => {
  const list = Array.from({ length: 100 }, (_, i) => i + 1);
  expect([0.5, 0.95, 0.99, 1].map((p) => percentile(list, p))).toEqual([50, 95, 99, 100]);
  expect(percentile([], 0.5)).toBe(null);
  expect(anySlow(100, 0.01)).toBeCloseTo(0.634, 3);
  expect(anySlow(1, 0.01)).toBeCloseTo(0.01, 9);
});
test("every setting and scenario has words in both languages", () => {
  for (const t of [SV, EN]) {
    expect(Object.keys(t.scenarios)).toEqual(Object.keys(SCENARIOS));
    for (const key of Object.keys(DEFAULTS)) if (key !== "slow") expect(t.set[key], key).toBeTruthy();
  }
});
