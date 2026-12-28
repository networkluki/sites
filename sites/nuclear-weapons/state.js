// The simulator's state and its form in the address bar. Pure, no DOM.
import { BURSTS, YIELD, weaponById } from "./model.js?v=2d2f7d4d1b";
import { BOX } from "./geo.js?v=2d2f7d4d1b";

export const TABS = Object.freeze(["simulator", "weapons", "effects", "history", "countries", "protection", "peace", "sources"]);
export const DEFAULTS = Object.freeze({ tab: "simulator", weapon: "littleboy", kt: 15, lat: 59.329, lon: 18.069, burst: "air", wind: 5 });

/** A plain decimal number inside [min, max], or null. */
function number(text, min, max) {
  if (typeof text !== "string" || !/^-?\d{1,6}(\.\d{1,6})?$/.test(text)) return null;
  const n = Number(text);
  return n >= min && n <= max ? n : null;
}

/** Reads "?w=…&at=lat,lon&b=…&v=…#tab"; anything invalid falls back to the default. */
export function parseUrl(search, hash) {
  const q = new URLSearchParams(search);
  const s = { ...DEFAULTS };
  const weapon = weaponById(q.get("w"));
  const kt = number(q.get("kt"), YIELD.min, YIELD.max);
  if (weapon) Object.assign(s, { weapon: weapon.id, kt: weapon.kt });
  else if (kt !== null) Object.assign(s, { weapon: "custom", kt });
  const at = (q.get("at") ?? "").split(",");
  const lat = number(at[0], BOX.minLat, BOX.maxLat);
  const lon = number(at[1], BOX.minLon, BOX.maxLon);
  if (at.length === 2 && lat !== null && lon !== null) Object.assign(s, { lat, lon });
  if (BURSTS.includes(q.get("b"))) s.burst = q.get("b");
  const wind = number(q.get("v"), 0, 7);
  if (wind !== null && Number.isInteger(wind)) s.wind = wind;
  const tab = String(hash ?? "").replace(/^#/, "");
  if (TABS.includes(tab)) s.tab = tab;
  return s;
}

export function toUrl(s) {
  const q = [s.weapon === "custom" ? `kt=${s.kt}` : `w=${s.weapon}`, `at=${s.lat.toFixed(3)},${s.lon.toFixed(3)}`, `b=${s.burst}`];
  if (s.burst === "ground") q.push(`v=${s.wind}`);
  return `?${q.join("&")}#${s.tab}`;
}

/** The slider runs 0–1000 on a logarithmic axis; kilotons are rounded to two digits. */
export const SLIDER_MAX = 1000;
export const toSlider = (kt) => Math.round((SLIDER_MAX * Math.log(kt)) / Math.log(YIELD.max));
export function fromSlider(v) {
  const kt = YIELD.max ** (v / SLIDER_MAX);
  return Math.min(YIELD.max, Math.max(YIELD.min, round2(kt)));
}

export function round2(n) {
  if (!(n > 0)) return 0;
  const p = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.round(Math.round(n / p) * p * 1e6) / 1e6;
}
