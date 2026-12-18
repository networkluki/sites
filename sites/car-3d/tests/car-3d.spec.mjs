import { expect, test } from "@playwright/test";
import {
  DIMENSIONS,
  RIM_STYLES,
  arches,
  bodyHalfWidth,
  bodyZ,
  bottomLine,
  explodeOffset,
  glassHalfWidth,
  gridSurface,
  monotoneCurve,
  planTaper,
  polygonArea,
  rearWindowPoint,
  roofPoint,
  sectionFactor,
  sectionOutline,
  spokeLayout,
  topLine,
  tyreProfile,
  wheelPositions,
  windscreenPoint,
} from "../car-geometry.js";
import {
  BOOT_OPEN_DEG,
  DOOR_OPEN_DEG,
  MAX_STEER_DEG,
  ackermann,
  bootAngle,
  clampSteer,
  createToggle,
  doorAngle,
  easeInOutCubic,
  phaseOf,
  stepToggle,
  stepTurntable,
  stepWheelSpin,
  steeringWheelAngle,
  toggle,
} from "../animation.js";
import { FINISHES, PAINT_PRESETS, contrastRatio, finishParams, labelColourFor, mixHex, normaliseHex, parseHex, toHex } from "../colour.js";
import { DEFAULT_ORBIT, ORBIT_LIMITS, clampOrbit, createOrbit, dampOrbit, orbitDrag, orbitKey, orbitPosition, orbitZoom, wheelFactor } from "../orbit.js";

const URL = "/sites/car-3d/";
const D = DIMENSIONS;

// ---------------- Pure modules ----------------

test.describe("body geometry", () => {
  test("monotone curve interpolates control points without overshoot", () => {
    const pts = [
      [0, 0],
      [1, 1],
      [2, 1],
      [3, 3],
    ];
    const f = monotoneCurve(pts);
    for (const [x, y] of pts) expect(f(x)).toBeCloseTo(y, 12);
    // Flat segment stays flat, rising segments stay within their end values.
    for (let x = 1; x <= 2; x += 0.05) expect(f(x)).toBeCloseTo(1, 12);
    for (let x = 0; x <= 1; x += 0.05) expect(f(x) >= -1e-12 && f(x) <= 1 + 1e-12).toBe(true);
    expect(f(-5)).toBe(0);
    expect(f(10)).toBe(3);
    expect(Number.isNaN(f(Number.NaN))).toBe(true);
    expect(() => monotoneCurve([[0, 0]])).toThrow();
    expect(() => monotoneCurve([[0, 0], [0, 1]])).toThrow();
  });

  test("the body has a positive height everywhere and wheel arches clear the tyres", () => {
    for (let x = D.rearEnd; x <= D.frontEnd; x += 0.01) {
      expect(topLine(x) - bottomLine(x), `x=${x.toFixed(2)}`).toBeGreaterThan(0.05);
      expect(bottomLine(x)).toBeGreaterThanOrEqual(D.clearance - 1e-9);
    }
    for (const a of arches()) {
      expect(a.r).toBeGreaterThan(D.wheelRadius + 0.03);
      expect(bottomLine(a.x)).toBeCloseTo(a.y + a.r, 9);
      // The bonnet/deck stays above the top of the arch.
      expect(topLine(a.x)).toBeGreaterThan(a.y + a.r + 0.05);
    }
    expect(D.frontAxle - D.rearAxle).toBeCloseTo(2.64, 6);
  });

  test("section outlines are closed counter-clockwise polygons with arch notches", () => {
    const whole = sectionOutline(D.rearEnd, D.frontEnd);
    expect(polygonArea(whole)).toBeGreaterThan(1.5);
    for (const [x] of whole) expect(x >= D.rearEnd - 0.03 && x <= D.frontEnd + 0.03).toBe(true);
    // The notch reaches the top of the front arch.
    const archTop = D.wheelRadius + D.archRadius;
    expect(whole.some(([x, y]) => Math.abs(x - D.frontAxle) < 0.02 && Math.abs(y - archTop) < 0.01)).toBe(true);
    const door = sectionOutline(D.doorRear, D.doorFront);
    expect(polygonArea(door)).toBeGreaterThan(0);
    expect(() => sectionOutline(1, 0)).toThrow();
  });

  test("plan taper and section shaping narrow the body only where intended", () => {
    expect(planTaper(0)).toBe(1);
    expect(planTaper(D.frontEnd)).toBeCloseTo(0.8, 9);
    expect(planTaper(D.rearEnd)).toBeCloseTo(0.88, 9);
    for (let y = 0.2; y <= 1; y += 0.05) {
      expect(sectionFactor(y)).toBeGreaterThan(0.9);
      expect(sectionFactor(y)).toBeLessThanOrEqual(1);
    }
    expect(bodyZ(0.3, 0.6, 0.5)).toBeCloseTo(-bodyZ(0.3, 0.6, -0.5), 12);
    expect(bodyHalfWidth(0, 0.5)).toBeLessThanOrEqual(D.width / 2);
    // The glass leans in above the beltline.
    expect(glassHalfWidth(D.roofHeight)).toBeLessThan(glassHalfWidth(D.beltline));
  });

  test("grid surfaces produce valid triangle indices", () => {
    const grid = gridSurface(4, 3, (u, v) => [u, v, 0]);
    expect(grid.positions.length).toBe(5 * 4 * 3);
    expect(grid.uvs.length).toBe(5 * 4 * 2);
    expect(grid.indices.length).toBe(4 * 3 * 6);
    expect(Math.max(...grid.indices)).toBe(5 * 4 - 1);
    expect(Math.min(...grid.indices)).toBe(0);
    expect(() => gridSurface(0, 2, () => [0, 0, 0])).toThrow();
    expect(() => gridSurface(1.5, 2, () => [0, 0, 0])).toThrow();
  });

  test("glass panels stay within the body and above the beltline", () => {
    for (const fn of [windscreenPoint, rearWindowPoint, roofPoint]) {
      for (const u of [0, 0.5, 1]) {
        for (const v of [0, 0.5, 1]) {
          const [x, y, z] = fn(u, v);
          expect(Math.abs(z)).toBeLessThan(D.width / 2);
          expect(y).toBeGreaterThan(D.beltline - 0.05);
          expect(y).toBeLessThan(D.roofHeight + 0.06);
          expect(x > D.rearEnd && x < D.frontEnd).toBe(true);
        }
      }
      // Left and right edges are mirror images.
      expect(fn(0, 0.5)[2]).toBeCloseTo(-fn(1, 0.5)[2], 9);
    }
  });

  test("tyres, rims and wheels", () => {
    const profile = tyreProfile();
    const radii = profile.map((p) => p[0]);
    expect(Math.max(...radii)).toBeCloseTo(D.wheelRadius, 9);
    expect(Math.min(...radii)).toBeGreaterThan(D.rimRadius - 0.01);
    for (const [, a] of profile) expect(Math.abs(a)).toBeLessThanOrEqual(D.tyreWidth / 2 + 0.013);
    const wheels = wheelPositions();
    expect(wheels).toHaveLength(4);
    expect(wheels.filter((w) => w.steers).map((w) => w.id)).toEqual(["front-left", "front-right"]);
    for (const w of wheels) {
      expect(w.y).toBe(D.wheelRadius);
      expect(Math.abs(w.z)).toBeCloseTo(D.track / 2, 9);
      expect(Math.sign(w.z)).toBe(w.side);
    }
  });

  test("every rim style has a spoke layout with evenly spaced spokes", () => {
    expect(spokeLayout("five")).toHaveLength(5);
    expect(spokeLayout("mesh")).toHaveLength(20);
    expect(spokeLayout("turbine")).toHaveLength(14);
    expect(spokeLayout("aero")).toEqual([]);
    expect(spokeLayout("nope")).toBeNull();
    for (const style of RIM_STYLES) expect(Array.isArray(spokeLayout(style))).toBe(true);
    const five = spokeLayout("five").map((s) => s.angle);
    for (let i = 1; i < five.length; i += 1) expect(five[i] - five[i - 1]).toBeCloseTo((2 * Math.PI) / 5, 12);
  });

  test("exploded view offsets scale with the factor and clamp", () => {
    expect(explodeOffset("greenhouse", 0)).toEqual([0, 0, 0]);
    const half = explodeOffset("greenhouse", 0.5);
    const full = explodeOffset("greenhouse", 1);
    expect(half[1]).toBeCloseTo(full[1] / 2, 12);
    expect(explodeOffset("greenhouse", 7)).toEqual(full);
    expect(explodeOffset("greenhouse", Number.NaN)).toEqual([0, 0, 0]);
    expect(explodeOffset("unknown", 1)).toEqual([0, 0, 0]);
    expect(explodeOffset("wheels", 1, -1)[2]).toBeLessThan(0);
    expect(explodeOffset("wheels", 1, 1)[2]).toBeGreaterThan(0);
    expect(explodeOffset("doorLeft", 1)[2]).toBeLessThan(0);
    expect(explodeOffset("doorRight", 1)[2]).toBeGreaterThan(0);
  });
});

test.describe("animation state machines", () => {
  test("doors run closed -> opening -> open -> closing -> closed", () => {
    let door = createToggle({ duration: 1 });
    expect(phaseOf(door)).toBe("closed");
    door = toggle(door);
    expect(phaseOf(door)).toBe("opening");
    door = stepToggle(stepToggle(door, 0.25), 0.25);
    expect(door.progress).toBeCloseTo(0.5, 12);
    expect(phaseOf(door)).toBe("opening");
    for (let i = 0; i < 10; i += 1) door = stepToggle(door, 0.1);
    expect(phaseOf(door)).toBe("open");
    expect(doorAngle(door)).toBeCloseTo(DOOR_OPEN_DEG, 9);
    door = toggle(door);
    expect(phaseOf(door)).toBe("closing");
    for (let i = 0; i < 20; i += 1) door = stepToggle(door, 0.1);
    expect(phaseOf(door)).toBe("closed");
    expect(doorAngle(door)).toBe(0);
  });

  test("reversing mid-way turns round from the current position", () => {
    let boot = toggle(createToggle({ duration: 1 }));
    boot = stepToggle(stepToggle(boot, 0.2), 0.1);
    boot = toggle(boot);
    expect(phaseOf(boot)).toBe("closing");
    expect(boot.progress).toBeCloseTo(0.3, 12);
    boot = stepToggle(boot, 0.1);
    expect(boot.progress).toBeCloseTo(0.2, 12);
    expect(bootAngle({ progress: 1, target: 1 })).toBeCloseTo(BOOT_OPEN_DEG, 9);
  });

  test("reduced motion jumps instantly; invalid or huge time steps are safe", () => {
    const opening = toggle(createToggle());
    expect(stepToggle(opening, 0, { instant: true }).progress).toBe(1);
    expect(stepToggle(opening, Number.NaN)).toBe(opening);
    expect(stepToggle(opening, -1)).toBe(opening);
    // One long frame (tab in the background) is clamped to 0.25 s.
    expect(stepToggle(createToggle({ duration: 1, open: false }), 0).progress).toBe(0);
    expect(stepToggle(toggle(createToggle({ duration: 1 })), 10).progress).toBeCloseTo(0.25, 12);
    expect(createToggle({ duration: -3 }).duration).toBe(1);
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 12);
  });

  test("wheel spin follows road speed and wraps", () => {
    const a = stepWheelSpin(0, { speed: 3.4, radius: 0.34, dt: 0.1 });
    expect(a).toBeCloseTo(1, 9); // v / r * dt
    expect(stepWheelSpin(0, { dt: 0 })).toBe(0);
    expect(stepWheelSpin(0, { dt: Number.NaN })).toBe(0);
    let angle = 0;
    for (let i = 0; i < 200; i += 1) angle = stepWheelSpin(angle, { speed: 10, radius: 0.34, dt: 0.1 });
    expect(angle).toBeGreaterThanOrEqual(0);
    expect(angle).toBeLessThan(Math.PI * 2);
  });

  test("steering clamps input and applies Ackermann geometry", () => {
    expect(clampSteer("12")).toBe(12);
    expect(clampSteer(99)).toBe(MAX_STEER_DEG);
    expect(clampSteer(-99)).toBe(-MAX_STEER_DEG);
    expect(clampSteer("abc")).toBe(0);
    expect(clampSteer(Number.NaN)).toBe(0);
    expect(ackermann(0, 2.64, 1.58)).toEqual({ left: 0, right: 0 });
    const left = ackermann(25, 2.64, 1.58);
    expect(left.left).toBeGreaterThan(25); // inner wheel
    expect(left.right).toBeLessThan(25); // outer wheel
    expect(left.right).toBeGreaterThan(0);
    const right = ackermann(-25, 2.64, 1.58);
    expect(right.left).toBeCloseTo(-left.right, 9);
    expect(right.right).toBeCloseTo(-left.left, 9);
    // Both wheels turn about the same point on the rear axle line.
    const r = 2.64 / Math.tan((25 * Math.PI) / 180);
    expect(2.64 / Math.tan((left.left * Math.PI) / 180)).toBeCloseTo(r - 0.79, 6);
    expect(steeringWheelAngle(30)).toBe(300);
  });

  test("turntable only turns when enabled and wraps around", () => {
    expect(stepTurntable(0, 1, false)).toBe(0);
    expect(stepTurntable(0, 0.1, true)).toBeCloseTo(0.03, 12);
    expect(stepTurntable(Math.PI - 0.01, 0.1, true)).toBeLessThan(0);
    expect(stepTurntable(0.5, Number.NaN, true)).toBe(0.5);
  });
});

test.describe("colour maths", () => {
  test("parses and normalises hex colours, rejecting anything else", () => {
    expect(parseHex("#fff")).toEqual({ r: 255, g: 255, b: 255 });
    expect(parseHex("C8102E")).toEqual({ r: 200, g: 16, b: 46 });
    expect(normaliseHex(" #ABC ")).toBe("#aabbcc");
    for (const bad of ["", "#12345", "#ggg", "red", "<script>", "#fff;background:url(x)", null, undefined, 42]) {
      expect(parseHex(bad), String(bad)).toBeNull();
      expect(normaliseHex(bad)).toBeNull();
    }
    expect(toHex({ r: 300, g: -4, b: 15.6 })).toBe("#ff0010");
  });

  test("contrast and label colours follow WCAG relative luminance", () => {
    expect(contrastRatio({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 })).toBeCloseTo(21, 9);
    expect(contrastRatio({ r: 255, g: 255, b: 255 }, { r: 255, g: 255, b: 255 })).toBe(1);
    expect(labelColourFor("#f2a900")).toBe("#000000");
    expect(labelColourFor("#1f4e8c")).toBe("#ffffff");
    expect(mixHex("#000000", "#ffffff", 0)).toBe("#000000");
    expect(mixHex("#000000", "#ffffff", 1)).toBe("#ffffff");
    // Mixing in linear light: halfway is lighter than #808080 in sRGB.
    expect(parseHex(mixHex("#000000", "#ffffff", 0.5)).r).toBe(188);
    expect(mixHex("nope", "#fff", 0.5)).toBeNull();
    expect(mixHex("#000", "#fff", Number.NaN)).toBe("#000000");
    for (const p of PAINT_PRESETS) expect(normaliseHex(p.hex)).toBe(p.hex);
  });

  test("paint finishes map to distinct material parameters", () => {
    const gloss = finishParams("gloss");
    const metallic = finishParams("metallic");
    const matte = finishParams("matte");
    expect(FINISHES.map((f) => finishParams(f) !== null)).toEqual([true, true, true]);
    expect(metallic.metalness).toBeGreaterThan(gloss.metalness);
    expect(matte.roughness).toBeGreaterThan(gloss.roughness);
    expect(matte.clearcoat).toBe(0);
    expect(gloss.clearcoat).toBe(1);
    expect(finishParams("chrome")).toBeNull();
    for (const p of [gloss, metallic, matte]) {
      for (const key of ["metalness", "roughness", "clearcoat", "clearcoatRoughness"]) expect(p[key] >= 0 && p[key] <= 1).toBe(true);
    }
  });
});

test.describe("orbit camera", () => {
  test("clamps pitch and distance and wraps yaw", () => {
    const o = createOrbit();
    expect(o).toEqual(clampOrbit(DEFAULT_ORBIT));
    expect(orbitDrag(o, 0, 1e6).pitch).toBeCloseTo(ORBIT_LIMITS.maxPitch, 12);
    expect(orbitDrag(o, 0, -1e6).pitch).toBeCloseTo(ORBIT_LIMITS.minPitch, 12);
    expect(orbitZoom(o, 100).distance).toBe(ORBIT_LIMITS.maxDistance);
    expect(orbitZoom(o, 0.001).distance).toBe(ORBIT_LIMITS.minDistance);
    expect(orbitZoom(o, -1)).toBe(o);
    expect(orbitDrag(o, Number.NaN, 0)).toBe(o);
    const spun = orbitDrag(o, -10000, 0);
    expect(spun.yaw).toBeLessThanOrEqual(Math.PI);
    expect(spun.yaw).toBeGreaterThan(-Math.PI);
    expect(clampOrbit({ yaw: Number.NaN, pitch: "x", distance: null })).toEqual(clampOrbit(DEFAULT_ORBIT));
  });

  test("keys orbit and zoom; unknown keys are ignored", () => {
    const o = createOrbit();
    expect(orbitKey(o, "ArrowLeft").yaw).toBeGreaterThan(o.yaw);
    expect(orbitKey(o, "ArrowRight").yaw).toBeLessThan(o.yaw);
    expect(orbitKey(o, "ArrowUp").pitch).toBeGreaterThan(o.pitch);
    expect(orbitKey(o, "+").distance).toBeLessThan(o.distance);
    expect(orbitKey(o, "-").distance).toBeGreaterThan(o.distance);
    expect(orbitKey(orbitDrag(o, 300, 50), "Home")).toEqual(o);
    expect(orbitKey(o, "KeyQ")).toBeNull();
    expect(orbitKey(o, "toString")).toBeNull();
    expect(wheelFactor(100)).toBeGreaterThan(1);
    expect(wheelFactor(-100)).toBeLessThan(1);
    expect(wheelFactor(Number.NaN)).toBe(1);
  });

  test("positions the camera on a sphere above the target and damps smoothly", () => {
    const o = createOrbit({ yaw: 0, pitch: 0.3, distance: 5 });
    const [x, y, z] = orbitPosition(o, [0, 0.6, 0]);
    expect(Math.hypot(x, y - 0.6, z)).toBeCloseTo(5, 9);
    expect(y).toBeGreaterThan(0.6);
    expect(z).toBeCloseTo(0, 9);
    const goal = createOrbit({ yaw: 1, pitch: 0.5, distance: 8 });
    let current = o;
    for (let i = 0; i < 400; i += 1) current = dampOrbit(current, goal, 1 / 60);
    expect(current).toEqual(goal);
    const one = dampOrbit(o, goal, 1 / 60);
    expect(one.yaw > o.yaw && one.yaw < goal.yaw).toBe(true);
    expect(dampOrbit(o, goal, 1 / 60, { instant: true })).toEqual(goal);
    expect(dampOrbit(o, goal, Number.NaN)).toBe(o);
  });
});

// ---------------- Browser tests ----------------

function watchConsole(page) {
  const problems = [];
  page.on("console", (msg) => {
    const text = msg.text();
    // Headless Chromium's software GL prints "GPU stall due to ReadPixels" performance notes; they are not from the page.
    if (msg.type() === "error" || (msg.type() === "warning" && !text.includes("GPU stall due to ReadPixels"))) problems.push(`${msg.type()}: ${text}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

// Time budgets for the tests that render the model. WebGL runs in software in headless Chromium,
// and CI runners are about six times slower at it than a desktop: loading the model alone took
// 28-32 s per test there (5 s locally), and animations stretch because frames are slow. The
// budgets below leave room for that; they change how long a test may wait, not what it checks.
const LOAD_TIMEOUT = 60_000;
const STEP_TIMEOUT = 30_000;
const TEST_TIMEOUT = 150_000;

async function open(page, { turntable = false } = {}) {
  await page.goto(URL);
  await expect(page.locator("body")).toHaveAttribute("data-state", "ready", { timeout: LOAD_TIMEOUT });
  await expect(page.locator("#view")).toHaveAttribute("data-paint", /#/, { timeout: STEP_TIMEOUT });
  // Software rendering in headless Chromium is slow; stop the continuous turntable
  // animation unless a test is about it, so the page only renders on changes.
  if (!turntable && (await page.locator("#turntable").isEnabled())) await page.locator("#turntable").uncheck();
}

const view = (page) => page.locator("#view");

test.describe("page", () => {
  test.describe.configure({ timeout: TEST_TIMEOUT });

  test("loads the model without console errors", async ({ page }) => {
    const problems = watchConsole(page);
    await open(page);
    await expect(page.getByRole("heading", { level: 1, name: "3D car model" })).toBeVisible();
    await expect(page.getByRole("link", { name: "← Dashboard" })).toHaveAttribute("href", "../../");
    await expect(page.locator("#panel")).toBeVisible();
    await expect(page.locator("#fallback")).toBeHidden();
    await expect(view(page)).toHaveAttribute("data-engine", /three\.js r187/);
    await page.waitForTimeout(800);
    expect(problems).toEqual([]);
  });

  test("paint swatches and the custom colour change the body material", async ({ page }) => {
    const problems = watchConsole(page);
    await open(page);
    await expect(view(page)).toHaveAttribute("data-paint", "#c8102e");
    await page.getByRole("button", { name: "Deep ocean" }).click();
    await expect(view(page)).toHaveAttribute("data-paint", "#1f4e8c");
    await expect(page.getByRole("button", { name: "Deep ocean" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#paint-name")).toHaveText("Deep ocean");
    await page.locator("#paint-custom").fill("#40e0d0");
    await expect(view(page)).toHaveAttribute("data-paint", "#40e0d0");
    await expect(page.locator("#paint-name")).toHaveText("Custom #40e0d0");
    await expect(page.getByRole("button", { name: "Deep ocean" })).toHaveAttribute("aria-pressed", "false");
    expect(problems).toEqual([]);
  });

  test("finish switches material parameters", async ({ page }) => {
    await open(page);
    await page.getByLabel("Metallic").check();
    await expect(view(page)).toHaveAttribute("data-finish", "metallic");
    await expect(view(page)).toHaveAttribute("data-metalness", "0.75");
    await expect(view(page)).toHaveAttribute("data-clearcoat", "1");
    await page.getByLabel("Matte").check();
    await expect(view(page)).toHaveAttribute("data-roughness", "0.82");
    await expect(view(page)).toHaveAttribute("data-clearcoat", "0");
    await page.getByLabel("Gloss").check();
    await expect(view(page)).toHaveAttribute("data-roughness", "0.28");
  });

  test("rim styles swap the wheel geometry", async ({ page }) => {
    await open(page);
    await expect(view(page)).toHaveAttribute("data-rims", "five");
    await expect(view(page)).toHaveAttribute("data-rim-spokes", "5");
    await page.getByLabel("Turbine").check();
    await expect(view(page)).toHaveAttribute("data-rims", "turbine");
    await expect(view(page)).toHaveAttribute("data-rim-spokes", "14");
    await page.getByLabel("Aero disc").check();
    await expect(view(page)).toHaveAttribute("data-rim-spokes", "0");
    await expect(view(page)).toHaveAttribute("data-rim-vents", "8");
    await page.getByLabel("Twin mesh").check();
    await expect(view(page)).toHaveAttribute("data-rim-spokes", "20");
    await expect(view(page)).toHaveAttribute("data-rim-vents", "0");
  });

  test("doors and boot open and close with an animation", async ({ page }) => {
    await open(page);
    const doors = page.getByRole("button", { name: "Open doors" });
    await doors.click();
    await expect(page.locator("body")).toHaveAttribute("data-doors", "opening");
    await expect(page.getByRole("button", { name: "Close doors" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("body")).toHaveAttribute("data-doors", "open", { timeout: STEP_TIMEOUT });
    await expect(view(page)).toHaveAttribute("data-door-left", "64");
    await expect(view(page)).toHaveAttribute("data-door-right", "64");
    await page.getByRole("button", { name: "Close doors" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-doors", "closing");
    await expect(page.locator("body")).toHaveAttribute("data-doors", "closed", { timeout: STEP_TIMEOUT });
    await expect(view(page)).toHaveAttribute("data-door-left", "0");

    await page.getByRole("button", { name: "Open boot" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-boot", "open", { timeout: STEP_TIMEOUT });
    await expect(view(page)).toHaveAttribute("data-boot", "58");
    await page.getByRole("button", { name: "Close boot" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-boot", "closed", { timeout: STEP_TIMEOUT });
  });

  test("lights switch emissive lamps and spot lights", async ({ page }) => {
    await open(page);
    await expect(view(page)).toHaveAttribute("data-headlights", "0");
    await page.getByRole("button", { name: "Lights on" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-lights", "on");
    await expect(view(page)).toHaveAttribute("data-headlights", "18");
    await page.getByLabel("Night").check();
    await expect(view(page)).toHaveAttribute("data-headlights", "60");
    await page.getByRole("button", { name: "Lights off" }).click();
    await expect(view(page)).toHaveAttribute("data-headlights", "0");
  });

  test("drive spins the wheels and the slider steers the front wheels", async ({ page }) => {
    await open(page);
    await expect(view(page)).toHaveAttribute("data-spin", "0");
    await page.getByRole("button", { name: "Drive" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-drive", "on");
    await expect.poll(async () => Number(await view(page).getAttribute("data-spin")), { timeout: STEP_TIMEOUT }).not.toBe(0);
    await page.getByRole("button", { name: "Stop" }).click();
    await page.waitForTimeout(300);
    const stopped = await view(page).getAttribute("data-spin");
    await page.waitForTimeout(500);
    await expect(view(page)).toHaveAttribute("data-spin", stopped);

    await page.getByLabel("Steering").fill("30");
    await expect(view(page)).toHaveAttribute("data-steering-wheel", "300");
    const left = Number(await view(page).getAttribute("data-steer-left"));
    const right = Number(await view(page).getAttribute("data-steer-right"));
    expect(left).toBeGreaterThan(right);
    expect(right).toBeGreaterThan(20);
    await expect(page.locator("#steer-value")).toContainText("30° left");
    await page.getByLabel("Steering").fill("-20");
    await expect(page.locator("#steer-value")).toContainText("20° right");
    await expect.poll(async () => Number(await view(page).getAttribute("data-steer-right"))).toBeLessThan(-20);
    await expect(view(page)).toHaveAttribute("data-steering-wheel", "-200");
  });

  test("exploded view, wireframe and environment presets", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Exploded view" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-exploded", "open", { timeout: STEP_TIMEOUT });
    await expect(view(page)).toHaveAttribute("data-explode", "0.75");
    await page.getByRole("button", { name: "Assemble" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-exploded", "closed", { timeout: STEP_TIMEOUT });
    await expect(view(page)).toHaveAttribute("data-explode", "0");

    await page.getByLabel("Wireframe").check();
    await expect(view(page)).toHaveAttribute("data-wireframe", "true");
    await page.getByLabel("Wireframe").uncheck();
    await expect(view(page)).toHaveAttribute("data-wireframe", "false");

    await page.getByLabel("Night").check();
    await expect(view(page)).toHaveAttribute("data-env", "night");
    await expect(page.locator("body")).toHaveAttribute("data-env", "night");
    await page.getByLabel("Studio").check();
    await expect(view(page)).toHaveAttribute("data-env", "studio");
  });

  test("turntable auto-rotates and can be stopped", async ({ page }) => {
    await open(page, { turntable: true });
    await expect(page.getByLabel("Turntable (auto-rotate)")).toBeChecked();
    await expect.poll(async () => Number(await view(page).getAttribute("data-yaw")), { timeout: STEP_TIMEOUT }).not.toBe(0);
    await page.getByLabel("Turntable (auto-rotate)").uncheck();
    await expect(page.locator("body")).toHaveAttribute("data-turntable", "off");
    await page.waitForTimeout(300);
    const yaw = await view(page).getAttribute("data-yaw");
    await page.waitForTimeout(600);
    await expect(view(page)).toHaveAttribute("data-yaw", yaw);
  });

  test("the orbit camera follows keys, drag and wheel", async ({ page }) => {
    await open(page);
    await expect(view(page)).toHaveAttribute("data-camera-yaw", "38");
    await view(page).focus();
    await page.keyboard.press("ArrowLeft");
    await expect(view(page)).toHaveAttribute("data-camera-yaw", "46", { timeout: STEP_TIMEOUT });
    await page.keyboard.press("+");
    await expect.poll(async () => Number(await view(page).getAttribute("data-camera-distance"))).toBeLessThan(6.6);
    await page.keyboard.press("Home");
    await expect(view(page)).toHaveAttribute("data-camera-yaw", "38", { timeout: STEP_TIMEOUT });
    const box = await view(page).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 150, box.y + box.height / 2, { steps: 5 });
    await page.mouse.up();
    await expect.poll(async () => Number(await view(page).getAttribute("data-camera-yaw"))).toBeLessThan(38);
    await page.mouse.wheel(0, 400);
    await expect.poll(async () => Number(await view(page).getAttribute("data-camera-distance"))).toBeGreaterThan(7);
    await page.getByRole("button", { name: "Reset camera" }).click();
    await expect(view(page)).toHaveAttribute("data-camera-distance", "6.6", { timeout: STEP_TIMEOUT });
  });

  test("shows a clear message without WebGL 2 and does not load three.js", async ({ page }) => {
    const problems = watchConsole(page);
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function getContext(type, ...rest) {
        if (type === "webgl" || type === "webgl2" || type === "experimental-webgl") return null;
        return original.call(this, type, ...rest);
      };
    });
    await page.goto(URL);
    await expect(page.locator("body")).toHaveAttribute("data-state", "unsupported");
    await expect(page.getByRole("heading", { name: "WebGL 2 is not available" })).toBeVisible();
    await expect(page.locator("#panel")).toBeHidden();
    await expect(page.locator("#view")).toBeHidden();
    const resources = await page.evaluate(() => performance.getEntriesByType("resource").map((e) => e.name));
    expect(resources.some((name) => name.includes("three.module.js") || name.includes("scene.js"))).toBe(false);
    expect(problems).toEqual([]);
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("turns off auto-rotate and moves doors instantly", async ({ page }) => {
      await open(page);
      await expect(page.locator("body")).toHaveAttribute("data-motion", "reduced");
      await expect(page.getByLabel("Turntable (auto-rotate)")).not.toBeChecked();
      await expect(page.getByLabel("Turntable (auto-rotate)")).toBeDisabled();
      await expect(page.locator("#turntable-note")).toBeVisible();
      await page.waitForTimeout(500);
      await expect(view(page)).toHaveAttribute("data-yaw", "0");
      await page.getByRole("button", { name: "Open doors" }).click();
      // No "opening" phase: the next frame shows the doors fully open.
      await expect(page.locator("body")).toHaveAttribute("data-doors", "open", { timeout: 1_000 });
      await expect(view(page)).toHaveAttribute("data-door-left", "64", { timeout: 1_000 });
    });
  });
});

for (const [width, height] of [
  [360, 740],
  [320, 640],
]) {
  test.describe(`narrow phone ${width} px`, () => {
    test.use({ viewport: { width, height } });
    test.describe.configure({ timeout: TEST_TIMEOUT });
    test("no horizontal scrolling and every control fits", async ({ page }) => {
      const problems = watchConsole(page);
      await open(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      for (const selector of [".back", "#view", ".swatch >> nth=5", "#paint-custom", "#doors", "#explode", "#steer", "#reset-view", '#rims label:has-text("Aero disc")']) {
        const box = await page.locator(selector).boundingBox();
        expect(box, selector).not.toBeNull();
        expect(box.x, selector).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, selector).toBeLessThanOrEqual(width + 0.5);
      }
      await page.getByRole("button", { name: "Open doors" }).click();
      await expect(page.locator("body")).toHaveAttribute("data-doors", "open", { timeout: STEP_TIMEOUT });
      expect(problems).toEqual([]);
    });
  });
}
