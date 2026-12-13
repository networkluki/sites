import { expect, test } from "@playwright/test";
import { castRay } from "../raycast.js";
import { PLAYER_RADIUS, moveWithCollision, overlapsSolid } from "../collision.js";
import { hashString, isValidSeed, mulberry32, parseSeedFromHash, randomSeed } from "../rng.js";
import { VIEW_DIST, fogFactor } from "../render.js";
import {
  CELL,
  CHUNK,
  CHUNK_CELLS,
  FLICKER_WINDOW,
  FLOOR,
  LIGHT_ON,
  SPAWN,
  countFlashes,
  createWorld,
  flickerValue,
  generateChunk,
} from "../world.js";

const URL = "/sites/backrooms/";
const PREFS_KEY = "sites.backrooms.prefs.v1";

// A tiny map: '#' is solid. Row index is y, column index is x.
function gridMap(rows) {
  return (x, y) => y < 0 || y >= rows.length || x < 0 || x >= rows[y].length || rows[y][x] === "#";
}

// 4-connected flood fill over a square block of chunks around the origin.
function floodFill(world, radiusChunks, startX, startY) {
  const size = (radiusChunks * 2 + 1) * CHUNK;
  const offset = -radiusChunks * CHUNK;
  const seen = new Uint8Array(size * size);
  const stack = [(startY - offset) * size + (startX - offset)];
  seen[stack[0]] = 1;
  while (stack.length) {
    const i = stack.pop();
    const x = i % size;
    const y = (i - x) / size;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const j = ny * size + nx;
      if (seen[j] || world.isSolid(nx + offset, ny + offset)) continue;
      seen[j] = 1;
      stack.push(j);
    }
  }
  return { seen, size, offset };
}

test.describe("seeds", () => {
  test("hash seeds are validated", () => {
    expect(parseSeedFromHash("#seed=abc-123_X")).toBe("abc-123_X");
    expect(parseSeedFromHash("seed=abc")).toBe("abc");
    expect(parseSeedFromHash("#x=1&seed=zz")).toBe("zz");
    for (const bad of ["", "#", "#seed=", "#seed=a%20b", "#seed=%3Cimg%3E", `#seed=${"a".repeat(33)}`, "#seed=a&seed=b", "#seed=ä", `#seed=${"a".repeat(300)}`]) {
      expect(parseSeedFromHash(bad), bad).toBeNull();
    }
    expect(parseSeedFromHash(null)).toBeNull();
    expect(isValidSeed("ok")).toBe(true);
    expect(isValidSeed("not ok")).toBe(false);
  });

  test("random seeds are valid and hashing is stable", () => {
    for (let i = 0; i < 20; i += 1) expect(randomSeed()).toMatch(/^[a-z0-9]{8}$/);
    expect(hashString("backrooms")).toBe(hashString("backrooms"));
    expect(hashString("backrooms")).not.toBe(hashString("backroomz"));
    const rand = mulberry32(42);
    for (let i = 0; i < 100; i += 1) {
      const value = rand();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

test.describe("world generation", () => {
  test("the same seed always gives the same chunk, another seed a different one", () => {
    const seed = hashString("determinism");
    for (const [cx, cy] of [[0, 0], [5, -3], [-12, 40]]) {
      const a = generateChunk(seed, cx, cy);
      const b = generateChunk(seed, cx, cy);
      expect(Buffer.from(a.tiles).equals(Buffer.from(b.tiles))).toBe(true);
      expect(Buffer.from(a.variant).equals(Buffer.from(b.variant))).toBe(true);
      expect(a.lights).toEqual(b.lights);
    }
    const other = generateChunk(hashString("something else"), 5, -3);
    expect(Buffer.from(other.tiles).equals(Buffer.from(generateChunk(seed, 5, -3).tiles))).toBe(false);
  });

  test("generation order does not matter, including light across chunk borders", () => {
    const coords = [];
    for (let cy = -2; cy <= 2; cy += 1) for (let cx = -2; cx <= 2; cx += 1) coords.push([cx, cy]);
    const a = createWorld("order");
    const b = createWorld("order");
    for (const [cx, cy] of coords) a.chunk(cx, cy);
    for (const [cx, cy] of [...coords].reverse()) b.chunk(cx, cy);
    for (let y = -40; y < 40; y += 1) {
      for (let x = -40; x < 40; x += 1) {
        expect(a.tileAt(x, y)).toBe(b.tileAt(x, y));
      }
    }
    // Light near the border between chunks (0,0) and (1,0), queried from either side first.
    const c = createWorld("order");
    const d = createWorld("order");
    const samples = [];
    for (let y = 0; y < CHUNK; y += 1) for (const x of [CHUNK - 2, CHUNK - 1, CHUNK, CHUNK + 1]) samples.push([x, y]);
    const fromC = samples.map(([x, y]) => c.lightAt(x, y));
    const fromD = [...samples].reverse().map(([x, y]) => d.lightAt(x, y)).reverse();
    expect(fromC).toEqual(fromD);
    // Light is continuous across the border: neighbouring tiles differ only a little.
    for (let y = 0; y < CHUNK; y += 1) expect(Math.abs(c.lightAt(CHUNK - 1, y) - c.lightAt(CHUNK, y))).toBeLessThan(0.5);
  });

  test("chunk borders always have openings that lead into floor on both sides", () => {
    for (const seedText of ["border-a", "border-b", "border-c"]) {
      const world = createWorld(seedText);
      for (let cy = -3; cy <= 3; cy += 1) {
        for (let cx = -3; cx <= 3; cx += 1) {
          const x0 = cx * CHUNK;
          const y0 = cy * CHUNK;
          let west = 0;
          let north = 0;
          for (let t = 0; t < CHUNK; t += 1) {
            if (t % CELL === 0) continue; // corners
            if (!world.isSolid(x0, y0 + t)) {
              west += 1;
              expect(world.isSolid(x0 - 1, y0 + t), `west of ${cx},${cy}`).toBe(false);
              expect(world.isSolid(x0 + 1, y0 + t), `east of ${cx},${cy}`).toBe(false);
            }
            if (!world.isSolid(x0 + t, y0)) {
              north += 1;
              expect(world.isSolid(x0 + t, y0 - 1)).toBe(false);
              expect(world.isSolid(x0 + t, y0 + 1)).toBe(false);
            }
          }
          expect(west, `west border of ${cx},${cy}`).toBeGreaterThan(0);
          expect(north, `north border of ${cx},${cy}`).toBeGreaterThan(0);
        }
      }
    }
  });

  test("world lookups match the chunk data, also at negative coordinates", () => {
    const world = createWorld("lookup");
    const chunk = generateChunk(world.seedHash, -1, -2);
    for (const [lx, ly] of [[0, 0], [31, 31], [5, 17], [12, 0]]) {
      expect(world.tileAt(-CHUNK + lx, -2 * CHUNK + ly)).toBe(chunk.tiles[ly * CHUNK + lx]);
      expect(world.tileAt(-CHUNK + lx + 0.7, -2 * CHUNK + ly + 0.2)).toBe(chunk.tiles[ly * CHUNK + lx]);
    }
  });

  test("every floor tile is reachable from the spawn, out to far chunks", () => {
    for (const seedText of ["connect-1", "connect-2", "connect-3", "x"]) {
      const world = createWorld(seedText);
      const radius = 4;
      const { seen, size, offset } = floodFill(world, radius, Math.floor(SPAWN.x), Math.floor(SPAWN.y));
      let floor = 0;
      let reached = 0;
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          if (!world.isSolid(x + offset, y + offset)) {
            floor += 1;
            if (seen[y * size + x]) reached += 1;
          }
        }
      }
      expect(floor).toBeGreaterThan(size * size * 0.4);
      expect(reached, seedText).toBe(floor);
      // Spot-check the far corners of the block.
      const corner = (cx, cy) => {
        for (let y = 1; y < CHUNK; y += 1) {
          for (let x = 1; x < CHUNK; x += 1) {
            const wx = cx * CHUNK + x - offset;
            const wy = cy * CHUNK + y - offset;
            if (seen[wy * size + wx]) return true;
          }
        }
        return false;
      };
      expect(corner(radius, radius)).toBe(true);
      expect(corner(-radius, -radius)).toBe(true);
      expect(corner(radius, -radius)).toBe(true);
    }
  });

  test("the spawn area is an open, lit room for every seed", () => {
    for (const seedText of ["spawn-1", "spawn-2", "spawn-3", "spawn-4", "a", "Z"]) {
      const world = createWorld(seedText);
      expect(overlapsSolid(world.isSolid, SPAWN.x, SPAWN.y, PLAYER_RADIUS)).toBe(false);
      for (let y = 13; y <= 19; y += 1) {
        for (let x = 13; x <= 19; x += 1) expect(world.isSolid(x, y), `${seedText} ${x},${y}`).toBe(false);
      }
      const lights = world.chunk(0, 0).lights.filter((l) => l.x >= 13 && l.x <= 19 && l.y >= 13 && l.y <= 19);
      expect(lights).toHaveLength(4);
      expect(lights.every((l) => l.state === LIGHT_ON)).toBe(true);
      expect(world.lightAt(SPAWN.x, SPAWN.y)).toBeGreaterThan(0.8);
    }
  });

  test("the chunk cache stays bounded on long walks", () => {
    const world = createWorld("cache");
    for (let i = 0; i < 400; i += 1) world.tileAt(i * CHUNK, 0);
    expect(world.cachedChunks()).toBeLessThanOrEqual(160);
    expect(CHUNK).toBe(CELL * CHUNK_CELLS);
  });
});

test.describe("collision", () => {
  const map = gridMap([
    "##########",
    "#........#",
    "#........#",
    "#...##...#",
    "#........#",
    "##########",
  ]);

  test("moving into a wall stops flush against it", () => {
    const r = moveWithCollision(map, 2.5, 2.5, 10, 0);
    expect(r.blockedX).toBe(true);
    expect(r.x).toBeCloseTo(9 - PLAYER_RADIUS, 4);
    expect(r.y).toBe(2.5);
    expect(overlapsSolid(map, r.x, r.y)).toBe(false);
  });

  test("diagonal pushes slide along the wall", () => {
    // Pressed against the right wall, moving right and down: x stays, y keeps moving.
    const r = moveWithCollision(map, 9 - PLAYER_RADIUS - 0.01, 1.5, 0.5, 0.6);
    expect(r.blockedX).toBe(true);
    expect(r.blockedY).toBe(false);
    expect(r.y).toBeCloseTo(2.1, 6);
    expect(r.x).toBeLessThan(9 - PLAYER_RADIUS + 1e-9);
  });

  test("fast moves cannot tunnel through a one-tile wall", () => {
    // The block at x=4..5, y=3 is one tile deep from above.
    const r = moveWithCollision(map, 4.5, 2.5, 0, 3);
    expect(r.y).toBeLessThanOrEqual(3 - PLAYER_RADIUS);
    const thin = gridMap(["#.#.#", "#.#.#", "#.#.#"]);
    const t = moveWithCollision(thin, 1.5, 1.5, 50, 0);
    expect(t.x).toBeLessThan(2);
  });

  test("random movement never ends inside a wall", () => {
    const world = createWorld("fuzz");
    const rand = mulberry32(7);
    let x = SPAWN.x;
    let y = SPAWN.y;
    for (let i = 0; i < 3000; i += 1) {
      const angle = rand() * Math.PI * 2;
      const length = rand() < 0.1 ? rand() * 6 : rand() * 0.5;
      const next = moveWithCollision(world.isSolid, x, y, Math.cos(angle) * length, Math.sin(angle) * length);
      expect(overlapsSolid(world.isSolid, next.x, next.y)).toBe(false);
      x = next.x;
      y = next.y;
    }
  });
});

test.describe("ray casting", () => {
  const room = gridMap([
    "#####",
    "#...#",
    "#...#",
    "#...#",
    "#####",
  ]);

  test("distances to walls in a known map", () => {
    const east = castRay(room, 2.5, 2.5, 1, 0);
    expect(east.hit).toBe(true);
    expect(east.dist).toBeCloseTo(1.5, 10);
    expect([east.mapX, east.mapY, east.side]).toEqual([4, 2, 0]);
    expect(east.wallX).toBeCloseTo(0.5, 10);

    const north = castRay(room, 2.5, 2.5, 0, -1);
    expect(north.dist).toBeCloseTo(1.5, 10);
    expect([north.mapX, north.mapY, north.side]).toEqual([2, 0, 1]);

    const len = Math.hypot(1, 0.5);
    const slanted = castRay(room, 2.5, 2.5, 1 / len, 0.5 / len);
    expect(slanted.dist).toBeCloseTo(1.5 * len, 10);
    expect([slanted.mapX, slanted.mapY]).toEqual([4, 3]);
    expect(slanted.wallX).toBeCloseTo(0.25, 10);

    const west = castRay(room, 1.2, 1.7, -1, 0);
    expect(west.dist).toBeCloseTo(0.2, 10);
  });

  test("camera rays give the perpendicular distance", () => {
    // Facing east at a flat wall, every ray reports the same distance.
    const wall = gridMap(Array.from({ length: 13 }, () => "......#"));
    for (const cameraX of [-1, -0.5, 0, 0.5, 1]) {
      const r = castRay(wall, 1.5, 6.5, 1, 0.66 * cameraX);
      expect([r.hit, r.mapX]).toEqual([true, 6]);
      expect(r.dist).toBeCloseTo(4.5, 10);
    }
  });

  test("rays stop at the maximum distance", () => {
    const open = () => false;
    expect(castRay(open, 0.5, 0.5, 1, 0, 10).hit).toBe(false);
    expect(castRay(room, 2.5, 2.5, 1, 0, 1).hit).toBe(false);
  });
});

test.describe("lights and fog", () => {
  test("flicker stays well below three flashes per second and is off when disabled", () => {
    for (const seed of [1, 99, 12345, 4242424]) {
      // Every one-second window has at most one dip.
      for (let start = 0; start < 60; start += 0.25) expect(countFlashes(seed, start, start + 1)).toBeLessThanOrEqual(1);
      expect(countFlashes(seed, 0, 120)).toBeLessThanOrEqual(Math.ceil(120 / FLICKER_WINDOW));
      for (let t = 0; t < 30; t += 0.05) expect(flickerValue(t, seed, false)).toBe(1);
    }
    // Some light does flicker when enabled.
    expect(countFlashes(12345, 0, 60)).toBeGreaterThan(0);
  });

  test("fog fades out completely at the view distance", () => {
    expect(fogFactor(0)).toBeCloseTo(1, 10);
    expect(fogFactor(VIEW_DIST)).toBe(0);
    let previous = 2;
    for (let d = 0; d < VIEW_DIST; d += 0.5) {
      const f = fogFactor(d);
      expect(f).toBeLessThan(previous);
      previous = f;
    }
  });
});

test.describe("page", () => {
  // Every page test also fails on console errors, warnings or uncaught exceptions.
  let problems = [];
  test.beforeEach(async ({ context }) => {
    problems = [];
    const watch = (page) => {
      page.on("console", (msg) => {
        if (msg.type() === "error" || msg.type() === "warning") problems.push(`${msg.type()}: ${msg.text()}`);
      });
      page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
    };
    context.on("page", watch);
  });

  test.afterEach(async () => {
    expect(problems, "console errors or warnings").toEqual([]);
  });

  const hudPos = (page) => page.locator("#hud-pos");

  test("start overlay, then walking with W changes the coordinates", async ({ page }) => {
    await page.goto(`${URL}#seed=walk-test`);
    await expect(page.locator("body")).toHaveAttribute("data-state", "intro");
    await expect(page.locator("#overlay")).toBeVisible();
    await expect(hudPos(page)).toHaveText("x 16.5, y 16.5");
    await page.getByRole("button", { name: "Click to start" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-state", "running");
    await expect(page.locator("#overlay")).toBeHidden();

    await page.keyboard.down("KeyW");
    // Hold W until both the position and the distance counter have moved. The counter shows
    // whole metres (rounded down), so it reads "0 m" until a full metre has been walked, and
    // each frame advances at most 0.1 s, so a slow machine walks more slowly.
    await expect.poll(async () => Number((await hudPos(page).textContent()).match(/x (-?[\d.]+)/)[1]), { timeout: 15_000 }).toBeGreaterThan(17.2);
    await expect(page.locator("#hud-dist")).not.toHaveText("0 m", { timeout: 15_000 });
    await page.keyboard.up("KeyW");
    await expect(page.locator("#hud-dist")).not.toHaveText("0 m");
    // Facing east at the start: y stays the same.
    await expect(hudPos(page)).toHaveText(/y 16\.5$/);
  });

  test("Escape pauses with the controls shown, Resume continues", async ({ page }) => {
    await page.goto(`${URL}#seed=pause-test`);
    await page.getByRole("button", { name: "Click to start" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-state", "running");
    await page.keyboard.press("Escape");
    await expect(page.locator("body")).toHaveAttribute("data-state", "paused");
    await expect(page.locator("#overlay-title")).toHaveText("Paused");
    await expect(page.locator("#overlay")).toContainText("Shift");
    await expect(page.locator("#btn-start")).toHaveText("Resume");
    await expect(page.locator("#btn-start")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("body")).toHaveAttribute("data-state", "running");
  });

  test("hiding the tab pauses the game", async ({ page }) => {
    await page.goto(`${URL}#seed=hidden-test`);
    await page.getByRole("button", { name: "Click to start" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-state", "running");
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(page.locator("body")).toHaveAttribute("data-state", "paused");
  });

  test("M toggles the minimap, the button too, and the choice is remembered", async ({ page }) => {
    await page.goto(`${URL}#seed=map-test`);
    await expect(page.locator("#minimap")).toBeHidden();
    await page.getByRole("button", { name: "Click to start" }).click();
    await page.keyboard.press("m");
    await expect(page.locator("#minimap")).toBeVisible();
    await expect(page.getByRole("button", { name: "Minimap" })).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("m");
    await expect(page.locator("#minimap")).toBeHidden();
    // While the mouse is captured every click goes to the view, so pause first.
    await page.keyboard.press("Escape");
    await expect(page.locator("body")).toHaveAttribute("data-state", "paused");
    await page.getByRole("button", { name: "Minimap" }).click();
    await expect(page.locator("#minimap")).toBeVisible();
    await page.reload();
    await expect(page.locator("#minimap")).toBeVisible();
    expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).minimap, PREFS_KEY)).toBe(true);
  });

  test("the seed in the hash is used: same seed, same view; other seed, other view", async ({ page, context }) => {
    await page.goto(`${URL}#seed=Hello-World_42`);
    await expect(page.locator("#hud-seed")).toHaveText("Hello-World_42");
    await expect(page.locator("#overlay-seed")).toHaveText("Hello-World_42");
    expect(await page.evaluate(() => location.hash)).toBe("#seed=Hello-World_42");
    const first = await page.locator("#view").evaluate((canvas) => canvas.toDataURL());

    const again = await context.newPage();
    await again.goto(`${URL}#seed=Hello-World_42`);
    await expect(again.locator("#hud-seed")).toHaveText("Hello-World_42");
    expect(await again.locator("#view").evaluate((canvas) => canvas.toDataURL())).toBe(first);

    const other = await context.newPage();
    await other.goto(`${URL}#seed=another-place`);
    await expect(other.locator("#hud-seed")).toHaveText("another-place");
    expect(await other.locator("#view").evaluate((canvas) => canvas.toDataURL())).not.toBe(first);
  });

  for (const bad of ["%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E", "", "has%20space", "a".repeat(40)]) {
    test(`an invalid seed in the hash is ignored (${bad.slice(0, 12) || "empty"})`, async ({ page }) => {
      await page.goto(`${URL}#seed=${bad}`);
      const seed = await page.locator("#hud-seed").textContent();
      expect(seed).toMatch(/^[a-z0-9]{8}$/);
      expect(await page.evaluate(() => location.hash)).toBe(`#seed=${seed}`);
      await expect(page.locator("#status")).toContainText("not valid");
      await expect(page.locator("#overlay img")).toHaveCount(0);
    });
  }

  test("editing the hash loads a valid seed and ignores an invalid one", async ({ page }) => {
    await page.goto(`${URL}#seed=first-seed`);
    await page.evaluate(() => {
      location.hash = "#seed=second-seed";
    });
    await expect(page.locator("#hud-seed")).toHaveText("second-seed");
    await page.evaluate(() => {
      location.hash = "#seed=<b>no</b>";
    });
    await expect(page.locator("#status")).toHaveText("Ignored an invalid seed in the address.");
    await expect(page.locator("#hud-seed")).toHaveText("second-seed");
    expect(await page.evaluate(() => location.hash)).toBe("#seed=second-seed");
  });

  test("New seed makes a fresh world and resets the walk", async ({ page }) => {
    await page.goto(`${URL}#seed=old-seed`);
    await page.getByRole("button", { name: "Click to start" }).click();
    await page.keyboard.down("KeyW");
    await expect(page.locator("#hud-dist")).not.toHaveText("0 m", { timeout: 10_000 });
    await page.keyboard.up("KeyW");
    await page.keyboard.press("Escape");
    await expect(page.locator("body")).toHaveAttribute("data-state", "paused");
    await page.getByRole("button", { name: "New seed" }).first().click();
    const seed = await page.locator("#hud-seed").textContent();
    expect(seed).toMatch(/^[a-z0-9]{8}$/);
    expect(await page.evaluate(() => location.hash)).toBe(`#seed=${seed}`);
    await expect(hudPos(page)).toHaveText("x 16.5, y 16.5");
    await expect(page.locator("#hud-dist")).toHaveText("0 m");
  });

  test("flicker is on by default and can be switched off", async ({ page }) => {
    await page.goto(`${URL}#seed=flicker-test`);
    await expect(page.getByLabel("Flickering lights")).toBeChecked();
    await expect(page.locator("body")).toHaveAttribute("data-flicker", "on");
    await page.getByLabel("Flickering lights").uncheck();
    await expect(page.locator("body")).toHaveAttribute("data-flicker", "off");
  });

  test("the hum stays off until it is switched on", async ({ page }) => {
    await page.goto(`${URL}#seed=hum-test`);
    const hum = page.getByRole("button", { name: /^Hum/ });
    await expect(hum).toHaveAttribute("aria-pressed", "false");
    await hum.click();
    await expect(hum).toHaveAttribute("aria-pressed", "true");
    await expect(hum).toHaveText("Hum on");
    await hum.click();
    await expect(hum).toHaveAttribute("aria-pressed", "false");
  });

  test("corrupt preferences do not break the page", async ({ page }) => {
    await page.goto(`${URL}#seed=prefs-test`);
    await page.evaluate((key) => localStorage.setItem(key, "{not json"), PREFS_KEY);
    await page.reload();
    await expect(page.locator("#minimap")).toBeHidden();
    await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({ minimap: "yes", sensitivity: 1e9 })), PREFS_KEY);
    await page.reload();
    await expect(page.locator("#minimap")).toBeHidden();
    await expect(page.getByLabel("Look sensitivity")).toHaveValue("1");
  });

  test("the view is actually rendered", async ({ page }) => {
    await page.goto(`${URL}#seed=render-test`);
    const stats = await page.locator("#view").evaluate((canvas) => {
      const data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
      const colours = new Set();
      for (let i = 0; i < data.length; i += 4 * 97) colours.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
      return { width: canvas.width, height: canvas.height, colours: colours.size };
    });
    expect(stats.width).toBeGreaterThanOrEqual(240);
    expect(stats.colours).toBeGreaterThan(50);
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("flicker is disabled", async ({ page }) => {
    await page.goto(`${URL}#seed=calm`);
    await expect(page.getByLabel("Flickering lights")).not.toBeChecked();
    await expect(page.locator("body")).toHaveAttribute("data-flicker", "off");
  });
});

test.describe("touch and small screens", () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

  test("tap to start shows the joystick; no horizontal scrolling", async ({ page }) => {
    await page.goto(`${URL}#seed=touch-test`);
    await expect(page.getByRole("button", { name: "Tap to start" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await page.getByRole("button", { name: "Tap to start" }).tap();
    await expect(page.locator("body")).toHaveAttribute("data-state", "running");
    await expect(page.locator("#stick")).toBeVisible();
  });
});
