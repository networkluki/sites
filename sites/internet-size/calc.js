// Calculators: download time, counting IP addresses (BigInt) and PUE. Pure functions.
import { SECONDS_PER_YEAR } from "./format.js";

export const IPV4_TOTAL = 2n ** 32n; // RFC 791: 32-bit addresses
export const IPV6_TOTAL = 2n ** 128n; // RFC 8200: 128-bit addresses
export const IPV6_PER_IPV4 = IPV6_TOTAL / IPV4_TOTAL; // 2^96, exact

/** Seconds to move `bytes` at `bitsPerSecond`, ignoring protocol overhead. */
export function downloadSeconds(bytes, bitsPerSecond) {
  if (!(bytes > 0) || !(bitsPerSecond > 0) || !Number.isFinite(bytes) || !Number.isFinite(bitsPerSecond)) return NaN;
  return (bytes * 8) / bitsPerSecond;
}

/** Exact whole seconds and leftover when counting `count` items at `perSecond` per second (BigInt). */
export function countSecondsExact(count, perSecond = 1n) {
  const total = BigInt(count);
  const rate = BigInt(perSecond);
  if (rate <= 0n || total < 0n) throw new RangeError("count and rate must be positive");
  return { seconds: total / rate, remainder: total % rate };
}

/** Years (mean Gregorian year) to count `count` items at `perSecond` per second. */
export function countYears(count, perSecond = 1) {
  if (!(perSecond > 0)) return NaN;
  return Number(BigInt(count)) / perSecond / SECONDS_PER_YEAR;
}

/** Number of decimal digits in a BigInt. */
export const digitCount = (value) => BigInt(value).toString().length;

/** IPv6 addresses per square millimetre of the Earth's surface, for an Earth radius in metres. */
export function ipv6PerMm2(earthRadiusM) {
  const areaMm2 = 4 * Math.PI * earthRadiusM ** 2 * 1e6;
  return Number(IPV6_TOTAL) / areaMm2;
}

/**
 * Power usage effectiveness: total facility energy divided by IT equipment energy.
 * Returns the facility's total and the overhead (cooling, power conversion, lights ...).
 */
export function pueBreakdown(itKw, pue) {
  if (!(itKw > 0) || !(pue >= 1) || !Number.isFinite(itKw) || !Number.isFinite(pue)) return null;
  const totalKw = itKw * pue;
  return { itKw, totalKw, overheadKw: totalKw - itKw, overheadShare: (totalKw - itKw) / totalKw };
}

/** Energy in MWh for a constant power (kW) over a number of hours. */
export const energyMWh = (kw, hours) => (kw * hours) / 1000;

/** Amount accumulated at a constant yearly rate during `seconds`. */
export const perSeconds = (perYear, seconds) => (perYear / SECONDS_PER_YEAR) * seconds;
