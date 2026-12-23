// Prose on the page never repeats an age. It holds marks such as {age:goe}, and this module fills
// them in from the data, so that two sections cannot disagree. tests/unit.spec.mjs checks both.
//   {age:id} the entry's age       {ago:id} the same with "ago"    {range:id} its limits
//   {unit:id} a unit's limits      {clock:id} time of day          {left:id} time left of the day
//   {pitch:id} distance from the goal line                         {gap:a,b} time between two entries
//   {name:id} a unit's name        {loss:id} species lost in an extinction
import { getEntry, getExtinction } from "./data/index.js?v=57f6e233dd";
import { getUnit } from "./data/units.js?v=57f6e233dd";
import { age, ago, ageRange, clock, duration, length, num } from "./format.js?v=57f6e233dd";
import { clockParts, metresLeft, secondOfDay, secondsLeft } from "./time.js?v=57f6e233dd";

export const EARTH_AGE = getEntry("earth").ma;
const MARKS = {
  age: (id, lang) => age(getEntry(id).ma, lang),
  ago: (id, lang) => ago(getEntry(id).ma, lang),
  range: (id, lang) => ageRange(getEntry(id).older, getEntry(id).younger, lang),
  unit: (id, lang) => ageRange(getUnit(id).from, getUnit(id).to, lang),
  name: (id, lang) => getUnit(id)[lang],
  clock: (id) => clock(clockParts(secondOfDay(getEntry(id).ma, EARTH_AGE))),
  left: (id, lang) => duration(secondsLeft(getEntry(id).ma, EARTH_AGE), lang),
  pitch: (id, lang) => length(metresLeft(getEntry(id).ma, EARTH_AGE), lang),
  gap: (ids, lang) => { const [a, b] = ids.split(",").map((id) => getEntry(id).ma); return age(Math.abs(a - b), lang); },
  loss: (id, lang) => { const x = getExtinction(id); return `${num(x.lossFrom, lang)}–${num(x.lossTo, lang)}`; },
};
export const MARK = /\{(\w+):([\w,-]+)\}/g;
export const expand = (text, lang) => text.replace(MARK, (whole, kind, id) => (Object.hasOwn(MARKS, kind) ? MARKS[kind](id, lang) : whole));
