// The line-up on the stage: which animals and things stand there, how large they are and where. Pure.
import { ANIMAL_IDS, CHANGED, getAnimal, sizeAt } from "./animals.js?v=f4486934cb";
import { drawing } from "./plans.js?v=f4486934cb";
import { HUMAN, PROP_IDS, PROP_SIZE, propDrawing } from "./props.js?v=f4486934cb";

export const MAX_ITEMS = 10;
export const SHARES = Object.freeze({ low: 0, middle: 0.5, high: 1 });
export const SHARE_IDS = Object.freeze(Object.keys(SHARES));
export const MOVE_LIMIT = 200; // metres
export const ITEM_IDS = Object.freeze([...PROP_IDS, ...ANIMAL_IDS]);

export const makeItem = (id, more = {}) => ({ id, move: 0, turned: false, old: false, ...more });
export const LINEUPS = Object.freeze({
  famous: ["human", "velociraptor", "stegosaurus", "triceratops", "tyrannosaurus"],
  giants: ["human", "bus", "giraffatitan", "diplodocus", "argentinosaurus"],
  hunters: ["human", "allosaurus", "carnotaurus", "giganotosaurus", "spinosaurus", "tyrannosaurus"],
  small: ["chicken", "microraptor", "compsognathus", "archaeopteryx", "eoraptor", "velociraptor"],
  raptors: ["human", "velociraptor", "deinonychus", "utahraptor"],
  armoured: ["human", "car", "stegosaurus", "kentrosaurus", "ankylosaurus", "borealopelta"],
  horns: ["human", "psittacosaurus", "protoceratops", "styracosaurus", "triceratops"],
  outsiders: ["human", "dimetrodon", "ichthyosaurus", "pteranodon", "mosasaurus", "quetzalcoatlus"],
});
export const LINEUP_IDS = Object.freeze(Object.keys(LINEUPS));
export const startState = () => ({ items: LINEUPS.famous.map((id) => makeItem(id)), size: "middle", human: HUMAN.start, feathers: true });
export const lineupState = (id, state = startState()) => ({ ...state, items: LINEUPS[id].map((x) => makeItem(x)) });

/** A clean copy with only known and possible values. */
export function cleanState(value) {
  const start = startState();
  const seen = new Set();
  const items = [];
  for (const item of Array.isArray(value?.items) ? value.items : start.items) {
    if (!item || !ITEM_IDS.includes(item.id) || seen.has(item.id) || items.length >= MAX_ITEMS) continue;
    seen.add(item.id);
    const move = Number.isFinite(item.move) ? Math.round(Math.min(MOVE_LIMIT, Math.max(-MOVE_LIMIT, item.move)) * 100) / 100 : 0;
    items.push({ id: item.id, move: move || 0, turned: item.turned === true, old: item.old === true && CHANGED.includes(item.id) });
  }
  return {
    items,
    size: SHARE_IDS.includes(value?.size) ? value.size : start.size,
    human: Number.isInteger(value?.human) && value.human >= HUMAN.min && value.human <= HUMAN.max ? value.human : start.human,
    feathers: typeof value?.feathers === "boolean" ? value.feathers : start.feathers,
  };
}

/** One item in metres: { id, drawing, measure, length, width, height, extra }: what it is drawn as, how large. */
export function sized(item, state) {
  const animal = getAnimal(item.id);
  const shape = animal ? drawing(item.id, item.old) : propDrawing(item.id);
  const measure = animal ? sizeAt(animal, SHARES[state.size]) : item.id === "human" ? state.human / 100 : PROP_SIZE[item.id].length;
  const { box, outer } = shape;
  return {
    ...item, shape, measure, k: measure, width: (box.right - box.left) * measure, height: box.top * measure,
    outer: { left: outer.left * measure, right: outer.right * measure, top: outer.top * measure },
  };
}

/** Everything placed on the ground: items with x (left edge, metres), and the limits of the scene. */
export function layout(state) {
  const list = state.items.map((item) => sized(item, state));
  if (!list.length) return { list, left: 0, right: 4, top: 2 };
  const span = list.reduce((sum, i) => sum + i.width, 0);
  const gap = Math.max(0.05, span * 0.025);
  let x = 0;
  for (const item of list) {
    item.x = x + item.move;
    x += item.width + gap;
  }
  return {
    list,
    left: Math.min(...list.map((i) => i.x + Math.min(0, i.turned ? i.width - i.outer.right : i.outer.left))),
    right: Math.max(...list.map((i) => i.x + Math.max(i.width, i.turned ? i.width - i.outer.left : i.outer.right))),
    top: Math.max(...list.map((i) => Math.max(i.height, state.feathers ? i.outer.top : 0))),
  };
}

export const has = (state, id) => state.items.some((i) => i.id === id);
/** Adds an item last; returns the same state when it is there already or there is no room. */
export function add(state, id) {
  if (!ITEM_IDS.includes(id) || has(state, id) || state.items.length >= MAX_ITEMS) return state;
  return { ...state, items: [...state.items, makeItem(id)] };
}
export const remove = (state, id) => ({ ...state, items: state.items.filter((i) => i.id !== id) });
export const change = (state, id, more) => cleanState({ ...state, items: state.items.map((i) => (i.id === id ? { ...i, ...more } : i)) });
