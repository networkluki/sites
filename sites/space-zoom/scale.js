// Scale math for "Zoom out to infinity". Pure module: no DOM.
//
// The zoom level is kept as z = log10(width of the view in metres). Working in
// logarithms keeps every value finite: 10^1000 m is just z = 1000.

/** Astronomical unit in metres, exact by definition (IAU 2012 Resolution B2). */
export const M_PER_AU = 149_597_870_700;
/** Light-year in metres: distance light travels in one Julian year (IAU). */
export const M_PER_LY = 9_460_730_472_580_800;
/** Parsec in metres: 648000/pi au (IAU 2015 Resolution B2). */
export const M_PER_PC = (M_PER_AU * 648_000) / Math.PI;
export const SPEED_OF_LIGHT = 299_792_458; // m/s, exact (SI)

export const LOG_KM = 3;
export const LOG_AU = Math.log10(M_PER_AU);
export const LOG_LY = Math.log10(M_PER_LY);
export const LOG_PC = Math.log10(M_PER_PC);

export const MIN_ZOOM = 6; // a view 1,000 km wide
// Doubles keep about 4 decimals of the zoom level up to 1e12; zooming at one
// power of ten per second would take over 30,000 years to get there.
export const MAX_ZOOM = 1e12;

/** Clamp any value to a usable zoom level; NaN falls back to `fallback`. */
export function clampZoom(z, fallback = MIN_ZOOM) {
  if (Number.isNaN(z) || typeof z !== "number") return fallback;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
}

/** log10(metres) -> metres. Returns Infinity above ~10^308, so only use it for small values. */
export function logToMetres(log) {
  return 10 ** log;
}

/** metres -> log10(metres). */
export function metresToLog(metres) {
  if (!(metres > 0)) throw new RangeError("length must be positive");
  return Math.log10(metres);
}

export function convert(log, unit) {
  const unitLog = { m: 0, km: LOG_KM, au: LOG_AU, ly: LOG_LY, pc: LOG_PC }[unit];
  if (unitLog === undefined) throw new RangeError(`unknown unit ${unit}`);
  return 10 ** (log - unitLog);
}

const SUPERSCRIPT = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹", "-": "⁻" };

export function superscript(n) {
  return String(n)
    .split("")
    .map((c) => SUPERSCRIPT[c] ?? c)
    .join("");
}

function sig(value, digits = 3) {
  return value.toLocaleString("en-US", { maximumSignificantDigits: digits });
}

/**
 * Scientific notation from a log10 value: { mantissa, exponent }.
 * Works for any finite log, including 1000 or 1e12.
 */
export function scientificParts(log, digits = 3) {
  let exponent = Math.floor(log);
  const scale = 10 ** (digits - 1);
  let mantissa = Math.round(10 ** (log - exponent) * scale) / scale;
  if (mantissa >= 10) {
    mantissa /= 10;
    exponent += 1;
  }
  return { mantissa, exponent };
}

/** Text such as "3.16 × 10¹⁰⁰⁰ m"; "speech" spells it out for screen readers. */
export function formatScientific(log, unit = "m", unitWord = "metres") {
  if (!Number.isFinite(log)) return { text: "out of range", speech: "out of range" };
  if (Math.abs(log) >= 1e15) {
    // The fractional part is lost at this size; show the power of ten itself in scientific form.
    const inner = scientificParts(Math.log10(Math.abs(log)));
    const exp = `${sig(inner.mantissa)} × 10${superscript(inner.exponent)}`;
    return { text: `10^(${exp}) ${unit}`, speech: `10 to the power of ${inner.mantissa} times 10 to the ${inner.exponent} ${unitWord}` };
  }
  const { mantissa, exponent } = scientificParts(log);
  const m = sig(mantissa);
  const head = m === "1" ? "" : `${m} × `;
  return {
    text: `${head}10${superscript(exponent)} ${unit}`,
    speech: `${m === "1" ? "" : `${m} times `}10 to the power of ${exponent} ${unitWord}`,
  };
}

// Unit bands for display, by log10(metres).
const KM_FROM = 3;
const MILLION_KM_FROM = 9; // 1 million km
const AU_FROM = 10.6; // ~0.27 au
const LY_FROM = 15.3; // ~0.2 light-years
const SCI_FROM = LOG_LY + 12; // a trillion light-years

/** Human-readable length for a log10(metres) value. Always finite text. */
export function formatLength(log) {
  if (!Number.isFinite(log)) return { text: "out of range", speech: "out of range", unit: "none" };
  if (log < KM_FROM) {
    const v = sig(10 ** log);
    return { text: `${v} m`, speech: `${v} metres`, unit: "m" };
  }
  if (log < MILLION_KM_FROM) {
    const v = sig(10 ** (log - LOG_KM));
    return { text: `${v} km`, speech: `${v} kilometres`, unit: "km" };
  }
  if (log < AU_FROM) {
    const v = sig(10 ** (log - LOG_KM - 6));
    return { text: `${v} million km`, speech: `${v} million kilometres`, unit: "km" };
  }
  if (log < LY_FROM) {
    const v = sig(10 ** (log - LOG_AU));
    return { text: `${v} au`, speech: `${v} astronomical units`, unit: "au" };
  }
  if (log < SCI_FROM) {
    const ly = log - LOG_LY;
    let v;
    let word = "";
    if (ly < 6) v = sig(10 ** ly);
    else if (ly < 9) [v, word] = [sig(10 ** (ly - 6)), " million"];
    else [v, word] = [sig(10 ** (ly - 9)), " billion"];
    const unitWord = v === "1" && !word ? "light-year" : "light-years";
    return { text: `${v}${word} ${unitWord}`, speech: `${v}${word} ${unitWord}`, unit: "ly" };
  }
  const sci = formatScientific(log - LOG_LY, "light-years", "light-years");
  return { ...sci, unit: "ly-sci" };
}

/** Both readouts for the current zoom: a friendly unit and metres in scientific notation. */
export function readout(z) {
  return { primary: formatLength(z), metres: formatScientific(z) };
}

/**
 * Pick a "nice" scale bar (1, 2 or 5 of a unit) close to targetPx wide.
 * Returns { px, label, log } where log is log10 of the bar length in metres.
 */
export function scaleBar(z, widthPx, targetPx = 140) {
  if (!(widthPx > 0) || !Number.isFinite(z)) return { px: 0, label: "", log: 0 };
  const want = z + Math.log10(targetPx / widthPx);
  if (Math.abs(z) >= 1e15) return { px: targetPx, label: formatScientific(want).text, log: want };
  let unitLog;
  let fmt;
  if (want < KM_FROM) [unitLog, fmt] = [0, (v) => `${sig(v)} m`];
  else if (want < AU_FROM) [unitLog, fmt] = [LOG_KM, (v) => (v >= 1e6 ? `${sig(v / 1e6)} million km` : `${sig(v)} km`)];
  else if (want < LY_FROM) [unitLog, fmt] = [LOG_AU, (v) => `${sig(v)} au`];
  else if (want < SCI_FROM) {
    unitLog = LOG_LY;
    fmt = (v) => {
      if (v >= 1e9) return `${sig(v / 1e9)} billion light-years`;
      if (v >= 1e6) return `${sig(v / 1e6)} million light-years`;
      return `${sig(v)} ${v === 1 ? "light-year" : "light-years"}`;
    };
  } else unitLog = 0;

  const v = want - unitLog;
  const n = Math.floor(v);
  const f = v - n;
  const mant = f < Math.log10(2) ? 1 : f < Math.log10(5) ? 2 : 5;
  const log = unitLog + n + Math.log10(mant);
  const px = widthPx * 10 ** (log - z);
  const label = fmt ? fmt(mant * 10 ** n) : `${mant === 1 ? "" : `${mant} × `}10${superscript(n)} m`;
  return { px, label, log };
}

/**
 * Deterministic 32-bit seed for an integer scale band (works far beyond 2^32).
 * Used for imagined structure so it looks the same when you zoom back.
 */
export function bandSeed(band) {
  if (!Number.isFinite(band)) return 0;
  const b = Math.floor(band);
  const hi = Math.floor(b / 4294967296);
  const lo = b - hi * 4294967296;
  let h = 0x811c9dc5 ^ (lo >>> 0);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h ^= hi | 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * The imagined scale band that dominates the view at zoom z. Band b holds
 * structure a few times 10^b m across, so it fills the view around z = b + 1.
 */
export function bandAt(z) {
  return Math.floor(z - 0.5);
}

/** mulberry32 PRNG returning floats in [0, 1). */
export function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Parse a zoom level from untrusted text (URL hash). Returns null when invalid. */
export function parseZoom(text) {
  if (typeof text !== "string" || text.length > 24 || !/^-?\d{1,13}(\.\d{1,8})?$/.test(text)) return null;
  const z = Number(text);
  if (!Number.isFinite(z) || z < MIN_ZOOM || z > MAX_ZOOM) return null;
  return z;
}

/** Smoothstep helper shared by the renderer. */
export function smoothstep(a, b, x) {
  if (Number.isNaN(x)) return 0;
  if (!(b > a)) return x >= b ? 1 : 0; // a step, also for infinite edges
  if (!Number.isFinite(a) || !Number.isFinite(b)) return x >= b ? 1 : 0;
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Opacity of a layer that fades in over [a, b] and out over [c, d]. */
export function windowAlpha(z, a, b, c, d) {
  return smoothstep(a, b, z) * (1 - smoothstep(c, d, z));
}
