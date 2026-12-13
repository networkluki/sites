// Unit tests of the pure modules (no browser). Reference values are hand-checked or
// taken from JPL Horizons, the NASA fact sheets and published almanacs (see comments).
import { expect, test } from "@playwright/test";
import {
  AU_KM,
  C_KM_S,
  J2000,
  JPL_ELEMENTS,
  ceresPosition,
  eclipticToEquatorial,
  equatorialToEcliptic,
  jplElementsAt,
  jplPosition,
  julianDate,
  msFromJulian,
  orbitNormal,
  positionFromElements,
  solveKepler,
  trueAnomaly,
  vec,
  wrap180,
  wrap360,
} from "../orbits.js";
import { BODIES, BODY_BY_ID, INTERIORS, MOON_COUNT_DATE, SATURN_RINGS, SUN_ORBITERS, computedGravity, surfaceGravity } from "../bodies.js";
import { distanceKm, heliocentric, moonOffset, moonOrbitFrame, orbitElements, spinAxis } from "../ephemeris.js";
import { TRAVEL_SPEEDS, ageOnBody, lightSeconds, parseBirthDate, parseWeight, travelSeconds, travelTimes, weightOn } from "../calc.js";
import { auText, dateText, dateTimeText, daysText, durationText, hoursText, kmText, massText, num, scientific, sig } from "../format.js";
import { DEFAULT_SPEED, SPEEDS, advanceTime, clampDate, isoDate, isoTime, parseDateTime, speedById } from "../time.js";
import { TRUE_UNITS_PER_AU, displayRadius, easeInOut, lerpLog, mapHeliocentric, mapSatelliteOffset, toScene, fromScene, trueRadius, visibleDistance, visibleDistanceInverse, visibleRadius, visibleSatelliteDistance } from "../scale.js";
import { CAMERA_DEFAULTS, cameraKey, cameraOffset, clampCamera, dragCamera, flightProgress, lookDirection, pinchCamera, wheelFactor, zoomCamera } from "../camera.js";
import { layoutLabels, overlaps, pickAt } from "../labels.js";
import { createNoise3, fbm, mulberry32, seedFrom } from "../noise.js";
import { BELTS, beltPositions, generateBelt } from "../belts.js";
import { MISSION_BODIES, circularPeriodDays, createFlight, findLaunchWindow, hohmann, meanRadiusAu, phaseNow, planMission, probePosition, synodicDays, transferPath } from "../mission.js";
import { elongation, findEvents, findGreatestElongations, findOppositions } from "../events.js";
import { HILL_FRACTION, MU, jwstPosition, lagrangePoints } from "../lagrange.js";
import { dayLengthHours, gmstDegrees, isDay, season, solarDeclination, subsolarPoint, sunLongitude } from "../seasons.js";
import { COMETS, COMET_BY_ID, cometPosition, elementSet, perihelionAround, periodYears, predictedPerihelion, tailDirection, tailLengthAu } from "../comets.js";
import { DEFAULT_PREFS, parsePrefs, serializePrefs } from "../prefs.js";
import { LANGS, UI, pickLang } from "../i18n.js";
import { FACTS, NAMES, SECTION_SOURCES, SOURCES, TEXT, TOUR } from "../content.js";

const jdOf = (iso) => julianDate(Date.parse(iso));
const isoOfJd = (jd) => new Date(msFromJulian(jd)).toISOString();
const spaces = (s) => s.replace(/[  ]/g, " ");
const daysBetween = (jd, iso) => Math.abs(jd - jdOf(iso));

// JPL Horizons heliocentric states (ICRF, au), from published Horizons output files.
const HORIZONS = {
  emb: ["2026-12-13T00:00:00Z", [0.1607690602093614, 0.8912224761784057, 0.3863260583888199], 0.0003],
  mars: ["2026-12-09T00:00:00Z", [-0.7679518276311825, 1.299303343918678, 0.6166718979726689], 0.001],
  jupiter: ["2026-11-26T00:00:00Z", [-3.802799001342794, 3.391329710771326, 1.546184081982628], 0.01],
  saturn: ["2026-11-26T00:00:00Z", [9.178167363528376, 2.060468554048791, 0.4557892499080378], 0.03],
  uranus: ["2026-11-26T00:00:00Z", [8.732589479329947, 15.94524927920978, 6.859965896749909], 0.02],
  neptune: ["2026-11-26T00:00:00Z", [29.82746634797842, 1.714344191982468, -0.04086996066708123], 0.02],
  pluto: ["2026-11-26T00:00:00Z", [20.1141043185311, -25.82523639725263, -14.11884679199808], 0.02],
};

test.describe("Kepler's equation", () => {
  test("hand-checked solution and tiny residuals for all eccentricities", () => {
    // e = 0.1, M = 0.5 rad: E = 0.55248 (iterate E = M + e sin E by hand).
    expect(solveKepler(0.5, 0.1)).toBeCloseTo(0.5524799869, 9);
    expect(solveKepler(0, 0.5)).toBe(0);
    expect(solveKepler(Math.PI, 0.9)).toBeCloseTo(Math.PI, 12);
    for (const e of [0, 0.0167, 0.2056, 0.5, 0.9, 0.967, 0.995, 0.99999]) {
      for (let k = -20; k <= 20; k += 1) {
        const M = k * 0.37;
        const E = solveKepler(M, e);
        expect(Math.abs(E - e * Math.sin(E) - M), `e=${e} M=${M}`).toBeLessThan(1e-9);
      }
    }
  });

  test("periodic, odd and validated", () => {
    expect(solveKepler(1 + 2 * Math.PI, 0.3)).toBeCloseTo(solveKepler(1, 0.3) + 2 * Math.PI, 12);
    expect(solveKepler(-1.2, 0.6)).toBeCloseTo(-solveKepler(1.2, 0.6), 12);
    expect(() => solveKepler(1, 1)).toThrow(RangeError);
    expect(() => solveKepler(1, -0.1)).toThrow(RangeError);
    expect(() => solveKepler(Number.NaN, 0.1)).toThrow(RangeError);
    expect(trueAnomaly(0, 0.5)).toBe(0);
    expect(trueAnomaly(Math.PI, 0.5)).toBeCloseTo(Math.PI, 12);
  });
});

test.describe("orbits and positions", () => {
  test("Julian dates", () => {
    expect(julianDate(Date.UTC(2000, 0, 1, 12))).toBe(J2000);
    expect(julianDate(0)).toBe(2440587.5);
    expect(msFromJulian(J2000)).toBe(Date.UTC(2000, 0, 1, 12));
    expect(wrap180(190)).toBe(-170);
    expect(wrap180(-180)).toBe(180);
    expect(wrap360(-30)).toBe(330);
  });

  test("Earth is about 0.983 au from the Sun in early January and 1.017 au in early July", () => {
    // NASA Earth fact sheet: perihelion 147.095, aphelion 152.100 million km.
    expect(vec.length(jplPosition("emb", jdOf("2026-01-03T17:00:00Z")))).toBeCloseTo(0.9833, 3);
    expect(vec.length(jplPosition("emb", jdOf("2026-07-06T17:00:00Z")))).toBeCloseTo(1.0167, 3);
    expect(vec.length(jplPosition("emb", jdOf("2026-01-03T17:00:00Z"))) * AU_KM / 1e6).toBeCloseTo(147.1, 0);
    // Table values (JPL Table 1) as copied.
    expect(JPL_ELEMENTS.emb.a[0]).toBe(1.00000261);
    expect(JPL_ELEMENTS.mars.L[1]).toBe(19140.30268499);
  });

  test("approximate positions agree with JPL Horizons", () => {
    for (const [id, [iso, eq, tol]] of Object.entries(HORIZONS)) {
      const reference = equatorialToEcliptic(eq, 23.4392911);
      const ours = jplPosition(id, jdOf(iso));
      expect(vec.length(vec.sub(ours, reference)), id).toBeLessThan(tol);
    }
    // Ceres: two-body propagation of Horizons osculating elements (epoch 2020).
    const ceresRef = equatorialToEcliptic([-0.5077431593719028, 2.282821381875003, 1.180129868396863], 23.4392911);
    expect(vec.length(vec.sub(ceresPosition(jdOf("2026-12-15T00:00:00Z")), ceresRef))).toBeLessThan(0.05);
    const ceresEpoch = equatorialToEcliptic([1.007608869613381, -2.390064275223501, -1.332124522752403], 23.4392911);
    expect(vec.length(vec.sub(ceresPosition(2458849.5), ceresEpoch))).toBeLessThan(1e-6);
  });

  test("orbital periods: JPL mean motions match the fact sheets; Mars/Earth ≈ 1.881", () => {
    const period = (id) => (360 * 36525) / JPL_ELEMENTS[id].L[1];
    expect(period("emb")).toBeCloseTo(365.256, 2);
    expect(period("mars")).toBeCloseTo(686.98, 1);
    expect(period("jupiter")).toBeCloseTo(4332.6, -1);
    expect(BODY_BY_ID.get("mars").periodDays / BODY_BY_ID.get("earth").periodDays).toBeCloseTo(1.8808, 4);
    const el = jplElementsAt("mercury", J2000);
    expect(el.argPeri).toBeCloseTo(77.45779628 - 48.33076593, 8);
    expect(el.M).toBeCloseTo(252.2503235 - 77.45779628, 8);
  });

  test("coordinate transforms round-trip and positions from elements", () => {
    const p = [0.3, -0.7, 0.2];
    const back = equatorialToEcliptic(eclipticToEquatorial(p));
    for (let i = 0; i < 3; i += 1) expect(back[i]).toBeCloseTo(p[i], 12);
    const circular = positionFromElements({ a: 2, e: 0, i: 0, node: 0, argPeri: 0, M: 90 });
    expect(circular[0]).toBeCloseTo(0, 12);
    expect(circular[1]).toBeCloseTo(2, 12);
    expect(orbitNormal(0, 0)).toEqual([0, -0, 1]);
  });

  test("spin poles reproduce the fact-sheet axial tilts", () => {
    for (const id of ["mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto", "ceres"]) {
      const el = orbitElements(id, J2000);
      const tilt = vec.angle(spinAxis(id), orbitNormal(el.i, el.node));
      expect(Math.abs(tilt - BODY_BY_ID.get(id).tiltDeg), id).toBeLessThan(0.6);
    }
    expect(vec.angle(spinAxis("sun"), [0, 0, 1])).toBeCloseTo(7.25, 1);
  });

  test("moons: simplified circular orbits with the fact-sheet radius; Triton is retrograde", () => {
    const jd = jdOf("2026-12-13T00:00:00Z");
    expect(distanceKm("earth", "moon", jd)).toBeCloseTo(384_400, 0);
    expect(vec.length(moonOffset("io", jd)) * AU_KM).toBeCloseTo(421_800, 0);
    expect(vec.dot(moonOrbitFrame("triton").n, spinAxis("neptune"))).toBeLessThan(-0.9);
    expect(vec.dot(moonOrbitFrame("titan").n, spinAxis("saturn"))).toBeGreaterThan(0.99);
    // A full period later the moon is back at the same place.
    const a = moonOffset("europa", jd);
    const b = moonOffset("europa", jd + BODY_BY_ID.get("europa").periodDays);
    expect(vec.length(vec.sub(a, b))).toBeLessThan(1e-10);
    expect(heliocentric("sun", jd)).toEqual([0, 0, 0]);
    expect(() => heliocentric("vulcan", jd)).toThrow(RangeError);
  });
});

test.describe("calculators", () => {
  test("light from the Sun to the Earth (1 au) takes about 8 min 19 s", () => {
    expect(lightSeconds(AU_KM)).toBeCloseTo(499.005, 3);
    expect(durationText(lightSeconds(AU_KM), "en")).toBe("8 min 19 s");
    expect(durationText(lightSeconds(384_400), "en")).toBe("1.3 s");
    expect(durationText(lightSeconds(384_400), "sv")).toBe("1,3 s");
    expect(C_KM_S).toBe(299_792.458);
  });

  test("travel times at constant speed", () => {
    expect(TRAVEL_SPEEDS.map((s) => s.id)).toEqual(["light", "newHorizons", "jet", "car"]);
    const times = Object.fromEntries(travelTimes(384_400).map((t) => [t.id, t.seconds]));
    expect(times.car / 3600).toBeCloseTo(3844, 6); // 384,400 km at 100 km/h
    expect(times.jet / 3600).toBeCloseTo(427.111, 3);
    expect(times.newHorizons / 3600).toBeCloseTo(6.571, 3); // at 58,500 km/h
    expect(durationText(times.car, "en")).toBe("160 days");
    expect(() => travelSeconds(-1, 1)).toThrow(RangeError);
    expect(() => travelSeconds(1, 0)).toThrow(RangeError);
  });

  test("age in planet years and weight from surface gravity", () => {
    const birth = Date.UTC(2000, 0, 1);
    const now = Date.UTC(2026, 0, 1);
    expect(ageOnBody(birth, now, 365.256).years).toBeCloseTo(26.0, 2);
    expect(ageOnBody(birth, now, 686.98).years).toBeCloseTo(13.824, 3); // 9497 days / 686.98
    const mercury = ageOnBody(birth, now, 87.969);
    expect(mercury.years).toBeCloseTo(107.959, 2);
    expect(mercury.daysToNext).toBeCloseTo((108 - mercury.years) * 87.969, 6);
    expect(weightOn(70, 3.7)).toBeCloseTo(26.43, 2); // Mars
    expect(weightOn(70, 23.1)).toBeCloseTo(165, 6); // Jupiter
    expect(weightOn(70, 9.8)).toBe(70);
    expect(() => weightOn(-1, 9.8)).toThrow(RangeError);
    expect(() => ageOnBody(now, birth, 365)).toThrow(RangeError);
  });

  test("input validation for the age tool", () => {
    const now = Date.UTC(2026, 11, 13);
    expect(parseBirthDate("2000-01-01", now)).toEqual({ ms: Date.UTC(2000, 0, 1) });
    expect(parseBirthDate("2023-02-30", now)).toEqual({ error: "format" });
    expect(parseBirthDate("1899-12-31", now)).toEqual({ error: "range" });
    expect(parseBirthDate("2030-01-01", now)).toEqual({ error: "range" });
    expect(parseBirthDate("<script>", now)).toEqual({ error: "format" });
    expect(parseWeight("70")).toEqual({ value: 70 });
    expect(parseWeight("72,5")).toEqual({ value: 72.5 });
    expect(parseWeight("0")).toEqual({ error: "range" });
    expect(parseWeight("501")).toEqual({ error: "range" });
    expect(parseWeight("1e3")).toEqual({ error: "format" });
    expect(parseWeight("abc")).toEqual({ error: "format" });
  });

  test("surface gravity: fact sheet or computed from mass and radius", () => {
    expect(surfaceGravity("mars")).toEqual({ value: 3.7, computed: false });
    const io = surfaceGravity("io");
    expect(io.computed).toBe(true);
    expect(io.value).toBeCloseTo(1.797, 2); // G·8.932e22 kg / (1821.5 km)²
    expect(computedGravity(5.9722e24, 6371)).toBeCloseTo(9.82, 2);
  });
});

test.describe("formatting", () => {
  test("numbers, distances and masses in Swedish and English", () => {
    expect(num(12756, "en")).toBe("12,756");
    expect(spaces(num(12756, "sv"))).toBe("12 756");
    expect(num(0.9833, "sv", 3)).toBe("0,983");
    expect(sig(149.598, "en", 4)).toBe("149.6");
    expect(kmText(149.6e6, "en")).toBe("149.6 million km");
    expect(kmText(4.5e9, "sv")).toBe("4,5 miljarder km");
    expect(spaces(kmText(384_400, "sv"))).toBe("384 400 km");
    expect(auText(1.0167, "en")).toBe("1.017 au");
    expect(auText(1.0167, "sv")).toBe("1,017 AE");
    expect(massText(5.9722e24, "en")).toBe("5.97 × 10²⁴ kg");
    expect(scientific(1.06e16, "sv")).toBe("1,06 × 10¹⁶");
    expect(scientific(9.99e5, "en", 2)).toBe("1.0 × 10⁶");
  });

  test("durations and periods", () => {
    expect(durationText(30, "en")).toBe("30 s");
    expect(durationText(3 * 3600 + 12 * 60, "en")).toBe("3 h 12 min");
    expect(durationText(4 * 86400 + 3 * 3600, "en")).toBe("4 days 3 h");
    expect(durationText(4 * 86400 + 3 * 3600, "sv")).toBe("4 dygn 3 h");
    expect(durationText(16.9 * 365.25 * 86400, "en")).toBe("16.9 years");
    expect(spaces(durationText(1234 * 365.25 * 86400, "sv"))).toBe("1 234 år");
    expect(durationText(-1, "en")).toBe("–");
    expect(hoursText(23.9345, "en")).toBe("23.9 h");
    expect(hoursText(-5832.6, "en")).toBe("243.0 days");
    expect(daysText(60189, "en")).toBe("164.8 years");
  });

  test("dates in UTC", () => {
    const ms = Date.UTC(2026, 11, 13, 12, 5);
    expect(dateText(ms, "en")).toBe("13 December 2026");
    expect(dateText(ms, "sv")).toBe("13 december 2026");
    expect(dateTimeText(ms, "en")).toBe("13 Dec 2026, 12:05 UTC");
    expect(isoDate(ms)).toBe("2026-12-13");
    expect(isoTime(ms)).toBe("12:05");
  });
});

test.describe("simulation clock", () => {
  test("speeds, advancing, reversing and the valid range", () => {
    expect(SPEEDS.map((s) => s.id)).toEqual(["1s", "1h", "1d", "1w", "1mo", "1y"]);
    expect(speedById(DEFAULT_SPEED).seconds).toBe(86_400);
    expect(speedById("nope")).toBeNull();
    const start = Date.UTC(2026, 0, 1);
    expect(advanceTime(start, 0.1, 86_400, 1).ms).toBe(start + 8640 * 1000);
    expect(advanceTime(start, 0.1, 86_400, -1).ms).toBe(start - 8640 * 1000);
    expect(advanceTime(start, 10, 86_400, 1).ms).toBe(start + 0.25 * 86_400 * 1000); // long frames are capped
    expect(advanceTime(Date.UTC(2050, 11, 31), 0.25, 365.25 * 86400, 1)).toEqual({ ms: Date.UTC(2050, 11, 31, 23, 59, 59), limit: "end" });
    expect(advanceTime(Date.UTC(1800, 0, 1, 1), 0.25, 365.25 * 86400, -1).limit).toBe("start");
    expect(clampDate(Number.NaN)).toBe(Date.UTC(1800, 0, 1));
  });

  test("date inputs are parsed strictly as UTC", () => {
    expect(parseDateTime("2026-01-03", "17:30")).toBe(Date.UTC(2026, 0, 3, 17, 30));
    expect(parseDateTime("2026-01-03", "")).toBe(Date.UTC(2026, 0, 3));
    expect(parseDateTime("2026-02-30", "00:00")).toBeNull();
    expect(parseDateTime("1799-12-31", "00:00")).toBeNull();
    expect(parseDateTime("2051-01-01", "00:00")).toBeNull();
    expect(parseDateTime("2026-01-03", "25:00")).toBeNull();
    expect(parseDateTime("<img>", "00:00")).toBeNull();
  });
});

test.describe("scale mapping", () => {
  test("visible scale compresses distances and enlarges radii; true scale is linear", () => {
    expect(visibleDistance(0)).toBe(0);
    expect(visibleDistance(1)).toBeLessThan(visibleDistance(1.5));
    expect(visibleDistanceInverse(visibleDistance(30))).toBeCloseTo(30, 9);
    expect(visibleDistance(30) / visibleDistance(1)).toBeLessThan(4); // compressed (true ratio 30)
    expect(visibleRadius(6378)).toBeCloseTo(1.06, 2);
    expect(visibleRadius(71_492) / visibleRadius(6378)).toBeCloseTo(2.63, 1); // true ratio 11.2
    expect(trueRadius(AU_KM)).toBe(TRUE_UNITS_PER_AU);
    expect(displayRadius(6378, 0)).toBeCloseTo(visibleRadius(6378), 12);
    expect(displayRadius(6378, 1)).toBeCloseTo(trueRadius(6378), 12);
    expect(lerpLog(1, 100, 0.5)).toBeCloseTo(10, 9);
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBe(0.5);
  });

  test("mapping keeps directions; moons stay outside the enlarged planet", () => {
    const p = [3, 4, 0];
    const v = mapHeliocentric(p, 0);
    expect(v[0] / v[1]).toBeCloseTo(0.75, 12);
    expect(vec.length(mapHeliocentric(p, 1))).toBeCloseTo(50, 9);
    expect(toScene([1, 2, 3])).toEqual([1, 3, -2]);
    expect(fromScene(toScene([1, 2, 3]))).toEqual([1, 2, 3]);
    for (const moon of BODIES.filter((b) => b.orbit)) {
      const parent = BODY_BY_ID.get(moon.parent);
      const d = visibleSatelliteDistance(moon.orbit.aKm, parent.diameterKm / 2, moon.diameterKm / 2);
      expect(d, moon.id).toBeGreaterThan(visibleRadius(parent.diameterKm / 2) + visibleRadius(moon.diameterKm / 2));
    }
    const offset = mapSatelliteOffset([384_400 / AU_KM, 0, 0], 6378, 1737, 1);
    expect(offset[0]).toBeCloseTo((384_400 / AU_KM) * TRUE_UNITS_PER_AU, 12);
  });
});

test.describe("camera, labels and picking", () => {
  test("orbit camera: clamping, keys, drag, pinch, wheel and flights", () => {
    const limits = { minZoom: 1.4, maxZoom: 100 };
    const c = clampCamera({ ...CAMERA_DEFAULTS, zoom: 1e9, pitch: 5 }, limits);
    expect(c.zoom).toBe(100);
    expect(c.pitch).toBeLessThan(Math.PI / 2);
    expect(cameraKey(c, "ArrowLeft", limits).yaw).not.toBe(c.yaw);
    expect(cameraKey(c, "+", limits).zoom).toBeLessThan(c.zoom);
    expect(cameraKey(c, "x", limits)).toBeNull();
    expect(zoomCamera({ ...c, zoom: 2 }, 0.1, limits).zoom).toBe(1.4);
    expect(pinchCamera({ ...c, zoom: 10 }, 2, limits).zoom).toBe(5);
    expect(dragCamera({ ...c, yaw: 0 }, 100, 0, limits).yaw).toBeCloseTo(-0.6, 9);
    expect(wheelFactor(1e6)).toBeCloseTo(Math.E, 9);
    expect(flightProgress(0, 1000)).toBe(0);
    expect(flightProgress(500, 1000)).toBe(0.5);
    expect(flightProgress(2000, 1000)).toBe(1);
    expect(flightProgress(10, 0)).toBe(1);
    const o = cameraOffset(0, 0, 5);
    expect(o[2]).toBeCloseTo(5, 12);
    expect(vec.length(lookDirection(0.3, 0.2))).toBeCloseTo(1, 12);
  });

  test("labels do not overlap and stay inside the view", () => {
    const items = [
      { id: "a", x: 100, y: 100, width: 60, height: 18, visible: true },
      { id: "b", x: 102, y: 101, width: 60, height: 18, visible: true },
      { id: "c", x: 104, y: 99, width: 60, height: 18, visible: true },
      { id: "d", x: 105, y: 102, width: 60, height: 18, visible: true },
      { id: "e", x: 103, y: 100, width: 60, height: 18, visible: true },
      { id: "off", x: 5000, y: 100, width: 60, height: 18, visible: true },
      { id: "hidden", x: 300, y: 300, visible: false },
    ];
    const placed = layoutLabels(items, { width: 400, height: 300 });
    expect(placed.has("a")).toBe(true);
    expect(placed.has("off")).toBe(false);
    expect(placed.has("hidden")).toBe(false);
    expect(placed.size).toBeLessThan(6);
    const rects = [...placed.entries()].map(([id, p]) => ({ x: p.x, y: p.y, w: 60, h: 18, id }));
    for (let i = 0; i < rects.length; i += 1) for (let j = i + 1; j < rects.length; j += 1) expect(overlaps(rects[i], rects[j])).toBe(false);
  });

  test("picking prefers what is under the pointer and nearest the camera", () => {
    const candidates = [
      { id: "far", x: 50, y: 50, r: 30, depth: 100 },
      { id: "near", x: 55, y: 50, r: 10, depth: 10 },
      { id: "dot", x: 200, y: 200, r: 0.2, depth: 5 },
    ];
    expect(pickAt(candidates, 55, 52)).toBe("near");
    expect(pickAt(candidates, 30, 50)).toBe("far");
    expect(pickAt(candidates, 208, 205)).toBe("dot"); // small bodies get a 14 px target
    expect(pickAt(candidates, 400, 400)).toBeNull();
  });
});

test.describe("noise and belts", () => {
  test("seeded noise is deterministic and bounded", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(seedFrom("earth")).toBe(seedFrom("earth"));
    expect(seedFrom("earth")).not.toBe(seedFrom("mars"));
    const n = createNoise3(7);
    for (let i = 0; i < 500; i += 1) {
      const v = fbm(n, i * 0.37, i * 0.11, i * 0.53, 5);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(n(1.5, 2.5, 3.5)).toBe(createNoise3(7)(1.5, 2.5, 3.5));
  });

  test("belt particles stay in their belts", () => {
    for (const spec of Object.values(BELTS)) {
      const elements = generateBelt(spec);
      expect(generateBelt(spec)).toEqual(elements);
      const pos = beltPositions(elements, jdOf("2026-12-13T00:00:00Z"));
      for (let k = 0; k < spec.count; k += 97) {
        const r = Math.hypot(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
        expect(r).toBeGreaterThan(spec.aMin * (1 - spec.eMax) - 1e-9);
        expect(r).toBeLessThan(spec.aMax * (1 + spec.eMax) + 1e-9);
      }
    }
  });
});

test.describe("mission planner (Hohmann transfer)", () => {
  test("Earth → Mars: about 259 days, 44° phase angle, 780-day synodic period", () => {
    const h = hohmann(meanRadiusAu("earth"), meanRadiusAu("mars"));
    expect(h.transferDays).toBeGreaterThan(258);
    expect(h.transferDays).toBeLessThan(260);
    expect(h.phaseDeg).toBeCloseTo(44.3, 0);
    expect(h.dvDepart).toBeCloseTo(2.94, 1);
    expect(h.dvArrive).toBeCloseTo(2.65, 1);
    expect(h.outward).toBe(true);
    expect(synodicDays(365.256, 686.98)).toBeCloseTo(779.9, 0);
    expect(circularPeriodDays(1)).toBeCloseTo(365.25, 0);
    const venus = hohmann(1, 0.723);
    expect(venus.outward).toBe(false);
    expect(venus.phaseDeg).toBeLessThan(0); // Venus must be behind the Earth at launch
    expect(() => hohmann(1, 1)).toThrow(RangeError);
    expect(() => synodicDays(1, 1)).toThrow(RangeError);
    expect(MISSION_BODIES).toEqual(["mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune"]);
  });

  test("launch windows are found in the simulated positions", () => {
    const from = jdOf("2026-12-13T00:00:00Z");
    const w1 = findLaunchWindow("earth", "mars", from);
    const phase = hohmann(meanRadiusAu("earth"), meanRadiusAu("mars")).phaseDeg;
    expect(Math.abs(wrap180(phaseNow("earth", "mars", w1) - phase))).toBeLessThan(0.01);
    expect(isoOfJd(w1) > "2028-11-01" && isoOfJd(w1) < "2029-02-28").toBe(true);
    const w2 = findLaunchWindow("earth", "mars", w1 + 1);
    expect(w2 - w1).toBeGreaterThan(700); // about one synodic period later
    expect(w2 - w1).toBeLessThan(850);
    expect(findLaunchWindow("uranus", "neptune", from)).toBeNull(); // synodic period ≈ 171 years
  });

  test("the probe follows the transfer ellipse from the origin's to the destination's orbit", () => {
    const plan = planMission("earth", "mars", jdOf("2026-12-13T00:00:00Z"));
    const flight = createFlight(plan, plan.windowJd);
    expect(probePosition(flight, flight.launchJd - 1)).toBeNull();
    const start = probePosition(flight, flight.launchJd);
    expect(vec.length(start)).toBeCloseTo(plan.r1, 9);
    expect(vec.angle(start, heliocentric("earth", flight.launchJd))).toBeLessThan(0.1);
    const mid = probePosition(flight, flight.launchJd + plan.transferDays / 2);
    expect(vec.length(mid)).toBeGreaterThan(plan.r1);
    expect(vec.length(mid)).toBeLessThan(plan.r2);
    const end = probePosition(flight, flight.arrivalJd + 100);
    expect(vec.length(end)).toBeCloseTo(plan.r2, 6);
    expect(vec.angle(start, end)).toBeCloseTo(180, 4);
    expect(transferPath(flight, 16)).toHaveLength(17);
  });
});

test.describe("events finder (validated against published dates)", () => {
  test("oppositions of Mars, Jupiter and Saturn", () => {
    const mars = findOppositions("mars", jdOf("2024-06-01T00:00:00Z"), jdOf("2027-06-01T00:00:00Z"));
    expect(mars).toHaveLength(2);
    expect(daysBetween(mars[0].jd, "2025-01-16T12:00:00Z")).toBeLessThan(1); // Sky at Night, timeanddate
    expect(daysBetween(mars[1].jd, "2027-02-19T12:00:00Z")).toBeLessThan(1);
    const jupiter = findOppositions("jupiter", jdOf("2025-06-01T00:00:00Z"), jdOf("2026-06-01T00:00:00Z"));
    expect(daysBetween(jupiter[0].jd, "2026-01-10T08:00:00Z")).toBeLessThan(1); // NAOJ
    const saturn = findOppositions("saturn", jdOf("2025-06-01T00:00:00Z"), jdOf("2026-12-01T00:00:00Z"));
    expect(saturn.map((e) => isoOfJd(e.jd).slice(0, 10))).toEqual(["2025-09-21", "2026-10-04"]); // NAOJ
  });

  test("greatest elongations of Mercury and Venus (NAOJ 2026)", () => {
    const venus = findGreatestElongations("venus", jdOf("2026-01-01T00:00:00Z"), jdOf("2026-12-31T00:00:00Z"));
    expect(venus).toHaveLength(1);
    expect(daysBetween(venus[0].jd, "2026-08-15T06:00:00Z")).toBeLessThan(1);
    expect(venus[0].side).toBe("east");
    expect(venus[0].angle).toBeCloseTo(45.88, 0); // 45° 53′
    const mercury = findGreatestElongations("mercury", jdOf("2026-01-01T00:00:00Z"), jdOf("2026-12-31T00:00:00Z"));
    // NAOJ gives JST (UTC+9) dates; compare at the JST date's start.
    const expected = [
      ["2026-02-20", "east", 18.12],
      ["2026-04-04", "west", 27.82],
      ["2026-06-16", "east", 24.52],
      ["2026-08-02", "west", 19.47],
      ["2026-10-12", "east", 25.17],
      ["2026-11-21", "west", 19.62],
    ];
    expect(mercury).toHaveLength(6);
    mercury.forEach((e, i) => {
      const [date, side, angle] = expected[i];
      expect(daysBetween(e.jd, `${date}T00:00:00+09:00`), date).toBeLessThan(1.5);
      expect(e.side).toBe(side);
      expect(Math.abs(e.angle - angle), date).toBeLessThan(0.3);
    });
    expect(elongation("venus", jdOf("2026-08-15T06:00:00Z")).side).toBe("east");
  });

  test("findEvents merges, sorts and respects the end of the valid range", () => {
    const events = findEvents(jdOf("2026-12-13T00:00:00Z"), 1100);
    for (let i = 1; i < events.length; i += 1) expect(events[i].jd).toBeGreaterThanOrEqual(events[i - 1].jd);
    expect(events.some((e) => e.type === "opposition" && e.body === "mars")).toBe(true);
    expect(new Set(events.map((e) => e.body))).toEqual(new Set(["mercury", "venus", "mars", "jupiter", "saturn"]));
    expect(findEvents(jdOf("2050-12-30T00:00:00Z"), 1100, jdOf("2050-12-31T00:00:00Z")).length).toBeLessThan(2);
    expect(findEvents(10, 10, 5)).toEqual([]);
  });
});

test.describe("comets", () => {
  test("Halley: perihelion on 9 February 1986, next one in 2061 (NASA: 28 July 2061)", () => {
    const t = jdOf("1986-02-09T11:00:00Z");
    const r = (d) => vec.length(cometPosition("halley", t + d));
    expect(r(0)).toBeLessThan(r(-1));
    expect(r(0)).toBeLessThan(r(1));
    expect(r(0)).toBeCloseTo(0.5871, 4);
    const next = predictedPerihelion("halley", jdOf("2026-01-01T00:00:00Z"));
    expect(isoOfJd(next).slice(0, 4)).toBe("2061");
    expect(daysBetween(next, "2061-07-28T00:00:00Z")).toBeLessThan(30);
    expect(perihelionAround("halley", Date.UTC(2026, 0, 1))).toEqual({ last: "1986-02-09", next: "2061-07-28" });
    expect(periodYears(elementSet(COMET_BY_ID.get("halley"), t))).toBeCloseTo(76, 0);
  });

  test("Hale-Bopp near 0.914 au on 1 April 1997; robust at high eccentricity", () => {
    expect(vec.length(cometPosition("haleBopp", jdOf("1997-04-01T03:00:00Z")))).toBeCloseTo(0.9142, 3);
    for (let year = 1800; year <= 2050; year += 5) {
      for (const comet of COMETS) {
        const p = cometPosition(comet.id, jdOf(`${year}-06-01T00:00:00Z`));
        expect(p.every(Number.isFinite), `${comet.id} ${year}`).toBe(true);
      }
    }
    expect(() => cometPosition("nope", J2000)).toThrow(RangeError);
  });

  test("tails point away from the Sun and grow near perihelion", () => {
    expect(tailLengthAu(5)).toBe(0);
    expect(tailLengthAu(0.6)).toBeGreaterThan(tailLengthAu(1.5));
    expect(tailLengthAu(1.5)).toBeGreaterThan(tailLengthAu(3));
    expect(tailLengthAu(0.01)).toBe(0.6);
    expect(tailDirection([2, 0, 0])).toEqual([1, 0, 0]);
  });
});

test.describe("Lagrange points and seasons", () => {
  test("L1/L2 about 1.5 million km from Earth; L4/L5 60° ahead and behind", () => {
    expect(MU).toBeCloseTo(3.04e-6, 7);
    const earth = heliocentric("earth", jdOf("2026-12-13T00:00:00Z"));
    const L = lagrangePoints(earth);
    const km = (p) => vec.length(vec.sub(p, earth)) * AU_KM;
    expect(km(L.L1) / 1e6).toBeCloseTo(1.48, 1);
    expect(km(L.L2) / 1e6).toBeCloseTo(1.48, 1);
    expect(vec.angle(L.L4, earth)).toBeCloseTo(60, 6);
    expect(vec.angle(L.L5, earth)).toBeCloseTo(60, 6);
    expect(vec.angle(L.L3, earth)).toBeCloseTo(180, 6);
    expect(HILL_FRACTION).toBeCloseTo(0.01, 3);
    expect(km(jwstPosition(earth, J2000)) / 1e6).toBeGreaterThan(1);
  });

  test("the Sun's declination at the 2026 equinox and solstices", () => {
    // timeanddate.com / US National Weather Service: 20 Mar 14:46, 21 Jun 08:24, 21 Dec 20:50 UTC.
    expect(Math.abs(solarDeclination(jdOf("2026-03-20T14:46:00Z")))).toBeLessThan(0.05);
    expect(solarDeclination(jdOf("2026-06-21T08:24:00Z"))).toBeCloseTo(23.44, 2);
    expect(solarDeclination(jdOf("2026-12-21T20:50:00Z"))).toBeCloseTo(-23.44, 2);
    expect(sunLongitude(jdOf("2026-06-21T08:24:00Z"))).toBeCloseTo(90, 1);
    expect(season(45, "north")).toBe("spring");
    expect(season(100, "north")).toBe("summer");
    expect(season(100, "south")).toBe("winter");
    expect(season(300, "south")).toBe("summer");
  });

  test("day length, GMST and the subsolar point", () => {
    expect(dayLengthHours(0, 23.44)).toBeCloseTo(12, 9);
    expect(dayLengthHours(60, 23.44)).toBeCloseTo(18.49, 1);
    expect(dayLengthHours(70, 23.44)).toBe(24);
    expect(dayLengthHours(70, -23.44)).toBe(0);
    expect(gmstDegrees(J2000)).toBeCloseTo(280.46, 2); // USNO: GMST = 18.697375 h at J2000.0
    const sub = subsolarPoint(jdOf("2026-03-20T12:00:00Z"));
    expect(Math.abs(sub.lat)).toBeLessThan(0.1);
    expect(sub.lon).toBeGreaterThan(1); // the Sun crosses Greenwich a few minutes after 12:00 UTC in March
    expect(sub.lon).toBeLessThan(3);
    expect(isDay(sub.lat, sub.lon, sub)).toBe(true);
    expect(isDay(-sub.lat, sub.lon + 180, sub)).toBe(false);
  });
});

test.describe("preferences", () => {
  test("valid, partial, corrupt and hostile stored preferences", () => {
    expect(parsePrefs(null)).toEqual({ prefs: { ...DEFAULT_PREFS }, corrupt: false });
    expect(parsePrefs('{"scale":"true","labels":false,"speed":"1y"}').prefs).toEqual({ ...DEFAULT_PREFS, scale: "true", labels: false, speed: "1y" });
    expect(parsePrefs("{oops")).toEqual({ prefs: { ...DEFAULT_PREFS }, corrupt: true });
    expect(parsePrefs("[1,2]").corrupt).toBe(true);
    expect(parsePrefs('{"scale":"<img src=x>","orbits":"yes","speed":"warp"}').prefs).toEqual({ ...DEFAULT_PREFS });
    expect(JSON.parse(serializePrefs({ ...DEFAULT_PREFS, extra: "x" }))).toEqual({ ...DEFAULT_PREFS });
  });
});

test.describe("i18n completeness", () => {
  const sameShape = (a, b, path) => {
    expect(typeof a, path).toBe(typeof b);
    if (typeof a === "function") {
      expect(a.length, path).toBe(b.length);
      const args = Array.from({ length: a.length }, (_, i) => (i === 1 ? "east" : "X"));
      expect(typeof a(...args), path).toBe("string");
      expect(a(...args).length, path).toBeGreaterThan(0);
    } else if (a && typeof a === "object") {
      expect(Object.keys(a).sort(), path).toEqual(Object.keys(b).sort());
      for (const key of Object.keys(a)) sameShape(a[key], b[key], `${path}.${key}`);
    } else {
      expect(String(a).trim().length, path).toBeGreaterThan(0);
    }
  };

  test("every UI key exists in both languages with the same type", () => {
    expect(LANGS).toEqual(["sv", "en"]);
    sameShape(UI.sv, UI.en, "UI");
    // Swedish is written natively, not left in English.
    expect(UI.sv.title).toBe("Solsystemet i 3D");
    expect(UI.en.title).toBe("Solar system 3D");
    expect(UI.sv.play).not.toBe(UI.en.play);
    for (const s of SPEEDS) expect(UI.sv.speeds[s.id] && UI.en.speeds[s.id]).toBeTruthy();
  });

  test("names, facts, texts and the tour are complete in both languages", () => {
    const ids = [...BODIES.map((b) => b.id), ...COMETS.map((c) => c.id)];
    for (const id of ids) {
      expect(NAMES[id]?.sv && NAMES[id]?.en, id).toBeTruthy();
      expect(FACTS[id]?.sv && FACTS[id]?.en, id).toBeTruthy();
      expect(FACTS[id].sources.length, id).toBeGreaterThan(0);
    }
    for (const [key, pair] of Object.entries(TEXT)) {
      expect(pair.sv.length, key).toBe(pair.en.length);
      expect(pair.sv.every((p) => p.length > 20) && pair.en.every((p) => p.length > 20), key).toBe(true);
    }
    for (const id of TOUR) expect(ids).toContain(id);
  });

  test("language choice: stored value, then browser language, then English", () => {
    expect(pickLang("sv", ["en-GB"])).toBe("sv");
    expect(pickLang("en", ["sv-SE"])).toBe("en");
    expect(pickLang("xx", ["sv-SE"])).toBe("sv");
    expect(pickLang(null, ["de-DE", "sv"])).toBe("sv");
    expect(pickLang("<img src=x>", ["de-DE"])).toBe("en");
    expect(pickLang(undefined, [])).toBe("en");
  });
});

test.describe("data integrity", () => {
  test("sources are unique, https and all cited", () => {
    const ids = new Set(SOURCES.map((s) => s.id));
    expect(ids.size).toBe(SOURCES.length);
    expect(new Set(SOURCES.map((s) => s.url)).size).toBe(SOURCES.length);
    for (const s of SOURCES) {
      expect(new URL(s.url).protocol, s.id).toBe("https:");
      expect(["orbits", "facts", "other"]).toContain(s.group);
    }
    const cited = new Set([...Object.values(SECTION_SOURCES).flat(), ...Object.values(FACTS).flatMap((f) => f.sources), ...BODIES.flatMap((b) => b.sources), ...Object.values(INTERIORS).flatMap((i) => i.sources), "horizons"]);
    for (const id of cited) expect(ids.has(id), `${id} is not defined`).toBe(true);
    for (const id of ids) expect(cited.has(id), `${id} is never cited`).toBe(true);
  });

  test("fact-sheet values as copied (NASA Planetary Fact Sheet, 18 March 2025)", () => {
    expect(MOON_COUNT_DATE).toBe("2025-03-18");
    const moons = Object.fromEntries(BODIES.filter((b) => b.kind !== "moon" && b.moons !== null).map((b) => [b.id, b.moons]));
    expect(moons).toEqual({ mercury: 0, venus: 0, earth: 1, mars: 2, ceres: 0, jupiter: 95, saturn: 274, uranus: 28, neptune: 16, pluto: 5 });
    const gravity = Object.fromEntries(["mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"].map((id) => [id, BODY_BY_ID.get(id).gravity]));
    expect(gravity).toEqual({ mercury: 3.7, venus: 8.9, earth: 9.8, mars: 3.7, jupiter: 23.1, saturn: 9.0, uranus: 8.7, neptune: 11.0, pluto: 0.7 });
    expect(BODY_BY_ID.get("jupiter").diameterKm).toBe(142_984);
    expect(BODY_BY_ID.get("pluto").tiltDeg).toBe(119.51);
    expect(SATURN_RINGS.bOuter).toBeLessThan(SATURN_RINGS.aInner); // Cassini Division
    expect(SATURN_RINGS.aInner).toBeLessThan(SATURN_RINGS.encke);
  });

  test("interior layers grow outwards and end at the planet's mean radius", () => {
    expect(Object.keys(INTERIORS)).toEqual(["mercury", "earth", "mars"]);
    expect(INTERIORS.earth.layers).toEqual([["innerCore", 1221], ["outerCore", 3485], ["mantle", 6341], ["crust", 6371]]);
    expect(INTERIORS.mars.layers[0]).toEqual(["core", 1830]);
    expect(INTERIORS.mercury.layers[0][1] / INTERIORS.mercury.layers[1][1]).toBeCloseTo(0.85, 2); // NASA: about 85% of the radius
    for (const [id, { layers }] of Object.entries(INTERIORS)) {
      for (let i = 1; i < layers.length; i += 1) expect(layers[i][1], id).toBeGreaterThan(layers[i - 1][1]);
      expect(Math.abs(layers[layers.length - 1][1] - BODY_BY_ID.get(id).diameterKm / 2) / layers[layers.length - 1][1], id).toBeLessThan(0.01);
      for (const [layer] of layers) expect(UI.sv.layers[layer] && UI.en.layers[layer], layer).toBeTruthy();
    }
  });

  test("every body is complete and consistent", () => {
    for (const body of BODIES) {
      expect(body.diameterKm > 0 && body.massKg > 0, body.id).toBe(true);
      expect(Number.isFinite(body.rotationHours), body.id).toBe(true);
      expect(/^#[0-9a-f]{6}$/.test(body.color), body.id).toBe(true);
      expect(body.sources.length, body.id).toBeGreaterThan(0);
      if (body.kind === "moon") {
        expect(BODY_BY_ID.has(body.parent), body.id).toBe(true);
        expect(body.orbit.periodDays).toBe(body.periodDays);
        expect(body.orbit.aKm).toBe(body.distanceKm);
      }
    }
    expect(SUN_ORBITERS).toHaveLength(10);
  });
});
