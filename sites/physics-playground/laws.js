// The law switches: which laws each scene has, their strength sliders, and pure functions that
// change them. A set of laws is { id: { on, value } }.
//
// when: "on"  the slider sets how strong the law is while it is on;
// when: "off" the slider sets what replaces the law while it is off.
const law = (id, slider = null) => Object.freeze({ id, slider: slider && Object.freeze(slider) });

export const SCENE_LAWS = Object.freeze({
  sandbox: Object.freeze([
    law("gravity", { min: -25, max: 25, step: 0.1, def: 9.8, when: "on" }), // m/s², positive is down
    law("friction", { min: 0, max: 2, step: 0.1, def: 1, when: "on" }), // times the normal friction
    law("air", { min: 0, max: 20, step: 0.5, def: 1, when: "on" }), // times the density of air
    law("inertia"),
    law("reaction"),
    law("energy", { min: 0.5, max: 1.5, step: 0.05, def: 1.25, when: "off" }), // speed after a bounce / before
    law("solid"),
  ]),
  orbit: Object.freeze([
    law("gravity", { min: 0.25, max: 3, step: 0.05, def: 1, when: "on" }), // times the Sun's pull
    law("inertia"),
    law("inverse", { min: 1, max: 3, step: 0.05, def: 2.2, when: "off" }), // the exponent n in 1/rⁿ
  ]),
  gas: Object.freeze([
    law("collisions"),
    law("second"),
    law("energy", { min: 0.9, max: 1.1, step: 0.01, def: 1.03, when: "off" }),
  ]),
  charges: Object.freeze([
    law("electric", { min: 0.25, max: 3, step: 0.05, def: 1, when: "on" }), // times the normal force
    law("opposites"),
  ]),
  light: Object.freeze([
    law("light", { min: 0.1, max: 10, step: 0.1, def: 1, when: "on" }), // times c
  ]),
});
export const SCENES = Object.freeze(Object.keys(SCENE_LAWS));
export const GRAVITY_PRESETS = Object.freeze({ earth: 9.8, moon: 1.6, mars: 3.7, jupiter: 23.1, zero: 0, up: -9.8 });

export const isScene = (scene) => typeof scene === "string" && Object.hasOwn(SCENE_LAWS, scene);
export const lawOf = (scene, id) => (isScene(scene) ? (SCENE_LAWS[scene].find((l) => l.id === id) ?? null) : null);

/** Every law on, with its normal strength. */
export function defaultLaws(scene) {
  return Object.fromEntries(SCENE_LAWS[scene].map((l) => [l.id, { on: true, value: l.slider ? l.slider.def : 1 }]));
}

/** A slider value kept inside its range and on its steps; null for anything that is not a number. */
export function clampValue(slider, value) {
  if (!slider || typeof value !== "number" || !Number.isFinite(value)) return null;
  const inside = Math.min(slider.max, Math.max(slider.min, value));
  return Number((Math.round(inside / slider.step) * slider.step).toFixed(2));
}

/** A new set of laws with one switch changed. Unknown laws change nothing. */
export function switchLaw(scene, laws, id, on) {
  if (!lawOf(scene, id)) return laws;
  return { ...laws, [id]: { ...laws[id], on: Boolean(on) } };
}

/** Moving a slider also puts the switch where the slider counts. */
export function setValue(scene, laws, id, value) {
  const def = lawOf(scene, id);
  const next = clampValue(def?.slider, value);
  if (next === null) return laws;
  return { ...laws, [id]: { on: def.slider.when === "on", value: next } };
}

/** The laws that are switched off, in the scene's order. */
export const offLaws = (scene, laws) => SCENE_LAWS[scene].filter((l) => !laws[l.id].on).map((l) => l.id);

/** The laws that are on but not at their normal strength. */
export const changedLaws = (scene, laws) => SCENE_LAWS[scene].filter((l) => laws[l.id].on && l.slider?.when === "on" && laws[l.id].value !== l.slider.def).map((l) => l.id);

export const isNormal = (scene, laws) => offLaws(scene, laws).length === 0 && changedLaws(scene, laws).length === 0;
