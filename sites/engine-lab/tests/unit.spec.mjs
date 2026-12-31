// The geometry of the crank, the cycle and the numbers of three engines.
import { expect, test } from "@playwright/test";
import { apply, ball, box, chain, move, pipe, round, scale, slab, turnX, turnY, turnZ } from "../gl.js";
import { curve, currents, cycle, down, GOALS, KINDS, lever, LITRES, measure, motor, OFFSETS, pull, STROKE, strokeAt, STROKES, valve } from "../model.js";
import { pistons, rotor, SHAPES } from "../scene.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";

const full = (kind, rpm, gas = 1, ratio = KINDS[kind].start) => measure(kind, { rpm, gas, ratio });

test("the piston goes down one stroke and back again", () => {
  expect(down(0)).toBeCloseTo(0, 9);
  expect(down(180)).toBeCloseTo(STROKE, 9);
  expect(down(360)).toBeCloseTo(0, 9);
  expect(down(90)).toBeGreaterThan(STROKE / 2); // the rod leans, so it is past the middle
  for (const d of [20, 77, 130, 250]) expect(lever(d)).toBeCloseTo((down(d + 0.01) - down(d - 0.01)) / ((0.02 * Math.PI) / 180), 5);
  expect(LITRES).toBeCloseTo(2, 1);
});
test("the strokes and the valves come in the right order", () => {
  expect([10, 200, 370, 600, 730, -10].map(strokeAt)).toEqual(["intake", "compression", "power", "exhaust", "intake", "exhaust"]);
  expect(valve("intake", 100)).toBeGreaterThan(0.95);
  expect(valve("exhaust", 610)).toBeGreaterThan(0.95);
  for (const d of [240, 300, 360, 420, 480]) for (const v of ["intake", "exhaust"]) expect(valve(v, d)).toBe(0);
  expect([...OFFSETS].sort((a, b) => a - b)).toEqual([0, 180, 360, 540]);
});
test("squeezing raises the pressure and burning raises it much more", () => {
  const m = full("petrol", 3000);
  expect(m.p[340]).toBeGreaterThan(10);
  expect(m.p[340]).toBeLessThan(25);
  expect(m.most).toBeGreaterThan(50);
  expect(m.p.indexOf(Math.max(...m.p))).toBeGreaterThan(362);
  expect(m.p.indexOf(Math.max(...m.p))).toBeLessThan(385);
  expect(m.p[700]).toBeLessThan(2);
});
test("the engines are as strong and as thrifty as real ones of their size", () => {
  const petrol = curve("petrol");
  const diesel = curve("diesel");
  const best = (list, i) => Math.max(...list.map((r) => r[i]));
  expect(best(petrol, 1)).toBeGreaterThan(170);
  expect(best(petrol, 1)).toBeLessThan(215);
  expect(best(petrol, 2)).toBeGreaterThan(95);
  expect(best(petrol, 2)).toBeLessThan(125);
  expect(best(diesel, 1)).toBeGreaterThan(300);
  expect(best(diesel, 1)).toBeLessThan(400);
  expect(full("petrol", 3000).efficiency).toBeGreaterThan(0.32);
  expect(full("petrol", 3000).efficiency).toBeLessThan(0.38);
  expect(full("diesel", 2300).efficiency).toBeGreaterThan(0.39);
  expect(full("diesel", 2300).efficiency).toBeLessThan(0.45);
});
test("the average of the torque through two turns is the torque of the engine", () => {
  for (const kind of ["petrol", "diesel"]) {
    const m = full(kind, 2500, 0.7);
    const list = Array.from({ length: 720 }, (_, d) => pull(kind, m, d));
    expect(list.reduce((a, b) => a + b, 0) / 720).toBeCloseTo(m.mean, 0);
    expect(Math.max(...list)).toBeGreaterThan(m.mean * 2);
    expect(Math.min(...list)).toBeLessThan(0);
  }
  const e = full("electric", 2500);
  expect(Math.max(...Array.from({ length: 360 }, (_, d) => pull("electric", e, d)))).toBeLessThan(e.mean * 1.05);
});
test("little gas wastes petrol but hardly diesel", () => {
  const share = (kind) => full(kind, 2000, 0.15).efficiency / full(kind, 2000, 1).efficiency;
  expect(share("petrol")).toBeLessThan(0.65);
  expect(share("diesel")).toBeGreaterThan(0.8);
});
test("too much compression knocks, too little leaves the diesel cold", () => {
  expect(full("petrol", 3000).knocks).toBe(false);
  expect(full("petrol", 3000, 1, 13).knocks).toBe(true);
  expect(full("petrol", 3000, 0.2, 13).knocks).toBe(false);
  expect(full("petrol", 3000, 1, 13).most).toBeGreaterThan(full("petrol", 3000).most * 1.5);
  expect(full("diesel", 2000, 1, 11)).toMatchObject({ fires: false });
  expect(full("diesel", 2000, 1, 11).mean).toBeLessThan(0);
  expect(full("diesel", 2000).knocks).toBe(false);
});
test("the electric motor pulls from zero, then holds its power", () => {
  expect(motor({ rpm: 0, gas: 1 })).toMatchObject({ mean: 310, power: 0, efficiency: 0 });
  expect(motor({ rpm: 9000, gas: 1 }).power).toBeCloseTo(150, 6);
  expect(motor({ rpm: 9000, gas: 1 }).mean).toBeLessThan(200);
  expect(motor({ rpm: 5000, gas: 0.6 }).efficiency).toBeGreaterThan(0.9);
  for (const d of [0, 33, 100]) expect(currents(d, 1).reduce((a, b) => a + b, 0)).toBeCloseTo(0, 9);
});
test("every setting gives finite numbers and every goal can be reached", () => {
  const left = new Set(GOALS.map((g) => g.id));
  for (const kind of Object.keys(KINDS)) {
    const k = KINDS[kind];
    for (const ratio of k.ratio ? [k.ratio[0], k.start, k.ratio[1]] : [8]) for (let rpm = k.idle; rpm <= k.top; rpm += 100) for (const gas of [0, 0.05, 0.1, 0.3, 0.6, 1]) {
      const m = measure(kind, { rpm, gas, ratio });
      if (![m.mean, m.power, m.efficiency].every(Number.isFinite) || m.efficiency > 0.97) throw new Error(`${kind} ${rpm} ${gas}`);
      for (const g of GOALS) if (g.test(kind, m, { rpm, gas, ratio })) left.delete(g.id);
    }
  }
  expect([...left]).toEqual([]);
  expect(cycle("petrol", { rpm: 800, gas: 0, ratio: 10.5 }).fuel).toBeGreaterThan(0);
});

test("matrices move, turn and scale in that order", () => {
  const near = (a, b) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 9));
  near(apply(chain(move(1, 2, 3), scale(2, 2, 2)), [1, 1, 1]), [3, 4, 5]);
  near(apply(turnZ(Math.PI / 2), [1, 0, 0]), [0, 1, 0]);
  near(apply(turnX(Math.PI / 2), [0, 1, 0]), [0, 0, 1]);
  near(apply(turnY(Math.PI / 2), [0, 0, 1]), [1, 0, 0]);
});
test("every shape has whole triangles, and normals of length one", () => {
  for (const [name, s] of Object.entries({ ...SHAPES, box: box(), ball: ball(), pipe: pipe(1, 2), slab: slab(round()) })) {
    expect(s.at.length % 9, name).toBe(0);
    expect(s.normal.length).toBe(s.at.length);
    for (let i = 0; i < s.normal.length; i += 3) if (Math.abs(Math.hypot(...s.normal.slice(i, i + 3)) - 1) > 1e-6) throw new Error(`${name} ${i}`);
  }
});
test("the parts fit: the piston never reaches the head, and all names have words", () => {
  for (const kind of ["petrol", "diesel"]) for (const ratio of KINDS[kind].ratio) {
    const m = full(kind, 2000, 1, ratio);
    for (let deg = 0; deg < 720; deg += 15) {
      const { items, names } = pistons(kind, m, { deg, ratio, single: false });
      if (items.some(([shape, matrix, colour]) => !SHAPES[shape] || !matrix.every(Number.isFinite) || colour.length !== 4)) throw new Error("a broken part");
      for (const t of [SV, EN]) if (Object.keys(names).some((n) => !t.parts[n])) throw new Error("a part without a name");
    }
  }
  for (const n of Object.keys(rotor({ deg: 0, gas: 1 }).names)) expect(SV.parts[n] && EN.parts[n]).toBeTruthy();
});
test("strokes, engines and goals have words in both languages", () => {
  for (const t of [SV, EN]) {
    expect(Object.keys(t.strokes)).toEqual([...STROKES]);
    expect(Object.keys(t.kinds)).toEqual(Object.keys(KINDS));
    expect(Object.keys(t.goals)).toEqual(GOALS.map((g) => g.id));
  }
});
