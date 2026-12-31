// What is saved between visits, and a check that saved things still make sense.
import { HEAT, MOST_NOTES, MOST_TIMERS, newWorld, ROOMS } from "./skills.js?v=ee16a60fb3";

const text = (x, most) => (typeof x === "string" ? x.slice(0, most) : "");
/** The part that is saved. Questions that wait for a yes are never saved. */
export const pack = ({ home, servers, timers, notes, name, level, next }) => JSON.stringify({ home, servers, timers, notes, name, level, next });
/** Builds a world from saved text. Anything missing or strange is replaced by the start value. */
export function unpack(saved) {
  const w = newWorld();
  let x;
  try {
    x = JSON.parse(saved);
  } catch {
    return w;
  }
  if (typeof x !== "object" || x === null) return w;
  for (const r of ROOMS) if (typeof x.home?.lights?.[r] === "boolean") w.home.lights[r] = x.home.lights[r];
  for (const k of ["locked", "alarm"]) if (typeof x.home?.[k] === "boolean") w.home[k] = x.home[k];
  if (Number.isInteger(x.home?.heat) && x.home.heat >= HEAT.least && x.home.heat <= HEAT.most) w.home.heat = x.home.heat;
  for (const id of Object.keys(w.servers)) if (x.servers?.[id]?.state === "ok") w.servers[id] = { state: "ok" };
  if ([0, 1, 2].includes(x.level)) w.level = x.level;
  w.name = text(x.name, 30);
  if (Array.isArray(x.notes)) w.notes = x.notes.filter((n) => text(n?.text, 1)).slice(0, MOST_NOTES).map((n) => ({ text: text(n.text, 100), done: n.done === true }));
  if (Array.isArray(x.timers)) w.timers = x.timers.filter((n) => Number.isFinite(n?.end) && Number.isFinite(n?.seconds)).slice(0, MOST_TIMERS).map((n, i) => ({ id: i + 1, end: n.end, seconds: n.seconds, label: text(n.label, 100) }));
  w.next = w.timers.length + 1;
  return w;
}
