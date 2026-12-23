// The crowd: some hundred people with homes, schools, workplaces and shops. Every hour each
// infectious person meets a random number of the people who are in the same place, and each meeting
// carries a small risk. Pure and repeatable: no DOM, no clock, chance only through prng.js.
import { HOURS, START_HOUR } from "./clock.js?v=337c859c29";
import { chance, poisson } from "./prng.js?v=337c859c29";
import { ISOLATED_CONTACTS } from "./seir.js?v=337c859c29";

export const S = 0; // susceptible
export const E = 1; // exposed: infected, not yet infectious
export const I = 2; // infectious
export const R = 3; // recovered and immune
export const D = 4; // dead
export const CHILD = 0;
export const WORKER = 1;
export const OTHER = 2; // retired, on leave, works at home …

/** How tightly people meet in each kind of place, relative to a waking hour at home. */
export const WEIGHT = Object.freeze({ home: 1, school: 2, work: 1.5, shop: 3, square: 1 });
export const SHOP_CHANCE = 0.4; // the chance that a grown-up goes to a shop on a given day
const AWAKE_FROM = 7;
const AWAKE_TO = 23;
const HOME_SIZES = [0.2, 0.5, 0.68, 0.9, 1]; // cumulative shares of homes with 1–5 people
// Keys for chance(): which use a number is for.
const KEY = Object.freeze({ home: 1, role: 2, vaccine: 3, effect: 4, isolate: 5, first: 6, shop: 7, shopHour: 8, travel: 9, which: 10, move: 11, dies: 12, meetings: 13, meet: 20 });

const has = (name) => (s) => (s[name] ? 0 : 1);
const open = { school: has("school"), work: has("work"), shops: has("shops") };

/** Builds the town(s): places, people and who falls ill first. */
export function makeTown(settings) {
  const { people: n, seed } = settings;
  const mixed = settings.setup === "mixed";
  const towns = settings.setup === "two" ? 2 : 1;
  const places = []; // { kind, town, members }
  const add = (kind, town) => places.push({ kind, town, members: 0 }) - 1;
  const w = {
    setup: settings.setup, seed, n, towns, places, hour: 0,
    town: new Uint8Array(n), role: new Uint8Array(n), home: new Int16Array(n), day: new Int16Array(n),
    state: new Uint8Array(n), place: new Int16Array(n), caused: new Uint16Array(n), order: [], // order: who was infected, in turn
    luckVaccine: new Float64Array(n), luckEffect: new Float64Array(n), luckIsolate: new Float64Array(n),
    dayNumber: -1, shopLuck: new Float64Array(n), shopHour: new Uint8Array(n), shopWhich: new Float64Array(n), travelLuck: new Float64Array(n),
    schools: [], works: [], shops: [], count: null, start: null, seats: null, meetings: 0,
  };
  let i = 0;
  for (let t = 0; t < towns; t += 1) {
    const end = t === towns - 1 ? n : Math.round(n / towns);
    const from = i;
    let h = 0;
    while (i < end) {
      const u = chance(seed, h, t, KEY.home);
      const size = Math.min(end - i, HOME_SIZES.findIndex((c) => u < c) + 1);
      const home = mixed ? 0 : add("home", t);
      for (let k = 0; k < size; k += 1, i += 1) {
        w.town[i] = t;
        w.home[i] = home;
        const v = chance(seed, i, 0, KEY.role);
        w.role[i] = k >= 2 ? (v < 0.85 ? CHILD : WORKER) : v < 0.75 ? WORKER : OTHER;
      }
      h += 1;
    }
    if (mixed) add("square", t);
    else {
      w.schools.push(add("school", t));
      const workers = w.role.subarray(from, end).reduce((sum, r) => sum + (r === WORKER ? 1 : 0), 0);
      const count = Math.max(2, Math.min(8, Math.round(workers / 28)));
      w.works.push(Array.from({ length: count }, () => add("work", t)));
      w.shops.push(Array.from({ length: Math.max(1, Math.round((end - from) / 150)) }, () => add("shop", t)));
    }
  }
  const workerTurn = [0, 0];
  for (i = 0; i < n; i += 1) {
    w.luckVaccine[i] = chance(seed, i, 0, KEY.vaccine);
    w.luckEffect[i] = chance(seed, i, 0, KEY.effect);
    w.luckIsolate[i] = chance(seed, i, 0, KEY.isolate);
    w.day[i] = mixed || w.role[i] === OTHER ? -1 : w.role[i] === CHILD ? 0 : workerTurn[w.town[i]]++ % w.works[w.town[i]].length;
    if (!mixed) {
      places[w.home[i]].members += 1;
      if (w.role[i] === CHILD) places[w.schools[w.town[i]]].members += 1;
      if (w.role[i] === WORKER) places[w.works[w.town[i]][w.day[i]]].members += 1;
    }
  }
  // The outbreak starts in the first town.
  const candidates = Array.from({ length: n }, (_, k) => k).filter((k) => w.town[k] === 0);
  candidates.sort((a, b) => chance(seed, a, 0, KEY.first) - chance(seed, b, 0, KEY.first));
  for (const k of candidates.slice(0, settings.first)) {
    w.state[k] = I;
    w.order.push(k);
  }
  w.count = new Int32Array(places.length + 1);
  w.start = new Int32Array(places.length + 2);
  w.seats = new Int32Array(n);
  w.meanWeight = meanWeight(w, { school: false, work: false, shops: false });
  settle(w, settings);
  return w;
}

/** Is person i protected by the vaccine, if they have never been infected? */
export const isProtected = (w, i, s) => w.luckVaccine[i] < s.coverage / 100 && w.luckEffect[i] < s.efficacy / 100;
export const isVaccinated = (w, i, s) => w.luckVaccine[i] < s.coverage / 100;
export const isIsolated = (w, i, s) => w.state[i] === I && w.luckIsolate[i] < s.isolation / 100;

/** The hours of a day weighted by how tightly people meet, on average over everyone. */
function meanWeight(w, s) {
  let sum = 0;
  for (let i = 0; i < w.n; i += 1) {
    const out = w.role[i] === CHILD ? 7 : w.role[i] === WORKER ? 9 : 0;
    const where = w.role[i] === CHILD ? open.school(s) * WEIGHT.school : open.work(s) * WEIGHT.work;
    const awake = AWAKE_TO - AWAKE_FROM;
    sum += where ? out * where + (awake - out) * WEIGHT.home : awake * WEIGHT.home;
    if (w.role[i] !== CHILD && open.shops(s)) sum += SHOP_CHANCE * (WEIGHT.shop - WEIGHT.home);
  }
  return sum / w.n;
}
/** The share of all contacts that is left when some places are closed (1 when all are open). */
export const openShare = (w, s) => meanWeight(w, s) / w.meanWeight;

/** The hour of the day, 0–23, and the number of the day. */
export const clockHour = (w) => (w.hour + START_HOUR) % HOURS;
const dayOf = (w) => Math.floor((w.hour + START_HOUR) / HOURS);

/** Where person i is at an hour of the day. The dead have no place (−1). */
export function whereIs(w, i, s, hour) {
  if (w.state[i] === D) return -1;
  if (w.setup === "mixed") return 0;
  if (isIsolated(w, i, s)) return w.home[i];
  const town = w.travelLuck[i] < s.travel / 100 && w.towns === 2 ? 1 - w.town[i] : w.town[i];
  const role = w.role[i];
  if (role === CHILD) return !s.school && hour >= 8 && hour < 15 ? w.schools[town] : w.home[i];
  if (role === WORKER && !s.work && hour >= 8 && hour < 17) return w.works[town][w.day[i] % w.works[town].length];
  if (!s.shops && w.shopLuck[i] < SHOP_CHANCE && hour === w.shopHour[i]) return w.shops[town][Math.floor(w.shopWhich[i] * w.shops[town].length)];
  return w.home[i];
}

/** Puts everyone where they are this hour, and lists who is in each place. */
export function settle(w, s, hour = clockHour(w)) {
  const today = dayOf(w);
  if (today !== w.dayNumber) {
    w.dayNumber = today;
    for (let i = 0; i < w.n; i += 1) {
      w.shopLuck[i] = chance(w.seed, today, i, KEY.shop);
      w.shopWhich[i] = chance(w.seed, today, i, KEY.which);
      w.travelLuck[i] = chance(w.seed, today, i, KEY.travel);
      const u = chance(w.seed, today, i, KEY.shopHour);
      w.shopHour[i] = w.role[i] === WORKER ? 17 + Math.floor(u * 2) : 10 + Math.floor(u * 6);
    }
  }
  w.count.fill(0);
  for (let i = 0; i < w.n; i += 1) {
    const p = whereIs(w, i, s, hour);
    w.place[i] = p;
    if (p >= 0) w.count[p] += 1;
  }
  w.start[0] = 0;
  for (let p = 0; p < w.places.length; p += 1) w.start[p + 1] = w.start[p] + w.count[p];
  const next = w.start.slice();
  for (let i = 0; i < w.n; i += 1) if (w.place[i] >= 0) w.seats[next[w.place[i]]++] = i;
}

/** Lets one hour pass: meetings first, then the course of the illness, then people move on. */
export function hourPasses(w, s) {
  const { state, seed, hour } = w;
  const now = clockHour(w);
  const awake = now >= AWAKE_FROM && now < AWAKE_TO;
  const mixed = w.setup === "mixed";
  const fresh = [];
  const perWeight = s.contacts / w.meanWeight; // contacts an hour in a place of weight 1
  const evenly = mixed ? (s.contacts * openShare(w, s)) / HOURS : 0;
  if (mixed || awake) {
    for (let i = 0; i < w.n; i += 1) {
      if (state[i] !== I) continue;
      const p = w.place[i];
      const others = w.count[p] - 1;
      if (others < 1) continue;
      const { kind } = w.places[p];
      const rate = (mixed ? evenly : perWeight * WEIGHT[kind]) * (isIsolated(w, i, s) ? ISOLATED_CONTACTS : 1);
      const met = poisson(rate, chance(seed, hour, i, KEY.meetings));
      const risk = (s.chance / 100) * (kind === "home" ? 1 : 1 - s.masks / 100);
      w.meetings += met;
      for (let k = 0; k < met; k += 1) {
        const pick = Math.floor(chance(seed, hour, i, KEY.meet + 2 * k) * others);
        let j = w.seats[w.start[p] + pick];
        if (j >= i) j = w.seats[w.start[p] + pick + 1]; // everybody but oneself; the list is sorted
        if (state[j] === S && !isProtected(w, j, s) && chance(seed, hour, i, KEY.meet + 2 * k + 1) < risk) {
          state[j] = E;
          fresh.push(j);
          w.caused[i] += 1;
        }
      }
    }
  }
  const ripens = 1 - Math.exp(-1 / (HOURS * s.incubation));
  const ends = 1 - Math.exp(-1 / (HOURS * s.infectious));
  for (const j of fresh) state[j] = 255; // infected this very hour: nothing more happens to them yet
  for (let i = 0; i < w.n; i += 1) {
    if (state[i] !== E && state[i] !== I) continue;
    const u = chance(seed, hour, i, KEY.move);
    if (state[i] === E) {
      if (u < ripens) state[i] = I;
    } else if (u < ends) state[i] = s.deaths && chance(seed, hour, i, KEY.dies) < s.fatality / 100 ? D : R;
  }
  for (const j of fresh) {
    state[j] = E;
    w.order.push(j);
  }
  w.hour += 1;
  settle(w, s);
}

/** How many there are in each state, in all or in one town: { s, e, i, r, d, v } (v: protected by vaccine). */
export function tally(w, s, town = null) {
  const c = { s: 0, e: 0, i: 0, r: 0, d: 0, v: 0 };
  for (let i = 0; i < w.n; i += 1) {
    if (town !== null && w.town[i] !== town) continue;
    if (w.state[i] === S) c[isProtected(w, i, s) ? "v" : "s"] += 1;
    else c[["", "e", "i", "r", "d"][w.state[i]]] += 1;
  }
  return c;
}
export const infectedSoFar = (w) => w.order.length;
export const isOver = (w) => !w.state.some((v) => v === E || v === I);

/** How many the first 20 infected have infected on average, when all of them are done; else null. */
export function earlyR(w, count = 20) {
  if (w.order.length < count) return null;
  const first = w.order.slice(0, count);
  if (first.some((i) => w.state[i] === E || w.state[i] === I)) return null;
  return first.reduce((sum, i) => sum + w.caused[i], 0) / count;
}
