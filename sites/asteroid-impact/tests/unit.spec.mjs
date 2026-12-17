// Unit tests of the pure modules (no browser): the impact model (Collins, Melosh & Marcus 2005),
// the effects at distances and the map zones, the sphere geometry and projections, number
// formatting, the URL hash, the map data checks, the animation timeline, the diagrams' geometry,
// the scenarios and places, and the Swedish/English text.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { ENTRY_SECONDS, FLASH_SECONDS, ejectaReach, frameAt, timeline } from "../anim.js";
import { craterProfiles, entryPath, niceBar } from "../diagrams.js";
import { COLLAPSE_PA, WINDOWS_PA, ZONES, effectsAt, outerRadius, severity, zoneRadii } from "../effects.js";
import * as F from "../format.js";
import { NORDIC_BOX, PROJECTIONS, antipode, destination, distance, geodesicCircle, inBox, inRings, normLon } from "../geo.js";
import { LANGS, UI, pickLang } from "../i18n.js";
import { MAX_POINTS, parseCounties, parseNordic, parseWorld, validRing } from "../mapdata.js";
import * as P from "../physics.js";
import { CITIES, PLACES, SWEDISH_CRATERS, WATERS, WORLD } from "../places.js";
import { SCENARIOS, scenarioById } from "../scenarios.js";
import { SOURCES } from "../sources.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";
import { KEYS, MAX_HASH, SPEC, formatHash, parseHash, parseValue } from "../urlstate.js";

const site = (name) => JSON.parse(readFileSync(new URL(`../${name}`, import.meta.url), "utf8"));
const NORDIC = site("nordic.json");
const WORLD_JSON = site("world.json");
const COUNTIES = site("sweden-counties.json");

/** Relative closeness: |a − b| ≤ tol·|b|. */
function near(actual, expected, tol, label = "") {
  expect(Number.isFinite(actual), `${label} is finite`).toBe(true);
  expect(Math.abs(actual - expected), `${label}: ${actual} vs ${expected}`).toBeLessThanOrEqual(Math.abs(expected) * tol);
}

/** Paths of numbers that are not finite (NaN or ±Infinity) anywhere in a value. */
function nonFinite(value, path = "", out = []) {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) out.push(`${path} = ${value}`);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => nonFinite(v, `${path}[${i}]`, out));
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) nonFinite(v, `${path}.${k}`, out);
  }
  return out;
}

/** Every number anywhere in a value is finite. */
const allFinite = (value, path = "") => expect(nonFinite(value, path)).toEqual([]);

const stony = (over = {}) => ({ diameter: 100, density: 3000, speed: 17, angle: 45, target: "crystalline", ...over });

// --- The model, formula by formula -------------------------------------------------------------

test.describe("physics: formulas against hand calculations", () => {
  test("energy (Eq. 1), mass of a sphere and the recurrence interval (Eq. 3)", () => {
    const m = P.mass(10, 3000); // π/6 · 3000 · 1000
    near(m, 1570796.3, 1e-6, "mass");
    near(P.kineticEnergy(m, 20000), 0.5 * 1570796.3 * 4e8, 1e-6, "energy");
    near(P.recurrenceYears(1), 109, 1e-12, "1 Mt");
    near(P.recurrenceYears(100), 109 * 100 ** 0.78, 1e-12, "100 Mt");
    near(P.recurrenceYears(100), 3958, 1e-3, "100 Mt by hand");
  });

  test("strength from density (Eq. 9) and intact deceleration (Eq. 8)", () => {
    near(P.strength(3000), 334800, 1e-4, "Y(3000)");
    near(P.strength(8000), 10 ** (2.107 + 0.0624 * Math.sqrt(8000)), 1e-12, "Y(8000)");
    // Eq. 8 at the ground: v0 · exp(−3 ρ0 C_D H / (4 ρi L0 sin θ)); 1 m iron, 90°: exponent −3·2·8000/(4·8000) = −1.5.
    near(P.intactSpeed(20000, 0, 1, 8000, 90), 20000 * Math.exp(-1.5), 1e-12, "intact speed");
  });

  test("breakup (Eqs. 11, 12), pancake spreading and airburst altitude (Eqs. 16–18), by hand", () => {
    // Chelyabinsk inputs. Hand calculation: Y = 10^(2.107 + 0.0624·√3300) = 4.92e5 Pa;
    // If = 4.07·2·8000·Y / (3300·19·19160²·sin 18.3°) = 0.0044; z* = 52.9 km; ρ(z*) = e^(−z*/H);
    // l = 19 sin θ √(3300 / (2 ρ(z*))); z_b = z* − 2H ln(1 + l/(2H) √48) = 31.3 km.
    const e = P.entry(19, 3300, 19160, 18.3);
    expect(e.kind).toBe("airburst");
    near(e.If, 0.00443, 0.01, "If");
    near(e.breakupAltitude, 52874, 0.002, "z*");
    near(e.burstAltitude, 31271, 0.002, "z_b");
    const Y = P.strength(3300);
    const If = (4.07 * 2 * 8000 * Y) / (3300 * 19 * 19160 ** 2 * Math.sin((18.3 * Math.PI) / 180));
    const zStar = -8000 * (Math.log(Y / 19160 ** 2) + 1.308 - 0.314 * If - 1.303 * Math.sqrt(1 - If));
    near(e.breakupAltitude, zStar, 1e-9, "z* formula");
    const l = 19 * Math.sin((18.3 * Math.PI) / 180) * Math.sqrt(3300 / (2 * Math.exp(-zStar / 8000)));
    near(e.burstAltitude, zStar - 16000 * Math.log(1 + (l / 16000) * Math.sqrt(48)), 1e-9, "z_b formula");
    expect(e.burstSpeed).toBeLessThan(e.speedAtBreakup);
  });

  test("the closed-form pancake integral equals a numerical integration of Eq. 17", () => {
    for (const [beta, k] of [[0.3, 2], [3, 0.5], [40, 0.01], [1e-4, 5]]) {
      // ∫ e^(2s) (1 + k² (e^s − 1)²) ds from 0 to S, times 2/... in units of L0² l: k · that · (2H/(2H))
      const S = Math.log1p(beta);
      const n = 2000;
      let sum = 0;
      for (let i = 0; i <= n; i += 1) {
        const s = (S * i) / n;
        const f = Math.exp(2 * s) * (1 + k * k * Math.expm1(s) ** 2);
        sum += (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * f;
      }
      const numeric = k * ((S / n) * sum) / 3;
      near(P.pancakeIntegral(beta, k), numeric, 1e-6, `β=${beta}, k=${k}`);
    }
  });

  test("an iron metre-sized body lands intact, a big strong-enough one breaks but reaches the ground", () => {
    const iron = P.entry(1, 8000, 11200, 45);
    expect(iron.kind).toBe("intact");
    expect(iron.If).toBeGreaterThanOrEqual(1);
    expect(iron.groundSpeed).toBeGreaterThan(0);
    const meteor = P.entry(40, 8000, 20000, 45);
    expect(meteor.kind).toBe("broken");
    expect(meteor.groundSpeed).toBeLessThan(meteor.speedAtBreakup);
    expect(meteor.dispersion).toBeGreaterThan(40);
  });

  test("transient and final craters (Eqs. 21–28)", () => {
    // 1.161 · 100^0.78 · 20000^0.44 · 9.81^−0.22 = 1991.3 m (equal densities, vertical).
    near(P.transientDiameter(100, 2500, 2500, 20000, 90), 1991.3, 1e-4, "D_tc");
    // The density ratio enters as a cube root and sin θ as a cube root.
    near(P.transientDiameter(100, 8 * 2500, 2500, 20000, 90), 2 * 1991.3, 1e-4, "ρ ratio 8");
    near(P.transientDiameter(100, 2500, 2500, 20000, 30), 1991.3 * Math.cbrt(0.5), 1e-4, "30°");
    near(P.transientDiameter(100, 2500, 1000, 20000, 90, 1.365), 1.365 * Math.cbrt(2.5) * 1991.3 / 1.161, 1e-4, "water");
    const simple = P.finalCrater(1000);
    expect(simple.kind).toBe("simple");
    near(simple.diameter, 1250, 1e-12, "simple D_fr");
    const rim = (0.07 * 1000 ** 4) / 1250 ** 3;
    const lens = (2.8 * 0.032 * 1250 ** 3 * (1000 / (2 * Math.SQRT2) + rim)) / ((1000 / (2 * Math.SQRT2)) * 1250 ** 2);
    near(simple.depth, 1000 / (2 * Math.SQRT2) + rim - lens, 1e-12, "simple depth");
    const complex = P.finalCrater(10000);
    expect(complex.kind).toBe("complex");
    near(complex.diameter, 13567, 1e-3, "complex D_fr by hand");
    near(complex.depth, 400 * 13.568 ** 0.3, 1e-3, "complex depth");
    expect(P.finalCrater(2559).kind).toBe("simple");
    expect(P.finalCrater(2561).kind).toBe("complex");
  });

  test("thermal radiation (Eqs. 32–39) by hand", () => {
    // 1 Mt at 10 km: R_f = 322.3 m, hidden height 7.85 m, visible share 0.969, Φ = 19,358 J/m².
    const E = 4.184e15;
    near(P.fireballRadius(E), 322.3, 1e-3, "R_f");
    const t = P.thermalExposure(E, 10e3);
    near(t.visibleFraction, 0.969, 1e-3, "f");
    near(t.exposure, 19358, 1e-3, "Φ");
    expect(P.thermalExposure(E, 2000e3).belowHorizon).toBe(true);
    // Thresholds scale as E^(1/6) (Eq. 39): at 64 Mt they are twice the 1 Mt values.
    near(P.thermalThreshold("burns3", 64 * E), 2 * 4.2e5, 1e-9, "burns at 64 Mt");
    near(P.thermalThreshold("clothing", E), 1e6, 1e-12, "clothing at 1 Mt");
    // The Impact: Earth! test case: 10^15 J at 10 km gives 4,536 J/m².
    near(P.thermalExposure(1e15, 10e3).exposure, 4536.12, 1e-4, "program test case");
  });

  test("earthquake (Eqs. 40, 41) and the Mercalli table", () => {
    near(P.seismicMagnitude(1e15), 4.18, 1e-3, "M(1e15 J)");
    near(P.effectiveMagnitude(7, 30e3), 7 - 0.714, 1e-9, "30 km");
    near(P.effectiveMagnitude(7, 100e3), 7 - 0.48 - 1.1644, 1e-9, "100 km");
    near(P.effectiveMagnitude(7, 1000e3), 7 - 1.66 * Math.log10(1000e3 / 6.371e6) - 6.399, 1e-9, "1000 km");
    // The three branches meet within 0.3 magnitudes at 60 and 700 km.
    expect(Math.abs(P.effectiveMagnitude(7, 59999) - P.effectiveMagnitude(7, 60000))).toBeLessThan(0.05);
    expect(Math.abs(P.effectiveMagnitude(7, 699999) - P.effectiveMagnitude(7, 700000))).toBeLessThan(0.3);
    expect(P.mercalli(6.29)).toEqual([7, 8]);
    expect(P.mercalli(5.36)).toEqual([6, 7]);
    expect(P.mercalli(9.5)).toEqual([10, 12]);
    expect(P.mercalli(1.9)).toBeNull();
  });

  test("ejecta (Eqs. 47–53) against the Impact: Earth! test case", () => {
    // 100 km, D_tc = 10 km, D_fr = 12.5 km: 0.0893 m thick, 144 s, 7.9 cm fragments.
    near(P.ejectaThickness(10000, 100e3), 0.0892857, 1e-6, "thickness");
    near(P.ejectaArrival(100e3), 144.17, 1e-3, "arrival"); // the program uses g = 9.8, here 9.81
    near(P.ejectaFragmentSize(12500, 100e3), 0.079427, 1e-4, "fragment size");
    near(P.ejectaThickness(1000, 1000), 1e12 / 112e9, 1e-12, "thickness by hand");
    // The time grows with distance all the way round the Earth (no jump beyond 90° of arc).
    let last = 0;
    for (let km = 10; km < 20000; km += 250) {
      const t = P.ejectaArrival(km * 1000);
      expect(t, `${km} km`).toBeGreaterThan(last);
      last = t;
    }
  });

  test("air blast (Eqs. 54–59) by hand", () => {
    // 1 kt at the crossover distance 290 m gives exactly p_x = 75 kPa.
    near(P.overpressure(4.184e12, 290), 75000, 1e-12, "crossover");
    // Distances scale with E^⅓: 1000 kt at 2900 m is the same pressure.
    near(P.overpressure(4.184e15, 2900), 75000, 1e-9, "cube-root scaling");
    // Airburst at a scaled height of 100 m, right below: p0 e^(−β r1) with p0 = 3.14e11 · 100^−2.6.
    near(P.overpressure(4.184e12, 1, 100), 3.14e11 * 100 ** -2.6 * Math.exp(-34.87 * 100 ** -1.73), 1e-9, "regular reflection");
    // Beyond r_m1 = 550·100/(1.2·450) = 101.85 m the Mach region uses Eq. 54 with r_x = 289 + 65.
    const r = 500;
    near(P.overpressure(4.184e12, r, 100), ((75000 * 354) / (4 * r)) * (1 + 3 * (354 / r) ** 1.3), 1e-9, "Mach region");
    near(P.windSpeed(1e5), 172.97, 1e-4, "wind at 1 bar");
    near(P.blastArrival(3300), 10, 1e-12, "arrival");
    near(P.blastArrival(3000, 4000), 5000 / 330, 1e-12, "slant arrival");
    expect(P.overpressure(0, 1000)).toBe(0);
  });

  test("Collins et al. (2005) Table 6: 1.75 km stony body, 20 km/s, 45°, crystalline target, at 200 km", () => {
    // Values printed in the paper's worked example. Our model reproduces them (the thermal
    // exposure, pressure and wind to 1 %, the crater to 0.5 %).
    const r = P.computeImpact({ diameter: 1750, density: 2700, speed: 20, angle: 45, target: "crystalline" });
    near(r.energy, 1.5e21, 0.02, "E");
    near(r.crater.diameter, 23.7e3, 0.005, "D_fr");
    near(r.fireball.radius, 23e3, 0.01, "R_f");
    near(r.magnitude, 8.3, 0.005, "M");
    const at = effectsAt(r, 200e3);
    near(at.thermal.exposure, 14.8e6, 0.01, "Φ");
    near(at.blast.overpressure, 0.8e5, 0.01, "p");
    near(at.blast.wind, 145, 0.01, "wind");
    near(at.ejecta.arrival, 206, 0.01, "T_e");
    near(P.ejectaFragmentSize(r.crater.diameter, 200e3), 0.024, 0.03, "fragments");
    // The paper lists 0.09 m of ejecta; Eq. 47 gives 0.081 m (the program's tables differ by ~10 %).
    near(at.ejecta.thickness, 0.09, 0.15, "ejecta thickness");
  });
});

// --- The model against real events ---------------------------------------------------------------

test.describe("physics: sanity checks against real events (scenario inputs)", () => {
  const run = (id) => P.computeImpact({ ...scenarioById(id).input });

  test("Meteor Crater: a crater about 1.2 km wide", () => {
    // Observed: about 1.2 km (Melosh & Collins 2005). Tolerance ±20 %: the impactor's size is only
    // known to tens of per cent (40–50 m), and D ∝ L^0.78, so ±20 % in L gives ±15 % in D.
    const r = run("meteor");
    expect(r.entry.kind).toBe("broken");
    near(r.crater.diameter, 1200, 0.2, "Meteor Crater");
    // The atmosphere slows it to roughly half its entry speed (paper: about 12 km/s at impact).
    expect(r.entry.groundSpeed).toBeGreaterThan(8000);
    expect(r.entry.groundSpeed).toBeLessThan(14000);
  });

  test("Chicxulub: a crater about 180 km wide", () => {
    // Observed: about 180–200 km. Tolerance ±15 % around 180 km covers that range and the input
    // uncertainty (size and speed known to about ±20 %).
    const r = run("chicxulub");
    expect(r.crater.kind).toBe("complex");
    near(r.crater.diameter, 180e3, 0.15, "Chicxulub");
    expect(r.water.seafloorCrater).toBe(true);
  });

  test("Chelyabinsk: an airburst at roughly 25–35 km", () => {
    // Observed peak brightness 29.7 ± 0.7 km (Popova et al. 2013); Rumpf et al. (2017) report
    // 33 km from this model. Accept 25–35 km.
    const r = run("chelyabinsk");
    expect(r.airburst).toBe(true);
    expect(r.entry.burstAltitude).toBeGreaterThan(25e3);
    expect(r.entry.burstAltitude).toBeLessThan(35e3);
    expect(r.crater).toBeNull();
    // Total energy about 0.5 Mt (500 ± 100 kt): the inputs reproduce it within 20 %.
    near(r.energyMt, 0.5, 0.2, "energy");
  });

  test("Tunguska: an airburst of several megatons at 3–12 km", () => {
    // Estimates: 3–5 Mt (Boslough & Crawford 2008) to 10–20 Mt at about 10 km (NASA 2018);
    // the flattened forest points to 5–10 km. Accept 3–20 Mt and 3–12 km.
    const r = run("tunguska");
    expect(r.airburst).toBe(true);
    expect(r.entry.burstAltitude).toBeGreaterThan(3e3);
    expect(r.entry.burstAltitude).toBeLessThan(12e3);
    const mt = r.blastEnergy / P.C.JPerMt;
    expect(mt).toBeGreaterThan(3);
    expect(mt).toBeLessThan(20);
  });

  test("Siljan and Lockne: craters near the reconstructed sizes", () => {
    // Siljan: 52 km today, 60–65 km reconstructed (Holm-Alwmark et al. 2017). Accept 45–75 km.
    const siljan = run("siljan");
    expect(siljan.crater.diameter).toBeGreaterThan(45e3);
    expect(siljan.crater.diameter).toBeLessThan(75e3);
    // Lockne: about 5 km transient basement crater in models, 7.5 km inner crater observed.
    const lockne = run("lockne");
    expect(lockne.water.seafloorCrater).toBe(true);
    near(lockne.crater.transient, 5000, 0.2, "Lockne transient");
    expect(lockne.crater.diameter).toBeGreaterThan(5e3);
    expect(lockne.crater.diameter).toBeLessThan(10e3);
  });

  test("2024 YR4 would burst in the air with a few megatons; Apophis would make a crater", () => {
    // Rivkin et al. (2025): 2–30 Mt for a YR4-sized impact, an airburst likely.
    const yr4 = run("yr4");
    expect(yr4.airburst).toBe(true);
    expect(yr4.energyMt).toBeGreaterThan(2);
    expect(yr4.energyMt).toBeLessThan(30);
    const apophis = run("apophis");
    expect(apophis.airburst).toBe(false);
    expect(apophis.crater.diameter).toBeGreaterThan(2e3);
    near(apophis.energyMt, 1170, 0.05, "Apophis energy");
  });
});

// --- Guarding the boundary -----------------------------------------------------------------------

test.describe("physics: invalid input and no NaN", () => {
  test("bad input throws a RangeError (fail closed)", () => {
    const bad = [
      null,
      42,
      "x",
      stony({ diameter: NaN }),
      stony({ diameter: -5 }),
      stony({ diameter: 0 }),
      stony({ diameter: 20001 }),
      stony({ diameter: Infinity }),
      stony({ diameter: "100" }),
      stony({ density: 100 }),
      stony({ speed: 5 }),
      stony({ speed: 73 }),
      stony({ angle: 0 }),
      stony({ angle: 91 }),
      stony({ target: "lava" }),
      stony({ target: "water" }),
      stony({ target: "water", waterDepth: 0 }),
      stony({ target: "water", waterDepth: NaN }),
      stony({ target: "water", waterDepth: 20000 }),
    ];
    for (const input of bad) expect(() => P.computeImpact(input), JSON.stringify(input)).toThrow(RangeError);
    expect(() => effectsAt(P.computeImpact(stony()), NaN)).toThrow(RangeError);
  });

  test("every output is finite across the whole input range, at every distance", () => {
    let seed = 12345;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const cases = [];
    const L = P.LIMITS;
    for (const d of [L.diameter.min, 3, 30, 300, 3000, L.diameter.max])
      for (const rho of [L.density.min, 3000, L.density.max])
        for (const v of [L.speed.min, 30, L.speed.max])
          for (const a of [L.angle.min, 45, L.angle.max]) cases.push({ diameter: d, density: rho, speed: v, angle: a, target: "crystalline" });
    for (let i = 0; i < 300; i += 1) {
      const target = P.TARGET_KINDS[i % 3];
      cases.push({
        diameter: L.diameter.min * (L.diameter.max / L.diameter.min) ** rand(),
        density: L.density.min + rand() * (L.density.max - L.density.min),
        speed: L.speed.min + rand() * (L.speed.max - L.speed.min),
        angle: L.angle.min + rand() * (L.angle.max - L.angle.min),
        target,
        waterDepth: target === "water" ? L.waterDepth.min * (L.waterDepth.max / L.waterDepth.min) ** rand() : undefined,
      });
    }
    const bad = [];
    for (const input of cases) {
      const label = JSON.stringify(input);
      const r = P.computeImpact(input);
      nonFinite(r, label, bad);
      const z = zoneRadii(r);
      nonFinite(z, `${label} zones`, bad);
      for (const key of ZONES) if (!(z[key] >= 0)) bad.push(`${label} zone ${key} = ${z[key]}`);
      for (const d of [0, 1, 500, 5e3, 50e3, 500e3, 5e6, P.MAX_DISTANCE, 1e9]) nonFinite(effectsAt(r, d), `${label} at ${d} m`, bad);
    }
    expect(cases.length).toBeGreaterThan(300);
    expect(bad).toEqual([]);
  });
});

// --- Effects and zones -------------------------------------------------------------------------------

test.describe("effects and zones", () => {
  test("outerRadius finds the outermost crossing even for a non-monotonic function", () => {
    const bumpy = (r) => (r < 100 ? 10 : r < 200 ? 1 : r < 300 ? 5 : 0.1);
    near(outerRadius(bumpy, 4, 1, 1000), 300, 0.01, "outer edge");
    expect(outerRadius(() => 0, 1, 1, 1000)).toBe(0);
    expect(outerRadius(() => 5, 1, 1, 1000)).toBe(1000);
  });

  test("zone radii match the thresholds they stand for", () => {
    const r = P.computeImpact(stony({ diameter: 300 }));
    const z = zoneRadii(r);
    near(P.overpressure(r.blastEnergy, z.windows, r.blastAltitude), WINDOWS_PA, 1e-6, "windows");
    near(P.overpressure(r.blastEnergy, z.collapse, r.blastAltitude), COLLAPSE_PA, 1e-6, "collapse");
    expect(z.windows).toBeGreaterThan(z.collapse);
    expect(z.crater).toBeCloseTo(r.crater.diameter / 2, 6);
    near(P.effectiveMagnitude(r.magnitude, z.shaking), 6, 1e-6, "shaking");
    if (r.fireball) near(P.thermalExposure(r.surfaceEnergy, z.burns).exposure, P.thermalThreshold("burns3", r.surfaceEnergy), 1e-6, "burns");
  });

  test("an airburst has only blast zones; a fast impact has a fireball", () => {
    const air = zoneRadii(P.computeImpact({ diameter: 60, density: 2700, speed: 20, angle: 45, target: "sedimentary" }));
    expect(air.crater).toBe(0);
    expect(air.fireball).toBe(0);
    expect(air.shaking).toBe(0);
    expect(air.windows).toBeGreaterThan(air.collapse);
    expect(air.collapse).toBeGreaterThan(0);
    // A burst as high as Chelyabinsk's (31 km for 0.2 Mt) stays below 6.9 kPa on the ground in the
    // 2005 airburst formula, although real windows broke: a known limit, stated on the page.
    const high = P.computeImpact({ diameter: 19, density: 3300, speed: 19.16, angle: 18.3, target: "sedimentary" });
    expect(zoneRadii(high).windows).toBe(0);
    expect(P.overpressure(high.blastEnergy, 0, high.blastAltitude)).toBeLessThan(200);
    const fast = P.computeImpact(stony({ diameter: 2000, speed: 30 }));
    expect(fast.fireball).not.toBeNull();
    const z = zoneRadii(fast);
    expect(z.fireball).toBeGreaterThan(z.crater);
    expect(z.burns).toBeGreaterThan(z.fireball);
  });

  test("effects at a distance: crater, fireball, horizon, arrival order and severity", () => {
    const r = P.computeImpact(stony({ diameter: 2000, speed: 30 }));
    expect(effectsAt(r, 100).insideCrater).toBe(true);
    expect(severity(effectsAt(r, 100))).toBe("crater");
    const far = effectsAt(r, 3000e3);
    expect(far.thermal.belowHorizon).toBe(true);
    expect(far.seismic.arrival).toBeLessThan(far.blast.arrival); // 5 km/s beats 330 m/s
    expect(far.ejecta.arrival).toBeLessThan(far.blast.arrival);
    const mid = effectsAt(r, 100e3);
    expect(mid.blast.damage).toContain("windows");
    expect(["fireball", "collapse", "burns"]).toContain(severity(mid));
    expect(severity(effectsAt(P.computeImpact(stony({ diameter: 1 })), 1e6))).toBe("none");
  });

  test("water impacts: a cavity, and no seafloor crater in deep water", () => {
    const deep = P.computeImpact(stony({ target: "water", waterDepth: 3682 }));
    expect(deep.crater).toBeNull();
    expect(deep.craterField).toBe(false);
    expect(deep.water.cavityDiameter).toBeGreaterThan(0);
    expect(deep.water.seafloorCrater).toBe(false);
    expect(zoneRadii(deep).crater).toBeCloseTo(deep.water.cavityDiameter / 2, 6);
    const shallow = P.computeImpact(stony({ diameter: 1000, target: "water", waterDepth: 54 }));
    expect(shallow.water.seafloorCrater).toBe(true);
    expect(shallow.water.seafloorSpeed).toBeLessThan(shallow.entry.groundSpeed);
  });
});

// --- Geometry ------------------------------------------------------------------------------------------

test.describe("geometry on the sphere", () => {
  test("distances: one degree on the equator, symmetry and the law of cosines", () => {
    near(distance([0, 0], [1, 0]), (2 * Math.PI * 6.371e6) / 360, 1e-9, "1°");
    const a = [18.1, 59.35];
    const b = [12.0, 57.75];
    near(distance(a, b), distance(b, a), 1e-12, "symmetric");
    const r = Math.PI / 180;
    const cosine = Math.acos(Math.sin(a[1] * r) * Math.sin(b[1] * r) + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.cos((a[0] - b[0]) * r)) * 6.371e6;
    near(distance(a, b), cosine, 1e-6, "law of cosines");
    near(distance([0, 0], antipode([0, 0])), Math.PI * 6.371e6, 1e-9, "antipode");
    expect(normLon(190)).toBe(-170);
    expect(normLon(-180)).toBe(180);
  });

  test("every point of a geodesic circle is at the radius, also near the pole and the antimeridian", () => {
    const cases = [
      [[18.1, 59.35], 50e3],
      [[18.1, 59.35], 2000e3],
      [[179.5, 0], 200e3],
      [[-179.9, 65], 800e3],
      [[10, 89], 300e3],
      [[0, -80], 1500e3],
      [[18, 60], 9000e3],
      [[18, 60], 15000e3],
    ];
    for (const [c, radius] of cases) {
      const circle = geodesicCircle(c, radius);
      const centre = circle.kind === "outside" ? antipode(c) : c;
      const rr = circle.kind === "outside" ? Math.PI * 6.371e6 - radius : radius;
      const pts = circle.pole ? circle.ring.slice(0, -3) : circle.ring;
      for (const [lon, lat] of pts) near(distance(centre, [normLon(lon), lat]), rr, 1e-6, `${c} r=${radius}`);
      // Unwrapped: neighbours on the circle never jump by more than 180° of longitude.
      for (let i = 1; i < pts.length; i += 1) expect(Math.abs(pts[i][0] - pts[i - 1][0])).toBeLessThan(180);
      expect(circle.ring[0]).toEqual(circle.ring[circle.ring.length - 1]);
    }
    expect(geodesicCircle([10, 89], 300e3).pole).toBe(1);
    expect(geodesicCircle([0, -80], 1500e3).pole).toBe(-1);
    expect(geodesicCircle([18, 60], 50e3).pole).toBe(0);
    expect(geodesicCircle([18, 60], 15000e3).kind).toBe("outside");
    expect(geodesicCircle([18, 60], 0).kind).toBe("none");
    expect(geodesicCircle([18, 60], 21000e3).kind).toBe("all");
    // Across the antimeridian the ring runs past 180° instead of jumping to −180°.
    const lons = geodesicCircle([179.5, 0], 200e3).ring.map((p) => p[0]);
    expect(Math.max(...lons)).toBeGreaterThan(180);
  });

  test("from exactly a pole every bearing leads down its own meridian, and the circle is a full cap", () => {
    const r = 1000e3;
    const deg = (r / 6.371e6) * (180 / Math.PI);
    for (const [lon, lat] of [[0, 90], [18.1, 90], [0, -90], [-170, -90]]) {
      for (const b of [0, 45, 90, 135, 180, 270]) {
        const [l2, p2] = destination([lon, lat], b, r);
        near(p2, lat > 0 ? 90 - deg : -90 + deg, 1e-9, `lat of ${lat} at ${b}°`);
        // North Pole: bearing 0 points down the meridian lon + 180°. South Pole: down lon.
        const expected = lat > 0 ? lon + 180 - b : lon + b;
        expect(Math.abs(normLon(l2 - expected)), `lon from ${lon},${lat} at ${b}°`).toBeLessThan(1e-9);
      }
      const circle = geodesicCircle([lon, lat], r);
      expect(circle.kind).toBe("inside");
      expect(circle.pole).toBe(lat > 0 ? 1 : -1);
      const pts = circle.ring.slice(0, -3);
      const lons = pts.map((q) => q[0]);
      near(Math.max(...lons) - Math.min(...lons), 360, 1e-9, `longitudes round ${lat}`);
      for (const [l, q] of pts) near(distance([lon, lat], [normLon(l), q]), r, 1e-9, `radius round ${lat}`);
    }
    // Wider than a hemisphere from the South Pole: the outside of a cap round the North Pole.
    const wide = geodesicCircle([0, -90], 15000e3);
    expect(wide.kind).toBe("outside");
    expect(wide.pole).toBe(1);
    const lons = wide.ring.slice(0, -3).map((q) => q[0]);
    near(Math.max(...lons) - Math.min(...lons), 360, 1e-9, "outside cap");
  });

  test("a circle round the North Pole encloses the pole when filled", () => {
    const c = geodesicCircle([10, 85], 1000e3);
    expect(c.pole).toBe(1);
    // Drawn as the map does (copies shifted by −360, 0 and +360), the ring covers every longitude
    // near the pole, and none far south of the circle.
    const copies = [-360, 0, 360].map((off) => c.ring.map(([x, y]) => [x + off, y]));
    for (let lon = -179; lon <= 179; lon += 17) expect(inRings([lon, 89.5], copies), `lon ${lon}`).toBe(true);
    expect(inRings([10, 70], copies)).toBe(false);
    // A circle whose span runs over the antimeridian is also covered on both sides of it.
    const a = geodesicCircle([179.5, 0], 300e3);
    const ac = [-360, 0, 360].map((off) => a.ring.map(([x, y]) => [x + off, y]));
    expect(inRings([179.9, 0], ac)).toBe(true);
    expect(inRings([-179.9, 0], ac)).toBe(true);
    expect(inRings([0, 0], ac)).toBe(false);
  });

  test("point in polygon with a hole", () => {
    const outer = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];
    const hole = [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]];
    expect(inRings([2, 2], [outer, hole])).toBe(true);
    expect(inRings([5, 5], [outer, hole])).toBe(false);
    expect(inRings([11, 5], [outer, hole])).toBe(false);
    expect(inBox([18, 59], NORDIC_BOX)).toBe(true);
    expect(inBox([40, 59], NORDIC_BOX)).toBe(false);
  });

  test("projections: corners, round trips and the Nordic aspect ratio", () => {
    const n = PROJECTIONS.nordic;
    expect(n.forward([3, 71.5])).toEqual([0, 0]);
    expect(n.forward([33, 53])).toEqual([1, 1]);
    near(n.aspect, (30 * Math.cos((62 * Math.PI) / 180)) / 18.5, 1e-12, "aspect");
    for (const p of [[18.1, 59.35], [12, 57.75], [20.22, 67.85]]) {
      const back = n.inverse(n.forward(p));
      near(back[0], p[0], 1e-12, "lon");
      near(back[1], p[1], 1e-12, "lat");
    }
    const w = PROJECTIONS.world;
    expect(w.forward([-180, 90])).toEqual([0, 0]);
    expect(w.forward([0, 0])).toEqual([0.5, 0.5]);
    expect(w.aspect).toBe(2);
    // Sweden is taller than wide on the Nordic map, as it is on the globe.
    const [x1, y1] = n.forward([11, 55.3]);
    const [x2, y2] = n.forward([24.2, 69.1]);
    expect(((y1 - y2) / (x2 - x1)) * (1 / n.aspect)).toBeGreaterThan(1.2);
  });
});

// --- Formatting ----------------------------------------------------------------------------------------

test.describe("number formatting", () => {
  test("Swedish uses a space between thousands and a decimal comma; English a comma and a point", () => {
    expect(F.fmt(1234.5, "sv", 1)).toBe("1\u00a0234,5");
    expect(F.fmt(1234.5, "en", 1)).toBe("1,234.5");
    expect(F.fmt(-3, "en")).toBe("−3");
    expect(F.sig(3617, "en", 2)).toBe("3,600");
    expect(F.sig(0.0123, "sv", 2)).toBe("0,012");
    expect(F.sci(1.5e21, "en")).toBe("1.5 × 10²¹");
    expect(F.sci(1.5e21, "sv")).toBe("1,5 × 10²¹");
    expect(F.sci(2.34e-9, "en")).toBe("2.3 × 10⁻⁹");
    expect(F.length(1410, "sv")).toBe("1,41 km");
    expect(F.length(0.004, "en")).toBe("4 mm");
    expect(F.length(0.25, "en")).toBe("25 cm");
    expect(F.km(395902, "sv")).toBe("396 km");
    expect(F.pressure(26800, "en")).toBe("26.8 kPa");
    expect(F.speed(19160, "sv")).toBe("19,2 km/s");
    expect(F.exposure(14.8e6, "en")).toBe("14.8 MJ/m²");
  });

  test("durations and coordinates in both languages", () => {
    expect(F.duration(0, "en", EN.units)).toBe("0 s");
    expect(F.duration(0.35, "en", EN.units)).toBe("350 ms");
    expect(F.duration(200, "en", EN.units)).toBe("3 min 20 s");
    expect(F.duration(1800, "sv", SV.units)).toBe("30 min");
    expect(F.duration(7200, "sv", SV.units)).toBe("2 h");
    expect(F.duration(3 * 86400, "sv", SV.units)).toBe("3 dygn");
    expect(F.latLon(59.35, 18.1, "sv", SV.hemi)).toBe("59,35° N, 18,10° Ö");
    expect(F.latLon(-23.56, -46.63, "en", EN.hemi)).toBe("23.56° S, 46.63° W");
  });

  test("never NaN or Infinity on the page", () => {
    for (const f of [F.fmt, F.sig, F.sci, F.length, F.km, F.pressure, F.speed, F.exposure]) {
      for (const bad of [NaN, Infinity, -Infinity, undefined, null, "5"]) expect(f(bad, "en")).toBe("–");
    }
    expect(F.duration(NaN, "en", EN.units)).toBe("–");
  });
});

// --- The URL hash -----------------------------------------------------------------------------------------

test.describe("URL hash", () => {
  test("round trip of a full scenario", () => {
    const values = { s: "yr4", type: "comet", d: 1234.5, rho: 1000, v: 51, a: 30, lat: 59.35, lon: 18.1, p: "stockholm", t: "water", w: 54, r: 250, map: "world" };
    const hash = formatHash(values);
    expect(hash.startsWith("#s=yr4&type=comet&d=1234.5")).toBe(true);
    expect(parseHash(hash)).toEqual({ values, invalid: [] });
    expect(KEYS).toEqual(Object.keys(SPEC));
  });

  test("invalid values are rejected and reported, unknown keys ignored", () => {
    const { values, invalid } = parseHash(
      "#d=NaN&rho=1e3&v=Infinity&a=0x2d&lat=91&lon=-180.5&type=pizza&t=lava&w=-5&r=0&map=moon&s=doom&p=narnia&evil=1&__proto__=1&constructor=1",
    );
    expect(values).toEqual({});
    expect(invalid.sort()).toEqual(["a", "d", "lat", "lon", "map", "p", "r", "rho", "s", "t", "type", "v", "w"].sort());
    expect(Object.getPrototypeOf(values)).toBe(Object.prototype);
  });

  test("ranges, decimals, repeated keys, plain fragments and very long hashes", () => {
    expect(parseValue("d", "1")).toEqual({ ok: true, value: 1 });
    expect(parseValue("d", "20000")).toEqual({ ok: true, value: 20000 });
    expect(parseValue("d", "20000.01").ok).toBe(false);
    expect(parseValue("d", "0.5").ok).toBe(false);
    expect(parseValue("v", "11.2")).toEqual({ ok: true, value: 11.2 });
    expect(parseValue("v", "11.1").ok).toBe(false);
    expect(parseValue("lat", "-0.004")).toEqual({ ok: true, value: 0 });
    expect(parseValue("lat", " 5").ok).toBe(false);
    expect(parseValue("lat", "5,5").ok).toBe(false);
    expect(parseValue("toString", "1").ok).toBe(false);
    expect(parseHash("#d=50&d=999999")).toEqual({ values: { d: 50 }, invalid: [] });
    expect(parseHash("#main")).toEqual({ values: {}, invalid: [] });
    expect(parseHash(null)).toEqual({ values: {}, invalid: [] });
    expect(parseHash(`#d=5&x=${"a".repeat(MAX_HASH)}`)).toEqual({ values: {}, invalid: ["(too long)"] });
    expect(formatHash({ d: NaN, v: 999, type: "rock", lat: 10 })).toBe("#lat=10");
  });
});

// --- Map data ----------------------------------------------------------------------------------------------

test.describe("map data", () => {
  test("the shipped files are valid, small and carry a source and licence note", () => {
    const nordic = parseNordic(NORDIC);
    expect(nordic).not.toBeNull();
    expect(nordic.countries.map((c) => c.code)).toContain("SE");
    expect(parseWorld(WORLD_JSON)).not.toBeNull();
    expect(parseCounties(COUNTIES).rings.length).toBeGreaterThan(20);
    for (const json of [NORDIC, WORLD_JSON, COUNTIES]) expect(json.source).toMatch(/Natural Earth/);
    for (const json of [NORDIC, WORLD_JSON]) expect(json.licence).toMatch(/[Pp]ublic domain/);
    let bytes = 0;
    for (const name of ["nordic.json", "world.json", "sweden-counties.json"]) bytes += readFileSync(new URL(`../${name}`, import.meta.url)).length;
    expect(bytes).toBeLessThan(500 * 1024);
  });

  test("land and water at the presets come out right", () => {
    const nordic = parseNordic(NORDIC);
    const world = parseWorld(WORLD_JSON);
    const surface = ([lon, lat]) =>
      inBox([lon, lat], NORDIC_BOX) ? (inRings([lon, lat], nordic.land) && !inRings([lon, lat], nordic.lakes) ? "land" : "water") : inRings([lon, lat], world.land) ? "land" : "water";
    for (const w of WATERS) expect(surface([w.lon, w.lat]), w.id).toBe("water");
    for (const p of WORLD) expect(surface([p.lon, p.lat]), p.id).toBe(p.depth ? "water" : "land");
    for (const id of ["goteborg", "malmo", "uppsala", "kiruna", "ostersund", "jonkoping"]) {
      const c = CITIES.find((x) => x.id === id);
      expect(surface([c.lon, c.lat]), id).toBe("land");
    }
  });

  test("broken data is rejected", () => {
    const clone = (x) => JSON.parse(JSON.stringify(x));
    const bad = [];
    let n = clone(NORDIC);
    n.countries[0].rings[0][1] = [200, 60];
    bad.push(n);
    n = clone(NORDIC);
    n.countries[0].rings[0].pop();
    bad.push(n);
    n = clone(NORDIC);
    n.countries[0].rings[0][2] = [NaN, 60];
    bad.push(n);
    n = clone(NORDIC);
    n.countries[0].code = "XX";
    bad.push(n);
    n = clone(NORDIC);
    n.countries = n.countries.filter((c) => c.code !== "SE");
    bad.push(n);
    n = clone(NORDIC);
    n.countries.push(n.countries[0]);
    bad.push(n);
    n = clone(NORDIC);
    n.countries[0].rings = [Array.from({ length: MAX_POINTS + 2 }, (_, i) => (i === MAX_POINTS + 1 ? [10, 60] : [10 + (i % 5) / 10, 60]))];
    bad.push(n);
    for (const b of [...bad, null, "x", {}, { countries: [] }]) expect(parseNordic(b)).toBeNull();
    expect(parseWorld({ land: [[[0, 0], [1, 1], [0, 91], [0, 0]]] })).toBeNull();
    expect(parseWorld({ land: "x" })).toBeNull();
    const c = clone(COUNTIES);
    c.counties[3].rings[0][1] = [30, 60];
    expect(parseCounties(c)).toBeNull();
    expect(parseCounties({ counties: c.counties.slice(1) })).toBeNull();
    expect(validRing([[0, 0], [1, 0], [0, 0]], [-1, 2, -1, 2])).toBe(false);
  });
});

// --- Animation and diagrams ----------------------------------------------------------------------------------

test.describe("animation timeline and diagrams", () => {
  test("phases, real time and rings at the real speeds", () => {
    const r = P.computeImpact(stony({ diameter: 300 }));
    const z = zoneRadii(r);
    const tl = timeline(r, z, 1500e3);
    expect(tl.speedup).toBeGreaterThanOrEqual(1);
    expect(frameAt(tl, 0.1).phase).toBe("entry");
    expect(frameAt(tl, ENTRY_SECONDS + 0.1).phase).toBe("flash");
    expect(frameAt(tl, ENTRY_SECONDS + FLASH_SECONDS + 0.1).phase).toBe("rings");
    const f = frameAt(tl, ENTRY_SECONDS + 3);
    near(f.time, 3 * tl.speedup, 1e-9, "real time");
    near(f.blast, P.C.c0 * f.time, 1e-9, "blast ring at the speed of sound");
    near(f.seismic, P.C.vSeismic * f.time, 1e-9, "seismic ring at 5 km/s");
    expect(frameAt(tl, tl.duration + 1).phase).toBe("done");
    expect(frameAt(tl, tl.duration + 1).flash).toBe(0);
    // An airburst's blast reaches the ground only after it has fallen the burst altitude.
    const air = P.computeImpact({ diameter: 60, density: 2700, speed: 20, angle: 45, target: "sedimentary" });
    const atl = timeline(air, zoneRadii(air), 1500e3);
    const early = frameAt(atl, ENTRY_SECONDS + (0.5 * air.blastAltitude) / P.C.c0 / atl.speedup);
    expect(early.blast).toBe(0);
    expect(frameAt(atl, ENTRY_SECONDS + 5).seismic).toBe(0);
    near(ejectaReach(P.ejectaArrival(500e3)), 500e3, 1e-6, "ejecta reach inverts the arrival time");
  });

  test("entry path and crater profiles are finite and to scale", () => {
    const air = P.computeImpact({ diameter: 60, density: 2700, speed: 20, angle: 45, target: "sedimentary" });
    const p = entryPath(air);
    expect(p.burst.z).toBeCloseTo(air.entry.burstAltitude, 6);
    near(p.length, p.top - air.entry.burstAltitude, 1e-9, "45°: horizontal run equals the drop");
    allFinite(p);
    const r = P.computeImpact(stony({ diameter: 300 }));
    const prof = craterProfiles(r.crater);
    allFinite(prof);
    const deepest = Math.min(...prof.transient.map((q) => q[1]));
    near(-deepest, r.crater.transientDepth, 1e-9, "transient depth to scale");
    const complex = craterProfiles(P.computeImpact(stony({ diameter: 3000 })).crater);
    allFinite(complex);
    expect(niceBar(1000)).toBe(200);
    expect(niceBar(70000)).toBe(20000);
  });
});

// --- Scenarios, places and sources ----------------------------------------------------------------------------------

test.describe("scenarios, places and sources", () => {
  test("every scenario has valid inputs, known sources and text in both languages", () => {
    const allowed = ["density", "speed", "angle", "target", "waterDepth", "place"];
    for (const s of SCENARIOS) {
      expect(() => P.checkInput(s.input), s.id).not.toThrow();
      expect(P.IMPACTOR_KINDS).toContain(s.input.type);
      for (const id of s.sources) expect(SOURCES[id], `${s.id}: ${id}`).toBeTruthy();
      for (const a of s.assumed) expect(allowed).toContain(a);
      for (const t of [EN, SV]) {
        expect(t.scenarios[s.id].name.length).toBeGreaterThan(3);
        expect(t.scenarios[s.id].text.length).toBeGreaterThan(40);
        // Imagined impacts say they will not happen and give the current status with dates.
        if (!s.real) expect(t.scenarios[s.id].status).toMatch(/20\d\d/);
      }
      expect(Math.abs(s.place.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(s.place.lon)).toBeLessThanOrEqual(180);
    }
    expect(SCENARIOS.filter((s) => !s.real).map((s) => s.id)).toEqual(["yr4", "apophis"]);
  });

  test("places and Swedish craters: coordinates to 0.01°, cities and craters in Sweden", () => {
    const required = ["stockholm", "goteborg", "malmo", "uppsala", "umea", "lulea", "kiruna", "ostersund", "visby", "karlstad", "jonkoping"];
    for (const id of required) expect(CITIES.map((c) => c.id)).toContain(id);
    for (const p of [...PLACES, ...SWEDISH_CRATERS]) {
      expect(Math.round(p.lat * 100) / 100).toBe(p.lat);
      expect(Math.round(p.lon * 100) / 100).toBe(p.lon);
    }
    for (const c of [...CITIES, ...SWEDISH_CRATERS]) expect(inBox([c.lon, c.lat], [10.5, 24.5, 55, 69.5]), c.id).toBe(true);
    for (const w of [...WATERS, ...WORLD.filter((p) => p.depth)]) expect(() => P.checkInput({ ...stony(), target: "water", waterDepth: w.depth })).not.toThrow();
    for (const c of SWEDISH_CRATERS) for (const t of [EN, SV]) expect(t.craterNotes[c.id]).toBeTruthy();
    expect(new Set(PLACES.map((p) => p.id)).size).toBe(PLACES.length);
  });

  test("every source used anywhere exists and links to https", () => {
    const used = new Set(SCENARIOS.flatMap((s) => s.sources));
    for (const t of [EN, SV]) {
      for (const s of t.learn) for (const id of s.sources) used.add(id);
      for (const id of t.about.sources) used.add(id);
    }
    for (const id of used) expect(SOURCES[id], id).toBeTruthy();
    for (const s of Object.values(SOURCES)) {
      expect(s.text.length).toBeGreaterThan(10);
      if (s.url !== null) expect(s.url).toMatch(/^https?:\/\//);
    }
  });
});

// --- Text ------------------------------------------------------------------------------------------------------

test.describe("Swedish and English text", () => {
  test("both languages have exactly the same keys with the same types", () => {
    const shape = (value, path) => {
      const out = [];
      if (Array.isArray(value)) {
        out.push(`${path}:array:${value.length}`);
        value.forEach((v, i) => out.push(...shape(v, `${path}[${i}]`)));
      } else if (value && typeof value === "object") {
        for (const key of Object.keys(value).sort()) out.push(...shape(value[key], `${path}.${key}`));
      } else {
        out.push(`${path}:${typeof value}`);
      }
      return out;
    };
    expect(shape(SV, "")).toEqual(shape(EN, ""));
    expect(LANGS).toEqual(["sv", "en"]);
    expect(Object.keys(UI.sv)).toEqual(Object.keys(SV));
  });

  test("text functions return strings without placeholders or 'undefined'", () => {
    for (const t of [EN, SV]) {
      const r = P.computeImpact(stony());
      const len = (m) => F.length(m, "en");
      const outputs = [
        t.summary({ r, where: "X", len, zones: zoneRadii(r), typeName: "y", mt: "1 Mt" }),
        t.estimatesNote(["a", "b", "c"]),
        t.densityHelp("0.3"),
        t.mapLabel("m", "w"),
        t.depthHelp("balticMean"),
        t.tsunamiText("1 km", "50 m"),
        t.ejectaText("1 km", null),
        t.ejectaText(null, null),
        t.hashInvalid(["d", "v"]),
        t.tntUnits.mtBig("3", 1),
        t.everyYears("2", 2),
        t.checkLine("a", "b", "c"),
        ...Object.values(t.types).map((x) => x.hint("3000")),
      ];
      for (const s of outputs) {
        expect(typeof s).toBe("string");
        expect(s).not.toMatch(/undefined|NaN|\$\{|\[object/);
      }
    }
  });

  test("the language: a valid stored choice, then the browser's languages, then English", () => {
    expect(pickLang("sv", ["en-GB"])).toBe("sv");
    expect(pickLang("de", ["sv-SE", "en"])).toBe("sv");
    expect(pickLang(null, ["fi", "en-US"])).toBe("en");
    expect(pickLang("<script>", ["fr"])).toBe("en");
    expect(pickLang(undefined, undefined)).toBe("en");
  });
});

test("every own script, style and data URL carries the current version token", async () => {
  // Without it a browser may mix cached old modules with new ones after a deploy. See tests/version.mjs.
  const { computeToken, references } = await import("./version.mjs");
  const token = computeToken();
  const refs = references();
  expect(refs.length).toBeGreaterThanOrEqual(25);
  expect(refs.some((r) => r.target.endsWith(".json"))).toBe(true);
  const stale = refs.filter((r) => r.token !== token).map((r) => `${r.file} -> ${r.target}?v=${r.token}`);
  expect(stale, `run: node sites/asteroid-impact/tests/version.mjs --write  (expected ?v=${token})`).toEqual([]);
});
