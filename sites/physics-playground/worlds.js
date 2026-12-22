// One interface for the five scenes: create, step, the hand's actions, and samples for the charts.
import * as charges from "./charges.js?v=37965fda08";
import { STEP } from "./clock.js?v=37965fda08";
import * as gas from "./gas.js?v=37965fda08";
import * as light from "./light.js?v=37965fda08";
import * as orbit from "./orbit.js?v=37965fda08";
import * as sandbox from "./sandbox.js?v=37965fda08";

export const MODULES = Object.freeze({ sandbox, orbit, gas, charges, light });
export const setupsOf = (scene) => MODULES[scene].SETUPS;
export const COMPARABLE = Object.freeze(["sandbox", "orbit"]);
export const SAMPLE_STEPS = 24; // one chart sample every 0.1 s of playback
export const MAX_SAMPLES = 300; // the last 30 s

export function makeWorld(scene, setup) {
  const world = MODULES[scene].create(setup);
  world.steps = 0;
  world.samples = [];
  world.marks = []; // chart times at which a law was changed
  sample(world);
  return world;
}

/** Seconds of playback since the start. */
export const playTime = (world) => world.steps * STEP;

export function stepWorld(world, laws, count = 1) {
  const { step } = MODULES[world.scene];
  for (let i = 0; i < count; i += 1) {
    step(world, laws);
    world.steps += 1;
    if (world.steps % SAMPLE_STEPS === 0) sample(world);
  }
}

/** The series each scene's charts show, in order. "total" is drawn in the text colour. */
export const SERIES = Object.freeze({
  sandbox: Object.freeze([Object.freeze(["kinetic", "potential", "heat", "total"])]),
  orbit: Object.freeze([Object.freeze(["kinetic", "potential", "total"])]),
  gas: Object.freeze([Object.freeze(["left", "right"]), Object.freeze(["entropy"])]),
  charges: Object.freeze([Object.freeze(["kinetic", "potential", "heat", "total"])]),
  light: Object.freeze([]),
});

function sample(world) {
  if (world.scene === "light") return;
  const m = world.scene === "gas" ? gas.measure(world) : MODULES[world.scene].totals(world);
  const point = { t: playTime(world) };
  for (const panel of SERIES[world.scene]) for (const key of panel) point[key] = Number.isFinite(m[key]) ? m[key] : null;
  world.samples.push(point);
  if (world.samples.length > MAX_SAMPLES) world.samples.shift();
}

export function markLaw(world) {
  const t = playTime(world);
  if (world.marks[world.marks.length - 1] !== t) world.marks.push(t);
  if (world.marks.length > 20) world.marks.shift();
}
