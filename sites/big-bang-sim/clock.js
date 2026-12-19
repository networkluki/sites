// The simulation clock. Cosmic time spans about sixty powers of ten, so the clock runs evenly in
// log10(t): every second of playback multiplies the cosmic time by the same factor. Pure
// functions; invalid input is clamped or rejected, and nothing here returns NaN.

export const SPEEDS = Object.freeze([0.1, 0.25, 0.5, 1, 2, 4, 8]);
export const DEFAULT_SPEED = 1;
export const FULL_RUN_SECONDS = 90; // at 1× the whole history takes this long
export const FRAME_CAP_MS = 100; // one frame never counts for more (a tab that was asleep does not jump)
export const SCRUB_STEP = 0.01; // decades: the slider's resolution, and the precision of the address
export const FINE_STEP = 0.1; // decades: the fine step buttons and the slider's arrow keys
export const PAGE_STEP = 1; // decades: Page Up and Page Down on the slider

const isNumber = (value) => typeof value === "number" && Number.isFinite(value);

/** A clock over [min, max] (log10 seconds). rate: decades per second of playback at 1×. */
export function makeClock(min, max) {
  if (!isNumber(min) || !isNumber(max) || !(max > min)) throw new RangeError("the clock needs min < max");
  return Object.freeze({ min, max, span: max - min, rate: (max - min) / FULL_RUN_SECONDS });
}

/** logT kept inside the clock; anything that is not a finite number becomes the start. */
export function clampLog(clock, logT) {
  if (!isNumber(logT)) return clock.min;
  return Math.min(clock.max, Math.max(clock.min, logT));
}

/** Position 0–1 along the bar for a time. */
export function toPosition(clock, logT) {
  return (clampLog(clock, logT) - clock.min) / clock.span;
}

/** The time at position 0–1 along the bar (clamped; not a number: the start). */
export function fromPosition(clock, position) {
  if (!isNumber(position)) return clock.min;
  if (position >= 1) return clock.max;
  return clampLog(clock, clock.min + Math.min(1, Math.max(0, position)) * clock.span);
}

export const isSpeed = (value) => SPEEDS.includes(value);

/** The next lower speed step (the lowest stays). An unknown speed becomes 1×. */
export function slower(speed) {
  const i = SPEEDS.indexOf(speed);
  return i < 0 ? DEFAULT_SPEED : SPEEDS[Math.max(0, i - 1)];
}

/** The next higher speed step (the highest stays). An unknown speed becomes 1×. */
export function faster(speed) {
  const i = SPEEDS.indexOf(speed);
  return i < 0 ? DEFAULT_SPEED : SPEEDS[Math.min(SPEEDS.length - 1, i + 1)];
}

/** The part of a frame that counts: 0 for anything that is not a positive number, at most FRAME_CAP_MS. */
export function frameTime(dtMs) {
  if (!isNumber(dtMs) || dtMs <= 0) return 0;
  return Math.min(FRAME_CAP_MS, dtMs);
}

/**
 * One frame of playback: dtMs of real time at `speed`. Returns { logT, ended, stoppedAt }.
 * stopsAt: times at which the clock halts when it reaches them (a stop it is already on, within
 * `tolerance`, is left behind). ended: the end of the timeline was reached.
 */
export function advance(clock, logT, speed, dtMs, stopsAt = [], tolerance = 0) {
  if (!isSpeed(speed)) throw new RangeError("unknown speed");
  const from = clampLog(clock, logT);
  let next = from + (frameTime(dtMs) / 1000) * speed * clock.rate;
  let stoppedAt = null;
  for (const stop of stopsAt) {
    if (isNumber(stop) && stop > from + tolerance && stop <= next && stop < clock.max) {
      next = stop;
      stoppedAt = stop;
      break;
    }
  }
  if (next >= clock.max) return { logT: clock.max, ended: true, stoppedAt: null };
  return { logT: next, ended: false, stoppedAt };
}

/** A step of `delta` decades from logT, clamped. */
export function step(clock, logT, delta) {
  if (!isNumber(delta)) return clampLog(clock, logT);
  return clampLog(clock, clampLog(clock, logT) + delta);
}

/** The slider's own range and the value it shows for a time (two decimals). */
export function sliderRange(clock) {
  return { min: clock.min, max: Math.ceil(clock.max / SCRUB_STEP - 1e-9) * SCRUB_STEP, step: SCRUB_STEP };
}
export const sliderValue = (clock, logT) => clampLog(clock, logT).toFixed(2);
