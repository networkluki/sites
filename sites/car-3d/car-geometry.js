// Pure geometry parameters for the concept car. No three.js and no DOM, so
// everything here can be unit-tested in Node. scene.js turns these numbers
// into three.js Shapes, ExtrudeGeometry, LatheGeometry and BufferGeometry.
//
// Coordinates (metres): x points forward (the nose is at +x), y up, z to the
// right of the car. The ground is y = 0.

export const DIMENSIONS = Object.freeze({
  length: 4.3,
  width: 1.84,
  frontEnd: 2.15,
  rearEnd: -2.15,
  frontAxle: 1.32,
  rearAxle: -1.32,
  track: 1.58,
  wheelRadius: 0.34,
  tyreWidth: 0.235,
  rimRadius: 0.235,
  archRadius: 0.4,
  clearance: 0.2,
  sillTop: 0.31,
  doorFront: 0.78,
  doorRear: -0.7,
  bootFront: -1.5,
  bootRear: -2.03,
  bootDepth: 0.06,
  beltline: 0.9,
  roofHeight: 1.3,
  windscreenBase: 0.86,
  windscreenTop: 0.12,
  rearWindowTop: -0.72,
  rearWindowBase: -1.45,
});

export const PARTS = Object.freeze(["front", "rear", "tub", "doorLeft", "doorRight", "boot", "greenhouse", "interior", "wheels"]);

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Monotone cubic (Fritsch-Carlson) interpolation through control points
 * sorted by x. Monotone means no overshoot between points, so the body line
 * never wobbles. Values outside the range are clamped to the end points.
 */
export function monotoneCurve(points) {
  const n = points.length;
  if (n < 2) throw new Error("need at least two points");
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  for (let i = 1; i < n; i += 1) if (!(xs[i] > xs[i - 1])) throw new Error("x must increase");
  const d = [];
  for (let i = 0; i < n - 1; i += 1) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  const m = new Array(n);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i += 1) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i += 1) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return (x) => {
    if (!Number.isFinite(x)) return Number.NaN;
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i += 1;
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

// Upper edge of the lower body seen from the side: nose, bonnet, beltline, rear deck, tail.
const TOP_POINTS = [
  [-2.15, 0.8],
  [-2.08, 0.88],
  [-1.9, 0.925],
  [-1.5, 0.93],
  [-0.7, 0.91],
  [0.4, 0.895],
  [0.86, 0.875],
  [1.25, 0.815],
  [1.65, 0.765],
  [1.98, 0.71],
  [2.1, 0.665],
  [2.15, 0.62],
];
const topCurve = monotoneCurve(TOP_POINTS);

/** Height of the bonnet / beltline / deck at x. */
export function topLine(x) {
  return topCurve(clamp(x, DIMENSIONS.rearEnd, DIMENSIONS.frontEnd));
}

/** Height of the underside at x, ignoring the wheel arches. */
export function baseLine(x) {
  const { frontEnd, rearEnd, clearance } = DIMENSIONS;
  const front = smoothstep(1.85, frontEnd, x) * 0.08;
  const rear = smoothstep(-1.9, rearEnd, x) * 0.12;
  return clearance + front + rear;
}

/** Wheel arch centres and radius (x, y). */
export function arches() {
  const { frontAxle, rearAxle, wheelRadius, archRadius } = DIMENSIONS;
  return [
    { x: rearAxle, y: wheelRadius, r: archRadius },
    { x: frontAxle, y: wheelRadius, r: archRadius },
  ];
}

/** Lowest body point at x, including the wheel arch cut-outs. */
export function bottomLine(x) {
  for (const a of arches()) {
    const dx = x - a.x;
    if (Math.abs(dx) < a.r) return Math.max(baseLine(x), a.y + Math.sqrt(a.r * a.r - dx * dx));
  }
  return baseLine(x);
}

// Rounded nose and tail: extra outline points between the bottom and top lines.
function frontFace() {
  const { frontEnd } = DIMENSIONS;
  const y0 = baseLine(frontEnd);
  const y1 = topLine(frontEnd);
  const pts = [];
  for (let i = 1; i < 6; i += 1) {
    const t = i / 6;
    pts.push([frontEnd + Math.sin(t * Math.PI) * 0.025, y0 + (y1 - y0) * t]);
  }
  return pts;
}

function rearFace() {
  const { rearEnd } = DIMENSIONS;
  const y0 = baseLine(rearEnd);
  const y1 = topLine(rearEnd);
  const pts = [];
  for (let i = 1; i < 6; i += 1) {
    const t = i / 6;
    pts.push([rearEnd - Math.sin(t * Math.PI) * 0.02, y1 - (y1 - y0) * t]);
  }
  return pts;
}

function sampleXs(x0, x1, step) {
  const xs = [];
  const n = Math.max(1, Math.ceil((x1 - x0) / step));
  for (let i = 0; i <= n; i += 1) xs.push(x0 + ((x1 - x0) * i) / n);
  return xs;
}

/**
 * Closed side-view outline (counter-clockwise) of the body between x0 and x1:
 * along the bottom (with semicircular wheel arch notches) from x0 to x1, then
 * back along the top. Ends that reach the nose or tail are rounded.
 */
export function sectionOutline(x0, x1, step = 0.04) {
  if (!(x1 > x0)) throw new Error("x1 must be greater than x0");
  const { frontEnd, rearEnd } = DIMENSIONS;
  const eps = 1e-9;
  const bottom = [];
  let xs = sampleXs(x0, x1, step);
  // Add the exact arch edges so the notches are crisp.
  for (const a of arches()) {
    for (const edge of [a.x - a.r, a.x + a.r]) if (edge > x0 && edge < x1) xs.push(edge);
    const n = 24;
    for (let i = 1; i < n; i += 1) {
      const ax = a.x - a.r * Math.cos((Math.PI * i) / n);
      if (ax > x0 && ax < x1) xs.push(ax);
    }
  }
  xs = [...new Set(xs.map((v) => Math.round(v * 1e9) / 1e9))].sort((p, q) => p - q);
  for (const x of xs) {
    for (const a of arches()) {
      if (Math.abs(x - (a.x - a.r)) < eps) {
        bottom.push([x, baseLine(x)], [x, a.y]);
      } else if (Math.abs(x - (a.x + a.r)) < eps) {
        bottom.push([x, a.y], [x, baseLine(x)]);
      }
    }
    if (!arches().some((a) => Math.abs(Math.abs(x - a.x) - a.r) < eps)) bottom.push([x, bottomLine(x)]);
  }
  const outline = [...bottom];
  if (Math.abs(x1 - frontEnd) < eps) outline.push(...frontFace());
  for (const x of [...sampleXs(x0, x1, step)].reverse()) outline.push([x, topLine(x)]);
  if (Math.abs(x0 - rearEnd) < eps) outline.push(...rearFace());
  return outline;
}

/** Signed area of a polygon; positive means counter-clockwise. */
export function polygonArea(points) {
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}

/** Plan-view taper: 1 in the middle, narrower towards the nose and the tail. */
export function planTaper(x) {
  const { frontEnd, rearEnd } = DIMENSIONS;
  if (x > 1.7) {
    const t = clamp((x - 1.7) / (frontEnd - 1.7), 0, 1);
    return 1 - 0.2 * t * t;
  }
  if (x < -1.8) {
    const t = clamp((-1.8 - x) / (-1.8 - rearEnd), 0, 1);
    return 1 - 0.12 * t * t;
  }
  return 1;
}

/** Cross-section factor: the shoulder curves in towards the glass and tucks under at the sill. */
export function sectionFactor(y) {
  const shoulder = 0.06 * smoothstep(0.55, 0.95, y);
  const tuck = 0.035 * (1 - smoothstep(0.2, 0.34, y));
  return 1 - shoulder - tuck;
}

/** Shape a straight-sided extrusion into the body: z is scaled by plan taper and section. */
export function bodyZ(x, y, z) {
  return z * planTaper(x) * sectionFactor(y);
}

/** Half width of the body surface at a point of the side profile. */
export function bodyHalfWidth(x, y) {
  return (DIMENSIONS.width / 2) * planTaper(x) * sectionFactor(y);
}

/** Half width of the glasshouse at height y (the glass leans in above the beltline). */
export function glassHalfWidth(y) {
  const belt = bodyHalfWidth(0, DIMENSIONS.beltline);
  return belt - Math.max(0, y - DIMENSIONS.beltline) * 0.36;
}

/**
 * Regular grid surface. fn(u, v) returns [x, y, z] for u, v in [0, 1].
 * Returns flat arrays ready for a BufferGeometry: positions, uvs and
 * triangle indices (two per grid cell).
 */
export function gridSurface(nu, nv, fn) {
  if (!(Number.isInteger(nu) && Number.isInteger(nv) && nu >= 1 && nv >= 1)) throw new Error("grid needs positive integer steps");
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let j = 0; j <= nv; j += 1) {
    for (let i = 0; i <= nu; i += 1) {
      const u = i / nu;
      const v = j / nv;
      const p = fn(u, v);
      positions.push(p[0], p[1], p[2]);
      uvs.push(u, v);
    }
  }
  const row = nu + 1;
  for (let j = 0; j < nv; j += 1) {
    for (let i = 0; i < nu; i += 1) {
      const a = j * row + i;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }
  return { positions, uvs, indices };
}

const lerp = (a, b, t) => a + (b - a) * t;

/** Windscreen: u across the car (0 = left), v from the base to the roof. */
export function windscreenPoint(u, v) {
  const { windscreenBase, windscreenTop, beltline, roofHeight } = DIMENSIONS;
  const s = u * 2 - 1;
  const y = lerp(beltline - 0.02, roofHeight - 0.02, v);
  const half = glassHalfWidth(y) - 0.035;
  const x = lerp(windscreenBase, windscreenTop, v) - 0.09 * s * s * (1 - v * 0.4) + 0.03 * Math.sin(Math.PI * v);
  const crown = 0.03 * (1 - s * s) * Math.sin(Math.PI * v);
  return [x + crown * 0.4, y + crown, s * half];
}

/** Rear window of the fastback: u across, v from the roof down to the deck. */
export function rearWindowPoint(u, v) {
  const { rearWindowTop, rearWindowBase, beltline, roofHeight } = DIMENSIONS;
  const s = u * 2 - 1;
  const y = lerp(roofHeight - 0.02, beltline + 0.025, v);
  const half = glassHalfWidth(y) - 0.04;
  const x = lerp(rearWindowTop, rearWindowBase, Math.pow(v, 1.15)) + 0.05 * s * s;
  return [x, y + 0.025 * (1 - s * s), s * half];
}

/** Roof panel between the windscreen and the rear window, with a gentle crown. */
export function roofPoint(u, v) {
  const { windscreenTop, rearWindowTop, roofHeight } = DIMENSIONS;
  const s = u * 2 - 1;
  const x = lerp(windscreenTop + 0.02, rearWindowTop - 0.02, v);
  const half = glassHalfWidth(roofHeight) - 0.02;
  const y = roofHeight - 0.005 + 0.035 * (1 - s * s) - 0.02 * Math.pow(v * 2 - 1, 2);
  return [x, y, s * half];
}

/** Side window outline of a door (x, y) and the fixed quarter window behind it. */
export function sideWindowOutline() {
  const { doorFront, doorRear, beltline, roofHeight, windscreenBase, windscreenTop } = DIMENSIONS;
  const aPillar = (y) => lerp(windscreenBase, windscreenTop, (y - beltline) / (roofHeight - beltline));
  const top = roofHeight - 0.05;
  return [
    [doorFront - 0.06, beltline + 0.01],
    [Math.min(doorFront - 0.06, aPillar(beltline + 0.06)) - 0.02, beltline + 0.06],
    [aPillar(top) - 0.07, top],
    [doorRear + 0.08, top],
    [doorRear + 0.03, top - 0.06],
    [doorRear + 0.03, beltline + 0.01],
  ];
}

export function quarterWindowOutline() {
  const { doorRear, beltline, roofHeight, rearWindowTop } = DIMENSIONS;
  return [
    [doorRear - 0.04, beltline + 0.015],
    [-1.34, beltline + 0.015],
    [rearWindowTop - 0.16, roofHeight - 0.08],
    [doorRear - 0.04, roofHeight - 0.065],
  ];
}

/** Door outline (x, y) between the A and B lines, from the sill to the beltline. */
export function doorOutline(step = 0.05) {
  const { doorFront, doorRear, sillTop } = DIMENSIONS;
  const gap = 0.006;
  const x0 = doorRear + gap;
  const x1 = doorFront - gap;
  const pts = [
    [x0 + 0.02, sillTop],
    [x1 - 0.03, sillTop],
  ];
  for (const x of sampleXs(x0, x1, step).reverse()) pts.push([x, topLine(x) - 0.002]);
  return pts;
}

/** Boot lid outline (x, y): the top slice of the rear deck. */
export function bootOutline(step = 0.04) {
  const { bootFront, bootRear, bootDepth } = DIMENSIONS;
  const xs = sampleXs(bootRear, bootFront, step);
  const bottom = xs.map((x) => [x, topLine(x) - bootDepth]);
  const top = [...xs].reverse().map((x) => [x, topLine(x)]);
  return [...bottom, ...top];
}

// ---------- Wheels ----------

/** Wheel hub positions. Front wheels steer; side is +1 on the right (z > 0). */
export function wheelPositions() {
  const { frontAxle, rearAxle, track, wheelRadius } = DIMENSIONS;
  const z = track / 2;
  return [
    { id: "front-left", x: frontAxle, y: wheelRadius, z: -z, side: -1, steers: true },
    { id: "front-right", x: frontAxle, y: wheelRadius, z, side: 1, steers: true },
    { id: "rear-left", x: rearAxle, y: wheelRadius, z: -z, side: -1, steers: false },
    { id: "rear-right", x: rearAxle, y: wheelRadius, z, side: 1, steers: false },
  ];
}

/**
 * Tyre cross-section for LatheGeometry: [radius, axial] points from the inner
 * bead on one side, over the sidewall and tread, to the bead on the other side.
 */
export function tyreProfile(segments = 10) {
  const { wheelRadius, tyreWidth, rimRadius } = DIMENSIONS;
  const half = tyreWidth / 2;
  const shoulder = 0.045;
  const pts = [[rimRadius - 0.005, -half * 0.86]];
  // Sidewall up to the shoulder (bulging a little).
  for (let i = 1; i <= segments; i += 1) {
    const t = i / segments;
    const r = lerp(rimRadius, wheelRadius - shoulder, t);
    pts.push([r, -half - 0.012 * Math.sin(Math.PI * t)]);
  }
  // Rounded shoulder, tread, shoulder.
  for (let i = 1; i <= segments; i += 1) {
    const a = (Math.PI / 2) * (i / segments);
    pts.push([wheelRadius - shoulder + Math.sin(a) * shoulder, -half + shoulder - Math.cos(a) * shoulder]);
  }
  for (let i = 0; i <= segments; i += 1) {
    const a = (Math.PI / 2) * (i / segments);
    pts.push([wheelRadius - shoulder + Math.cos(a) * shoulder, half - shoulder + Math.sin(a) * shoulder]);
  }
  for (let i = segments - 1; i >= 0; i -= 1) {
    const t = i / segments;
    const r = lerp(rimRadius, wheelRadius - shoulder, t);
    pts.push([r, half + 0.012 * Math.sin(Math.PI * t)]);
  }
  pts.push([rimRadius - 0.005, half * 0.86]);
  return pts;
}

/** Rim barrel and lip for LatheGeometry ([radius, axial]); the outer face is at +axial. */
export function rimBarrelProfile() {
  const { rimRadius, tyreWidth } = DIMENSIONS;
  const half = tyreWidth / 2 - 0.01;
  return [
    [rimRadius - 0.03, -half],
    [rimRadius - 0.005, -half],
    [rimRadius - 0.012, -half + 0.03],
    [rimRadius - 0.02, half - 0.04],
    [rimRadius + 0.006, half - 0.012],
    [rimRadius + 0.004, half],
    [rimRadius - 0.018, half + 0.004],
    [rimRadius - 0.03, half - 0.02],
  ];
}

export const RIM_STYLES = Object.freeze(["five", "mesh", "turbine", "aero"]);
export const RIM_LABELS = Object.freeze({ five: "Five-spoke", mesh: "Twin mesh", turbine: "Turbine", aero: "Aero disc" });

/**
 * Spoke layout per rim style: one entry per spoke with its angle (radians),
 * width at the hub and at the rim (metres) and a sweep (radians the spoke
 * curves by from hub to rim).
 */
export function spokeLayout(style) {
  const make = (count, hubWidth, rimWidth, sweep, offset = 0) =>
    Array.from({ length: count }, (_, i) => ({ angle: offset + (i * 2 * Math.PI) / count, hubWidth, rimWidth, sweep }));
  switch (style) {
    case "five":
      return make(5, 0.075, 0.05, 0);
    case "mesh":
      return [...make(10, 0.024, 0.016, 0.22), ...make(10, 0.024, 0.016, -0.22, Math.PI / 10)];
    case "turbine":
      return make(14, 0.03, 0.036, 0.55);
    case "aero":
      return [];
    default:
      return null;
  }
}

/** Vent holes in the aero disc (centre radius and hole radius, metres). */
export function aeroVents(count = 8) {
  return Array.from({ length: count }, (_, i) => ({ angle: (i * 2 * Math.PI) / count + Math.PI / count, radius: 0.165, size: 0.028 }));
}

// ---------- Exploded view ----------

const EXPLODE = Object.freeze({
  front: [0.6, 0, 0],
  rear: [-0.6, 0, 0],
  tub: [0, -0.05, 0],
  doorLeft: [0, 0.05, -0.65],
  doorRight: [0, 0.05, 0.65],
  boot: [-0.35, 0.55, 0],
  greenhouse: [0, 0.75, 0],
  interior: [0, 0.3, 0],
  wheels: [0, 0, 0.55],
});

/** Offset of a part in the exploded view at factor t (0 = assembled, 1 = fully exploded). */
export function explodeOffset(part, t, side = 1) {
  const v = EXPLODE[part];
  if (!v) return [0, 0, 0];
  const k = clamp(Number.isFinite(t) ? t : 0, 0, 1);
  return [v[0] * k, v[1] * k, v[2] * k * (part === "wheels" ? side : 1)];
}
