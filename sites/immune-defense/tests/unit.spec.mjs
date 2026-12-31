// The body in numbers: what each defence does, and that the cases teach what the page says.
import { expect, test } from "@playwright/test";
import { CASES, DAY, H, makeBody, TOOLS, W } from "../model.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";

const sick = (w) => w.cells.filter((c) => c.state === "infected").length;
/** A simple player that does what the hints say. */
function sensible(w, { fever = true, dose = false } = {}) {
  const enemy = w.virus.length + sick(w);
  if (enemy || w.bacteria.length) w.use("messenger");
  if (w.bacteria.length > 2 * w.immune.filter((m) => m.kind === "neutrophil").length) w.use("neutrophil");
  if (dose && w.bacteria.length > 14) w.treat();
  if (enemy > 4 && w.time > w.warned && !w.ready) w.use("warn");
  if (fever) w.fever = w.fever ? w.energy > 15 && !w.ready : enemy > 8 && w.energy > 40 && !w.ready;
  if (!w.ready || !enemy) return;
  if (!w.immune.some((m) => m.kind === "plasma")) w.use("plasma");
  if (sick(w) && w.immune.filter((m) => m.kind === "killer").length < 4) w.use("killer");
}
function play(id, how, options = {}) {
  const w = makeBody(id, options);
  while (!w.over && w.time < 14 * DAY) {
    w.step(0.25);
    how(w);
  }
  return w;
}
const seeds = [1, 2, 3];
const mean = (list) => list.reduce((s, x) => s + x, 0) / list.length;

for (const id of Object.keys(CASES)) test(`doing nothing loses: ${id}`, () => {
  const w = play(id, () => {}, { seed: 2 });
  expect(w.over).toBe("lost");
  expect(w.stars()).toBe(0);
});
for (const id of Object.keys(CASES)) test(`a sensible player wins: ${id}`, () => {
  for (const seed of seeds) {
    const w = play(id, (b) => sensible(b, { dose: id === "resist" }), { seed, vaccine: id === "flu" });
    expect(w.over, String(seed)).toBe("won");
    expect(w.enemies()).toBe(0);
    expect(w.stars()).toBeGreaterThan(0);
  }
});
test("antibiotics do nothing at all to a virus", () => {
  const [a, b] = [play("cold", () => {}), play("cold", (w) => w.treat())];
  expect(b.count.treated).toBe(0);
  expect(b.doses).toBe(0);
  expect(b.time).toBe(a.time);
  expect(b.share()).toBe(a.share());
});
test("antibiotics clear sensitive bacteria, but resistant ones take over", () => {
  for (const seed of seeds) {
    const cut = play("cut", (w) => w.treat(), { seed });
    expect(cut.over).toBe("won");
    const w = play("resist", (b) => b.treat(), { seed });
    expect(w.over).not.toBe("won");
    expect(w.bacteria.filter((x) => x.strong).length).toBeGreaterThan(0.9 * w.bacteria.length);
  }
});
test("memory and vaccine make the learned defence faster and save tissue", () => {
  const ready = (id, options) => {
    const w = makeBody(id, options);
    w.use("messenger");
    while (!w.ready && !w.over) w.step(0.1);
    return w.time / DAY;
  };
  expect(ready("cold")).toBeGreaterThan(3);
  expect(ready("again")).toBeLessThan(2);
  expect(ready("flu", { vaccine: true })).toBeLessThan(ready("flu") - 2);
  const share = (vaccine) => mean(seeds.map((seed) => play("flu", (w) => sensible(w, { fever: false }), { seed, vaccine }).share()));
  expect(share(true)).toBeGreaterThan(share(false) + 0.05);
  expect(makeBody("cold", { vaccine: true }).memory).toBe(false);
});
test("fever slows the virus but costs strength", () => {
  const run = (fever) => {
    const w = makeBody("cold", { seed: 3 });
    w.fever = fever;
    w.step(3.5 * DAY);
    return w;
  };
  const [warm, cool] = [run(true), run(false)];
  expect(warm.virus.length + sick(warm)).toBeLessThan(cool.virus.length + sick(cool));
  expect(warm.energy).toBeLessThan(cool.energy);
});
test("the warning signal makes cells harder to infect", () => {
  const caught = (warn) => mean(Array.from({ length: 12 }, (_, i) => i + 1).map((seed) => {
    const w = makeBody("flu", { seed });
    if (warn) w.use("warn");
    w.step(DAY);
    return sick(w) + w.count.lost;
  }));
  expect(caught(true)).toBeLessThan(0.75 * caught(false));
});
test("defenders cost strength and the learned ones need a report", () => {
  const w = makeBody("cold");
  expect(w.use("killer")).toBe(false);
  expect(w.use("messenger")).toBe(true);
  expect(w.energy).toBe(60 - TOOLS.messenger.cost);
  expect(w.use("messenger")).toBe(false);
  while (w.use("neutrophil"));
  expect(w.energy).toBeLessThan(TOOLS.neutrophil.cost);
  expect(w.immune.filter((m) => m.kind === "neutrophil")).toHaveLength(6);
});
test("the flag draws the defenders to it", () => {
  const w = makeBody("cut", { seed: 4 });
  w.bacteria.splice(2);
  Object.assign(w.bacteria[0], { x: 20, y: 45, next: 1e9 });
  Object.assign(w.bacteria[1], { x: 140, y: 45, next: 1e9 });
  w.immune = [{ kind: "neutrophil", x: 75, y: 45, age: 0, busy: 0, full: 0, a: 0, prey: null }];
  w.flag = [140, 45];
  w.step(1.5);
  expect(w.immune[0].x).toBeGreaterThan(80);
});
test("everything stays within its limits and the same seed gives the same story", () => {
  const [a, b] = [0, 1].map(() => play("double", (w) => sensible(w), { seed: 9 }));
  expect(a.time).toBe(b.time);
  expect(a.count).toEqual(b.count);
  const w = makeBody("double", { seed: 6 });
  for (let i = 0; i < 200 && !w.over; i += 1) {
    w.step(0.25);
    for (const x of [...w.virus, ...w.bacteria, ...w.antibodies]) if (!(x.x >= -5 && x.x <= W + 5 && x.y >= -5 && x.y <= H + 5)) throw new Error("outside the tissue");
  }
  expect(w.virus.length).toBeLessThanOrEqual(260);
  expect(w.bacteria.length).toBeLessThanOrEqual(200);
  expect(w.treat()).toBe(false);
});
test("every case and defender has words in both languages", () => {
  for (const t of [SV, EN]) {
    for (const list of [t.cases, t.say.lesson, t.say.hint]) expect(Object.keys(list)).toEqual(Object.keys(CASES));
    expect(Object.keys(t.tools).sort()).toEqual(Object.keys(TOOLS).sort());
  }
});
