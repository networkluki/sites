import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import {
  ATM_PA,
  absolutePressure,
  adiabaticPressureRatio,
  adiabaticTemperature,
  buoyancyRatio,
  cabinVolume,
  circleArea,
  crackScenario,
  depthPanel,
  fillTime,
  force,
  gaugePressure,
  hullAreas,
  hullDesign,
  jetSpeed,
  loadPercent,
  noaaRuleAtm,
  orificeFlow,
  peakStress,
  pressureUnits,
  ratioForPressure,
  thinWallStress,
  tonnesForce,
} from "../physics.js";
import { dateText, durationText, flowText, forceText, num, parseIsoDate, pressureText, sig, speedText, temperatureText } from "../format.js";
import {
  DIMENSIONS,
  DIVES,
  PARTS,
  PART_IDS,
  PHASES,
  PIECES,
  SPEEDS,
  advanceReplay,
  anchorPosition,
  collapseFactor,
  debrisPosition,
  diveStatus,
  explodedPosition,
  phaseAt,
  replayMs,
  replaySeconds,
  separation,
  shakeAmplitude,
  speedById,
  waterFill,
} from "../model.js";
import { ORBIT_DEFAULTS, applyKey, cameraPosition, clampOrbit, createOrbit, drag, pinch, rotate, zoom } from "../orbit.js";
import { LANGS, UI, pickLang } from "../i18n.js";
import * as CONTENT from "../content.js";

const { MATERIALS, MATERIAL_TEXT, MEMORIAL, PART_INFO, PRESETS, REPORTS, SECTION_SOURCES, SOURCES, TEXT, TIMELINE } = CONTENT;

const URL = "/sites/titan-explained/";
const KEY_LANG = "sites.titan-explained.lang";
const HTML = readFileSync(new globalThis.URL("../index.html", import.meta.url), "utf8");
const spaces = (s) => s.replace(/\s/g, " ");

// ---------------- Unit tests: physics ----------------

test.describe("physics (hand-checked values)", () => {
  test("hydrostatic pressure: ρ·g·h with ρ = 1025 kg/m³", () => {
    expect(gaugePressure(0)).toBe(0);
    expect(gaugePressure(10)).toBeCloseTo(100_518.16, 1); // 1025 × 9.80665 × 10
    expect(gaugePressure(3350)).toBeCloseTo(33_673_584.44, 1);
    expect(absolutePressure(0)).toBe(ATM_PA);
    // NOAA: about one atmosphere per 10 m.
    expect(absolutePressure(10) / ATM_PA).toBeCloseTo(noaaRuleAtm(10), 1);
    expect(noaaRuleAtm(3350)).toBe(336);
    expect(Math.abs(absolutePressure(3800) / ATM_PA - noaaRuleAtm(3800)) / noaaRuleAtm(3800)).toBeLessThan(0.01);
    const u = pressureUnits(1e5);
    expect(u.bar).toBe(1);
    expect(u.mpa).toBe(0.1);
    expect(u.psi).toBeCloseTo(14.5038, 3);
    expect(u.atm).toBeCloseTo(0.98692, 4);
  });

  test("load relative to the advertised 4,000 m rating", () => {
    expect(loadPercent(4000, 4000)).toBeCloseTo(100, 10);
    expect(loadPercent(3350, 4000)).toBeCloseTo(83.75, 10);
    expect(loadPercent(0, 4000)).toBe(0);
    expect(() => loadPercent(100, 0)).toThrow(RangeError);
  });

  test("areas and forces", () => {
    expect(circleArea(0.38)).toBeCloseTo(0.1134115, 6); // π·0.19²
    expect(force(2, 3)).toBe(6);
    expect(tonnesForce(9806.65)).toBeCloseTo(1, 10);
    const areas = hullAreas(DIMENSIONS);
    expect(areas.cylinder).toBeCloseTo(12.62166, 4); // 2π·0.837·2.4
    expect(areas.dome).toBeCloseTo(3.95117, 4); // 2π·0.793²
    expect(areas.total).toBeCloseTo(20.52401, 4);
    expect(areas.domeProjected).toBeCloseTo(1.97559, 4); // π·0.793²
    expect(cabinVolume(DIMENSIONS)).toBeCloseTo(5.30004, 4); // π·0.71²·2.4 + 4/3·π·0.71³
    const panel = depthPanel(3350, DIMENSIONS);
    expect(panel.viewportForce).toBeCloseTo(3_818_971.5, 0);
    expect(tonnesForce(panel.viewportForce)).toBeCloseTo(389.43, 2);
    expect(panel.domeForce / 1e6).toBeCloseTo(66.525, 3);
    expect(panel.hullForce / 1e6).toBeCloseTo(691.117, 3);
    expect(panel.load).toBeCloseTo(83.75, 10);
  });

  test("adiabatic compression T₂ = T₁·(V₁/V₂)^(γ−1)", () => {
    expect(adiabaticTemperature(288.15, 1)).toBe(288.15);
    expect(adiabaticTemperature(288.15, 10)).toBeCloseTo(723.80, 2); // 288.15 × 10^0.4
    expect(adiabaticTemperature(300, 32, 1.5)).toBeCloseTo(1697.06, 2); // 300 × √32
    expect(adiabaticPressureRatio(10)).toBeCloseTo(25.1189, 4); // 10^1.4
    expect(ratioForPressure(adiabaticPressureRatio(7))).toBeCloseTo(7, 10);
    expect(() => adiabaticTemperature(288, 0.5)).toThrow(RangeError);
    expect(() => adiabaticTemperature(-1, 2)).toThrow(RangeError);
    expect(() => adiabaticTemperature(288, Number.NaN)).toThrow(RangeError);
  });

  test("leak: jet speed, flow and fill time", () => {
    expect(jetSpeed(1e6, 1000)).toBeCloseTo(44.7214, 4); // √2000
    expect(jetSpeed(0)).toBe(0);
    const dp = gaugePressure(3350);
    expect(jetSpeed(dp)).toBeCloseTo(256.329, 3);
    expect(orificeFlow(0.01, dp)).toBeCloseTo(0.0120792, 7); // 0.6 · π·0.005² · 256.33
    expect(orificeFlow(0.01, 1e6, 0.6, 1000)).toBeCloseTo(0.6 * circleArea(0.01) * 44.7214, 7);
    expect(fillTime(4, 0.0120792)).toBeCloseTo(331.147, 2);
    expect(fillTime(1, 0)).toBe(Infinity);
    expect(fillTime(0, 0)).toBe(0);
    const r = crackScenario({ depth: 3350, holeDiameter: 0.01, cabinVolume: 4, viewportDiameter: 0.38 });
    expect(r.deltaP).toBeCloseTo(dp, 6);
    expect(r.fillTime).toBeCloseTo(331.147, 2);
    expect(r.viewportForce).toBeCloseTo(3_818_971.5, 0);
    expect(() => jetSpeed(-1)).toThrow(RangeError);
    expect(() => crackScenario({ depth: -5, holeDiameter: 0.01, cabinVolume: 4, viewportDiameter: 0.38 })).toThrow(RangeError);
  });

  test("Lamé and thin-wall hull stresses", () => {
    expect(peakStress("sphere", 1e6, 1, 1.1)).toBeCloseTo(6_031_722, 0); // 3·1.331/(2·0.331) MPa
    expect(peakStress("cylinder", 1e6, 1, 1.1)).toBeCloseTo(11_523_810, 0); // 2·1.21/0.21 MPa
    expect(thinWallStress("sphere", 1e6, 1.05, 0.1)).toBeCloseTo(5.25e6, 6);
    expect(thinWallStress("cylinder", 1e6, 1.05, 0.1) / thinWallStress("sphere", 1e6, 1.05, 0.1)).toBeCloseTo(2, 10);
    // A very thin wall approaches the membrane formula.
    expect(peakStress("sphere", 1e6, 1, 1.001) / thinWallStress("sphere", 1e6, 1.0005, 0.001)).toBeCloseTo(1, 2);
    expect(() => peakStress("cube", 1e6, 1, 1.1)).toThrow(RangeError);
    expect(() => peakStress("sphere", 1e6, 1, 1)).toThrow(RangeError);
    expect(() => thinWallStress("sphere", 1e6, 1, 0)).toThrow(RangeError);
  });

  test("buoyancy ratio and complete hull designs", () => {
    expect(buoyancyRatio("sphere", 0.75, 0.84, 4430)).toBeCloseTo(1.24567, 4);
    expect(buoyancyRatio("cylinder", 0.71, 0.837, 1550)).toBeCloseTo(0.42408, 4);
    const titanium = hullDesign({ shape: "sphere", innerRadius: 0.75, thickness: 0.09, density: 4430, yieldStrength: 828e6 }, 10_935);
    expect(titanium.stress / 1e6).toBeCloseTo(572.0, 0);
    expect(titanium.yieldFraction).toBeCloseTo(0.6909, 3);
    const composite = hullDesign({ shape: "cylinder", innerRadius: 0.71, thickness: 0.127, density: 1550, yieldStrength: null }, 3350);
    expect(composite.stress / 1e6).toBeCloseTo(240.15, 1);
    expect(composite.yieldFraction).toBeNull();
    expect(composite.buoyancy).toBeLessThan(1);
  });
});

// ---------------- Unit tests: formatting ----------------

test.describe("formatting", () => {
  test("numbers and units in both languages", () => {
    expect(spaces(num(12345.6, "sv", 1))).toBe("12 345,6");
    expect(num(12345.6, "en", 1)).toBe("12,345.6");
    expect(num(Number.NaN, "en")).toBe("–");
    expect(sig(256.329, "en")).toBe("256");
    expect(sig(12.0792, "en")).toBe("12.1");
    expect(sig(0.120792, "en")).toBe("0.121");
    expect(forceText(3_818_971.5, "en")).toBe("3.82 MN (≈ 389 t)");
    expect(forceText(3_818_971.5, "sv")).toBe("3,82 MN (≈ 389 ton)");
    expect(forceText(1500, "en")).toBe("1.5 kN (≈ 0.153 t)");
    expect(pressureText(gaugePressure(3350), "en")).toBe("337 bar · 33.7 MPa · 4,884 psi");
    expect(speedText(256.329, "en")).toBe("256 m/s (≈ 923 km/h)");
    expect(flowText(0.0120792, "en")).toBe("12.1 L/s");
    expect(flowText(0.0120792, "sv")).toBe("12,1 l/s");
    expect(temperatureText(723.8, "en")).toBe("724 K (451 °C)");
  });

  test("durations", () => {
    expect(durationText(0.02, "en")).toBe("20 ms");
    expect(durationText(20, "en")).toBe("20 s");
    expect(durationText(331.147, "en")).toBe("5 min 31 s");
    expect(durationText(120, "en")).toBe("2 min");
    expect(durationText(33_115, "en")).toBe("9 h 12 min");
    expect(durationText(7200, "en")).toBe("2 h");
    expect(durationText(Infinity, "en")).toBe("∞");
    expect(durationText(-1, "en")).toBe("–");
    expect(durationText(Number.NaN, "en")).toBe("–");
  });

  test("dates", () => {
    expect(dateText("2023-06-18", "en")).toBe("18 June 2023");
    expect(dateText("2023-06-18", "sv")).toBe("18 juni 2023");
    expect(dateText("2025-10", "en")).toBe("October 2025");
    expect(dateText("2023-06-19", "en", "2023-06-22")).toBe("19–22 June 2023");
    expect(dateText("2023-02-30", "en")).toBe("–");
    expect(dateText("<b>", "en")).toBe("–");
    expect(parseIsoDate("2026-06-17").precision).toBe("day");
    expect(parseIsoDate("2026-13")).toBeNull();
  });
});

// ---------------- Unit tests: model geometry and animation ----------------

test.describe("model", () => {
  test("parts and pieces are consistent", () => {
    expect(new Set(PART_IDS).size).toBe(PART_IDS.length);
    expect(PART_IDS).toEqual(["hull", "rings", "domes", "viewport", "tail", "frame", "ballast", "cabin"]);
    for (const id of PART_IDS) {
      expect(PIECES.some((p) => p.part === id), id).toBe(true);
      expect(anchorPosition(id, 0)).toHaveLength(3);
    }
    for (const piece of PIECES) {
      expect(PART_IDS).toContain(piece.part);
      expect(piece.base).toHaveLength(3);
      expect(piece.explode).toHaveLength(3);
    }
    expect(anchorPosition("nope", 0)).toBeNull();
    // Published dimensions drive the hull.
    const hull = PIECES.find((p) => p.part === "hull");
    expect(hull.params.inner * 2).toBeCloseTo(1.42, 10);
    expect(hull.params.outer - hull.params.inner).toBeCloseTo(0.127, 10);
    expect(hull.params.length).toBe(2.4);
    expect(DIMENSIONS.implosionDepth).toBeGreaterThanOrEqual(DIMENSIONS.implosionDepthMin);
    expect(DIMENSIONS.implosionDepth).toBeLessThanOrEqual(DIMENSIONS.implosionDepthMax);
    expect(DIMENSIONS.titanicDepth - DIMENSIONS.implosionDepth).toBeGreaterThan(400);
  });

  test("exploded view moves pieces along their directions and clamps", () => {
    const dome = PIECES.find((p) => p.part === "domes");
    expect(explodedPosition(dome, 0)).toEqual(dome.base);
    expect(explodedPosition(dome, 1)).toEqual(dome.base.map((v, i) => v + dome.explode[i]));
    expect(explodedPosition(dome, 5)).toEqual(explodedPosition(dome, 1));
    expect(explodedPosition(dome, Number.NaN)).toEqual(dome.base);
    expect(explodedPosition(dome, 0.5)[0]).toBeGreaterThan(dome.base[0]);
    const hull = PIECES.find((p) => p.part === "hull");
    expect(explodedPosition(hull, 1)).toEqual(hull.base);
    expect(anchorPosition("viewport", 1)[0]).toBeGreaterThan(anchorPosition("viewport", 0)[0]);
  });

  test("idealised collapse phases and shapes", () => {
    expect(PHASES[0].from).toBe(0);
    expect(PHASES.at(-1).to).toBe(1);
    for (let i = 1; i < PHASES.length; i += 1) expect(PHASES[i].from).toBe(PHASES[i - 1].to);
    expect([0, 0.1, 0.45, 0.8, 1, Number.NaN].map((t) => phaseAt(t).id)).toEqual(["intact", "buckle", "collapse", "separate", "separate", "intact"]);
    expect(collapseFactor(0, 0, 0)).toBe(0);
    // A local dent forms at the top before the general collapse.
    expect(collapseFactor(0.25, 0, 0.2)).toBeGreaterThan(collapseFactor(0.25, Math.PI, 0.2) + 0.1);
    let previous = -1;
    for (const t of [0, 0.1, 0.3, 0.45, 0.6, 1]) {
      const k = collapseFactor(t, 0.4, 0);
      expect(k).toBeGreaterThanOrEqual(previous);
      expect(k).toBeLessThanOrEqual(0.78);
      previous = k;
    }
    expect([separation(0.5), separation(1)]).toEqual([0, 1]);
    expect([waterFill(0.3), waterFill(0.6)]).toEqual([0, 1]);
    const dome = PIECES.find((p) => p.part === "domes");
    expect(debrisPosition(dome, 0)).toEqual(dome.base);
    expect(debrisPosition(dome, 1)[0]).toBeGreaterThan(dome.base[0]);
    const hull = PIECES.find((p) => p.part === "hull");
    expect(debrisPosition(hull, 1)).toEqual(hull.base);
  });

  test("reduced motion never shakes", () => {
    for (let t = 0; t <= 1; t += 0.01) expect(shakeAmplitude(t, true)).toBe(0);
    expect(shakeAmplitude(0.4, false)).toBeGreaterThan(0);
    expect(shakeAmplitude(0.2, false)).toBe(0);
    expect(shakeAmplitude(0.9, false)).toBe(0);
  });

  test("replay timing and slow motion", () => {
    expect(SPEEDS.map((s) => s.id)).toEqual(["1", "1/10", "1/100", "1/1000"]);
    expect(replaySeconds(1)).toBeCloseTo(0.02, 10);
    expect(replaySeconds(0.01)).toBeCloseTo(2, 10);
    expect(replaySeconds(speedById("1/1000").factor)).toBeCloseTo(20, 10);
    expect(speedById("2x")).toBeNull();
    expect(() => replaySeconds(0)).toThrow(RangeError);
    expect(advanceReplay(0, 1, 0.01)).toBeCloseTo(0.5, 10);
    expect(advanceReplay(0.9, 5, 0.01)).toBe(1);
    expect(advanceReplay(0.3, -1, 0.01)).toBe(0.3);
    expect(replayMs(0.45)).toBeCloseTo(9, 10);
  });

  test("dive history follows the NTSB account", () => {
    expect(DIVES).toEqual({ total: 88, firstDamage: 80, furtherDamage: 82, casualty: 88 });
    expect([1, 79, 80, 81, 82, 83, 87, 88].map(diveStatus)).toEqual(["normal", "normal", "damage", "damaged", "further", "damaged", "damaged", "casualty"]);
    expect([0, 89, 1.5, Number.NaN].map(diveStatus)).toEqual([null, null, null, null]);
  });
});

// ---------------- Unit tests: orbit camera ----------------

test.describe("orbit camera", () => {
  test("rotation, zoom, clamping and keys", () => {
    const start = createOrbit();
    expect(start.distance).toBe(ORBIT_DEFAULTS.distance);
    expect(clampOrbit({ ...start, pitch: 5 }).pitch).toBe(ORBIT_DEFAULTS.maxPitch);
    expect(zoom(start, 100).distance).toBe(ORBIT_DEFAULTS.maxDistance);
    expect(zoom(start, 0.001).distance).toBe(ORBIT_DEFAULTS.minDistance);
    expect(zoom(start, -1).distance).toBe(start.distance);
    expect(rotate(start, 2 * Math.PI, 0).yaw).toBeCloseTo(start.yaw, 10);
    expect(rotate(start, Number.NaN, 0)).toEqual(start);
    const [x, y, z] = cameraPosition({ ...start, yaw: 0, pitch: 0, distance: 5 });
    expect([x, y, z].map((v) => Number(v.toFixed(10)))).toEqual([0, 0, 5]);
    const p = cameraPosition(start);
    expect(Math.hypot(...p)).toBeCloseTo(start.distance, 10);
    expect(applyKey(start, "ArrowLeft").yaw).toBeGreaterThan(start.yaw);
    expect(applyKey(start, "ArrowUp").pitch).toBeGreaterThan(start.pitch);
    expect(applyKey(start, "+").distance).toBeLessThan(start.distance);
    expect(applyKey(start, "-").distance).toBeGreaterThan(start.distance);
    expect(applyKey(rotate(start, 1, 0.3), "0")).toEqual(start);
    expect(applyKey(start, "q")).toBeNull();
    expect(drag(start, 100, 0).yaw).toBeLessThan(start.yaw);
    expect(pinch({ ...start, distance: 10 }, 2).distance).toBe(5);
  });
});

// ---------------- Unit tests: i18n and content ----------------

function walkPairs(value, path, visit) {
  if (Array.isArray(value)) value.forEach((v, i) => walkPairs(v, `${path}[${i}]`, visit));
  else if (value && typeof value === "object") {
    const keys = Object.keys(value);
    if (keys.includes("sv") || keys.includes("en")) visit(value, path);
    else for (const key of keys) walkPairs(value[key], `${path}.${key}`, visit);
  }
}

test.describe("i18n", () => {
  test("every UI key exists in both languages with the same shape", () => {
    expect(LANGS).toEqual(["sv", "en"]);
    const compare = (a, b, path) => {
      expect(Object.keys(a).sort(), path).toEqual(Object.keys(b).sort());
      for (const key of Object.keys(a)) {
        const [x, y] = [a[key], b[key]];
        expect(typeof x, `${path}.${key}`).toBe(typeof y);
        if (typeof x === "function") {
          expect(x.length, `${path}.${key} arity`).toBe(y.length);
          expect(String(x(...Array(x.length).fill("1"))).length, `${path}.${key}`).toBeGreaterThan(0);
        } else if (typeof x === "object") compare(x, y, `${path}.${key}`);
        else {
          expect(x.trim().length, `${path}.${key} (sv)`).toBeGreaterThan(0);
          expect(y.trim().length, `${path}.${key} (en)`).toBeGreaterThan(0);
        }
      }
    };
    compare(UI.sv, UI.en, "UI");
  });

  test("every bilingual content pair is complete", () => {
    let pairs = 0;
    walkPairs(CONTENT, "CONTENT", (pair, path) => {
      pairs += 1;
      expect(Object.keys(pair).sort(), path).toEqual(["en", "sv"]);
      expect(typeof pair.sv, path).toBe(typeof pair.en);
      if (Array.isArray(pair.sv)) {
        expect(pair.sv.length, `${path} paragraph count`).toBe(pair.en.length);
        for (const p of [...pair.sv, ...pair.en]) expect(p.trim().length, path).toBeGreaterThan(0);
      } else {
        expect(pair.sv.trim().length, path).toBeGreaterThan(0);
        expect(pair.en.trim().length, path).toBeGreaterThan(0);
      }
      // Text is rendered with textContent; it must not depend on markup.
      expect(JSON.stringify(pair), path).not.toMatch(/<[a-z/]/i);
    });
    expect(pairs).toBeGreaterThan(60);
    for (const id of PART_IDS) expect(PART_INFO[id], id).toBeTruthy();
  });

  test("every key used in index.html exists", () => {
    const keys = (attr) => [...HTML.matchAll(new RegExp(`${attr}="([^"]+)"`, "g"))].map((m) => m[1]);
    const i18n = keys("data-i18n");
    expect(i18n.length).toBeGreaterThan(50);
    for (const key of [...i18n, ...keys("data-i18n-label"), ...keys("data-i18n-title")]) expect(typeof UI.en[key], key).toBe("string");
    for (const key of keys("data-text")) expect(TEXT[key], key).toBeTruthy();
    for (const key of keys("data-sources")) expect(SECTION_SOURCES[key], key).toBeTruthy();
    expect(Object.keys(SECTION_SOURCES).sort()).toEqual(keys("data-sources").sort());
  });

  test("language choice: stored value, then browser language, then English", () => {
    expect(pickLang("sv", ["en-GB"])).toBe("sv");
    expect(pickLang("en", ["sv-SE"])).toBe("en");
    expect(pickLang("xx", ["sv-SE"])).toBe("sv");
    expect(pickLang(null, ["de-DE", "sv"])).toBe("sv");
    expect(pickLang("<img src=x>", ["de-DE"])).toBe("en");
    expect(pickLang(undefined, [])).toBe("en");
    expect(pickLang(undefined, [undefined, "EN-us"])).toBe("en");
  });
});

test.describe("data integrity", () => {
  const sourceIds = new Set(SOURCES.map((s) => s.id));

  test("sources are unique, https and all referenced", () => {
    expect(sourceIds.size).toBe(SOURCES.length);
    expect(new Set(SOURCES.map((s) => s.url)).size).toBe(SOURCES.length);
    for (const s of SOURCES) {
      expect(new globalThis.URL(s.url).protocol, s.id).toBe("https:");
      expect(["investigations", "titan", "physics"]).toContain(s.group);
      expect(s.label.length).toBeGreaterThan(5);
    }
    const used = new Set([
      ...Object.values(SECTION_SOURCES).flat(),
      ...TIMELINE.flatMap((t) => t.sources),
      ...REPORTS.flatMap((r) => [r.report, r.release]),
    ]);
    for (const id of used) expect(sourceIds.has(id), id).toBe(true);
    for (const id of sourceIds) expect(used.has(id), `${id} is never cited`).toBe(true);
  });

  test("timeline is dated, ordered and sourced", () => {
    expect(TIMELINE.length).toBeGreaterThanOrEqual(10);
    for (let i = 0; i < TIMELINE.length; i += 1) {
      const item = TIMELINE[i];
      expect(parseIsoDate(item.date), item.date).not.toBeNull();
      if (item.end) expect(item.end > item.date).toBe(true);
      if (i) expect(item.date >= TIMELINE[i - 1].date, item.date).toBe(true);
      expect(item.sources.length).toBeGreaterThan(0);
    }
    expect(TIMELINE[0].date).toBe("2023-06-18");
    expect(TIMELINE.some((t) => t.text.en.includes("Dropped two wts") && t.text.sv.includes("Dropped two wts"))).toBe(true);
    expect(TIMELINE.find((t) => t.date === "2023-06-22").text.en).toContain("1,600 ft");
  });

  test("the three reports with their release dates", () => {
    expect(REPORTS.map((r) => [r.id, r.released])).toEqual([
      ["uscg", "2025-08-05"],
      ["ntsb", "2025-10"],
      ["tsb", "2026-06-17"],
    ]);
    for (const r of REPORTS) {
      expect(r.findings.sv.length).toBe(r.findings.en.length);
      expect(r.findings.en.length).toBeGreaterThanOrEqual(3);
    }
    expect(REPORTS[0].findings.en.join(" ")).toContain("preventable");
    expect(REPORTS[1].findings.en.join(" ")).toMatch(/dive 80[\s\S]*dive 82[\s\S]*dive 88/);
  });

  test("in memory: the five people, with ages", () => {
    expect(MEMORIAL.map((p) => [p.name, p.age])).toEqual([
      ["Stockton Rush", 61],
      ["Hamish Harding", 58],
      ["Paul-Henri Nargeolet", 77],
      ["Shahzada Dawood", 48],
      ["Suleman Dawood", 19],
    ]);
  });

  test("no exact implosion duration is claimed", () => {
    const all = JSON.stringify([TEXT, UI.en.phases, UI.sv.phases, PART_INFO, TIMELINE, REPORTS]);
    expect(all).not.toMatch(/imploded in \d|imploderade på \d/i);
    expect(TEXT.implosionIntro.en.join(" ")).toContain("No investigation report gives an exact duration");
    expect(TEXT.implosionIntro.sv.join(" ")).toContain("Ingen utredningsrapport anger någon exakt tid");
    expect(UI.en.replayNote).toContain("not a measured value");
  });

  test("playground presets and materials", () => {
    for (const preset of Object.values(PRESETS)) {
      expect(MATERIALS[preset.material]).toBeTruthy();
      expect(["sphere", "cylinder"]).toContain(preset.shape);
      expect(UI.en.shapes[preset.shape]).toBeTruthy();
    }
    for (const id of Object.keys(MATERIALS)) expect(UI.sv.materials[id] && UI.en.materials[id]).toBeTruthy();
    expect(MATERIALS.cfrp.yieldStrength).toBeNull();
    expect(MATERIAL_TEXT.map((m) => m.id)).toEqual(["sphere", "titanium", "steel", "composite", "class"]);
    expect(PARTS.length).toBe(Object.keys(PART_INFO).length);
  });
});

// ---------------- Browser tests ----------------

function watchConsole(page) {
  const problems = [];
  page.on("console", (msg) => {
    const text = msg.text();
    // Headless Chrome's software GL warns about pixel read-back; that is not from the page.
    if (msg.type() === "error" || (msg.type() === "warning" && !text.includes("GPU stall due to ReadPixels"))) problems.push(`${msg.type()}: ${text}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

async function ready(page, url = URL) {
  await page.goto(url);
  await expect(page.locator("#explore-viewer")).toHaveAttribute("data-state", "ready", { timeout: 20_000 });
  await expect(page.locator("#implosion-viewer")).toHaveAttribute("data-state", "ready");
}

const orbitOf = async (page) => (await page.locator("#explore-canvas").getAttribute("data-orbit")).split(",").map(Number);

test.describe("page", () => {
  test.use({ locale: "en-GB" });

  test("loads without console errors, in English for an English browser", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Titan explained");
    await expect(page.getByRole("link", { name: "← Dashboard" })).toHaveAttribute("href", "../../");
    const toc = page.locator(".toc a");
    await expect(toc).toHaveCount(8);
    for (const href of await toc.evaluateAll((links) => links.map((a) => a.getAttribute("href")))) {
      await expect(page.locator(href)).toHaveCount(1);
    }
    await expect(page.locator("#explore-fallback")).toBeHidden();
    await expect(page.locator("#hotspots button:not([hidden])")).toHaveCount(7);
    await page.waitForTimeout(500);
    expect(problems).toEqual([]);
  });

  test("the language toggle switches, updates <html lang> and persists", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await page.getByRole("button", { name: "SV", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Titan förklarad");
    await expect(page.getByRole("button", { name: "SV", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#out-flow")).toHaveText("12,1 l/s");
    expect(await page.evaluate((key) => localStorage.getItem(key), KEY_LANG)).toBe("sv");
    await expect(page).toHaveTitle(/Titan förklarad/);

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("#memory-title")).toContainText("Till minne");
    await page.getByRole("button", { name: "EN", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    expect(await page.evaluate((key) => localStorage.getItem(key), KEY_LANG)).toBe("en");
    expect(problems).toEqual([]);
  });

  test("invalid stored language and hash are ignored safely", async ({ page }) => {
    const problems = watchConsole(page);
    await page.addInitScript((key) => localStorage.setItem(key, '<img src=x onerror="window.pwned=1">'), KEY_LANG);
    await page.goto(`${URL}#%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E`);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("img")).toHaveCount(0);
    expect(await page.evaluate(() => window.pwned)).toBeUndefined();
    expect(problems).toEqual([]);
  });

  test("exploded-view slider, cut-away and part info", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    const canvas = page.locator("#explore-canvas");
    await expect(canvas).toHaveAttribute("data-explode", "0.00");
    const hotspot = page.locator("#hotspots button[data-part=viewport]");
    const before = await hotspot.evaluate((b) => b.style.transform);
    await page.locator("#explode").fill("60");
    await expect(canvas).toHaveAttribute("data-explode", "0.60");
    await expect(page.locator("#explode-value")).toHaveText("60 %");
    await expect.poll(() => hotspot.evaluate((b) => b.style.transform)).not.toBe(before);

    await page.getByRole("button", { name: "Forward acrylic viewport", exact: true }).click();
    await expect(page.locator("#part-name")).toHaveText("Forward acrylic viewport");
    await expect(page.locator("#part-fact")).toContainText("1,300 m");
    await expect(page.locator("button.part[data-part=viewport]")).toHaveAttribute("aria-pressed", "true");
    await expect(hotspot).toHaveAttribute("aria-pressed", "true");

    await page.locator("#explode").fill("0");
    await page.locator("#hotspots button[data-part=hull]").click();
    await expect(page.locator("#part-name")).toHaveText("Carbon-fibre hull cylinder");
    await expect(page.locator("#part-fact")).toContainText("127 mm");

    const cabin = page.locator("#hotspots button[data-part=cabin]");
    await expect(cabin).toBeHidden();
    await page.getByLabel("Cut-away (show the cabin)").check();
    await expect(canvas).toHaveAttribute("data-cutaway", "true");
    await expect(cabin).toBeVisible();
    await cabin.click();
    await expect(page.locator("#part-fact")).toContainText("sat on the floor");
    await page.getByLabel("Show part numbers").uncheck();
    await expect(page.locator("#hotspots button:not([hidden])")).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test("orbit camera: keyboard, drag, wheel and reset", async ({ page }) => {
    await ready(page);
    const canvas = page.locator("#explore-canvas");
    const start = await orbitOf(page);
    expect(start).toEqual([0.75, 0.32, 9.2]);
    await canvas.focus();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("+");
    const keyed = await orbitOf(page);
    expect(keyed[0]).toBeCloseTo(0.87, 2);
    expect(keyed[1]).toBeCloseTo(0.44, 2);
    expect(keyed[2]).toBeLessThan(9.2);

    // Start in an empty part of the view, away from the part numbers.
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    const [x0, y0] = [box.x + box.width * 0.12, box.y + box.height * 0.6];
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    await page.mouse.move(x0 + 120, y0, { steps: 6 });
    await page.mouse.up();
    expect((await orbitOf(page))[0]).toBeLessThan(keyed[0] - 0.5);
    const zoomBefore = (await orbitOf(page))[2];
    await page.mouse.wheel(0, 400);
    await expect.poll(async () => (await orbitOf(page))[2]).toBeGreaterThan(zoomBefore);

    await page.getByRole("button", { name: "Reset view" }).click();
    expect(await orbitOf(page)).toEqual(start);
  });

  test("depth slider updates the physics panel and the hull-load gauge", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await page.locator("#depth").fill("3350");
    await expect(page.locator("#depth-value")).toHaveText("3,350 m");
    await expect(page.locator("#phys-gauge")).toHaveText("337 bar · 33.7 MPa · 4,884 psi");
    await expect(page.locator("#phys-viewport")).toHaveText("3.82 MN (≈ 389 t)");
    await expect(page.locator("#phys-dome")).toHaveText("66.5 MN (≈ 6,780 t)");
    await expect(page.locator("#gauge")).toHaveAttribute("aria-valuenow", "84");
    await expect(page.locator("#gauge-value")).toHaveText("84 %");
    await page.locator("#depth").fill("0");
    await expect(page.locator("#gauge")).toHaveAttribute("aria-valuenow", "0");

    // The animated descent moves the depth and can be stopped.
    await page.getByRole("button", { name: "Descend to 3,350 m" }).click();
    await expect.poll(async () => Number(await page.locator("#depth").inputValue())).toBeGreaterThan(100);
    await page.getByRole("button", { name: "Stop" }).click();
    const stopped = await page.locator("#depth").inputValue();
    await page.waitForTimeout(300);
    expect(await page.locator("#depth").inputValue()).toBe(stopped);
    expect(Number(stopped)).toBeLessThan(3350);
    expect(problems).toEqual([]);
  });

  test("adiabatic compression panel and its validation", async ({ page }) => {
    await ready(page);
    await expect(page.locator("#t2")).toHaveText("724 K (451 °C)");
    await expect(page.locator("#p-rise")).toHaveText("25.1 times");
    await page.locator("#ratio").fill("1");
    await expect(page.locator("#t2")).toHaveText("288 K (15 °C)");
    await page.locator("#t1").fill("100");
    await expect(page.locator("#t1")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#t1-error")).toHaveText("Enter a number between -20 and 40.");
    await expect(page.locator("#t2")).toHaveText("–");
  });

  test("implosion replay controls and slow-motion selection", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    const speed = page.getByLabel("Speed");
    await expect(speed.locator("option")).toHaveText([
      "1× – real time base (20 ms)",
      "1/10 – slow motion (200 ms)",
      "1/100 – slow motion (2 s)",
      "1/1000 – slow motion (20 s)",
    ]);
    await expect(speed).toHaveValue("1/100");
    await expect(page.locator("#phase")).toHaveAttribute("data-phase", "intact");

    await speed.selectOption("1/1000");
    await page.getByRole("button", { name: "Play" }).click();
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
    await expect.poll(async () => Number(await page.locator("#scrub").inputValue())).toBeGreaterThan(5);
    await page.getByRole("button", { name: "Pause" }).click();
    const paused = Number(await page.locator("#scrub").inputValue());
    expect(paused).toBeLessThan(300); // 20 s for the whole replay at 1/1000
    await page.waitForTimeout(400);
    expect(Number(await page.locator("#scrub").inputValue())).toBe(paused);

    await page.locator("#scrub").fill("450");
    await expect(page.locator("#phase")).toHaveAttribute("data-phase", "collapse");
    await expect(page.locator("#phase")).toContainText("water rushes in");
    await expect(page.locator("#time-readout")).toHaveText("t = 9.0 ms of 20 ms (illustrative time base)");
    await expect(page.locator("#implosion-canvas")).toHaveAttribute("data-collapse", "0.450");

    await speed.selectOption("1/10");
    await page.getByRole("button", { name: "Restart" }).click();
    await expect(page.locator("#scrub")).toHaveValue("1000", { timeout: 5000 });
    await expect(page.locator("#phase")).toHaveAttribute("data-phase", "separate");
    await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
    expect(problems).toEqual([]);
  });

  test("with normal motion the collapse has one soft flash and a slight shake", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await ready(page);
    await expect(page.getByLabel("Reduce motion (no flash or shake)")).not.toBeChecked();
    await page.getByRole("button", { name: "Play" }).click();
    await expect(page.locator("#scrub")).toHaveValue("1000", { timeout: 8000 });
    await expect(page.locator("#flash")).toHaveAttribute("data-count", "1");
    await expect(page.locator("#implosion-canvas")).toHaveAttribute("data-shaken", "true");
  });

  test("reduced motion disables the flash and the shake", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await ready(page);
    await expect(page.getByLabel("Reduce motion (no flash or shake)")).toBeChecked();
    await expect(page.locator("#flash")).toBeHidden();
    await page.getByRole("button", { name: "Play" }).click();
    await expect(page.locator("#scrub")).toHaveValue("1000", { timeout: 8000 });
    await expect(page.locator("#flash")).not.toHaveAttribute("data-count", /.*/);
    await expect(page.locator("#implosion-canvas")).not.toHaveAttribute("data-shaken", /.*/);
    // The descent jumps straight to the depth instead of animating.
    await page.getByRole("button", { name: "Descend to 3,350 m" }).click();
    await expect(page.locator("#depth-value")).toHaveText("3,350 m");
    await expect(page.locator("#descent-status")).toContainText("contact was lost");

    // The checkbox also works when the system setting allows motion.
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.reload();
    await expect(page.locator("#implosion-viewer")).toHaveAttribute("data-state", "ready", { timeout: 20_000 });
    await page.getByLabel("Reduce motion (no flash or shake)").check();
    await page.getByRole("button", { name: "Play" }).click();
    await expect(page.locator("#scrub")).toHaveValue("1000", { timeout: 8000 });
    await expect(page.locator("#flash")).not.toHaveAttribute("data-count", /.*/);
    await expect(page.locator("#implosion-canvas")).not.toHaveAttribute("data-shaken", /.*/);
  });

  test("crack simulator gives the hand-checked outputs for known inputs", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await page.getByLabel("Depth (m)", { exact: true }).fill("3350");
    await page.getByLabel("Hole diameter (mm)").fill("10");
    await page.getByLabel("Air volume in the cabin (m³)").fill("4");
    await page.getByLabel("Viewport diameter (mm)").fill("380");
    await expect(page.locator("#out-dp")).toHaveText("337 bar · 33.7 MPa · 4,884 psi");
    await expect(page.locator("#out-speed")).toHaveText("256 m/s (≈ 923 km/h)");
    await expect(page.locator("#out-flow")).toHaveText("12.1 L/s");
    await expect(page.locator("#out-fill")).toHaveText("5 min 31 s");
    await expect(page.locator("#out-force")).toHaveText("3.82 MN (≈ 389 t)");

    await page.getByLabel("Hole diameter (mm)").fill("1");
    await expect(page.locator("#out-flow")).toHaveText("0.121 L/s");
    await expect(page.locator("#out-fill")).toHaveText("9 h 12 min");
    await page.getByLabel("Depth (m)", { exact: true }).fill("100");
    await expect(page.locator("#out-speed")).toHaveText("44.3 m/s (≈ 159 km/h)");
    expect(problems).toEqual([]);
  });

  test("crack simulator rejects invalid input instead of showing NaN", async ({ page }) => {
    await ready(page);
    const hole = page.getByLabel("Hole diameter (mm)");
    for (const bad of ["-5", "", "1e3"]) {
      await hole.fill(bad);
      await expect(hole).toHaveAttribute("aria-invalid", "true");
      await expect(page.locator("#crack-hole-error")).toHaveText("Enter a number between 0.1 and 100.");
      await expect(page.locator("#crack-summary")).toBeVisible();
      await expect(page.locator("#out-speed")).toHaveText("–");
    }
    await expect(page.locator("#crack-results")).not.toContainText("NaN");
    await hole.fill("10");
    await expect(hole).toHaveAttribute("aria-invalid", "false");
    await expect(page.locator("#crack-summary")).toBeHidden();
    await expect(page.locator("#out-flow")).toHaveText("12.1 L/s");
  });

  test("pressure playground compares the presets", async ({ page }) => {
    await ready(page);
    await expect(page.locator("#out-stress")).toHaveText("240 MPa");
    await expect(page.locator("#out-yield")).toContainText("No simple value");
    await expect(page.locator("#out-buoyancy")).toHaveText("0.42 – floats on its own");
    await page.getByLabel("Starting point").selectOption("titanium");
    await expect(page.getByLabel("Shape")).toHaveValue("sphere");
    await expect(page.locator("#out-stress")).toHaveText("175 MPa");
    await expect(page.locator("#out-yield")).toHaveText("21 %");
    await expect(page.locator("#out-buoyancy")).toHaveText("1.25 – needs extra buoyancy");
    await page.locator("#play-depth").fill("10950");
    await expect(page.locator("#out-yield")).toHaveText("69 %");
    await expect(page.locator("#compare li")).toHaveCount(3);
  });

  test("dive counter shows the NTSB's dives 80, 82 and 88", async ({ page }) => {
    await ready(page);
    await expect(page.locator("#dives li")).toHaveCount(88);
    await expect(page.locator('#dives li[data-dive="80"]')).toHaveClass(/dive-damage/);
    await expect(page.locator('#dives li[data-dive="82"]')).toHaveClass(/dive-further/);
    await expect(page.locator('#dives li[data-dive="85"]')).toHaveClass(/dive-damaged/);
    await expect(page.locator('#dives li[data-dive="88"]')).toHaveClass(/dive-casualty/);
    await expect(page.locator("#dives .dive-normal")).toHaveCount(79);
  });

  test("timeline, investigations, memorial and sources", async ({ page }) => {
    await ready(page);
    await expect(page.locator("#timeline-list li")).toHaveCount(TIMELINE.length);
    await expect(page.locator("#timeline-list")).toContainText("Dropped two wts");
    await expect(page.locator(".report")).toHaveCount(3);
    await expect(page.locator("#report-uscg")).toContainText("Released 5 August 2025");
    await expect(page.locator("#report-tsb")).toContainText("Released 17 June 2026");
    await expect(page.locator(".person h3")).toHaveText(MEMORIAL.map((p) => p.name));
    await expect(page.locator(".person .age")).toHaveText(MEMORIAL.map((p) => `aged ${p.age}`));
    // Respectful: no photos anywhere, and the memorial is its own section without any 3D view.
    await expect(page.locator("img")).toHaveCount(0);
    await expect(page.locator("#memory canvas")).toHaveCount(0);
    const links = page.locator("#source-groups a");
    await expect(links).toHaveCount(SOURCES.length);
    const attrs = await links.evaluateAll((as) => as.map((a) => [a.protocol, a.rel]));
    for (const [protocol, rel] of attrs) {
      expect(protocol).toBe("https:");
      expect(rel).toBe("noreferrer");
    }
  });

  test("section deep links and the table of contents", async ({ page }) => {
    await page.goto(`${URL}#crack`);
    await expect(page.locator("#crack-title")).toBeInViewport();
    await page.locator(".toc a[href='#memory']").click();
    await expect(page).toHaveURL(/#memory$/);
    await expect(page.locator("#memory-title")).toBeInViewport();
    await page.locator("#memory .anchor").click();
    await expect(page).toHaveURL(/#memory$/);
  });

  test("shows a clear fallback when WebGL is unavailable", async ({ page }) => {
    const problems = watchConsole(page);
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function getContext(type, ...rest) {
        if (type === "webgl" || type === "webgl2" || type === "experimental-webgl") return null;
        return original.call(this, type, ...rest);
      };
    });
    await page.goto(URL);
    await expect(page.locator("#explore-viewer")).toHaveAttribute("data-state", "unsupported");
    await expect(page.locator("#implosion-viewer")).toHaveAttribute("data-state", "unsupported");
    await expect(page.getByRole("heading", { name: "The 3D view needs WebGL 2" })).toHaveCount(2);
    await expect(page.locator("#explore-fallback")).toBeVisible();
    await expect(page.locator("#explode")).toBeDisabled();
    await expect(page.locator("#hotspots")).toBeHidden();
    // The rest of the page still works.
    await page.getByRole("button", { name: "Titanium end domes", exact: true }).click();
    await expect(page.locator("#part-fact")).toContainText("83 mm");
    await page.locator("#scrub").fill("800");
    await expect(page.locator("#phase")).toHaveAttribute("data-phase", "separate");
    await expect(page.locator("#out-flow")).toHaveText("12.1 L/s");
    const resources = await page.evaluate(() => performance.getEntriesByType("resource").map((e) => e.name));
    expect(resources.some((name) => name.includes("three.module.js") || name.includes("scene.js"))).toBe(false);
    expect(problems).toEqual([]);
  });
});

test.describe("narrow phone", () => {
  test.use({ locale: "sv-SE", viewport: { width: 320, height: 640 } });

  test("controls shrink instead of overflowing at 320 px", async ({ page }) => {
    await ready(page);
    for (const id of ["model", "implosion", "crack", "materials"]) {
      await page.locator(`#${id}`).scrollIntoViewIfNeeded();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, id).toBeLessThanOrEqual(0);
    }
    const speed = await page.locator("#speed").boundingBox();
    expect(speed.x + speed.width).toBeLessThanOrEqual(320);
  });
});

test.describe("phone", () => {
  test.use({ locale: "sv-SE", viewport: { width: 360, height: 740 } });

  test("starts in Swedish for a Swedish browser and has no horizontal scroll", async ({ page }) => {
    const problems = watchConsole(page);
    await ready(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Titan förklarad");
    for (const id of ["model", "implosion", "crack", "materials", "timeline", "investigations", "memory", "sources"]) {
      await page.locator(`#${id}`).scrollIntoViewIfNeeded();
      // On failure, name the elements that stick out so the cause is visible in CI logs.
      const { overflow, offenders } = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const found = [];
        for (const el of document.querySelectorAll("body *")) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.right > vw + 0.5) {
            const name = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${el.classList.length ? `.${[...el.classList].join(".")}` : ""}`;
            found.push(`${name} (right ${Math.round(r.right)}px, width ${Math.round(r.width)}px)`);
          }
        }
        return { overflow: document.documentElement.scrollWidth - window.innerWidth, offenders: found.slice(0, 8) };
      });
      expect(overflow, `${id}: ${offenders.join("; ") || "no element found"}`).toBeLessThanOrEqual(0);
    }
    const canvas = await page.locator("#explore-canvas").boundingBox();
    expect(canvas.width).toBeLessThanOrEqual(360);
    expect(problems).toEqual([]);
  });
});
