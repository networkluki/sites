// What is saved between visits, and a check that saved things still make sense.
import { HEAT, newWorld, ROOMS, STATES } from "./house.js?v=ec0497fc50";
import { MOST_FACTS, MOST_JOBS, MOST_NOTES, MOST_ROUTINES, MOST_TIMERS, STYLES } from "./skills.js?v=ec0497fc50";

const KEPT = ["home", "servers", "timers", "notes", "facts", "routines", "jobs", "name", "level", "style", "next"];
const text = (x, most) => (typeof x === "string" ? x.slice(0, most) : "");
const list = (x, good, most) => (Array.isArray(x) ? x.filter((n) => typeof n === "object" && n !== null && good(n)).slice(0, most) : []);
/** The part that is saved. The log and questions that wait for a yes are never saved. */
export const pack = (w) => JSON.stringify(Object.fromEntries(KEPT.map((k) => [k, w[k]])));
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
  for (const r of ROOMS) {
    if (typeof x.home?.lights?.[r] === "boolean") w.home.lights[r] = x.home.lights[r];
    const dim = x.home?.dim?.[r];
    if (Number.isInteger(dim) && dim >= 1 && dim <= 100) w.home.dim[r] = dim;
  }
  for (const k of ["locked", "alarm"]) if (typeof x.home?.[k] === "boolean") w.home[k] = x.home[k];
  if (Number.isInteger(x.home?.heat) && x.home.heat >= HEAT.least && x.home.heat <= HEAT.most) w.home.heat = x.home.heat;
  for (const [id, states] of Object.entries(STATES)) if (states.includes(x.servers?.[id]?.state)) w.servers[id].state = x.servers[id].state;
  if ([0, 1, 2].includes(x.level)) w.level = x.level;
  if (STYLES.includes(x.style)) w.style = x.style;
  w.name = text(x.name, 30);
  const said = (n) => ["sv", "en"].includes(n.lang) && text(n.text, 1);
  w.notes = list(x.notes, (n) => text(n.text, 1), MOST_NOTES).map((n) => ({ text: text(n.text, 100), done: n.done === true }));
  w.facts = list(x.facts, (n) => text(n.key, 1) && text(n.value, 1), MOST_FACTS).map((n) => ({ key: text(n.key, 40), value: text(n.value, 100) }));
  w.routines = list(x.routines, (n) => text(n.say, 1) && said(n), MOST_ROUTINES).map((n) => ({ say: text(n.say, 60), text: text(n.text, 200), lang: n.lang }));
  let id = 0;
  const numbered = (n) => ({ id: (id += 1), ...n });
  w.timers = list(x.timers, (n) => Number.isFinite(n.end) && Number.isFinite(n.seconds), MOST_TIMERS).map((n) => numbered({ end: n.end, seconds: n.seconds, label: text(n.label, 100) }));
  w.jobs = list(x.jobs, (n) => Number.isFinite(n.at) && said(n), MOST_JOBS).map((n) => numbered({ at: n.at, text: text(n.text, 200), lang: n.lang })).sort((a, b) => a.at - b.at);
  w.next = id + 1;
  return w;
}
