// Node-only tests of the pure modules: the magma, the eruption, the ash and the map, the game, the
// comparison with real eruptions, the address and the storage with hostile input, the texts in both
// languages, the version tokens and a few static rules for the code itself.
import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { FAR_SHARE, FINE_SHARE, fallSpeed, makeHeaps, reach, thickness } from "../ash.js";
import { FRAME_CAP_MS, RUN, SPEEDS, STILL, advance, parseSpeed, progress, stepOnce } from "../clock.js";
import { CASES, checkAll, errorSummary } from "../compare.js";
import { CONTROLS, CONTROL_IDS, CHAMBER_DEPTH, STYLES, channelLength, cleanInput, cleanValue, defaults, erupt, foamPressure, heapRadius, jetSpeed, plumeFromFlow, stableRadius, throwHeight, vei, waterContact, windFactor } from "../eruption.js";
import { COOLING_ROWS } from "../figures.js";
import { distance, distances, duration, fill, fixed, percent, sig, span, thick, volume } from "../format.js";
import { TERMS, searchTerms } from "../glossary.js";
import { ASH_STEPS, LAHAR_IDS, WIND_IDS, ashStep, atPlaces, avalancheDrag, survey } from "../hazards.js";
import { CARDS } from "../history.js";
import { UI, UI_LANGS, pickUiLang } from "../i18n.js";
import { ATMOSPHERE, GRAVITY, KELVIN, MELT_DENSITY, bubbleShare, composition, logViscosity, molePercent, rockName, saturationPressure, solubility, usualTemperature } from "../magma.js";
import { HYPOTHESES, LEVELS, RESULTS, SIGNAL_IDS, WEEKS, forecast, judge, makeCase, posterior } from "../monitor.js";
import { MYTHS } from "../myths.js";
import { EDGES, OUTLINES } from "../outlines.js";
import { PRESETS, PRESET_IDS, presetOf, startInput } from "../presets.js";
import { makeRandom } from "../prng.js";
import { QUESTIONS } from "../quiz.js";
import { OUTPUTS, controlText, explain, readings, summary } from "../readout.js";
import { MAP_SOURCES, MODEL_SOURCES, SOURCES, SOURCE_IDS, VEI_SOURCES, isSafeUrl } from "../sources.js";
import { KEYS, NS, emptyProgress, formatFlag, formatProgress, parseFlag, parseProgress, score } from "../storage.js";
import { LAND, PLACES, RIVER_IDS, VOLCANO, downhill, groundHeight, lavaPaths, mudflow, mudflowSize } from "../terrain.js";
import { MAX_HASH, defaultState, formatHash, parseHash, plainTarget } from "../urlstate.js";
import { CLIMATE, ERUPTIONS, STEPS, cubeSide } from "../vei.js";
import { TYPES, VOLCANOES, nearest, project } from "../world.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, SITE), "utf8");
const fixtures = JSON.parse(read("tests/fixtures.json"));
const close = (value, expected, share, name = "") => expect(Math.abs(value / expected - 1), `${name} ${value} against ${expected}`).toBeLessThan(share);
/** Eruptions with random settings all over the ranges, the same ones every time. */
function* randomInputs(n, seed = 7) {
  const random = makeRandom(seed);
  for (let i = 0; i < n; i += 1) {
    yield cleanInput(Object.fromEntries(CONTROL_IDS.map((id) => {
      const { min, max, log } = CONTROLS[id];
      if (["water", "fissure"].includes(id) && random() < 0.5) return [id, 0];
      return [id, log ? min * (max / min) ** random() : min + (max - min) * random()];
    })));
  }
}
const numbersIn = (value, path = "") => (typeof value === "number" ? [[path, value]] : value && typeof value === "object" ? Object.entries(value).flatMap(([k, v]) => numbersIn(v, `${path}.${k}`)) : []);

test.describe("magma", () => {
  test("the viscosity formula gives the worked example of its authors: 10^3.67 Pa s", () => {
    // The sample of the calculator that goes with Giordano, Russell & Dingwell (2008), with 2 % water.
    const B = 7722.14;
    const C = 334.13;
    expect(-4.55 + B / (1273.15 - C)).toBeCloseTo(3.67, 2);
    const log = logViscosity(fixtures.tutorial, 2, 1000);
    expect(Math.abs(log - 3.67)).toBeLessThan(0.05);
  });
  test("the viscosity is that of the second implementation", () => {
    for (const s of fixtures.viscosity) expect(logViscosity(composition(s.rock), s.water, s.celsius)).toBeCloseTo(s.log, 9);
  });
  test("more silica is stickier; more water and more heat are runnier", () => {
    const at = (silica, water, celsius) => logViscosity(composition(silica), water, celsius);
    for (let s = 50; s < 72; s += 2) expect(at(s + 2, 1, 1000)).toBeGreaterThan(at(s, 1, 1000));
    for (const s of [50, 60, 70]) {
      for (let w = 0.5; w < 6; w += 0.5) expect(at(s, w + 0.5, 950)).toBeLessThan(at(s, w, 950));
      for (let c = 800; c < 1200; c += 50) expect(at(s, 2, c + 50)).toBeLessThanOrEqual(at(s, 2, c));
    }
    // Basalt is like thick oil or honey, dry rhyolite like solid tar: orders of magnitude from textbooks.
    expect(at(49.2, 0.1, 1200)).toBeGreaterThan(1);
    expect(at(49.2, 0.1, 1200)).toBeLessThan(3);
    expect(at(73, 0.1, 800)).toBeGreaterThan(9);
  });
  test("compositions and mole per cents add up to a hundred", () => {
    for (let s = 46; s <= 77; s += 1) {
      const sum = Object.values(composition(s)).reduce((a, b) => a + b, 0);
      expect(sum).toBeGreaterThan(97);
      expect(sum).toBeLessThan(101);
      expect(Object.values(molePercent(composition(s), 3)).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 9);
    }
    expect([48, 55, 65, 75].map(rockName)).toEqual(["basalt", "andesite", "dacite", "rhyolite"]);
  });
  test("solubility: 4.11·10⁻⁶ √p for rhyolite, more with depth, and the inverse goes back", () => {
    expect(solubility(75, 1e8)).toBeCloseTo(4.11, 6);
    expect(solubility(48, 1e8)).toBeCloseTo(100 * 6.8e-8 * 1e8 ** 0.7, 9);
    for (const s of [46, 55, 64, 77]) for (const w of [0.2, 1, 4, 7]) expect(solubility(s, saturationPressure(s, w))).toBeCloseTo(w, 6);
  });
  test("bubbles follow the gas law", () => {
    // 1 % steam at 1 atm and 1000 °C: 0.01·461.5·1273/101325 = 0.058 m³ in every kilogram.
    const gas = (0.01 * 461.5 * 1273.15) / ATMOSPHERE;
    expect(bubbleShare(0.01, ATMOSPHERE, 1273.15)).toBeCloseTo(gas / (gas + 0.99 / MELT_DENSITY), 12);
    expect(bubbleShare(0, 1e5, 1300)).toBe(0);
  });
});

test.describe("the parts of an eruption", () => {
  test("dimensions: each formula grows as its units say", () => {
    // Speed ∝ √(gas · T); throw = v²/2g; heap radius ∝ (ρg/η)^(1/8) Q^(3/8) t^(1/2) – metres in all.
    expect(jetSpeed(0.04, 1200) / jetSpeed(0.01, 1200)).toBeCloseTo(2, 12);
    expect(throwHeight(100)).toBeCloseTo(100 ** 2 / 2 / 9.81, 9);
    expect(heapRadius(80, 1e6, 1e5) / heapRadius(10, 1e6, 1e5)).toBeCloseTo(8 ** 0.375, 9);
    expect(heapRadius(10, 1e6, 4e5) / heapRadius(10, 1e6, 1e5)).toBeCloseTo(2, 9);
    expect(heapRadius(10, 256e6, 1e5) / heapRadius(10, 1e6, 1e5)).toBeCloseTo(0.5, 9);
    // In other units: with lengths in km and time in hours the same heap comes out.
    const [km, hour] = [1000, 3600];
    const rho_g = MELT_DENSITY * GRAVITY; // kg m⁻² s⁻²
    const si = heapRadius(10, 1e8, 1e6);
    const q = (10 / km ** 3) * hour; // km³/h
    const other = 0.894 * ((rho_g * km ** 2 * hour ** 2 * q ** 3) / (3 * 1e8 * km * hour)) ** 0.125 * Math.sqrt(1e6 / hour);
    expect(other * km).toBeCloseTo(si, 6);
  });
  test("plumes: the published relation H = 2.00 V^0.241, and stronger wind makes them lower", () => {
    expect(plumeFromFlow(1)).toBe(2);
    close(plumeFromFlow(1e5), 32.06, 0.001);
    expect(windFactor(1e6, 10)).toBeCloseTo(1, 9);
    for (const mass of [1e4, 1e6, 1e9]) for (let w = 0; w < 50; w += 10) expect(windFactor(mass, w + 10)).toBeLessThan(windFactor(mass, w));
    // Large eruptions are bent less than small ones.
    expect(windFactor(1e9, 40)).toBeGreaterThan(windFactor(1e5, 40));
  });
  test("a jet of 200 m radius needs about 2.4 % gas to stay up, as in Sparks & Wilson", () => {
    const radius = (gas) => stableRadius(gas, 1100, jetSpeed(gas, 1100));
    expect(radius(0.024)).toBeGreaterThan(170);
    expect(radius(0.024)).toBeLessThan(230);
    expect(radius(0.05)).toBeGreaterThan(radius(0.01));
  });
  test("froth bursts where three quarters of it are bubbles", () => {
    const p = foamPressure({ silica: 65, gas: 4.6, kelvin: 1200, kept: 1 });
    expect(bubbleShare((4.6 - solubility(65, p)) / 100, p, 1200)).toBeCloseTo(0.75, 6);
    expect(foamPressure({ silica: 65, gas: 0.1, kelvin: 1200, kept: 0 })).toBe(0);
  });
  test("a kilogram of magma boils away about 0.4 kg of water, and heat is not made", () => {
    const { most } = waterContact(1150, 1);
    expect(most).toBeGreaterThan(0.35);
    expect(most).toBeLessThan(0.5);
    for (const w of [0, 0.1, 0.3, 2]) expect(waterContact(1150, w).after).toBeGreaterThanOrEqual(100 - 1e-9);
    expect(waterContact(1150, 0).after).toBeCloseTo(1150, 6);
  });
  test("the VEI steps are at 10⁴, 10⁶ and then every tenfold", () => {
    const at = (km3) => vei(km3 * 1e9);
    expect([0, 9e3, 1e4, 9.9e5, 1e6, 1e7, 9.9e7, 1e8, 1e9, 1e10, 1e11, 1e12, 5e12].map(vei)).toEqual([0, 0, 1, 1, 2, 3, 3, 4, 5, 6, 7, 8, 8]);
    expect([at(1), at(10), at(100)]).toEqual([5, 6, 7]);
    expect(vei(NaN)).toBe(0);
    for (const s of STEPS) expect(vei(s.from), `step ${s.vei}`).toBe(s.vei);
  });
  test("lava: the Etna relation, and longer for a stronger flow", () => {
    close(channelLength(10), 3801, 0.001);
    expect(channelLength(0)).toBe(0);
    expect(heapRadius(1, 1e6, 0)).toBe(0);
  });
});

test.describe("whole eruptions", () => {
  test("the second implementation agrees on every number and every style", () => {
    const styles = new Set();
    for (const { input, out } of fixtures.eruptions) {
      const e = erupt(input);
      const name = JSON.stringify(input);
      styles.add(e.style);
      expect([e.style, e.collapse, e.vei], name).toEqual([out.style, out.collapse, out.vei]);
      const mine = { deep: e.viscosity.deep, degassed: e.viscosity.degassed, holds: e.holds, bubblesFrom: e.bubblesFrom, flow: e.flow, rise: e.rise, foamDepth: e.foamDepth, speed: e.speed.mid, plume: e.plume.mid, stability: e.stability, tephra: e.tephraVolume, steam: e.contact.most, ...(e.lava ? { lava: e.lava.mid } : {}) };
      for (const [key, value] of Object.entries(mine)) {
        if (out[key] === 0) expect(value, `${key} ${name}`).toBe(0);
        else close(value, out[key], 0.003, `${key} ${name}`);
      }
    }
    expect([...styles].sort()).toEqual([...STYLES].sort());
  });
  test("every preset gives the style it is named after, though the style is never told", () => {
    const expected = { hawaiian: "hawaiian", strombolian: "strombolian", vulcanian: "vulcanian", plinian: "plinian", phreatomagmatic: "phreatomagmatic", icelandic: "fissure" };
    expect(PRESET_IDS).toEqual(Object.keys(expected));
    for (const id of PRESET_IDS) {
      expect(erupt(PRESETS[id]).style, id).toBe(expected[id]);
      expect(presetOf(cleanInput(PRESETS[id]))).toBe(id);
    }
    expect(read("eruption.js")).not.toMatch(/preset/i);
    // Changing the physics under a preset changes the style.
    const plinian = PRESETS.plinian;
    expect(erupt({ ...plinian, supply: 50 }).style).toBe("dome");
    expect(erupt({ ...plinian, supply: 300 }).style).toBe("vulcanian");
    expect(erupt({ ...plinian, gas: 0.1 }).style).toBe("dome");
    expect(erupt({ ...plinian, water: 0.2 }).style).toBe("phreatomagmatic");
    expect(erupt({ ...PRESETS.hawaiian, water: 3 }).style).toBe("pillow");
    expect(erupt({ ...PRESETS.hawaiian, supply: 0.1 }).style).toBe("strombolian");
    expect(erupt({ ...PRESETS.hawaiian, gas: 0.1 }).style).toBe("effusive");
    expect(erupt({ ...PRESETS.hawaiian, vent: 2, fissure: 1000 }).style).toBe("fissure");
  });
  test("sticky magma goes from dome to explosions to a steady column as it rises faster", () => {
    const order = ["dome", "vulcanian", "subplinian", "plinian"];
    let last = 0;
    for (let supply = 0.5; supply < 60000; supply *= 1.5) {
      const now = order.indexOf(erupt({ ...PRESETS.plinian, supply }).style);
      expect(now, `${supply} m³/s`).toBeGreaterThanOrEqual(last);
      last = now;
    }
    expect(last).toBe(3);
  });
  test("never a broken number, and everything within its bounds, for 3,000 random settings", () => {
    const seen = new Set();
    for (const input of randomInputs(3000)) {
      const e = erupt(input);
      seen.add(e.style);
      for (const [path, value] of numbersIn(e)) if (!Number.isFinite(value) || value < -10) throw new Error(`${path} = ${value} for ${JSON.stringify(input)}`);
      const up = e.mass / MELT_DENSITY;
      // Plain checks: thousands of expect() calls are slow.
      const rules = {
        style: STYLES.includes(e.style),
        flow: e.flow <= input.supply * (1 + 1e-12),
        ash: e.ash >= 0 && e.ash <= 1,
        plume: e.plume.low <= e.plume.mid && e.plume.mid <= e.plume.high && e.plume.high <= 55.0001,
        froth: e.foamDepth <= CHAMBER_DEPTH,
        "mass is kept: what goes up plus what runs out is what came up": Math.abs(up + (e.lava?.rate ?? e.flow - up) - e.flow) <= e.flow * 1e-9,
      };
      for (const [rule, ok] of Object.entries(rules)) if (!ok) throw new Error(`${rule}: ${JSON.stringify(input)}`);
    }
    expect([...seen].sort()).toEqual([...STYLES].sort());
  });
  test("odd input is cleaned", () => {
    expect(cleanInput(null)).toEqual(defaults());
    expect(cleanInput({ silica: NaN, gas: "4", wind: 900, vent: -3 })).toEqual({ ...defaults(), wind: 50, vent: 1 });
    expect(cleanValue("nope", 1)).toBeNull();
    expect(cleanValue("supply", 12345.6)).toBe(12300);
    expect(startInput()).toEqual(cleanInput(PRESETS.plinian));
  });
});

test.describe("against real eruptions", () => {
  test("fourteen eruptions, with the errors that the page and its texts state", () => {
    const checks = checkAll();
    expect(checks.length).toBe(14);
    const plume = errorSummary("plume", checks);
    expect(plume.n).toBe(11);
    expect(plume.mean).toBeLessThan(0.15);
    expect(plume.worst).toBeLessThan(0.35);
    expect(errorSummary("bulk", checks).worst).toBeLessThan(0.45);
    expect(errorSummary("lava", checks).worst).toBeLessThan(0.45);
    expect(errorSummary("fountain", checks).worst).toBeLessThan(0.25);
    const scale = checks.filter((c) => c.vei);
    expect(scale.length).toBe(10);
    expect(scale.filter((c) => c.vei.model === c.vei.seen).length).toBe(9);
    for (const c of scale) expect(Math.abs(c.vei.model - c.vei.seen), c.id).toBeLessThanOrEqual(1);
    // "St. Helens gets one VEI step too low" (checkNotes)
    expect(scale.find((c) => c.vei.model !== c.vei.seen).id).toBe("sthelens");
  });
  test("the error is counted against the middle of the observed range", () => {
    const c = checkAll().find((one) => one.id === "pinatubo");
    expect(c.results.plume.error).toBeCloseTo(erupt(CASES[1].input).plume.mid / 35.5 - 1, 12);
  });
  test("each came out as the kind of eruption it was", () => {
    const style = Object.fromEntries(checkAll().map((c) => [c.id, c.style]));
    for (const id of ["tambora", "pinatubo", "santamaria", "novarupta", "vesuvius", "sthelens"]) expect(style[id], id).toBe("plinian");
    expect(style).toMatchObject({ cordoncaulle: "subplinian", hekla: "subplinian", grimsvotn: "phreatomagmatic", eyjafjallajokull: "phreatomagmatic", soufrierehills: "vulcanian", kilaueaiki: "hawaiian", holuhraun: "fissure" });
  });
  test("every input is within the controls and has a source and a name", () => {
    for (const c of CASES) {
      expect(cleanInput(c.input), c.id).toEqual({ ...c.input, supply: cleanValue("supply", c.input.supply) });
      for (const id of c.src) expect(SOURCE_IDS).toContain(id);
      for (const lang of UI_LANGS) expect(UI[lang].names[c.id]).toBeTruthy();
    }
  });
});

test.describe("ash", () => {
  test("fall speeds balance weight and drag, as in the second implementation", () => {
    for (const f of fixtures.falls) close(fallSpeed(f.mm / 1000, f.density), f.v, 1e-6);
    expect(fallSpeed(0.032, 700)).toBeGreaterThan(fallSpeed(0.002, 1200));
  });
  test("thicknesses are those of the second implementation", () => {
    for (const a of fixtures.ash) close(thickness(makeHeaps(a), a.x, a.y), a.mm, 1e-6);
  });
  test("mass is kept: all the ash is found on the ground, except the finest", () => {
    const [mass, style] = [6.5e11, "plinian"];
    const heaps = makeHeaps({ mass, height: 17.5, wind: 10, style });
    let sum = 0; // kg
    for (let x = -300; x < 2200; x += 5) for (let y = -400; y < 400; y += 5) sum += thickness(heaps, x, y) * 25e6;
    close(sum, mass * (1 - FINE_SHARE[style] * FAR_SHARE), 0.02);
  });
  test("St. Helens: the two thicknesses that the page tells of", () => {
    const e = erupt(CASES.find((c) => c.id === "sthelens").input);
    const heaps = makeHeaps({ mass: e.ash * e.magmaVolume * MELT_DENSITY, height: e.plume.mid, wind: 10, style: e.style });
    close(thickness(heaps, 325, 0), 20, 0.03);
    close(thickness(heaps, 135, 0), 18, 0.03);
    for (const lang of UI_LANGS) expect(UI[lang].mapNotes).toMatch(/20 mm.*325 km.*50–70 mm.*18 mm.*135 km.*12–18 mm/);
  });
  test("wind carries the ash away: further downwind, less upwind, and thinner with distance", () => {
    const heaps = (wind) => makeHeaps({ mass: 1e11, height: 15, wind, style: "plinian" });
    expect(thickness(heaps(30), 400, 0)).toBeGreaterThan(10 * thickness(heaps(3), 400, 0));
    expect(reach(heaps(20), 10)).toBeGreaterThan(reach(heaps(20), 100));
    expect(thickness(heaps(20), -20, 0)).toBeLessThan(thickness(heaps(20), 20, 0));
    expect(thickness(heaps(0), 20, 0)).toBeCloseTo(thickness(heaps(0), 0, 20), 9);
    expect(makeHeaps({ mass: 0, height: 5, wind: 5, style: "dome" })).toEqual([]);
  });
});

test.describe("the landscape", () => {
  test("the volcano is the top, water runs down from it and reaches the edge or the sea", () => {
    const top = groundHeight(VOLCANO.x, VOLCANO.y);
    for (let x = LAND.x0; x < LAND.x0 + LAND.width; x += 3) for (let y = LAND.y0; y < LAND.y0 + LAND.height; y += 3) expect(groundHeight(x, y)).toBeLessThanOrEqual(top + 400);
    for (const [x, y] of [[-4, -1], [-7, -4], [-3, -4]]) {
      const { path } = downhill(x, y, 60);
      expect(path.length).toBeGreaterThan(4);
      expect(groundHeight(...path.at(-1))).toBeLessThan(groundHeight(x, y));
    }
  });
  test("lava follows the ground downhill and is as long as it should be", () => {
    for (const km of [1, 5, 12]) {
      const paths = lavaPaths(km, 0);
      expect(paths.length).toBeGreaterThan(0);
      for (const { path } of paths) {
        const length = path.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0);
        expect(length).toBeLessThanOrEqual(km + 0.5);
        expect(groundHeight(...path.at(-1))).toBeLessThan(groundHeight(...path[0]));
      }
    }
    expect(Math.max(...lavaPaths(12, 0).map(({ path }) => Math.hypot(path.at(-1)[0] - VOLCANO.x, path.at(-1)[1] - VOLCANO.y)))).toBeGreaterThan(5);
  });
  test("mudflows: the published relation A = 0.05 V^⅔, B = 200 V^⅔, and larger ones go further", () => {
    expect(mudflowSize(1e6)).toEqual({ section: expect.closeTo(500, 6), area: expect.closeTo(2e6, 3) });
    for (const id of RIVER_IDS) {
      const lengths = [1e5, 1e6, 1e7].map((v) => mudflow(id, v).length);
      expect(lengths[0]).toBeLessThan(lengths[1]);
      expect(lengths[1]).toBeLessThanOrEqual(lengths[2]);
    }
    const flow = mudflow("south", 1e6);
    const area = flow.reaches.slice(1).reduce((s, r, i) => s + r.width * Math.hypot(r.x - flow.reaches[i].x, r.y - flow.reaches[i].y), 0);
    close(area, 2, 0.15);
  });
  test("hot avalanches come from collapsing columns, domes and explosions, and not from runny lava", () => {
    expect(survey(erupt(PRESETS.hawaiian)).avalanche).toBeNull();
    expect(survey(erupt(PRESETS.icelandic)).avalanche).toBeNull();
    const small = survey(erupt(PRESETS.vulcanian)).avalanche;
    const large = survey(erupt({ ...PRESETS.plinian, vent: 600, supply: 900000, gas: 3 })).avalanche;
    expect(Math.max(...large.reach)).toBeGreaterThan(Math.max(...small.reach));
    expect(avalancheDrag(1e6)).toBeGreaterThan(avalancheDrag(1e9));
  });
  test("lava from a long crack reaches the towns in its valleys, and not the others", () => {
    const hit = atPlaces(survey(erupt({ ...PRESETS.icelandic, fissure: 10000, supply: 2000 }))).filter((p) => p.lava).map((p) => p.id);
    expect(hit).toEqual(expect.arrayContaining(["askby", "norrdal"]));
    expect(hit).not.toContain("granhed");
    expect(hit).not.toContain("hamnudd");
    expect(atPlaces(survey(erupt(PRESETS.plinian))).some((p) => p.lava)).toBe(false);
  });
  test("the wind decides who gets the ash", () => {
    const e = erupt(PRESETS.plinian);
    const ash = (wind) => Object.fromEntries(atPlaces(survey(e, { wind, lahar: "none" })).map((p) => [p.id, p.ash]));
    expect(ash("e").askby).toBeGreaterThan(100);
    // Every direction of the compass; on the map north is up and y grows to the south.
    const compass = { n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0], nw: [-1, -1] };
    for (const [wind, [dx, dy]] of Object.entries(compass)) {
      const at = survey(e, { wind, lahar: "none" }).ashAt;
      const near = Object.values(compass).map(([x, y]) => at(VOLCANO.x + (15 * x) / Math.hypot(x, y), VOLCANO.y + (15 * y) / Math.hypot(x, y)));
      expect(at(VOLCANO.x + (15 * dx) / Math.hypot(dx, dy), VOLCANO.y + (15 * dy) / Math.hypot(dx, dy)), wind).toBe(Math.max(...near));
    }
    expect(ash("w").askby).toBeLessThan(ash("e").askby / 5);
    expect(ash("w").vastersjo).toBeGreaterThan(ash("e").vastersjo * 5);
    for (const wind of WIND_IDS) for (const lahar of LAHAR_IDS) for (const p of atPlaces(survey(e, { wind, lahar }))) expect(Number.isFinite(p.ash)).toBe(true);
  });
  test("the steps of what ash does", () => {
    expect([0, 0.05, 0.1, 0.99, 1, 10, 99, 100, 300, 5000].map(ashStep)).toEqual([0, 0, 1, 1, 2, 3, 3, 4, 5, 5]);
    for (const lang of UI_LANGS) expect(UI[lang].ashSteps.length).toBe(ASH_STEPS.length);
  });
});

test.describe("the game", () => {
  test("the prior shares add up, and 47 % of restless volcanoes erupt", () => {
    const sum = (kind) => HYPOTHESES.filter((x) => x.kind === kind).reduce((s, x) => s + x.prior, 0);
    expect(sum("quiet") + sum("fades") + sum("eruption")).toBeCloseTo(1, 12);
    expect(sum("eruption") / (sum("fades") + sum("eruption"))).toBeCloseTo(0.47, 12);
  });
  test("the probabilities are those of the second implementation, and add up", () => {
    for (const f of fixtures.forecasts) {
      const p = forecast(f.readings);
      [p.next, p.soon, p.ever].forEach((value, i) => expect(value).toBeCloseTo(f.p[i], 9));
      expect(posterior(f.readings).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
      expect(p.next).toBeLessThanOrEqual(p.soon + 1e-12);
      expect(p.soon).toBeLessThanOrEqual(p.ever + 1e-12);
    }
  });
  test("a case is the same for the same seed, and ends when the volcano erupts", () => {
    expect(makeCase(5)).toEqual(makeCase(5));
    for (let seed = 1; seed < 200; seed += 1) {
      const c = makeCase(seed);
      expect(c.readings.length).toBe(c.truth.kind === "eruption" ? c.truth.week - 1 : WEEKS);
      expect(c.readings.every((r) => SIGNAL_IDS.every((id) => Number.isFinite(r[id]) && r[id] > 0))).toBe(true);
    }
  });
  test("the forecasts hold: of all that say 30 %, about 30 % erupt; misses and false alarms both happen", () => {
    const bins = Array.from({ length: 5 }, () => ({ n: 0, said: 0, came: 0 }));
    const results = {};
    for (let seed = 1; seed <= 2500; seed += 1) {
      const c = makeCase(seed);
      const levels = [];
      for (let week = 1; week <= c.readings.length; week += 1) {
        const p = forecast(c.readings.slice(0, week));
        const bin = bins[Math.min(4, Math.floor(p.soon * 5))];
        bin.n += 1;
        bin.said += p.soon;
        bin.came += c.truth.kind === "eruption" && c.truth.week <= week + 4;
        levels.push(p.next > 0.35 ? 3 : p.next > 0.12 ? 2 : 0);
      }
      const { result } = judge(c, levels);
      results[result] = (results[result] ?? 0) + 1;
    }
    for (const b of bins) {
      expect(b.n).toBeGreaterThan(50);
      expect(Math.abs(b.said / b.n - b.came / b.n)).toBeLessThan(0.06);
    }
    // Even the best possible reader fails now and then.
    for (const id of RESULTS) expect(results[id] ?? 0, id).toBeGreaterThan(20);
  });
  test("how it is judged", () => {
    const erupts = { truth: { kind: "eruption", week: 5 } };
    const calm = { truth: { kind: "fades", week: 5 } };
    expect(judge(erupts, [0, 1, 2, 3])).toEqual({ result: "evacuated", red: 1 });
    expect(judge(erupts, [3, 3, 3, 2])).toEqual({ result: "warned", red: 3 });
    expect(judge(erupts, [3, 3, 0, 1]).result).toBe("missed");
    expect(judge(calm, [0, 3, 0])).toEqual({ result: "false", red: 1 });
    expect(judge(calm, [0, 2, 0]).result).toBe("calm");
    expect(LEVELS.length).toBe(4);
  });
});

test.describe("clock, address and storage", () => {
  test("time runs to the end and stops, at every speed and frame rate", () => {
    for (const speed of SPEEDS) {
      let t = 0;
      let frames = 0;
      while (t < RUN && frames < 1e5) {
        t = advance(t, 16, speed);
        frames += 1;
      }
      expect(t).toBe(RUN);
      expect(Math.abs((frames * 0.016 * speed) / RUN - 1)).toBeLessThan(0.01);
    }
    expect(advance(3, 60000, 1)).toBeCloseTo(3 + FRAME_CAP_MS / 1000, 12);
    for (const bad of [NaN, -5, Infinity, "9", null]) expect(advance(3, bad, 1)).toBe(3);
    expect(() => advance(0, 16, 3)).toThrow(RangeError);
    expect(stepOnce(RUN)).toBe(RUN);
    expect(progress(STILL)).toBe(0.25);
    expect(["0.25", "1", "3", "", null, 1].map(parseSpeed)).toEqual([0.25, 1, null, null, null, null]);
  });
  test("every state is written and read back", () => {
    let i = 0;
    for (const input of [...Object.values(PRESETS).map(cleanInput), ...CASES.map((c) => cleanInput(c.input)), ...randomInputs(200, 3)]) {
      const map = { wind: WIND_IDS[i % WIND_IDS.length], lahar: LAHAR_IDS[i % LAHAR_IDS.length] };
      i += 1;
      const hash = formatHash({ input, map });
      expect(hash.length).toBeLessThanOrEqual(MAX_HASH);
      const back = parseHash(hash);
      expect(back.invalid, hash).toEqual([]);
      expect(back.state ?? defaultState(), hash).toEqual({ input, map });
    }
    expect(formatHash(defaultState())).toBe("");
    expect(formatHash({ ...defaultState(), input: PRESETS.hawaiian })).toBe("#p=hawaiian");
  });
  test("hostile addresses are refused part by part", () => {
    for (const [hash, invalid] of [
      ["#p=__proto__", ["p"]],
      ["#p=constructor&to=n", ["p"]],
      ["#e=1,2,3", ["e"]],
      ["#e=64,4.6,930,90,0,8000,0,10,99999", ["e"]],
      ["#e=64,4.6,930,90,0,1e9,0,10,9", ["e"]],
      ["#e=NaN,4.6,930,90,0,8000,0,10,9", ["e"]],
      ["#to=up&mud=large", ["to"]],
      ["#<script>=1&p=hawaiian", ["?script?"]],
      [`#p=${"x".repeat(300)}`, ["(too long)"]],
    ]) expect(parseHash(hash).invalid, hash).toEqual(invalid);
    expect(parseHash("#to=up&mud=large").state.map).toEqual({ wind: "e", lahar: "large" });
    expect(parseHash("#quiz")).toEqual({ state: null, invalid: [], plain: true });
    expect([plainTarget("#quiz"), plainTarget("#"), plainTarget("#a b"), plainTarget(null)]).toEqual(["quiz", null, null, null]);
  });
  test("progress is read back, and a broken shape is corrupt", () => {
    for (const key of Object.values(KEYS)) expect(key.startsWith(`${NS}.`)).toBe(true);
    const answers = { [QUESTIONS[0].id]: QUESTIONS[0].answer, [QUESTIONS[1].id]: (QUESTIONS[1].answer + 1) % 3 };
    const mine = { answers, tally: { ...emptyProgress().tally, missed: 2 } };
    expect(parseProgress(formatProgress(mine))).toEqual({ status: "ok", progress: mine });
    expect(score(answers)).toEqual({ answered: 2, correct: 1, total: 12 });
    expect(parseProgress(null).status).toBe("none");
    for (const bad of ["", "{", "[]", "null", '{"v":2,"answers":{},"tally":{}}', '{"v":1,"answers":[],"tally":{}}', "x".repeat(5000), 7]) expect(parseProgress(bad).status, String(bad).slice(0, 20)).toBe("corrupt");
    const odd = parseProgress('{"v":1,"answers":{"nope":1,"__proto__":2,"' + QUESTIONS[0].id + '":99},"tally":{"missed":-1,"false":1.5,"calm":3}}');
    expect(odd).toEqual({ status: "ok", progress: { answers: {}, tally: { ...emptyProgress().tally, calm: 3 } } });
    expect([parseFlag("1", false), parseFlag("0", true), parseFlag("x", true), formatFlag(true)]).toEqual([true, false, true, "1"]);
  });
});

test.describe("words and data", () => {
  const shape = (value) => (Array.isArray(value) ? value.map(shape) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)])) : [typeof value, (String(value).match(/\{\w+\}/g) ?? []).sort()]);
  const strings = (value) => (typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(strings) : []);

  test("both languages have the same keys and the same places to fill in, and no text is left in English", () => {
    expect(shape(UI.sv)).toEqual(shape(UI.en));
    for (const lang of UI_LANGS) expect(strings(UI[lang]).filter((s) => /undefined|TODO|\s{2,}/.test(s))).toEqual([]);
    for (const key of Object.keys(UI.en)) if (typeof UI.en[key] === "string" && UI.en[key].length > 25) expect(UI.sv[key], key).not.toBe(UI.en[key]);
  });
  test("readings, reasons and summaries never show a broken number, in any style and language", () => {
    const used = new Set();
    for (const input of [...Object.values(PRESETS), ...fixtures.eruptions.map((f) => f.input), ...randomInputs(300, 11)]) {
      const e = erupt(input);
      used.add(e.style);
      for (const lang of UI_LANGS) {
        const t = UI[lang];
        const texts = [...[0, 0.001, 0.3, 1].flatMap((sofar) => readings(e, sofar, lang, t).map(([, text]) => text)), summary(e, 0.5, lang, t), explain(e, lang, t).why, ...CONTROL_IDS.map((id) => controlText(id, e.input[id], lang, t))];
        for (const text of texts) if (/NaN|Infinity|undefined|\{|\}/.test(text) || !text) throw new Error(`${text} for ${JSON.stringify(input)}`);
      }
    }
    expect(used.size).toBe(STYLES.length);
    expect(readings(erupt(PRESETS.plinian), 0.5, "en", UI.en).map(([key]) => key)).toEqual([...OUTPUTS]);
  });
  test("the reason names the numbers that decided", () => {
    const e = erupt(PRESETS.vulcanian);
    expect(explain(e, "en", UI.en).why).toContain(sig(e.rise, "en", 2));
    expect(explain(erupt({ ...PRESETS.plinian, supply: 1e6, vent: 20 }), "en", UI.en).why).toContain("lets through only");
    const usual = (temperature) => Object.fromEntries(readings(erupt({ ...PRESETS.plinian, temperature }), 1, "en", UI.en)).usual;
    expect([usual(1200), usual(930)].map((s) => s.replace(/\s/g, " "))).toEqual(["780–1,060 °C, not 1,200", "780–1,060 °C"]);
    for (const id of PRESET_IDS) {
      const { low, high } = usualTemperature(PRESETS[id].silica);
      expect(PRESETS[id].temperature >= low && PRESETS[id].temperature <= high, id).toBe(true);
    }
  });
  test("numbers as text", () => {
    expect([sig(8000, "en", 3), sig(8000, "sv", 3)].map((s) => s.replace(/\s/g, " "))).toEqual(["8,000", "8 000"]);
    expect([fixed(-0.001, "en", 1), fixed(4.6, "sv", 2), percent(0.142, "en")].map((s) => s.replace(/\s/g, " "))).toEqual(["0.0", "4,60", "14 %"]);
    expect([distance(590, "en"), distance(17500, "sv"), distances(300, 2600, "en"), span("3", "3", "km"), thick(1500, "en"), thick(0.26, "sv"), volume(6.5e8, "en"), volume(5e7, "sv"), duration(32400, "en")].map((s) => s.replace(/\s/g, " "))).toEqual(["590 m", "18 km", "300 m – 2.6 km", "3 km", "1.5 m", "0,3 mm", "0.65 km³", "50 miljoner m³", "9.0 h"]);
    expect([sig(NaN, "en"), fixed(Infinity, "en"), distance(NaN, "sv"), volume(NaN, "sv"), thick(Infinity, "sv"), duration(NaN, "en")]).toEqual(Array(6).fill("–"));
    expect(fill("{a} {b}", { a: 1 })).toBe("1 {b}");
  });
  test("the VEI data: cubes from volumes, and sulphur that does not follow the scale", () => {
    expect(cubeSide(8)).toBeCloseTo(2, 12);
    for (const e of ERUPTIONS) expect(e.km3 >= e.low && e.km3 <= e.high, e.id).toBe(true);
    const get = (id) => CLIMATE.find((c) => c.id === id);
    expect(get("elchichon").vei).toBe(get("sthelens").vei);
    expect(get("elchichon").sulphur[0] / get("sthelens").sulphur[1]).toBeGreaterThan(4);
    expect(COOLING_ROWS.map((c) => c.id)).toEqual(["sthelens", "elchichon", "pinatubo", "krakatau", "tambora", "hunga"]);
    expect(UI.en.climateLabel).toContain("six eruptions");
    for (const c of CLIMATE) if (c.cooling) expect(c.cooling[0]).toBeLessThanOrEqual(c.cooling[1]);
  });
  test("history: at least fifteen cards, deaths as text with a source, both languages", () => {
    expect(CARDS.length).toBeGreaterThanOrEqual(15);
    for (const c of CARDS) {
      for (const text of [...c.place, ...c.deaths, c.en, c.sv]) expect(text, c.id).toMatch(/\S/);
      expect(c.src.length, c.id).toBeGreaterThan(0);
      expect(`${c.en} ${c.sv}`, c.id).not.toMatch(/!/);
    }
    for (const id of ["tambora", "krakatau", "pelee", "ruiz", "pinatubo", "vesuvius"]) expect(CARDS.map((c) => c.id)).toContain(id);
  });
  test("Iceland: dated, without a claim about how things are today, and the authorities are named", () => {
    for (const lang of UI_LANGS) {
      expect(UI[lang].icelandAsOf).toMatch(/2026/);
      expect(UI[lang].iceland.join(" ")).toContain("en.vedur.is");
      expect(UI[lang].safety.join(" ")).toContain("krisinformation.se");
    }
  });
  test("myths, quiz and glossary are complete", () => {
    expect(MYTHS.length).toBe(10);
    for (const m of MYTHS) expect(Object.keys(UI.en.verdicts)).toContain(m.verdict);
    expect(QUESTIONS.length).toBe(12);
    for (const q of QUESTIONS) {
      expect(q.en.options.length).toBe(q.sv.options.length);
      expect(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.en.options.length, q.id).toBe(true);
      expect(new Set(q.en.options).size).toBe(q.en.options.length);
    }
    expect(new Set(QUESTIONS.map((q) => q.answer)).size).toBeGreaterThan(1);
    expect(TERMS.length).toBeGreaterThanOrEqual(30);
    expect(searchTerms("honey", "en").map((x) => x.id)).toEqual(["viscosity"]);
    expect(searchTerms("zzzz", "sv")).toEqual([]);
    expect(searchTerms("", "sv").length).toBe(TERMS.length);
  });
  test("the world: 40 volcanoes on the map, seven types, found where they are drawn", () => {
    expect(VOLCANOES.length).toBe(40);
    expect(TYPES.length).toBe(7);
    expect(new Set(VOLCANOES.map((v) => v.id)).size).toBe(40);
    for (const v of VOLCANOES) {
      expect(TYPES).toContain(v.type);
      const [x, y] = project([v.lon, v.lat]);
      expect(x > 0 && x < 1 && y > 0 && y < 1, v.id).toBe(true);
      expect(nearest(x, y)?.id).toBeTruthy();
    }
    const etna = VOLCANOES.find((v) => v.id === "etna");
    expect([Math.round(etna.lat), Math.round(etna.lon)]).toEqual([38, 15]);
    expect(nearest(0.5, 0.99)).toBeNull();
    expect(OUTLINES.length).toBeGreaterThan(10);
    expect(EDGES.length).toBeGreaterThan(5);
    expect(PLACES.length).toBe(8);
  });
  test("sources: unique, https, marked with how they were checked, and every one is used", () => {
    expect(new Set(SOURCE_IDS).size).toBe(SOURCES.length);
    const sections = read("sections.js");
    const used = new Set([...MODEL_SOURCES, ...MAP_SOURCES, ...VEI_SOURCES, ...CASES.flatMap((c) => c.src), ...CARDS.flatMap((c) => c.src), ...MYTHS.flatMap((m) => m.src), ...QUESTIONS.map((q) => q.src), ...ERUPTIONS.map((e) => e.src), ...CLIMATE.map((c) => c.src), ...[...sections.matchAll(/refs\(\[([^\]]*)\], t\)/g)].flatMap((m) => [...m[1].matchAll(/"([a-z0-9]+)"/g)].map((x) => x[1]))]);
    for (const id of used) expect(SOURCE_IDS, id).toContain(id);
    for (const s of SOURCES) {
      if (s.url) expect(isSafeUrl(s.url), s.id).toBe(true);
      expect(Object.keys(UI.en.how)).toContain(s.how);
      expect(used.has(s.id), `${s.id} is used`).toBe(true);
    }
    for (const bad of ["javascript:alert(1)", "http://example.com", "https://a@example.com/", "x", null]) expect(isSafeUrl(bad)).toBe(false);
  });
  test("the language: a valid stored choice, then the browser, then English", () => {
    expect([pickUiLang("sv", ["en"]), pickUiLang("xx", ["fr", "sv-FI", "en"]), pickUiLang(null, []), pickUiLang({}, null)]).toEqual(["sv", "sv", "en", "en"]);
  });
});

test.describe("version tokens and static rules", () => {
  const scripts = assetFiles().filter((name) => name.endsWith(".js"));

  test("every own script and style URL carries the current token", () => {
    const token = computeToken();
    const all = references();
    expect(all.length).toBeGreaterThan(20);
    const stale = all.filter((ref) => ref.token !== token).map((ref) => `${ref.file} → ${ref.target} (${ref.token})`);
    expect(stale, "stale tokens: run node sites/volcano-lab/tests/version.mjs --write").toEqual([]);
  });
  test("every script is reachable from index.html", () => {
    const seen = new Set(["app.js"]);
    const queue = ["app.js"];
    const all = references();
    while (queue.length) {
      const file = queue.pop();
      for (const ref of all.filter((r) => r.file === file)) {
        const target = ref.target.replace("./", "");
        if (seen.has(target)) continue;
        seen.add(target);
        queue.push(target);
      }
    }
    expect([...seen].sort()).toEqual(scripts);
    expect(all.filter((r) => r.file === "index.html").map((r) => r.target).sort()).toEqual(["app.js", "style.css"]);
  });
  test("the model modules know nothing of the page, the clock on the wall or chance", () => {
    for (const name of ["magma.js", "eruption.js", "ash.js", "terrain.js", "hazards.js", "monitor.js", "compare.js", "vei.js"]) expect(read(name).match(/\bdocument\b|\bwindow\b|Math\.random|Date\.now|new Date/g) ?? [], name).toEqual([]);
  });
  test("no innerHTML, eval, network calls or inline styles in the page's code", () => {
    for (const name of scripts) expect(read(name).match(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|importScripts|\.cssText|setAttribute\(\s*["']style/g) ?? [], name).toEqual([]);
    const html = read("index.html");
    expect(html).toContain(`content="default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'"`);
    expect(html).not.toMatch(/\sstyle=|<style|\son\w+=|https?:\/\//);
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('href="../../"');
    expect(read("style.css")).not.toMatch(/url\(|@import|scroll-behavior/);
  });
  test("links to other sites lead to sites that exist", () => {
    for (const lang of UI_LANGS) for (const [href] of UI[lang].more) expect(existsSync(new URL(`${href}index.html`, SITE)), href).toBe(true);
    expect(UI.en.more.map((m) => m[0])).toEqual(expect.arrayContaining(["../plate-tectonics/", "../asteroid-impact/"]));
  });
  test("storage is only touched in app.js, inside try/catch", () => {
    for (const name of scripts.filter((n) => n !== "app.js")) expect(/[^.\w]localStorage\.|sessionStorage|document\.cookie/.test(read(name)), name).toBe(false);
    const app = read("app.js");
    expect(app.match(/localStorage/g)).toHaveLength(2);
    expect(/try \{\s*return window\.localStorage\.getItem\(key\);\s*\} catch/.test(app)).toBe(true);
    expect(/try \{\s*window\.localStorage\.setItem\(key, value\);\s*\} catch/.test(app)).toBe(true);
  });
  test("site.json describes the site", () => {
    const meta = JSON.parse(read("site.json"));
    expect(meta.title).toBe("Volcano Lab");
    expect(meta.status).toBe("done");
    expect(meta.tags).toEqual(["geology", "simulation", "science", "bilingual"]);
    expect(KELVIN).toBe(273.15);
  });
});
