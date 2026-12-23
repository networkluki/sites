// Tests for the autopilot dive, lights-off mode, scale landmarks, the sonar panel and
// the discovery log, plus narrow-phone layouts (360 px and 320 px).
import { expect, test } from "@playwright/test";
import { MAX_DEPTH, SEGMENTS, depthToY } from "../depth.js";
import {
  DEFAULT_MULTIPLIER,
  MAX_FRAME_MS,
  advanceDepth,
  clampMultiplier,
  metresPerSecond,
  nextStop,
  previousStop,
  secondsToBottom,
  splitSeconds,
} from "../autopilot.js";
import { SONAR_PLAYBACK, SOUND_SPEED, TRACE_MAX_SECONDS, echoWrites, sonarReadings, traceX, twoWaySeconds } from "../sonar.js";
import { LANDMARK_SHAPES, landmarkPath, outlineDepths } from "../landmarks.js";
import { MAX_RAW_LENGTH, buildCatalogue, parseLog, serializeLog, updateRecord, vesselReach } from "../discoveries.js";
import { CREATURES, LANDMARKS, LANGS, MARKERS, SOURCES, UI, VESSELS } from "../content.js";
import { CREATURE_ART } from "../art.js";
import { OceanSound, SURF_DEPTH, ambience } from "../sound.js";

const URL = "/sites/ocean-deep/";
const KEY = "sites.ocean-deep.discoveries.v1";
const vessel = (id) => VESSELS.find((v) => v.id === id);
const landmark = (id) => LANDMARKS.find((l) => l.id === id);
const catalogue = buildCatalogue(CREATURES, MARKERS);
const ids = catalogue.map((e) => e.id);
const parse = (raw) => parseLog(raw, { ids, vessels: VESSELS.map((v) => v.id) });

// Depth shown in the HUD, e.g. "1,041 m · 3,415 ft" -> 1041 (en-GB formatting).
async function hudDepth(page) {
  const text = await page.locator("#hud-depth").textContent();
  return Number(/^([\d,]+) m/.exec(text)[1].replace(/,/g, ""));
}

// --- unit tests ---------------------------------------------------------------------

test.describe("autopilot maths", () => {
  test("speed is the dive-clock rate times the time multiplier", () => {
    expect(metresPerSecond(40, 60)).toBe(40); // Alvin's 40 m/min sped up 60× = 40 m/s
    expect(metresPerSecond(40, 1)).toBeCloseTo(0.6667, 4);
    expect(metresPerSecond(32, 600)).toBe(320);
    for (const bad of [[0, 60], [40, 0], ["fast", 60], [40, -10], [Number.NaN, 1], [Infinity, 2]]) {
      expect(metresPerSecond(...bad), String(bad)).toBe(0);
    }
    expect(clampMultiplier("600")).toBe(600);
    expect(clampMultiplier(7)).toBe(DEFAULT_MULTIPLIER);
    expect(clampMultiplier(null)).toBe(DEFAULT_MULTIPLIER);
    expect(clampMultiplier("<script>")).toBe(DEFAULT_MULTIPLIER);
  });

  test("each frame advances by elapsed time, capped, and stops at the bottom", () => {
    expect(advanceDepth(1000, 40, 60, 100)).toBeCloseTo(1004, 10);
    expect(advanceDepth(1000, 40, 60, 5000)).toBeCloseTo(1000 + (40 * MAX_FRAME_MS) / 1000, 10); // a hidden tab never leaps
    expect(advanceDepth(500, 40, 60, Number.NaN)).toBe(500);
    expect(advanceDepth(500, 40, 60, -50)).toBe(500);
    expect(advanceDepth(MAX_DEPTH - 1, 40, 600, 250)).toBe(MAX_DEPTH);
    expect(advanceDepth(-30, 40, 1, 0)).toBe(0);
    // One minute of 60 fps frames at 1× moves exactly the dive clock's rate.
    let d = 0;
    for (let i = 0; i < 3600; i += 1) d = advanceDepth(d, 40, 1, 1000 / 60);
    expect(d).toBeCloseTo(40, 6);
  });

  test("time to the bottom and its display parts", () => {
    expect(secondsToBottom(0, 40, 600)).toBeCloseTo(MAX_DEPTH / 400, 10);
    expect(secondsToBottom(MAX_DEPTH, 40, 60)).toBe(0);
    expect(secondsToBottom(0, 0, 60)).toBe(Infinity);
    expect(splitSeconds(273.4)).toEqual({ hours: 0, minutes: 4, seconds: 33, total: 273 });
    expect(splitSeconds(3725)).toEqual({ hours: 1, minutes: 2, seconds: 5, total: 3725 });
    expect(splitSeconds(Infinity)).toBeNull();
    expect(splitSeconds(-1)).toBeNull();
  });

  test("reduced-motion stops step down and up", () => {
    const stops = [0, 200, 1000, 4000, 1000, Number.NaN];
    expect(nextStop(150, stops)).toBe(200);
    expect(nextStop(200.3, stops)).toBe(1000); // already at 200 m
    expect(nextStop(5000, stops)).toBe(MAX_DEPTH);
    expect(previousStop(1000.3, stops)).toBe(200);
    expect(previousStop(1002, stops)).toBe(200); // a jump lands just past its stop
    expect(previousStop(100, stops)).toBe(0);
    expect(previousStop(0, stops)).toBe(0);
  });
});

test.describe("sonar maths", () => {
  test("two-way travel time at about 1,500 m/s", () => {
    expect(SOUND_SPEED).toBe(1500);
    expect(twoWaySeconds(1500)).toBe(2);
    expect(twoWaySeconds(750, 1500)).toBe(1);
    expect(twoWaySeconds(1000, 1480)).toBeCloseTo(1.3514, 4);
    for (const bad of [[-1], [100, 0], ["abc"], [100, Number.NaN], [100, -1500], [Infinity]]) expect(twoWaySeconds(...bad), String(bad)).toBeNull();
  });

  test("echo times to the seafloor and the surface at known depths", () => {
    const titanic = sonarReadings(3800);
    expect(titanic.toBottom).toBe(MAX_DEPTH - 3800);
    expect(titanic.bottomSeconds).toBeCloseTo((2 * 7135) / 1500, 10); // ≈ 9.51 s
    expect(titanic.surfaceSeconds).toBeCloseTo(5.0667, 4);
    expect(sonarReadings(0)).toEqual({ toBottom: MAX_DEPTH, toSurface: 0, bottomSeconds: (2 * MAX_DEPTH) / 1500, surfaceSeconds: 0 });
    expect(sonarReadings(MAX_DEPTH).bottomSeconds).toBe(0);
    expect(sonarReadings(-40).toSurface).toBe(0);
    expect(TRACE_MAX_SECONDS).toBeGreaterThanOrEqual(sonarReadings(0).bottomSeconds);
    expect(SONAR_PLAYBACK).toBeGreaterThan(1);
    expect(traceX(7.5, 200)).toBe(100);
    expect(traceX(99, 200)).toBe(200);
    expect(traceX(Number.NaN, 200)).toBe(0);
  });

  test("echo positions follow a slow descent in 1 m steps instead of freezing", () => {
    let shown = { s: -1, b: -1 };
    const written = { s: [], b: [] };
    for (let depth = 0; depth <= 4000; depth += 1) {
      const r = sonarReadings(depth);
      const next = echoWrites(shown, traceX(r.surfaceSeconds, 228), traceX(r.bottomSeconds, 228));
      if (next.writeS) written.s.push(next.shown.s);
      if (next.writeB) written.b.push(next.shown.b);
      shown = next.shown;
    }
    // Over 4,000 m the surface echo moves about 81 of 228 units: it must have been redrawn many times.
    expect(written.s.length).toBeGreaterThan(100);
    expect(written.s.at(-1)).toBeCloseTo(traceX(sonarReadings(4000).surfaceSeconds, 228), 0);
    expect(written.b.length).toBeGreaterThan(100);
    // Never redrawn for less than half a unit.
    for (let i = 1; i < written.s.length; i += 1) expect(Math.abs(written.s[i] - written.s[i - 1])).toBeGreaterThanOrEqual(0.5);
  });
});

test.describe("landmark data", () => {
  test("heights match the sources, in both languages", () => {
    // NPS (ground to torch), toureiffel.paris (since 2022), CTBUH, UNESCO, Nepal/China 2020, USGS.
    expect(Object.fromEntries(LANDMARKS.map((l) => [l.id, l.height]))).toEqual({
      statue: 93,
      eiffel: 330,
      burj: 828,
      fuji: 3776,
      everest: 8848.86,
      maunakea: 10211,
    });
    expect(LANDMARKS.filter((l) => l.approx).map((l) => l.id)).toEqual(["maunakea"]);
    const shown = {
      statue: ["93 m", "93 meter"],
      eiffel: ["330 m", "330 meter"],
      burj: ["828 m", "828 meter"],
      fuji: ["3,776 m", "3 776 meter"],
      everest: ["8,848.86 m", "8 848,86 meter"],
      maunakea: ["10,211 m", "10 211 meter"],
    };
    for (const l of LANDMARKS) {
      expect(l.height).toBeLessThan(MAX_DEPTH);
      expect(LANDMARK_SHAPES[l.id], l.id).toBeTruthy();
      for (const lang of LANGS) expect(l.name[lang] && l.fact[lang], `${l.id} ${lang}`).toBeTruthy();
      expect(l.fact.en, l.id).toContain(shown[l.id][0]);
      expect(l.fact.sv, l.id).toContain(shown[l.id][1]);
    }
  });

  test("silhouettes hang from the surface to their true depth on the page's scale", () => {
    for (const l of LANDMARKS) {
      const shape = LANDMARK_SHAPES[l.id];
      const coords = landmarkPath(shape.points, l.height, shape.halfWidth, 90)
        .slice(1, -1)
        .split("L")
        .map((pair) => pair.split(" ").map(Number));
      const ys = coords.map(([, y]) => y);
      expect(Math.min(...ys), l.id).toBe(0);
      expect(Math.max(...ys), l.id).toBeCloseTo(depthToY(l.height), 0);
      for (const [x] of coords) {
        expect(x).toBeGreaterThanOrEqual(90 - shape.halfWidth - 0.05);
        expect(x).toBeLessThanOrEqual(90 + shape.halfWidth + 0.05);
      }
    }
    // Edges that cross a change of scale get a point exactly there (both sides of Everest).
    const everest = outlineDepths(LANDMARK_SHAPES.everest.points, 8848.86);
    for (const [, b] of SEGMENTS.slice(0, -1)) {
      if (b < 8848.86) expect(everest.filter(([, d]) => Math.abs(d - b) < 1e-9).length, `break at ${b}`).toBe(2);
    }
  });
});

test.describe("discovery log data", () => {
  test("the catalogue lists every creature and logged place once", () => {
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of CREATURES) expect(ids).toContain(c.id);
    for (const id of ["titanic", "thresher", "challenger", "vent", "whalefall"]) expect(catalogue.find((e) => e.id === id).kind).toBe("place");
    expect(ids.length).toBe(24);
    for (const m of MARKERS.filter((m) => m.log && !CREATURES.some((c) => c.id === m.log))) {
      for (const lang of LANGS) expect(m.logName[lang]).toBeTruthy();
    }
  });

  test("valid logs load, unknown and invalid entries are skipped", () => {
    expect(parse(null)).toEqual({ found: [], deepest: {}, status: "empty", dropped: 0 });
    expect(parse("")).toMatchObject({ status: "empty" });
    expect(parse(JSON.stringify({ v: 1, found: ["shark", "vampire"], deepest: { titan: 3350 } }))).toEqual({
      found: ["shark", "vampire"],
      deepest: { titan: 3350 },
      status: "ok",
      dropped: 0,
    });
    const messy = parse(
      JSON.stringify({
        v: 1,
        found: ["shark", "kraken", "shark", 7, "<img src=x onerror=alert(1)>", "__proto__"],
        deepest: { titan: 3350, ufo: 100, alvin: -5, diver: "40", limiting: 99999, military: Number.NaN },
      }),
    );
    expect(messy.found).toEqual(["shark"]);
    expect(messy.deepest).toEqual({ titan: 3350 });
    expect(messy.status).toBe("partial");
    expect(messy.dropped).toBe(10);
  });

  test("corrupt logs are ignored without throwing", () => {
    for (const raw of ["{oops", "[1,2]", "null", "42", '"text"', JSON.stringify({ v: 2, found: [] }), JSON.stringify({ v: 1, found: "shark" }), JSON.stringify({ v: 1, deepest: [3] }), "x".repeat(MAX_RAW_LENGTH + 1), 5, {}]) {
      expect(parse(raw), String(raw).slice(0, 20)).toEqual({ found: [], deepest: {}, status: "corrupt", dropped: 0 });
    }
  });

  test("serialising round-trips, and records only grow", () => {
    const raw = serializeLog({ found: new Set(["vampire", "angler"]), deepest: { titan: 3350.4 } });
    expect(JSON.parse(raw)).toEqual({ v: 1, found: ["angler", "vampire"], deepest: { titan: 3350 } });
    expect(parse(raw).found).toEqual(["angler", "vampire"]);
    expect(vesselReach(vessel("titan"), 5000)).toBe(3350); // lost there
    expect(vesselReach(vessel("diver"), 400)).toBe(332); // turns back
    expect(vesselReach(vessel("alvin"), 7000)).toBe(6500);
    expect(vesselReach(vessel("limiting"), MAX_DEPTH)).toBe(MAX_DEPTH);
    expect(updateRecord({}, "alvin", 1200.4)).toEqual({ alvin: 1200 });
    expect(updateRecord({ alvin: 1200 }, "alvin", 1200.6)).toBeNull();
    expect(updateRecord({ alvin: 1200 }, "alvin", 900)).toBeNull();
    expect(updateRecord({ alvin: 1200 }, "titan", 10)).toEqual({ alvin: 1200, titan: 10 });
  });
});

test.describe("new content and sound", () => {
  test("glowing creatures have glowing parts, new texts are bilingual and sourced", () => {
    for (const c of CREATURES.filter((x) => x.bioluminescent)) expect(CREATURE_ART[c.art](), c.id).toContain('class="glow"');
    expect(CREATURES.find((c) => c.id === "atolla").range).toEqual([1000, 4000]); // WHOI
    expect(CREATURES.find((c) => c.id === "loosejaw").range).toEqual([500, 2000]); // WHOI
    for (const key of ["pilotStart", "lightsLabel", "landmarksLabel", "logTitle", "tabSonar", "sonarNote"]) {
      for (const lang of LANGS) expect(UI[lang][key], `${key} ${lang}`).toBeTruthy();
    }
    expect(UI.en.sonarNote).toContain("1,500 m/s");
    expect(UI.en.sonarNote).toContain("approximate");
    expect(UI.sv.sonarNote).toContain("ungefärliga");
    const urls = SOURCES.map((s) => s.url);
    for (const host of ["oceanexplorer.noaa.gov/explorations/sound01", "toureiffel.paris", "skyscrapercenter.com", "nps.gov/stli", "whc.unesco.org/en/list/1418", "usgs.gov/faqs/how-big-are-hawaiian-volcanoes", "atolla-jellyfish", "stoplight-loosejaw"]) {
      expect(urls.some((u) => u.includes(host)), host).toBe(true);
    }
  });

  test("the sonar ping plays only when sound is on; surf fades with depth", () => {
    const made = { osc: 0 };
    const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
    const node = (extra = {}) => ({ connect() {}, ...extra });
    class Ctx {
      state = "running";
      currentTime = 0;
      sampleRate = 8000;
      destination = node();
      resume() {
        return Promise.resolve();
      }
      suspend() {
        return Promise.resolve();
      }
      createGain = () => node({ gain: param() });
      createBiquadFilter = () => node({ frequency: param(), Q: param() });
      createOscillator = () => {
        made.osc += 1;
        return node({ frequency: param(), start() {}, stop() {} });
      };
      createBuffer = (c, n) => ({ getChannelData: () => new Float32Array(n) });
      createBufferSource = () => node({ playbackRate: param(), start() {}, stop() {} });
    }
    const sound = new OceanSound({ AudioContext: Ctx, setTimeout: () => 1, clearTimeout() {}, random: () => 0.5 });
    expect(sound.ping([[0.5, 0.1]])).toBe(false); // no AudioContext yet
    sound.enable();
    const before = made.osc;
    expect(sound.ping([[0.6, 0.06], [1.2, 0.09], [99, 0.1]])).toBe(true);
    expect(made.osc - before).toBe(3); // the ping and two echoes; an absurd delay is skipped
    sound.disable();
    expect(sound.ping([[0.5, 0.1]])).toBe(false);
    expect(ambience(0).surf).toBe(1);
    expect(ambience(SURF_DEPTH / 2).surf).toBeCloseTo(0.25, 10);
    expect(ambience(SURF_DEPTH).surf).toBe(0);
    expect(ambience(8000).lfoRate).toBeLessThan(ambience(100).lfoRate);
  });
});

// --- page tests ---------------------------------------------------------------------

test.describe("autopilot", () => {
  test.use({ locale: "en-GB" });

  test("dives at the chosen speed and stops at the bottom", async ({ page }) => {
    await page.goto(`${URL}#depth=10700`);
    const toggle = page.locator("#pilot-toggle");
    await expect(toggle).toHaveText("Start dive");
    await page.locator("#pilot-speed").selectOption("600");
    await expect(page.locator("#pilot-status")).toHaveText("Dives at the dive clock's rate (40 m/min), sped up by the time speed.");
    await toggle.click();
    await expect(toggle).toHaveText("Pause");
    await expect(page.locator("#pilot-status")).toHaveText("Diving at 40 m/min, sped up 600× (400 m/s).");
    await expect(page.locator("#pilot-status")).toHaveText("Reached the bottom: 10,935 m.", { timeout: 5000 });
    await expect(toggle).toHaveText("Dive again");
    await expect(page.locator("#hud-depth")).toContainText("10,935 m");
    await expect(page.locator("#hud-zone")).toHaveText("Hadal zone");
    await page.reload();
    await expect(page.locator("#pilot-speed")).toHaveValue("600"); // remembered
  });

  test("descends exactly at the dive clock's rate (fake clock)", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
    await page.goto(`${URL}#depth=1000`);
    await page.clock.pauseAt(new Date("2026-01-01T00:00:10Z"));
    await page.locator("#pilot-speed").selectOption("10");
    const start = await hudDepth(page);
    await page.locator("#pilot-toggle").click();
    await page.clock.runFor(6_000); // 6 s at 10× = one dive-clock minute at Alvin's 40 m/min
    await expect
      .poll(async () => {
        await page.clock.runFor(50);
        return hudDepth(page);
      })
      .toBeGreaterThanOrEqual(start + 39);
    expect(await hudDepth(page)).toBeLessThanOrEqual(start + 41);
    await expect(page.locator("#pilot-eta")).toHaveText(/^Bottom in 24 min \d+ s$/); // (10,935 − 1,041) m at 6.7 m/s
  });

  test("any wheel or key input pauses it; it resumes from the button", async ({ page }) => {
    await page.goto(`${URL}#depth=1000`);
    await page.locator("#pilot-speed").selectOption("60");
    const toggle = page.locator("#pilot-toggle");
    await toggle.click();
    await expect.poll(() => hudDepth(page)).toBeGreaterThan(1004);
    await page.mouse.move(640, 300);
    await page.mouse.wheel(0, 120);
    await expect(toggle).toHaveText("Resume");
    await expect(page.locator("#pilot-status")).toHaveText("Paused because you scrolled yourself. Press Resume to carry on.");
    await page.waitForTimeout(250);
    const paused = await hudDepth(page);
    await page.waitForTimeout(400);
    expect(await hudDepth(page)).toBe(paused);

    await toggle.click();
    await expect(toggle).toHaveText("Pause");
    await expect.poll(() => hudDepth(page)).toBeGreaterThan(paused + 4);
    await page.keyboard.press("PageDown");
    await expect(toggle).toHaveText("Resume");

    // A touch anywhere but on the console pauses it too.
    await toggle.click();
    await expect(toggle).toHaveText("Pause");
    await page.locator("#markers").dispatchEvent("touchstart");
    await expect(toggle).toHaveText("Resume");

    // Pausing with the button itself is not reported as the reader's own scrolling.
    await toggle.click();
    await toggle.click();
    await expect(page.locator("#pilot-status")).toHaveText("Paused.");
  });

  test("the sky button starts the dive from the surface", async ({ page }) => {
    await page.goto(URL);
    await page.locator("#sky-dive").click();
    await expect(page.locator("body")).toHaveClass(/underwater/);
    await expect(page.locator("#pilot-toggle")).toHaveText("Pause");
    await page.locator("#pilot-toggle").click();
    expect(await hudDepth(page)).toBeLessThan(200);
  });
});

test.describe("autopilot with reduced motion", () => {
  test.use({ locale: "en-GB", reducedMotion: "reduce" });

  test("offers stepwise jumps instead of an animation", async ({ page }) => {
    await page.goto(`${URL}#depth=1000`);
    await expect(page.locator("#pilot-toggle")).toBeHidden();
    await expect(page.locator("#pilot-speed")).toBeHidden();
    await expect(page.locator("#pilot-status")).toHaveText("Reduced motion is on: instead of scrolling, the autopilot jumps between stops.");
    await page.getByRole("button", { name: "Next stop ↓" }).click();
    await expect(page).toHaveURL(/#depth=1600$/);
    await expect(page.locator("#pilot-status")).toHaveText("Now at Why deep diving is dangerous.");
    await page.getByRole("button", { name: "Next stop ↓" }).click();
    await expect(page).toHaveURL(/#depth=2100$/);
    await page.getByRole("button", { name: "↑ Previous stop" }).click();
    await expect(page).toHaveURL(/#depth=1600$/);
    await page.getByRole("button", { name: "↑ Previous stop" }).click();
    await expect(page.locator("#pilot-status")).toHaveText("Now at Midnight zone (1,000 m).");
  });
});

test.describe("lights off", () => {
  test.use({ locale: "en-GB" });

  test("darkens the deep, keeps bioluminescence visible and follows the pointer", async ({ page }) => {
    await page.goto(`${URL}#depth=2000`);
    const toggle = page.locator("#lights-toggle");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("#veil")).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("body")).toHaveClass(/lights-off/);
    await expect(page.locator("body")).toHaveClass(/lights-deep/);
    await expect(page.locator("#veil")).toBeVisible();
    await expect(page.locator("#lights-note")).toHaveText("Below 1,000 m you only see bioluminescence and what your torch lights up. Aim it with the pointer.");
    const mask = await page.locator("#life").evaluate((n) => getComputedStyle(n).maskImage || getComputedStyle(n).webkitMaskImage);
    expect(mask).toContain("radial-gradient");

    // Twins of the glowing creatures: only glowing parts, hidden from assistive tech.
    const glow = page.locator("#glow-life");
    await expect(glow).toHaveAttribute("inert", "");
    await expect(glow).toHaveAttribute("aria-hidden", "true");
    const twins = await glow.evaluate((layer) => ({
      count: layer.querySelectorAll(".twin").length,
      parts: [...layer.querySelectorAll(".twin svg > *")].every((p) => p.matches(".glow") || p.querySelector(".glow")),
      focusable: layer.querySelectorAll("button, [tabindex]").length,
    }));
    expect(twins.count).toBeGreaterThan(10);
    expect(twins.parts).toBe(true);
    expect(twins.focusable).toBe(0);

    // The torch follows the mouse: on the veil in screen space, on the creature layer in page space.
    await page.mouse.move(400, 300);
    await expect.poll(() => page.locator("#veil").evaluate((n) => n.style.getPropertyValue("--torch-x"))).toBe("400px");
    const torch = await page.evaluate(() => ({
      y: document.getElementById("veil").style.getPropertyValue("--torch-y"),
      ly: document.getElementById("life").style.getPropertyValue("--torch-ly"),
      expected: Math.round(window.scrollY + 300 - (document.getElementById("ocean").getBoundingClientRect().top + window.scrollY)),
    }));
    expect(torch.y).toBe("300px");
    expect(torch.ly).toBe(`${torch.expected}px`);

    // Twins swim in step with their creatures. A twin starts a frame or more late and is
    // synchronised once its animation is ready (see lights.js), so wait for that.
    const drift = () => page.evaluate(() => {
      const twin = document.querySelector("#glow-life .twin.in-view:not(.still) .twin-swimmer");
      const row = [...document.querySelectorAll("#life .creature")].find((r) => r.style.top === twin.parentElement.style.top);
      return Math.abs(row.firstElementChild.getAnimations()[0].currentTime - twin.getAnimations()[0].currentTime);
    });
    await expect.poll(drift).toBeLessThan(50);

    await page.reload();
    await expect(page.locator("#lights-toggle")).toHaveAttribute("aria-pressed", "true");
  });

  test("has no effect above 1,000 m", async ({ page }) => {
    await page.goto(`${URL}#depth=300`);
    await page.locator("#lights-toggle").click();
    await expect(page.locator("body")).toHaveClass(/lights-off/);
    await expect(page.locator("body")).not.toHaveClass(/lights-deep/);
    await expect(page.locator("#veil")).toBeHidden();
    await expect(page.locator("#lights-note")).toHaveText("Lights off takes effect below 1,000 m, where no sunlight reaches.");
    const mask = await page.locator("#life").evaluate((n) => getComputedStyle(n).maskImage);
    expect(mask).toBe("none");
  });

  test("works from the keyboard: torch in the middle, then on the focused creature", async ({ page }) => {
    await page.goto(`${URL}#depth=2000`);
    await page.locator("#lights-toggle").focus();
    await page.keyboard.press("Space");
    await expect(page.locator("#lights-toggle")).toHaveAttribute("aria-pressed", "true");
    const centre = await page.evaluate(() => `${Math.round(window.innerWidth / 2)}px`);
    await expect.poll(() => page.locator("#veil").evaluate((n) => n.style.getPropertyValue("--torch-x"))).toBe(centre);

    await page.locator('[data-creature="loosejaw"] .swimmer:not([tabindex="-1"])').focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab"); // keyboard focus, so :focus-visible applies
    const target = await page.evaluate(() => {
      const r = document.activeElement.getBoundingClientRect();
      return `${Math.round(r.left + r.width / 2)}px`;
    });
    await expect.poll(() => page.locator("#veil").evaluate((n) => n.style.getPropertyValue("--torch-x"))).toBe(target);

    await page.locator("#lights-toggle").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#lights-toggle")).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("#veil")).toBeHidden();
  });
});

test.describe("scale landmarks", () => {
  test.use({ locale: "en-GB" });

  test("silhouettes with heights on hover, focus and click, in both languages", async ({ page }) => {
    await page.goto(`${URL}#depth=320`);
    const toggle = page.locator("#landmarks-toggle");
    await expect(page.locator("#landmarks")).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".landmark-tip")).toHaveCount(LANDMARKS.length);
    await expect(page.locator(".landmark-shape")).toHaveCount(LANDMARKS.length);

    const eiffel = page.locator(".landmark-tip.lm-eiffel");
    const top = await eiffel.evaluate((n) => parseFloat(n.style.top));
    expect(top).toBeCloseTo(depthToY(330), 0);
    await eiffel.hover();
    await expect(eiffel.locator(".landmark-label")).toBeVisible();
    await expect(eiffel.locator(".landmark-label")).toHaveText("Eiffel Tower · 330 m");

    const everest = page.locator(".landmark-tip.lm-everest");
    await everest.focus();
    await expect(everest).toHaveAccessibleName("Mount Everest · 8,848.86 m");
    await expect(everest.locator(".landmark-label")).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.locator("#info-name")).toHaveText("Mount Everest");
    await expect(page.locator("#info-depth")).toHaveText("Height: 8,848.86 m");
    await expect(page.locator("#info-fact")).toContainText("Nepal and China");

    await page.locator(".landmark-tip.lm-maunakea").dispatchEvent("click");
    await expect(page.locator("#info-depth")).toHaveText("Height: about 10,211 m");
    await page.getByRole("button", { name: "SV" }).click();
    await expect(page.locator("#info-name")).toHaveText("Mauna Kea (från havsbotten)");
    await expect(page.locator("#info-depth")).toHaveText("Höjd: cirka 10 211 m");
    await expect(page.locator(".landmark-tip.lm-fuji")).toHaveAccessibleName("Fuji · 3 776 m");

    await page.reload();
    await expect(page.locator("#landmarks")).toBeVisible();
    await page.locator("#landmarks-toggle").click();
    await expect(page.locator("#landmarks")).toBeHidden();
  });
});

test.describe("sonar", () => {
  test.use({ locale: "en-GB" });

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.__osc = 0;
      const Real = window.AudioContext;
      if (!Real) return;
      const create = Real.prototype.createOscillator;
      Real.prototype.createOscillator = function count(...args) {
        window.__osc += 1;
        return create.apply(this, args);
      };
    });
  });

  test("echo times at known depths, a ping trace, and sound only when it is on", async ({ page }) => {
    await page.goto(`${URL}#depth=3800`);
    await page.getByRole("tab", { name: "Sonar" }).click();
    await expect(page.locator("#sonar-bottom")).toHaveText("7,135 m · ≈ 9.5 s");
    await expect(page.locator("#sonar-surface")).toHaveText("3,800 m · ≈ 5.1 s");
    await expect(page.locator("#panel-sonar")).toContainText("about 1,500 m/s (NOAA)");

    await page.getByRole("button", { name: "Send a ping" }).click();
    await expect(page.locator("#sonar-trace")).toHaveClass(/pinging/);
    await expect(page.locator("#sonar-status")).toHaveText(
      "Ping sent. The echo from the seafloor returns after about 9.5 s, from the surface after about 5.1 s. Turn on Sound in the top bar to hear the ping too.",
    );
    expect(await page.evaluate(() => window.__osc)).toBe(0); // no sound, no AudioContext
    const sweep = await page.locator(".sonar-sweep").evaluate((n) => getComputedStyle(n).animationName);
    expect(sweep).toBe("sonar-sweep");

    // Below the midnight zone, where the ambient sonar loop does not ping on its own.
    await page.evaluate(() => {
      window.location.hash = "#depth=4500";
    });
    await expect(page.locator("#hud-zone")).toHaveText("Abyssal zone");
    await expect(page.locator("#sonar-bottom")).toHaveText(/^6,43\d m · ≈ 8\.6 s$/); // a jump lands a pixel (≈ 2 m) past 4,500 m
    await page.getByRole("button", { name: "Sound" }).click();
    const before = await page.evaluate(() => window.__osc);
    await page.getByRole("button", { name: "Send a ping" }).click();
    await expect(page.locator("#sonar-status")).toHaveAttribute("data-played", "true");
    expect(await page.evaluate(() => window.__osc)).toBe(before + 3); // ping + two echoes

    await page.evaluate(() => {
      window.location.hash = "#depth=0";
    });
    await expect(page.locator("#sonar-bottom")).toHaveText("10,935 m · ≈ 14.6 s");
    await expect(page.locator("#sonar-surface")).toHaveText("0 m · ≈ 0.0 s");
    await page.getByRole("button", { name: "SV" }).click();
    await expect(page.locator("#sonar-bottom")).toHaveText("10 935 m · ≈ 14,6 s");
  });
});

test.describe("sonar and lights with reduced motion", () => {
  test.use({ locale: "en-GB", reducedMotion: "reduce" });

  test("the trace is static and twins do not swim", async ({ page }) => {
    await page.goto(`${URL}#depth=2000`);
    await page.getByRole("tab", { name: "Sonar" }).click();
    await page.getByRole("button", { name: "Send a ping" }).click();
    const styles = await page.evaluate(() => ({
      sweep: getComputedStyle(document.querySelector(".sonar-sweep")).animationName,
      echo: getComputedStyle(document.querySelector(".echo-bottom")).opacity,
    }));
    expect(styles).toEqual({ sweep: "none", echo: "1" });
    await page.locator("#lights-toggle").click();
    const twin = await page.locator("#glow-life .twin-swimmer").first().evaluate((n) => getComputedStyle(n).animationName);
    expect(twin).toBe("none");
  });
});

test.describe("discovery log", () => {
  test.use({ locale: "en-GB" });

  test("clicking creatures and places logs them, and the log survives a reload", async ({ page }) => {
    await page.goto(`${URL}#depth=700`);
    const count = page.locator("#log-count");
    await expect(count).toHaveText(`0/${ids.length}`);
    await page.locator('[data-creature="vampire"] .swimmer').first().dispatchEvent("click");
    await expect(count).toHaveText(`1/${ids.length}`);
    await expect(page.locator("#info-log")).toHaveText(`In your discovery log (1 of ${ids.length}).`);
    await expect(page.locator("#log-status")).toHaveText(`Vampire squid added to the log (1 of ${ids.length}).`);
    await page.locator('[data-creature="vampire"] .swimmer').first().dispatchEvent("click");
    await expect(count).toHaveText(`1/${ids.length}`); // once only

    await page.evaluate(() => {
      window.location.hash = "#depth=3800";
    });
    const place = page.locator('#markers .log-place[data-log="titanic"]');
    await expect(place).toHaveText("Add this place to the log");
    await place.click();
    await expect(place).toHaveText("This place is in your log ✓");
    await expect(count).toHaveText(`2/${ids.length}`);

    await page.locator("#log-open").click();
    const dialog = page.locator("#log");
    await expect(dialog).toBeVisible();
    await expect(page.locator("#log-progress-text")).toHaveText(`2 of ${ids.length} discovered`);
    await expect(dialog.locator('.log-item[data-id="vampire"]')).toHaveAttribute("data-state", "found");
    await expect(dialog.locator('.log-item[data-id="vampire"]')).toContainText("Lives at about 600–900 m");
    await expect(dialog.locator('.log-item[data-id="titanic"]')).toContainText("Discovered");
    await expect(dialog.locator('.log-item[data-id="shark"]')).toHaveAttribute("data-state", "missing");
    await expect(dialog.locator(".log-item")).toHaveCount(ids.length);

    const stored = JSON.parse(await page.evaluate((key) => localStorage.getItem(key), KEY));
    expect(stored.found).toEqual(["titanic", "vampire"]);

    await page.reload();
    await expect(page.locator("#log-count")).toHaveText(`2/${ids.length}`);
    await expect(page.locator('#markers .log-place[data-log="titanic"]')).toHaveText("This place is in your log ✓");
  });

  test("keyboard: open, show me, Escape and a two-step reset", async ({ page }) => {
    await page.addInitScript((key) => {
      if (!sessionStorage.getItem("seeded")) {
        localStorage.setItem(key, JSON.stringify({ v: 1, found: ["shark", "atolla"], deepest: {} }));
        sessionStorage.setItem("seeded", "1");
      }
    }, KEY);
    await page.goto(`${URL}#depth=500`);
    const opener = page.locator("#log-open");
    await opener.focus();
    await page.keyboard.press("Enter");
    const dialog = page.locator("#log");
    await expect(dialog).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.getElementById("log").contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();

    await page.keyboard.press("Enter");
    await dialog.getByRole("button", { name: "Show me: Atolla jellyfish" }).focus();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/#depth=\d+$/);
    const depth = Number(/#depth=(\d+)$/.exec(page.url())[1]);
    expect(depth).toBeGreaterThanOrEqual(1100);
    expect(depth).toBeLessThanOrEqual(3900);
    await expect(page.locator('[data-creature="atolla"] .swimmer:not([tabindex="-1"])')).toBeFocused();

    await opener.click();
    await dialog.getByRole("button", { name: "Reset the log" }).click();
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.keyboard.press("Enter"); // cancel
    await expect(page.locator("#log-count")).toHaveText(`2/${ids.length}`);
    await dialog.getByRole("button", { name: "Reset the log" }).click();
    await dialog.getByRole("button", { name: "Yes, reset" }).click();
    await expect(page.locator("#log-count")).toHaveText(`0/${ids.length}`);
    await expect(page.locator("#log-status")).toHaveText("The log has been reset.");
    expect(JSON.parse(await page.evaluate((key) => localStorage.getItem(key), KEY)).found).toEqual([]);
  });

  test("corrupt storage is backed up and ignored without errors", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.addInitScript((key) => {
      if (!sessionStorage.getItem("seeded")) {
        localStorage.setItem(key, "{oops");
        sessionStorage.setItem("seeded", "1");
      }
    }, KEY);
    await page.goto(`${URL}#depth=700`);
    await expect(page.locator("#log-count")).toHaveText(`0/${ids.length}`);
    const storage = await page.evaluate((key) => {
      const backups = Object.keys(localStorage).filter((k) => k.startsWith(`${key}.backup-`));
      return { main: localStorage.getItem(key), backups: backups.map((k) => localStorage.getItem(k)) };
    }, KEY);
    expect(storage.backups).toEqual(["{oops"]);
    expect(JSON.parse(storage.main)).toEqual({ v: 1, found: [], deepest: {} });
    await page.locator("#log-open").click();
    await expect(page.locator("#log-notice")).toHaveText("The saved log could not be read. It has been kept as a backup, and the log starts again from zero.");
    await page.keyboard.press("Escape");
    await page.locator('[data-creature="vampire"] .swimmer').first().dispatchEvent("click");
    await expect(page.locator("#log-count")).toHaveText(`1/${ids.length}`);
    expect(errors).toEqual([]);
  });

  test("unknown ids and markup in storage are skipped, never rendered", async ({ page }) => {
    await page.addInitScript((key) => {
      localStorage.setItem(key, JSON.stringify({ v: 1, found: ["shark", "kraken", "<img src=x onerror=alert(1)>"], deepest: { titan: 3350, ufo: 1 } }));
    }, KEY);
    await page.goto(`${URL}#depth=100`);
    await expect(page.locator("#log-count")).toHaveText(`1/${ids.length}`);
    await page.locator("#log-open").click();
    await expect(page.locator("#log-notice")).toHaveText("Part of the saved log was unknown or invalid and was skipped.");
    await expect(page.locator("#log img")).toHaveCount(0);
    await expect(page.locator('#log-records [data-vessel="titan"] dd')).toHaveText("3,350 m");
  });

  test("records the deepest point each vessel reached", async ({ page }) => {
    await page.goto(`${URL}#depth=3400`);
    await expect(page.locator("#hull-state")).toHaveText("Contact lost");
    await page.locator("#log-open").click();
    await expect(page.locator('#log-records [data-vessel="titan"] dd')).toHaveText("3,350 m"); // lost there
    await expect(page.locator('#log-records [data-vessel="alvin"] dd')).toHaveText("not tried yet");
    await expect
      .poll(async () => JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY)) ?? "{}").deepest?.titan)
      .toBe(3350);
    await page.reload();
    await page.locator("#log-open").click();
    await expect(page.locator('#log-records [data-vessel="titan"] dd')).toHaveText("3,350 m");
  });
});

for (const [width, height] of [
  [360, 740],
  [320, 640],
]) {
  for (const locale of ["en-GB", "sv-SE"]) {
    test.describe(`narrow phone ${width} px (${locale})`, () => {
      test.use({ locale, viewport: { width, height } });

      test("no horizontal scrolling; the console and the log fit", async ({ page }) => {
        const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        const inside = async (selector) => {
          const box = await page.locator(selector).boundingBox();
          expect(box, selector).not.toBeNull();
          expect(box.x, selector).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width, selector).toBeLessThanOrEqual(width + 0.5);
        };
        await page.goto(URL);
        await expect(page.locator("#sky-dive")).toBeVisible();
        expect(await overflow()).toBeLessThanOrEqual(0);
        for (const selector of [".back", "#vessel", "#jump", "#sound-toggle", '[data-lang="en"]']) await inside(selector);

        await page.goto(`${URL}#depth=2000`);
        for (const selector of ["#pilot-toggle", "#pilot-speed", "#lights-toggle", "#landmarks-toggle", "#log-open", "#hud"]) await inside(selector);
        await page.locator("#landmarks-toggle").click();
        await page.locator("#lights-toggle").click();
        await page.evaluate(() => {
          window.location.hash = "#depth=300";
        });
        await expect(page.locator("#hud-depth")).toContainText(/^300 m/);
        expect(await overflow()).toBeLessThanOrEqual(0);

        await page.locator("#lab-toggle").click();
        await page.getByRole("tab", { name: locale === "sv-SE" ? "Ekolod" : "Sonar" }).click();
        for (const selector of ["#sonar-ping", "#sonar-bottom", "#tab-sound"]) await inside(selector);

        await page.locator("#log-open").click();
        await inside("#log");
        await inside('#log .log-item[data-id="turtle"] .log-show');
        expect(await overflow()).toBeLessThanOrEqual(0);
      });
    });
  }
}
