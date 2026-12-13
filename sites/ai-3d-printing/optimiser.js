// Toy slicer-parameter optimiser. A made-up but plausible-shaped model scores print time,
// surface quality and strength for a 40 × 40 × 20 mm test box; a simple search looks for the
// fastest setting that still meets the quality and strength the user asks for.
// The model's numbers are illustrative only – they are not measured data for any printer.

import { clampStep, makeRng } from "./rng.js";
import { LINE_WIDTH, flowDemand, meltCapacity } from "./printer.js";

export const PARAMS = {
  layerHeight: { min: 0.08, max: 0.32, step: 0.04, initial: 0.2 },
  speed: { min: 20, max: 200, step: 10, initial: 50 },
  temperature: { min: 190, max: 240, step: 5, initial: 205 },
  infill: { min: 5, max: 60, step: 5, initial: 20 },
};
export const PARAM_KEYS = Object.keys(PARAMS);
export const CONSTRAINTS = {
  quality: { min: 40, max: 95, step: 5, initial: 70 },
  strength: { min: 30, max: 80, step: 5, initial: 50 },
};
export const BUDGET = 60; // evaluations per search
export const METHODS = ["random", "hill"];

// Test box: 40 × 40 × 20 mm, 2 walls, 0.8 mm solid top and bottom.
const BOX = { side: 40, height: 20 };
const SHELL_VOLUME = 4 * BOX.side * 2 * LINE_WIDTH * BOX.height + 2 * BOX.side * BOX.side * 0.8;
const INTERIOR_VOLUME = BOX.side * BOX.side * BOX.height - SHELL_VOLUME;

export function normalize(input = {}) {
  const src = input && typeof input === "object" ? input : {};
  const out = {};
  for (const key of PARAM_KEYS) {
    const p = PARAMS[key];
    out[key] = clampStep(src[key], p.min, p.max, p.step, p.initial);
  }
  return out;
}

export function normalizeConstraints(input = {}) {
  const src = input && typeof input === "object" ? input : {};
  const out = {};
  for (const key of Object.keys(CONSTRAINTS)) {
    const c = CONSTRAINTS[key];
    out[key] = clampStep(src[key], c.min, c.max, c.step, c.initial);
  }
  return out;
}

/** Toy model: time in seconds, quality and strength on 0–100 scales. */
export function evaluate(input) {
  const p = normalize(input);
  const volume = SHELL_VOLUME + INTERIOR_VOLUME * (p.infill / 100);
  const layers = Math.round(BOX.height / p.layerHeight);
  const time = volume / (LINE_WIDTH * p.layerHeight * p.speed) + layers * 1.5;
  const ratio = flowDemand(LINE_WIDTH, p.layerHeight, p.speed) / meltCapacity(p.temperature);
  const under = Math.max(0, ratio - 1);
  const penalties = {
    layerLines: ((p.layerHeight - 0.08) / 0.24) * 30,
    ringing: (Math.max(0, p.speed - 60) / 140) * 25,
    underExtrusion: Math.min(60, under * 120),
    stringing: (Math.max(0, p.temperature - 215) / 25) * 20,
    weakBonding: (Math.max(0, 200 - p.temperature) / 10) * 15,
  };
  const quality = Math.max(0, 100 - Object.values(penalties).reduce((a, b) => a + b, 0));
  const strength = Math.max(0, Math.min(100, 35 + p.infill * 0.9 - penalties.weakBonding * 1.2 - Math.min(40, under * 80)));
  return { params: p, time, quality, strength, flowRatio: ratio, penalties };
}

export function feasible(result, constraints) {
  return result.quality >= constraints.quality && result.strength >= constraints.strength;
}

/** Objective to minimise: time, with a large penalty for missing a constraint. */
export function score(result, constraints) {
  const miss = Math.max(0, constraints.quality - result.quality) + Math.max(0, constraints.strength - result.strength);
  return result.time + miss * 1e4;
}

function randomParams(rng) {
  const out = {};
  for (const key of PARAM_KEYS) {
    const p = PARAMS[key];
    const steps = Math.round((p.max - p.min) / p.step);
    out[key] = p.min + Math.floor(rng() * (steps + 1)) * p.step;
  }
  return normalize(out);
}

/**
 * Run a search. Returns every evaluation in order (so the page can replay it) and the best
 * feasible one, or null if none met the constraints.
 */
export function search({ method = "random", start, constraints, seed = 1, budget = BUDGET } = {}) {
  const c = normalizeConstraints(constraints);
  const rng = makeRng(seed);
  const trace = [];
  const evalAndLog = (params) => {
    const r = evaluate(params);
    const entry = { ...r, feasible: feasible(r, c), score: score(r, c) };
    trace.push(entry);
    return entry;
  };
  const n = Math.max(1, Math.min(500, Math.round(Number(budget) || BUDGET)));
  if (method === "hill") {
    let current = evalAndLog(normalize(start));
    while (trace.length < n) {
      // Try a random neighbour: one parameter one step up or down.
      const key = PARAM_KEYS[Math.floor(rng() * PARAM_KEYS.length)];
      const dir = rng() < 0.5 ? -1 : 1;
      const next = { ...current.params, [key]: current.params[key] + dir * PARAMS[key].step };
      const candidate = evalAndLog(normalize(next));
      if (candidate.score < current.score) current = candidate;
    }
  } else {
    evalAndLog(normalize(start));
    while (trace.length < n) evalAndLog(randomParams(rng));
  }
  const best = trace.filter((e) => e.feasible).reduce((a, b) => (!a || b.time < a.time ? b : a), null);
  return { method: method === "hill" ? "hill" : "random", constraints: c, trace, best };
}
