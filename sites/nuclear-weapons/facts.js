// Numbers used by the reading sections. Sources are listed in sources.js.

/** SIPRI Yearbook 2026, estimates for January 2026. count = total inventory, retired included. */
export const WORLD = Object.freeze({ total: 12187, stock: 9745, deployed: 4012 });
export const COUNTRIES = Object.freeze([
  { id: "ru", count: 5420, since: 1949, npt: true },
  { id: "us", count: 5042, since: 1945, npt: true },
  { id: "cn", count: 620, since: 1964, npt: true },
  { id: "fr", count: 370, since: 1960, npt: true },
  { id: "gb", count: 225, since: 1952, npt: true },
  { id: "in", count: 190, since: 1974, npt: false },
  { id: "pk", count: 170, since: 1998, npt: false },
  { id: "il", count: 90, since: null, npt: false },
  { id: "kp", count: 60, since: 2006, npt: false },
].map(Object.freeze));

/** Whole years since the bombing of Hiroshima, 6 August 1945. */
export function yearsSinceHiroshima(now = new Date()) {
  const before = now.getMonth() < 7 || (now.getMonth() === 7 && now.getDate() < 6);
  return now.getFullYear() - 1945 - (before ? 1 : 0);
}
