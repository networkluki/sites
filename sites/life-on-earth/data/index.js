// Puts the data files together and checks nothing: tests/unit.spec.mjs does the checking.
// Everything else on the page reads ages from here, so no date is written down twice.
import * as hadeanArchean from "./hadean-archean.js?v=f7e941184f";
import * as proterozoic from "./proterozoic.js?v=f7e941184f";
import * as paleozoic from "./paleozoic.js?v=f7e941184f";
import * as mesozoic from "./mesozoic.js?v=f7e941184f";
import * as cenozoic from "./cenozoic.js?v=f7e941184f";
import * as quaternary from "./quaternary.js?v=f7e941184f";
import { EXTINCTION_ROWS } from "./extinctions.js?v=f7e941184f";
import { DINO_ROWS } from "./dinosaurs.js?v=f7e941184f";
import { SCENE_ROWS, DAY_LENGTHS } from "./scenes.js?v=f7e941184f";
import { NODES, LEAF_ROWS } from "./tree.js?v=f7e941184f";
import { getUnit } from "./units.js?v=f7e941184f";

export const CATEGORIES = Object.freeze(["earth", "climate", "cells", "plants", "animals", "extinct", "humans", "sweden"]);
export const CERTAINTIES = Object.freeze(["established", "debated", "hypothesis"]);
export const ERA_FILES = Object.freeze({ hadeanArchean, proterozoic, paleozoic, mesozoic, cenozoic, quaternary });

const toEntry = ([id, ma, older, younger, limits, cat, certainty, importance, sources, sv, en]) => Object.freeze({
  id, ma: ma ?? (older + younger) / 2, middle: ma === null, older, younger, limits, cat, certainty, importance, sources,
  sv: { title: sv[0], text: sv[1] }, en: { title: en[0], text: en[1] },
});

/** All timeline entries, oldest first. */
export const ENTRIES = Object.freeze(Object.values(ERA_FILES).flatMap((file) => file.ROWS).map(toEntry).sort((a, b) => b.ma - a.ma || (a.id < b.id ? -1 : 1)));
const BY_ID = new Map(ENTRIES.map((entry) => [entry.id, entry]));
export const getEntry = (id) => BY_ID.get(id) ?? null;

export const EXTINCTIONS = Object.freeze(EXTINCTION_ROWS.map(([id, lossFrom, lossTo, cause, sources, sv, en]) => Object.freeze({
  id, lossFrom, lossTo, cause, sources, entry: getEntry(id), sv: { cause: sv[0], note: sv[1] }, en: { cause: en[0], note: en[1] },
})));
export const getExtinction = (id) => EXTINCTIONS.find((x) => x.id === id) ?? null;

const timeOf = (time) => {
  if (Array.isArray(time)) return { from: time[0], to: time[1] };
  if (time.startsWith("@")) return { from: getEntry(time.slice(1)).older, to: getEntry(time.slice(1)).younger };
  return { from: getUnit(time).from, to: getUnit(time).to };
};

export const DINOSAURS = Object.freeze(DINO_ROWS.map(([id, name, time, length, mass, shape, diet, feathers, sources, sv, en]) => Object.freeze({
  id, name, ...timeOf(time), length, mass, shape, diet, feathers, sources, sv: { place: sv[0], note: sv[1] }, en: { place: en[0], note: en[1] },
})));
export const getDinosaur = (id) => DINOSAURS.find((d) => d.id === id) ?? null;

const startOf = (start) => (start.startsWith("@") ? getEntry(start.slice(1)).older : getUnit(start).from);
export const SCENES = Object.freeze(SCENE_ROWS.map((row, i) => Object.freeze({
  ...row, from: startOf(row.start), to: SCENE_ROWS[i + 1] ? startOf(SCENE_ROWS[i + 1].start) : 0, at: getEntry(row.at.slice(1)).ma,
})));
/** The scene for a time. A boundary belongs to the younger scene. */
export const sceneAt = (ma) => SCENES.find((s) => ma <= s.from && ma > s.to) ?? SCENES[ma > SCENES[0].from ? 0 : SCENES.length - 1];

/** Hours in a day at a time, or null when it is older than the measurements reach. */
export function dayLength(ma) {
  const last = DAY_LENGTHS[DAY_LENGTHS.length - 1];
  if (!(ma >= 0) || ma > last[0]) return null;
  const i = Math.max(1, DAY_LENGTHS.findIndex(([at]) => ma <= at));
  const [a, hoursA] = DAY_LENGTHS[i - 1];
  const [b, hoursB] = DAY_LENGTHS[i];
  return hoursA + ((hoursB - hoursA) * (ma - a)) / (b - a);
}

export const TREE_NODES = Object.freeze(NODES.map((node) => {
  const entry = node.entry ? getEntry(node.entry) : null;
  const age = entry ?? node;
  const middle = entry ? entry.middle : node.ma === null;
  return Object.freeze({ ...node, older: age.older, younger: age.younger, ma: age.ma ?? (age.older + age.younger) / 2, middle, certainty: age.certainty, sources: age.sources });
}));
export const LEAVES = Object.freeze(LEAF_ROWS.map(([id, parent, shape, latin, sv, en]) => Object.freeze({ id, parent, shape, latin, sv, en })));
