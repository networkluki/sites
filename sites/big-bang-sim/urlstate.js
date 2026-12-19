// The simulator's state in the URL hash, for example "#t=13.08&v=0.5": t is the position of the
// clock (log10 of seconds, at most two decimals) and v the speed. The hash is untrusted: only
// these two keys are read, each against a strict pattern and a range or list; anything else is
// ignored and reported (fail closed). A hash without "=" (such as "#main" or "#src-planck2018")
// is a plain link to a place in the page, not state.
import { DEFAULT_SPEED, SPEEDS } from "./clock.js?v=018340d604";

export const MAX_HASH = 60;

/** Reads a time: "-11", "13.08". Returns a number inside [min, max] (max is clamped to), or null. */
export function parseTime(raw, clock) {
  if (typeof raw !== "string" || !/^-?\d{1,2}(?:\.\d{1,2})?$/.test(raw)) return null;
  const value = Number(raw);
  // The slider's last step may be a hair beyond the end of the timeline.
  if (value < clock.min || value > clock.max + 0.01) return null;
  return Math.min(clock.max, value);
}

/** Reads a speed: exactly one of the speed steps as text ("0.25", "1", "8"), or null. */
export function parseSpeed(raw) {
  if (typeof raw !== "string") return null;
  return SPEEDS.find((s) => String(s) === raw) ?? null;
}

/**
 * Reads a hash. Returns { logT, speed, invalid, plain }: logT and speed are null where absent or
 * invalid; invalid lists the rejected keys (unknown keys shortened and cleaned); plain is true
 * for a hash without "=".
 */
export function parseHash(hash, clock) {
  const result = { logT: null, speed: null, invalid: [], plain: false };
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  if (!text.includes("=")) return { ...result, plain: true };
  if (text.length > MAX_HASH) return { ...result, invalid: ["(too long)"] };
  let params;
  try {
    params = new URLSearchParams(text);
  } catch {
    return { ...result, invalid: ["(unreadable)"] };
  }
  const seen = new Set();
  for (const [key, raw] of params) {
    if (seen.has(key)) continue;
    seen.add(key);
    const value = key === "t" ? parseTime(raw, clock) : key === "v" ? parseSpeed(raw) : null;
    if (value === null) result.invalid.push(key === "t" || key === "v" ? key : String(key).replace(/[^\w-]/g, "?").slice(0, 12) || "?");
    else if (key === "t") result.logT = value;
    else result.speed = value;
  }
  return result;
}

/** The hash for a state; defaults (the start, 1×) are left out, so the initial state has no hash. */
export function formatHash({ logT, speed }, clock) {
  const parts = [];
  if (typeof logT === "number" && Number.isFinite(logT) && logT > clock.min) {
    parts.push(`t=${Number(Math.min(clock.max, logT).toFixed(2))}`);
  }
  if (SPEEDS.includes(speed) && speed !== DEFAULT_SPEED) parts.push(`v=${speed}`);
  return parts.length ? `#${parts.join("&")}` : "";
}

/** The id of a plain fragment ("#src-planck2018" → "src-planck2018") if it is a safe id, else null. */
export function plainTarget(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  return /^[a-z][\w-]{0,60}$/i.test(text) ? text : null;
}
