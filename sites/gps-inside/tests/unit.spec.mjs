// The slice, the clocks and the way the phone works out where it is.
import { expect, test } from "@playwright/test";
import { air, C, CASES, EARTH, elevation, FASTER, GOALS, listen, locate, look, MOST, NOISE, ORBIT, phone, rad, room, SLOWER, SPEED, start } from "../model.js";
import { zoom } from "../scene.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";

const make = (o) => ({ ...start(), ...o });
const goal = (id) => GOALS.find((g) => g.id === id);
const reached = (id, s) => goal(id).test(s, look(s));

test("speed and gravity change the clocks as much as the textbooks say", () => {
  expect(SPEED).toBeCloseTo(3874, 0);
  expect(SLOWER * 86400e6).toBeCloseTo(-7.2, 1);
  expect(FASTER * 86400e6).toBeCloseTo(45.8, 1);
  expect((SLOWER + FASTER) * 1e10).toBeCloseTo(4.4647, 2); // the offset that is built into real satellites
  expect((SLOWER + FASTER) * 86400 * C).toBeGreaterThan(11000);
  expect((SLOWER + FASTER) * 86400 * C).toBeLessThan(12000);
});
test("the signal takes about seven hundredths of a second from straight above", () => {
  expect((ORBIT - EARTH) / C).toBeCloseTo(0.067, 3);
  expect(elevation(0)).toBeCloseTo(Math.PI / 2, 9);
  expect(elevation(rad(90))).toBeLessThan(0);
  expect(air(rad(90))).toBeCloseTo(8, 6);
  expect(air(rad(10))).toBeGreaterThan(18);
});
test("the place is found from every direction, whatever the phone's clock says", () => {
  for (const clock of [0, 0.001, -0.01]) for (const sats of [[-60, 0, 60], [-20, 35, 50], [-70, -40, -5, 30, 65]]) {
    const v = look(make({ sats: sats.map(rad), clock }));
    expect(v.wrong).toBeLessThan(0.001);
    expect(v.late).toBeCloseTo(0, 11);
  }
});
test("the fix is the place where the rings fit best", () => {
  const s = make({ sats: [-50, -10, 20, 55].map(rad), air: "none", city: true });
  const heard = listen(s);
  const found = locate(heard, true);
  const miss = (x, y, b) => heard.reduce((sum, h) => sum + (h.measured - b - Math.hypot(x - h.at[0], y - h.at[1])) ** 2, 0);
  const best = miss(...found.fix, found.time * C);
  for (const [dx, dy, db] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) expect(miss(found.fix[0] + dx, found.fix[1] + dy, found.time * C + db)).toBeGreaterThan(best);
});
test("too few satellites, or all in one spot, give no place instead of a wrong one", () => {
  expect(look(make({ sats: [0] }))).toMatchObject({ wrong: null, off: null, blur: null, dots: [] });
  expect(look(make({ sats: [-50, 40].map(rad) })).found).toMatchObject({ fix: null, why: "few", need: 3 });
  expect(look(make({ sats: [0.1, 0.1, 0.1] })).found).toMatchObject({ fix: null, why: "shape" });
  expect(look(make({ sats: [120, 150, 180].map(rad) })).heard).toHaveLength(0);
});
test("a clock that is a thousandth of a second wrong gives rings that are 300 km too large", () => {
  const [a, b] = [0, 0.001].map((clock) => listen(make({ clock }))[0].measured);
  expect(b - a).toBeCloseTo(299792, -1);
  expect(look(make({ clock: 0.001, solve: false })).wrong).toBeGreaterThan(200000);
});
test("satellites close together make the place uncertain, and the height is worse than sideways", () => {
  const close = look(make(CASES.shape));
  const wide = look(make({ sats: [-60, -20, 20, 60].map(rad) }));
  expect(close.blur).toBeGreaterThan(20 * wide.blur);
  expect(wide.found.up).toBeGreaterThan(wide.found.side);
  // The cloud of dots is as wide as the sums say.
  const width = Math.sqrt(wide.dots.reduce((s, [x, y]) => s + x * x + y * y, 0) / wide.dots.length);
  expect(width / wide.blur).toBeGreaterThan(0.75);
  expect(width / wide.blur).toBeLessThan(1.25);
  expect(wide.blur).toBeGreaterThan(NOISE);
});
test("without relativity the distances go wrong, but equal clocks only spoil the time", () => {
  const day = { ...CASES.time, hours: 24 };
  expect(look(make(day)).wrong).toBeGreaterThan(8000);
  const solved = look(make({ ...day, solve: true }));
  expect(solved.wrong).toBeLessThan(0.01);
  expect(solved.late * 1e6).toBeCloseTo(-38.6, 1);
  expect(look(make({ ...day, solve: true, mixed: true })).wrong).toBeGreaterThan(5000);
  expect(look(make({ ...day, solve: true, mixed: true, speed: true, gravity: true })).wrong).toBeLessThan(0.01);
});
test("buildings hide low satellites, and bounces make the way longer", () => {
  const s = make({ ...CASES.city });
  const all = listen(s);
  expect(all.filter((h) => h.echo > 0).length).toBeGreaterThan(1);
  for (const h of all) expect(h.echo).toBeLessThanOrEqual(50);
  expect(listen({ ...s, echo: false }).filter((h) => h.heard).length).toBeLessThan(3);
  expect(listen({ ...s, city: false }).every((h) => h.heard && !h.echo)).toBe(true);
});
test("every goal can be reached, and none is reached from the beginning by mistake", () => {
  expect(reached("two", make(CASES.rings))).toBe(true);
  expect(reached("two", make({ ...CASES.rings, clock: 0.0001 }))).toBe(false);
  expect(reached("clock", make(CASES.clock))).toBe(false);
  expect(reached("clock", make({ ...CASES.clock, solve: true }))).toBe(true);
  expect(reached("shape", make(CASES.shape))).toBe(true);
  expect(reached("city", make(CASES.city))).toBe(false);
  expect(reached("city", make({ ...CASES.city, sats: [-22, 0, 36].map(rad), echo: false }))).toBe(true);
  expect(reached("time", make({ ...CASES.time, solve: true, hours: 48 }))).toBe(false);
  expect(reached("time", make({ ...CASES.time, solve: true, mixed: true, hours: 48 }))).toBe(true);
});
test("nothing breaks for any sky at all", () => {
  for (let i = 0; i < 600; i += 1) {
    const sats = Array.from({ length: 1 + (i % MOST) }, (_, k) => ((i * 37 + k * k * 53 + k * 11) % 360) * (Math.PI / 180));
    const v = look(make({ sats, hours: (i * 7) % 240, solve: i % 3 > 0, city: i % 5 === 0, gravity: i % 4 > 0, mixed: i % 7 === 0, clock: ((i % 21) - 10) / 1000 }));
    if (v.wrong !== null && !(Number.isFinite(v.wrong) && Number.isFinite(v.blur) && Number.isFinite(zoom(v)))) throw new Error(`sky ${i}`);
  }
});
test("a new satellite lands in the largest gap, above the horizon", () => {
  expect(room([])).toBe(0);
  const sats = [];
  for (let i = 0; i < MOST; i += 1) {
    const a = room(sats);
    expect(Math.abs(a)).toBeLessThanOrEqual(rad(70));
    for (const b of sats) expect(Math.abs(a - b)).toBeGreaterThan(rad(4));
    sats.push(a);
  }
});
test("the magnifying glass always holds the wrong place, and uses even numbers", () => {
  for (const wrong of [0, 3, 78, 15216, 1.5e6]) {
    const z = zoom({ wrong, blur: 2 });
    expect(z).toBeGreaterThan(wrong);
    expect([1, 2, 5]).toContain(Number(String(z)[0]));
  }
  expect(phone).toEqual([0, EARTH]);
});
test("the texts cover every situation and goal", () => {
  for (const t of [SV, EN]) {
    expect(Object.keys(t.cases)).toEqual(Object.keys(CASES));
    expect(Object.keys(t.goals)).toEqual(GOALS.map((g) => g.id));
  }
});
