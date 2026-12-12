import { expect, test } from "@playwright/test";
import { DEFAULT_SEED, SPAWN_CLEAR_RADIUS, createRng, generateWorld, parseSeed } from "../world.js";
import {
  PLAYER,
  compassPoint,
  createPlayer,
  formatHeading,
  formatPosition,
  headBob,
  headingDegrees,
  resolveCollisions,
  step,
} from "../physics.js";
import {
  DEFAULT_SETTINGS,
  PITCH_LIMIT,
  SETTINGS_KEY,
  actionsToInput,
  applyLook,
  joystickVector,
  keyToAction,
  mergeInput,
  parseSettings,
  serializeSettings,
} from "../input.js";
import { cyclePhase, paletteAt } from "../palette.js";

const URL = "/sites/digital-world/";
const FORWARD = { moveX: 0, moveZ: 1, run: false, jump: false };
const IDLE = { moveX: 0, moveZ: 0, run: false, jump: false };
const OPEN = { half: 1000, colliders: [] };

function simulate(player, input, seconds, world, dt = 1 / 60) {
  let p = player;
  for (let t = 0; t < seconds; t += dt) p = step(p, input, dt, world);
  return p;
}

// A tiny world with one tower north of the spawn point and one low crate.
const TEST_WORLD = {
  half: 50,
  colliders: [
    { x: 0, z: -10, hw: 2, hd: 2, h: 20 },
    { x: 10, z: 0, hw: 1, hd: 1, h: 0.8 },
  ],
};

test.describe("world generation", () => {
  test("is deterministic for a seed and differs between seeds", () => {
    const a = generateWorld(1234);
    const b = generateWorld(1234);
    const c = generateWorld(1235);
    expect(b).toEqual(a);
    expect(c.towers).not.toEqual(a.towers);
    expect(a.towers.length).toBeGreaterThan(100);
    expect(a.colliders.length).toBe(a.towers.length + a.crates.length);
    const r1 = createRng(7);
    const r2 = createRng(7);
    const seq = Array.from({ length: 5 }, () => r1());
    expect(Array.from({ length: 5 }, () => r2())).toEqual(seq);
    for (const v of seq) expect(v >= 0 && v < 1).toBe(true);
  });

  test("keeps the plaza clear, stays inside the bounds and never overlaps towers", () => {
    for (const seed of [DEFAULT_SEED, 1, 99999]) {
      const world = generateWorld(seed);
      const problems = [];
      for (const t of world.towers) {
        if (Math.hypot(t.x, t.z) <= SPAWN_CLEAR_RADIUS) problems.push(`tower in plaza at ${t.x},${t.z}`);
        if (Math.abs(t.x) + t.hw >= world.half || Math.abs(t.z) + t.hd >= world.half) problems.push(`tower out of bounds at ${t.x},${t.z}`);
        if (!(t.h > 1)) problems.push(`flat tower at ${t.x},${t.z}`);
      }
      for (let i = 0; i < world.towers.length; i += 1) {
        for (let j = i + 1; j < world.towers.length; j += 1) {
          const a = world.towers[i];
          const b = world.towers[j];
          const apart = Math.abs(a.x - b.x) >= a.hw + b.hw || Math.abs(a.z - b.z) >= a.hd + b.hd;
          if (!apart) problems.push(`towers ${i} and ${j} overlap`);
        }
      }
      expect(problems, `seed ${seed}`).toEqual([]);
      // The spawn point itself is free.
      const spawn = createPlayer();
      expect(resolveCollisions(spawn.x, spawn.z, 0, PLAYER.radius, world.colliders).hit).toBe(false);
    }
  });

  test("parses seeds from untrusted text", () => {
    expect(parseSeed("123")).toBe(123);
    expect(parseSeed("4294967295")).toBe(4294967295);
    for (const bad of ["", "abc", "-1", "1e3", "4294967296", "12.5", " 1", "<script>", "99999999999", null, undefined, 5]) {
      expect(parseSeed(bad), String(bad)).toBeNull();
    }
  });
});

test.describe("movement", () => {
  test("walks forward at walking speed and runs faster", () => {
    const walked = simulate(createPlayer({ x: 0, z: 0 }), FORWARD, 2, OPEN);
    expect(walked.z).toBeLessThan(-9);
    expect(walked.z).toBeGreaterThan(-12);
    expect(Math.abs(walked.x)).toBeLessThan(1e-9);
    expect(Math.hypot(walked.vx, walked.vz)).toBeCloseTo(PLAYER.walkSpeed, 0);

    const ran = simulate(createPlayer({ x: 0, z: 0 }), { ...FORWARD, run: true }, 2, OPEN);
    expect(ran.z).toBeLessThan(walked.z - 5);
  });

  test("moves relative to the view direction and normalises diagonals", () => {
    const east = simulate(createPlayer({ x: 0, z: 0, yaw: -Math.PI / 2 }), FORWARD, 1, OPEN);
    expect(east.x).toBeGreaterThan(3);
    expect(Math.abs(east.z)).toBeLessThan(1e-6);

    const strafe = simulate(createPlayer({ x: 0, z: 0 }), { ...IDLE, moveX: 1 }, 1, OPEN);
    expect(strafe.x).toBeGreaterThan(3);

    const diagonal = simulate(createPlayer({ x: 0, z: 0 }), { ...IDLE, moveX: 1, moveZ: 1 }, 3, OPEN);
    expect(Math.hypot(diagonal.vx, diagonal.vz)).toBeLessThanOrEqual(PLAYER.walkSpeed + 1e-6);
  });

  test("stops at a tower instead of walking through it", () => {
    const tower = TEST_WORLD.colliders[0];
    const end = simulate(createPlayer({ x: 0, z: 0 }), { ...FORWARD, run: true }, 5, TEST_WORLD);
    expect(end.z).toBeCloseTo(tower.z + tower.hd + PLAYER.radius, 3);
    expect(end.vz).toBeGreaterThan(-0.5);
  });

  test("does not tunnel through a tower with long frames", () => {
    let p = createPlayer({ x: 0, z: 0 });
    for (let i = 0; i < 40; i += 1) p = step(p, { ...FORWARD, run: true }, 0.1, TEST_WORLD);
    expect(p.z).toBeGreaterThan(TEST_WORLD.colliders[0].z);
    // Frames longer than maxDt are clamped, not integrated in one jump.
    const huge = step(createPlayer({ x: 0, z: 0, vz: -PLAYER.runSpeed }), { ...FORWARD, run: true }, 5, TEST_WORLD);
    expect(huge.z).toBeGreaterThan(-8.1);
  });

  test("slides along a wall when walking into it at an angle", () => {
    let p = createPlayer({ x: -1, z: -7.5, yaw: Math.PI / 4 }); // facing north-west, wall to the north
    for (let i = 0; i < 24; i += 1) {
      p = step(p, FORWARD, 1 / 60, TEST_WORLD);
      // In front of the flat face the player never gets closer than its radius.
      if (Math.abs(p.x) < 2) expect(p.z).toBeGreaterThanOrEqual(-8 + PLAYER.radius - 1e-6);
    }
    expect(p.x).toBeLessThan(-2); // kept moving west along the wall
  });

  test("jumps, lands, and cannot jump again in mid-air", () => {
    let p = createPlayer({ x: 0, z: 0 });
    p = step(p, { ...IDLE, jump: true }, 1 / 60, OPEN);
    expect(p.onGround).toBe(false);
    let peak = 0;
    for (let i = 0; i < 20; i += 1) {
      p = step(p, { ...IDLE, jump: true }, 1 / 60, OPEN);
      peak = Math.max(peak, p.y);
    }
    const expectedPeak = (PLAYER.jumpSpeed * PLAYER.jumpSpeed) / (2 * PLAYER.gravity);
    expect(peak).toBeLessThan(expectedPeak + 0.05);
    p = simulate(p, IDLE, 1, OPEN);
    expect(p.y).toBe(0);
    expect(p.onGround).toBe(true);
  });

  test("can jump onto a low crate and stand on it", () => {
    const crate = TEST_WORLD.colliders[1];
    let p = createPlayer({ x: 6, z: 0, yaw: -Math.PI / 2 }); // facing east towards the crate
    p = simulate(p, FORWARD, 0.4, TEST_WORLD);
    p = step(p, { ...FORWARD, jump: true }, 1 / 60, TEST_WORLD);
    p = simulate(p, FORWARD, 0.35, TEST_WORLD);
    p = simulate(p, IDLE, 1.2, TEST_WORLD);
    expect(p.y).toBeCloseTo(crate.h, 5);
    expect(Math.abs(p.x - crate.x)).toBeLessThan(crate.hw + PLAYER.radius);
    // Without jumping, the crate blocks the way.
    const blocked = simulate(createPlayer({ x: 6, z: 0, yaw: -Math.PI / 2 }), FORWARD, 2, TEST_WORLD);
    expect(blocked.x).toBeCloseTo(crate.x - crate.hw - PLAYER.radius, 3);
  });

  test("keeps the player inside the world bounds", () => {
    const end = simulate(createPlayer({ x: 0, z: 0, yaw: Math.PI / 2 }), { ...FORWARD, run: true }, 10, { half: 20, colliders: [] });
    expect(end.x).toBeCloseTo(-(20 - PLAYER.radius - PLAYER.edgeMargin), 6);
  });

  test("ignores invalid time steps", () => {
    const p = createPlayer();
    expect(step(p, FORWARD, Number.NaN, TEST_WORLD)).toEqual(p);
    expect(step(p, FORWARD, -1, TEST_WORLD)).toEqual(p);
  });

  test("head bob is off with reduced motion", () => {
    const moving = { ...createPlayer(), vx: 6, bobPhase: 0.8 };
    expect(headBob(moving, false)).not.toBe(0);
    expect(headBob(moving, true)).toBe(0);
  });

  test("formats heading and position for the HUD", () => {
    expect(formatHeading(0)).toBe("000° N");
    expect(formatHeading(-Math.PI / 2)).toBe("090° E");
    expect(formatHeading(Math.PI)).toBe("180° S");
    expect(formatHeading(Math.PI / 2)).toBe("270° W");
    expect(headingDegrees(-Math.PI / 4)).toBe(45);
    expect(compassPoint(359)).toBe("N");
    expect(formatPosition({ x: -0.04, y: 0, z: 12.345 })).toBe("X 0.0  Z 12.3  Y 0.0");
  });
});

test.describe("input mapping", () => {
  test("maps keys to actions and actions to axes", () => {
    expect(keyToAction("KeyW")).toBe("forward");
    expect(keyToAction("ArrowUp")).toBe("forward");
    expect(keyToAction("KeyA")).toBe("left");
    expect(keyToAction("ArrowRight")).toBe("right");
    expect(keyToAction("ShiftLeft")).toBe("run");
    expect(keyToAction("Space")).toBe("jump");
    expect(keyToAction("KeyQ")).toBeNull();
    expect(keyToAction("toString")).toBeNull();
    expect(actionsToInput(new Set(["forward", "left", "run"]))).toEqual({ moveZ: 1, moveX: -1, run: true, jump: false });
    expect(actionsToInput(new Set(["forward", "back"]))).toMatchObject({ moveZ: 0, moveX: 0 });
  });

  test("joystick has a dead zone and clamps to its radius", () => {
    expect(joystickVector(2, 2, 50)).toMatchObject({ x: 0, y: 0, magnitude: 0 });
    const up = joystickVector(0, -50, 50);
    expect(up.y).toBeCloseTo(1, 6);
    expect(up.x).toBeCloseTo(0, 6);
    const far = joystickVector(300, 0, 50);
    expect(far.knobX).toBeCloseTo(50, 6);
    expect(far.x).toBeCloseTo(1, 6);
    expect(joystickVector(Number.NaN, 0, 50).magnitude).toBe(0);
    const merged = mergeInput({ moveX: 0, moveZ: 1, run: false, jump: false }, { x: -0.5, y: 0.2, magnitude: 0.6 });
    expect(merged).toEqual({ moveX: -0.5, moveZ: 1, run: false, jump: false });
  });

  test("look input clamps pitch and honours sensitivity and inversion", () => {
    const right = applyLook(0, 0, 100, 0, 1);
    expect(right.yaw).toBeLessThan(0);
    const fast = applyLook(0, 0, 100, 0, 2);
    expect(fast.yaw).toBeCloseTo(right.yaw * 2, 6);
    expect(applyLook(0, 0, 0, 1e6, 1).pitch).toBeCloseTo(-PITCH_LIMIT, 6);
    expect(applyLook(0, 0, 0, 100, 1, true).pitch).toBeGreaterThan(0);
    const wrapped = applyLook(Math.PI - 0.01, 0, -100, 0, 1);
    expect(wrapped.yaw).toBeLessThanOrEqual(Math.PI);
    expect(wrapped.yaw).toBeGreaterThan(-Math.PI);
    expect(applyLook(1, 0.5, Number.NaN, 0, 1)).toEqual({ yaw: 1, pitch: 0.5 });
  });

  test("parses stored settings defensively", () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("{broken")).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("[1,2]")).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{"sensitivity":99,"invertY":"yes","showFps":false}')).toEqual({ sensitivity: 3, invertY: false, showFps: false });
    expect(parseSettings(JSON.stringify({ sensitivity: "NaN" })).sensitivity).toBe(1);
    const custom = { sensitivity: 1.7, invertY: true, showFps: false };
    expect(parseSettings(serializeSettings(custom))).toEqual(custom);
  });
});

test.describe("day-night palette", () => {
  test("cycles smoothly with valid colours", () => {
    expect(cyclePhase(0)).toBe(0);
    expect(cyclePhase(240)).toBe(0);
    expect(cyclePhase(-60)).toBeCloseTo(0.75, 6);
    expect(cyclePhase(Number.NaN)).toBe(0);
    for (let p = 0; p < 1; p += 0.05) {
      const palette = paletteAt(p);
      for (const key of ["skyTop", "skyHorizon", "fog", "grid", "accent"]) {
        for (const v of palette[key]) expect(v >= 0 && v <= 1).toBe(true);
      }
    }
    expect(paletteAt(0).name).toBe("Night");
    expect(paletteAt(0.5).name).toBe("Day");
  });
});

// ---------------- Browser tests ----------------

function watchConsole(page) {
  const problems = [];
  page.on("console", (msg) => {
    const text = msg.text();
    // Chrome's software GL prints driver performance notes on pixel read-back; they are not from the page.
    if (msg.type() === "error" || (msg.type() === "warning" && !text.includes("GL Driver Message"))) problems.push(`${msg.type()}: ${text}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

async function enter(page) {
  await page.goto(URL);
  await expect(page.locator("body")).toHaveAttribute("data-state", "intro", { timeout: 20_000 });
  await page.getByRole("button", { name: "Enter" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-state", "playing");
}

async function position(page) {
  const text = await page.locator("#hud-pos").textContent();
  const match = /X (-?\d+\.\d)\s+Z (-?\d+\.\d)\s+Y (-?\d+\.\d)/.exec(text);
  expect(match, `HUD text: ${text}`).not.toBeNull();
  return { x: Number(match[1]), z: Number(match[2]), y: Number(match[3]) };
}

test.describe("page", () => {
  test("loads without console errors and shows the start overlay", async ({ page }) => {
    const problems = watchConsole(page);
    await page.goto(URL);
    await expect(page.locator("body")).toHaveAttribute("data-state", "intro", { timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "Digital world 3D" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Enter" })).toBeEnabled();
    await expect(page.getByRole("link", { name: "← Dashboard" })).toHaveAttribute("href", "../../");
    await expect(page.locator("#hud")).toBeHidden();
    await page.waitForTimeout(1000);
    expect(problems).toEqual([]);
  });

  test("Enter starts the walk, holding W moves, Esc pauses and Resume continues", async ({ page }) => {
    const problems = watchConsole(page);
    await enter(page);
    await expect(page.locator("#start")).toBeHidden();
    await expect(page.locator("#hud")).toBeVisible();
    const before = await position(page);
    expect(before).toEqual({ x: 0, z: 6, y: 0 });

    await page.keyboard.down("KeyW");
    await expect.poll(async () => (await position(page)).z, { timeout: 10_000 }).toBeLessThan(before.z - 1);
    await page.keyboard.up("KeyW");

    await page.keyboard.press("Escape");
    await expect(page.locator("body")).toHaveAttribute("data-state", "paused");
    await expect(page.getByRole("heading", { name: "Paused" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Resume" })).toBeFocused();

    // Nothing moves while paused, even with a key held.
    const paused = await position(page);
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(600);
    expect(await position(page)).toEqual(paused);
    await page.keyboard.up("KeyW");

    await page.getByRole("button", { name: "Resume" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-state", "playing");
    await expect(page.locator("#pause")).toBeHidden();

    // P also toggles the pause menu.
    await page.keyboard.press("KeyP");
    await expect(page.locator("body")).toHaveAttribute("data-state", "paused");
    await page.keyboard.press("KeyP");
    await expect(page.locator("body")).toHaveAttribute("data-state", "playing");
    expect(problems).toEqual([]);
  });

  test("arrow keys strafe and dragging the mouse turns the view", async ({ page }) => {
    await enter(page);
    await page.keyboard.down("ArrowRight");
    await expect.poll(async () => (await position(page)).x, { timeout: 10_000 }).toBeGreaterThan(1);
    await page.keyboard.up("ArrowRight");
    // Dragging turns the view, with or without pointer lock.
    const heading = await page.locator("#hud-heading").textContent();
    await page.mouse.move(640, 400);
    await page.mouse.down();
    await page.mouse.move(840, 400, { steps: 5 });
    await page.mouse.up();
    await expect.poll(() => page.locator("#hud-heading").textContent()).not.toBe(heading);
  });

  test("shows a clear message when WebGL is unavailable", async ({ page }) => {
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
    await expect(page.getByRole("heading", { name: "WebGL is not available" })).toBeVisible();
    await expect(page.locator("#start")).toBeHidden();
    await expect(page.locator("#hud")).toBeHidden();
    // three.js is not even downloaded on this path.
    const scripts = await page.evaluate(() => performance.getEntriesByType("resource").map((e) => e.name));
    expect(scripts.some((name) => name.includes("three.module.js"))).toBe(false);
    expect(problems).toEqual([]);
  });

  test("settings persist and corrupt stored settings fall back to defaults", async ({ page }) => {
    await enter(page);
    await page.keyboard.press("Escape");
    await expect(page.locator("body")).toHaveAttribute("data-state", "paused");
    const slider = page.getByRole("slider", { name: /Look sensitivity/ });
    await slider.focus();
    for (let i = 0; i < 12; i += 1) await slider.press("ArrowRight");
    await expect(page.locator("#sens-value")).toHaveText("2.2");
    await page.getByLabel("Invert vertical look").check();
    await page.getByLabel("Show FPS counter").uncheck();
    const stored = await page.evaluate((key) => localStorage.getItem(key), SETTINGS_KEY);
    expect(JSON.parse(stored)).toEqual({ sensitivity: 2.2, invertY: true, showFps: false });

    await page.reload();
    await expect(page.locator("body")).toHaveAttribute("data-state", "intro", { timeout: 20_000 });
    // The pause menu is hidden after a reload, so query the controls directly.
    await expect(page.locator("#sens")).toHaveValue("2.2");
    await expect(page.locator("#invert")).toBeChecked();
    await expect(page.locator("#hud-fps-row")).toBeHidden();

    const problems = watchConsole(page);
    await page.evaluate((key) => localStorage.setItem(key, "{not json"), SETTINGS_KEY);
    await page.reload();
    await expect(page.locator("body")).toHaveAttribute("data-state", "intro", { timeout: 20_000 });
    await expect(page.locator("#sens")).toHaveValue("1");
    await expect(page.locator("#invert")).not.toBeChecked();
    expect(problems).toEqual([]);
  });

  test("uses a valid seed from the URL and ignores an invalid one", async ({ page }) => {
    await page.goto(`${URL}#seed=4242`);
    await expect(page.locator("body")).toHaveAttribute("data-state", "intro", { timeout: 20_000 });
    await expect(page.locator("#seed-value")).toHaveText("4242");
    await page.goto(`${URL}#seed=%3Cimg%20src%3Dx%3E`);
    await page.reload();
    await expect(page.locator("body")).toHaveAttribute("data-state", "intro", { timeout: 20_000 });
    await expect(page.locator("#seed-value")).toHaveText(String(DEFAULT_SEED));
    await expect(page.locator("img")).toHaveCount(0);
  });

  test("generating a new world changes the seed", async ({ page }) => {
    await enter(page);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Generate a new world" }).click();
    await expect(page.locator("#seed-value")).not.toHaveText(String(DEFAULT_SEED));
    await expect(page).toHaveURL(/#seed=\d+$/);
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("is detected and switches to gentle motion", async ({ page }) => {
      await page.goto(URL);
      await expect(page.locator("body")).toHaveAttribute("data-state", "intro", { timeout: 20_000 });
      await expect(page.locator("body")).toHaveAttribute("data-motion", "reduced");
    });
  });

  test.describe("touch", () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    test("shows a joystick that moves the player", async ({ page }) => {
      await enter(page);
      await expect(page.locator("#touch")).toBeVisible();
      await expect(page.getByRole("button", { name: "Jump" })).toBeVisible();
      const box = await page.locator("#stick").boundingBox();
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx, cy - box.height / 2, { steps: 4 });
      await expect.poll(async () => (await position(page)).z, { timeout: 10_000 }).toBeLessThan(5);
      await page.mouse.up();
      await page.getByRole("button", { name: "Pause" }).click();
      await expect(page.locator("body")).toHaveAttribute("data-state", "paused");
      await expect(page.locator("#touch")).toBeHidden();
    });
  });
});
