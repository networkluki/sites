// Unit tests (no browser) of version 2: every damage level (effects.js ringLevels), the close-up's
// projection and clipping (geo.js), ring styling, label placement, zoom and the animation's lit
// rings (rings.js), the energy ladder (ladder.js), the new URL hash keys and the new text.
import { test, expect } from "@playwright/test";
import {
  BLAST_LEVELS,
  CATEGORIES,
  EJECTA_LEVELS,
  LEVEL_DEFS,
  LEVEL_IDS,
  QUAKE_LEVELS,
  TREE_WIND,
  WINDOWS_MAY_PA,
  capArea,
  effectsAt,
  ejectaLimit,
  levelThreshold,
  pressureForWind,
  ringLevels,
  sortLevels,
  zoneRadii,
} from "../effects.js";
import * as F from "../format.js";
import { CLOSE_KM, aeqdForward, aeqdInverse, antipode, bearing, clampedRing, closeProjection, countWithin, densify, destination, distance, fillRings, inRings } from "../geo.js";
import { LADDER_MAX_J, LADDER_MIN_J, REFERENCES, ladderPos, ladderRows } from "../ladder.js";
import * as P from "../physics.js";
import { CITIES } from "../places.js";
import { CAT_DASH, drawnLevels, fitKm, litRings, mixHex, niceLength, parseHex, placeLabels, roundKm, strength, zoomStep } from "../rings.js";
import { SOURCES } from "../sources.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";
import { formatHash, parseHash, parseValue } from "../urlstate.js";

const R = 6.371e6;
const input = (over = {}) => ({ diameter: 100, density: 3000, speed: 17, angle: 45, target: "crystalline", ...over });
const levelsOf = (over) => {
  const res = P.computeImpact(input(over));
  return { res, levels: ringLevels(res), byId: Object.fromEntries(ringLevels(res).map((l) => [l.id, l])) };
};
function near(actual, expected, tol, label = "") {
  expect(Number.isFinite(actual), `${label} is finite`).toBe(true);
  expect(Math.abs(actual - expected), `${label}: ${actual} vs ${expected}`).toBeLessThanOrEqual(Math.abs(expected) * tol);
}

// A grid over the whole input range (all three grounds), small enough to keep the suite fast.
const GRID = [];
for (const d of [1, 8, 60, 400, 3000, 20000])
  for (const rho of [500, 3000, 8000])
    for (const v of [11.2, 20, 72])
      for (const a of [5, 45, 90]) GRID.push(input({ diameter: d, density: rho, speed: v, angle: a, target: ["crystalline", "sedimentary", "water"][GRID.length % 3], waterDepth: 300 }));

test.describe("damage levels: definitions and sources", () => {
  test("40 levels in five categories, with the paper's and the program's thresholds", () => {
    expect(CATEGORIES).toEqual(["crater", "heat", "blast", "quake", "ejecta"]);
    const count = (c) => LEVEL_DEFS.filter((d) => d.cat === c).length;
    expect([count("crater"), count("heat"), count("blast"), count("quake"), count("ejecta")]).toEqual([4, 8, 14, 8, 6]);
    expect(new Set(LEVEL_IDS).size).toBe(LEVEL_IDS.length);
    // Table 1 (ignition, 1 Mt): clothing ... first-degree burns, MJ/m², strongest first.
    expect(LEVEL_DEFS.filter((d) => d.cat === "heat").map((d) => d.value)).toEqual([1e6, 6.7e5, 4.2e5, 3.8e5, 3.3e5, 2.5e5, 2.5e5, 1.3e5]);
    // Table 4 (Pa) plus the trees (wind, p. 831) and the program's 690 Pa, by pressure.
    expect(BLAST_LEVELS.map(([k]) => k)).toEqual(["vehicles", "girderBridges", "carsOverturn", "steelFrame", "trussCollapse", "trussDistort", "masonryCollapse", "masonryCrack", "trees90", "woodCollapse", "woodDamage", "trees30", "windows", "windowsMay"]);
    expect(TREE_WIND).toEqual({ trees90: 62, trees30: 40 });
    expect(WINDOWS_MAY_PA).toBe(690);
    expect(QUAKE_LEVELS).toEqual([9, 8, 7, 6, 5, 4, 3, 2]);
    expect(EJECTA_LEVELS.map(([, t]) => t)).toEqual([100, 10, 1, 0.1, 0.01, 0.001]);
    // Each earthquake level is where the paper's Mercalli table moves to its band.
    for (const m of QUAKE_LEVELS) {
      expect(P.mercalli(m)).not.toBeNull();
      expect(P.mercalli(m - 0.001)).not.toEqual(P.mercalli(m));
    }
  });

  test("wind speed to pressure inverts Eq. 59: 40 m/s ≈ 18.2 kPa, 62 m/s ≈ 29.4 kPa", () => {
    for (const u of [1, 40, 62, 300]) near(P.windSpeed(pressureForWind(u)), u, 1e-12, `${u} m/s`);
    near(pressureForWind(40), 18249, 1e-3, "40 m/s by hand");
    near(pressureForWind(62), 29435, 1e-3, "62 m/s by hand");
  });

  test("the six main zones are exactly their levels", () => {
    for (const over of [{}, { diameter: 1000 }, { diameter: 2000, speed: 30 }, { diameter: 500, target: "water", waterDepth: 54 }]) {
      const { res, byId } = levelsOf(over);
      const z = zoneRadii(res);
      for (const def of LEVEL_DEFS.filter((d) => d.main)) expect(byId[def.id].radius, `${def.id} = ${def.main}`).toBe(z[def.main]);
    }
  });
});

test.describe("damage levels: radii", () => {
  test("over the whole input range: finite, never negative, ordered within each category", () => {
    const bad = [];
    for (const inp of GRID) {
      const levels = ringLevels(P.computeImpact(inp));
      const label = JSON.stringify(inp);
      expect(levels.length).toBe(40);
      for (const l of levels) {
        if (!(Number.isFinite(l.radius) && l.radius >= 0 && l.radius <= P.MAX_DISTANCE)) bad.push(`${label} ${l.id} radius ${l.radius}`);
        if (l.arrival !== null && !(Number.isFinite(l.arrival) && l.arrival >= 0)) bad.push(`${label} ${l.id} arrival ${l.arrival}`);
        if ((l.status === "ok") !== l.radius > 0) bad.push(`${label} ${l.id} status ${l.status}`);
        if (l.status === "none" && !l.reason) bad.push(`${label} ${l.id} no reason`);
      }
      // A stronger level never reaches farther than a weaker one of the same kind
      // (clothing < ... < first-degree burns; vehicles < ... < windows; Mercalli X–XII < ... < I–II; 100 m < ... < 1 mm).
      for (const cat of ["heat", "blast", "quake", "ejecta"]) {
        const radii = levels.filter((l) => l.cat === cat).sort((a, b) => a.rank - b.rank).map((l) => l.radius);
        for (let i = 1; i < radii.length; i += 1) if (radii[i] + 1e-6 < radii[i - 1]) bad.push(`${label} ${cat}: ${radii.join(", ")}`);
      }
    }
    expect(GRID.length).toBe(162);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  test("each ring sits where its threshold is reached", () => {
    const { res, byId } = levelsOf({ diameter: 1000 });
    for (const [key, pa] of BLAST_LEVELS) near(P.overpressure(res.blastEnergy, byId[`blast-${key}`].radius, res.blastAltitude), pa, 1e-6, key);
    near(P.windSpeed(P.overpressure(res.blastEnergy, byId["blast-trees30"].radius, 0)), 40, 1e-6, "trees 30 %");
    for (const key of P.THERMAL_EFFECTS) near(P.thermalExposure(res.surfaceEnergy, byId[`heat-${key}`].radius).exposure, P.thermalThreshold(key, res.surfaceEnergy), 1e-6, key);
    // Burns and ignition by threshold: clothing < plywood < third-degree < grass < newspaper < second-degree = trees < first-degree.
    const heat = ["clothing", "plywood", "burns3", "grass", "newspaper", "burns2", "burns1"].map((k) => byId[`heat-${k}`].radius);
    for (let i = 1; i < heat.length; i += 1) expect(heat[i]).toBeGreaterThan(heat[i - 1]);
    expect(byId["heat-trees"].radius).toBe(byId["heat-burns2"].radius);
    for (const m of [7, 6, 5, 4]) near(P.effectiveMagnitude(res.magnitude, byId[`quake-m${m}`].radius), m, 1e-6, `M ${m}`);
    for (const [key, t] of EJECTA_LEVELS.slice(0, 4)) near(P.ejectaThickness(res.crater.transient, byId[`ejecta-${key}`].radius), t, 1e-9, key);
    near(byId["crater-final"].radius, res.crater.diameter / 2, 1e-12, "rim");
    near(byId["crater-transient"].radius, res.crater.transient / 2, 1e-12, "transient");
    near(byId.fireball.radius, res.fireball.radius, 1e-12, "fireball");
    // Arrival times: the air blast at the speed of sound, the earthquake at 5 km/s, ejecta on their ballistic path.
    near(byId["blast-windows"].arrival, byId["blast-windows"].radius / 330, 1e-9, "blast arrival");
    near(byId["quake-m6"].arrival, byId["quake-m6"].radius / 5000, 1e-9, "quake arrival");
    near(byId["ejecta-e1m"].arrival, P.ejectaArrival(byId["ejecta-e1m"].radius), 1e-12, "ejecta arrival");
    expect(byId["heat-burns3"].arrivalKind).toBe("heat");
    expect(levelThreshold(res, byId["heat-burns3"])).toBe(P.thermalThreshold("burns3", res.surfaceEnergy));
  });

  test("levels that do not occur say why", () => {
    const air = levelsOf({ diameter: 60, density: 2700, speed: 20 }).byId; // an airburst (Tunguska inputs)
    for (const id of ["crater-final", "crater-transient", "fireball", "heat-burns3", "quake-m2", "ejecta-e1mm", "crater-cavity"]) expect(air[id].reason, id).toBe("airburst");
    expect(air["blast-windows"].status).toBe("ok");
    const slow = levelsOf({}).byId; // 100 m at 17 km/s: slower than 15 km/s at the ground
    expect(slow.fireball.reason).toBe("slow");
    expect(slow["heat-clothing"].reason).toBe("slow");
    expect(slow["crater-cavity"].reason).toBe("notWater");
    expect(slow["quake-m9"].reason).toBe("notReached");
    const deep = levelsOf({ target: "water", waterDepth: 3682 }).byId; // stopped before the seafloor
    expect(deep["crater-cavity"].status).toBe("ok");
    for (const id of ["crater-final", "quake-m2", "ejecta-e1mm"]) expect(deep[id].reason, id).toBe("noSeafloor");
    // A burst as high as Chelyabinsk's: the 2005 airburst formula gives under 690 Pa on the ground.
    const high = levelsOf({ diameter: 19, density: 3300, speed: 19.16, angle: 18.3 }).byId;
    for (const id of ["blast-windows", "blast-windowsMay", "blast-vehicles"]) expect(high[id].reason, id).toBe("notReached");
    // sortLevels: rings by radius, then the levels that do not occur.
    const sorted = sortLevels(levelsOf({ diameter: 1000 }).levels);
    const radii = sorted.filter((l) => l.status === "ok").map((l) => l.radius);
    expect(radii).toEqual([...radii].sort((a, b) => a - b));
    expect(sorted.findIndex((l) => l.status === "none")).toBe(radii.length);
  });

  test("the horizon ends heat rings; the air and the one-hour rule end ejecta rings", () => {
    const huge = levelsOf({ diameter: 20000, density: 8000, speed: 72, angle: 90 });
    const horizon = huge.res.fireball.horizon;
    for (const key of P.THERMAL_EFFECTS) expect(huge.byId[`heat-${key}`].radius).toBeLessThanOrEqual(horizon);
    expect(huge.byId["heat-burns1"].cut).toBe("horizon");
    expect(huge.byId["heat-clothing"].cut).toBeNull();
    // Beyond about 9,900 km ejecta would take more than an hour (Collins et al. 2005): cut there.
    const limit = ejectaLimit(huge.res);
    expect(limit.by).toBe("vapour");
    near(P.ejectaArrival(limit.limit), 3600, 1e-6, "one hour");
    expect(huge.byId["ejecta-e1mm"].cut).toBe("vapour");
    expect(huge.byId["ejecta-e1mm"].radius).toBe(limit.limit);
    // Below 200 Mt the ejecta stop at the edge of the fireball; the default impact has none outside its rim.
    const small = levelsOf({});
    expect(ejectaLimit(small.res).by).toBe("blocked");
    for (const [key] of EJECTA_LEVELS) expect(small.byId[`ejecta-${key}`].reason).toBe("blocked");
    // A level and effectsAt agree: just inside the ring the deposit is at least that thick; just outside it is not.
    for (const over of [{ diameter: 300 }, { diameter: 1000 }, { diameter: 160, speed: 25 }]) {
      const { res, levels } = levelsOf(over);
      for (const l of levels.filter((x) => x.cat === "ejecta" && x.status === "ok")) {
        const inside = effectsAt(res, l.radius * 0.999).ejecta;
        expect(inside.status, `${l.id} inside`).toBe("deposit");
        expect(inside.thickness).toBeGreaterThanOrEqual(l.value * 0.999);
        const outside = effectsAt(res, l.radius * 1.001).ejecta;
        expect(outside.status !== "deposit" || outside.thickness < l.value, `${l.id} outside`).toBe(true);
        if (l.cut === "blocked") expect(res.surfaceEnergy / P.C.JPerMt).toBeLessThan(200);
      }
    }
  });

  test("areas of spherical caps", () => {
    near(capArea(1000), Math.PI * 1e6, 1e-6, "1 km ≈ π km²");
    near(capArea((Math.PI * R) / 2), 2 * Math.PI * R * R, 1e-12, "a hemisphere");
    near(capArea(P.MAX_DISTANCE), 4 * Math.PI * R * R, 1e-12, "the whole Earth");
    expect(capArea(0)).toBe(0);
    expect(capArea(NaN)).toBe(0);
    expect(F.area(capArea(1000), "en")).toBe("3.14 km²");
    expect(F.area(500, "sv")).toBe("500 m²");
  });
});

test.describe("close-up: projection, zoom and clipping", () => {
  test("round trips everywhere, also at the poles and across the antimeridian", () => {
    const centres = [[18.1, 59.35], [0, 90], [0, -90], [179.9, 10], [-179.95, -70], [10, 89.99], [-120, 0]];
    const points = [[18, 60], [179.95, 10.1], [-179.95, 9.9], [25, 89], [0, -89.5], [100, 0], [-60, 45]];
    for (const c of centres) {
      for (const p of points) {
        if (distance(c, p) > 0.999 * Math.PI * R) continue;
        const back = aeqdInverse(c, aeqdForward(c, p));
        expect(distance(back, p), `${c} → ${p}`).toBeLessThan(1e-3);
        // Distances from the centre are true.
        near(Math.hypot(...aeqdForward(c, p)), distance(c, p), 1e-9, `distance ${c} → ${p}`);
      }
      const proj = closeProjection(c, 120);
      expect(proj.forward(c)).toEqual([0.5, 0.5]);
      for (const uv of [[0.1, 0.2], [0.5, 0.5], [0.95, 0.03], [0, 1]]) {
        const [u, v] = proj.forward(proj.inverse(uv));
        expect(Math.abs(u - uv[0]) + Math.abs(v - uv[1]), `${c} ${uv}`).toBeLessThan(1e-9);
      }
      // North is up at the centre and the top edge is `radius` away.
      const [u, v] = proj.forward(destination(c, 0, 120e3));
      expect(Math.abs(u - 0.5)).toBeLessThan(1e-9);
      expect(Math.abs(v)).toBeLessThan(1e-9);
    }
    // Bearings follow destination's convention at the poles.
    expect(bearing([0, 90], [10, 80])).toBeCloseTo(170, 9);
    expect(bearing([0, -90], [10, -80])).toBeCloseTo(10, 9);
    expect(bearing([0, 0], [1, 0])).toBeCloseTo(90, 9);
    // Geodesic circles round the centre are exact circles.
    for (const [x, y] of Array.from({ length: 12 }, (_, i) => aeqdForward([20, 80], destination([20, 80], i * 30, 1500e3)))) near(Math.hypot(x, y), 1500e3, 1e-9, "circle");
    // The zoom is kept within its range.
    expect(closeProjection([0, 0], 1e9).half).toBe(CLOSE_KM.max * 1000);
    expect(closeProjection([0, 0], 0).half).toBe(CLOSE_KM.min * 1000);
  });

  test("clipping keeps the inside right: a coast through a tiny map, and land round the far side of the Earth", () => {
    const C = [18, 60];
    const plane = (p) => aeqdForward(C, p);
    // A straight coastline 11 m south of the centre, its corners kilometres away.
    const coast = [[17.9, 60.0001], [18.1, 60.0001], [18.1, 61], [17.9, 61], [17.9, 60.0001]];
    const pts = clampedRing(coast, plane, 200);
    expect(Math.max(...pts.map(([x, y]) => Math.hypot(x, y)))).toBeLessThanOrEqual(200 + 1e-6);
    for (const [dx, dy] of [[0, 20], [0, 0], [50, -5], [-60, 30]]) expect(inRings([dx, dy], [pts]), `${dx},${dy}`).toBe(inRings(aeqdInverse(C, [dx, dy]), [coast]));
    // A square round the antipode is drawn round the centre: the fill must be turned inside out.
    const a = antipode(C);
    const square = densify([[a[0] - 5, a[1] - 5], [a[0] + 5, a[1] - 5], [a[0] + 5, a[1] + 5], [a[0] - 5, a[1] + 5], [a[0] - 5, a[1] - 5]]);
    const [far] = fillRings([square], plane, 5e6, (r) => inRings(C, [r]));
    expect(far.invert).toBe(true);
    const [near0] = fillRings([coast], plane, 200, (r) => inRings(C, [r]));
    expect(near0.invert).toBe(false);
    // Points inside the cut are kept exactly; densify adds points along long edges.
    expect(clampedRing([[18, 60], [18.001, 60]], plane, 1000)).toEqual([plane([18, 60]), plane([18.001, 60])]);
    expect(densify([[0, 0], [3, 0]], 1).length).toBe(4);
    expect(countWithin([18.1, 59.35], 100e3, CITIES)).toBe(2); // Stockholm and Uppsala
    expect(countWithin([18.1, 59.35], 0, CITIES)).toBe(0);
  });
});

test.describe("ring styling, labels, zoom and the animation", () => {
  test("colour scales and dash patterns", () => {
    expect(parseHex("#fff")).toEqual([255, 255, 255]);
    expect(parseHex("#1e3a8a")).toEqual([30, 58, 138]);
    expect(parseHex("red")).toBeNull();
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mixHex("#102030", "#405060", 0)).toBe("#102030");
    expect(mixHex("#102030", "#405060", 7)).toBe("#405060");
    const heat = LEVEL_DEFS.filter((d) => d.cat === "heat");
    expect(strength(heat[0])).toBe(1);
    expect(strength(heat[heat.length - 1])).toBe(0);
    // Every category has its own dash pattern.
    expect(new Set(CATEGORIES.map((c) => CAT_DASH[c].join(","))).size).toBe(CATEGORIES.length);
  });

  test("drawn levels follow the category and level switches, largest first", () => {
    const { levels } = levelsOf({ diameter: 1000 });
    const cats = Object.fromEntries(CATEGORIES.map((c) => [c, true]));
    const all = drawnLevels(levels, cats, new Set());
    expect(all.length).toBe(levels.filter((l) => l.status === "ok").length);
    expect(all.map((l) => l.radius)).toEqual([...all.map((l) => l.radius)].sort((a, b) => b - a));
    const noBlast = drawnLevels(levels, { ...cats, blast: false }, new Set(["heat-grass"]));
    expect(noBlast.some((l) => l.cat === "blast" || l.id === "heat-grass")).toBe(false);
    expect(noBlast.length).toBe(all.length - 15);
  });

  test("labels never overlap each other, the markers or the map edge", () => {
    const items = [
      { id: "a", w: 60, h: 14, anchors: [[100, 50]] },
      { id: "b", w: 60, h: 14, anchors: [[110, 55], [100, 150]] }, // its first place collides with a
      { id: "c", w: 60, h: 14, anchors: [[5, 100]] }, // would stick out on the left
      { id: "d", w: 40, h: 14, anchors: [[300, 300]] }, // covers the obstacle
      { id: "e", w: 40, h: 14, anchors: [[NaN, 10], [250, 20]] },
    ];
    const placed = placeLabels(items, { width: 400, height: 400, obstacles: [{ x: 290, y: 290, w: 20, h: 20 }] });
    expect(placed.map((p) => p.id)).toEqual(["a", "b", "e"]);
    expect(placed[1]).toEqual({ id: "b", x: 70, y: 143, w: 60, h: 14 });
    for (const p of placed) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.y + p.h).toBeLessThanOrEqual(400);
      for (const q of placed) if (p !== q) expect(p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h, `${p.id}/${q.id}`).toBe(false);
    }
  });

  test("rings light up as the fronts reach them", () => {
    const rings = [
      { id: "crater", cat: "crater", radius: 500 },
      { id: "windows", cat: "blast", radius: 40e3 },
      { id: "far", cat: "blast", radius: 400e3 },
      { id: "quake", cat: "quake", radius: 100e3 },
    ];
    expect(litRings(rings, { phase: "entry" }).size).toBe(0);
    const mid = litRings(rings, { phase: "rings", blast: 50e3, seismic: 150e3, ejecta: 0 });
    expect([...mid].sort()).toEqual(["crater", "quake", "windows"]);
    expect(litRings(rings, { phase: "done", blast: 0, seismic: 0, ejecta: 0 }).size).toBe(4);
  });

  test("zoom steps, fitting the rings and the scale bar", () => {
    expect(zoomStep(50, 1)).toBe(25);
    expect(zoomStep(50, -1)).toBe(100);
    expect(zoomStep(CLOSE_KM.max, -1)).toBe(CLOSE_KM.max);
    expect(zoomStep(CLOSE_KM.min, 1)).toBe(CLOSE_KM.min);
    expect(fitKm(42e3)).toBe(48);
    expect(fitKm(1e9)).toBe(CLOSE_KM.max);
    expect(fitKm(0)).toBe(1);
    expect(roundKm(1234)).toBe(1200);
    expect([niceLength(0.9), niceLength(3), niceLength(170), niceLength(99e3)]).toEqual([0.5, 2, 100, 50e3]);
  });
});

test.describe("energy ladder", () => {
  test("reference events are sourced, ordered and placed on the logarithmic scale", () => {
    for (const r of REFERENCES) {
      expect(r.low).toBeLessThanOrEqual(r.high);
      expect(r.sources.length).toBeGreaterThan(0);
      for (const id of r.sources) expect(SOURCES[id], id).toBeTruthy();
      for (const t of [EN, SV]) {
        expect(t.ladderNames[r.id]).toBeTruthy();
        expect(t.ladderNotes[r.id]).toBeTruthy();
      }
    }
    expect(REFERENCES.find((r) => r.id === "hiroshima").low * 1000).toBe(P.C.hiroshimaKt);
    near(REFERENCES.find((r) => r.id === "chicxulub").low * P.C.JPerMt, 1e23, 1e-12, "Chicxulub");
    expect(ladderPos(LADDER_MIN_J)).toBe(0);
    expect(ladderPos(LADDER_MAX_J)).toBe(1);
    expect(ladderPos(1e18)).toBeCloseTo(0.5, 12);
    const rows = ladderRows(54000);
    expect(rows.map((r) => r.id)).toEqual(["hiroshima", "chelyabinsk", "tunguska", "stHelens", "tsar", "this", "chicxulub"]);
    for (const r of rows) {
      expect(r.from).toBeGreaterThanOrEqual(0);
      expect(r.to).toBeLessThanOrEqual(1);
      expect(r.from).toBeLessThanOrEqual(r.to);
    }
    expect(ladderRows(0.001)[0].id).toBe("this");
    expect(ladderRows(0).some((r) => r.id === "this")).toBe(false);
  });
});

test.describe("URL hash and text for version 2", () => {
  test("new keys are validated; old links read and write exactly as before", () => {
    expect(parseValue("map", "close")).toEqual({ ok: true, value: "close" });
    expect(parseValue("rings", "all")).toEqual({ ok: true, value: "all" });
    expect(parseValue("rings", "every").ok).toBe(false);
    expect(parseValue("z", "0.05")).toEqual({ ok: true, value: 0.05 });
    expect(parseValue("z", "0.04").ok).toBe(false);
    expect(parseValue("z", "3001").ok).toBe(false);
    expect(parseValue("z", "1e3").ok).toBe(false);
    expect(parseValue("cats", "quake.heat")).toEqual({ ok: true, value: ["heat", "quake"] });
    expect(parseValue("cats", "none")).toEqual({ ok: true, value: [] });
    for (const bad of ["heat.heat", "heat..quake", "", "heat.lava", "HEAT", "heat,quake", "none.heat", "__proto__"]) expect(parseValue("cats", bad).ok, bad).toBe(false);
    const v2 = { map: "close", z: 12.5, rings: "all", cats: ["crater", "blast"] };
    expect(formatHash(v2)).toBe("#map=close&z=12.5&rings=all&cats=crater.blast");
    expect(parseHash(formatHash(v2))).toEqual({ values: v2, invalid: [] });
    expect(parseHash("#rings=most&cats=x&z=-1&map=zoom").invalid.sort()).toEqual(["cats", "map", "rings", "z"]);
    // A link from version 1 gives the same values and the same hash.
    const v1 = "#s=yr4&type=comet&d=1234.5&rho=1000&v=51&a=30&lat=59.35&lon=18.1&p=stockholm&t=water&w=54&r=250&map=world";
    const parsed = parseHash(v1);
    expect(parsed.invalid).toEqual([]);
    expect(formatHash(parsed.values)).toBe(v1);
  });

  test("every level, reason and cut has text in both languages", () => {
    const reasons = new Set();
    const cuts = new Set();
    for (const inp of GRID) {
      for (const l of ringLevels(P.computeImpact(inp))) {
        if (l.reason) reasons.add(l.reason);
        if (l.cut) cuts.add(l.cut);
      }
    }
    for (const t of [EN, SV]) {
      for (const c of CATEGORIES) expect(t.catNames[c]).toBeTruthy();
      for (const d of LEVEL_DEFS.filter((x) => x.cat !== "quake" && x.cat !== "ejecta")) {
        expect(t.levelNames[d.id], d.id).toBeTruthy();
        // Short map labels stay short.
        expect(t.levelShort[d.id].length, d.id).toBeLessThanOrEqual(22);
      }
      for (const r of reasons) expect(t.levelReasons[r], r).toBeTruthy();
      for (const c of cuts) expect(t.levelCut[c], c).toBeTruthy();
      expect(t.levelsColumns.length).toBe(7);
      const outputs = [t.quakeLevel("VII–VIII", "x"), t.ejectaLevel("1 m"), t.quakeShort("I–II"), t.ejectaShort("1 cm"), t.thresholdWind("40 m/s", "18 kPa"), t.thresholdMeff("6"), t.thresholdThick("1 m"), t.levelNone("y"), t.ringsDrawn(3, "1 km", "9 km"), t.zoomState("50 km"), t.probeWhere("a", "b"), t.citiesInside(2, 15), t.arrivalHeat("1 s")];
      for (const s of outputs) expect(s).not.toMatch(/undefined|NaN|\$\{|\[object/);
    }
    expect([...reasons].sort()).toEqual(["airburst", "blocked", "noSeafloor", "notReached", "notWater", "slow", "thinAtRim"]);
  });
});
