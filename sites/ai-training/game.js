// The rules of the game about the singularity. All numbers are made up to make the choices interesting.
import { dice } from "./dice.js?v=9c951987c2";

export const TURNS = 24;
export const SELF = 50; // from here the AI can improve itself
export const GOAL = 100; // the singularity
export const SAFE = 60; // the control that is needed when it comes
const { floor, max, min, round, sqrt } = Math;

export const COST = Object.freeze({ compute: 4, data: 3, train: 3, safe: 2, sell: 0 });
/** Events with two answers each. Every answer changes some numbers. */
export const EVENTS = Object.freeze({
  rival: [{ ability: 6, control: -10 }, { money: -2 }],
  leak: [{ data: 2, control: -8 }, { data: -1, control: 3 }],
  power: [{ money: -3 }, { compute: -1 }],
  report: [{ control: 10, money: -2 }, { control: -8 }],
  offer: [{ money: 9, control: -9 }, { control: 4 }],
  award: [{ money: 5 }, { control: 7 }],
});
const WHEN = [4, 8, 12, 16, 20];

export function newGame(seed = 1) {
  const random = dice(seed * 977);
  const deck = Object.keys(EVENTS).map((id) => [random(), id]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  return { seed, deck, turn: 0, money: 9, compute: 2, data: 2, ability: 5, control: 40, self: false, event: null, last: "start", ending: null, log: [[0, 5, 40]] };
}
export const canDo = (s, id) => !s.ending && !s.event && s.money >= COST[id];
export const gain = (s) => 3 * sqrt(s.compute * s.data);
export const income = (s) => 1 + floor(s.ability / 20);
const tidy = (s) => {
  s.control = max(0, min(100, s.control));
  s.ability = max(0, min(GOAL, s.ability));
  s.compute = max(1, s.compute);
  s.data = max(1, s.data);
  s.money = max(0, s.money);
};
/** Does one thing, which takes half a year. Returns false if it was not possible. */
export function act(s, id) {
  if (!canDo(s, id)) return false;
  s.money -= COST[id];
  if (id === "compute") s.compute += 1;
  if (id === "data") s.data += 1;
  if (id === "train") {
    const more = gain(s);
    s.ability += more;
    s.control -= more * 0.55;
  }
  if (id === "safe") s.control += 4 + (100 - s.control) * 0.14;
  if (id === "sell") s.money += 3 + floor(s.ability / 12);
  s.last = id;
  s.money += income(s);
  if (s.self && s.ability >= SELF) {
    s.ability *= 1.12;
    s.control -= 7;
  }
  s.turn += 1;
  tidy(s);
  finish(s);
  if (!s.ending && WHEN.includes(s.turn)) s.event = s.deck[WHEN.indexOf(s.turn)];
  return true;
}
export function answer(s, i) {
  if (!s.event || s.ending) return false;
  for (const [key, change] of Object.entries(EVENTS[s.event][i])) s[key] += change;
  s.last = `${s.event}${i}`;
  s.event = null;
  tidy(s);
  finish(s);
  return true;
}
function finish(s) {
  s.log.push([s.turn, round(s.ability), round(s.control)]);
  if (s.ability >= GOAL) s.ending = s.control >= SAFE ? "good" : "bad";
  else if (s.self && s.ability >= SELF && s.control <= 0) s.ending = "lost";
  else if (s.turn >= TURNS) s.ending = "plateau";
}
export const canLetGo = (s) => !s.ending && s.ability >= SELF;
