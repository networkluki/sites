// The readouts: the state of the universe at the clock's time as text in the page's language.
// Pure functions on top of thermal.js (the same model and values as the sister page) and format.js.
import { SPEEDS } from "./clock.js?v=018340d604";
import { EPOCHS, epochAt, stopOf } from "./epochs.js?v=018340d604";
import { DASH, about, formatDuration, formatEnergy, formatNumber, formatPower, formatScale, formatSig, formatTemperature, orderOf } from "./format.js?v=018340d604";
import { MIN_LOG_TIME, maxLogTime, stateAt } from "./thermal.js?v=018340d604";

// What each readout rests on (ids in sources.js).
export const READOUT_SOURCES = Object.freeze({
  time: Object.freeze(["planck2018"]),
  temperature: Object.freeze(["fixsen2009", "pdgCosmology"]),
  energy: Object.freeze(["codata2018", "pdgCosmology"]),
  scale: Object.freeze(["planck2018", "pdgCosmology"]),
  redshift: Object.freeze(["planck2018", "pdgCosmology"]),
});
export const READOUT_KEYS = Object.freeze(Object.keys(READOUT_SOURCES));

/** The redshift 1/a − 1 as text: a power of ten in order mode, otherwise `digits` significant figures. */
export function formatRedshift(z, lang, { order = false, digits = 2 } = {}) {
  if (typeof z !== "number" || !Number.isFinite(z) || z < 0) return DASH;
  if (z === 0) return "0";
  if (order) return formatPower(orderOf(z));
  return formatSig(z, lang, digits);
}

/** A speed step as text: "0.25×" ("0,25×" in Swedish). Anything else: "–". */
export function formatSpeed(speed, lang) {
  if (!SPEEDS.includes(speed)) return DASH;
  const decimals = Number.isInteger(speed) ? 0 : String(speed).split(".")[1].length;
  return `${formatNumber(speed, lang, decimals)}×`;
}

/** The time kept inside the timeline; anything that is not a finite number becomes the start. */
export function safeLog(logSeconds) {
  if (typeof logSeconds !== "number" || !Number.isFinite(logSeconds)) return MIN_LOG_TIME;
  return Math.min(maxLogTime(), Math.max(MIN_LOG_TIME, logSeconds));
}

/**
 * Everything shown for a time: { state, epoch, time, temperature, energy, scale, redshift } with
 * the five values as text. Before 10⁻³² s the four derived values are t.unknownValue; before
 * 1000 s they are orders of magnitude ("about 10¹² K"); later two significant figures.
 */
export function readings(logSeconds, lang, t) {
  const logT = safeLog(logSeconds);
  const state = stateAt(logT);
  const epoch = epochAt(logT);
  const time = formatDuration(state.seconds, lang, 2);
  if (!state.established) return { state, epoch, time, temperature: t.unknownValue, energy: t.unknownValue, scale: t.unknownValue, redshift: t.unknownValue };
  const order = state.precision === "order";
  const isToday = state.scale === 1;
  const approx = (value) => (isToday ? value : about(value, lang));
  return {
    state,
    epoch,
    time,
    temperature: approx(formatTemperature(state.temperature, lang, { order, digits: isToday ? 3 : 2 })),
    energy: approx(formatEnergy(state.energy, lang, { order })),
    scale: isToday ? formatScale(1, lang) : approx(formatScale(state.scale, lang, { order })),
    redshift: isToday ? "0" : approx(formatRedshift(state.redshift, lang, { order })),
  };
}

/** The slider's spoken value: the time and the name of the epoch. */
export function valueText(logSeconds, lang, t) {
  const r = readings(logSeconds, lang, t);
  return `${r.time}: ${t.epochs[r.epoch.id].name}`;
}

/** One row per epoch with the readings at the epoch's stop. */
export function tableRows(lang, t) {
  return EPOCHS.map((epoch) => ({ ...readings(stopOf(epoch.id), lang, t), epoch }));
}
