// Scheduling, paging, locks and races against textbook answers and things that must always be true.
import { expect, test } from "@playwright/test";
import { FIXES, JOBS, makeRace, makeRing, manyRaces, moment, pages, plan, PLANS, randomJobs, REFS, SWAPS, TIMES } from "../model.js";
import { dice } from "../paint.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";

const order = (r) => r.slices.map((s) => s.job).join("");

test("textbook example: least left and take turns", () => {
  const jobs = [["A", 0, 8, 1], ["B", 1, 4, 1], ["C", 2, 9, 1], ["D", 3, 5, 1]];
  expect(plan(jobs, "srtf").wait).toBe(6.5);
  expect(plan(jobs, "sjf").wait).toBe(7.75);
  expect(plan(jobs, "fcfs").wait).toBe(8.75);
  const turns = plan([["A", 0, 24, 1], ["B", 0, 3, 1], ["C", 0, 3, 1]], "rr", 4);
  expect(turns.wait).toBeCloseTo(17 / 3, 9);
  expect(order(turns)).toBe("0120".slice(0, 4));
});
test("every rule gives every job exactly the time it needs", () => {
  const sets = [...Object.values(JOBS), ...Array.from({ length: 40 }, (_, i) => randomJobs(i + 1))];
  for (const jobs of sets) for (const how of PLANS) for (const swap of [0, 1]) {
    const r = plan(jobs, how, 2, swap);
    jobs.forEach(([, arrive, need], i) => {
      const mine = r.slices.filter((s) => s.job === i);
      expect(mine.reduce((s, x) => s + x.to - x.from, 0)).toBe(need);
      expect(mine[0].from).toBeGreaterThanOrEqual(arrive);
      expect(r.rows[i].wait).toBeGreaterThanOrEqual(0);
    });
    expect(r.slices.slice(1).every((s, i) => s.from >= r.slices[i].to)).toBe(true);
  }
});
test("least left has the shortest mean wait of all rules", () => {
  for (let seed = 1; seed < 200; seed += 1) {
    const jobs = randomJobs(seed);
    const best = plan(jobs, "srtf").wait;
    for (const how of PLANS) expect(plan(jobs, how, 2).wait).toBeGreaterThanOrEqual(best - 1e-9);
  }
});
test("the examples show what they promise", () => {
  expect(plan(JOBS.convoy, "fcfs").wait).toBeGreaterThan(4 * plan(JOBS.convoy, "srtf").wait);
  expect(plan(JOBS.mixed, "rr").response).toBeLessThan(plan(JOBS.mixed, "fcfs").response / 2);
  expect(plan(JOBS.starve, "priority").worst).toBeGreaterThan(3 * plan(JOBS.starve, "fcfs").worst);
  expect(plan(JOBS.mixed, "rr", 1, 1).length).toBeGreaterThan(plan(JOBS.mixed, "rr", 6, 1).length);
});
test("a moment tells who runs and who waits", () => {
  const r = plan(JOBS.mixed, "fcfs");
  expect(moment(JOBS.mixed, r, 5)).toEqual({ run: 0, waiting: [1, 2, 3], done: 0 });
  expect(moment(JOBS.mixed, r, r.length)).toEqual({ run: null, waiting: [], done: 4 });
});
test("the page faults match the textbook", () => {
  const count = (set, n, how) => pages(REFS[set], n, how).faults;
  expect([3, 4].map((n) => count("belady", n, "fifo"))).toEqual([9, 10]);
  expect([3, 4].map((n) => count("belady", n, "lru"))).toEqual([10, 8]);
  expect(["fifo", "lru", "opt"].map((how) => count("mixed", 3, how))).toEqual([15, 12, 9]);
  expect([4, 5].map((n) => count("loop", n, "lru"))).toEqual([15, 5]);
});
test("best possible is never beaten, and unused-longest never gets worse with more memory", () => {
  const random = dice(4);
  for (let k = 0; k < 200; k += 1) {
    const refs = Array.from({ length: 30 }, () => Math.floor(random() * 8));
    const lru = [2, 3, 4, 5, 6].map((n) => pages(refs, n, "lru").faults);
    for (let i = 1; i < 5; i += 1) expect(lru[i]).toBeLessThanOrEqual(lru[i - 1]);
    for (const n of [2, 3, 4]) for (const how of SWAPS) {
      const { steps, faults } = pages(refs, n, how);
      expect(faults).toBeGreaterThanOrEqual(pages(refs, n, "opt").faults);
      expect(steps.every((s, t) => {
        const full = s.frames.filter((f) => f !== null);
        return s.frames.includes(refs[t]) && new Set(full).size === full.length;
      })).toBe(true);
    }
  }
});
test("two programs that take one lock each are stuck for ever", () => {
  const w = makeRing(2);
  for (const i of [0, 1, 0]) w.step(i);
  expect(w.stuck()).toEqual([]);
  w.step(1);
  expect(w.stuck().sort()).toEqual([0, 1]);
  const before = JSON.stringify(w.locks);
  for (let k = 0; k < 50; k += 1) w.step(k % 2);
  expect(JSON.stringify(w.locks)).toBe(before);
});
test("without protection it goes wrong sooner or later, with protection never", () => {
  for (const n of [2, 3, 5]) for (const fix of FIXES) {
    let stuck = 0;
    for (let seed = 1; seed <= 30; seed += 1) {
      const random = dice(seed);
      const w = makeRing(n, fix);
      for (let k = 0; k < 3000 && !w.stuck().length; k += 1) {
        w.step(Math.floor(random() * n));
        // Whoever works holds both locks.
        if (w.programs.some((p, i) => p.at >= 2 && (w.locks[i] !== i || w.locks[(i + 1) % n] !== i))) throw new Error(`program without its locks: ${n} ${fix} ${seed} ${k}`);
      }
      if (w.stuck().length) stuck += 1;
      // Nobody stops, but the turns need not be fair.
      else expect(w.programs.every((p) => p.done > 0)).toBe(true);
    }
    expect(stuck > 0, `${n} ${fix}`).toBe(fix === "none");
  }
});
test("reading before the other has written loses an addition", () => {
  const w = makeRace();
  for (const i of [0, 1, 0, 1, 0, 1]) w.step(i);
  expect(w.value).toBe(1);
  const calm = makeRace();
  for (const i of [0, 0, 0, 1, 1, 1]) calm.step(i);
  expect(calm.value).toBe(2);
});
test("with a lock the answer is always right", () => {
  const wrong = manyRaces(2000, false);
  expect(wrong.reduce((s, n) => s + n, 0)).toBe(2000);
  expect(wrong[2 * TIMES]).toBeLessThan(200);
  expect(wrong[0] + wrong[1]).toBe(0);
  expect(manyRaces(2000, true)[2 * TIMES]).toBe(2000);
  const w = makeRace(true);
  w.step(0);
  expect(w.step(1).what).toBe("wait");
});
test("everything has a name in both languages", () => {
  for (const t of [SV, EN]) {
    expect(Object.keys(t.plans)).toEqual([...PLANS]);
    expect(Object.keys(t.planHelp)).toEqual([...PLANS]);
    expect(Object.keys(t.swaps)).toEqual([...SWAPS]);
    expect(Object.keys(t.fixes)).toEqual([...FIXES]);
    expect(Object.keys(t.jobSets)).toEqual(Object.keys(JOBS));
    expect(Object.keys(t.refSets)).toEqual(Object.keys(REFS));
  }
});
