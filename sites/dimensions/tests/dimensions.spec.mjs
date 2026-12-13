// Unit tests for the geometry modules (run in Node, no browser) and end-to-end tests
// for the explorer page: jumps by button and key, counts table, hash links, reduced
// motion, sliders, shadow comparison, stored preferences and narrow phone layouts.
import { expect, test } from "@playwright/test";
import {
  AXES,
  MAX_DIM,
  alternatingSum,
  binomial,
  cubeEdges,
  cubeFaces,
  cubeVertices,
  diagonalSlice,
  elementCounts,
  faceCount,
  jumpCounts,
  squareFaces,
  totalElements,
} from "../ncube.js";
import { PLANES, apply, determinant, identity, isOrthogonal, multiply, planeRotation, planesFor, rotationMatrix, transpose } from "../linalg.js";
import { MIN_DEPTH, parallelDrop, perspectiveDrop, projectDown, shadowPoint, tilt3, toScreen } from "../projection.js";
import { SHIFT_PHASE, buildFrame, extrusionOffsets, fitRadius, smoothstep, tiltAmount } from "../scene.js";
import { FLOOR, HALF, LIFT, LIGHT, convexHull, cubeShadowScene, tesseractShadowScene } from "../shadow.js";
import {
  DEFAULT_PREFS,
  PREFS_KEY,
  clampAngles,
  formatHash,
  normalizeDegrees,
  parseHash,
  parsePrefs,
  planSteps,
  serializePrefs,
  spinAngles,
  stepSeconds,
} from "../state.js";
import { canvasLabel, jumpCaption, jumpSentence, planesHint, statusSentence } from "../content.js";

const URL = "/sites/dimensions/";
const dist = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
const norm = (v) => Math.hypot(...v);

// --- unit: n-cubes -----------------------------------------------------------------------

test.describe("n-cube generation", () => {
  test("has 2^n vertices and n·2^(n−1) edges for n = 0..5", () => {
    const expected = [
      [1, 0],
      [2, 1],
      [4, 4],
      [8, 12],
      [16, 32],
      [32, 80],
    ];
    for (let n = 0; n <= MAX_DIM; n += 1) {
      expect(cubeVertices(n), `n=${n}`).toHaveLength(2 ** n);
      expect(cubeEdges(n), `n=${n}`).toHaveLength(n === 0 ? 0 : n * 2 ** (n - 1));
      expect([cubeVertices(n).length, cubeEdges(n).length]).toEqual(expected[n]);
    }
  });

  test("vertices are the distinct ±1 points and edges join neighbours along one axis", () => {
    for (let n = 1; n <= MAX_DIM; n += 1) {
      const vertices = cubeVertices(n);
      expect(new Set(vertices.map((v) => v.join(","))).size).toBe(2 ** n);
      for (const v of vertices) {
        expect(v).toHaveLength(n);
        expect(v.every((c) => c === 1 || c === -1)).toBe(true);
      }
      const degree = new Array(vertices.length).fill(0);
      for (const { a, b, axis } of cubeEdges(n)) {
        const diff = vertices[a].map((c, j) => (c !== vertices[b][j] ? j : -1)).filter((j) => j >= 0);
        expect(diff).toEqual([axis]);
        expect(dist(vertices[a], vertices[b])).toBe(2);
        degree[a] += 1;
        degree[b] += 1;
      }
      expect(degree.every((d) => d === n)).toBe(true); // every vertex has n edges
    }
    expect(cubeVertices(0)).toEqual([[]]);
  });

  test("k-face counts follow 2^(n−k)·C(n,k) and match the generated faces", () => {
    expect(elementCounts(3)).toEqual([8, 12, 6, 1]);
    expect(elementCounts(4)).toEqual([16, 32, 24, 8, 1]);
    expect(elementCounts(5)).toEqual([32, 80, 80, 40, 10, 1]);
    for (let n = 0; n <= MAX_DIM; n += 1) {
      expect(faceCount(n, 0)).toBe(2 ** n);
      if (n > 0) expect(faceCount(n, 1)).toBe(n * 2 ** (n - 1));
      for (let k = 0; k <= n; k += 1) {
        const faces = cubeFaces(n, k);
        expect(faces, `n=${n} k=${k}`).toHaveLength(faceCount(n, k));
        expect(new Set(faces.map((f) => f.vertices.slice().sort((x, y) => x - y).join(","))).size).toBe(faces.length);
        for (const f of faces) expect(f.vertices).toHaveLength(2 ** k);
      }
      expect(faceCount(n, n + 1)).toBe(0);
      expect(alternatingSum(n)).toBe(1);
      expect(totalElements(n)).toBe(3 ** n);
    }
    expect(binomial(5, 2)).toBe(10);
    expect(binomial(4, 7)).toBe(0);
    expect(faceCount(3, -1)).toBe(0);
  });

  test("square faces are cycles of four edges", () => {
    for (let n = 2; n <= MAX_DIM; n += 1) {
      const vertices = cubeVertices(n);
      for (const { cycle } of squareFaces(n)) {
        for (let i = 0; i < 4; i += 1) expect(dist(vertices[cycle[i]], vertices[cycle[(i + 1) % 4]])).toBe(2);
      }
    }
  });

  test("each jump doubles every count and adds the trails", () => {
    expect(jumpCounts(0)).toBeNull();
    for (let n = 1; n <= MAX_DIM; n += 1) {
      const before = elementCounts(n - 1);
      for (const { k, copied, swept, total } of jumpCounts(n)) {
        expect(copied + swept).toBe(total);
        expect(total).toBe(faceCount(n, k));
        expect(copied).toBe(k < n ? 2 * before[k] : 0);
      }
    }
    // The original copy of the (n−1)-cube is the first half of the n-cube's vertices.
    expect(cubeVertices(4).slice(0, 8).map((v) => v.slice(0, 3))).toEqual(cubeVertices(3));
  });

  test("rejects dimensions outside 0..5", () => {
    for (const bad of [-1, 6, 2.5, "3", null, Number.NaN]) {
      expect(() => cubeVertices(bad), String(bad)).toThrow(RangeError);
      expect(() => cubeEdges(bad), String(bad)).toThrow(RangeError);
    }
  });

  test("corner-first slices: triangle, hexagon; tetrahedron, truncated tetrahedron, octahedron", () => {
    expect(diagonalSlice(3, 0.5)).toHaveLength(3);
    const hexagon = diagonalSlice(3, 1.5);
    expect(hexagon).toHaveLength(6);
    // Regular hexagon: every point has exactly two neighbours at the side length.
    const side = Math.min(...hexagon.slice(1).map((p) => dist(p, hexagon[0])));
    for (const p of hexagon) {
      expect(hexagon.filter((q) => Math.abs(dist(p, q) - side) < 1e-9)).toHaveLength(2);
    }
    expect(diagonalSlice(3, 2.5)).toHaveLength(3);

    expect(diagonalSlice(4, 0.5)).toHaveLength(4); // tetrahedron
    expect(diagonalSlice(4, 1.5)).toHaveLength(12); // truncated tetrahedron
    const octahedron = diagonalSlice(4, 2);
    expect(octahedron).toHaveLength(6);
    // Regular octahedron: each vertex has 4 neighbours at √2 and one opposite at 2.
    for (const p of octahedron) {
      const ds = octahedron.filter((q) => q !== p).map((q) => dist(p, q)).sort((x, y) => x - y);
      expect(ds.slice(0, 4).every((d) => Math.abs(d - Math.SQRT2) < 1e-9)).toBe(true);
      expect(ds[4]).toBeCloseTo(2, 9);
    }
    expect(diagonalSlice(4, 5)).toHaveLength(0);
    expect(diagonalSlice(3, Number.NaN)).toHaveLength(0);
  });
});

// --- unit: rotations -----------------------------------------------------------------

test.describe("rotation matrices", () => {
  test("every plane rotation is orthogonal with determinant 1", () => {
    for (let n = 2; n <= MAX_DIM; n += 1) {
      for (const { i, j } of planesFor(n)) {
        for (const angle of [0, 0.3, 1, Math.PI / 2, 2.5, -1.2, Math.PI]) {
          const r = planeRotation(n, i, j, angle);
          expect(isOrthogonal(r), `n=${n} ${i}${j} ${angle}`).toBe(true);
          expect(determinant(r)).toBeCloseTo(1, 12);
        }
      }
    }
  });

  test("turns e_i towards e_j and leaves the other axes fixed", () => {
    const r = planeRotation(4, 0, 3, Math.PI / 6); // XW
    expect(apply(r, [1, 0, 0, 0])).toEqual([Math.cos(Math.PI / 6), 0, 0, Math.sin(Math.PI / 6)].map((x) => expect.closeTo(x, 12)));
    expect(apply(r, [0, 1, 0, 0])).toEqual([0, 1, 0, 0]);
    expect(apply(r, [0, 0, 1, 0])).toEqual([0, 0, 1, 0]); // the YZ plane stays fixed
    expect(planeRotation(3, 0, 1, Math.PI / 2).map((row) => row.map((x) => Math.round(x)))).toEqual([
      [0, -1, 0],
      [1, 0, 0],
      [0, 0, 1],
    ]);
  });

  test("combined rotations stay orthogonal, keep lengths and invert by transposing", () => {
    const angles = { XY: 0.4, XZ: -1.1, XW: 2.2, YV: 0.7, ZW: -0.3, WV: 1.9 };
    for (let n = 2; n <= MAX_DIM; n += 1) {
      const r = rotationMatrix(n, angles);
      expect(isOrthogonal(r)).toBe(true);
      expect(determinant(r)).toBeCloseTo(1, 10);
      const v = [0.3, -1.2, 2, 0.5, -0.7].slice(0, n);
      expect(norm(apply(r, v))).toBeCloseTo(norm(v), 12);
      const back = multiply(transpose(r), r);
      back.forEach((row, a) => row.forEach((x, b) => expect(x).toBeCloseTo(a === b ? 1 : 0, 12)));
    }
    expect(rotationMatrix(3, { XW: 1 })).toEqual(identity(3)); // planes outside 3D are ignored
    expect(rotationMatrix(2, { XY: "junk" })).toEqual(identity(2));
  });

  test("n(n−1)/2 planes per dimension and a determinant that detects reflections", () => {
    expect([0, 1, 2, 3, 4, 5].map((n) => planesFor(n).length)).toEqual([0, 0, 1, 3, 6, 10]);
    expect(PLANES.map((p) => p.key)).toEqual(["XY", "XZ", "XW", "XV", "YZ", "YW", "YV", "ZW", "ZV", "WV"]);
    expect(determinant([[2, 0], [0, 3]])).toBe(6);
    expect(determinant([[0, 1], [1, 0]])).toBe(-1);
    expect(determinant([[1, 2], [2, 4]])).toBe(0);
    expect(isOrthogonal([[1, 1], [0, 1]])).toBe(false);
    expect(() => planeRotation(3, 0, 3, 1)).toThrow(RangeError);
    expect(() => planeRotation(3, 1, 1, 1)).toThrow(RangeError);
  });
});

// --- unit: projections ---------------------------------------------------------------

test.describe("projections", () => {
  test("perspective keeps the w = 0 slice, enlarges points near the light, stays on the ray", () => {
    expect(perspectiveDrop([1, 2, 3, 0], 4)).toEqual([1, 2, 3]);
    expect(perspectiveDrop([1, 1, 1, 1], 4)).toEqual([4 / 3, 4 / 3, 4 / 3]);
    expect(perspectiveDrop([1, 1, 1, -1], 4)).toEqual([0.8, 0.8, 0.8]);
    // Light L = (0,0,0,d), point P and its image S (with w = 0) are collinear.
    const d = 4;
    const p = [0.7, -0.4, 1.1, 1.5];
    const s = [...perspectiveDrop(p, d), 0];
    const light = [0, 0, 0, d];
    const lp = p.map((x, i) => x - light[i]);
    const ls = s.map((x, i) => x - light[i]);
    const ratio = ls[3] / lp[3];
    lp.forEach((x, i) => expect(ls[i]).toBeCloseTo(x * ratio, 12));
    // Points at or beyond the light are clamped instead of exploding to Infinity.
    expect(perspectiveDrop([1, 5], 4).every(Number.isFinite)).toBe(true);
    expect(perspectiveDrop([1, 4], 4)[0]).toBeCloseTo(1 / MIN_DEPTH, 9);
    expect(perspectiveDrop([], 4)).toEqual([]);
  });

  test("parallel projection drops coordinates; projectDown reaches 3D from any dimension", () => {
    expect(parallelDrop([1, 2, 3, 4])).toEqual([1, 2, 3]);
    expect(projectDown([1, 2, 3, 4, 5], 3, "parallel")).toEqual([1, 2, 3]);
    expect(projectDown([1, 1, 1, 0, 0], 3, "perspective", 4)).toEqual([1, 1, 1]);
    expect(projectDown([2], 3)).toEqual([2, 0, 0]);
    expect(projectDown([], 3)).toEqual([0, 0, 0]);
  });

  test("tilt keeps lengths and the screen mapping puts the origin in the centre", () => {
    const p = [0.4, -1.3, 0.9];
    expect(norm(tilt3(p, 0.36, 0.62))).toBeCloseTo(norm(p), 12);
    expect(tilt3(p, 0, 0)).toEqual(p);
    expect(toScreen([0, 0, 0], { cx: 100, cy: 50, scale: 10, camera: 7 })).toEqual({ x: 100, y: 50, depth: 0 });
    const up = toScreen([0, 1, 0], { cx: 100, cy: 50, scale: 10, camera: 7 });
    expect(up.y).toBeLessThan(50); // +y is up on screen
    const near = toScreen([1, 0, 2], { cx: 0, cy: 0, scale: 10, camera: 7 });
    const far = toScreen([1, 0, -2], { cx: 0, cy: 0, scale: 10, camera: 7 });
    expect(near.x).toBeGreaterThan(far.x);
  });

  test("shadows land on the plane along the light ray", () => {
    const light = [0, 4, 0];
    const s = shadowPoint([1, 1, 0.5], light, 1, -1);
    expect(s[1]).toBeCloseTo(-1, 12);
    expect(s[0]).toBeCloseTo(5 / 3, 12); // (4 − (−1)) / (4 − 1) = 5/3
    expect(shadowPoint([1, 5, 0], light, 1, -1)).toBeNull(); // above the lamp: no shadow
    expect(shadowPoint([1, 1, 0], [0, -2, 0], 1, -1)).toBeNull(); // lamp below the floor
  });
});

// --- unit: frames, state, shadows, texts ---------------------------------------------

test.describe("frames and state", () => {
  test("a jump slides the old shape back, then drags the copy out", () => {
    expect(extrusionOffsets(0)).toEqual({ original: 0, copy: 0 });
    expect(extrusionOffsets(SHIFT_PHASE)).toEqual({ original: -1, copy: -1 });
    expect(extrusionOffsets(1)).toEqual({ original: -1, copy: 1 });
    expect(smoothstep(-1)).toBe(0);
    expect(smoothstep(2)).toBe(1);
    expect(tiltAmount(2)).toBe(0);
    expect(tiltAmount(3)).toBe(1);
    expect(fitRadius(4.5)).toBeGreaterThan(fitRadius(4));
  });

  test("frames carry every vertex and edge, with the new trails marked while jumping", () => {
    for (let n = 0; n <= MAX_DIM; n += 1) {
      const frame = buildFrame({ dim: n, anglesDeg: { XY: 20, XW: 40, YV: 10 } });
      expect(frame.points).toHaveLength(2 ** n);
      expect(frame.edges).toHaveLength(faceCount(n, 1));
      expect(frame.points.every((p) => p.length === 3 && p.every(Number.isFinite))).toBe(true);
      expect(frame.edges.some((e) => e.fresh)).toBe(false);
    }
    // At t = 0 the copy sits exactly on the original, so the tesseract looks like the cube.
    const start = buildFrame({ dim: 4, t: 0, anglesDeg: { XY: 30 } });
    for (let i = 0; i < 8; i += 1) start.points[i].forEach((x, k) => expect(start.points[i + 8][k]).toBeCloseTo(x, 12));
    const mid = buildFrame({ dim: 4, t: 0.6 });
    expect(mid.edges.filter((e) => e.fresh)).toHaveLength(8);
    expect(buildFrame({ dim: 3, faces: true }).squares).toHaveLength(6);
    expect(buildFrame({ dim: 3 }).squares).toHaveLength(0);
  });

  test("hash links accept only #d=0 … #d=5", () => {
    for (let d = 0; d <= 5; d += 1) expect(parseHash(formatHash(d))).toBe(d);
    for (const bad of ["", "#", "#d=6", "#d=9", "#d=-1", "#d=4x", "#d=04", "#D=4", "#d=4&x=1", " #d=4", "#d=<img>", null, 4]) {
      expect(parseHash(bad), String(bad)).toBeNull();
    }
  });

  test("stored preferences are validated and fall back to defaults", () => {
    expect(parsePrefs(null)).toEqual({ prefs: DEFAULT_PREFS, error: null });
    expect(parsePrefs("{broken").error).toBe("not valid JSON");
    expect(parsePrefs("[1,2]").prefs).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('{"projection":"fisheye","faces":"yes"}').prefs).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("x".repeat(5000)).error).toBe("too long");
    const good = { projection: "parallel", faces: true, vertices: false };
    expect(parsePrefs(JSON.stringify(good))).toEqual({ prefs: good, error: null });
    expect(JSON.parse(serializePrefs({ ...good, extra: "<b>" }))).toEqual(good);
  });

  test("angles wrap, spin only in existing planes and steps go one dimension at a time", () => {
    expect(normalizeDegrees(190)).toBe(-170);
    expect(normalizeDegrees(-180)).toBe(180);
    expect(normalizeDegrees(720)).toBe(0);
    expect(normalizeDegrees(Number.NaN)).toBe(0);
    expect(spinAngles({}, 4, 0.05).XW).toBeCloseTo(1.2, 9);
    expect(spinAngles({}, 4, 5).XW).toBeCloseTo(2.4, 9); // a long pause never leaps ahead
    expect(spinAngles({ XY: 10 }, 1, 0.05)).toEqual({ XY: 10 });
    expect(clampAngles({ XY: 10, XW: 40, ZV: 5 }, 3)).toEqual({ XY: 10 });
    expect(planSteps(1, 4)).toEqual([
      { from: 1, to: 2 },
      { from: 2, to: 3 },
      { from: 3, to: 4 },
    ]);
    expect(planSteps(5, 3)).toEqual([
      { from: 5, to: 4 },
      { from: 4, to: 3 },
    ]);
    expect(planSteps(2, 2)).toEqual([]);
    expect(stepSeconds(1)).toBeGreaterThan(stepSeconds(4));
  });

  test("the cube's 2D shadow and the tesseract's 3D shadow have matching squares and cubes", () => {
    const cube = cubeShadowScene(0);
    const tess = tesseractShadowScene(0);
    expect(cube.shadow.every((p) => p && Math.abs(p[1] - FLOOR) < 1e-12)).toBe(true);
    const outer = (HALF * (LIGHT - FLOOR)) / (LIGHT - (LIFT + HALF));
    const inner = (HALF * (LIGHT - FLOOR)) / (LIGHT - (LIFT - HALF));
    const cubeXs = [...new Set(cube.shadow.map((p) => Math.abs(p[0]).toFixed(9)))].map(Number).sort();
    const tessXs = [...new Set(tess.shadow.map((p) => Math.abs(p[0]).toFixed(9)))].map(Number).sort();
    expect(cubeXs).toEqual([inner, outer].map((x) => Number(x.toFixed(9))));
    expect(tessXs).toEqual(cubeXs);
    expect(tess.shadow.every((p) => p.length === 3)).toBe(true);
    expect(convexHull(cube.shadow.map(([x, , z]) => [x, z]))).toHaveLength(4); // outer square
    expect(convexHull(cubeShadowScene(45).shadow.map(([x, , z]) => [x, z])).length).toBeGreaterThanOrEqual(4);
    expect(convexHull([[0, 0], [1, 0], [0.5, 0.2], [1, 1], [0, 1]])).toHaveLength(4);
    expect(convexHull([[0, 0], null, [1, 1]])).toHaveLength(2);
  });

  test("texts are built from the counts", () => {
    expect(jumpSentence(4)).toBe(
      "Jump 3D → 4D: 8 vertices × 2 = 16 vertices · 12 edges × 2 + 8 trails = 32 edges · 6 squares × 2 + 12 swept out = 24 squares · 1 cube × 2 + 6 swept out = 8 cubes.",
    );
    expect(jumpSentence(1)).toBe("Jump 0D → 1D: 1 vertex × 2 = 2 vertices · the trail is 1 edge.");
    expect(statusSentence(1)).toBe("1D line segment: 2 vertices, 1 edge.");
    expect(statusSentence(0)).toBe("0D point: 1 vertex.");
    expect(statusSentence(5)).toBe("5D penteract: 32 vertices, 80 edges, 80 squares, 40 cubes, 10 tesseracts.");
    expect(canvasLabel(4, "parallel")).toContain("parallel projection");
    expect(jumpCaption(3, 4)).toBe("Dragging the cube along W, at right angles to X, Y and Z");
    expect(jumpCaption(4, 3)).toContain("Folding the W direction away");
    expect(planesHint(4)).toBe("6 planes of rotation in 4D (n·(n−1)/2): XY, XZ, XW, YZ, YW, ZW.");
    expect(AXES).toHaveLength(MAX_DIM);
  });
});

// --- end-to-end -----------------------------------------------------------------------

function watchErrors(page) {
  const errors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") errors.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  return errors;
}

const viewer = (page) => page.locator("#viewer");
const canvasData = (page, id = "scene") => page.evaluate((cid) => document.getElementById(cid).toDataURL(), id);
// True once a canvas has at least one painted (non-transparent) pixel.
const hasInk = (page, id) => page.evaluate((cid) => {
  const c = document.getElementById(cid);
  const data = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < data.length; i += 4) if (data[i]) return true;
  return false;
}, id);
// Waits until the browser has painted two more animation frames.
const nextFrames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

// Reads a canvas once it has stopped changing: two reads two animation frames apart match.
// A change of shape is drawn on the next frame and a resize may redraw once more, which a
// slow machine can delay; a canvas that keeps changing (something rotating) fails here.
async function settledCanvas(page, id = "scene") {
  let last = await canvasData(page, id);
  for (let i = 0; i < 20; i += 1) {
    await nextFrames(page);
    const now = await canvasData(page, id);
    if (now === last) return now;
    last = now;
  }
  throw new Error(`canvas #${id} kept changing`);
}

async function settledAt(page, dim) {
  await expect(viewer(page)).toHaveAttribute("data-dim", String(dim), { timeout: 10_000 });
  await expect(viewer(page)).toHaveAttribute("data-phase", "idle");
}

test.describe("explorer", () => {
  test("starts at a point and jumps up by button with an extrusion animation", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    await expect(viewer(page)).toHaveAttribute("data-ready", "true");
    await expect(viewer(page)).toHaveAttribute("data-dim", "0");
    await expect(page.locator("#status")).toHaveText("0D point: 1 vertex.");
    await expect(page.getByRole("button", { name: "Previous" })).toBeDisabled();

    await page.getByRole("button", { name: "3D cube" }).click();
    await expect(page.getByRole("button", { name: "3D cube" })).toHaveAttribute("aria-pressed", "true");
    await expect(viewer(page)).toHaveAttribute("data-target", "3");
    await expect(viewer(page)).toHaveAttribute("data-phase", "jumping");
    await expect(page.locator("#viewer-caption")).toContainText("Dragging the");
    await settledAt(page, 3);
    await expect(page.locator("#status")).toHaveText("3D cube: 8 vertices, 12 edges, 6 squares.");
    await expect(page.locator("#dim-title")).toHaveText("3D · A cube");
    await expect(page.locator("#dim-jump")).toContainText("Jump 2D → 3D");
    await expect(page.locator("#scene")).toHaveAttribute("aria-label", /Cube \(3D\).*8 vertices and 12 edges/);
    await expect(page).toHaveURL(/#d=3$/);

    await page.getByRole("button", { name: "Next" }).click();
    await settledAt(page, 4);
    await page.getByRole("button", { name: "Previous" }).click();
    await settledAt(page, 3);
    expect(errors).toEqual([]);
  });

  test("number keys and arrow keys on the picture jump between dimensions", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    await page.keyboard.press("4");
    await expect(viewer(page)).toHaveAttribute("data-target", "4");
    await settledAt(page, 4);
    await expect(page.locator("#status")).toHaveText("4D tesseract: 16 vertices, 32 edges, 24 squares, 8 cubes.");

    await page.locator("#scene").focus();
    await page.keyboard.press("ArrowLeft");
    await settledAt(page, 3);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await settledAt(page, 5);
    await expect(page.getByRole("button", { name: "Next" })).toBeDisabled();

    // Space on the picture toggles the rotation.
    await expect(page.getByRole("button", { name: "Pause rotation" })).toBeVisible();
    await page.keyboard.press(" ");
    await expect(page.getByRole("button", { name: "Play rotation" })).toBeVisible();
    await expect(viewer(page)).toHaveAttribute("data-rotating", "false");

    // Digits typed while a select has focus are left to the select.
    await page.locator("#projection").focus();
    await page.keyboard.press("1");
    await expect(viewer(page)).toHaveAttribute("data-target", "5");
    expect(errors).toEqual([]);
  });

  test("a new target during a jump turns the running jump around", async ({ page }) => {
    await page.goto(URL + "#d=2");
    await page.keyboard.press("3");
    await expect(viewer(page)).toHaveAttribute("data-phase", "jumping");
    await page.keyboard.press("2");
    await settledAt(page, 2);
    await expect(page.locator("#status")).toHaveText("2D square: 4 vertices, 4 edges.");
  });

  test("the counts table lists every n-cube and highlights the current one", async ({ page }) => {
    await page.goto(URL + "#d=4");
    const rows = page.locator("#counts-table tbody tr");
    await expect(rows).toHaveCount(6);
    const cells = async (n) => rows.nth(n).locator("th, td").allTextContents();
    expect(await cells(0)).toEqual(["0D", "Point", "1", "0", "0", "0", "0", "0", "1"]);
    expect(await cells(3)).toEqual(["3D", "Cube", "8", "12", "6", "1", "0", "0", "27"]);
    expect(await cells(4)).toEqual(["4D", "Tesseract", "16", "32", "24", "8", "1", "0", "81"]);
    expect(await cells(5)).toEqual(["5D", "Penteract", "32", "80", "80", "40", "10", "1", "243"]);
    await expect(page.locator("#counts-table thead th")).toHaveText(["Dimension", "Shape", "Vertices", "Edges", "Squares", "Cubes", "Tesseracts", "Penteracts", "All parts"]);
    await expect(rows.nth(4)).toHaveClass(/current/);
    await expect(rows.nth(4)).toHaveAttribute("aria-current", "true");
    await expect(page.locator("#counts-verify")).toContainText("Checked in your browser");
    await page.keyboard.press("1");
    await settledAt(page, 1);
    await expect(rows.nth(1)).toHaveClass(/current/);
    await expect(rows.nth(4)).not.toHaveClass(/current/);
  });

  test("hash deep links open a dimension directly and invalid ones are ignored", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL + "#d=4");
    await expect(viewer(page)).toHaveAttribute("data-dim", "4");
    await expect(viewer(page)).toHaveAttribute("data-phase", "idle");
    await expect(page.getByRole("button", { name: "4D tesseract" })).toHaveAttribute("aria-pressed", "true");

    await page.evaluate(() => {
      window.location.hash = "#d=2";
    });
    await settledAt(page, 2);

    await page.evaluate(() => {
      window.location.hash = "#d=8";
    });
    await expect(page).toHaveURL(/#d=2$/);
    await expect(viewer(page)).toHaveAttribute("data-dim", "2");

    for (const bad of ["#d=9", "#d=4x", "#d=-1", "#%3Cimg%20src=x%3E", "#d=4&d=5"]) {
      await page.goto("about:blank");
      await page.goto(URL + bad);
      await expect(viewer(page), bad).toHaveAttribute("data-dim", "0");
      await expect(page.locator("img")).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });

  test("rotation sliders exist per plane and turn the shape", async ({ page }) => {
    await page.goto(URL + "#d=1");
    await expect(page.locator("#plane-sliders input")).toHaveCount(0);
    await expect(page.locator("#planes-hint")).toContainText("no plane to turn in");

    await page.goto(URL + "#d=4");
    const sliders = page.locator("#plane-sliders input");
    await expect(sliders).toHaveCount(6);
    for (const key of ["XY", "XZ", "XW", "YZ", "YW", "ZW"]) await expect(page.getByLabel(`${key} plane`)).toBeVisible();
    await page.getByRole("button", { name: "Pause rotation" }).click();
    await page.getByRole("button", { name: "Reset rotation" }).click();
    await nextFrames(page);
    const before = await canvasData(page);
    await page.getByLabel("XW plane").fill("60");
    await expect(page.locator("#plane-XW-out")).toHaveText("60°");
    await expect(page.getByLabel("XW plane")).toHaveAttribute("aria-valuetext", "60 degrees");
    await nextFrames(page);
    expect(await canvasData(page)).not.toBe(before);

    // Keyboard on a slider: one arrow press is one degree.
    await page.getByLabel("XW plane").focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#plane-XW-out")).toHaveText("61°");

    await page.goto(URL + "#d=5");
    await expect(page.locator("#plane-sliders input")).toHaveCount(10);
    await expect(page.getByLabel("WV plane")).toBeVisible();
  });

  test("the picture keeps rotating until paused", async ({ page }) => {
    await page.goto(URL + "#d=3");
    await nextFrames(page);
    // It keeps changing on its own: two changes in a row, not just the first draw.
    const a = await canvasData(page);
    await expect.poll(() => canvasData(page)).not.toBe(a);
    const b = await canvasData(page);
    await expect.poll(() => canvasData(page)).not.toBe(b);
    await page.getByRole("button", { name: "Pause rotation" }).click();
    const c = await settledCanvas(page);
    await page.waitForTimeout(400);
    expect(await canvasData(page)).toBe(c);
  });

  test("the shadow comparison opens, draws both shadows and follows its slider", async ({ page }) => {
    await page.goto(URL + "#d=4");
    const toggle = page.getByRole("button", { name: "Show the shadow comparison" });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#shadow")).toBeHidden();
    await toggle.click();
    await expect(page.getByRole("button", { name: "Hide the shadow comparison" })).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#shadow")).toBeVisible();
    await expect(page.getByRole("img", { name: /cube under a lamp/i })).toBeVisible();
    await expect(page.getByRole("img", { name: /3D shadow of a tesseract/i })).toBeVisible();
    // The shadows are drawn on the next animation frame, which a busy machine can delay.
    await expect.poll(() => hasInk(page, "shadow-cube")).toBe(true);
    await expect.poll(() => hasInk(page, "shadow-tesseract")).toBe(true);
    const slider = page.getByLabel(/Turn towards the lamp/);
    await slider.fill("45");
    await expect(page.locator("#shadow-angle-out")).toHaveText("45°");
    await expect(page.getByRole("button", { name: "Play rotation" })).toBeVisible(); // dragging pauses
    await nextFrames(page);
    const at45 = await canvasData(page, "shadow-tesseract");
    await slider.fill("0");
    await expect.poll(() => canvasData(page, "shadow-tesseract")).not.toBe(at45);
    await page.getByRole("button", { name: "Hide the shadow comparison" }).click();
    await expect(page.locator("#shadow")).toBeHidden();
  });

  test("view preferences persist, and corrupt stored data falls back to defaults", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL + "#d=3");
    await page.getByLabel("Projection", { exact: true }).selectOption("parallel");
    await page.getByLabel("Fill square faces").check();
    await page.getByLabel("Show vertices").uncheck();
    await expect(page.locator("#scene")).toHaveAttribute("aria-label", /parallel projection/);
    await page.reload();
    await expect(page.getByLabel("Projection", { exact: true })).toHaveValue("parallel");
    await expect(page.getByLabel("Fill square faces")).toBeChecked();
    await expect(page.getByLabel("Show vertices")).not.toBeChecked();
    expect(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), PREFS_KEY))).toEqual({ projection: "parallel", faces: true, vertices: false });

    await page.evaluate((k) => localStorage.setItem(k, '{"projection":"<script>","faces":'), PREFS_KEY);
    await page.reload();
    await expect(page.getByLabel("Projection", { exact: true })).toHaveValue("perspective");
    await expect(page.getByLabel("Show vertices")).toBeChecked();
    expect(errors).toEqual([]);
  });

  test("storage that throws does not break the page", async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(() => {
      Storage.prototype.getItem = () => {
        throw new DOMException("blocked", "SecurityError");
      };
      Storage.prototype.setItem = () => {
        throw new DOMException("full", "QuotaExceededError");
      };
    });
    await page.goto(URL);
    await page.getByLabel("Projection", { exact: true }).selectOption("parallel");
    await page.keyboard.press("2");
    await settledAt(page, 2);
    expect(errors).toEqual([]);
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("jumps are instant and nothing rotates on its own", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    await expect(page.locator("#motion-note")).toBeVisible();
    await expect(page.locator("#play")).toBeDisabled();
    await expect(page.locator("#play")).toHaveText("Rotation off (reduced motion)");
    await expect(viewer(page)).toHaveAttribute("data-rotating", "false");

    await page.getByRole("button", { name: "4D tesseract" }).click();
    // No animation: the shape is already settled when the click returns.
    expect(await viewer(page).getAttribute("data-dim")).toBe("4");
    expect(await viewer(page).getAttribute("data-phase")).toBe("idle");
    await page.keyboard.press("1");
    expect(await viewer(page).getAttribute("data-dim")).toBe("1");
    await page.keyboard.press("5");
    expect(await viewer(page).getAttribute("data-dim")).toBe("5");

    const a = await settledCanvas(page);
    await page.waitForTimeout(600);
    expect(await canvasData(page)).toBe(a);

    // Manual turning still works.
    await page.getByLabel("XW plane").fill("45");
    await expect.poll(() => canvasData(page)).not.toBe(a);

    await page.getByRole("button", { name: "Show the shadow comparison" }).click();
    const s = await settledCanvas(page, "shadow-cube"); // first draw at the panel's real size
    await page.waitForTimeout(500);
    expect(await canvasData(page, "shadow-cube")).toBe(s);
    expect(errors).toEqual([]);
  });
});

test.describe("canvas sharpness", () => {
  test.use({ deviceScaleFactor: 2 });

  test("the canvas backing store follows devicePixelRatio", async ({ page }) => {
    await page.goto(URL + "#d=3");
    await expect
      .poll(() => page.evaluate(() => {
        const c = document.getElementById("scene");
        return c.width > 600 && Math.abs(c.width - c.getBoundingClientRect().width * 2) <= 1;
      }))
      .toBe(true);
  });
});

for (const [width, height] of [
  [360, 740],
  [320, 640],
]) {
  test.describe(`${width} px wide`, () => {
    test.use({ viewport: { width, height } });

    test("no horizontal scrolling and every control is reachable", async ({ page }) => {
      const errors = watchErrors(page);
      await page.goto(URL + "#d=5");
      const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(await overflow()).toBeLessThanOrEqual(0);
      const canvas = await page.locator("#scene").boundingBox();
      expect(canvas.width).toBeGreaterThan(width - 40);
      expect(canvas.x).toBeGreaterThanOrEqual(0);
      for (let d = 0; d <= 5; d += 1) {
        const box = await page.locator(`.dim-btn[data-dim="${d}"]`).boundingBox();
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        expect(box.height).toBeGreaterThanOrEqual(24);
      }
      await page.locator('.dim-btn[data-dim="2"]').click();
      await settledAt(page, 2);
      await page.getByRole("button", { name: "Show the shadow comparison" }).click();
      expect(await overflow()).toBeLessThanOrEqual(0);
      // The table scrolls inside its own box, not the page.
      await page.locator(".table-wrap").scrollIntoViewIfNeeded();
      expect(await overflow()).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
    });
  });
}
