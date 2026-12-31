// The model: balance, frequency, protection, crossings and starting up again.
import { expect, test } from "@playwright/test";
import * as M from "../model.js";
import { SV } from "../text-sv.js";
import { EN } from "../text-en.js";

const run = (g, seconds, before = () => {}) => {
  for (let i = 0; i < seconds * 60 && !M.over(g); i += 1) {
    before(g);
    M.step(g, 1 / 60);
  }
  return g;
};
/** What a careful person does: keeps the lines below their limit and lets the autopilot hold 50 Hz. */
const careful = (g) => {
  g.set.auto = true;
  const part = Math.abs(g.lines[1].flow) / g.lines[1].limit;
  if (Math.max(part, Math.abs(g.lines[2].flow) / g.lines[2].limit) > 0.8) g.set.trade = Math.min(5000, g.set.trade + 10);
  else if (part < 0.5 && g.now.hydro < 800) g.set.trade = Math.max(-5000, g.set.trade - 10);
  if (part > 0.93) Object.assign(g.set, { gas: true, flex: 1000 });
  M.reconnect(g);
};

test("every day starts in balance at 50 Hz", () => {
  for (const id of Object.keys(M.SCENARIOS)) {
    const g = M.newGrid(id);
    const all = M.totals(g);
    expect(Math.abs(all.made - all.use), id).toBeLessThan(1);
    expect(g.areas.every((a) => a.f === 50 && a.alive)).toBe(true);
  }
});
test("too much use lowers the frequency, too much power raises it", () => {
  const low = M.newGrid();
  low.set.hydro -= 1500;
  expect(run(low, 8).areas[0].f).toBeLessThan(49.8);
  const high = M.newGrid();
  high.set.hydro += 1500;
  expect(run(high, 8).areas[0].f).toBeGreaterThan(50.2);
});
test("the first fall after a lost reactor follows the swing equation", () => {
  const g = M.newGrid();
  g.set.battery = false;
  run(g, 1);
  const f = g.areas[2].f;
  M.cause(g, "reactor");
  const all = M.totals(g);
  const expected = (50 * (all.made - all.use)) / (2 * all.energy);
  run(g, 0.1);
  expect((g.areas[2].f - f) / 0.1 / expected).toBeGreaterThan(0.9);
  expect((g.areas[2].f - f) / 0.1 / expected).toBeLessThan(1.05);
});
test("reserves and batteries make the fall smaller", () => {
  const low = (set) => {
    const g = M.newGrid();
    Object.assign(g.set, set);
    run(g, 1);
    M.cause(g, "reactor");
    run(g, 8);
    return g.low;
  };
  expect(low({ reserve: 1400, battery: true })).toBeGreaterThan(low({ reserve: 1400, battery: false }));
  expect(low({ reserve: 1400, battery: false })).toBeGreaterThan(low({ reserve: 200, battery: false }));
});
test("power flows from the area with a surplus, and all areas share one frequency", () => {
  const g = run(M.newGrid(), 5);
  expect(g.lines[1].flow).toBeGreaterThan(1000);
  expect(new Set(g.areas.map((a) => a.f)).size).toBe(1);
  expect(M.islands(g)).toEqual([[0, 1, 2, 3]]);
});
test("customers are cut off below 48.8 Hz and can come back", () => {
  const g = M.newGrid();
  g.set.battery = false;
  g.set.reserve = 0;
  M.cause(g, "reactor");
  M.cause(g, "reactor");
  run(g, 12);
  expect(g.log.some((e) => e.id === "shed")).toBe(true);
  expect(g.areas.some((a) => a.shed > 0)).toBe(true);
  g.set.hydro = M.NORTH * 0.7;
  run(g, 12);
  expect(M.reconnect(g)).toBe(true);
});
test("an overloaded crossing breaks, the south goes dark and can be started from the north", () => {
  const g = M.newGrid("winter");
  g.set.auto = true;
  run(g, 200, (x) => { if (x.dark) x.stop = true; });
  expect(g.log.some((e) => e.id === "trip")).toBe(true);
  expect(g.areas.map((a) => a.alive)).toEqual([true, true, false, false]);
  expect(M.nuclear(g)).toBe(0);
  expect(M.canJoin(g, 0)).toBe("on");
  expect(M.canJoin(g, 1)).toBe("start");
  expect(M.canJoin(g, 2)).toBe("dead");
  M.join(g, 1);
  run(g, 1);
  expect(M.canJoin(g, 2)).toBe("start");
  M.join(g, 2);
  run(g, 40, careful);
  expect(g.areas.every((a) => a.alive && a.back > 0.5)).toBe(true);
  expect(M.result(g).stars).toBe(0);
});
test("two live islands can only be joined when they are in step", () => {
  const g = run(M.newGrid(), 2);
  g.lines[0].on = false;
  g.areas[0].f = 50.8;
  expect(M.canJoin(g, 0)).toBe("step");
  expect(M.join(g, 0)).toBe("step");
  expect(g.lines[0].on).toBe(false);
  g.areas[0].f = 50.1;
  expect(M.join(g, 0)).toBe("ok");
  expect(g.lines[0].on).toBe(true);
});
test("a careful operator gets three stars every day; doing nothing never does", () => {
  for (const id of Object.keys(M.SCENARIOS)) {
    const g = run(M.newGrid(id), 400, careful);
    expect(M.hour(g), id).toBeCloseTo(24, 0);
    expect(M.result(g), id).toMatchObject({ stars: 3 });
    expect(M.result(run(M.newGrid(id), 400)).stars, id).toBeLessThan(3);
  }
});
test("the same seed gives the same day", () => {
  const [a, b] = [1, 1].map((seed) => run(M.newGrid("wind", seed), 30, careful).areas[0].f);
  expect(a).toBe(b);
});
test("every event in the log has words in both languages", () => {
  const seen = new Set();
  for (const id of Object.keys(M.SCENARIOS)) for (const auto of [true, false]) {
    const g = M.newGrid(id);
    g.set.auto = auto;
    run(g, 400);
    for (const k of [0, 1, 2]) M.join(g, k);
    for (const e of g.log) seen.add(e.id);
  }
  for (const c of ["gust", "factory", "reactor", "line2"]) {
    const g = M.newGrid();
    expect(M.cause(g, c)).toBe(true);
    seen.add(g.log[0].id);
  }
  expect(M.cause(M.newGrid(), "nonsense")).toBe(false);
  expect(seen.size).toBeGreaterThan(9);
  for (const id of seen) for (const t of [SV, EN]) expect(t.log[id], id).toBeTruthy();
  for (const t of [SV, EN]) expect(Object.keys(t.days)).toEqual(Object.keys(M.SCENARIOS));
});
test("the largest unit is lost at the Nordic limit of 49.0 Hz when 150 GWs is spinning", async () => {
  globalThis.document ??= {};
  const { dropCurve, lowest } = await import("../drop.js");
  const at = (x) => lowest(dropCurve(x));
  expect(at({ energy: 150 })).toBeGreaterThan(48.9);
  expect(at({ energy: 150 })).toBeLessThan(49.1);
  expect(at({ energy: 250 })).toBeGreaterThan(at({ energy: 100 }));
  expect(at({ reserve: 0 })).toBeLessThan(48);
});
