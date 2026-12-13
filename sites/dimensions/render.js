// Canvas 2D drawing for the main view and the shadow comparison. Takes plain geometry from
// scene.js / shadow.js and colours read from CSS; keeps no state of its own.

import { tilt3, toScreen } from "./projection.js";
import { CAMERA, fitRadius } from "./scene.js";
import { FLOOR, convexHull } from "./shadow.js";

const MAX_DPR = 3;

/** Sizes the backing store to CSS size × devicePixelRatio; returns the CSS size. */
export function fitCanvas(canvas, ctx) {
  const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), MAX_DPR);
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height);
  const bw = Math.max(1, Math.round(width * dpr));
  const bh = Math.max(1, Math.round(height * dpr));
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { width, height, dpr };
}

function depthRange(points) {
  let min = Infinity;
  let max = -Infinity;
  for (const p of points) {
    if (!p) continue;
    if (p.depth < min) min = p.depth;
    if (p.depth > max) max = p.depth;
  }
  const span = max - min;
  return (d) => (span > 1e-6 ? (d - min) / span : 1);
}

function background(ctx, width, height, colors) {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, width, height);
}

function dot(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Main view: faces (optional), edges coloured by direction, vertices. */
export function drawScene(ctx, frame, { width, height, colors, projection, showVertices }) {
  background(ctx, width, height, colors);
  const scale = (Math.min(width, height) * 0.43) / fitRadius(frame.level, projection);
  const view = { cx: width / 2, cy: height / 2, scale, camera: CAMERA };
  const pts = frame.points.map((p) => toScreen(p, view));

  if (frame.dim === 0) {
    const p = pts[0];
    dot(ctx, p.x, p.y, 14, colors.halo);
    dot(ctx, p.x, p.y, 6, colors.vertex);
    return;
  }

  const near = depthRange(pts);

  if (frame.squares.length) {
    const faces = frame.squares
      .map((f) => ({ f, depth: f.cycle.reduce((s, i) => s + pts[i].depth, 0) / 4 }))
      .sort((a, b) => a.depth - b.depth);
    ctx.fillStyle = colors.face;
    for (const { f } of faces) {
      ctx.beginPath();
      f.cycle.forEach((i, k) => (k ? ctx.lineTo(pts[i].x, pts[i].y) : ctx.moveTo(pts[i].x, pts[i].y)));
      ctx.closePath();
      ctx.fill();
    }
  }

  const base = Math.max(1.4, Math.min(width, height) / 260);
  const edges = frame.edges
    .map((e) => ({ e, depth: (pts[e.a].depth + pts[e.b].depth) / 2 }))
    .sort((a, b) => a.depth - b.depth);
  ctx.lineCap = "round";
  for (const { e, depth } of edges) {
    const n = near(depth);
    ctx.globalAlpha = 0.45 + 0.55 * n;
    ctx.strokeStyle = colors.axes[e.axis];
    ctx.lineWidth = base * (0.8 + 0.6 * n) * (e.fresh ? 1.7 : 1);
    ctx.beginPath();
    ctx.moveTo(pts[e.a].x, pts[e.a].y);
    ctx.lineTo(pts[e.b].x, pts[e.b].y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  if (showVertices) {
    for (const p of pts) {
      const n = near(p.depth);
      ctx.globalAlpha = 0.55 + 0.45 * n;
      dot(ctx, p.x, p.y, base * (1.3 + 0.9 * n), colors.vertex);
    }
    ctx.globalAlpha = 1;
  }
}

// --- shadow comparison ----------------------------------------------------------------

const SHADOW_PITCH = 0.55;
const SHADOW_YAW = 0.5;
const SHADOW_CENTRE = 1.25; // world height shown at the middle of the left panel
const FLOOR_HALF = 2.3;

function shadowView(width, height, fit) {
  return { cx: width / 2, cy: height / 2, scale: (Math.min(width, height) * 0.46) / fit, camera: CAMERA + 3 };
}

function strokeEdges(ctx, edges, pts, colorFor, width, alphaFor = () => 1) {
  for (const e of edges) {
    const a = pts[e.a];
    const b = pts[e.b];
    if (!a || !b) continue;
    ctx.globalAlpha = alphaFor(e);
    ctx.strokeStyle = colorFor(e);
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Left panel: the lamp, the cube and its 2D shadow on the floor. */
export function drawCubeShadow(ctx, scene, { width, height, colors }) {
  background(ctx, width, height, colors);
  const view = shadowView(width, height, 3.7);
  const project = ([x, y, z]) => toScreen(tilt3([x, y - SHADOW_CENTRE, z], SHADOW_PITCH, SHADOW_YAW), view);
  const base = Math.max(1.2, Math.min(width, height) / 240);

  const corners = [
    [-FLOOR_HALF, FLOOR, -FLOOR_HALF],
    [FLOOR_HALF, FLOOR, -FLOOR_HALF],
    [FLOOR_HALF, FLOOR, FLOOR_HALF],
    [-FLOOR_HALF, FLOOR, FLOOR_HALF],
  ].map(project);
  ctx.beginPath();
  corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = colors.floor;
  ctx.fill();
  ctx.strokeStyle = colors.grid;
  ctx.lineWidth = 1;
  for (let g = -2; g <= 2; g += 1) {
    const c = (g * FLOOR_HALF) / 2.5;
    for (const [p, q] of [
      [[c, FLOOR, -FLOOR_HALF], [c, FLOOR, FLOOR_HALF]],
      [[-FLOOR_HALF, FLOOR, c], [FLOOR_HALF, FLOOR, c]],
    ]) {
      const a = project(p);
      const b = project(q);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  const hull = convexHull(scene.shadow.filter(Boolean).map(([x, , z]) => [x, z])).map(([x, z]) => project([x, FLOOR, z]));
  if (hull.length >= 3) {
    ctx.beginPath();
    hull.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = colors.shadow;
    ctx.fill();
  }
  const shadowPts = scene.shadow.map((p) => (p ? project(p) : null));
  strokeEdges(ctx, scene.edges, shadowPts, (e) => (e.axis === scene.lightAxis ? colors.lightAxis : colors.shadowEdge), base, (e) => (e.axis === scene.lightAxis ? 0.8 : 1));

  const lamp = project(scene.light);
  ctx.setLineDash([3, 5]);
  ctx.strokeStyle = colors.ray;
  ctx.lineWidth = 1;
  for (const p of hull) {
    ctx.beginPath();
    ctx.moveTo(lamp.x, lamp.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  const solid = scene.solid.map(project);
  const near = depthRange(solid);
  ctx.lineCap = "round";
  strokeEdges(ctx, scene.edges, solid, (e) => (e.axis === scene.lightAxis ? colors.lightAxis : colors.solid), base * 1.3, (e) => 0.5 + 0.5 * near((solid[e.a].depth + solid[e.b].depth) / 2));
  for (const p of solid) dot(ctx, p.x, p.y, base * 1.6, colors.solid);

  dot(ctx, lamp.x, lamp.y, base * 9, colors.lampGlow);
  dot(ctx, lamp.x, lamp.y, base * 4, colors.lamp);
}

/** Right panel: the 3D shadow of a tesseract whose lamp sits further along W. */
export function drawTesseractShadow(ctx, scene, { width, height, colors }) {
  background(ctx, width, height, colors);
  const view = shadowView(width, height, 2.5);
  const pts = scene.shadow.map((p) => (p ? toScreen(tilt3(p, SHADOW_PITCH, SHADOW_YAW), view) : null));
  const near = depthRange(pts);
  const base = Math.max(1.2, Math.min(width, height) / 240);
  ctx.lineCap = "round";
  strokeEdges(
    ctx,
    scene.edges,
    pts,
    (e) => (e.axis === scene.lightAxis ? colors.lightAxis : colors.solid),
    base * 1.3,
    (e) => 0.45 + 0.55 * near((pts[e.a].depth + pts[e.b].depth) / 2),
  );
  for (const p of pts) if (p) dot(ctx, p.x, p.y, base * 1.5, colors.solid);
}
