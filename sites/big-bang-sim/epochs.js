// The epochs the simulator plays through, independent of language. The boundaries are the same as
// on the sister page (sites/big-bang, story.js), with a few of its shorter entries folded into
// their neighbours. Pure data and lookups; the words are in text-en.js and text-sv.js.
import { JULIAN_YEAR } from "./constants.js?v=018340d604";
import { MIN_LOG_TIME, maxLogTime } from "./thermal.js?v=018340d604";

const years = (n) => Math.log10(n * JULIAN_YEAR);
const epoch = (id, from, at, status, sources, kinds) => Object.freeze({ id, from, at, status, sources: Object.freeze(sources), kinds: Object.freeze(kinds) });

// from: log10 of the time in seconds when the epoch starts (it lasts until the next one starts).
// at: the epoch's stop, where "jump to", the epoch steps and "pause at each epoch" land.
// status: "open" (not established: unknown, hypothesis or extrapolation), "tested" (rests on
// physics tested in laboratories) or "observed" (there is direct observational evidence).
// kinds: what the picture shows during the epoch (the legend).
export const EPOCHS = Object.freeze([
  epoch("planck", MIN_LOG_TIME, MIN_LOG_TIME, "open", ["codata2018", "pdgCosmology"], ["unknown"]),
  epoch("gut", -43, -40, "open", ["pdgCosmology"], ["unknown"]),
  epoch("inflation", -36, -34, "open", ["guth1981", "wmapInflation"], ["grid"]),
  epoch("soup", -32, -20, "open", ["pdgCosmology", "cernLhc"], ["particle"]),
  epoch("quark", -12, -11, "tested", ["donofrio2016", "cernLhc"], ["quark", "gluon", "electron", "photon"]),
  epoch("hadron", -5, -4, "tested", ["hotqcd2018", "pdgBbn"], ["quark", "proton", "neutron", "electron", "photon"]),
  epoch("bbn", 1, Math.log10(180), "observed", ["pdgBbn"], ["proton", "neutron", "helium", "electron", "photon"]),
  epoch("plasma", Math.log10(1200), years(1000), "observed", ["pdgCosmology", "planck2018"], ["proton", "helium", "electron", "photon", "glow"]),
  epoch("recombination", years(380_000), years(380_000), "observed", ["nasaWmap", "planck2018", "fixsen2009"], ["atom", "proton", "helium", "electron", "photon"]),
  epoch("darkAges", years(1e6), years(1e7), "observed", ["nasaWmap"], ["matter", "photon"]),
  epoch("firstStars", years(1e8), years(2e8), "observed", ["webbDistant"], ["matter", "star"]),
  epoch("galaxies", years(1e9), years(3e9), "observed", ["nasaUniverse", "planck2018"], ["matter", "star", "galaxy"]),
  epoch("today", years(13.78e9), 18, "observed", ["planck2018", "fixsen2009"], ["matter", "star", "galaxy"]),
]);
export const EPOCH_IDS = Object.freeze(EPOCHS.map((e) => e.id));
export const EPOCH_STATUSES = Object.freeze(["open", "tested", "observed"]);
export const KINDS = Object.freeze(["unknown", "grid", "particle", "quark", "gluon", "electron", "photon", "proton", "neutron", "helium", "glow", "atom", "matter", "star", "galaxy"]);
export const getEpoch = (id) => EPOCHS.find((e) => e.id === id) ?? null;

const isNumber = (value) => typeof value === "number" && !Number.isNaN(value);

/** The epoch that a time (log10 seconds) belongs to: the last one that has started. */
export function epochAt(logSeconds) {
  if (!isNumber(logSeconds)) throw new RangeError("time must be a number");
  let found = EPOCHS[0];
  for (const e of EPOCHS) if (e.from <= logSeconds) found = e;
  return found;
}

/** Where the clock stops for an epoch: its `at`, kept inside the timeline. */
export function stopOf(id, max = maxLogTime()) {
  const e = getEpoch(id);
  if (!e) throw new RangeError("unknown epoch");
  return Math.min(max, Math.max(MIN_LOG_TIME, e.at));
}

/** Every stop in order of time. */
export function stops(max = maxLogTime()) {
  return EPOCHS.map((e) => stopOf(e.id, max));
}

// A position counts as "at" a stop when it is within this many decades of it (the address keeps
// two decimals, so a restored position can be 0.005 off).
export const STOP_TOLERANCE = 0.0051;

/** The nearest stop later than logSeconds, or the end of the timeline. */
export function nextStop(logSeconds, max = maxLogTime()) {
  if (!isNumber(logSeconds)) throw new RangeError("time must be a number");
  return stops(max).find((s) => s > logSeconds + STOP_TOLERANCE) ?? max;
}

/** The nearest stop earlier than logSeconds, or the start of the timeline. */
export function previousStop(logSeconds, max = maxLogTime()) {
  if (!isNumber(logSeconds)) throw new RangeError("time must be a number");
  return stops(max).findLast((s) => s < logSeconds - STOP_TOLERANCE) ?? MIN_LOG_TIME;
}
