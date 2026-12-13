// Toy print-failure detector. A simulated, low-resolution side camera shows a box being
// printed; failures can be injected. The "detector" is a handful of hand-written rules on the
// pixels plus the printer's own plan (where the part should be) – not a trained model.

import { clamp, hash01 } from "./rng.js";

export const FRAME = { w: 96, h: 64, bedY: 56, x0: 28, x1: 68, layers: 36 };
export const FRAMES_PER_LAYER = 4;
export const TOTAL_FRAMES = FRAME.layers * FRAMES_PER_LAYER;
export const FAILURES = ["spaghetti", "shift", "warp", "under"];
export const PX = { bg: 0, bed: 1, plastic: 2, nozzle: 3 };
export const NOISE_MAX = 0.08;
export const THRESHOLD = { min: 0.5, max: 0.95, step: 0.05, initial: 0.8 };
export const PERSISTENCE = 3; // frames in a row above the threshold before the print is paused
const SHIFT_PX = 6;
const WIDTH = FRAME.x1 - FRAME.x0;

export function normalizeScenario(input = {}) {
  const src = input && typeof input === "object" ? input : {};
  const failure = FAILURES.includes(src.failure) ? src.failure : "none";
  return {
    failure,
    failAt: Math.round(clamp(src.failAt ?? 12, 6, FRAME.layers - 6)),
    noise: clamp(src.noise ?? 0, 0, NOISE_MAX),
    seed: Math.trunc(clamp(src.seed ?? 1, 1, 1e9)),
  };
}

/** Layers completed by frame f (the printer's own count, also used as the plan). */
export const layersAt = (frame) => Math.min(FRAME.layers, Math.max(0, frame) / FRAMES_PER_LAYER);

function nozzleX(progress) {
  const frac = progress - Math.floor(progress);
  return Math.round(FRAME.x0 + frac * (WIDTH - 1));
}

/** Render camera frame number `frame` for a scenario. Pixel values are PX codes. */
export function renderFrame(input, frame) {
  const s = normalizeScenario(input);
  const { w, h, bedY, x0, x1 } = FRAME;
  const px = new Uint8Array(w * h);
  const set = (x, y, v) => {
    if (x >= 0 && x < w && y >= 0 && y < bedY) px[y * w + x] = v;
  };
  for (let y = bedY; y < h; y += 1) for (let x = 0; x < w; x += 1) px[y * w + x] = PX.bed;

  const progress = layersAt(frame);
  const done = Math.floor(progress);
  const nx = nozzleX(progress);
  const failed = s.failure !== "none" && done >= s.failAt;
  const lift = s.failure === "warp" && failed ? Math.min(4, (done - s.failAt + 1) * 0.35) : 0;
  const topLayer = s.failure === "spaghetti" && failed ? s.failAt : done; // spaghetti: the part stops growing

  for (let layer = 0; layer <= Math.min(topLayer, FRAME.layers - 1); layer += 1) {
    const partial = layer === done;
    if (layer > done || (layer === topLayer && s.failure === "spaghetti" && failed)) break;
    const y = bedY - 1 - layer;
    const shift = s.failure === "shift" && layer >= s.failAt && failed ? SHIFT_PX : 0;
    for (let x = x0; x < x1; x += 1) {
      if (partial && x > nx) break;
      if (s.failure === "under" && layer >= s.failAt && hash01(s.seed, x, layer, 7) >= 0.55) continue;
      if (lift > 0) {
        const d = Math.min(x - x0, x1 - 1 - x);
        const raise = d < 8 ? Math.round(lift * (1 - d / 8)) : 0;
        if (layer < raise) continue;
      }
      set(x + shift, y, PX.plastic);
    }
  }

  if (s.failure === "spaghetti" && failed) {
    // Each layer after the failure leaves a drooping strand of plastic extruded into the air.
    const floorRow = bedY - 1 - s.failAt; // the first empty row above the frozen part
    for (let layer = s.failAt; layer <= done; layer += 1) {
      let x = Math.round(x0 + hash01(s.seed, layer, 1) * (WIDTH - 1));
      let y = bedY - 2 - layer;
      for (let step = 0; step < 22; step += 1) {
        set(x, y, PX.plastic);
        x += Math.round((hash01(s.seed, layer, step, 2) - 0.5) * 3);
        const inside = x >= x0 && x < x1;
        if (hash01(s.seed, layer, step, 3) < 0.75 && y < (inside ? floorRow : bedY - 1)) y += 1;
      }
    }
  }

  if (done < FRAME.layers) {
    const tip = bedY - 2 - done;
    for (let y = tip - 2; y <= tip; y += 1) for (let x = nx - 1; x <= nx + 1; x += 1) set(x, y, PX.nozzle);
  }

  if (s.noise > 0) {
    for (let y = 0; y < bedY; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = y * w + x;
        if (px[i] === PX.nozzle) continue;
        if (hash01(s.seed, frame, x, y, 99) < s.noise) px[i] = px[i] === PX.plastic ? PX.bg : PX.plastic;
      }
    }
  }
  return { w, h, px, frame, layersDone: progress };
}

// --- the rule-based detector -----------------------------------------------------------------

export function createDetector({ threshold = THRESHOLD.initial } = {}) {
  return {
    threshold: clamp(threshold, THRESHOLD.min, THRESHOLD.max),
    recent: [],
    streak: Object.fromEntries(FAILURES.map((f) => [f, 0])),
    confidences: Object.fromEntries(FAILURES.map((f) => [f, 0])),
    alarm: null,
  };
}

const logistic = (v, mid, scale) => 1 / (1 + Math.exp(-(v - mid) / scale));

/** Plastic pixels seen in at least `need` of the given frames (a simple temporal filter). */
export function stableMask(frames, need = Math.min(2, frames.length)) {
  const { w, h } = FRAME;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i += 1) {
    let n = 0;
    for (const f of frames) if (f.px[i] === PX.plastic) n += 1;
    if (n >= need) mask[i] = 1;
  }
  return mask;
}

function rowStats(mask, y) {
  const { w, x0, x1 } = FRAME;
  const lo = Math.max(0, x0 - 10);
  const hi = Math.min(w - 1, x1 + 10);
  let count = 0;
  let first = -1;
  let last = -1;
  for (let x = lo; x <= hi; x += 1) {
    if (!mask[y * w + x]) continue;
    count += 1;
    if (first < 0) first = x;
    last = x;
  }
  // Robust edges: where the first and last run of at least 4 plastic pixels start and end,
  // so single noisy pixels and small holes do not move them.
  let left = -1;
  let right = -1;
  for (let x = lo, run = 0; x <= hi; x += 1) {
    run = mask[y * w + x] ? run + 1 : 0;
    if (run === 4) {
      left = x - 3;
      break;
    }
  }
  for (let x = hi, run = 0; x >= lo; x -= 1) {
    run = mask[y * w + x] ? run + 1 : 0;
    if (run === 4) {
      right = x + 3;
      break;
    }
  }
  return { count, first, last, left, right };
}

/** Rule-based features computed from the filtered image and the printer's plan. */
export function features(mask, layersDone, steady = mask) {
  const { w, bedY, x0, x1 } = FRAME;
  const done = Math.floor(layersDone);
  const curRow = bedY - 1 - done;
  // Recent completed layers.
  const window = [];
  for (let layer = Math.max(0, done - 6); layer < done; layer += 1) window.push(layer);

  // Missing layers (spaghetti): rows that should be printed but are nearly empty.
  let missing = 0;
  let gapSum = 0;
  let gapRows = 0;
  for (const layer of window) {
    const r = rowStats(mask, bedY - 1 - layer);
    if (r.count < 0.3 * WIDTH) missing += 1;
    else if (r.count >= 0.4 * WIDTH) {
      gapSum += (r.last - r.first + 1 - r.count) / WIDTH;
      gapRows += 1;
    }
  }
  // Stray plastic: short runs outside where the part should be (strands, blobs).
  let strays = 0;
  for (let y = Math.max(0, curRow - 14); y < bedY; y += 1) {
    let run = 0;
    for (let x = Math.max(0, x0 - 14); x <= Math.min(w, x1 + 14); x += 1) {
      const on = x < w && steady[y * w + x];
      if (on) run += 1;
      if (!on || x === w - 1) {
        if (run > 0 && run < 8) {
          for (let k = x - run; k < x; k += 1) {
            const inside = k >= x0 - 1 && k <= x1 && y >= curRow - 1;
            if (!inside) strays += 1;
          }
        }
        run = 0;
      }
    }
  }
  // Layer shift: both edges of a well-filled layer jump the same way between neighbours.
  let jump = 0;
  let prev = null;
  for (let layer = 5; layer < done; layer += 1) {
    const r = rowStats(mask, bedY - 1 - layer);
    if (r.count >= 0.6 * WIDTH && r.left >= 0) {
      if (prev && prev.layer === layer - 1) {
        const dl = r.left - prev.left;
        const dr = r.right - prev.right;
        if (Math.sign(dl) === Math.sign(dr)) jump = Math.max(jump, Math.min(Math.abs(dl), Math.abs(dr)));
      }
      prev = { layer, left: r.left, right: r.right };
    } else prev = null;
  }
  // Warping: empty pixels under the corners in the first three layers.
  let empty = 0;
  let total = 0;
  if (done >= 4) {
    for (let layer = 0; layer < 3; layer += 1) {
      const y = bedY - 1 - layer;
      for (let d = 0; d < 6; d += 1) {
        for (const x of [x0 + d, x1 - 1 - d]) {
          total += 1;
          if (!mask[y * w + x]) empty += 1;
        }
      }
    }
  }
  return {
    spaghetti: (window.length ? missing / window.length : 0) + strays / 30,
    shift: jump,
    warp: total ? empty / total : 0,
    under: gapRows ? gapSum / gapRows : 0,
  };
}

export function confidencesFor(f) {
  return {
    spaghetti: logistic(f.spaghetti, 0.35, 0.08),
    shift: logistic(f.shift, 3, 0.6),
    warp: logistic(f.warp, 0.2, 0.05),
    under: logistic(f.under, 0.15, 0.04),
  };
}

/** Feed one camera frame to the detector. Returns a new detector state. */
export function detectStep(det, frame) {
  const recent = [...det.recent, frame].slice(-3);
  const mask = stableMask(recent);
  // Strands do not move between frames, camera noise does: count strays only where all
  // recent frames agree.
  const steady = stableMask(recent, recent.length);
  // Warm-up: the filter needs three frames before the rules say anything.
  const f = recent.length < 3 ? { spaghetti: 0, shift: 0, warp: 0, under: 0 } : features(mask, frame.layersDone, steady);
  const confidences = recent.length < 3 ? Object.fromEntries(FAILURES.map((k) => [k, 0])) : confidencesFor(f);
  const streak = {};
  let alarm = det.alarm;
  for (const kind of FAILURES) {
    streak[kind] = confidences[kind] >= det.threshold ? det.streak[kind] + 1 : 0;
    if (!alarm && streak[kind] >= PERSISTENCE) alarm = { kind, confidence: confidences[kind], frame: frame.frame };
  }
  return { ...det, recent, streak, confidences, features: f, alarm, mask };
}

/** Run a whole print (used by tests): stops at the first alarm like the demo does. */
export function runPrint(scenario, { threshold = THRESHOLD.initial } = {}) {
  let det = createDetector({ threshold });
  for (let frame = 0; frame <= TOTAL_FRAMES; frame += 1) {
    det = detectStep(det, renderFrame(scenario, frame));
    if (det.alarm) return { alarm: det.alarm, frame, layer: layersAt(frame) };
  }
  return { alarm: null, frame: TOTAL_FRAMES, layer: FRAME.layers };
}
