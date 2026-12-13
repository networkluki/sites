// Unit tests for the pure modules (run in Node, no browser).
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import * as P from "../printer.js";
import * as T from "../topology.js";
import * as D from "../detector.js";
import * as C from "../controller.js";
import * as O from "../optimiser.js";
import * as X from "../text3d.js";
import * as L from "../lab.js";
import * as CB from "../combos.js";
import * as SH from "../showcase.js";
import * as CONTENT from "../content.js";
import { LANGS, UI, pickLang } from "../i18n.js";
import { clamp, clampStep, gaussian, hash01, makeRng } from "../rng.js";
import { duration, grams, metres, num, percent } from "../format.js";

const HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const NBSP = " ";
const plain = (s) => s.replace(/[  ]/g, " ").replace(/−/g, "-");

/** Visit every { sv, en } pair in a data structure. */
function walkPairs(node, path, fn) {
  if (!node || typeof node !== "object") return;
  const keys = Object.keys(node);
  if (keys.length && keys.every((k) => k === "sv" || k === "en") && keys.includes("sv") && keys.includes("en")) {
    fn(node, path);
    return;
  }
  for (const key of keys) walkPairs(node[key], `${path}.${key}`, fn);
}

function checkPair(pair, path) {
  expect(Object.keys(pair).sort(), path).toEqual(["en", "sv"]);
  expect(typeof pair.sv, path).toBe(typeof pair.en);
  const list = Array.isArray(pair.sv) ? [pair.sv, pair.en] : [[pair.sv], [pair.en]];
  if (Array.isArray(pair.sv)) expect(pair.sv.length, `${path} length`).toBe(pair.en.length);
  for (const items of list) for (const text of items) expect(String(text).trim().length, path).toBeGreaterThan(0);
  // Rendered with textContent: no markup allowed.
  expect(JSON.stringify(pair), path).not.toMatch(/<[a-z/!]/i);
  // Longer texts must actually be translated.
  list[0].forEach((sv, i) => {
    if (String(sv).length > 30) expect(sv, `${path} is not translated`).not.toBe(list[1][i]);
  });
}

// ---------------- helpers ----------------

test.describe("rng and format", () => {
  test("seeded random numbers repeat and stay in range", () => {
    const a = makeRng(42);
    const b = makeRng(42);
    const xs = Array.from({ length: 50 }, () => a());
    expect(xs).toEqual(Array.from({ length: 50 }, () => b()));
    for (const x of xs) expect(x >= 0 && x < 1).toBe(true);
    const g = makeRng(3);
    const samples = Array.from({ length: 4000 }, () => gaussian(g));
    const mean = samples.reduce((s, v) => s + v, 0) / samples.length;
    expect(Math.abs(mean)).toBeLessThan(0.06);
    expect(hash01(1, 2, 3)).toBe(hash01(1, 2, 3));
    expect(hash01(1, 2, 3)).not.toBe(hash01(1, 2, 4));
    expect(clamp("x", 0, 5)).toBe(0);
    expect(clamp(9, 0, 5)).toBe(5);
    expect(clampStep("0.27", 0.08, 0.32, 0.04, 0.2)).toBe(0.28);
    expect(clampStep("", 0, 10, 1, 7)).toBe(7);
    expect(clampStep(Number.NaN, 0, 10, 1, 7)).toBe(7);
    expect(clampStep(1e9, 0, 10, 1, 7)).toBe(10);
  });

  test("numbers, percentages and durations in both languages", () => {
    expect(num(1234.5, "en", 1)).toBe("1,234.5");
    expect(plain(num(1234.5, "sv", 1))).toBe("1 234,5");
    expect(percent(40, "en")).toBe("40%");
    expect(percent(40, "sv")).toBe(`40${NBSP}%`);
    expect(plain(duration(3725, "en"))).toBe("1 h 2 min");
    expect(plain(duration(75, "sv"))).toBe("1 min 15 s");
    expect(plain(duration(42, "en"))).toBe("42 s");
    expect(duration(-1, "en")).toBe("–");
    expect(plain(grams(3.87, "en"))).toBe("3.9 g");
    expect(plain(grams(38.7, "sv"))).toBe("39 g");
    expect(plain(metres(1297.6, "sv"))).toBe("1,30 m");
  });
});

// ---------------- printer ----------------

test.describe("printer: toolpath and estimates", () => {
  test("filament formulas with 1.75 mm filament and PLA at 1.24 g/cm³ (hand-checked)", () => {
    expect(P.filamentArea()).toBeCloseTo(2.40528, 5); // π · 0.875²
    expect(P.extrudedVolume(1000, 0.45, 0.2)).toBeCloseTo(90, 10);
    expect(P.filamentLength(1000)).toBeCloseTo(415.75, 2); // 1000 / 2.40528
    expect(P.filamentMass(1000)).toBeCloseTo(1.24, 10); // 1 cm³ of PLA
    expect(P.filamentMass(2405.28) / P.filamentLength(2405.28)).toBeCloseTo(0.0029826, 6); // ≈ 2.98 g per metre
    expect(P.flowDemand(0.45, 0.2, 50)).toBeCloseTo(4.5, 10);
    expect(P.meltCapacity(210)).toBeCloseTo(14, 10);
    expect(P.meltCapacity(150)).toBe(0);
  });

  test("layer counts follow the layer height", () => {
    expect(P.slice({ object: "cube", layerHeight: 0.2 }).totals.layers).toBe(100);
    expect(P.slice({ object: "cube", layerHeight: 0.08 }).totals.layers).toBe(250);
    expect(P.slice({ object: "vase", layerHeight: 0.32 }).totals.layers).toBe(125);
    expect(P.slice({ object: "bracket", layerHeight: 0.2 }).totals.layers).toBe(150);
  });

  test("totals are consistent with the stated formulas", () => {
    for (const object of P.OBJECT_IDS) {
      const r = P.slice({ object });
      const { totals, settings } = r;
      expect(totals.volume).toBeCloseTo(totals.extrude * P.LINE_WIDTH * settings.layerHeight, 6);
      expect(totals.filamentLength).toBeCloseTo(totals.volume / P.filamentArea(), 6);
      expect(totals.mass).toBeCloseTo((totals.volume / 1000) * P.PLA_DENSITY, 6);
      const lengthSum = totals.byKind.reduce((a, b) => a + b, 0);
      expect(lengthSum).toBeCloseTo(totals.extrude, 6);
      const expectTime = totals.extrude / settings.speed + totals.travel / P.TRAVEL_SPEED + (totals.layers - 1) * P.LAYER_CHANGE_S;
      expect(totals.time).toBeCloseTo(expectTime, 6);
      expect(r.layers.at(-1).end).toBeCloseTo(totals.time, 9);
    }
  });

  test("settings change material and time in the expected direction", () => {
    const base = P.slice({ infill: 20 });
    expect(P.slice({ infill: 60 }).totals.mass).toBeGreaterThan(base.totals.mass);
    expect(P.slice({ infill: 0 }).totals.mass).toBeLessThan(base.totals.mass);
    expect(P.slice({ speed: 100 }).totals.time).toBeLessThan(base.totals.time);
    expect(P.slice({ layerHeight: 0.32 }).totals.time).toBeLessThan(base.totals.time);
    for (const pattern of P.PATTERNS) expect(P.slice({ pattern }).totals.byKind[P.KIND.infill], pattern).toBeGreaterThan(0);
    expect(P.slice({ infill: 0 }).totals.byKind[P.KIND.infill]).toBe(0);
  });

  test("vase is walls only; the bracket gets solid skin under its step", () => {
    const vase = P.slice({ object: "vase", infill: 80 });
    expect(vase.totals.byKind[P.KIND.infill]).toBe(0);
    expect(vase.layers.filter((l) => l.solid).length).toBe(4); // 0.8 mm bottom at 0.2 mm layers
    const bracket = P.slice({ object: "bracket" });
    const solid = bracket.layers.map((l, i) => (l.solid ? i : -1)).filter((i) => i >= 0);
    expect(solid).toEqual([0, 1, 2, 3, 21, 22, 23, 24, 146, 147, 148, 149]);
    const cube = P.slice({ object: "cube" });
    expect(cube.layers.filter((l) => l.solid).length).toBe(8);
  });

  test("geometry helpers: offsets, clipping and hatching", () => {
    expect(P.offsetConvex(P.rect(-1, -1, 1, 1), 0.5)).toEqual([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]);
    expect(P.offsetConvex(P.rect(-1, -1, 1, 1), 1.2)).toBeNull();
    expect(P.polygonArea(P.rect(0, 0, 2, 3))).toBe(6);
    expect(P.clipLine(P.rect(-1, -1, 1, 1), 0, 0, 1, 0)).toEqual([[-1, 0], [1, 0]]);
    expect(P.clipLine(P.rect(-1, -1, 1, 1), 0, 5, 1, 0)).toBeNull();
    const lines = P.hatch(P.rect(-5, -5, 5, 5), 0, 1);
    expect(lines).toHaveLength(10);
    expect(lines[1][0][0]).toBeGreaterThan(lines[1][1][0]); // zig-zag
    expect(P.infillSpacing(20, 2)).toBeCloseTo(4.5, 10);
    expect(P.infillSpacing(0, 1)).toBe(Infinity);
  });

  test("invalid settings are clamped or replaced by defaults", () => {
    expect(P.normalizeSettings({ object: "<script>", pattern: "zigzag", layerHeight: "abc", infill: 500, temperature: -20, speed: "60" })).toEqual({
      object: "cube",
      pattern: "grid",
      layerHeight: 0.2,
      infill: 100,
      temperature: 180,
      speed: 60,
    });
    expect(P.normalizeSettings(null)).toEqual(P.DEFAULTS);
    expect(P.normalizeSettings({ layerHeight: 0.13 }).layerHeight).toBe(0.12);
  });

  test("warnings for temperature and melt rate", () => {
    expect(P.warningsFor({ temperature: 210, layerHeight: 0.2, speed: 50 })).toEqual([]);
    expect(P.warningsFor({ temperature: 185, layerHeight: 0.2, speed: 40 })).toEqual(["tempLow"]);
    expect(P.warningsFor({ temperature: 185, layerHeight: 0.2, speed: 50 })).toEqual(["tempLow", "flow"]); // 4.5 > 4 mm³/s
    expect(P.warningsFor({ temperature: 230, layerHeight: 0.2, speed: 50 })).toEqual(["tempHigh"]);
    expect(P.warningsFor({ temperature: 200, layerHeight: 0.32, speed: 150 })).toEqual(["flow"]);
  });

  test("playback position and G-code", () => {
    const r = P.slice({});
    expect(P.positionAt(r, 0)).toMatchObject({ layer: 0, done: false });
    expect(P.positionAt(r, r.totals.time)).toMatchObject({ layer: r.layers.length - 1, done: true });
    expect(P.positionAt(r, -5).layer).toBe(0);
    expect(P.positionAt(r, "nonsense").layer).toBe(0);
    const mid = P.positionAt(r, r.layers[40].t[10] + 1e-6);
    expect(mid.layer).toBe(40);
    expect(mid.move).toBe(11);
    expect(P.gcodeFor(r, 3, 5)).toMatch(/^G[01] X\d+\.\d\d Y\d+\.\d\d( E\d+\.\d{4})? F\d+$/);
    const firstExtrusion = r.layers[0].kinds.findIndex((k, i) => i > 0 && k !== P.KIND.travel);
    expect(P.gcodeFor(r, 0, firstExtrusion)).toMatch(/^G1 .* F3000$/);
    expect(P.gcodeFor(r, 0, 0)).toBe("");
    expect(P.gcodeFor(r, 999, 1)).toBe("");
  });
});

// ---------------- topology ----------------

test.describe("topology optimisation toy", () => {
  const solid = (p) => new Float64Array(p.grid.nelx * p.grid.nely).fill(1);

  test("element stiffness is symmetric and has rigid-body translations", () => {
    for (let a = 0; a < 8; a += 1) for (let b = 0; b < 8; b += 1) expect(T.KE[a][b]).toBeCloseTo(T.KE[b][a], 12);
    for (const shift of [[1, 0], [0, 1]]) {
      const u = [0, 1, 2, 3].flatMap(() => shift);
      for (const row of T.KE) expect(row.reduce((s, k, i) => s + k * u[i], 0)).toBeCloseTo(0, 12);
    }
  });

  test("the banded solver satisfies K·u = f", () => {
    const p = T.createProblem({ ...T.preset("cantilever"), volfrac: 0.5 });
    const x = new Float64Array(p.grid.nelx * p.grid.nely).fill(0.5);
    const u = T.solve(p, x);
    const K = T.assemble(p, x);
    const Ku = T.bandMultiply(K, u);
    const f = T.forceVector(p);
    const fixed = new Set(T.fixedDofs(p));
    let worst = 0;
    for (let i = 0; i < f.length; i += 1) if (!fixed.has(i)) worst = Math.max(worst, Math.abs(Ku[i] - f[i]));
    expect(worst).toBeLessThan(1e-9);
    for (const d of fixed) expect(u[d]).toBe(0);
  });

  test("compliance scales with density^penal (x = 0.5, p = 3 → 8 × softer)", () => {
    const p = T.createProblem({ ...T.preset("bridge") });
    const cSolid = T.compliance(p, solid(p));
    const cHalf = T.compliance(p, new Float64Array(solid(p).length).fill(0.5));
    expect(cHalf / cSolid).toBeCloseTo(8, 8);
  });

  test("optimisation keeps the volume, lowers compliance and beats an evenly thinner plate", () => {
    const p = T.createProblem({ ...T.preset("cantilever"), volfrac: 0.4 });
    let s = T.createState(p);
    s = T.step(p, s);
    const first = s.compliance;
    expect(T.volumeShare(s.x)).toBeCloseTo(0.4, 3);
    while (!s.done) s = T.step(p, s);
    expect(s.error).toBeNull();
    expect(s.compliance).toBeLessThan(first / 4);
    expect(T.volumeShare(s.x)).toBeCloseTo(0.4, 3);
    // The printable (solid/empty) version keeps the material and beats a plate that is 40 %
    // as thick everywhere (which has exactly 40 % of the stiffness).
    const solidOrEmpty = T.printable(s.x, 0.4);
    expect(solidOrEmpty.filter((v) => v === 1).length).toBe(Math.round(0.4 * solidOrEmpty.length));
    for (const id of T.PRESETS) {
      const q = T.createProblem({ ...T.preset(id), volfrac: 0.4 });
      let r = T.createState(q);
      while (!r.done) r = T.step(q, r);
      const share = T.stiffnessShare(q, T.printable(r.x, 0.4));
      expect(share, id).toBeGreaterThan(0.45);
      expect(share, id).toBeLessThan(1);
    }
  });

  test("a symmetric load case gives a mirror-symmetric design", () => {
    const p = T.createProblem({ ...T.preset("bridge"), volfrac: 0.4 });
    let s = T.createState(p);
    for (let i = 0; i < 15; i += 1) s = T.step(p, s);
    const { nelx, nely } = p.grid;
    let worst = 0;
    for (let ex = 0; ex < nelx; ex += 1) for (let ey = 0; ey < nely; ey += 1) worst = Math.max(worst, Math.abs(s.x[ex * nely + ey] - s.x[(nelx - 1 - ex) * nely + ey]));
    expect(worst).toBeLessThan(1e-6);
  });

  test("invalid problems are reported, never thrown", () => {
    const none = T.createProblem({ supports: [], loads: [] });
    expect(T.validate(none)).toEqual(["needSupports", "needLoad"]);
    expect(T.step(none, T.createState(none))).toMatchObject({ error: "needSupports", done: true });
    const oneSupport = T.createProblem({ supports: [3], loads: [200] });
    expect(T.validate(oneSupport)).toEqual(["needSupports"]);
    const p = T.createProblem({ supports: [0, 1, 1, -4, 1e6, 2.5, "7"], loads: [1, 300, 300], volfrac: 5 });
    expect(p.supports).toEqual([0, 1]);
    expect(p.loads).toEqual([300]); // the load on a support is dropped
    expect(p.volfrac).toBe(T.VOLUME.max);
    expect(T.createProblem({ volfrac: "x" }).volfrac).toBe(T.VOLUME.initial);
  });

  test("tools place, replace and erase marks", () => {
    let p = T.createProblem({ supports: [5], loads: [9] });
    p = T.applyTool(p, "load", 5);
    expect(p.supports).toEqual([]);
    expect(p.loads).toEqual([9, 5]);
    p = T.applyTool(p, "erase", 9);
    expect(p.loads).toEqual([5]);
    expect(T.applyTool(p, "hammer", 3)).toBe(p);
    expect(T.applyTool(p, "support", -1)).toBe(p);
    expect(T.nodeXY(T.nodeIndex(7, 4))).toEqual([7, 4]);
  });
});

// ---------------- detector ----------------

test.describe("print-failure detector toy", () => {
  test("a clean print raises no alarm, with or without moderate noise", () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      for (const noise of [0, 0.04]) expect(D.runPrint({ failure: "none", noise, seed }).alarm, `seed ${seed} noise ${noise}`).toBeNull();
    }
  });

  test("each injected failure is detected and named within a few layers", () => {
    for (const failure of D.FAILURES) {
      for (const seed of [1, 2, 3]) {
        const r = D.runPrint({ failure, failAt: 12, noise: 0.02, seed });
        expect(r.alarm?.kind, `${failure} seed ${seed}`).toBe(failure);
        expect(r.layer).toBeGreaterThan(12);
        expect(r.layer).toBeLessThan(12 + 6);
      }
    }
  });

  test("heavy camera noise plus a low threshold gives false alarms – a real trade-off", () => {
    const low = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => D.runPrint({ failure: "none", noise: 0.08, seed }, { threshold: 0.5 }).alarm);
    expect(low.some(Boolean)).toBe(true);
    const high = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => D.runPrint({ failure: "none", noise: 0.08, seed }, { threshold: 0.8 }).alarm);
    expect(high.every((a) => a === null)).toBe(true);
  });

  test("frames: bed, part, nozzle and failures", () => {
    const f = D.renderFrame({ failure: "none" }, 4 * 10);
    const { w, bedY, x0, x1 } = D.FRAME;
    expect(f.px[(bedY + 2) * w + 5]).toBe(D.PX.bed);
    for (let x = x0; x < x1; x += 1) expect(f.px[(bedY - 1) * w + x]).toBe(D.PX.plastic);
    expect([...f.px].includes(D.PX.nozzle)).toBe(true);
    const shifted = D.renderFrame({ failure: "shift", failAt: 8 }, 4 * 12);
    expect(shifted.px[(bedY - 1 - 10) * w + x1 + 3]).toBe(D.PX.plastic);
    expect(shifted.px[(bedY - 1 - 10) * w + x0 + 1]).toBe(D.PX.bg);
    const done = D.renderFrame({}, D.TOTAL_FRAMES);
    expect([...done.px].includes(D.PX.nozzle)).toBe(false);
  });

  test("the temporal filter, warm-up and input clamping", () => {
    const a = { px: Uint8Array.from([2, 2, 0, 0]) };
    const b = { px: Uint8Array.from([2, 0, 2, 0]) };
    const c = { px: Uint8Array.from([0, 2, 0, 0]) };
    expect([...D.stableMask([a, b, c]).slice(0, 4)]).toEqual([1, 1, 0, 0]);
    let det = D.createDetector();
    det = D.detectStep(det, D.renderFrame({ failure: "none", noise: 0.08 }, 1));
    expect(Object.values(det.confidences).every((v) => v === 0)).toBe(true);
    for (let fr = 2; fr < 60; fr += 1) {
      det = D.detectStep(det, D.renderFrame({ failure: "none", noise: 0.03 }, fr));
      for (const v of Object.values(det.confidences)) expect(v >= 0 && v <= 1).toBe(true);
    }
    expect(D.normalizeScenario({ failure: "fire", failAt: -3, noise: 9, seed: "x" })).toEqual({ failure: "none", failAt: 6, noise: D.NOISE_MAX, seed: 1 });
    expect(D.normalizeScenario({ failAt: 99 }).failAt).toBe(D.FRAME.layers - 6);
    expect(D.createDetector({ threshold: 3 }).threshold).toBe(D.THRESHOLD.max);
  });
});

// ---------------- controller ----------------

test.describe("closed-loop control toy", () => {
  test("closed loop beats open loop under disturbances, in both modes", () => {
    for (const mode of C.MODE_IDS) {
      const r = C.simulate({ mode });
      expect(r.rmsClosed, mode).toBeLessThan(r.rmsOpen / 5);
      expect(r.maxClosed, mode).toBeLessThan(r.maxOpen);
      expect(r.t).toHaveLength(r.open.length);
    }
  });

  test("zero gains make closed loop identical to open loop", () => {
    for (const mode of C.MODE_IDS) {
      const r = C.simulate({ mode, kp: 0, ki: 0 });
      expect(r.rmsClosed).toBeCloseTo(r.rmsOpen, 9);
      expect(r.closed).toEqual(r.open);
    }
  });

  test("without disturbances or noise nothing moves; results repeat", () => {
    const quiet = C.simulate({ mode: "temperature", disturbances: { fan: false, speedup: false }, noise: false });
    expect(quiet.rmsOpen).toBeCloseTo(0, 9);
    expect(quiet.rmsClosed).toBeCloseTo(0, 9);
    expect(C.simulate({ mode: "flow" })).toEqual(C.simulate({ mode: "flow" }));
    expect(C.nominalCommand("temperature")).toBeCloseTo((0.08 * 185) / 40, 10);
  });

  test("parameters are validated", () => {
    expect(C.normalizeParams({ mode: "pressure", kp: 99, ki: -1 })).toMatchObject({ mode: "temperature", kp: C.MODES.temperature.kp.max, ki: 0 });
    expect(C.normalizeParams({ mode: "flow" }).disturbances).toEqual({ diameter: true, clog: true });
    expect(C.disturbanceAt("flow", { clog: true, diameter: false }, 25)).toEqual({ area: 1, clog: 0.8 });
    expect(C.disturbanceAt("temperature", { fan: true, speedup: true }, 10)).toEqual({ fan: 0, speedup: 0 });
  });
});

// ---------------- optimiser ----------------

test.describe("slicer-settings optimiser toy", () => {
  test("the toy model moves the right way", () => {
    const base = O.evaluate({});
    expect(O.evaluate({ speed: 100 }).time).toBeLessThan(base.time);
    expect(O.evaluate({ layerHeight: 0.32 }).time).toBeLessThan(base.time);
    expect(O.evaluate({ layerHeight: 0.32 }).quality).toBeLessThan(base.quality);
    expect(O.evaluate({ infill: 60 }).strength).toBeGreaterThan(base.strength);
    expect(O.evaluate({ speed: 200, layerHeight: 0.32, temperature: 190 }).penalties.underExtrusion).toBeGreaterThan(0);
    expect(base.quality).toBeGreaterThan(0);
    expect(base.quality).toBeLessThanOrEqual(100);
  });

  test("both searches find a feasible setting faster than the default", () => {
    const start = O.normalize({});
    for (const method of O.METHODS) {
      const r = O.search({ method, start, constraints: {}, seed: 1 });
      expect(r.trace).toHaveLength(O.BUDGET);
      expect(r.best, method).not.toBeNull();
      expect(O.feasible(r.best, r.constraints)).toBe(true);
      expect(r.best.time).toBeLessThan(O.evaluate(start).time);
      expect(O.search({ method, start, seed: 1 })).toEqual(O.search({ method, start, seed: 1 }));
    }
  });

  test("impossible requirements give no result instead of a wrong one", () => {
    const r = O.search({ method: "hill", start: O.normalize({ infill: 5, temperature: 190 }), constraints: { quality: 95, strength: 80 }, budget: 10 });
    expect(r.best).toBeNull();
    expect(O.normalize({ layerHeight: "x", speed: 999, temperature: 1, infill: 33 })).toEqual({ layerHeight: 0.2, speed: 200, temperature: 190, infill: 35 });
    expect(O.normalizeConstraints({ quality: 10, strength: 100 })).toEqual({ quality: 40, strength: 80 });
  });
});

// ---------------- text to 3D ----------------

test.describe("text-to-3D toy", () => {
  test("English and Swedish keywords and modifiers", () => {
    const a = X.parsePrompt("A tall twisted vase");
    expect(a).toMatchObject({ shape: "vase", twist: 90, hollow: true });
    expect(a.height).toBeCloseTo(96, 6);
    const b = X.parsePrompt("en hög vriden vas 15 cm");
    expect(b).toMatchObject({ shape: "vase", height: 150, twist: 90, sizeGiven: true }); // the size wins over "hög"
    expect(b.recognised).toEqual(["hög", "vriden", "vas", "15 cm"]);
    expect(b.ignored).toEqual([]);
    expect(X.parsePrompt("liten stjärna med 7 uddar")).toMatchObject({ shape: "star", points: 7 });
    expect(X.parsePrompt("gear with 99 teeth").points).toBe(24);
    expect(X.parsePrompt("box 2000 mm").height).toBe(400);
    expect(X.parsePrompt("solid cup").hollow).toBe(false);
    expect(X.parsePrompt("mug with handle").notes).toContain("handle");
    expect(X.parsePrompt("vase and sphere").notes).toContain("oneShape");
  });

  test("an explicit sphere size is its diameter, and the build-volume check sees it", () => {
    const big = X.parsePrompt("sphere 300 mm");
    expect(big).toMatchObject({ shape: "sphere", sizeGiven: true, height: 300, radius: 150 });
    const fits = (spec) => X.printability(spec).checks.find((c) => c.id === "fits").ok;
    expect(fits(big)).toBe(false);
    const small = X.parsePrompt("klot 3 cm");
    expect(small).toMatchObject({ shape: "sphere", height: 30, radius: 15 });
    expect(fits(small)).toBe(true);
    // Clamped sizes stay spherical, and without a size the default diameter is used.
    expect(X.parsePrompt("sphere 2000 mm")).toMatchObject({ height: 400, radius: 200 });
    const plain = X.parsePrompt("sphere");
    expect(plain.height).toBeCloseTo(plain.radius * 2, 9);
  });

  test("untrusted text is only tokenised, never interpreted", () => {
    const s = X.parsePrompt('<img src=x onerror="alert(1)"> dragon');
    expect(s.shape).toBeNull();
    expect(s.notes).toEqual(["noShape"]);
    expect(s.ignored).toEqual(["img", "src", "x", "onerror", "alert", "1", "dragon"]);
    expect(X.parsePrompt("v".repeat(500)).truncated).toBe(true);
    expect(X.tokenize(null)).toEqual([]);
    expect(X.printability(s)).toBeNull();
  });

  test("printability checks", () => {
    const ids = (r) => r.checks.filter((c) => !c.ok).map((c) => c.id);
    expect(ids(X.printability(X.parsePrompt("vase")))).toEqual([]);
    expect(ids(X.printability(X.parsePrompt("sphere")))).toEqual(["overhang", "base"]);
    expect(ids(X.printability(X.parsePrompt("tall tower")))).toEqual(["slender"]);
    expect(ids(X.printability(X.parsePrompt("big tower")))).toEqual(["fits"]);
    expect(ids(X.printability(X.parsePrompt("thin hollow box")))).toEqual(["wall"]);
    expect(ids(X.printability(X.parsePrompt("twisted star")))).toEqual(["overhang"]);
    expect(X.printability(X.parsePrompt("cone")).maxOverhang).toBeLessThanOrEqual(0);
    const spec = X.parsePrompt("box");
    expect(X.radiusAt(spec, 0.5, Math.PI / 4)).toBeCloseTo(spec.radius * Math.SQRT2, 6);
  });
});

// ---------------- self-driving lab ----------------

test.describe("self-driving lab toy", () => {
  test("the Gaussian-process model fits the data and is unsure far away", () => {
    const post = L.posterior([0.2, 0.5], [0.3, 0.6], [0.2, 0.5, 0.95]);
    expect(post.mean[0]).toBeCloseTo(0.3, 1);
    expect(post.mean[1]).toBeCloseTo(0.6, 1);
    expect(post.sd[0]).toBeLessThan(0.05);
    expect(post.sd[2]).toBeGreaterThan(0.3);
    expect(L.posterior([], [], [0.5]).sd[0]).toBeCloseTo(Math.sqrt(0.1), 10);
  });

  test("the loop runs propose → print → test → learn and stops at the cap", () => {
    const lab = L.createLab({ seed: 2 });
    expect(L.STAGES[lab.stage]).toBe("propose");
    L.advance(lab);
    expect(lab.pending.x).toBeGreaterThanOrEqual(0);
    L.advance(lab);
    L.advance(lab);
    expect(typeof lab.pending.y).toBe("number");
    L.advance(lab);
    expect(lab.experiments).toHaveLength(1);
    L.runExperiments(lab, 100);
    expect(lab.experiments).toHaveLength(L.MAX_EXPERIMENTS);
    expect(L.advance(lab).experiments).toHaveLength(L.MAX_EXPERIMENTS);
  });

  test("model-guided experiments beat random ones on average (40 seeded materials)", () => {
    const r = L.race(10, 40);
    expect(r.ai).toBeGreaterThan(r.random + 0.1);
    expect(r.ai).toBeLessThanOrEqual(1);
    const best = L.bestPossible(L.makeMaterial(5));
    expect(best).toBeGreaterThan(0.6);
  });
});

// ---------------- combinations and showcase ----------------

test.describe("combinations explorer data", () => {
  test("every pair of fields has a written scenario; keys are canonical", () => {
    const ids = CB.ITEM_IDS;
    for (let i = 0; i < ids.length; i += 1) for (let j = i + 1; j < ids.length; j += 1) expect(CB.SCENARIOS[CB.keyFor([ids[i], ids[j]])], `${ids[i]}+${ids[j]}`).toBeTruthy();
    for (const [key, s] of Object.entries(CB.SCENARIOS)) {
      expect(CB.keyFor(key.split("+")), key).toBe(key);
      expect([2, 3]).toContain(key.split("+").length);
      expect(CB.MATURITY_ORDER).toContain(s.maturity);
      for (const field of ["title", "possible", "example", "risks"]) checkPair(s[field], `${key}.${field}`);
      expect(typeof s.illustrative, key).toBe("boolean");
      if (s.speculative) expect(s.maturity, key).toBe("research");
      if (s.speculative) expect(s.illustrative, key).toBe(true);
    }
    expect(Object.keys(CB.SCENARIOS).length).toBeGreaterThanOrEqual(28 + 12);
  });

  test("scenario lookup: none, written and composed", () => {
    expect(CB.scenarioFor(["ai"]).kind).toBe("none");
    expect(CB.scenarioFor(["ai", "print", "robot", "space"]).kind).toBe("none");
    expect(CB.scenarioFor(["print", "ai"])).toMatchObject({ kind: "written", key: "ai+print" });
    expect(CB.scenarioFor(["robot", "print", "ai"])).toMatchObject({ kind: "written", key: "ai+print+robot" });
    const composed = CB.scenarioFor(["bio", "twin", "sensors"]);
    expect(composed.kind).toBe("composed");
    expect(composed.pairs.map((p) => p.key)).toEqual(["bio+sensors", "bio+twin", "sensors+twin"]);
    expect(composed.maturity).toBe("research");
    expect(composed.speculative).toBe(true);
    expect(CB.scenarioFor(["ai", "ai", "<x>"]).kind).toBe("none");
    expect(CB.idsForFields("AI + 3D Printing + Robotics")).toEqual(["ai", "print", "robot"]);
    expect(CB.idsForFields("AI + Sensors + Edge Computing")).toEqual(["ai", "sensors"]);
    expect(CB.idsForFields("AI + Mathematics + Physics")).toEqual(["ai"]);
  });
});

test.describe("showcase data", () => {
  test("cards cover every scale and use valid labels", () => {
    expect(SH.BUILDS.length).toBeGreaterThanOrEqual(12);
    for (const scale of SH.SCALES) expect(SH.BUILDS.some((b) => b.scale === scale), scale).toBe(true);
    for (const m of SH.MATURITY) expect(SH.BUILDS.some((b) => b.maturity === m), m).toBe(true);
    const ids = new Set();
    for (const b of SH.BUILDS) {
      expect(ids.has(b.id)).toBe(false);
      ids.add(b.id);
      expect(SH.SCALES).toContain(b.scale);
      expect(SH.MATURITY).toContain(b.maturity);
      for (const p of b.processes) expect(SH.PROCESS_NAMES[p], `${b.id} ${p}`).toBeTruthy();
      for (const x of b.benefits) expect(SH.BENEFITS).toContain(x);
      for (const field of ["title", "what", "why", "limits", "ai"]) checkPair(b[field], `${b.id}.${field}`);
    }
    for (const g of SH.GOALS) {
      expect(SH.PROCESS_NAMES[g.process]).toBeTruthy();
      for (const id of g.cards) expect(ids.has(id), `${g.id} → ${id}`).toBe(true);
    }
  });

  test("no company or product names and no weapons as build ideas", () => {
    const text = JSON.stringify([SH.BUILDS, SH.GOALS]);
    for (const name of ["GE ", "General Electric", "Rocket Lab", "Rutherford", "Formlabs", "Prusa", "Stratasys", "Redwire", "Techshot", "Made In Space", "Obico", "SpaceX", "Invisalign"]) expect(text, name).not.toContain(name);
    expect(text).not.toMatch(/weapon|vapen|firearm|gun\b|pistol/i);
  });

  test("filters", () => {
    expect(SH.filterBuilds({})).toHaveLength(SH.BUILDS.length);
    expect(SH.filterBuilds({ scale: "industry" }).every((b) => b.scale === "industry")).toBe(true);
    expect(SH.filterBuilds({ scale: "frontier", maturity: "research" }).length).toBeGreaterThan(0);
    expect(SH.filterBuilds({ scale: "industry", maturity: "hobby" })).toEqual([]);
    expect(SH.filterBuilds({ scale: "<b>", maturity: 7 })).toHaveLength(SH.BUILDS.length);
    expect(SH.goalById("metal").process).toBe("metal");
    expect(SH.goalById("nope")).toBeNull();
  });
});

// ---------------- i18n and content ----------------

test.describe("i18n and content", () => {
  test("every UI key exists in both languages with the same shape", () => {
    expect(LANGS).toEqual(["sv", "en"]);
    const compare = (a, b, path) => {
      expect(Object.keys(a).sort(), path).toEqual(Object.keys(b).sort());
      for (const key of Object.keys(a)) {
        const [x, y] = [a[key], b[key]];
        expect(typeof x, `${path}.${key}`).toBe(typeof y);
        if (typeof x === "function") {
          expect(x.length, `${path}.${key} arity`).toBe(y.length);
          for (const fn of [x, y]) expect(String(fn(...Array(fn.length).fill("1"))).length, `${path}.${key}`).toBeGreaterThan(0);
        } else if (typeof x === "object") compare(x, y, `${path}.${key}`);
        else {
          expect(x.trim().length, `${path}.${key} (sv)`).toBeGreaterThan(0);
          expect(y.trim().length, `${path}.${key} (en)`).toBeGreaterThan(0);
        }
      }
    };
    compare(UI.sv, UI.en, "UI");
  });

  test("every bilingual content pair is complete and markup-free", () => {
    let pairs = 0;
    walkPairs(CONTENT, "CONTENT", (pair, path) => {
      pairs += 1;
      checkPair(pair, path);
    });
    expect(pairs).toBeGreaterThan(100);
  });

  test("index.html keeps the CSP and has no inline styles or scripts", () => {
    expect(HTML).toContain(`content="default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'"`);
    expect(HTML).not.toMatch(/\sstyle=/i);
    expect(HTML).not.toMatch(/<style/i);
    expect(HTML).not.toMatch(/<script(?![^>]*\bsrc=)/i);
    expect(HTML).not.toMatch(/\son[a-z]+=/i);
    expect(HTML).toContain('<html lang="en">');
    expect(HTML).toContain('<link rel="icon" href="data:,">');
    expect(HTML).toContain('href="../../"');
  });

  test("every key used in index.html exists", () => {
    const keys = (attr) => [...HTML.matchAll(new RegExp(`${attr}="([^"]+)"`, "g"))].map((m) => m[1]);
    const lookup = (path) => path.split(".").reduce((n, k) => (n && typeof n === "object" ? n[k] : undefined), UI.en);
    expect(keys("data-i18n").length).toBeGreaterThan(80);
    for (const key of [...keys("data-i18n"), ...keys("data-i18n-label")]) {
      expect(typeof lookup(key), key).toBe("string");
      expect(typeof UI.sv[key.split(".")[0]], key).not.toBe("undefined");
    }
    for (const key of keys("data-text")) expect(CONTENT.TEXT[key], key).toBeTruthy();
    for (const key of keys("data-list")) expect(CONTENT.TEXT[key], key).toBeTruthy();
  });

  test("language choice: stored value, then browser language, then English", () => {
    expect(pickLang("sv", ["en-GB"])).toBe("sv");
    expect(pickLang("en", ["sv-SE"])).toBe("en");
    expect(pickLang("xx", ["sv-SE"])).toBe("sv");
    expect(pickLang(null, ["de-DE", "sv"])).toBe("sv");
    expect(pickLang("<img src=x>", ["de-DE"])).toBe("en");
    expect(pickLang(undefined, undefined)).toBe("en");
    expect(pickLang(undefined, [undefined, "EN-us"])).toBe("en");
  });

  test("sources are unique https links", () => {
    const ids = new Set();
    for (const s of CONTENT.SOURCES) {
      expect(ids.has(s.id), s.id).toBe(false);
      ids.add(s.id);
      expect(s.url, s.id).toMatch(/^https:\/\/[^\s"<>]+$/);
      expect(Object.keys(UI.en.sourceGroups)).toContain(s.group);
    }
    for (const group of Object.keys(UI.en.sourceGroups)) expect(CONTENT.SOURCES.some((s) => s.group === group), group).toBe(true);
  });
});
