// The experiments with the senses: blind spot, reaction time, afterimage and the arrow illusion.
// Pure calculations and a small state machine; the drawing and the timers live in sensesview.js.
export const EXPERIMENTS = Object.freeze(["blind", "reaction", "afterimage", "arrows"]);

// --- Blind spot -----------------------------------------------------------------------------------------
/** The middle of the blind spot lies this far out from where you look, in degrees (it varies by person). */
export const BLIND_ANGLE = Object.freeze({ low: 12, mid: 15.5, high: 18 });
const RAD = Math.PI / 180;
/** Viewing distance at which two things `gap` apart are `degrees` apart to the eye. Same unit in and out. */
export const viewingDistance = (gap, degrees = BLIND_ANGLE.mid) => (gap > 0 && degrees > 0 && degrees < 90 ? gap / Math.tan(degrees * RAD) : 0);
/** The angle in degrees for a gap seen at a distance. */
export const angleOf = (gap, distance) => (gap >= 0 && distance > 0 ? Math.atan(gap / distance) / RAD : 0);
/** A bank card is 85.6 mm wide (ISO/IEC 7810 ID-1); CSS pixels per centimetre from the width it was given. */
export const CARD_CM = 8.56;
export const pixelsPerCm = (cardPixels) => cardPixels / CARD_CM;
export const DEFAULT_PX_PER_CM = 96 / 2.54;

// --- Reaction time ----------------------------------------------------------------------------------------
export const TRIALS = 5;
export const WAIT = Object.freeze({ min: 1500, max: 4500 }); // ms, drawn anew for every try
export const TOO_FAST = 100; // ms: faster than this is a guess, not a reaction
export const TOO_SLOW = 2000;
export const waitTime = (random) => Math.round(WAIT.min + random() * (WAIT.max - WAIT.min));
export const newRun = () => ({ phase: "idle", results: [], falseStarts: 0, last: null });
/** The next state after "start" (begin waiting), "signal", or "press" with the time since the signal. */
export function react(run, event, ms = 0) {
  if (event === "start") {
    if (run.phase === "waiting" || run.phase === "signal") return run;
    const fresh = run.phase === "done" ? newRun() : run;
    return { ...fresh, phase: "waiting", last: null };
  }
  if (event === "signal") return run.phase === "waiting" ? { ...run, phase: "signal" } : run;
  if (event === "press") {
    if (run.phase === "waiting") return { ...run, phase: "early", falseStarts: run.falseStarts + 1, last: null };
    if (run.phase !== "signal") return run;
    if (!Number.isFinite(ms) || ms < TOO_FAST) return { ...run, phase: "early", falseStarts: run.falseStarts + 1, last: null };
    const time = Math.min(TOO_SLOW, Math.round(ms));
    const results = [...run.results, time];
    return { ...run, phase: results.length >= TRIALS ? "done" : "result", results, last: time };
  }
  return run;
}
export function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// --- Afterimage --------------------------------------------------------------------------------------------
export const STARE_SECONDS = 20;

// --- The arrow illusion (Müller-Lyer) -----------------------------------------------------------------------
export const ARROWS = Object.freeze({ standard: 100, min: 70, max: 130 });
/** A start that is clearly too short or too long: 72–84 or 116–128. */
export function arrowStart(random) {
  const step = Math.floor(random() * 13);
  return random() < 0.5 ? 72 + step : 116 + step;
}
/** How far off the setting is, in per cent of the fixed line; positive when it was made too long. */
export const arrowError = (value) => ((value - ARROWS.standard) / ARROWS.standard) * 100;
