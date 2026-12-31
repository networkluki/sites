// The model: energy, stores, crew, surprises and choices.
import { expect, test } from "@playwright/test";
import * as M from "../model.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";

/** No surprises: nothing breaks and no storms come. */
const quiet = (start = "normal") => Object.assign(M.newBase(start), { random: () => 0.999 });
const run = (b, sols, before = () => {}) => {
  for (let i = 0; i < sols * 20 && !M.over(b); i += 1) {
    before(b);
    M.step(b, 1 / 20);
  }
  return b;
};
/** What a careful person does. */
const careful = (b) => {
  if (b.choice) M.choose(b, { flare: "hide", cargo: "food", injury: "rest", find: b.stores.parts > 5 && b.stores.oxygen > 60 ? "dig" : "leave" }[b.choice.id]);
  const broken = Object.values(b.parts).reduce((s, p) => s + p.broken, 0);
  const jobs = { repair: b.stores.parts < 1 && broken ? 3 : broken > 2 || b.leak ? 2 : 1, sweep: b.dust > 0.12 ? 1 : 0, build: b.queue.length ? 2 : 0 };
  Object.assign(b.jobs, jobs, { science: Math.max(0, b.crew - jobs.repair - jobs.sweep - jobs.build) });
  for (const j of ["build", "sweep", "repair"]) while (M.idle(b) < 0 && b.jobs[j] > 0) b.jobs[j] -= 1;
  b.saving = M.energy(b).share.habitat < 0.9;
  const count = (id) => b.parts[id].n + b.queue.filter((q) => q.id === id).length;
  const plan = [["battery", 3], ["solar", 4], ["greenhouse", 2], ["water", 2], ["battery", 4], ["solar", 5], ["oxygen", 3], ["reactor", 1], ["greenhouse", 3], ["solar", 7], ["greenhouse", 4], ["battery", 7], ["solar", 9]];
  const next = b.queue.length ? null : plan.find(([id, n]) => count(id) < n);
  if (next) M.build(b, next[0]);
};
const last = (b) => { if (b.choice) M.choose(b, M.CHOICES[b.choice.id].at(-1)); };

test("the crew breathes, eats and drinks what NASA plans for", () => {
  const b = quiet();
  for (const id of ["oxygen", "greenhouse", "water", "recycler"]) b.parts[id].on = false;
  const before = { ...b.stores };
  run(b, 10);
  expect(before.oxygen - b.stores.oxygen).toBeCloseTo(6 * 0.84 * 10, 1);
  expect(before.food - b.stores.food).toBeCloseTo(6 * 0.62 * 10, 1);
  expect(before.water - b.stores.water).toBeCloseTo(6 * 12 * 10, 0);
});
test("the recycler and the ice drill keep the water going", () => {
  const b = run(quiet(), 20);
  expect(b.flow.water).toBeGreaterThan(0);
  b.parts.recycler.broken = 1;
  b.jobs.repair = 0;
  M.step(b, 0.05);
  expect(b.flow.water).toBeLessThan(-40);
});
test("power goes to the habitat first, and nights need batteries or a reactor", () => {
  const b = quiet();
  b.storm = { left: 50, light: 0.18, big: true };
  const dark = M.energy(b);
  expect(dark.share.habitat).toBeGreaterThan(dark.share.workshop);
  expect(dark.share.workshop).toBe(0);
  const clear = quiet();
  clear.parts.battery.n = 0;
  expect(M.energy(clear).nightShort).toBeGreaterThan(50);
  expect(M.energy(clear).share.habitat).toBeGreaterThan(0.9);
  expect(M.energy(clear).share.oxygen).toBeLessThan(1);
  clear.parts.reactor.n = 1;
  expect(M.energy(clear).share.oxygen).toBe(1);
  for (const x of [b, clear]) expect(M.energy(x).given).toBeLessThanOrEqual(M.energy(x).made + 1e-9);
});
test("dust lowers the output, and sweeping raises it again", () => {
  const b = quiet();
  b.jobs.sweep = 0;
  run(b, 60);
  expect(b.dust).toBeGreaterThan(0.12);
  const dusty = M.energy(b).solar;
  b.jobs.sweep = 1;
  run(b, 40);
  expect(M.energy(b).solar).toBeGreaterThan(dusty);
});
test("people cannot do two things at once", () => {
  const b = quiet();
  expect(M.idle(b)).toBe(0);
  expect(M.assign(b, "repair", 1)).toBe(false);
  expect(M.assign(b, "science", -1)).toBe(true);
  expect(M.assign(b, "repair", 1)).toBe(true);
  b.jobs.sweep = 0;
  expect(M.assign(b, "sweep", -1)).toBe(false);
});
test("building costs material, takes time and can be undone", () => {
  const b = quiet();
  const { material } = b.stores;
  expect(M.build(b, "solar")).toBe(true);
  expect(b.stores.material).toBe(material - 8);
  expect(M.cancel(b)).toBe(true);
  expect(b.stores.material).toBe(material);
  expect(M.cancel(b)).toBe(false);
  expect(M.build(b, "habitat")).toBe(false);
  expect(M.build(b, "reactor")).toBe(true);
  expect(M.build(b, "reactor")).toBe(false);
  expect(b.parts.reactor.n).toBe(0);
  run(b, 60);
  expect(b.parts.reactor.n).toBe(1);
});
test("a new greenhouse starts from seeds", () => {
  const b = quiet();
  M.build(b, "greenhouse");
  run(b, 18);
  expect(b.parts.greenhouse.n).toBe(2);
  expect(b.parts.greenhouse.grown).toBeLessThan(0.85);
  run(b, 60);
  expect(b.parts.greenhouse.grown).toBe(1);
});
test("a leak empties the oxygen until someone repairs it", () => {
  const b = quiet();
  b.leak = 1;
  b.jobs.repair = 0;
  M.step(b, 0.05);
  expect(b.flow.oxygen).toBeLessThan(-6);
  b.jobs.repair = 2;
  run(b, 2);
  expect(b.leak).toBe(0);
  expect(b.log.at(-1).id).toBe("sealed");
});
test("without oxygen the crew dies one by one", () => {
  const b = quiet();
  b.stores.oxygen = 0;
  b.parts.oxygen.on = false;
  b.parts.greenhouse.on = false;
  run(b, 40);
  expect(b.crew).toBe(0);
  expect(M.over(b)).toBe(true);
  expect(M.result(b)).toBe(0);
  expect(b.log.at(-1)).toMatchObject({ id: "died", values: { why: "oxygen" } });
});
test("every choice has an effect, stops time and takes only its own answers", () => {
  for (const [id, answers] of Object.entries(M.CHOICES)) for (const answer of answers) {
    const b = quiet();
    b.choice = { id };
    expect(M.step(b, 1)).toBe(null);
    expect(b.sol).toBe(0);
    expect(M.choose(b, "nonsense")).toBe(false);
    expect(M.choose(b, answer)).toBe(true);
    expect(b.choice).toBe(null);
    for (const t of [SV, EN]) {
      expect(t.log[`${id}-${answer}`]).toBeTruthy();
      expect(t.choices[id].answers[answer]).toHaveLength(2);
    }
  }
});
test("the cargo that was chosen lands on day 250", () => {
  const land = (cargo) => run(quiet(), 252, (b) => { if (b.choice) M.choose(b, cargo); });
  expect(land("reactor").parts.reactor.n).toBe(1);
  expect(land("solar").parts.solar.n).toBe(7);
  expect(land("food").stores.food).toBeGreaterThan(land("parts").stores.food + 600);
});
test("a careful player gets everyone home from every start; doing nothing never does", () => {
  for (const start of Object.keys(M.STARTS)) {
    expect(M.result(run(M.newBase(start), 501, careful)), start).toBeGreaterThanOrEqual(2);
    expect(M.result(run(M.newBase(start), 501, last)), start).toBeLessThan(2);
  }
});
test("the story depends on the seed, not on how large the steps are", () => {
  const events = (dt, seed) => {
    const b = M.newBase("normal", seed);
    for (let i = 0; i < 2000 && b.sol < 120; i += 1) {
      last(b);
      M.step(b, dt);
    }
    return b.log.filter((e) => ["storm", "bigStorm", "calm"].includes(e.id)).map((e) => `${e.sol}${e.id}`).join();
  };
  expect(events(1 / 16, 21)).toBe(events(1 / 4, 21));
  expect(new Set([21, 22, 23, 24].map((s) => events(1 / 4, s))).size).toBeGreaterThan(1);
});
test("every line in the diary has words in both languages", () => {
  const seen = new Set();
  for (const start of Object.keys(M.STARTS)) for (const seed of [1, 2, 3]) for (const play of [careful, last]) {
    const b = M.newBase(start, seed);
    const old = b.log;
    run(b, 501, (x) => {
      play(x);
      for (const e of old) seen.add(e.id);
    });
  }
  expect(seen.size).toBeGreaterThan(15);
  for (const id of seen) for (const t of [SV, EN]) expect(t.log[id], id).toBeTruthy();
  for (const t of [SV, EN]) {
    expect(Object.keys(t.parts).sort()).toEqual(Object.keys(M.PARTS).sort());
    expect(Object.keys(t.starts)).toEqual(Object.keys(M.STARTS));
  }
});
