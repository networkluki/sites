// Currency conversion with one set of reference rates. Pure.
// `rates` maps a currency code to "units of that currency per 1 unit of `base`" (the form
// Frankfurter returns); the base itself is 1.

/** Units of `code` per 1 base, or null when the rates do not include it. */
export function unitsPerBase(code, base, rates) {
  if (code === base) return 1;
  const value = rates?.[code];
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

/** How many `to` one `from` buys, or null when either rate is missing. */
export function crossRate(from, to, base, rates) {
  const f = unitsPerBase(from, base, rates);
  const t = unitsPerBase(to, base, rates);
  return f === null || t === null ? null : t / f;
}

/** Converts `amount` of `from` into `to`, or null when it cannot. */
export function convert(amount, from, to, base, rates) {
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) return null;
  const r = crossRate(from, to, base, rates);
  return r === null ? null : amount * r;
}

/** The rate the other way round: units of base per 1 `code` (e.g. SEK per 1 USD). */
export function basePerUnit(code, base, rates) {
  const u = unitsPerBase(code, base, rates);
  return u === null ? null : 1 / u;
}
