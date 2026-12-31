// The air against known results, the shapes and the smoke.
import { expect, test } from "@playwright/test";
import { coefficients, makeFlow, NX, NY, relaxation, reynolds, WIND } from "../flow.js";
import { CHORD, height, loose, makeShape, MID, RADIUS, SHAPES, wing } from "../shapes.js";
import { makeSmoke } from "../smoke.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";

const base = { angle: 0, camber: 0, thick: 0.12, own: new Uint8Array(NX * NY) };
/** Runs the tunnel and gives the average drag and lift after the start, and the lift step by step. */
function measure(shape, { steps = 2600, viscosity = 0.006, spin = 0, ...rest } = {}) {
  const flow = makeFlow();
  const made = makeShape({ ...base, shape, ...rest });
  flow.shape(made.inside);
  flow.tau = relaxation(viscosity);
  flow.centre = made.centre;
  flow.spin = (-spin * WIND) / RADIUS;
  flow.reset();
  const size = made.size ?? height(flow);
  let [drag, lift, n] = [0, 0, 0];
  const lifts = [];
  for (let i = 0; i < steps; i += 1) {
    flow.step();
    if (i < steps / 2) continue;
    const [d, l] = coefficients(flow.force, size);
    drag += d;
    lift += l;
    n += 1;
    lifts.push(l);
  }
  return { flow, size, drag: drag / n, lift: lift / n, lifts };
}
const calm = (flow) => flow.ux.every(Number.isFinite) && flow.ux.every((v) => Math.abs(v) < 4 * WIND);

test("an empty tunnel keeps an even wind", () => {
  const flow = makeFlow();
  for (let i = 0; i < 300; i += 1) flow.step();
  const inside = (a) => a.subarray(NX, NX * (NY - 1));
  expect(Math.max(...inside(flow.ux).map((v) => Math.abs(v - WIND)))).toBeLessThan(1e-4);
  expect(Math.max(...inside(flow.rho).map((v) => Math.abs(v - 1)))).toBeLessThan(1e-4);
  expect(flow.force).toEqual([0, 0]);
});
test("a round bar at Reynolds number 100 sheds swirls with the known drag and rhythm", () => {
  const viscosity = (WIND * 2 * RADIUS) / 100;
  expect(reynolds(viscosity, 2 * RADIUS)).toBeCloseTo(100, 6);
  const { drag, lift, lifts, size, flow } = measure("ball", { steps: 8000, viscosity });
  // Free air gives about 1.4 and a Strouhal number of about 0.17; the walls of this tunnel raise both.
  expect(drag).toBeGreaterThan(1.3);
  expect(drag).toBeLessThan(1.9);
  expect(Math.abs(lift)).toBeLessThan(0.1);
  const up = lifts.flatMap((v, i) => (i && lifts[i - 1] < 0 && v >= 0 ? [i] : []));
  expect(up.length).toBeGreaterThan(2);
  const rhythm = size / ((up.at(-1) - up[0]) / (up.length - 1)) / WIND;
  expect(rhythm).toBeGreaterThan(0.15);
  expect(rhythm).toBeLessThan(0.22);
  expect(calm(flow)).toBe(true);
});
test("in sticky air the swirls stay calm", () => {
  const { lifts } = measure("ball", { viscosity: 0.055 });
  expect(Math.max(...lifts.slice(-800)) - Math.min(...lifts.slice(-800))).toBeLessThan(0.05);
});
test("a tilted wing lifts, a level one does not, and one tilted down is pushed down", () => {
  const [down, level, up] = [-6, 0, 6].map((angle) => measure("wing", { angle }));
  expect(Math.abs(level.lift)).toBeLessThan(0.05);
  expect(up.lift).toBeGreaterThan(0.2);
  expect(down.lift).toBeLessThan(-0.2);
  expect(up.lift).toBeCloseTo(-down.lift, 1);
  expect(up.drag).toBeGreaterThan(level.drag);
});
test("tilting a lot lets the air go and makes drag run away", () => {
  const [a, b] = [4, 18].map((angle) => measure("wing", { angle, steps: 4000 }));
  expect(loose(a.flow)).toBeLessThan(0.3);
  expect(loose(b.flow)).toBeGreaterThan(0.45);
  expect(b.lift / b.drag).toBeLessThan(2.4);
  expect(b.drag).toBeGreaterThan(2.5 * a.drag);
});
test("camber gives a tilted wing more lift", () => {
  const [flat, bent] = [0, 0.06].map((camber) => measure("wing", { angle: 6, camber }));
  expect(bent.lift).toBeGreaterThan(flat.lift + 0.1);
});
test("backspin lifts a ball and topspin pushes it down", () => {
  const [up, down] = [1, -1].map((spin) => measure("ball", { spin, viscosity: 0.015 }).lift);
  expect(up).toBeGreaterThan(1);
  expect(down).toBeCloseTo(-up, 0);
});
// Each on its own, so that they run at the same time. In real tunnels the order is the same.
for (const [shape, low, high] of [["drop", 0.6, 1.25], ["car", 1.3, 1.7], ["ball", 1.45, 1.8], ["truck", 1.7, 2.1], ["box", 1.75, 2.1]]) test(`drag of the ${shape}`, () => {
  const { drag, flow } = measure(shape, { steps: 5000 });
  expect(calm(flow)).toBe(true);
  expect(drag).toBeGreaterThan(low);
  expect(drag).toBeLessThan(high);
});
test("the flow survives everything the controls allow", () => {
  for (const s of [{ shape: "wing", angle: 24, thick: 0.24, camber: 0.08 }, { shape: "wing", angle: -8, thick: 0.08 }, { shape: "ball", spin: 1.5 }]) {
    expect(calm(measure(s.shape, { ...s, steps: 1500 }).flow), JSON.stringify(s)).toBe(true);
  }
});
test("changing the shape while the wind blows gives no holes in the air", () => {
  const flow = makeFlow();
  flow.tau = relaxation(0.006);
  for (let angle = -8; angle <= 24; angle += 2) {
    flow.shape(makeShape({ ...base, shape: "wing", angle }).inside);
    for (let i = 0; i < 60; i += 1) flow.step();
  }
  expect(calm(flow)).toBe(true);
  flow.shape(() => false);
  expect(flow.solid.includes(1)).toBe(false);
});
test("the wing has the right length, thickness and tilt", () => {
  const flat = wing(0, 0.12, 0);
  const xs = flat.map((p) => p[0]);
  const ys = flat.map((p) => p[1]);
  expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(CHORD, 1);
  expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(0.12 * CHORD, 1);
  const tilted = wing(0, 0.12, 10);
  expect(tilted[0][1]).toBeGreaterThan(MID);
  expect(tilted[60][1]).toBeLessThan(MID);
});
test("smoke follows the air around a ball and never goes into it", () => {
  const flow = makeFlow();
  const made = makeShape({ ...base, shape: "ball" });
  flow.shape(made.inside);
  flow.tau = relaxation(0.015);
  const smoke = makeSmoke(flow, 208);
  for (let i = 0; i < 2400; i += 1) {
    flow.step();
    if (flow.steps % 2 === 0) smoke.step();
  }
  const points = smoke.lines.flat();
  expect(points.length).toBeGreaterThan(1500);
  expect(points.every(([x, y]) => x < 208 && y >= 1 && y <= NY - 2)).toBe(true);
  expect(points.filter(([x, y]) => Math.hypot(x - 70, y - MID) < RADIUS - 2)).toHaveLength(0);
  smoke.clear();
  expect(smoke.lines.flat()).toHaveLength(0);
});
test("every shape has a name in both languages", () => {
  for (const t of [SV, EN]) expect(Object.keys(t.shapes)).toEqual([...SHAPES]);
});
