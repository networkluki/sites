// Node-only tests of the pure modules: the physics with every law on and with each law off, the law
// switches, the challenges, the address and the storage with hostile input, the texts in both
// languages, the version tokens and a few static rules for the code itself.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { CHALLENGES, CHALLENGE_IDS, solvedBy } from "../challenges.js";
import * as charges from "../charges.js";
import { range, ticks } from "../chart.js";
import { DEFAULT_SPEED, FRAME_CAP_MS, SINGLE_STEP, SPEEDS, STEP, advance, frameTime, parseSpeed } from "../clock.js";
import * as facts from "./facts.mjs";
import { duration, fill, fixed, reading, sig } from "../format.js";
import * as gas from "../gas.js";
import { TERMS, searchTerms } from "../glossary.js";
import { UI, UI_LANGS, pickUiLang } from "../i18n.js";
import { GRAVITY_PRESETS, SCENES, SCENE_LAWS, changedLaws, clampValue, defaultLaws, isNormal, isScene, lawOf, offLaws, setValue, switchLaw } from "../laws.js";
import * as light from "../light.js";
import * as orbit from "../orbit.js";
import { QUESTIONS } from "../quiz.js";
import { readings, summary } from "../readout.js";
import * as sandbox from "../sandbox.js";
import { localNumbers } from "../sections.js";
import { SCENE_SOURCES, SOURCES, SOURCE_IDS, getSource, isSafeUrl } from "../sources.js";
import { KEYS, NS, emptyProgress, formatFlag, formatProgress, parseFlag, parseProgress, score } from "../storage.js";
import { MAX_HASH, defaultState, formatHash, parseHash, plainTarget } from "../urlstate.js";
import { fit, pick, toScreen, toWorld } from "../view.js";
import { CARDS } from "../whatif.js";
import { COMPARABLE, MAX_SAMPLES, SERIES, makeWorld, playTime, setupsOf, stepWorld } from "../worlds.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, SITE), "utf8");
const fixtures = JSON.parse(read("tests/fixtures.json"));
const HOSTILE = [NaN, Infinity, -Infinity, "12", null, undefined, {}, [], true];
const SECOND = Math.round(1 / STEP);

/** The normal laws of a scene with some switched off (names) or changed ({ id: value }). */
function laws(scene, ...changes) {
  let set = defaultLaws(scene);
  for (const change of changes) {
    if (typeof change === "string") set = switchLaw(scene, set, change, false);
    else for (const [id, value] of Object.entries(change)) set = setValue(scene, set, id, value);
  }
  return set;
}
/** A world that has run for some seconds of playback. */
function run(scene, setup, set, seconds, each = null) {
  const world = makeWorld(scene, setup);
  for (let i = 0; i < Math.round(seconds * SECOND); i += 1) {
    stepWorld(world, set, 1);
    if (each) each(world);
  }
  return world;
}
/** An empty room with the given things: [kind, x, y, vx, vy]. */
function room(...things) {
  const world = makeWorld("sandbox", "empty");
  for (const [kind, x, y, vx = 0, vy = 0] of things) Object.assign(sandbox.add(world, kind, x, y), { x, y, vx, vy, dropY: y });
  world.base = sandbox.totals(world).total;
  return world;
}
const steps = (world, set, count) => {
  stepWorld(world, set, count);
  return world;
};
const NOTHING = ["gravity", "friction", "air"]; // laws to switch off for a clean collision

test.describe("clock", () => {
  test("the same time gives the same number of steps at any frame rate", () => {
    for (const speed of SPEEDS) {
      const counts = [4, 1000 / 144, 1000 / 60, 40, 100].map((dt) => {
        let rest = 0;
        let n = 0;
        for (let time = 0; time < 5000 - 1e-6; time += dt) {
          const result = advance(rest, Math.min(dt, 5000 - time), speed);
          rest = result.rest;
          n += result.steps;
        }
        return n;
      });
      for (const n of counts) expect(Math.abs(n - (5 * speed) / STEP), `${speed}`).toBeLessThanOrEqual(1);
    }
  });
  test("a long frame counts for at most 100 ms and a broken one for nothing", () => {
    expect(advance(0, 60_000, 1).steps).toBe(advance(0, FRAME_CAP_MS, 1).steps);
    for (const bad of [...HOSTILE, 0, -5]) {
      expect(frameTime(bad)).toBe(0);
      expect(advance(0, bad, 4)).toEqual({ steps: 0, rest: 0 });
      expect(Number.isFinite(advance(bad, 16, 1).rest)).toBe(true);
    }
    for (const bad of [...HOSTILE, 0, 3, -1]) expect(() => advance(0, 16, bad)).toThrow(RangeError);
  });
  test("speeds are read as text only when they are one of the choices", () => {
    expect(SPEEDS).toEqual([0.1, 0.25, 0.5, 1, 2, 4]);
    expect(SPEEDS).toContain(DEFAULT_SPEED);
    for (const s of SPEEDS) expect(parseSpeed(String(s))).toBe(s);
    for (const bad of ["", "3", "1e0", " 1", "0", "-1", 1, null, undefined, {}, "NaN"]) expect(parseSpeed(bad)).toBeNull();
  });
});

test.describe("sandbox with every law on", () => {
  const vacuum = laws("sandbox", "air");

  test("a free fall follows ½gt², for heavy and light things alike", () => {
    const world = room(["hammer", 4, 7], ["feather", 8, 7]);
    for (let i = 1; i <= SECOND; i += 1) {
      steps(world, vacuum, 1);
      const t = i * STEP;
      for (const o of world.objects) {
        expect(Math.abs(7 - o.y - 0.5 * 9.8 * t * t)).toBeLessThan(1e-9);
        expect(Math.abs(o.vy + 9.8 * t)).toBeLessThan(1e-9);
      }
    }
  });
  test("with air, falls take the time and end at the speed that SciPy gives", () => {
    for (const f of fixtures.falls) {
      const r = sandbox.KINDS[f.kind].r;
      const world = room([f.kind, 6, f.height + r]);
      const [o] = world.objects;
      let speed = 0;
      while (o.landed === null && world.t < 60) {
        speed = Math.hypot(o.vx, o.vy);
        steps(world, f.air ? laws("sandbox") : vacuum, 1);
      }
      expect(Math.abs(o.landed - f.time), f.kind).toBeLessThan(1.01 * STEP);
      expect(Math.abs(speed - f.speed) / f.speed, f.kind).toBeLessThan(0.006);
    }
  });
  test("air resistance leads to the terminal speed √(2mg/ρC)", () => {
    const k = sandbox.KINDS.feather;
    const world = room(["feather", 6, 7]);
    steps(world, laws("sandbox"), SECOND);
    expect(Math.abs(world.objects[0].vy + Math.sqrt((2 * k.m * 9.8) / (sandbox.AIR_DENSITY * k.cda)))).toBeLessThan(1e-3);
  });
  test("collisions keep the momentum, and the speeds are those of the textbook", () => {
    // One-dimensional hit: (m1 − e·m2)/(m1 + m2) and (1 + e)·m1/(m1 + m2) times the speed before.
    for (const [first, second] of [["ball", "heavy"], ["heavy", "ball"], ["stone", "stone"], ["bouncy", "beach"]]) {
      const world = room([first, 3, 4, 3, 0], [second, 6, 4]);
      const [a, b] = world.objects;
      const before = sandbox.totals(world);
      steps(world, laws("sandbox", ...NOTHING), Math.round(1.2 * SECOND));
      const after = sandbox.totals(world);
      const e = Math.sqrt(a.e * b.e);
      expect(b.vx, `${first} hit ${second}`).toBeGreaterThan(0);
      expect(Math.abs(a.vx - (3 * (a.m - e * b.m)) / (a.m + b.m))).toBeLessThan(1e-9);
      expect(Math.abs(b.vx - (3 * (1 + e) * a.m) / (a.m + b.m))).toBeLessThan(1e-9);
      expect(Math.abs(after.px - before.px)).toBeLessThan(1e-9);
      expect(Math.abs(after.created)).toBeLessThan(1e-9);
      expect(after.createdP).toBe(0);
    }
  });
  test("a slanting hit with friction and spin keeps the momentum too", () => {
    const world = room(["ball", 3, 4, 4, 0.4], ["heavy", 5, 4.3], ["beach", 7, 4]);
    const before = sandbox.totals(world);
    steps(world, laws("sandbox", "gravity", "air"), Math.round(0.6 * SECOND));
    const after = sandbox.totals(world);
    expect(world.bounces).toBeGreaterThan(0);
    expect(world.objects.some((o) => Math.abs(o.w) > 0.1)).toBe(true);
    expect(Math.hypot(after.px - before.px, after.py - before.py)).toBeLessThan(1e-9);
  });
  test("an elastic hit keeps the energy of motion", () => {
    const world = room(["ball", 3, 4, 3, 0], ["heavy", 6, 4.2]);
    for (const o of world.objects) o.e = 1;
    const before = sandbox.totals(world).kinetic;
    steps(world, laws("sandbox", ...NOTHING), Math.round(1.2 * SECOND));
    expect(world.bounces).toBeGreaterThan(0);
    expect(Math.abs(sandbox.totals(world).kinetic / before - 1)).toBeLessThan(1e-9);
  });
  test("the total energy stays level in every set-up; motion only becomes heat", () => {
    for (const setup of setupsOf("sandbox")) {
      let worst = 0;
      let heat = 0;
      let cooled = 0;
      const world = run("sandbox", setup, laws("sandbox"), 6, (w) => {
        const m = sandbox.totals(w);
        worst = Math.max(worst, Math.abs(m.created));
        cooled = Math.max(cooled, heat - m.heat);
        heat = m.heat;
      });
      expect(cooled, `${setup}: heat does not turn back into motion`).toBeLessThan(0.02);
      expect(worst, setup).toBeLessThan(1e-6);
      expect(world.createdP, setup).toBe(0);
    }
  });
  test("friction stops a sliding stone after v²/2µg", () => {
    const world = room(["stone", 2, 0.4, 4, 0]);
    steps(world, vacuum, 3 * SECOND);
    const [o] = world.objects;
    expect(Math.abs(o.vx)).toBeLessThan(1e-6);
    expect(Math.abs(o.x - 2 - 16 / (2 * 0.3 * 9.8))).toBeLessThan(0.02);
  });
  test("a pile of stones stands, and nothing sinks through anything", () => {
    const world = run("sandbox", "pile", laws("sandbox"), 30);
    const start = sandbox.create("pile");
    for (const o of world.objects) {
      const was = start.objects.find((p) => p.id === o.id);
      expect(Math.hypot(o.x - was.x, o.y - was.y)).toBeLessThan(0.005);
    }
  });
});

test.describe("sandbox with a law off", () => {
  test("no gravity: things float in a straight line at the same speed", () => {
    const world = room(["ball", 2, 4, 1, 0.5]);
    steps(world, laws("sandbox", "gravity", "air"), 2 * SECOND);
    const [o] = world.objects;
    expect(Math.hypot(o.x - 4, o.y - 5)).toBeLessThan(1e-9);
    expect([o.vx, o.vy]).toEqual([1, 0.5]);
  });
  test("negative gravity: things fall upwards", () => {
    const world = room(["ball", 6, 3]);
    steps(world, laws("sandbox", { gravity: -9.8 }), Math.round(0.5 * SECOND));
    expect(world.objects[0].y).toBeGreaterThan(4);
    expect(world.objects[0].vy).toBeGreaterThan(4);
  });
  test("the strength of gravity counts: on the Moon a fall takes √(9.8/1.6) times as long", () => {
    const time = (g) => {
      const world = room(["ball", 6, 6]);
      while (world.objects[0].landed === null && world.t < 60) steps(world, laws("sandbox", "air", { gravity: g }), 1);
      return world.objects[0].landed;
    };
    expect(Math.abs(time(GRAVITY_PRESETS.moon) / time(GRAVITY_PRESETS.earth) - Math.sqrt(9.8 / 1.6))).toBeLessThan(0.01);
  });
  test("no friction: a stone keeps its speed, and the pile slides apart", () => {
    const world = room(["stone", 2, 0.4, 2, 0]);
    steps(world, laws("sandbox", "friction", "air"), 3 * SECOND);
    expect(world.objects[0].vx).toBeCloseTo(2, 9);
    const pile = run("sandbox", "pile", laws("sandbox", "friction"), 4);
    expect(Math.max(...pile.objects.map((o) => o.y))).toBeLessThan(1.5);
  });
  test("no air: the feather lands with the hammer; with air it does not", () => {
    const gap = (set) => {
      const world = run("sandbox", "feather", set, 5);
      const [feather, hammer] = world.objects;
      return feather.landed - hammer.landed;
    };
    expect(Math.abs(gap(laws("sandbox", "air")))).toBeLessThan(0.01);
    expect(gap(laws("sandbox"))).toBeGreaterThan(2);
  });
  test("no inertia: a thrown thing stops at once, and falling has a constant speed", () => {
    const world = room(["ball", 3, 4, 8, 0]);
    steps(world, laws("sandbox", "inertia", "gravity"), 10);
    expect(world.objects[0]).toMatchObject({ x: 3, y: 4 });
    expect(Math.hypot(world.objects[0].vx, world.objects[0].vy)).toBe(0);
    const falling = room(["ball", 3, 7]);
    steps(falling, laws("sandbox", "inertia"), 20);
    const v = falling.objects[0].vy;
    steps(falling, laws("sandbox", "inertia"), 100);
    expect(falling.objects[0].vy).toBe(v);
    expect(v).toBeLessThan(0);
  });
  test("no action–reaction: momentum comes from nothing", () => {
    const world = room(["heavy", 3, 4, 3, 0], ["ball", 6, 4]);
    const before = sandbox.totals(world).px;
    steps(world, laws("sandbox", "reaction", ...NOTHING), Math.round(1.2 * SECOND));
    const after = sandbox.totals(world);
    expect(world.objects[0].vx).toBeCloseTo(3, 9); // the one that hit feels nothing
    expect(after.px - before).toBeGreaterThan(1);
    expect(after.createdP).toBeCloseTo(after.px - before, 9);
  });
  test("no energy conservation: every bounce is faster than the one before, or slower", () => {
    const energy = (factor) => {
      const world = room(["ball", 6, 1]);
      const start = sandbox.totals(world).total;
      let bounces = 0;
      while (bounces < 3 && world.t < 60) {
        steps(world, laws("sandbox", "air", { energy: factor }), 1);
        bounces = world.bounces;
      }
      return (sandbox.totals(world).kinetic + sandbox.totals(world).potential) / start;
    };
    expect(Math.abs(energy(1.25) / 1.25 ** 6 - 1)).toBeLessThan(0.1); // the square of the speed, three times
    expect(energy(1.5)).toBeGreaterThan(energy(1.25));
    expect(energy(0.8)).toBeLessThan(0.3);
  });
  test("no solidity: things fall through each other and the floor, and come back on top", () => {
    const world = run("sandbox", "play", laws("sandbox", "solid"), 4);
    expect(world.returned).toBeGreaterThanOrEqual(3);
    expect(world.bounces).toBe(0);
    // Switched on again, everything ends up inside the room, apart, and calm.
    steps(world, laws("sandbox"), 8 * SECOND);
    for (const o of world.objects) {
      expect(o.x).toBeGreaterThan(o.r - 0.05);
      expect(o.x).toBeLessThan(sandbox.ROOM.width - o.r + 0.05);
      expect(o.y).toBeGreaterThan(o.r - 0.05);
      for (const p of world.objects) if (p !== o) expect(Math.hypot(p.x - o.x, p.y - o.y)).toBeGreaterThan(o.r + p.r - 0.08);
    }
  });
});

test.describe("orbit", () => {
  const at = (o) => {
    const world = makeWorld("orbit", "circle");
    world.vy = 2 * Math.PI * o.start;
    world.base = orbit.totals(world).total;
    return world;
  };
  const law = (n) => (n === 2 ? laws("orbit") : laws("orbit", { inverse: n }));

  test("the places after some years are those of SciPy, for every exponent", () => {
    for (const o of fixtures.orbits) {
      const world = steps(at(o), law(o.n), Math.round(o.years / orbit.DT));
      expect(Math.hypot(world.x - o.state[0], world.y - o.state[1]), `n = ${o.n}`).toBeLessThan(2e-3);
    }
  });
  test("exponent 2 gives a closed orbit; other exponents turn it, by as much as SciPy says", () => {
    for (const o of fixtures.orbits.filter((f) => f.start < 1)) {
      const world = at(o);
      while (world.peri.length < 3 && world.t < 12) steps(world, law(o.n), 1);
      const turn = orbit.precession(world);
      if (o.n === 2) expect(Math.abs(turn)).toBeLessThan(0.01);
      else {
        expect(Math.abs(turn)).toBeGreaterThan(20);
        expect(Math.abs(turn - o.turn), `n = ${o.n}`).toBeLessThan(o.n < 2.5 ? 0.05 : 0.2);
      }
    }
  });
  test("energy and angular momentum are kept for ten years: drift below 5·10⁻⁵ and 10⁻¹⁰", () => {
    for (const setup of setupsOf("orbit")) {
      const world = makeWorld("orbit", setup);
      const start = orbit.totals(world);
      let worst = 0;
      for (let i = 0; i < 10 / orbit.DT; i += 1) {
        steps(world, laws("orbit"), 1);
        worst = Math.max(worst, Math.abs(orbit.totals(world).total / start.total - 1));
      }
      expect(worst, setup).toBeLessThan(5e-5);
      expect(Math.abs(orbit.totals(world).momentum / start.momentum - 1)).toBeLessThan(1e-10);
    }
  });
  test("a circular orbit at 1 AU takes one year at 29.8 km/s", () => {
    const world = makeWorld("orbit", "circle");
    expect(orbit.totals(world).speed).toBeCloseTo(29.785, 2);
    steps(world, laws("orbit"), Math.round(1 / orbit.DT));
    expect(world.turned / (2 * Math.PI)).toBeCloseTo(1, 4);
  });
  test("no gravity: a straight line along the tangent, at the same speed", () => {
    const world = steps(makeWorld("orbit", "circle"), laws("orbit", "gravity"), SECOND * 5);
    expect(world.x).toBeCloseTo(1, 9);
    expect(world.y).toBeCloseTo(2 * Math.PI * (5 / 8), 9);
    expect(orbit.totals(world).speed).toBeCloseTo(29.785, 2);
    expect(world.status).toBe("away");
  });
  test("no inertia: the planet moves straight into the star", () => {
    const world = makeWorld("orbit", "circle");
    while (world.status === "flying" && world.t < 5) {
      steps(world, laws("orbit", "inertia"), 1);
      expect(Math.abs(world.y)).toBeLessThan(1e-9);
    }
    expect(world.status).toBe("crashed");
  });
  test("a stronger pull gives a tighter orbit", () => {
    const farthest = (k) => run("orbit", "circle", laws("orbit", { gravity: k }), 10).far;
    expect(farthest(0.75)).toBeGreaterThan(1.5);
    expect(farthest(2)).toBe(1);
    expect(run("orbit", "circle", laws("orbit", { gravity: 2 }), 1).x).toBeLessThan(0.7);
  });
});

test.describe("gas", () => {
  test("hot and cold even out when the wall is gone, and the entropy grows as the theory says", () => {
    // The halves keep fluctuating with only 60 molecules each, so this is a mean over four starts and 20 s.
    let gap = 0;
    let entropy = 0;
    for (const seed of [1, 2, 3, 7]) {
      const world = { ...makeWorld("gas", "hotcold"), ...gas.create("hotcold", seed) };
      const energy = gas.measure(world).mean;
      steps(world, laws("gas"), 2 * SECOND);
      expect(gas.measure(world).left - gas.measure(world).right).toBeCloseTo(450, 6); // the wall keeps them apart
      gas.setWall(world, true);
      steps(world, laws("gas"), 10 * SECOND);
      for (let i = 0; i < 200; i += 1) {
        steps(world, laws("gas"), 24);
        const m = gas.measure(world);
        gap += (m.left - m.right) / 800;
        entropy += m.entropy / 800;
      }
      expect(gas.measure(world).mean).toBeCloseTo(energy, 6);
      expect(gas.measure(world).mixing).toBeGreaterThan(0.6);
    }
    expect(Math.abs(gap)).toBeLessThan(40); // it was 450 K
    // ΔS = 60·ln(375/600) + 60·ln(375/150) = 26.8 k, less about 1 k for the fluctuations
    expect(Math.abs(entropy - 60 * Math.log(375 ** 2 / (600 * 150)))).toBeLessThan(2.5);
  });
  test("collisions keep the energy and turn directions about", () => {
    const world = makeWorld("gas", "same");
    const before = gas.measure(world).mean;
    steps(world, laws("gas"), 5 * SECOND);
    expect(world.hits).toBeGreaterThan(100);
    expect(Math.abs(gas.measure(world).mean / before - 1)).toBeLessThan(1e-9);
  });
  test("no collisions: every molecule keeps its speed", () => {
    const world = makeWorld("gas", "hotcold");
    const speeds = world.particles.map((p) => Math.hypot(p.vx, p.vy));
    gas.setWall(world, true);
    steps(world, laws("gas", "collisions"), 5 * SECOND);
    expect(world.hits).toBe(0);
    world.particles.forEach((p, i) => expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(speeds[i], 9));
  });
  test("no second law: heat goes from cold to hot and the entropy falls, with the energy unchanged", () => {
    for (const setup of setupsOf("gas")) {
      const world = makeWorld("gas", setup);
      const { startGap } = world;
      const energy = gas.measure(world).mean;
      steps(world, laws("gas", "second"), 10 * SECOND);
      const m = gas.measure(world);
      expect(m.left - m.right, setup).toBeGreaterThan(startGap + 150);
      expect(m.entropy).toBeLessThan(-10);
      expect(m.mean).toBeCloseTo(energy, 6);
    }
  });
  test("no energy conservation: the gas heats up by itself, or cools down", () => {
    expect(gas.measure(run("gas", "same", laws("gas", { energy: 1.03 }), 5)).mean).toBeGreaterThan(330);
    expect(gas.measure(run("gas", "same", laws("gas", { energy: 0.95 }), 5)).mean).toBeLessThan(280);
  });
  test("all molecules stay in the box, on their side of a closed wall", () => {
    const world = run("gas", "hotcold", laws("gas"), 5);
    for (const p of world.particles) expect(p.x < 1).toBe(p.from === 0);
    expect(world.particles).toHaveLength(gas.COUNT);
  });
});

test.describe("charges", () => {
  test("the particles go where SciPy says", () => {
    for (const c of fixtures.charges) {
      const world = makeWorld("charges", "empty");
      for (const [q, m, x, y, vx, vy] of c.particles) world.objects.push({ id: world.nextId++, q, m, x, y, vx, vy });
      steps(world, laws("charges"), c.seconds * SECOND);
      world.objects.forEach((p, i) => expect(Math.hypot(p.x - c.end[i][0], p.y - c.end[i][1]), c.name).toBeLessThan(2e-3));
    }
  });
  test("momentum and energy are kept while no wall is touched", () => {
    const world = makeWorld("charges", "crystal");
    const start = charges.totals(world);
    steps(world, laws("charges"), 5 * SECOND);
    const m = charges.totals(world);
    expect(world.bounces).toBe(0);
    expect(Math.hypot(m.px - start.px, m.py - start.py)).toBeLessThan(1e-10);
    expect(Math.abs(m.created)).toBeLessThan(1e-3);
  });
  test("the crystal holds together, and the light particle stays bound to the heavy one", () => {
    const world = run("charges", "crystal", laws("charges"), 10);
    expect(charges.spread(world) / world.startSpread).toBeLessThan(1.15);
    let far = 0;
    run("charges", "atom", laws("charges"), 10, (w) => (far = Math.max(far, Math.hypot(w.objects[0].x - w.objects[1].x, w.objects[0].y - w.objects[1].y))));
    expect(far).toBeLessThan(2.1);
  });
  test("no electric force: the crystal drifts apart", () => {
    const world = run("charges", "crystal", laws("charges", "electric"), 5);
    expect(charges.spread(world) / world.startSpread).toBeGreaterThan(2);
  });
  test("likes attract: the crystal bursts, and equal charges gather", () => {
    const burst = run("charges", "crystal", laws("charges", "opposites"), 1);
    expect(charges.spread(burst) / burst.startSpread).toBeGreaterThan(1.3);
    expect(charges.largestLikeGroup(run("charges", "soup", laws("charges", "opposites"), 12))).toBeGreaterThanOrEqual(4);
    expect(charges.largestLikeGroup(run("charges", "soup", laws("charges"), 12))).toBeLessThan(4);
  });
  test("the force is the slope of the energy, with the right sign", () => {
    for (const k of [-1, 1, 2.5]) for (const r of [0.6, 1, 1.7, 4]) {
      const slope = (charges.pairEnergy(r + 1e-6, k) - charges.pairEnergy(r - 1e-6, k)) / 2e-6;
      expect(Math.abs(charges.pairForce(r, k) + slope) / Math.max(1, Math.abs(slope))).toBeLessThan(1e-5);
    }
    expect(charges.pairForce(3, -1)).toBeLessThan(0);
    expect(charges.pairForce(3, 1)).toBeGreaterThan(0);
    expect(charges.pairForce(2, 1) / charges.pairForce(4, 1)).toBeCloseTo(4, 1); // the inverse square
  });
});

test.describe("light", () => {
  test("light needs 1.28 s from the Moon, 8 min 19 s from the Sun and 4.25 years from Proxima Centauri", () => {
    const late = (setup, set = laws("light")) => light.delay(light.create(setup).distance, set);
    expect(duration(late("moon"), "en")).toBe("1.28\u00a0s");
    expect(duration(late("sun"), "sv")).toBe("8\u00a0min 19\u00a0s");
    expect(duration(late("star"), "sv")).toBe("4,25\u00a0år");
    expect(late("sun", laws("light", { light: 0.5 })) / late("sun")).toBeCloseTo(2, 9);
  });
  test("the observer sees nothing before the light arrives, and then the past", () => {
    const world = makeWorld("light", "moon");
    steps(world, laws("light"), Math.floor(1.28 * SECOND));
    expect(light.seenClock(world, laws("light"))).toBeNull();
    steps(world, laws("light"), SECOND);
    expect(light.seenClock(world, laws("light"))).toBeCloseTo(world.t - 384400 / 299792.458, 9);
  });
  test("no speed limit: everything is seen at once", () => {
    const set = laws("light", "light");
    const world = steps(makeWorld("light", "star"), set, 1);
    expect(light.seenClock(world, set)).toBe(world.t);
    expect(light.lightSpeed(set)).toBe(Infinity);
    expect(world.seen).toBeGreaterThan(0);
  });
});

test.describe("every scene", () => {
  const hostileLaws = (scene) => [
    ...SCENE_LAWS[scene].map((l) => switchLaw(scene, defaultLaws(scene), l.id, false)),
    ...SCENE_LAWS[scene].filter((l) => l.slider).flatMap((l) => [setValue(scene, defaultLaws(scene), l.id, l.slider.min), setValue(scene, defaultLaws(scene), l.id, l.slider.max)]),
    Object.fromEntries(SCENE_LAWS[scene].map((l) => [l.id, { on: false, value: l.slider?.max ?? 1 }])),
  ];
  // Light without a speed limit has the factor Infinity on purpose.
  const broken = (world) => JSON.stringify(world, (key, value) => (typeof value === "number" && !Number.isFinite(value) && key !== "factor" ? "BROKEN" : value)).includes("BROKEN");

  for (const scene of SCENES) {
    test(`${scene}: never a broken number, whatever is switched off or turned up`, () => {
      for (const setup of setupsOf(scene)) {
        for (const set of hostileLaws(scene)) {
          const world = makeWorld(scene, setup);
          for (let i = 0; i < 6; i += 1) {
            steps(world, set, 60);
            const id = world.objects?.[0]?.id;
            const { add, push, grab, release } = MODULE[scene];
            if (scene === "orbit") {
              push(world, 1, -1);
              if (i === 3) grab(world, 0, 0);
              if (i === 4) release(world, 1e9, NaN);
            } else if (add) {
              push(world, id, -1, 1);
              grab(world, id, 1e9, -1e9);
              if (i === 4) release(world, 1e9, -1e9);
              add(world, scene === "charges" ? "plus" : "ball");
            }
          }
          expect(broken(world), `${setup} ${JSON.stringify(set)}`).toBe(false);
          for (const [key, text] of readings(world, set, "en", UI.en)) expect(text, key).not.toMatch(/NaN|undefined|Infinity/);
        }
      }
    });
    test(`${scene}: the same start and the same laws give the same result`, () => {
      const one = run(scene, setupsOf(scene)[0], laws(scene), 2);
      const two = run(scene, setupsOf(scene)[0], laws(scene), 2);
      expect(JSON.stringify(two)).toBe(JSON.stringify(one));
      expect(playTime(one)).toBeCloseTo(2, 9);
    });
    test(`${scene}: every law switched off changes what happens`, () => {
      // In at least one of the set-ups (with the wall open for the gas).
      const picture = (setup, set) => {
        const world = makeWorld(scene, setup);
        if (scene === "gas") gas.setWall(world, true);
        steps(world, set, 5 * SECOND);
        if (scene === "light") return JSON.stringify(light.fronts(world, set));
        return JSON.stringify(scene === "gas" ? world.particles : scene === "orbit" ? [world.x, world.y] : world.objects.map((o) => [o.x, o.y]));
      };
      const normal = Object.fromEntries(setupsOf(scene).map((s) => [s, picture(s, laws(scene))]));
      for (const { id } of SCENE_LAWS[scene]) expect(setupsOf(scene).some((s) => picture(s, laws(scene, id)) !== normal[s]), id).toBe(true);
    });
  }
  const MODULE = { sandbox, orbit, gas, charges, light };

  test("charts keep the last 30 seconds only, and light has none", () => {
    const world = run("sandbox", "slide", laws("sandbox"), 40);
    expect(world.samples).toHaveLength(MAX_SAMPLES);
    expect(Object.keys(world.samples[0])).toEqual(["t", ...SERIES.sandbox.flat()]);
    expect(run("light", "sun", laws("light"), 1).samples).toEqual([]);
  });
  test("the hand: adding stops at 40, removing and clearing leave the books in order", () => {
    for (const [scene, name] of [["sandbox", "bouncy"], ["charges", "plus"]]) {
      const world = makeWorld(scene, "empty");
      const m = MODULE[scene];
      for (let i = 0; i < 60; i += 1) m.add(world, name);
      expect(world.objects).toHaveLength(40);
      expect(m.add(world, name)).toBeNull();
      for (const bad of ["rocket", "__proto__", "", null]) expect(m.add(makeWorld(scene, "empty"), bad)).toBeNull();
      for (let i = 0; i < 40; i += 1) for (let j = i + 1; j < 40; j += 1) {
        const [a, b] = [world.objects[i], world.objects[j]];
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.3);
      }
      expect(m.remove(world, world.objects[0].id)).toBe(true);
      expect(m.remove(world, 999)).toBe(false);
      m.clear(world);
      expect(world.objects).toEqual([]);
      expect(Math.abs(m.totals(world).created)).toBeLessThan(1e-6);
    }
  });
  test("a push and a throw give speed, and their energy is not counted as energy from nothing", () => {
    const world = room(["ball", 3, 4]);
    const [o] = world.objects;
    sandbox.push(world, o.id, 1, 0);
    expect(o.vx).toBe(sandbox.PUSH_SPEED);
    sandbox.place(world, o.id, 5, 5);
    expect(o).toMatchObject({ x: 5, y: 5, vx: 0 });
    sandbox.release(world, 6, 2);
    expect([o.vx, o.vy]).toEqual([6, 2]);
    expect(Math.abs(sandbox.totals(world).created)).toBeLessThan(1e-9);
    sandbox.grab(world, o.id, 8, 5);
    steps(world, laws("sandbox"), 30);
    expect(o.x).toBeGreaterThan(6);
    sandbox.release(world);
    steps(world, laws("sandbox"), 60);
    expect(Math.abs(sandbox.totals(world).created)).toBeLessThan(1e-6);
  });
});

test.describe("law switches", () => {
  test("each scene has its own laws, all on at first", () => {
    expect(SCENES).toEqual(["sandbox", "orbit", "gas", "charges", "light"]);
    for (const scene of SCENES) {
      const set = defaultLaws(scene);
      expect(Object.keys(set)).toEqual(SCENE_LAWS[scene].map((l) => l.id));
      expect(isNormal(scene, set)).toBe(true);
      expect(offLaws(scene, set)).toEqual([]);
      for (const { id } of SCENE_LAWS[scene]) {
        const next = switchLaw(scene, set, id, false);
        expect(offLaws(scene, next)).toEqual([id]);
        expect(isNormal(scene, next)).toBe(false);
        expect(set[id].on, "the old set is left alone").toBe(true);
        expect(switchLaw(scene, next, id, true)).toEqual(set);
      }
    }
    for (const bad of ["mars", "__proto__", "constructor", "", null, 3]) {
      expect(isScene(bad)).toBe(false);
      expect(lawOf(bad, "gravity")).toBeNull();
      expect(switchLaw("sandbox", defaultLaws("sandbox"), bad, false)).toEqual(defaultLaws("sandbox"));
    }
  });
  test("a slider keeps to its range and its steps, and puts the switch where it counts", () => {
    const { slider } = lawOf("sandbox", "gravity");
    expect(clampValue(slider, 99)).toBe(25);
    expect(clampValue(slider, -99)).toBe(-25);
    expect(clampValue(slider, 1.6234)).toBe(1.6);
    for (const bad of HOSTILE) {
      expect(clampValue(slider, bad)).toBeNull();
      expect(setValue("sandbox", defaultLaws("sandbox"), "gravity", bad)).toEqual(defaultLaws("sandbox"));
    }
    expect(clampValue(null, 1)).toBeNull();
    const off = switchLaw("sandbox", defaultLaws("sandbox"), "gravity", false);
    expect(setValue("sandbox", off, "gravity", 3.7).gravity).toEqual({ on: true, value: 3.7 });
    expect(changedLaws("sandbox", setValue("sandbox", off, "gravity", 3.7))).toEqual(["gravity"]);
    expect(setValue("orbit", defaultLaws("orbit"), "inverse", 2.5).inverse).toEqual({ on: false, value: 2.5 });
    expect(setValue("sandbox", defaultLaws("sandbox"), "inertia", 2)).toEqual(defaultLaws("sandbox"));
    for (const value of Object.values(GRAVITY_PRESETS)) expect(clampValue(slider, value)).toBe(value);
  });
});

test.describe("challenges", () => {
  // How each one is solved, and the same start with all laws on, which must not solve it.
  const SOLUTIONS = {
    tangent: [["gravity"], 5],
    feather: [["air"], 2],
    demon: [["second"], 12],
    rosette: [["inverse"], 25],
    starfall: [["inertia"], 5],
    glide: [["friction", "air"], 3],
    ghosts: [["solid"], 4],
    perpetual: [["energy"], 15],
    frozen: [["inertia", "gravity"], 0.1],
    apart: [["electric"], 8],
    likes: [["opposites"], 15],
    instant: [["light"], 0.1],
  };
  test("there are twelve, and each has a solution", () => {
    expect(Object.keys(SOLUTIONS)).toEqual([...CHALLENGE_IDS]);
    expect(new Set(CHALLENGE_IDS).size).toBe(12);
  });
  for (const { id, scene, setup } of CHALLENGES) {
    test(`${id}: solved with the right law off, and not with all laws on`, () => {
      const [off, seconds] = SOLUTIONS[id];
      const solvedIn = (set, most) => {
        const world = makeWorld(scene, setup);
        expect(solvedBy(world, set)).not.toContain(id);
        for (let i = 0; i < (most / STEP) / SINGLE_STEP; i += 1) {
          steps(world, set, SINGLE_STEP);
          if (solvedBy(world, set).includes(id)) return true;
        }
        return false;
      };
      expect(solvedIn(laws(scene, ...off), seconds)).toBe(true);
      expect(solvedIn(laws(scene), Math.max(seconds, 8)), "with all laws on, also when everything has landed").toBe(false);
    });
  }
  test("the last one is not solved by just switching: the light must have arrived", () => {
    expect(solvedBy(makeWorld("light", "star"), laws("light", "light"))).toEqual([]);
    expect(solvedBy(steps(makeWorld("light", "sun"), laws("light", "light"), 5), laws("light", "light"))).toEqual([]);
  });
});

test.describe("the address", () => {
  test("every state is written and read back", () => {
    for (const scene of SCENES) for (const setup of setupsOf(scene)) for (const { id, slider } of SCENE_LAWS[scene]) {
      for (const compare of COMPARABLE.includes(scene) ? [false, true] : [false]) {
        const state = { scene, setup, laws: laws(scene, id), compare };
        if (slider) state.laws[id] = { on: false, value: slider.min };
        const hash = formatHash(state);
        expect(hash.length).toBeLessThan(MAX_HASH);
        expect(parseHash(hash)).toEqual({ state, invalid: [], plain: false });
      }
    }
    expect(formatHash(defaultState())).toBe("");
    expect(formatHash(defaultState("gas"))).toBe("#s=gas");
  });
  test("hostile values are rejected one by one and reported, and the rest is used", () => {
    const { state, invalid } = parseHash("#s=sandbox&set=../../x&off=air,<b>,__proto__&v=gravity:1.6,friction:99,air:1e3&cmp=yes&x<y=1");
    expect(state).toEqual({ ...defaultState(), laws: laws("sandbox", { gravity: 1.6 }, "air") });
    expect(invalid).toEqual(["x?y", "set", "v", "off", "cmp"]);
    for (const hash of ["#s=__proto__", "#s=", "#off=air", "#s=Sandbox", "#=", "#s=orbit%00"]) expect(parseHash(hash)).toMatchObject({ state: null, plain: false });
    expect(parseHash(`#s=gas&v=${"a".repeat(400)}`)).toEqual({ state: null, invalid: ["(too long)"], plain: false });
    for (const v of ["gravity:NaN", "gravity:26", "gravity:-0.05", "gravity:", "inertia:1", "gravity:1:2"]) expect(parseHash(`#s=sandbox&v=${v}`)).toMatchObject({ state: defaultState(), invalid: ["v"] });
    expect(parseHash("#s=gas&cmp=1")).toMatchObject({ state: { compare: false }, invalid: ["cmp"] });
  });
  test("a hash without = is a place in the page", () => {
    for (const hash of ["", "#", "#quiz", null, undefined, 5]) expect(parseHash(hash)).toEqual({ state: null, invalid: [], plain: true });
    expect(plainTarget("#quiz")).toBe("quiz");
    for (const bad of ["#", "#<img>", "#a b", `#${"a".repeat(80)}`, null]) expect(plainTarget(bad)).toBeNull();
  });
});

test.describe("storage", () => {
  test("keys are namespaced", () => {
    expect(NS).toBe("sites.physics-playground");
    for (const key of Object.values(KEYS)) expect(key.startsWith("sites.physics-playground.")).toBe(true);
    expect(new Set(Object.values(KEYS)).size).toBe(Object.keys(KEYS).length);
  });
  test("progress is written and read back", () => {
    const progress = { answers: { [QUESTIONS[0].id]: 1 }, solved: ["feather", "demon"] };
    expect(parseProgress(formatProgress(progress))).toEqual({ status: "ok", progress });
    expect(parseProgress(null)).toEqual({ status: "none", progress: emptyProgress() });
  });
  test("another shape is corrupt; unknown ids and impossible answers are dropped", () => {
    for (const bad of ["", "{", "null", "[]", "5", '{"v":2,"answers":{},"solved":[]}', '{"v":1,"answers":[],"solved":[]}', '{"v":1,"answers":{},"solved":{}}', "x".repeat(5000), 7]) expect(parseProgress(bad)).toEqual({ status: "corrupt", progress: emptyProgress() });
    const { status, progress } = parseProgress(`{"v":1,"answers":{"${QUESTIONS[0].id}":99,"${QUESTIONS[1].id}":"0","${QUESTIONS[2].id}":1,"evil":1,"__proto__":{"a":1}},"solved":["demon","evil",5,"demon"]}`);
    expect(status).toBe("ok");
    expect(progress).toEqual({ answers: { [QUESTIONS[2].id]: 1 }, solved: ["demon"] });
  });
  test("flags fall back, and the score counts right answers", () => {
    expect([parseFlag("1", false), parseFlag("0", true), parseFlag("yes", true), parseFlag(null, false)]).toEqual([true, false, true, false]);
    for (const v of [true, false]) expect(parseFlag(formatFlag(v), !v)).toBe(v);
    expect(score({})).toEqual({ answered: 0, correct: 0, total: 10 });
    expect(score(Object.fromEntries(QUESTIONS.map((q) => [q.id, q.answer])))).toEqual({ answered: 10, correct: 10, total: 10 });
  });
});

test.describe("numbers and picture", () => {
  test("numbers as text in both languages, never NaN", () => {
    expect(fixed(-0.001, "en", 2)).toBe("0.00");
    expect(fixed(-3.456, "sv", 1)).toBe("−3,5");
    expect(sig(299792.458, "sv")).toBe("300\u00a0000");
    expect(sig(1.4959787e8, "en")).toBe("1.5\u00a0×\u00a010⁸");
    expect(reading(1234.5, "en")).toBe("1,235");
    expect(duration(3600 * 5, "sv")).toBe("5,0\u00a0h");
    for (const bad of [NaN, Infinity, undefined]) for (const f of [fixed, sig, reading, duration]) expect(f(bad, "en")).toBe("–");
    expect(fill("{a} and {b}", { a: 1 })).toBe("1 and {b}");
  });
  test("the axis has round marks and includes zero", () => {
    expect(ticks(0, 100).values).toEqual([0, 50, 100]);
    expect(ticks(-7, 2).values).toEqual([-5, 0]);
    const samples = [{ t: 0, a: 5, b: null }, { t: 1, a: 9, b: 7 }];
    expect(range(samples, ["a", "b"]).min).toBe(0);
    expect(range(samples, ["a", "b"]).max).toBeGreaterThan(9);
    expect(range([], ["a"])).toEqual({ min: 0, max: 1 });
    expect(range([{ t: 0, a: -5 }], ["a"]).max).toBeGreaterThanOrEqual(0);
  });
  test("places convert both ways, and what is under the pointer is found", () => {
    for (const scene of ["sandbox", "orbit", "charges"]) {
      const world = makeWorld(scene, setupsOf(scene)[0]);
      for (const [w, h] of [[300, 190], [900, 500], [200, 400]]) {
        const f = fit(world, w, h);
        const [x, y] = toWorld(f, ...toScreen(f, 1.25, 3.5));
        expect(x).toBeCloseTo(1.25, 9);
        expect(y).toBeCloseTo(3.5, 9);
        const o = scene === "orbit" ? { ...world, id: 1 } : world.objects.at(-1);
        expect(pick(world, f, ...toScreen(f, o.x, o.y), 20)).toBe(o.id);
        expect(pick(world, f, -500, -500, 20)).toBeNull();
        if (scene !== "orbit") for (const p of world.objects) {
          const [px, py] = toScreen(f, p.x, p.y);
          expect(px > 0 && px < w && py > 0 && py < h).toBe(true);
        }
      }
    }
  });
});

test.describe("content", () => {
  const shape = (value) => (Array.isArray(value) ? value.map(shape) : value !== null && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)])) : typeof value);
  const texts = (value, path = "") => (typeof value === "string" ? [[path, value]] : Object.entries(value).flatMap(([k, v]) => texts(v, `${path}.${k}`)));

  test("both languages have the same keys, no text is empty, and the same places to fill in", () => {
    expect(shape(UI.sv)).toEqual(shape(UI.en));
    const en = Object.fromEntries(texts(UI.en));
    for (const [path, text] of texts(UI.sv)) {
      expect(text.trim(), path).not.toBe("");
      expect(en[path].trim(), path).not.toBe("");
      expect((text.match(/\{\w+\}/g) ?? []).sort(), path).toEqual((en[path].match(/\{\w+\}/g) ?? []).sort());
      expect(`${text}${en[path]}`, path).not.toMatch(/undefined|TODO|lorem/i);
    }
    // The Swedish has no English decimal points, and most texts really differ.
    for (const [path, text] of texts(UI.sv)) expect(text, path).not.toMatch(/\d\.\d/);
    expect(texts(UI.sv).filter(([path, text]) => en[path] === text).length).toBeLessThan(70);
  });
  test("every scene, set-up, law, thing, reading and challenge has words", () => {
    for (const t of Object.values(UI)) {
      for (const scene of SCENES) {
        expect(t.scenes[scene].name && t.scenes[scene].label && t.model[scene] && t.looks[scene].base).toBeTruthy();
        for (const setup of setupsOf(scene)) expect(t.setups[scene][setup], setup).toBeTruthy();
        for (const { id, slider } of SCENE_LAWS[scene]) {
          expect(t.laws[id].name && t.laws[id].does && t.looks[scene][id], `${scene} ${id}`).toBeTruthy();
          if (slider) expect(t.sliders[scene][id], `${scene} ${id}`).toContain("{v}");
          if (slider?.when === "on") expect(t.looks[scene][`${id}Changed`], `${scene} ${id}`).toBeTruthy();
        }
        expect(t.charts[scene]?.length ?? 0).toBe(SERIES[scene].length);
        for (const key of SERIES[scene].flat()) expect(t.series[key], key).toBeTruthy();
        const world = makeWorld(scene, setupsOf(scene)[0]);
        for (const [key, text] of readings(world, defaultLaws(scene), "sv", t)) {
          expect(t.r[key], key).toBeTruthy();
          expect(text.length, key).toBeGreaterThan(0);
        }
        expect(summary(world, defaultLaws(scene), 1, "sv", t)).not.toMatch(/\{|undefined|NaN/);
      }
      for (const kind of [...Object.keys(sandbox.KINDS), "plus", "minus", "planet"]) expect(t.things[kind], kind).toBeTruthy();
      for (const id of CHALLENGE_IDS) expect(t.challenges[id].name && t.challenges[id].task && t.challenges[id].hint, id).toBeTruthy();
      for (const key of Object.keys(GRAVITY_PRESETS)) expect(t.presets[key], key).toBeTruthy();
    }
    const html = read("index.html");
    for (const [, key] of html.matchAll(/data-i18n(?:-label)?="(\w+)"/g)) for (const lang of UI_LANGS) expect(typeof UI[lang][key], `${lang} ${key}`).toBe("string");
  });
  test("the cards: twelve laws, certainty on every step, calculations where they say so, and working buttons", () => {
    expect(CARDS).toHaveLength(12);
    expect(new Set(CARDS.map((c) => c.id)).size).toBe(12);
    for (const card of CARDS) {
      expect(card.src.length, card.id).toBeGreaterThan(0);
      for (const id of card.src) expect(getSource(id), id).toBeTruthy();
      for (const lang of UI_LANGS) for (const key of ["name", "law", "everyday"]) expect(card[lang][key], `${card.id} ${lang}`).toBeTruthy();
      for (const part of ["second", "day", "long"]) {
        const s = card[part];
        expect(["calc", "reason", "open"]).toContain(s.sure);
        expect(s.en && s.sv, `${card.id} ${part}`).toBeTruthy();
        if (s.sure === "calc") expect(s.how, `${card.id} ${part}: the calculation`).toBeTruthy();
        expect(s.sv).not.toMatch(/\d\.\d/);
        expect(localNumbers(s.how ?? "", "sv")).not.toMatch(/\d\.\d| and |compared/);
      }
      if (card.tryIt) {
        expect(setupsOf(card.tryIt.scene)).toContain(card.tryIt.setup);
        expect(lawOf(card.tryIt.scene, card.tryIt.off), card.id).toBeTruthy();
      }
    }
    expect(CARDS.filter((c) => !c.tryIt).map((c) => c.id)).toEqual(["strong"]);
  });
  test("the numbers on the cards are the computed ones", () => {
    const mine = { groundEquator: facts.groundSpeed(0), drift: facts.driftFirstSecond(0), driftStockholm: facts.driftFirstSecond(59.33), orbit: facts.ORBIT_SPEED, rain: facts.impactSpeed(2000), brake: facts.brakingDistance(50 / 3.6, 0.7), bounce: facts.bounceHeight(1, 1.1, 10), allLeft: facts.allLeft(100), protons: facts.protonRatio(), protonForce: facts.protonForce(2e-15), bohr: facts.bohrSpeed(), tunnel: facts.tunnelTime() };
    for (const [key, value] of Object.entries(fixtures.facts)) expect(Math.abs(mine[key] / value - 1), key).toBeLessThan(1e-6);
    const all = CARDS.map((c) => `${c.second.en} ${c.day.en} ${c.long.en} ${c.second.how ?? ""} ${c.day.how ?? ""} ${c.long.how ?? ""}`).join(" ");
    for (const text of ["465", "1.7 cm", "0.4 cm", "2.6 million km", "29.8 km/s"]) expect(all, text).toContain(text);
  });
  test("the quiz and the glossary are complete", () => {
    expect(QUESTIONS).toHaveLength(10);
    for (const q of QUESTIONS) {
      expect(getSource(q.src), q.id).toBeTruthy();
      expect(q.sv.options).toHaveLength(q.en.options.length);
      expect(q.answer).toBeLessThan(q.en.options.length);
      for (const lang of UI_LANGS) expect(new Set(q[lang].options).size).toBe(q[lang].options.length);
    }
    expect(new Set(QUESTIONS.map((q) => q.answer)).size).toBeGreaterThan(1);
    expect(TERMS.length).toBeGreaterThanOrEqual(25);
    for (const lang of UI_LANGS) {
      expect(searchTerms("", lang)).toHaveLength(TERMS.length);
      expect(searchTerms("ENTROP", lang).length).toBeGreaterThan(0);
      expect(searchTerms("qqqq", lang)).toEqual([]);
      expect(searchTerms("(.*", lang)).toEqual([]);
    }
  });
  test("sources: unique, https, and every one is used", () => {
    expect(new Set(SOURCE_IDS).size).toBe(SOURCES.length);
    const used = new Set([...CARDS.flatMap((c) => c.src), ...QUESTIONS.map((q) => q.src), ...Object.values(SCENE_SOURCES).flat()]);
    for (const id of used) expect(getSource(id), id).toBeTruthy();
    expect(Object.keys(SCENE_SOURCES)).toEqual([...SCENES]);
    for (const s of SOURCES) {
      expect(isSafeUrl(s.url), s.id).toBe(true);
      expect(["excerpt", "memory"]).toContain(s.how);
      expect(used.has(s.id), `${s.id} is used`).toBe(true);
    }
    for (const bad of ["javascript:alert(1)", "http://example.com", "https://a@example.com/", "x", null]) expect(isSafeUrl(bad)).toBe(false);
  });
  test("the language: a valid stored choice, then the browser, then English", () => {
    expect(pickUiLang("sv", ["en"])).toBe("sv");
    expect(pickUiLang("xx", ["fr", "sv-FI", "en"])).toBe("sv");
    expect(pickUiLang(null, [])).toBe("en");
    expect(pickUiLang({}, null)).toBe("en");
  });
});

test.describe("version tokens", () => {
  test("every own script and style URL carries the current token", () => {
    const token = computeToken();
    const all = references();
    expect(all.length).toBeGreaterThan(20);
    const stale = all.filter((ref) => ref.token !== token).map((ref) => `${ref.file} → ${ref.target} (${ref.token})`);
    expect(stale, "stale tokens: run node sites/physics-playground/tests/version.mjs --write").toEqual([]);
  });

  test("every script is reachable from index.html", () => {
    const scripts = assetFiles().filter((name) => name.endsWith(".js"));
    const seen = new Set(["app.js"]);
    const queue = ["app.js"];
    const all = references();
    while (queue.length) {
      const file = queue.pop();
      for (const ref of all.filter((r) => r.file === file)) {
        const target = ref.target.replace("./", "");
        if (!seen.has(target)) {
          seen.add(target);
          queue.push(target);
        }
      }
    }
    expect([...seen].sort()).toEqual(scripts);
    expect(all.filter((r) => r.file === "index.html").map((r) => r.target).sort()).toEqual(["app.js", "style.css"]);
  });
});

test.describe("static rules", () => {
  const scripts = assetFiles().filter((name) => name.endsWith(".js"));

  test("no innerHTML, eval, network calls or inline styles in the page's code", () => {
    for (const name of scripts) {
      const text = read(name);
      expect(text.match(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|importScripts|\.cssText|setAttribute\(\s*["']style/g) ?? [], name).toEqual([]);
    }
    const html = read("index.html");
    expect(html).toContain(`content="default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'"`);
    expect(html).not.toMatch(/\sstyle=|<style|\son\w+=|https?:\/\//);
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('href="../../"');
    for (const site of ["gravity-lab", "pendulum-chaos", "black-hole-sim"]) for (const lang of UI_LANGS) expect(UI[lang].more.map((m) => m[0])).toContain(`../${site}/`);
    expect(read("style.css")).not.toMatch(/url\(|@import|scroll-behavior/);
  });

  test("storage is only touched in app.js, inside try/catch, with namespaced keys", () => {
    for (const name of scripts.filter((n) => n !== "app.js")) expect(/[^.\w]localStorage\.|sessionStorage|document\.cookie/.test(read(name)), name).toBe(false);
    const app = read("app.js");
    expect(app.match(/localStorage/g)).toHaveLength(2);
    // As booleans: a failed match on a whole file would print the file.
    expect(/try \{\s*return window\.localStorage\.getItem\(key\);\s*\} catch/.test(app)).toBe(true);
    expect(/try \{\s*window\.localStorage\.setItem\(key, value\);\s*\} catch/.test(app)).toBe(true);
    expect(/sessionStorage|document\.cookie/.test(app)).toBe(false);
  });

  test("site.json describes the site", () => {
    const meta = JSON.parse(read("site.json"));
    expect(meta.title).toBe("Physics Playground");
    expect(meta.status).toBe("done");
    expect(meta.tags).toEqual(["physics", "simulation", "interactive", "science", "bilingual"]);
  });
});
