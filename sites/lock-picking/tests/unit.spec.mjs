// The lock as a model: what holds, what falls and what opens.
import { expect, test } from "@playwright/test";
import { binding, FAR, felt, GOALS, hold, idle, LINE, LOCKS, loose, makeLock, makePins, mix, pushed, shaky, step } from "../model.js";
import { dice } from "../paint.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";

const DT = 1 / 60;
const start = (kind, seed = 1, o = {}) => ({ L: makeLock({ ...LOCKS[kind], ...o }, makePins({ ...LOCKS[kind], ...o }, seed)), w: { x: 0, y: -1, down: true, force: 0.45, tool: "hook" } });
const go = ({ L, w }, seconds) => {
  for (let i = 0; i < seconds * 60; i += 1) step(L, w, DT);
};
/** A calm hand: finds the pin that binds, lifts it slowly and goes down again. */
function pick(s, limit = 60) {
  const { L, w } = s;
  while (!L.open && L.time < limit) {
    const [p] = binding(L);
    if (!p) {
      go(s, 0.1);
      continue;
    }
    if (p.over) return;
    Object.assign(w, { x: L.pins.indexOf(p), y: -1 });
    go(s, 0.4);
    for (let i = 0; i < 200 && !p.set && !p.over; i += 1) {
      w.y += 5 * DT;
      go(s, DT);
    }
    w.y = -1;
    go(s, 0.3);
  }
}
const kinds = (L) => L.events.map((e) => e.kind);

test("a calm hand opens every lock, whatever the pins are", () => {
  for (const kind of Object.keys(LOCKS)) for (let seed = 1; seed <= 40; seed += 1) {
    const s = start(kind, seed);
    pick(s);
    expect(s.L.open, `${kind} ${seed}`).toBe(true);
    expect(s.L.jams).toBe(0);
    expect(kinds(s.L).filter((k) => k === "set")).toHaveLength(LOCKS[kind].count);
  }
});
test("without turning nothing is ever set, and letting go drops everything", () => {
  const s = start("door");
  s.w.down = false;
  go(s, 0.5); // the pick comes in under the pins
  for (let i = 0; i < 5; i += 1) {
    Object.assign(s.w, { x: i, y: 5 });
    go(s, 0.5);
  }
  expect(kinds(s.L)).toEqual([]);
  s.w.y = -1;
  s.w.down = true;
  go(s, 0.3);
  const [p] = binding(s.L);
  Object.assign(s.w, { x: s.L.pins.indexOf(p), y: p.need });
  go(s, 1);
  expect(p.set).toBe(true);
  expect(p.drive).toBe(p.need);
  s.w.y = -1;
  go(s, 2);
  expect(p.set).toBe(true); // the turning holds it
  expect(s.L.angle).toBeGreaterThan(1);
  s.w.down = false;
  go(s, 1);
  expect(s.L.pins.every((q) => !q.set && q.lift === 0 && q.drive === 0)).toBe(true);
  expect(s.L.angle).toBe(0);
  expect(idle(s.L, s.w)).toBe(true);
});
test("turning too lightly holds nothing", () => {
  const s = start("master");
  s.w.force = hold(LOCKS.master.spring) - 0.02;
  go(s, 0.5);
  expect(binding(s.L)).toEqual([]);
  pick(s, 5);
  expect(s.L.open).toBe(false);
  expect(kinds(s.L)).toEqual([]);
});
test("the hook lifts no pin above the line, however high the hand goes", () => {
  const s = start("master");
  s.w.down = false;
  for (let i = 0; i < 7; i += 1) {
    Object.assign(s.w, { x: i, y: 9 });
    go(s, 0.5);
    expect(s.L.pins[i].lift).toBe(LINE);
  }
  pick(Object.assign(s, { w: { ...s.w, y: -1, down: true } }));
  expect(s.L.pins.map((p) => p.drive)).toEqual(Array(7).fill(LINE)); // all in line
});
test("raking too far jams the pin until the turning stops", () => {
  const s = start("door", 3);
  go(s, 0.3);
  const [p] = binding(s.L);
  Object.assign(s.w, { x: s.L.pins.indexOf(p), y: p.need + 3, tool: "rake" });
  go(s, 2);
  expect(p.over).toBe(true);
  expect(s.L.jams).toBe(1);
  expect(binding(s.L)).toEqual([p]); // it takes all the force, so no other pin can be set
  s.w.y = -1;
  go(s, 1);
  expect(p.over).toBe(true);
  s.w.down = false;
  go(s, 1);
  expect(p).toMatchObject({ over: false, set: false, lift: 0 });
});
test("a spool pin hangs when turned hard, gives a large false turn and gives way when turned softly", () => {
  const s = start("safe", 2, { count: 1, spool: 1 });
  const [p] = s.L.pins;
  s.w.force = 0.8;
  Object.assign(s.w, { x: 0, y: p.need });
  go(s, 2);
  expect(p).toMatchObject({ set: false, hung: true });
  expect(s.L.angle).toBeCloseTo(10, 5);
  expect(kinds(s.L)).toEqual(["hang"]);
  s.w.force = 0.4;
  go(s, 2);
  expect(s.L.open).toBe(true);
});
test("a serrated pin clicks twice before it is set", () => {
  const s = start("safe", 2, { count: 1, spool: 0, serrated: 1 });
  Object.assign(s.w, { x: 0, y: s.L.pins[0].need });
  go(s, 3);
  expect(kinds(s.L)).toEqual(["tick", "tick", "set", "open"]);
});
test("harder turning makes more pins bind", () => {
  const s = start("door");
  for (const [force, n] of [[0.45, 1], [0.8, 2], [1, 3]]) {
    s.w.force = force;
    go(s, 0.5);
    expect(binding(s.L)).toHaveLength(n);
  }
});
test("every pin is either set, squeezed or loose while D is held, and none is loose otherwise", () => {
  const s = start("door");
  expect(loose(s.L)).toEqual([]);
  go(s, 0.3);
  for (let set = 0; set < 5; set += 1) {
    expect(binding(s.L)).toHaveLength(1);
    expect(loose(s.L)).toHaveLength(4 - set);
    const [p] = binding(s.L);
    Object.assign(s.w, { x: s.L.pins.indexOf(p), y: -1 });
    go(s, 0.4);
    s.w.y = p.need;
    go(s, 0.7);
    expect(p.set).toBe(true);
    s.w.y = -1;
    go(s, 0.3);
  }
  expect(loose(s.L)).toEqual([]);
});
test("a loose pin rattles from the moment it is touched, and the right one never does", () => {
  const s = start("door");
  go(s, 0.3);
  expect(shaky(s.L, "hook")).toEqual([]);
  const [right] = binding(s.L);
  s.L.pins.forEach((p, i) => {
    Object.assign(s.w, { x: i, y: -1 });
    go(s, 0.5);
    s.L.events.length = 0;
    s.w.y = -0.3; // against the pin, but not lifting it
    go(s, 0.3);
    expect(p.lift).toBe(0);
    expect(felt(s.L, "hook")).toEqual([p]);
    expect(pushed(s.L, "hook")).toEqual([]);
    expect(shaky(s.L, "hook")).toEqual(p === right ? [] : [p]);
    s.w.y = 0.2;
    go(s, 0.3);
    expect(pushed(s.L, "hook")).toEqual([p]);
    expect(shaky(s.L, "hook")).toEqual(p === right ? [] : [p]);
    expect(kinds(s.L)).toEqual([]);
    expect(p.set).toBe(false);
  });
  expect(shaky(s.L, "key")).toEqual([]); // a key lifts every pin and tells nothing
  s.w.down = false;
  go(s, 1);
  expect(shaky(s.L, "hook")).toEqual([]);
});
test("lifting a loose pin too far makes every pin fall, until the pick is lowered", () => {
  const s = start("door");
  const { L, w } = s;
  w.strict = true;
  go(s, 0.3);
  const [right] = binding(L);
  Object.assign(w, { x: L.pins.indexOf(right), y: -1 });
  go(s, 0.4);
  w.y = right.need;
  go(s, 1);
  w.y = -1;
  go(s, 0.3);
  expect(right.set).toBe(true);
  const [bad] = loose(L);
  w.x = L.pins.indexOf(bad);
  go(s, 0.4);
  w.y = FAR - 0.3; // it shakes, but not too far
  go(s, 2);
  expect(shaky(L, "hook")).toEqual([bad]);
  expect(right.set).toBe(true);
  w.y = -1;
  go(s, 0.4);
  L.events.length = 0;
  w.y = 5;
  go(s, 0.4); // even a quick hand has time to stop
  expect(right.set).toBe(true);
  go(s, 0.5);
  expect(kinds(L)).toEqual(["fail"]);
  expect(L).toMatchObject({ slip: true, press: 0, angle: 0, jams: 1 });
  expect(L.pins.every((p) => !p.set && p.lift === 0)).toBe(true);
  go(s, 2);
  expect(L.slip).toBe(true); // the pick is still held high
  w.y = -1;
  go(s, 0.5);
  expect(L.slip).toBe(false);
  expect(binding(L)).toHaveLength(1);
  pick(s);
  expect(L.open).toBe(true);
});
test("a new order can put any pin first, and always holds every place once", () => {
  const { L } = start("door");
  const roll = dice(4);
  const first = Array(5).fill(0);
  for (let i = 0; i < 1000; i += 1) {
    mix(L, roll);
    if (new Set(L.pins.map((p) => p.turn)).size !== 5) throw new Error("a place is missing");
    first[L.pins.findIndex((p) => p.turn === 0)] += 1;
  }
  expect(Math.min(...first)).toBeGreaterThan(140);
});
test("the right key always opens and the wrong one never does", () => {
  for (const kind of Object.keys(LOCKS)) for (let seed = 1; seed <= 40; seed += 1) for (const tool of ["key", "wrong"]) {
    const s = start(kind, seed);
    Object.assign(s.w, { tool, down: false });
    go(s, 0.3);
    s.w.down = true;
    go(s, 4);
    expect(s.L.open, `${kind} ${seed} ${tool}`).toBe(tool === "key");
  }
});
test("raking opens some worn locks and hardly ever a fine one", () => {
  const count = (kind) => {
    let n = 0;
    for (let seed = 1; seed <= 30; seed += 1) {
      const s = start(kind, seed);
      s.w.tool = "rake";
      for (let t = 0; t < 60 && !s.L.open; t += DT) {
        const u = t % 4;
        Object.assign(s.w, { down: u < 3.6, x: (s.L.pins.length - 0.5) * (0.5 + 0.5 * Math.sin(t * 7)), y: 1 + 0.6 * u + 0.9 * Math.sin(t * 17) });
        step(s.L, s.w, DT);
      }
      n += s.L.open;
    }
    return n;
  };
  const [worn, fine] = [count("pad"), count("master")];
  expect(worn).toBeGreaterThan(8);
  expect(fine).toBeLessThan(4);
});
test("every pin in a made lock has the same way to go, and the same number gives the same lock", () => {
  for (const spec of Object.values(LOCKS)) for (let seed = 0; seed < 300; seed += 1) {
    const pins = makePins(spec, seed);
    if (pins.some((p) => p.need !== LINE) || new Set(pins.map((p) => p.turn)).size !== spec.count) throw new Error(`${seed}`);
    if (pins.filter((p) => p.type === "spool").length !== spec.spool) throw new Error(`${seed}`);
  }
  expect(makePins(LOCKS.door, 7)).toEqual(makePins(LOCKS.door, 7));
});
test("goals and locks have texts", () => {
  for (const t of [SV, EN]) {
    expect(Object.keys(t.goals)).toEqual(GOALS.map((g) => g.id));
    expect(Object.keys(t.locks)).toEqual([...Object.keys(LOCKS), "own"]);
  }
});
