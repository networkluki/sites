// The models and the data, tested without a browser: against closed formulas, published numbers and
// each other.
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import * as C from "../challenges.js";
import { DEFAULT_SPEED, FRAME_CAP_MS, PER_SECOND, SPEEDS, advance, frameTime, parseSpeed } from "../clock.js";
import { BLOCKS, CENTRES, PIECES, SWEDEN } from "../continents.js";
import { normalField } from "../draw-lab.js";
import { big, fill, fixed, latitude, sig } from "../format.js";
import * as G from "../geo.js";
import { TERMS, searchTerms } from "../glossary.js";
import * as H from "../hotspot.js";
import { pickUiLang, UI } from "../i18n.js";
import * as P from "../paleo.js";
import { EVENT_WORDS, PLATE_WORDS } from "../places-text.js";
import { BOUNDARIES, PLATES, POLES } from "../plates-data.js";
import { makeRandom } from "../prng.js";
import { QUESTIONS } from "../quiz.js";
import { FUTURE, PAST, ROTATIONS } from "../rotations.js";
import { PLACED_REFS } from "../sections.js";
import { HOW, SOURCES, SOURCE_IDS, getSource, isSafeUrl } from "../sources.js";
import * as S from "../storage.js";
import * as T from "../tectonics.js";
import * as U from "../urlstate.js";
import * as W from "../waves.js";
import * as F from "../world-facts.js";
import { computeToken, references } from "./version.mjs";

const run = (world, motion, speed, millionYears) => T.stepWorld(world, motion, speed, Math.round(millionYears / T.DT));
const near = (value, wanted, off, why) => expect(Math.abs(value - wanted), `${why ?? ""} ${value} is not ${wanted} ± ${off}`).toBeLessThanOrEqual(off);

test.describe("the plate boundary", () => {
  test("distance is speed × time, for every speed, start and motion", () => {
    expect(T.travelled(5, 10)).toBe(500);
    for (const start of T.START_IDS) {
      for (const motion of T.MOTIONS) {
        for (const speed of [1, 5, 18]) {
          const w = run(T.makeWorld({ start }), motion, speed, 12);
          near(w.moved, speed * 12 * 10, 1e-6, `${start} ${motion}`);
          near(w.t, 12, 1e-9);
        }
      }
    }
  });
  test("a sea opens when the crust is stretched to 15 km, and its width is distance − stretching", () => {
    const w = run(T.makeWorld({ start: "rift" }), "apart", 5, 20);
    near(T.floorWidth(w), 20 * 50 - T.STRETCH_MAX, 1e-6);
    near(w.log.find((e) => e.id === "ocean").t, T.STRETCH_MAX / 50, T.DT);
    // The volume of the stretched crust is kept.
    near((T.RIFT_WIDTH + T.STRETCH_MAX) * T.BREAK_AT, T.RIFT_WIDTH * T.CRUST.continent, 1e-9);
    near(T.ridgeX(w), -T.floorWidth(w) / 2, 1e-6, "the ridge is in the middle");
  });
  test("sea-floor age is the distance from the ridge divided by half the speed, equally on both sides", () => {
    for (const speed of [2, 5, 12]) {
      const w = run(T.makeWorld({ start: "margin" }), "apart", speed, 30);
      const ridge = T.ridgeX(w);
      for (const d of [0, 3, 50, 0.4 * T.floorWidth(w)]) {
        near(T.floorAge(w, ridge + d), d / (speed * 5), 1e-6, `${speed} cm/yr, ${d} km right`);
        near(T.floorAge(w, ridge - d), d / (speed * 5), 1e-6, `${speed} cm/yr, ${d} km left`);
      }
      near(T.oldestFloor(w), 30, 1e-9);
      expect(T.floorAge(w, 1)).toBeNull();
      expect(T.floorAge(w, -T.floorWidth(w) - 1)).toBeNull();
    }
  });
  test("the floor sinks as it cools: the published curve, joined without a jump", () => {
    near(T.floorDepth(0), 2.5, 1e-9);
    near(T.floorDepth(25), 2.5 + 0.35 * 5, 1e-9);
    near(T.floorDepth(64), 2.5 + 0.35 * 8, 0.06);
    near(T.floorDepth(150), 6.4 - 3.2 * Math.exp(-150 / 62.8), 1e-9);
    for (let t = 0; t < 200; t += 0.5) {
      const d = T.floorDepth(t + 0.5) - T.floorDepth(t);
      expect(d).toBeGreaterThan(0);
      expect(d).toBeLessThan(0.26);
    }
    // Half-space cooling: 2.32 √(κt) with κ = 1 mm²/s is about 13 km × √(million years).
    near(T.plateThickness(25), 2.32 * Math.sqrt(1e-6 * 25e6 * 365.25 * 86400) / 1000, 0.01);
    expect(T.plateThickness(180)).toBe(100);
  });
  test("mountains: no crust is lost, 70 km is the limit, and height follows from floating", () => {
    for (const s of [0, 1, 100, 399, 400, 401, 2000]) {
      const o = T.orogen(s);
      near(o.thick * o.width, T.CRUST.continent * (T.OROGEN_WIDTH + s), 1e-6, `volume after ${s} km`);
      expect(o.thick).toBeLessThanOrEqual(70);
    }
    near(T.orogen(400).thick, 70, 1e-9);
    near(T.crustHeight(70), 0.5 + 35 * (3.3 - 2.8) / 3.3, 1e-9);
    // The drawn belt holds the same volume as the formula.
    const w = run(T.makeWorld({ start: "sea" }), "together", 6, 25);
    near(w.shortening, 6 * 250 - 600, 1e-6);
    let extra = 0;
    for (let u = 0.5; u < 2500; u += 1) extra += T.continentThickness({ ...w, arc: 0 }, "left", u) - 35;
    const o = T.orogen(w.shortening);
    near(extra * 2, (o.thick - 35) * o.width, o.width, "extra crust on both sides");
  });
  test("the sinking plate: smooth bend, 45 degrees, volcanoes above 105 km", () => {
    for (let s = 0; s < 1200; s += 7) {
      const [a, b] = [T.slabPoint(s), T.slabPoint(s + 1)];
      near(Math.hypot(b.x - a.x, b.z - a.z), 1, 1e-3, "one km along the plate");
      near(T.slabLength(T.slabPoint(s).z), s, 1e-6);
    }
    near(T.slabPoint(T.MELT_LENGTH).z, 105, 1e-9);
    const w = run(T.makeWorld({ start: "margin" }), "together", 8, 2);
    expect(w.log.map((e) => e.id)).toEqual(["trench"]);
    run(w, "together", 8, 2);
    near(w.log.find((e) => e.id === "arc").t, T.MELT_LENGTH / 80, T.DT + 1e-9);
    near(w.slab.length, 320, 1e-6);
  });
  test("the older sea floor sinks, and the ocean always sinks under a continent", () => {
    expect(T.makeWorld({ start: "ocean", ageLeft: 100, ageRight: 40 }) && T.sinkingSide(T.makeWorld({ start: "ocean", ageLeft: 100, ageRight: 40 }))).toBe("left");
    expect(T.sinkingSide(T.makeWorld({ start: "ocean", ageLeft: 20, ageRight: 150 }))).toBe("right");
    expect(T.sinkingSide(T.makeWorld({ start: "margin", ageLeft: 10 }))).toBe("left");
    const w = run(T.makeWorld({ start: "ocean", ageLeft: 20, ageRight: 150 }), "together", 8, 15);
    // The deepest place is the trench, and the highest is the volcano over the plate that stays up.
    let [low, high] = [[0, 0], [-99, 0]];
    for (let x = -450; x <= 450; x += 1) {
      const { top } = T.ground(w, x);
      if (top < low[0]) low = [top, x];
      if (top > high[0]) high = [top, x];
    }
    near(low[1], T.trenchX(w), 3);
    near(high[1], T.trenchX(w) - T.ARC_X, 3);
    expect(high[0]).toBeGreaterThan(0);
    expect(low[0]).toBeLessThan(-8);
  });
  test("an ocean that opens and closes gives a Wilson cycle, and the floor is used up exactly", () => {
    const w = run(T.makeWorld({ start: "rift" }), "apart", 5, 30);
    const wide = T.floorWidth(w);
    run(w, "together", 5, 10);
    near(T.floorWidth(w), wide - 500, 1e-6);
    expect(w.log.some((e) => e.id === "cycle")).toBe(false);
    run(w, "together", 5, 40);
    expect(T.floorWidth(w)).toBe(0);
    near(w.shortening, 50 * 50 - 30 * 50, 1e-6, "everything pulled out is pushed back first");
    expect(w.log.map((e) => e.id)).toEqual(expect.arrayContaining(["ocean", "ridge", "trench", "arc", "collision", "cycle"]));
    expect(T.situation(w, "together")).toBe("collision");
  });
  test("sliding makes and destroys nothing", () => {
    const w = T.makeWorld({ start: "sea" });
    const before = T.floorWidth(w);
    run(w, "past", 10, 20);
    expect(T.floorWidth(w)).toBe(before);
    near(w.offset, 2000, 1e-6);
    expect(w.quakes.every((q) => q.z <= 20)).toBe(true);
  });
  test("earthquakes lie where they should: shallow at ridges and in collisions, along the plate at a trench, never below 700 km", () => {
    const ridge = run(T.makeWorld({ start: "margin" }), "apart", 10, 60);
    expect(ridge.quakes.length).toBeGreaterThan(50);
    expect(ridge.quakes.every((q) => q.z <= 30)).toBe(true);
    const sub = T.makeWorld({ start: "margin", seed: 3 });
    let deepest = 0;
    for (let i = 0; i < 40; i += 1) {
      const from = sub.quakeId;
      run(sub, "together", 8, 1);
      for (const q of sub.quakes.filter((x) => x.id > from)) {
        deepest = Math.max(deepest, q.z);
        expect(q.z).toBeLessThanOrEqual(T.DEEPEST);
        expect(q.z, "not deeper than the plate has reached").toBeLessThan(T.slabDepth(sub) + 25);
        // On the plate: the depth of its top at that distance from the trench, plus trench and thickness.
        let s = 0;
        while (T.slabPoint(s).x < q.x) s += 0.5;
        if (q.z < T.DEEPEST) near(q.z - T.slabPoint(s).z, 14, 12, "distance from the top of the plate");
      }
    }
    expect(deepest).toBeGreaterThan(300);
    const hills = run(T.makeWorld({ start: "sea" }), "together", 8, 30);
    expect(hills.quakes.slice(-20).every((q) => q.z < 70)).toBe(true);
    expect([T.depthClass(69), T.depthClass(70), T.depthClass(299), T.depthClass(300)]).toEqual(["shallow", "middle", "middle", "deep"]);
  });
  test("each step up in magnitude is ten times rarer", () => {
    const r = makeRandom(5);
    const list = Array.from({ length: 40000 }, () => T.pickMagnitude(r(), 9.5));
    const over = (m) => list.filter((x) => x >= m).length;
    expect(Math.min(...list)).toBeGreaterThanOrEqual(5);
    expect(Math.max(...list)).toBeLessThanOrEqual(9.5);
    near(over(5) / over(6), 10, 0.8);
  });
  test("the same choices give the same world, whatever the frame rate, and nothing is ever NaN", () => {
    for (const start of T.START_IDS) {
      const a = T.makeWorld({ start, seed: 9 });
      const b = T.makeWorld({ start, seed: 9 });
      const plan = [["apart", 7, 9], ["together", 18, 30], ["past", 3, 5], ["apart", 12, 20], ["together", 9, 60]];
      for (const [m, v, my] of plan) {
        run(a, m, v, my);
        for (let i = 0; i < Math.round(my / T.DT); i += 1) T.stepWorld(b, m, v, 1);
        const range = T.viewRange(a);
        for (let x = range[0]; x <= range[1]; x += 23) {
          const g = T.ground(a, x);
          expect(Number.isFinite(g.top) && g.top > -14 && g.top < 9, `${start} ${m} x=${x} top=${g.top}`).toBe(true);
          expect(g.crust > 0 && g.plate > 0 && g.crust <= 75).toBe(true);
        }
      }
      const plain = (w) => JSON.stringify({ ...w, random: 0 });
      expect(plain(a)).toBe(plain(b));
      expect(a.quakes.length).toBeLessThanOrEqual(T.MAX_QUAKES);
    }
  });
  test("the model stops at its limits and refuses what it does not know", () => {
    const old = run(T.makeWorld({}), "apart", 1, 500);
    near(old.t, T.T_MAX, 1e-6);
    expect(T.finished(old)).toBe(true);
    const far = run(T.makeWorld({}), "apart", 18, 100);
    near(far.moved, T.MOVE_MAX, 1e-6);
    expect(() => T.makeWorld({ start: "moon" })).toThrow();
    expect(() => T.stepWorld(T.makeWorld({}), "up", 5)).toThrow();
    expect([T.clampSpeed(NaN), T.clampSpeed(99), T.clampSpeed(-3), T.clampAge(NaN), T.clampAge(47)]).toEqual([5, 18, 1, 100, 50]);
  });
});

test("the clock: fixed steps, a cap for a tab that slept, no guessing", () => {
  expect([frameTime(-5), frameTime(NaN), frameTime(16), frameTime(9000)]).toEqual([0, 0, 16, FRAME_CAP_MS]);
  for (const speed of SPEEDS) {
    let [rest, steps] = [0, 0];
    for (let i = 0; i < 600; i += 1) {
      const next = advance(rest, 1000 / 60, speed);
      rest = next.rest;
      steps += next.steps;
    }
    near(steps * T.DT, 10 * PER_SECOND * speed, T.DT * 1.01, `${speed}×`);
  }
  expect(() => advance(0, 16, 3)).toThrow();
  expect([parseSpeed("2"), parseSpeed("3"), parseSpeed(null)]).toEqual([2, null, null]);
  expect(SPEEDS).toContain(DEFAULT_SPEED);
});

test.describe("the globe", () => {
  test("map and globe: a point and back again; areas are right on the map", () => {
    for (const kind of ["map", "globe"]) {
      const view = G.makeView({ kind, width: 600, height: 300, lon: 40, lat: 25 });
      for (const p of [[0, 0], [15.5, 61], [100, -40], [40, 89], [-20, 10]]) {
        const s = G.project(view, p);
        if (!s.front) continue;
        const q = G.unproject(view, s.x, s.y);
        near(G.distanceKm(p, q), 0, 1, `${kind} ${p}`);
      }
      expect(G.unproject(view, 0, 0)).toBeNull();
    }
    // Equal area: a 10° × 10° field at 60° N is cos-weighted against one at the equator.
    const field = (lat) => {
      let sum = 0;
      for (let i = 0; i < 100; i += 1) sum += (G.equalEarth(10, lat + i * 0.1 + 0.05)[0]) * (G.equalEarth(0, lat + (i + 1) * 0.1)[1] - G.equalEarth(0, lat + i * 0.1)[1]);
      return sum;
    };
    const rad = Math.PI / 180;
    near(field(60) / field(0), (Math.sin(70 * rad) - Math.sin(60 * rad)) / Math.sin(10 * rad), 0.001);
  });
  test("rotations keep lengths and go the short way", () => {
    const q = G.rotation([0, 90], 90);
    const [lon, lat] = G.toLonLat(G.rotate(q, G.toVec([10, 20])));
    near(lon, 100, 1e-9);
    near(lat, 20, 1e-9);
    const half = G.toLonLat(G.rotate(G.slerp(G.IDENTITY, q, 0.5), G.toVec([10, 20])));
    near(half[0], 55, 1e-9);
    // q and −q are the same turn: halfway between nothing and either is the same place.
    const other = G.toLonLat(G.rotate(G.slerp(G.IDENTITY, q.map((v) => -v), 0.5), G.toVec([10, 20])));
    near(other[0], 55, 1e-9, "the short way");
    near(G.distanceKm([0, 0], [0, 90]), (Math.PI / 2) * 6371, 1);
  });
  test("plate speeds agree with published values that were not used to make them", () => {
    const between = (a, b, p) => {
      const [u, v] = [G.plateVelocity(POLES[a], p), G.plateVelocity(POLES[b], p)];
      return Math.hypot(u.east - v.east, u.north - v.north);
    };
    near(between("NA", "EU", [-21, 64.2]), 1.87, 0.02, "Iceland");
    near(between("PA", "NA", [142.4, 38.3]), 8.3, 0.1, "Japan");
    near(between("IN", "EU", [85, 28]), 4.5, 0.5, "Himalaya, 4–5 cm a year");
    near(between("PA", "NA", [-120, 36]), 5, 0.3, "California");
    // The mean speed in the table is the speed averaged over the plate.
    for (const id of ["PA", "AU", "NZ", "AN"]) {
      let [sum, n] = [0, 0];
      for (let lat = -87; lat < 90; lat += 6) {
        for (let k = 0; k < Math.max(1, Math.round(60 * Math.cos((lat * Math.PI) / 180))); k += 1) {
          const p = [-180 + (360 * (k + 0.5)) / Math.max(1, Math.round(60 * Math.cos((lat * Math.PI) / 180))), lat];
          if (F.plateAt(p) !== id) continue;
          sum += G.plateVelocity(POLES[id], p).speed ** 2;
          n += 1;
        }
      }
      near(Math.sqrt(sum / n), POLES[id][3] / 10, 0.35, `${id}: rms speed`);
    }
    expect([G.compass(0), G.compass(44), G.compass(359), G.compass(270)]).toEqual([0, 1, 0, 6]);
  });
  test("the plates cover the globe once, and well-known cities are on the right ones", () => {
    const wrong = [];
    for (let lat = -85; lat <= 85; lat += 10) {
      for (let lon = -177.3; lon < 180; lon += 7.7) if (F.PLATE_IDS.filter((id) => PLATES[id].some((r) => G.inRing([lon, lat], r))).length !== 1) wrong.push([lon, lat]);
    }
    expect(wrong).toEqual([]);
    // No click on the map falls between two plates.
    for (let i = 0; i < 1500; i += 1) if (!F.plateAt([((i * 137.508) % 360) - 180, Math.asin((2 * (i + 0.5)) / 1500 - 1) * (180 / Math.PI)])) wrong.push(i);
    expect(wrong).toEqual([]);
    expect([F.plateAt([-158.8, -63]), F.plateAt([-112.6, -46])].every((id) => id === "PA" || id === "AN")).toBe(true);
    const cities = { EU: [[18, 59.3], [116, 40]], NA: [[-74, 40.7], [-51.7, 64.2]], PA: [[-155.5, 19.5], [-118.2, 33.9]], AF: [[31.2, 30], [3.4, 6.5]], IN: [[77.2, 28.6]], AU: [[151.2, -33.9]], SA: [[-43.2, -22.9]], SO: [[45.3, 2]], AR: [[46.7, 24.7]], AN: [[0, -80]] };
    for (const [id, list] of Object.entries(cities)) for (const p of list) expect(F.plateAt(p), `${p}`).toBe(id);
    for (const id of F.PLATE_IDS) expect(F.plateAt(F.PLATE_AT[id]), `label of ${id}`).toBe(id);
    near(F.PLATE_IDS.reduce((s, id) => s + F.plateNumbers(id).share, 0), 100, 12, "the big plates' share");
    for (const [a, b, type, over, line] of BOUNDARIES) {
      expect(F.PLATE_IDS).toContain(a);
      expect(F.PLATE_IDS).toContain(b);
      expect(["d", "c", "t"]).toContain(type);
      expect(over === null || over === a || over === b).toBe(true);
      expect(line.length).toBeGreaterThan(1);
    }
  });
  test("boundary types fit the motion: ridges open and trenches close at well-known places", () => {
    // [plate, plate, point, direction from the first to the second plate]; positive = apart
    const opening = (a, b, p, bearing) => {
      const [u, v] = [G.plateVelocity(POLES[a], p), G.plateVelocity(POLES[b], p)];
      const r = (bearing * Math.PI) / 180;
      return (v.east - u.east) * Math.sin(r) + (v.north - u.north) * Math.cos(r);
    };
    expect(opening("SA", "AF", [-14, -10], 90)).toBeGreaterThan(2);
    expect(opening("PA", "NZ", [-113, -20], 90)).toBeGreaterThan(10);
    expect(opening("NZ", "SA", [-72, -25], 90)).toBeLessThan(-5);
    expect(opening("PA", "NA", [143, 38], 290)).toBeLessThan(-7);
    expect(opening("IN", "EU", [85, 28], 10)).toBeLessThan(-3);
  });
  test("the drawing agrees with the data: every point on the map and the turned globe has its plate's colour", () => {
    const rings = Object.fromEntries(F.PLATE_IDS.map((id) => [id, PLATES[id].map((r) => G.densify(r, 4))]));
    const random = makeRandom(4);
    const wrong = [];
    for (const [lon, lat, kind] of [[0, 20, "globe"], [170, 0, "globe"], [-100, 60, "globe"], [60, -60, "globe"], [-30, -35, "globe"], [0, 0, "map"]]) {
      const view = G.makeView({ kind, width: 600, height: 300, lon, lat });
      const paths = Object.fromEntries(F.PLATE_IDS.map((id) => [id, rings[id].flatMap((r) => G.ringPaths(view, r))]));
      for (let i = 0; i < 400; i += 1) {
        const p = [600 * random(), 300 * random()];
        const at = G.unproject(view, ...p);
        if (!at) continue;
        const drawn = F.PLATE_IDS.filter((id) => paths[id].some((path) => G.inRing(p, path)));
        if (drawn.length !== 1 || drawn[0] !== F.plateAt(at)) wrong.push(`${kind} ${lon},${lat}: ${at.map(Math.round)} is ${F.plateAt(at)}, drawn ${drawn}`);
      }
    }
    // Along the borders the rough lines of the two may differ by a hair.
    expect(wrong.length, wrong.slice(0, 12).join("\n")).toBeLessThan(8);
  });
  test("a ring that goes around a pole closes along the edge of the map", () => {
    const ring = G.densify([[-90, -70], [0, -70], [90, -70], [180, -70]], 5);
    expect(ring.every(([, lat]) => lat === -70) && ring.length === 72).toBe(true);
    const view = G.makeView({ width: 600, height: 300 });
    const paths = G.ringPaths(view, ring);
    const lowest = Math.max(...paths.flat().map((p) => p[1]));
    near(lowest, G.project(view, [0, -90]).y, 0.01);
    expect(paths[0].edge).toBe(73);
  });
});

test.describe("continents through time", () => {
  const apart = (a, b, t, f) => G.distanceKm(P.pointAt(...a, t, f), P.pointAt(...b, t, f));
  test("today is today, for every block and every future", () => {
    for (const block of BLOCKS) {
      for (const f of P.FUTURE_IDS) {
        near(G.distanceKm(P.pointAt(block, CENTRES[block], 0, f), CENTRES[block]), 0, 1);
        near(G.distanceKm(P.pointAt(block, CENTRES[block], 0.001, f), CENTRES[block]), 0, 5, `${block} ${f} has no jump`);
      }
      expect(ROTATIONS[block].past.length).toBe(PAST.length);
      expect(ROTATIONS[block].future.length).toBe(FUTURE.length);
    }
    expect(PIECES.every((p) => BLOCKS.includes(p.block))).toBe(true);
  });
  test("Pangaea: the Atlantic was shut 200 million years ago and has opened since", () => {
    const [brazil, cameroon] = [["sam", [-35, -7]], ["afr", [9, 4]]];
    expect(apart(brazil, cameroon, -200)).toBeLessThan(700);
    expect(apart(brazil, cameroon, -50)).toBeGreaterThan(2500);
    expect(apart(brazil, cameroon, 0)).toBeGreaterThan(apart(brazil, cameroon, -50));
    expect(apart(["nam", [-75, 38]], ["afr", [-15, 25]], -200)).toBeLessThan(1400);
    // India was in the south and met Asia some 50 million years ago.
    expect(P.pointAt("ind", CENTRES.ind, -100)[1]).toBeLessThan(-30);
    expect(P.pointAt("ind", CENTRES.ind, -150)[1]).toBeLessThan(-30);
    // Speeds stay believable: nothing moves faster than 25 cm a year on average.
    for (const block of BLOCKS) for (let t = -340; t < 0; t += 10) expect(G.distanceKm(P.pointAt(block, CENTRES[block], t), P.pointAt(block, CENTRES[block], t + 10)), `${block} ${t}`).toBeLessThan(2500);
  });
  test("the futures do what the text says", () => {
    const [ny, morocco] = [["nam", [-74, 40]], ["afr", [-8, 32]]];
    expect(apart(ny, morocco, 50, "proxima")).toBeGreaterThan(apart(ny, morocco, 0));
    expect(apart(ny, ["afr", [15, -30]], 250, "proxima"), "America meets southern Africa").toBeLessThan(3000);
    // Novopangaea: the Atlantic is wider, and America is close to Asia.
    const [alaska, kamchatka] = [["sam", [-80, -5]], ["aus", [150, -30]]];
    expect(apart(ny, morocco, 200, "novo")).toBeGreaterThan(9000);
    expect(apart(alaska, kamchatka, 200, "novo")).toBeLessThan(apart(alaska, kamchatka, 0) * 0.5);
    // Aurica: India and Siberia, neighbours today, are on opposite sides of a new ocean.
    expect(apart(["ind", CENTRES.ind], ["sib", CENTRES.sib], 250, "aurica")).toBeGreaterThan(2 * apart(["ind", CENTRES.ind], ["sib", CENTRES.sib], 0));
    // Amasia: all but Antarctica come closer to the North Pole.
    for (const b of ["nam", "sam", "afr", "eur", "sib", "aus", "ind"]) expect(P.pointAt(b, CENTRES[b], 200, "amasia")[1], b).toBeGreaterThan(CENTRES[b][1] + 5);
    // Today's speeds: distance = speed × time for a point far from the pole.
    const p = P.pointAt("aus", CENTRES.aus, 10, "steady");
    near(G.distanceKm(p, CENTRES.aus), G.plateVelocity(POLES.AU, CENTRES.aus).speed * 100, 15);
  });
  test("a block that is put in a place ends up there, turned as asked", () => {
    const q = P.placed("afr", [120, 40, 90]);
    const at = G.toLonLat(G.rotate(q, G.toVec(CENTRES.afr)));
    near(at[0], 120, 1e-6);
    near(at[1], 40, 1e-6);
    const north = G.toLonLat(G.rotate(q, G.toVec([CENTRES.afr[0], CENTRES.afr[1] + 1])));
    expect(north[0], "north has turned to the west").toBeLessThan(119);
  });
  test("Sweden: from the far south, over the equator, to 61° N", () => {
    const at = (t) => P.SWEDEN_LATITUDES.find(([time]) => time === t)[1];
    expect(P.SWEDEN_LATITUDES[0][0]).toBe(-540);
    expect(at(-540)).toBeLessThan(-40);
    expect(at(-420), "Silurian reefs in a warm sea").toBeGreaterThan(-30);
    expect(at(-420)).toBeLessThan(30);
    near(at(-350), 0, 5);
    near(at(0), SWEDEN[1], 0.1);
    for (let i = 1; i < P.SWEDEN_LATITUDES.length; i += 1) expect(P.SWEDEN_LATITUDES[i][0]).toBeGreaterThan(P.SWEDEN_LATITUDES[i - 1][0]);
    expect([P.clampTime(NaN), P.clampTime(-9999), P.clampTime(999, "novo"), P.clampTime(999, "steady")]).toEqual([0, P.OLDEST, 200, 50]);
  });
  test("names are shown in their own time, on the globe", () => {
    const ids = (t) => P.namesAt(t).map((n) => n.id);
    expect(ids(-250)).toEqual(expect.arrayContaining(["pangaea", "panthalassa", "tethys"]));
    expect(ids(0)).toEqual(expect.arrayContaining(["pacific", "atlanticN", "indian"]));
    expect(ids(0)).not.toContain("tethys");
    for (let t = P.OLDEST; t <= 250; t += 5) for (const n of P.namesAt(t)) expect(Math.abs(n.at[1])).toBeLessThan(90);
  });
});

test.describe("earthquake waves", () => {
  test("arrival times and distance: closed formulas, there and back", () => {
    const a = W.arrivals(210);
    near(a.p, 35, 1e-9);
    near(a.s, 60, 1e-9);
    near(W.distanceFromGap(1), 8.4, 1e-9);
    for (const km of [0, 1, 88, 360]) near(W.distanceFromGap(W.arrivals(km).gap), km, 1e-9);
  });
  test("three exact distances give the hidden epicentre back, for hundreds of quakes", () => {
    for (let seed = 1; seed <= 400; seed += 1) {
      const q = W.makeQuake(seed);
      const found = W.locate(W.STATIONS, W.STATIONS.map((s) => W.dist(s, q)));
      near(W.dist(found, q), 0, 0.01, `seed ${seed}`);
      // The sliders move in half seconds: that must be good enough to solve the challenge.
      const rough = W.locate(W.STATIONS, W.STATIONS.map((s) => W.distanceFromGap(Math.round(W.arrivals(W.dist(s, q)).gap * 2) / 2)));
      expect(W.dist(rough, q), `seed ${seed}`).toBeLessThan(C.NEAR_ENOUGH);
      for (const s of W.STATIONS) {
        expect(W.dist(s, q)).toBeGreaterThanOrEqual(40);
        expect(W.arrivals(W.dist(s, q)).gap).toBeLessThan(W.GAP_MAX);
        expect(W.arrivals(W.dist(s, q)).s).toBeLessThan(W.TRACE_SECONDS);
      }
    }
    expect(W.locate(W.STATIONS.slice(0, 2), [1, 2])).toBeNull();
    expect(W.locate(W.STATIONS, [1, NaN, 2])).toBeNull();
    expect(W.locate([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }], [1, 1, 1])).toBeNull();
    const mad = W.locate(W.STATIONS, [0, 0, 0]);
    expect(Number.isFinite(mad.x + mad.y + mad.miss)).toBe(true);
  });
  test("the seismogram is quiet, then P, then a larger S", () => {
    const loud = (km, from, to) => {
      let max = 0;
      for (let t = from; t < to; t += 0.02) max = Math.max(max, Math.abs(W.wiggle(t, km, 1)));
      return max;
    };
    for (const km of [60, 200, 350]) {
      const { p, s } = W.arrivals(km);
      expect(loud(km, 0, p)).toBeLessThan(0.05);
      expect(loud(km, p, p + 3)).toBeGreaterThan(0.12);
      expect(loud(km, s, s + 3)).toBeGreaterThan(2 * loud(km, p, s - 0.01));
    }
  });
  test("magnitude: 10 times the swing and about 32 times the energy for one step, 1,000 for two", () => {
    near(W.energyRatio(5, 6), 31.62, 0.01);
    near(W.energyRatio(5, 7), 1000, 1e-6);
    near(W.energyRatio(7, 5), 0.001, 1e-12);
    near(W.swingRatio(5, 7), 100, 1e-9);
    // Hanks and Kanamori's scale: M = 2/3 (log10 M0 [dyn cm] − 16.1).
    near((2 / 3) * (Math.log10(W.seismicMoment(9.1) * 1e7) - 16.1), 9.1, 1e-9);
    expect([W.clampMagnitude(NaN), W.clampMagnitude(99), W.clampMagnitude(6.449)]).toEqual([6, 9.5, 6.4]);
  });
});

test.describe("hot spot and land uplift", () => {
  test("the best line through the Hawaiian volcanoes is least squares and gives about 9 cm a year", () => {
    const error = (v) => H.HAWAII.reduce((s, p) => s + (p.km - H.drifted(v, p.age)) ** 2, 0);
    const best = H.bestSpeed();
    expect(error(best)).toBeLessThan(error(best * 1.001));
    expect(error(best)).toBeLessThan(error(best * 0.999));
    near(best, 9, 0.2);
    near(H.speedFrom({ age: 27.7, km: 2432 }), 8.78, 0.01);
    near(H.bestSpeed([{ age: 2, km: 100 }, { age: 4, km: 200 }]), 5, 1e-9);
    expect([H.goodGuess(9), H.goodGuess(8), H.goodGuess(10)]).toEqual([true, false, false]);
    expect(H.bestSpeed([])).toBe(0);
  });
  test("islands rise over the hot spot, wear down and sink under the sea", () => {
    expect(H.islandHeight(0)).toBe(-5);
    expect(H.islandHeight(0.6)).toBeCloseTo(4, 6);
    expect(H.islandHeight(5)).toBeGreaterThan(0);
    expect(H.islandHeight(27)).toBeLessThan(0);
  });
  test("uplift is time × rate", () => {
    near(H.rise(100), 0.8, 1e-12);
    near(H.rise(500, 10), 5, 1e-12);
    expect([H.clampYears(NaN), H.clampYears(0), H.clampYears(9999)]).toEqual([100, 1, 500]);
  });
});

test.describe("texts and data", () => {
  const shape = (v) => (Array.isArray(v) ? v.map(shape) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v);
  const strings = (v, path = "") => (typeof v === "string" ? [[path, v]] : v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => strings(x, `${path}.${k}`)) : []);
  test("both languages have the same keys, shape and places for numbers", () => {
    expect(shape(UI.sv)).toEqual(shape(UI.en));
    const sv = Object.fromEntries(strings(UI.sv));
    const holes = (s) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();
    const same = [];
    for (const [path, text] of strings(UI.en)) {
      expect(text.trim(), path).not.toBe("");
      expect(holes(sv[path]), path).toEqual(holes(text));
      if (sv[path] === text && /[a-z]{4}/i.test(text)) same.push(path);
    }
    // Words that really are the same in both languages.
    expect(same.filter((p) => !/^\.(seas|blocks|futures|more|evidence\.\d+\.2|safety\.\d+\.2)/.test(p))).toEqual([]);
  });
  test("every word key in the page exists, and every id used by the scripts does too", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    for (const [, path] of html.matchAll(/data-i18n(?:-label)?="([^"]+)"/g)) expect(typeof path.split(".").reduce((o, k) => o?.[k], UI.en), path).toBe("string");
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const file of ["app", "lab", "world-ui", "quake-ui", "hotspot-ui", "sections"]) {
      const js = readFileSync(new URL(`../${file}.js`, import.meta.url), "utf8");
      for (const [, id] of js.matchAll(/\$\("([\w-]+)"\)/g)) expect(ids, `${file}.js`).toContain(id);
    }
    for (const id of Object.keys(PLACED_REFS)) expect(ids).toContain(id);
    expect(html).not.toMatch(/ style=|<script(?![^>]*src=)|https?:\/\//);
  });
  test("every situation, event in the log, block and place has words", () => {
    expect(Object.keys(UI.en.situations).sort()).toEqual([...T.SITUATIONS].sort());
    const code = readFileSync(new URL("../tectonics.js", import.meta.url), "utf8");
    const notes = [...code.matchAll(/note\(world, "(\w+)"\)/g)].map((m) => m[1]);
    expect(Object.keys(UI.en.log).sort()).toEqual([...new Set(notes)].sort());
    expect(Object.keys(UI.en.blocks).sort()).toEqual([...BLOCKS].sort());
    expect(Object.keys(UI.en.futures)).toEqual([...P.FUTURE_IDS]);
    expect(Object.keys(UI.en.futureText)).toEqual([...P.FUTURE_IDS]);
    expect(Object.keys(UI.en.seas).sort()).toEqual(P.NAMES.map((n) => n.id).sort());
    expect(Object.keys(PLATE_WORDS).sort()).toEqual([...F.PLATE_IDS].sort());
    expect(Object.keys(EVENT_WORDS).sort()).toEqual([...F.EVENT_IDS].sort());
    for (const w of [...Object.values(PLATE_WORDS), ...Object.values(EVENT_WORDS)]) expect(w.sv.length).toBe(w.en.length);
    expect(F.EVENT_IDS.length).toBeGreaterThanOrEqual(20);
  });
  test("numbers in the facts agree between the languages and with the data", () => {
    const digits = (s) => (s.match(/\d+(?:[.,\s\u00a0]\d+)*/g) ?? []).map((n) => n.replace(/[.,\s\u00a0]/g, "")).sort();
    // Ordinals such as "20th century" are written another way in Swedish.
    for (const [id, w] of Object.entries(EVENT_WORDS)) if (id !== "pinatubo") expect(digits(w.sv[1]), id).toEqual(digits(w.en[1]));
    for (const e of F.EVENTS) {
      if (e.m) expect(e.m >= 4 && e.m <= 9.5, e.id).toBe(true);
      if (e.kind !== "place") expect(e.date, e.id).toMatch(/^\d{2,4}(-\d{2}(-\d{2})?)?$/);
    }
    const strongest = F.EVENTS.reduce((a, b) => ((b.m ?? 0) > (a.m ?? 0) ? b : a));
    expect(strongest.id).toBe("valdivia");
    const at = (id) => F.EVENTS.find((e) => e.id === id).at;
    expect(G.compass(G.plateVelocity(POLES.EU, SWEDEN).bearing), "Sweden moves north-east").toBe(1);
    expect(Math.round(G.plateVelocity(POLES.EU, SWEDEN).speed)).toBe(2);
    near(G.plateVelocity(POLES.PA, at("hawaii")).speed, 7, 0.4, "text about Hawaii");
  });
  test("quiz: ten questions, one right answer each, not always in the same place, with a source", () => {
    expect(QUESTIONS.length).toBe(10);
    for (const q of QUESTIONS) {
      expect(q.sv.options.length).toBe(q.en.options.length);
      expect(q.answer).toBeLessThan(q.en.options.length);
      expect(new Set(q.en.options).size).toBe(q.en.options.length);
      expect(SOURCE_IDS).toContain(q.src);
    }
    for (const place of [0, 1, 2]) expect(QUESTIONS.filter((q) => q.answer === place).length).toBeGreaterThanOrEqual(3);
  });
  test("glossary: at least 25 terms, unique, searchable in both languages and sorted the Swedish way", () => {
    expect(TERMS.length).toBeGreaterThanOrEqual(25);
    expect(new Set(TERMS.map((t) => t.id)).size).toBe(TERMS.length);
    expect(searchTerms("SUBDUK", "sv").map((t) => t.id)).toContain("subduction");
    expect(searchTerms("trench", "sv").map((t) => t.id)).toContain("trench");
    expect(searchTerms("zzz", "en")).toEqual([]);
    expect(searchTerms("", "sv").at(-1).sv.term).toBe("öbåge");
  });
  test("sources: https, unique, honest about how they were checked, and all of them used", () => {
    expect(new Set(SOURCE_IDS).size).toBe(SOURCES.length);
    for (const s of SOURCES) {
      expect(isSafeUrl(s.url), s.id).toBe(true);
      expect(HOW).toContain(s.how);
    }
    expect(SOURCES.filter((s) => s.how === "read").map((s) => s.id)).toEqual(["morvel", "pb2002", "paleomap", "naturalearth"]);
    const used = new Set([...Object.values(PLACED_REFS).flat(), ...F.EVENTS.flatMap((e) => e.src), ...QUESTIONS.map((q) => q.src), ...UI.en.evidence.flatMap((e) => e[2]), ...UI.en.safety.flatMap((e) => e[2])]);
    for (const id of used) expect(getSource(id), id).not.toBeNull();
    expect(SOURCE_IDS.filter((id) => !used.has(id))).toEqual([]);
    expect(UI.sv.evidence.map((e) => e[2])).toEqual(UI.en.evidence.map((e) => e[2]));
    expect(UI.sv.safety.map((e) => e[2])).toEqual(UI.en.safety.map((e) => e[2]));
    expect([isSafeUrl("javascript:alert(1)"), isSafeUrl("http://x.se"), isSafeUrl("x")]).toEqual([false, false, false]);
  });
  test("formats: both languages, no broken numbers", () => {
    expect(fixed(1234.5, "sv", 1)).toBe("1\u00a0234,5");
    expect(fixed(1234.5, "en", 1)).toBe("1,234.5");
    expect(fixed(-0.01, "en", 1)).toBe("0.0");
    expect(fixed(-2, "sv")).toBe("−2");
    expect([fixed(NaN, "en"), sig(Infinity, "sv"), big(NaN, "en"), latitude(NaN, "en")]).toEqual(["–", "–", "–", "–"]);
    expect(big(31.62, "en")).toBe("31.6");
    expect(big(1e6, "sv")).toBe("1\u00a0miljon");
    expect(big(3.2e10, "sv")).toBe("32\u00a0miljarder");
    expect(latitude(-33.4, "sv")).toBe("33°\u00a0S");
    expect(fill("{a} and {b}", { a: 1 })).toBe("1 and {b}");
    expect([pickUiLang("sv", ["en"]), pickUiLang(null, ["sv-FI"]), pickUiLang("de", ["fr", "en"]), pickUiLang(null, [])]).toEqual(["sv", "sv", "en", "en"]);
    expect([...Array(300).keys()].some((t) => normalField(t)) && ![...Array(300).keys()].every((t) => normalField(t))).toBe(true);
  });
});

test.describe("challenges, link and storage", () => {
  test("every challenge in the lab can be solved, and none is solved from the start", () => {
    const plans = { ocean: [["apart", 5, 30]], volcano: [["together", 8, 8]], deep: [["together", 8, 20]], roof: [["together", 8, 20]], wilson: [["apart", 5, 15], ["together", 5, 25]], slide: [["past", 10, 3.05]], old: [["apart", 1, 160]] };
    for (const c of C.CHALLENGES.filter((x) => x.test)) {
      const w = T.makeWorld({ start: c.start });
      expect(C.solvedBy(w), c.id).toEqual([]);
      for (const [m, v, my] of plans[c.id]) run(w, m, v, my);
      expect(C.solvedBy(w), c.id).toContain(c.id);
    }
    expect(C.CHALLENGES.length).toBe(10);
    expect(Object.keys(UI.en.challenges)).toEqual([...C.CHALLENGE_IDS]);
    expect([C.seenBoth([-250]), C.seenBoth([-250, 60]), C.seenBoth([-100, 60])]).toEqual([false, true, false]);
  });
  test("a state survives the trip through the link; the start state has no hash", () => {
    expect(U.formatHash(U.DEFAULTS)).toBe("");
    const state = { ...U.DEFAULTS, start: "ocean", motion: "together", speed: 8, deep: true, ageLeft: 60, ageRight: 170, time: 180, future: "novo", plate: "PA", event: null, seed: 77, hot: 8.9 };
    const read = U.parseHash(U.formatHash(state));
    expect(read.invalid).toEqual([]);
    expect(read.state).toEqual(state);
    expect(U.formatHash(state)).toBe("#s=ocean&m=together&v=8&d=1&l=60&r=170&f=novo&y=180&p=PA&q=77&h=8.9");
  });
  test("a broken or hostile link never gives an impossible state", () => {
    const bad = U.parseHash("#s=moon&m=up&v=99&l=55&y=9999&f=__proto__&p=XX&e=constructor&q=0&h=4.55&toString=1&<b>=2");
    expect(bad.state).toEqual({ ...U.DEFAULTS });
    expect(bad.invalid.length).toBe(12);
    expect(bad.invalid.join("")).not.toMatch(/[<>]/);
    expect(U.parseHash("#f=novo&y=250")).toMatchObject({ state: { time: 200 }, invalid: ["y"] });
    expect(U.parseHash(`#s=${"x".repeat(400)}`).state).toBeNull();
    expect(U.parseHash("#quiz")).toEqual({ state: null, invalid: [], plain: true });
    expect([U.plainTarget("#quiz"), U.plainTarget("#1x"), U.plainTarget("#a b"), U.plainTarget(null)]).toEqual(["quiz", null, null, null]);
    for (const v of ["1e3", "0x5", " 5", "5.55", "", "NaN", "-"]) expect(U.parseHash(`#v=${encodeURIComponent(v)}`).invalid, v).toEqual(["v"]);
  });
  test("saved answers: a round trip, and anything strange is refused", () => {
    const progress = { answers: { q1: 1, q9: 2 }, solved: ["ocean", "hawaii"] };
    expect(S.parseProgress(S.formatProgress(progress))).toEqual({ status: "ok", progress });
    expect(S.parseProgress(null).status).toBe("none");
    for (const raw of ["", "{", "[]", "null", '{"v":2}', '{"v":1,"answers":[],"solved":[]}', "x".repeat(9999)]) expect(S.parseProgress(raw).status, raw.slice(0, 20)).toBe("corrupt");
    expect(S.parseProgress('{"v":1,"answers":{"q1":7,"zz":1,"q2":"0"},"solved":["nope","deep"]}').progress).toEqual({ answers: {}, solved: ["deep"] });
    expect(S.score({ q1: 1, q2: 0 })).toEqual({ answered: 2, correct: 1, total: 10 });
    for (const key of Object.values(S.KEYS)) expect(key).toMatch(/^sites\.plate-tectonics\./);
  });
  test("every script and style carries the current version; run tests/version.mjs --write after a change", () => {
    const token = computeToken();
    const all = references();
    expect(all.length).toBeGreaterThan(40);
    expect(all.filter((r) => r.token !== token)).toEqual([]);
  });
  test("the scripts use no innerHTML, eval, network or random numbers without a seed", () => {
    for (const file of new Set(references().map((r) => r.target.replace("./", "")).filter((n) => n.endsWith(".js")))) {
      const js = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
      expect(js, file).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|\beval\(|new Function|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|Math\.random|Date\.now/);
    }
  });
});
