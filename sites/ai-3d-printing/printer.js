// Toy slicer: turns one of three simple objects into layers and a toolpath, and estimates
// print time, filament length and mass with clearly stated, simplified formulas.
// Coordinates are millimetres, x/y on the build plate (y up), z up from the plate.

import { clampStep } from "./rng.js";

export const FILAMENT_DIAMETER = 1.75; // mm, the most common filament size
export const PLA_DENSITY = 1.24; // g/cm³, a typical datasheet value for PLA
export const LINE_WIDTH = 0.45; // mm, extrusion width for a 0.4 mm nozzle (assumed)
export const TRAVEL_SPEED = 150; // mm/s, non-printing moves (assumed)
export const LAYER_CHANGE_S = 0.5; // s per layer change (assumed)
export const SHELL_MM = 0.8; // mm of solid top/bottom skin (assumed)
export const WALLS = 2; // perimeters per layer (assumed)
export const BED_OFFSET = 100; // mm, the object is centred at X100 Y100 in the G-code preview

export const LIMITS = {
  layerHeight: { min: 0.08, max: 0.32, step: 0.04 },
  infill: { min: 0, max: 100, step: 5 },
  temperature: { min: 180, max: 250, step: 5 },
  speed: { min: 10, max: 150, step: 5 },
};
export const PATTERNS = ["lines", "grid", "triangles", "concentric"];
export const OBJECT_IDS = ["cube", "vase", "bracket"];
export const DEFAULTS = { object: "cube", layerHeight: 0.2, infill: 20, pattern: "grid", temperature: 210, speed: 50 };
/** Move kinds in a toolpath. */
export const KIND = { travel: 0, outer: 1, inner: 2, infill: 3, solid: 4 };
/** Commonly recommended nozzle temperature range for PLA (°C). */
export const PLA_RANGE = { min: 190, max: 220 };

export function normalizeSettings(input = {}) {
  const src = input && typeof input === "object" ? input : {};
  const pick = (key) => clampStep(src[key], LIMITS[key].min, LIMITS[key].max, LIMITS[key].step, DEFAULTS[key]);
  return {
    object: OBJECT_IDS.includes(src.object) ? src.object : DEFAULTS.object,
    pattern: PATTERNS.includes(src.pattern) ? src.pattern : DEFAULTS.pattern,
    layerHeight: pick("layerHeight"),
    infill: pick("infill"),
    temperature: pick("temperature"),
    speed: pick("speed"),
  };
}

// --- geometry -------------------------------------------------------------------------------

export function rect(x0, y0, x1, y1) {
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
}

export function regularPolygon(radius, sides = 48) {
  const pts = [];
  for (let i = 0; i < sides; i += 1) {
    const a = (2 * Math.PI * i) / sides;
    pts.push([radius * Math.cos(a), radius * Math.sin(a)]);
  }
  return pts;
}

/** Signed area (positive for counter-clockwise polygons). */
export function polygonArea(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % poly.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}

export function vaseRadius(z) {
  return 10 + 5 * Math.sin((Math.PI * z) / 40);
}

export const OBJECTS = {
  cube: { height: 20, extent: 10, footprint: () => rect(-10, -10, 10, 10), wallsOnly: false, closedTop: true },
  vase: { height: 40, extent: 15, footprint: (z) => regularPolygon(vaseRadius(z)), wallsOnly: true, closedTop: false },
  bracket: {
    height: 30,
    extent: 20,
    footprint: (z) => (z < 5 ? rect(-20, -10, 20, 10) : rect(-20, -10, -14, 10)),
    wallsOnly: false,
    closedTop: true,
  },
};

/** Offset a convex counter-clockwise polygon inwards by d. Returns null when it collapses. */
export function offsetConvex(poly, d) {
  const n = poly.length;
  const lines = [];
  for (let i = 0; i < n; i += 1) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % n];
    const len = Math.hypot(x1 - x0, y1 - y0);
    const nx = -(y1 - y0) / len;
    const ny = (x1 - x0) / len;
    lines.push({ px: x0 + nx * d, py: y0 + ny * d, dx: x1 - x0, dy: y1 - y0 });
  }
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const a = lines[(i - 1 + n) % n];
    const b = lines[i];
    const det = a.dx * b.dy - a.dy * b.dx;
    if (Math.abs(det) < 1e-12) return null;
    const t = ((b.px - a.px) * b.dy - (b.py - a.py) * b.dx) / det;
    out.push([a.px + a.dx * t, a.py + a.dy * t]);
  }
  // A collapsed offset flips edges: every new edge must point the same way as the original.
  for (let i = 0; i < n; i += 1) {
    const [x0, y0] = out[i];
    const [x1, y1] = out[(i + 1) % n];
    if ((x1 - x0) * lines[i].dx + (y1 - y0) * lines[i].dy <= 1e-9) return null;
  }
  return polygonArea(out) > 1e-6 ? out : null;
}

/** Cyrus–Beck: clip the infinite line p + t·dir to a convex CCW polygon. */
export function clipLine(poly, px, py, dx, dy) {
  let t0 = -Infinity;
  let t1 = Infinity;
  const n = poly.length;
  for (let i = 0; i < n; i += 1) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % n];
    const nx = -(y1 - y0);
    const ny = x1 - x0;
    const num = nx * (px - x0) + ny * (py - y0);
    const den = nx * dx + ny * dy;
    if (Math.abs(den) < 1e-12) {
      if (num < 0) return null;
      continue;
    }
    const t = -num / den;
    if (den > 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return null;
  }
  if (!Number.isFinite(t0) || !Number.isFinite(t1) || t1 - t0 < 1e-6) return null;
  return [
    [px + dx * t0, py + dy * t0],
    [px + dx * t1, py + dy * t1],
  ];
}

/** Parallel infill lines at `angle` degrees, `spacing` apart, anchored to the plate origin. */
export function hatch(poly, angleDeg, spacing) {
  if (!(spacing > 0)) return [];
  const a = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const nx = -dy;
  const ny = dx;
  let cmin = Infinity;
  let cmax = -Infinity;
  for (const [x, y] of poly) {
    const c = x * nx + y * ny;
    cmin = Math.min(cmin, c);
    cmax = Math.max(cmax, c);
  }
  const segs = [];
  for (let k = Math.ceil(cmin / spacing - 0.5); (k + 0.5) * spacing <= cmax; k += 1) {
    const c = (k + 0.5) * spacing;
    const seg = clipLine(poly, nx * c, ny * c, dx, dy);
    if (seg) segs.push(seg);
  }
  // Zig-zag: reverse every other line to shorten travel moves.
  return segs.map((s, i) => (i % 2 ? [s[1], s[0]] : s));
}

export function infillAngles(pattern, layerIndex) {
  if (pattern === "lines") return [layerIndex % 2 ? -45 : 45];
  if (pattern === "grid") return [45, -45];
  if (pattern === "triangles") return [0, 60, 120];
  return [];
}

/** Line spacing that gives the requested density for a pattern with `directions` line sets. */
export function infillSpacing(densityPercent, directions, width = LINE_WIDTH) {
  if (!(densityPercent > 0)) return Infinity;
  return (width * Math.max(1, directions)) / (densityPercent / 100);
}

// --- estimates (each formula is stated on the page) -------------------------------------------

export function filamentArea(diameter = FILAMENT_DIAMETER) {
  return (Math.PI * diameter * diameter) / 4;
}

/** Volume of plastic laid down: path length × line width × layer height (rectangular bead). */
export function extrudedVolume(pathLength, width, layerHeight) {
  return pathLength * width * layerHeight;
}

export function filamentLength(volumeMm3, diameter = FILAMENT_DIAMETER) {
  return volumeMm3 / filamentArea(diameter);
}

export function filamentMass(volumeMm3, density = PLA_DENSITY) {
  return (volumeMm3 / 1000) * density;
}

/** Plastic the nozzle must melt each second (mm³/s). */
export function flowDemand(width, layerHeight, speed) {
  return width * layerHeight * speed;
}

/** Toy melt-rate limit of a generic hotend (mm³/s): grows with temperature. Illustrative only. */
export function meltCapacity(temperature) {
  return Math.max(0, 2 + 0.4 * (temperature - 180));
}

export function warningsFor(settings) {
  const w = [];
  if (settings.temperature < PLA_RANGE.min) w.push("tempLow");
  if (settings.temperature > PLA_RANGE.max) w.push("tempHigh");
  if (flowDemand(LINE_WIDTH, settings.layerHeight, settings.speed) > meltCapacity(settings.temperature)) w.push("flow");
  return w;
}

// --- slicing --------------------------------------------------------------------------------

export function layerCount(height, layerHeight) {
  return Math.max(1, Math.round(height / layerHeight));
}

function layerPaths(object, settings, index, count, solidBelow) {
  const h = settings.layerHeight;
  const z = (index + 0.5) * h;
  const outline = object.footprint(Math.min(z, object.height - 1e-6));
  const paths = [];
  const walls = [];
  for (let k = 0; k < WALLS; k += 1) {
    const loop = offsetConvex(outline, LINE_WIDTH * (k + 0.5));
    if (loop) walls.push({ kind: k === 0 ? KIND.outer : KIND.inner, points: loop, closed: true });
  }
  // Inner walls first, then the outer wall (a common default).
  paths.push(...walls.reverse());
  const region = offsetConvex(outline, LINE_WIDTH * WALLS);
  const solid = solidBelow(index);
  if (region) {
    if (solid) {
      for (const seg of hatch(region, index % 2 ? -45 : 45, LINE_WIDTH)) paths.push({ kind: KIND.solid, points: seg, closed: false });
    } else if (!object.wallsOnly && settings.infill > 0) {
      if (settings.pattern === "concentric") {
        const spacing = infillSpacing(settings.infill, 1);
        for (let d = spacing; ; d += spacing) {
          const loop = offsetConvex(region, d - LINE_WIDTH / 2);
          if (!loop) break;
          paths.push({ kind: KIND.infill, points: loop, closed: true });
        }
      } else {
        const angles = infillAngles(settings.pattern, index);
        const spacing = infillSpacing(settings.infill, angles.length);
        for (const angle of angles) {
          for (const seg of hatch(region, angle, spacing)) paths.push({ kind: KIND.infill, points: seg, closed: false });
        }
      }
    }
  }
  return { z: (index + 1) * h, outline, paths, solid, count };
}

/**
 * Slice an object. Returns layers with flat move arrays: point i is reached by move i, whose
 * kind is kinds[i] and which ends at absolute time t[i] (seconds from the start of the print).
 */
export function slice(input) {
  const settings = normalizeSettings(input);
  const object = OBJECTS[settings.object];
  const h = settings.layerHeight;
  const count = layerCount(object.height, h);
  const shellLayers = Math.max(1, Math.round(SHELL_MM / h));
  const areas = [];
  for (let i = 0; i < count; i += 1) areas.push(polygonArea(object.footprint(Math.min((i + 0.5) * h, object.height - 1e-6))));
  const solidBelow = (i) => {
    if (i < shellLayers) return true;
    if (object.wallsOnly) return false;
    if (object.closedTop && i >= count - shellLayers) return true;
    // Exposed top surface below a step (e.g. the bracket's base) also gets solid skin.
    for (let j = i + 1; j <= Math.min(count - 1, i + shellLayers); j += 1) if (areas[j] < areas[i] * 0.95) return true;
    return false;
  };

  const layers = [];
  let time = 0;
  let extrude = 0;
  let travel = 0;
  const byKind = [0, 0, 0, 0, 0];
  let pos = null;
  for (let i = 0; i < count; i += 1) {
    const { z, outline, paths, solid } = layerPaths(object, settings, i, count, solidBelow);
    const xs = [];
    const ys = [];
    const kinds = [];
    const ts = [];
    const start = time;
    if (i > 0) time += LAYER_CHANGE_S;
    const first = paths[0]?.points[0] ?? outline[0];
    if (!pos) pos = first;
    xs.push(pos[0]);
    ys.push(pos[1]);
    kinds.push(KIND.travel);
    ts.push(time);
    const moveTo = (p, kind) => {
      const len = Math.hypot(p[0] - pos[0], p[1] - pos[1]);
      if (kind === KIND.travel && len < 1e-9) return;
      time += len / (kind === KIND.travel ? TRAVEL_SPEED : settings.speed);
      if (kind === KIND.travel) travel += len;
      else {
        extrude += len;
        byKind[kind] += len;
      }
      xs.push(p[0]);
      ys.push(p[1]);
      kinds.push(kind);
      ts.push(time);
      pos = p;
    };
    for (const path of paths) {
      moveTo(path.points[0], KIND.travel);
      for (let k = 1; k < path.points.length; k += 1) moveTo(path.points[k], path.kind);
      if (path.closed) moveTo(path.points[0], path.kind);
    }
    layers.push({
      index: i,
      z,
      solid,
      outline,
      xs: Float32Array.from(xs),
      ys: Float32Array.from(ys),
      kinds: Uint8Array.from(kinds),
      t: Float64Array.from(ts),
      start,
      end: time,
    });
  }
  const volume = extrudedVolume(extrude, LINE_WIDTH, h);
  const demand = flowDemand(LINE_WIDTH, h, settings.speed);
  const capacity = meltCapacity(settings.temperature);
  return {
    settings,
    object,
    layers,
    starts: Float64Array.from(layers.map((l) => l.start)),
    totals: {
      layers: count,
      extrude,
      travel,
      byKind,
      volume,
      filamentLength: filamentLength(volume),
      mass: filamentMass(volume),
      time,
    },
    flow: { demand, capacity, ok: demand <= capacity },
    warnings: warningsFor(settings),
  };
}

/** Index of the last element of a sorted array that is <= value (or -1). */
export function lastAtOrBelow(arr, value) {
  let lo = 0;
  let hi = arr.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= value) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/** Where is the nozzle at time t? Returns layer index, move index (moves before it are done) and position. */
export function positionAt(result, time) {
  const { layers, totals } = result;
  const t = Math.min(Math.max(0, Number(time) || 0), totals.time);
  const starts = result.starts ?? layers.map((l) => l.start);
  const li = Math.max(0, lastAtOrBelow(starts, t));
  const layer = layers[li];
  const k = lastAtOrBelow(layer.t, t);
  if (k < 0) return { layer: li, move: 0, x: layer.xs[0], y: layer.ys[0], done: t >= totals.time };
  if (k >= layer.t.length - 1) return { layer: li, move: layer.t.length, x: layer.xs[layer.xs.length - 1], y: layer.ys[layer.ys.length - 1], done: t >= totals.time };
  const t0 = layer.t[k];
  const t1 = layer.t[k + 1];
  const f = t1 > t0 ? (t - t0) / (t1 - t0) : 1;
  return {
    layer: li,
    move: k + 1,
    fraction: f,
    x: layer.xs[k] + (layer.xs[k + 1] - layer.xs[k]) * f,
    y: layer.ys[k] + (layer.ys[k + 1] - layer.ys[k]) * f,
    done: false,
  };
}

/** A simplified G-code line for move i of a layer (relative extrusion, as many slicers emit). */
export function gcodeFor(result, layerIndex, moveIndex) {
  const layer = result.layers[layerIndex];
  if (!layer || moveIndex < 1 || moveIndex >= layer.xs.length) return "";
  const x = (layer.xs[moveIndex] + BED_OFFSET).toFixed(2);
  const y = (layer.ys[moveIndex] + BED_OFFSET).toFixed(2);
  const kind = layer.kinds[moveIndex];
  if (kind === KIND.travel) return `G0 X${x} Y${y} F${TRAVEL_SPEED * 60}`;
  const len = Math.hypot(layer.xs[moveIndex] - layer.xs[moveIndex - 1], layer.ys[moveIndex] - layer.ys[moveIndex - 1]);
  const e = filamentLength(extrudedVolume(len, LINE_WIDTH, result.settings.layerHeight));
  return `G1 X${x} Y${y} E${e.toFixed(4)} F${result.settings.speed * 60}`;
}
