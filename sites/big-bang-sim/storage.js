// What the page keeps in this browser, and how it is read back. Pure: the localStorage calls live
// in app.js, wrapped in try/catch. Stored values are untrusted and validated here; a value that
// does not validate is ignored (these are settings, so nothing is worth a backup).
import { parseSpeed } from "./urlstate.js?v=018340d604";

export const NS = "sites.big-bang-sim";
export const KEYS = Object.freeze({
  lang: `${NS}.lang`,
  speed: `${NS}.speed`,
  pauseAtEpoch: `${NS}.pauseAtEpoch`,
  shortcuts: `${NS}.shortcuts`,
});

/** "1" → true, "0" → false, anything else → fallback. */
export function parseFlag(raw, fallback) {
  if (raw === "1") return true;
  if (raw === "0") return false;
  return fallback;
}
export const formatFlag = (value) => (value ? "1" : "0");

/** A stored speed, or null. */
export const parseStoredSpeed = (raw) => parseSpeed(raw);
