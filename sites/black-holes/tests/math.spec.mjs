// Unit tests of the maths (physics.js, constants.js), run in Node without a browser. Every
// function is compared with tests/fixtures.json: reference values computed independently with
// NumPy, SciPy and Astropy by tests/verify-math.py (never with this page's own code).
//
// Tolerance: 1e-9 relative. The page and the reference use the same constants (CODATA 2018 and
// IAU 2015 nominal values), so closed formulas agree to rounding (about 1e-15); 1e-9 leaves room
// for the references that were reached another way: Kepler's equation and the innermost stable
// orbits by a root finder, the evaporation time by numerical integration and the radiated power
// through the Stefan–Boltzmann constant.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import * as K from "../constants.js";
import * as P from "../physics.js";
import { BODY_HEIGHT, GREEN_LIGHT, OBJECTS, ORBIT_PRESETS } from "../presets.js";
import { inputs } from "./export-inputs.mjs";

const FIX = JSON.parse(readFileSync(new URL("fixtures.json", import.meta.url), "utf8"));
const TOL = 1e-9;

/** a and b agree to `tol`, relative to their size. */
function close(actual, expected, label, tol = TOL) {
  expect(typeof actual, label).toBe("number");
  expect(Number.isFinite(actual), `${label}: ${actual}`).toBe(true);
  const scale = Math.max(Math.abs(expected), Number.MIN_VALUE);
  expect(Math.abs(actual - expected) / scale, `${label}: ${actual} vs ${expected}`).toBeLessThanOrEqual(tol);
}

function code(fn) {
  try {
    fn();
  } catch (error) {
    return error instanceof P.InputError ? error.code : `not an InputError: ${error}`;
  }
  return "no error";
}

test.describe("fixtures", () => {
  test("were made for exactly the inputs the page uses", () => {
    const now = inputs();
    expect(Object.keys(FIX.objects).sort()).toEqual(Object.keys(now.objects).sort());
    for (const [id, mass] of Object.entries(now.objects)) expect(FIX.objects[id].massSolar, id).toBe(mass);
    expect(FIX.massGrid.map((row) => row.massKg)).toEqual(now.massGridKg);
    expect(FIX.distances.map((row) => row.x)).toEqual(now.distanceGrid);
    expect(FIX.kerr.map((row) => row.spin)).toEqual(now.spinGrid);
    expect(FIX.kepler.length).toBe(now.keplerGrid.length);
    expect(FIX.anomalies.length).toBe(now.anomalyGrid.length * now.eccentricityGrid.length);
    for (const [id, preset] of Object.entries(now.orbitPresets)) expect({ period: FIX.orbitPresets[id].period, axis: FIX.orbitPresets[id].axis }, id).toEqual({ period: preset.period, axis: preset.axis });
    expect(FIX.meta.astropy).toMatch(/^\d+\.\d+/);
    expect(FIX.meta.numpy).toMatch(/^\d+\.\d+/);
    expect(FIX.meta.scipy).toMatch(/^\d+\.\d+/);
  });
});

test.describe("constants and unit conversions", () => {
  test("match astropy's CODATA 2018 and IAU 2015 values", () => {
    const c = FIX.constants;
    expect(K.C).toBe(c.c);
    expect(K.C).toBe(299_792_458);
    expect(K.G).toBe(c.G);
    expect(K.K_B).toBe(c.k_B);
    expect(K.G_STANDARD).toBe(c.g0);
    expect(K.GM_SUN).toBe(c.GM_sun);
    expect(K.GM_EARTH).toBe(c.GM_earth);
    expect(K.R_SUN).toBe(c.R_sun);
    expect(K.R_EARTH).toBe(c.R_earth);
    expect(K.AU).toBe(c.au);
    expect(K.JULIAN_YEAR).toBe(c.julianYear);
    close(K.HBAR, c.hbar, "hbar", 1e-15);
    close(K.M_SUN, c.M_sun, "M_sun", 1e-15);
    close(K.M_EARTH, c.M_earth, "M_earth", 1e-15);
    close(K.PARSEC, c.parsec, "parsec", 1e-15);
    close(K.LIGHT_YEAR, c.lightYear, "light-year", 1e-15);
  });

  test("conversions go both ways", () => {
    const c = FIX.constants;
    close(P.solarMassesToKg(1), c.M_sun, "1 solar mass");
    close(P.solarMassesToKg(4.3e6), 4.3e6 * c.M_sun, "4.3e6 solar masses");
    close(P.kgToSolarMasses(c.M_sun), 1, "kg to solar masses");
    close(P.auToMetres(1), c.au, "1 AU");
    close(P.metresToAu(30.07 * c.au), 30.07, "metres to AU");
    close(P.lightYearsToMetres(1), c.lightYear, "1 light-year");
    close(P.lightYearsToMetres(1), 9.4607304725808e15, "1 light-year, the defined value");
    close(P.metresToLightYears(c.lightYear * 27_000), 27_000, "metres to light-years");
    close(P.parsecsToMetres(1), c.parsec, "1 parsec");
    close(P.parsecsToMetres(1), 3.0856775814913673e16, "1 parsec, the defined value");
    close(P.metresToParsecs(c.parsec * 8300), 8300, "metres to parsecs");
    close(P.yearsToSeconds(1), 31_557_600, "1 Julian year");
    close(P.secondsToYears(FIX.single.ageOfUniverseSeconds), K.AGE_UNIVERSE_YEARS, "seconds to years");
    close(P.metresToLightYears(P.parsecsToMetres(8300)), FIX.single.sgrADistanceLightYears, "8.3 kpc in light-years");
    close(P.metresToLightYears(P.parsecsToMetres(16.8e6)), FIX.single.m87DistanceLightYears, "16.8 Mpc in light-years");
  });

  test("conversions refuse what is not a number", () => {
    for (const fn of [P.solarMassesToKg, P.kgToSolarMasses, P.auToMetres, P.metresToAu, P.lightYearsToMetres, P.metresToLightYears, P.parsecsToMetres, P.metresToParsecs, P.yearsToSeconds, P.secondsToYears]) {
      for (const bad of [NaN, Infinity, -Infinity, "1", null, undefined]) expect(code(() => fn(bad))).toBe("notNumber");
    }
  });
});

test.describe("radii", () => {
  test("Schwarzschild radius, photon sphere and innermost stable orbit for the named objects", () => {
    for (const [id, ref] of Object.entries(FIX.objects)) {
      const kg = P.solarMassesToKg(OBJECTS[id].massSolar);
      close(kg, ref.massKg, `${id} mass`);
      close(P.schwarzschildRadius(kg), ref.rs, `${id} r_s`);
      close(P.schwarzschildRadiusSolar(OBJECTS[id].massSolar), ref.rs, `${id} r_s from solar masses`);
      close(P.photonSphereRadius(kg), ref.photonSphere, `${id} photon sphere`);
      close(P.iscoRadius(kg), ref.isco, `${id} ISCO`);
      close(P.photonSphereRadius(kg) / P.schwarzschildRadius(kg), 1.5, `${id} photon sphere ratio`);
      close(P.iscoRadius(kg) / P.schwarzschildRadius(kg), 3, `${id} ISCO ratio`);
    }
  });

  test("the anchors: about 2.95 km for the Sun and 8.87 mm for the Earth", () => {
    expect(P.schwarzschildRadiusSolar(1) / 1000).toBeCloseTo(2.953, 3);
    expect(P.schwarzschildRadius(K.M_EARTH) * 1000).toBeCloseTo(8.87, 2);
    close(P.schwarzschildRadius(K.M_SUN), FIX.single.rsSunMetres, "Sun");
    close(P.schwarzschildRadius(K.M_EARTH), FIX.single.rsEarthMetres, "Earth");
    // Proportional to the mass.
    close(P.schwarzschildRadius(10 * K.M_SUN) / P.schwarzschildRadius(K.M_SUN), 10, "ten times the mass");
  });

  test("a grid of masses from one kilogram to 1e42 kg", () => {
    for (const ref of FIX.massGrid) {
      close(P.schwarzschildRadius(ref.massKg), ref.rs, `r_s ${ref.massKg}`);
      close(P.meanDensity(ref.massKg), ref.density, `density ${ref.massKg}`);
      close(P.hawkingTemperature(ref.massKg), ref.temperature, `temperature ${ref.massKg}`);
      close(P.hawkingPower(ref.massKg), ref.power, `power ${ref.massKg}`);
      close(P.evaporationTime(ref.massKg), ref.evaporationSeconds, `evaporation ${ref.massKg}`);
      close(P.longestFallTime(ref.massKg), ref.fallSeconds, `fall ${ref.massKg}`);
    }
  });

  test("masses outside the range, and things that are not numbers, are refused", () => {
    const fns = [P.schwarzschildRadius, P.photonSphereRadius, P.iscoRadius, P.meanDensity, P.hawkingTemperature, P.hawkingPower, P.evaporationTime, P.longestFallTime];
    for (const fn of fns) {
      for (const bad of [NaN, Infinity, "5", null, undefined, {}]) expect(code(() => fn(bad)), `${fn.name}(${bad})`).toBe("notNumber");
      for (const bad of [0, -1, 0.5, 1.1e42, 1e300]) expect(code(() => fn(bad)), `${fn.name}(${bad})`).toBe("massRange");
      expect(Number.isFinite(fn(P.MASS_RANGE_KG[0]))).toBe(true);
      expect(Number.isFinite(fn(P.MASS_RANGE_KG[1]))).toBe(true);
    }
    expect(code(() => P.schwarzschildRadiusSolar(NaN))).toBe("notNumber");
    expect(code(() => P.schwarzschildRadiusSolar(1e20))).toBe("massRange");
    expect(code(() => P.schwarzschildRadiusSolar(-1))).toBe("massRange");
  });
});

test.describe("rotating holes", () => {
  test("horizon, ergosphere and innermost stable orbits against the root-finder reference", () => {
    for (const ref of FIX.kerr) {
      close(P.kerrHorizon(ref.spin), ref.horizon, `horizon ${ref.spin}`);
      close(P.kerrIsco(ref.spin, true), ref.iscoPrograde, `prograde ${ref.spin}`);
      close(P.kerrIsco(ref.spin, false), ref.iscoRetrograde, `retrograde ${ref.spin}`);
      close(P.kerrIsco(ref.spin), ref.iscoPrograde, `prograde is the default ${ref.spin}`);
      for (const point of ref.ergosphere) close(P.kerrErgosphere(ref.spin, point.theta), point.radius, `ergosphere ${ref.spin} ${point.theta}`);
    }
  });

  test("the limits: no rotation gives 1 and 3, the maximum gives 0.5, 0.5 and 4.5", () => {
    expect(P.kerrHorizon(0)).toBe(1);
    expect(P.kerrIsco(0, true)).toBe(3);
    expect(P.kerrIsco(0, false)).toBe(3);
    expect(P.kerrHorizon(1)).toBe(0.5);
    close(P.kerrIsco(1, true), 0.5, "prograde at maximum spin", 1e-12);
    close(P.kerrIsco(1, false), 4.5, "retrograde at maximum spin", 1e-12);
    // The ergosphere touches the horizon at the poles and reaches 1 r_s at the equator.
    for (const spin of [0, 0.3, 0.9, 1]) {
      close(P.kerrErgosphere(spin, 0), P.kerrHorizon(spin), `pole ${spin}`, 1e-12);
      close(P.kerrErgosphere(spin, Math.PI / 2), 1, `equator ${spin}`, 1e-12);
    }
    // Faster rotation: smaller horizon, closer prograde orbit, more distant retrograde orbit.
    expect(P.kerrHorizon(0.9)).toBeLessThan(P.kerrHorizon(0.5));
    expect(P.kerrIsco(0.9, true)).toBeLessThan(P.kerrIsco(0.5, true));
    expect(P.kerrIsco(0.9, false)).toBeGreaterThan(P.kerrIsco(0.5, false));
  });

  test("spin outside 0 to 1 is refused", () => {
    for (const fn of [(a) => P.kerrHorizon(a), (a) => P.kerrIsco(a, true), (a) => P.kerrIsco(a, false), (a) => P.kerrErgosphere(a, 1)]) {
      for (const bad of [-0.01, 1.01, 2]) expect(code(() => fn(bad))).toBe("spinRange");
      for (const bad of [NaN, Infinity, "0.5", null]) expect(code(() => fn(bad))).toBe("notNumber");
    }
    expect(code(() => P.kerrErgosphere(0.5, NaN))).toBe("notNumber");
  });
});

test.describe("density and escape velocity", () => {
  test("mean density of the named objects, and the mass with the density of water", () => {
    for (const [id, ref] of Object.entries(FIX.objects)) close(P.meanDensity(ref.massKg), ref.density, `${id} density`);
    close(P.meanDensity(K.M_SUN), FIX.single.densitySun, "Sun");
    close(P.massForDensity(K.WATER_DENSITY), FIX.single.massForWaterDensityKg, "mass for the density of water");
    close(P.meanDensity(P.massForDensity(1000)), 1000, "round trip");
    // The page says "roughly 140 million solar masses" and "about 0.4 kg/m³ for M87*".
    expect(P.massForDensity(1000) / K.M_SUN / 1e6).toBeCloseTo(135.8, 0);
    expect(P.meanDensity(P.solarMassesToKg(6.5e9))).toBeCloseTo(0.436, 2);
  });

  test("the density falls as the mass squared", () => {
    close(P.meanDensity(K.M_SUN) / P.meanDensity(10 * K.M_SUN), 100, "ten times the mass");
    close(P.meanDensity(1e30) / P.meanDensity(1e33), 1e6, "a thousand times the mass");
    for (const bad of [0, -5]) expect(code(() => P.massForDensity(bad))).toBe("notPositive");
    expect(code(() => P.massForDensity(NaN))).toBe("notNumber");
  });

  test("Newtonian escape speed: Earth, Sun and the fraction of c near a compact mass", () => {
    close(P.escapeSpeed(K.M_EARTH, K.R_EARTH), FIX.single.escapeEarth, "Earth");
    close(P.escapeSpeed(K.M_SUN, K.R_SUN), FIX.single.escapeSun, "Sun");
    expect(P.escapeSpeed(K.M_EARTH, K.R_EARTH) / 1000).toBeCloseTo(11.18, 2);
    expect(P.escapeSpeed(K.M_SUN, K.R_SUN) / 1000).toBeCloseTo(617.7, 1);
    for (const ref of FIX.distances) close(P.escapeFraction(ref.x), ref.escape, `escape fraction ${ref.x}`);
    expect(P.escapeFraction(1)).toBe(1);
    expect(P.escapeFraction(4)).toBe(0.5);
    // At the Schwarzschild radius the Newtonian escape speed is the speed of light.
    close(P.escapeSpeed(K.M_SUN, P.schwarzschildRadius(K.M_SUN)), K.C, "at r_s");
    expect(code(() => P.escapeFraction(0.5))).toBe("insideHorizon");
    expect(code(() => P.escapeFraction(NaN))).toBe("notNumber");
    expect(code(() => P.escapeSpeed(K.M_SUN, 0))).toBe("notPositive");
    expect(code(() => P.escapeSpeed(-1, 10))).toBe("notPositive");
  });
});

test.describe("tidal stretch", () => {
  test("at the horizon of the named objects, and the distance where it equals 1 g", () => {
    for (const [id, ref] of Object.entries(FIX.objects)) {
      if (ref.tidalAtHorizon === null) {
        // A 2 m body is longer than the horizon is wide: the estimate does not apply.
        expect(code(() => P.tidalAtHorizon(ref.massKg, BODY_HEIGHT)), id).toBe("bodyTooLong");
      } else {
        close(P.tidalAtHorizon(ref.massKg, BODY_HEIGHT), ref.tidalAtHorizon, `${id} at the horizon`);
      }
      close(P.tidalDistance(ref.massKg, BODY_HEIGHT), ref.tidalDistance1g, `${id} 1 g distance`);
      close(P.tidalDistance(ref.massKg, BODY_HEIGHT, K.G_STANDARD), ref.tidalDistance1g, `${id} 1 g distance, explicit`);
    }
    expect(FIX.objects.earth.tidalAtHorizon).toBe(null);
  });

  test("away from the horizon", () => {
    for (const ref of FIX.tidal) close(P.tidalAcceleration(ref.massKg, ref.radius, ref.height), ref.stretch, `tidal ${ref.massSolar} ${ref.radiusInRs}`);
  });

  test("greater at a stellar-mass horizon than at a supermassive one, by the mass squared", () => {
    const sun = P.tidalAtHorizon(K.M_SUN, 2);
    const sgra = P.tidalAtHorizon(P.solarMassesToKg(4.3e6), 2);
    expect(sun / K.G_STANDARD).toBeGreaterThan(1e9);
    expect(sgra / K.G_STANDARD).toBeLessThan(1e-3);
    close(sun / sgra, 4.3e6 ** 2, "ratio");
    // The stretch at the 1 g distance is 1 g.
    const kg = P.solarMassesToKg(21.2);
    close(P.tidalAcceleration(kg, P.tidalDistance(kg, 2), 2), K.G_STANDARD, "at the 1 g distance");
    // Doubling the body doubles the stretch; twice as far away it is an eighth.
    close(P.tidalAcceleration(kg, 1e7, 4) / P.tidalAcceleration(kg, 1e7, 2), 2, "linear in h");
    close(P.tidalAcceleration(kg, 2e7, 2) / P.tidalAcceleration(kg, 1e7, 2), 1 / 8, "falls as r cubed");
  });

  test("invalid input", () => {
    expect(code(() => P.tidalAcceleration(K.M_SUN, 0, 2))).toBe("notPositive");
    expect(code(() => P.tidalAcceleration(K.M_SUN, 1e6, -2))).toBe("notPositive");
    expect(code(() => P.tidalAcceleration(K.M_SUN, 10, 2))).toBe("bodyTooLong");
    expect(code(() => P.tidalAcceleration(NaN, 1e6, 2))).toBe("notNumber");
    expect(code(() => P.tidalAcceleration(K.M_SUN, Infinity, 2))).toBe("notNumber");
    expect(code(() => P.tidalDistance(K.M_SUN, 2, 0))).toBe("notPositive");
    expect(code(() => P.tidalDistance(0, 2))).toBe("massRange");
    expect(code(() => P.tidalAtHorizon(K.M_SUN, NaN))).toBe("notNumber");
  });
});

test.describe("time and light", () => {
  test("time dilation, redshift and the stretched wavelength on the grid", () => {
    for (const ref of FIX.distances) {
      close(P.timeDilation(ref.x), ref.factor, `factor ${ref.x}`);
      close(P.redshiftFactor(ref.x), ref.redshift, `redshift ${ref.x}`);
      close(P.observedWavelength(GREEN_LIGHT, ref.x), ref.green, `green light ${ref.x}`);
      close(P.timeDilation(ref.x) * P.redshiftFactor(ref.x), 1, `inverse of each other ${ref.x}`, 1e-12);
    }
  });

  test("the anchor: sqrt(1/2) at 2 r_s; slower closer in, never above 1", () => {
    close(P.timeDilation(2), Math.SQRT1_2, "2 r_s", 1e-15);
    expect(P.timeDilation(2)).toBeCloseTo(0.7071, 4);
    expect(P.timeDilation(1.01)).toBeLessThan(P.timeDilation(1.5));
    expect(P.timeDilation(1.5)).toBeLessThan(P.timeDilation(10));
    expect(P.timeDilation(1e6)).toBeLessThan(1);
    expect(P.timeDilation(1e6)).toBeGreaterThan(0.999999);
    expect(P.redshiftFactor(2)).toBeCloseTo(1.4142, 4);
    expect(P.observedWavelength(500e-9, 2) * 1e9).toBeCloseTo(707.1, 1);
  });

  test("at and inside the horizon there is no number, only a reason", () => {
    for (const fn of [P.timeDilation, P.redshiftFactor, (x) => P.observedWavelength(500e-9, x)]) {
      expect(code(() => fn(1))).toBe("atHorizon");
      for (const x of [0.999, 0.5, 0.01]) expect(code(() => fn(x)), String(x)).toBe("insideHorizon");
      for (const x of [0, -1]) expect(code(() => fn(x)), String(x)).toBe("notPositive");
      for (const x of [NaN, Infinity, "2", null, undefined]) expect(code(() => fn(x)), String(x)).toBe("notNumber");
    }
    expect(code(() => P.observedWavelength(0, 2))).toBe("notPositive");
  });

  test("light bending past the Sun is 1.75 arcseconds; the formula is refused in strong gravity", () => {
    close(P.lightDeflection(K.M_SUN, K.R_SUN), FIX.single.deflectionSunRadians, "radians");
    close((P.lightDeflection(K.M_SUN, K.R_SUN) * 180 * 3600) / Math.PI, FIX.single.deflectionSunArcsec, "arcseconds");
    expect((P.lightDeflection(K.M_SUN, K.R_SUN) * 180 * 3600) / Math.PI).toBeCloseTo(1.75, 2);
    const rs = P.schwarzschildRadius(K.M_SUN);
    expect(code(() => P.lightDeflection(K.M_SUN, 19 * rs))).toBe("notWeakField");
    expect(P.lightDeflection(K.M_SUN, 20 * rs)).toBeCloseTo(0.1, 12);
    expect(code(() => P.lightDeflection(K.M_SUN, -1))).toBe("notPositive");
  });

  test("the longest fall from the horizon and the size of the shadow", () => {
    close(P.longestFallTime(K.M_SUN), FIX.single.fallSunSeconds, "Sun");
    expect(P.longestFallTime(K.M_SUN) * 1e6).toBeCloseTo(15.47, 2);
    expect(P.longestFallTime(P.solarMassesToKg(4.3e6))).toBeCloseTo(66.5, 1);
    for (const [id, ref] of Object.entries(FIX.objects)) close(P.longestFallTime(ref.massKg), ref.fallSeconds, `${id} fall`);
    close(P.SHADOW_TO_HORIZON, FIX.single.shadowToHorizon, "shadow");
  });
});

test.describe("Kepler's third law and orbits", () => {
  test("the grid, in astronomers' units and in SI", () => {
    for (const ref of FIX.kepler) {
      close(P.keplerMassSolar(ref.period, ref.axis), ref.massSolar, `solar ${ref.period} ${ref.axis}`);
      close(P.keplerMass(ref.periodSeconds, ref.axisMetres), ref.massKg, `kg ${ref.period} ${ref.axis}`);
      close(P.keplerPeriod(ref.massKg, ref.axisMetres), ref.periodSeconds, `period ${ref.period} ${ref.axis}`);
    }
  });

  test("the presets: S2 gives about 4 million solar masses, the Earth and Jupiter give one", () => {
    for (const [id, ref] of Object.entries(FIX.orbitPresets)) close(P.keplerMassSolar(ORBIT_PRESETS[id].period, ORBIT_PRESETS[id].axis), ref.massSolar, id);
    const s2 = P.keplerMassSolar(ORBIT_PRESETS.s2.period, ORBIT_PRESETS.s2.axis);
    expect(s2).toBeGreaterThan(4.0e6);
    expect(s2).toBeLessThan(4.5e6);
    expect(s2 / 1e6).toBeCloseTo(4.24, 2);
    expect(P.keplerMassSolar(1, 1)).toBeCloseTo(1, 4);
    expect(P.keplerMassSolar(ORBIT_PRESETS.jupiter.period, ORBIT_PRESETS.jupiter.axis)).toBeCloseTo(1.0, 2);
    // a³/T²: eight times the size at the same period is 512 times the mass.
    close(P.keplerMassSolar(3, 8) / P.keplerMassSolar(3, 1), 512, "a cubed");
    close(P.keplerMassSolar(2, 5) / P.keplerMassSolar(1, 5), 1 / 4, "T squared");
    // The preset's size is 0.125 arcseconds seen from 8.28 kpc, rounded.
    expect(Math.abs(ORBIT_PRESETS.s2.axis - FIX.single.s2AxisAu)).toBeLessThan(10);
  });

  test("invalid orbits", () => {
    for (const [t, a, expected] of [[0, 1, "notPositive"], [1, 0, "notPositive"], [-1, 1, "notPositive"], [1, -3, "notPositive"], [NaN, 1, "notNumber"], [1, Infinity, "notNumber"], ["16", 1000, "notNumber"]]) {
      expect(code(() => P.keplerMassSolar(t, a)), `${t} ${a}`).toBe(expected);
      expect(code(() => P.keplerMass(t, a)), `${t} ${a}`).toBe(expected);
    }
    expect(code(() => P.keplerPeriod(0, 1))).toBe("notPositive");
  });

  test("Kepler's equation against a bracketing root finder, and positions on the ellipse", () => {
    for (const ref of FIX.anomalies) {
      const big = P.eccentricAnomaly(ref.meanAnomaly, ref.e);
      expect(Math.abs(big - ref.eccentricAnomaly), `E for M=${ref.meanAnomaly} e=${ref.e}`).toBeLessThan(1e-11);
      // The solution satisfies the equation itself.
      expect(Math.abs(big - ref.e * Math.sin(big) - ref.meanAnomaly)).toBeLessThan(1e-12);
      const p = P.orbitPosition(ref.meanAnomaly / (2 * Math.PI), ref.e);
      expect(Math.abs(p.x - ref.x), `x ${ref.meanAnomaly} ${ref.e}`).toBeLessThan(1e-10);
      expect(Math.abs(p.y - ref.y), `y ${ref.meanAnomaly} ${ref.e}`).toBeLessThan(1e-10);
      expect(Math.abs(p.r - ref.r), `r ${ref.meanAnomaly} ${ref.e}`).toBeLessThan(1e-10);
    }
  });

  test("an orbit starts at its closest point and is farthest after half a period", () => {
    for (const e of [0, 0.3, 0.88, 0.95]) {
      const near = P.orbitPosition(0, e);
      const far = P.orbitPosition(0.5, e);
      expect(near.r).toBeCloseTo(1 - e, 12);
      expect(far.r).toBeCloseTo(1 + e, 12);
      expect(near.y).toBeCloseTo(0, 12);
      expect(far.x).toBeCloseTo(-1 - e, 12);
      // Every point is on the ellipse: r = distance from the focus.
      for (const phase of [0.1, 0.37, 0.8]) {
        const p = P.orbitPosition(phase, e);
        expect(Math.hypot(p.x, p.y)).toBeCloseTo(p.r, 12);
      }
    }
    for (const bad of [-0.1, 0.96, 1, 2]) expect(code(() => P.orbitPosition(0.2, bad))).toBe("eccentricityRange");
    expect(code(() => P.orbitPosition(NaN, 0.5))).toBe("notNumber");
    expect(code(() => P.eccentricAnomaly(Infinity, 0.5))).toBe("notNumber");
    expect(code(() => P.eccentricAnomaly(1, NaN))).toBe("notNumber");
  });
});

test.describe("Hawking radiation", () => {
  test("temperature, power and lifetime of the named objects", () => {
    for (const [id, ref] of Object.entries(FIX.objects)) {
      close(P.hawkingTemperature(ref.massKg), ref.temperature, `${id} temperature`);
      close(P.hawkingPower(ref.massKg), ref.power, `${id} power (Stefan–Boltzmann reference)`);
      close(P.evaporationTime(ref.massKg), ref.evaporationSeconds, `${id} lifetime (integrated reference)`);
    }
  });

  test("the anchors: 6.2e-8 K and about 2e67 years for one solar mass", () => {
    close(P.hawkingTemperature(K.M_SUN), FIX.single.temperatureSun, "temperature");
    expect(P.hawkingTemperature(K.M_SUN) * 1e8).toBeCloseTo(6.17, 2);
    close(P.secondsToYears(P.evaporationTime(K.M_SUN)), FIX.single.evaporationSunYears, "lifetime");
    expect(P.secondsToYears(P.evaporationTime(K.M_SUN)) / 1e67).toBeCloseTo(2.095, 2);
  });

  test("scaling: temperature as 1/M, power as 1/M², lifetime as M³", () => {
    close(P.hawkingTemperature(1e20) / P.hawkingTemperature(1e21), 10, "temperature");
    close(P.hawkingPower(1e20) / P.hawkingPower(1e21), 100, "power");
    close(P.evaporationTime(1e21) / P.evaporationTime(1e20), 1000, "lifetime");
    // Energy is conserved: the lifetime is M c² / (3 P) for a power that grows as the mass falls.
    close(P.evaporationTime(1e20), (1e20 * K.C ** 2) / (3 * P.hawkingPower(1e20)), "M c² / 3P", 1e-12);
  });

  test("the masses that are as warm as the background, and that would be gone by now", () => {
    close(P.massForTemperature(K.T_CMB), FIX.single.massForCmbTemperatureKg, "as warm as the background");
    close(P.massForLifetime(K.AGE_UNIVERSE_YEARS * K.JULIAN_YEAR), FIX.single.massForAgeOfUniverseKg, "gone by now");
    close(P.hawkingTemperature(P.massForTemperature(2.7255)), 2.7255, "round trip, temperature");
    close(P.evaporationTime(P.massForLifetime(1e17)), 1e17, "round trip, lifetime");
    // Every known black hole is far heavier than both, so it is colder than the background.
    expect(P.hawkingTemperature(P.solarMassesToKg(3))).toBeLessThan(K.T_CMB);
    for (const bad of [0, -1]) {
      expect(code(() => P.massForTemperature(bad))).toBe("notPositive");
      expect(code(() => P.massForLifetime(bad))).toBe("notPositive");
    }
    expect(code(() => P.massForTemperature(NaN))).toBe("notNumber");
  });
});

test("no function ever returns NaN or Infinity for valid input at the ends of its range", () => {
  const values = [
    P.schwarzschildRadius(1), P.schwarzschildRadius(1e42), P.meanDensity(1), P.meanDensity(1e42), P.hawkingTemperature(1), P.hawkingTemperature(1e42), P.hawkingPower(1), P.hawkingPower(1e42),
    P.evaporationTime(1), P.evaporationTime(1e42), P.timeDilation(1 + 1e-12), P.redshiftFactor(1 + 1e-12), P.timeDilation(1e300), P.keplerMassSolar(0.001, 1e6), P.keplerMassSolar(1e6, 0.001),
    P.kerrIsco(1, true), P.kerrIsco(0, false), P.kerrHorizon(1), P.eccentricAnomaly(1e6, 0.95), P.eccentricAnomaly(-1e6, 0.95), P.tidalDistance(1, 2), P.tidalDistance(1e42, 2), P.longestFallTime(1), P.longestFallTime(1e42),
  ];
  for (const [i, value] of values.entries()) expect(Number.isFinite(value), `value ${i}: ${value}`).toBe(true);
  const p = P.orbitPosition(123.456, 0.95);
  expect(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.r)).toBe(true);
});
