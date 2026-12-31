// The flight against pencil and paper, and what the missions are meant to teach.
import { expect, test } from "@playwright/test";
import { ENGINES, FLOOR, full, G0, launch, MISSIONS, MU, orbit, PRESETS, R, shape, SPIN, stars, sums } from "../model.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";

const st = (engine, engines, fuel) => ({ engine, engines, fuel });
const fly = (mission, stages, options = {}) => {
  const w = launch({ payload: MISSIONS[mission].payload, stages }, { mission, turn: 0.6, ...options });
  while (!w.over && w.time < 5000) w.step(1);
  return w;
};
const SMART = { space: [st("gentle", 2, 1), st("gentle", 1, 1)], orbit: [st("small", 1, 20), st("gentle", 1, 5)], station: [st("big", 1, 200), st("gentle", 4, 40)], tv: [st("big", 1, 200), st("gentle", 4, 40), st("gentle", 1, 5)], moon: [st("big", 1, 200), st("gentle", 4, 40), st("gentle", 1, 7)] };

test("the rocket equation, with one stage worked out by hand", () => {
  const rocket = { payload: 1, stages: [st("small", 9, 400)] };
  const empty = 1000 + 9 * 470 + 400e3 * 0.05;
  expect(sums(rocket).stages[0]).toMatchObject({ end: empty, start: empty + 400e3 });
  expect(sums(rocket).dv).toBeCloseTo(311 * G0 * Math.log((empty + 400e3) / empty), 6);
  expect(sums(rocket).stages[0].lift).toBeCloseTo((9 * 845e3) / ((empty + 400e3) * G0), 6);
});
test("the weights add up and an upper stage is part of the load of the lower", () => {
  const rocket = PRESETS.triple;
  const s = sums(rocket);
  expect(s.mass).toBeCloseTo(45000 + rocket.stages.reduce((a, x) => a + full(x), 0), 3);
  expect(s.stages[0].end - s.stages[1].start).toBeCloseTo(full(rocket.stages[0]) - 2000e3, 3);
  expect(launch(rocket).mass()).toBeCloseTo(s.mass, 3);
});
test("the same fuel gives more speed in two stages than in one", () => {
  const one = sums({ payload: 1, stages: [st("small", 2, 100)] }).dv;
  const two = sums({ payload: 1, stages: [st("small", 1, 75), st("small", 1, 20)] }).dv;
  expect(two).toBeGreaterThan(one + 1000);
});
test("known orbits come out right", () => {
  const r = R + 400e3;
  const v = Math.sqrt(MU / r);
  expect(v).toBeGreaterThan(7600);
  expect(v).toBeLessThan(7700);
  const o = orbit(r, 0, 0, v);
  expect(o.low).toBeCloseTo(400e3, -1);
  expect(o.high).toBeCloseTo(400e3, -1);
  expect(orbit(r, 0, 0, v * Math.SQRT2 * 1.001).high).toBe(Infinity);
  expect(orbit(R, 0, 0, 0).high).toBeCloseTo(0, 3);
  expect(launch(PRESETS.probe).speed()).toBeCloseTo(0, 6);
});
test("a coasting rocket keeps its energy and its orbit", () => {
  const w = launch({ payload: 1, stages: [st("small", 1, 1)] }, { mission: "moon" });
  Object.assign(w, { x: 0, y: R + 300e3, vx: 8200, vy: 0, up: true, burning: true });
  w.fuel[0] = 0;
  const before = w.orbit();
  w.stage = 1;
  for (let i = 0; i < 3000 && !w.over; i += 1) w.step(1);
  expect(w.over).toBe(null);
  const after = w.orbit();
  expect(Math.abs(after.high - before.high)).toBeLessThan(0.01 * before.high);
  expect(Math.abs(after.low - before.low)).toBeLessThan(8e3);
});

for (const id of Object.keys(SMART)) test(`a light rocket can do it: ${id}`, () => {
  const w = fly(id, SMART[id]);
  expect(w.over).toBe("won");
  expect(stars({ payload: MISSIONS[id].payload, stages: SMART[id] }, id)).toBe(3);
  if (id !== "space") expect(w.orbit().low).toBeGreaterThanOrEqual(FLOOR);
});
test("the ready-made rockets behave as the missions promise", () => {
  expect(fly("space", PRESETS.probe.stages).over).toBe("won");
  expect(fly("orbit", PRESETS.single.stages).over).toBe("fell");
  for (const id of ["little", "double"]) expect(fly("orbit", PRESETS[id].stages).over).toBe("won");
  expect(fly("station", PRESETS.double.stages).over).toBe("won");
  expect(fly("moon", PRESETS.double.stages).over).toBe("low");
  expect(fly("apollo", PRESETS.triple.stages).over).toBe("won");
});
test("the amount needed is a fair guide", () => {
  for (const [id, stages] of [...Object.entries(SMART).slice(1), ["apollo", PRESETS.triple.stages]]) {
    const { spent } = fly(id, stages);
    expect(Math.abs(spent / MISSIONS[id].need - 1), id).toBeLessThan(0.06);
  }
});
test("everything that can go wrong does, and always with an ending", () => {
  expect(fly("orbit", [st("small", 1, 200)]).over).toBe("heavy");
  expect(fly("space", [st("small", 1, 10)]).over).toBe("broke");
  expect(fly("space", [st("small", 1, 1)]).over).toMatch(/fell|broke/);
  const askew = launch(PRESETS.double, { steer: "self" });
  while (!askew.over && askew.time < 2000) {
    askew.step(1);
    askew.angle = Math.max(-0.2, askew.angle - 0.03);
  }
  expect(askew.over).toMatch(/ground|broke/);
  for (const engine of Object.keys(ENGINES)) for (const fuel of [1, 50, 500]) for (const n of [1, 5]) {
    expect(fly("orbit", [st(engine, n, fuel), st("gentle", 1, 3)]).over, `${engine} ${n} ${fuel}`).not.toBe(null);
  }
});
test("leaning late costs more fuel than leaning in between, and too early breaks a rocket", () => {
  const lost = (turn) => fly("station", PRESETS.double.stages, { turn }).lost.gravity;
  expect(lost(0)).toBeGreaterThan(lost(0.6) + 100);
  expect(fly("station", PRESETS.double.stages, { turn: 1 }).over).toBe("broke");
});
test("the result does not depend on how the time is cut up", () => {
  const run = (dt) => {
    const w = launch(PRESETS.little, { turn: 0.6 });
    for (let t = 0; t < 200 - 1e-6; t += dt) w.step(dt);
    return w;
  };
  const [a, b] = [run(0.05), run(2)];
  expect(Math.abs(a.height() - b.height())).toBeLessThan(500);
  expect(run(1).path.length).toBeLessThan(400);
});
test("shapes and words exist for everything", () => {
  for (const r of Object.values(PRESETS)) {
    const b = shape(r);
    expect(b.parts.every((x) => x.tall > 0) && b.wide > 0).toBe(true);
  }
  for (const t of [SV, EN]) {
    expect(Object.keys(t.missions)).toEqual(Object.keys(MISSIONS));
    expect(Object.keys(t.engines).sort()).toEqual(Object.keys(ENGINES).sort());
    expect(Object.keys(t.presets)).toEqual(Object.keys(PRESETS));
    for (const k of ["heavy", "ground", "broke", "fell", "low", "skim"]) {
      expect(t.say[k]).toBeTruthy();
      expect(t.scene.over[k]).toBeTruthy();
    }
  }
  expect(SPIN).toBeCloseTo((2 * Math.PI * R) / 86164, -1);
});
