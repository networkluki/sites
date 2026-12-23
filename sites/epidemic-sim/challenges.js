// The challenges: each is solved when its test is true for what the simulator shows. Pure.
import { defaults, hasMeasures } from "./settings.js?v=337c859c29";
import { threshold } from "./seir.js?v=337c859c29";
import { infectedSoFar } from "./town.js?v=337c859c29";
import { basicR, effectiveR, expectedFinal, protectedShare } from "./world.js?v=337c859c29";

const share = (w) => infectedSoFar(w.town) / w.town.n;
const onlyVaccine = (s) => protectedShare(s) > 0 && !s.isolation && !s.masks && !s.school && !s.work && !s.shops;
const free = (w, s) => !hasMeasures(s) && w.measuresAt === null;

/** id, the settings its button opens, and the test ({ world, settings, reference, series }) → boolean. */
export const CHALLENGES = Object.freeze(
  [
    ["limit", {}, false, ({ settings: s }) => {
      const over = protectedShare(s) - threshold(basicR(s));
      return basicR(s) >= 1.5 && onlyVaccine(s) && over >= 0 && over <= 0.05;
    }],
    ["shield", {}, false, ({ world: w, settings: s }) => w.over && onlyVaccine(s) && basicR(s) >= 2.5 && share(w) <= 0.1],
    ["flat", {}, true, ({ world: w, reference: r }) => Boolean(r) && w.over && r.over && r.peak >= 0.1 * r.town.n && w.peak <= r.peak / 2 && share(w) >= 0.2],
    ["luck", { first: 1 }, false, ({ world: w, settings: s }) => w.over && free(w, s) && basicR(s) >= 1.5 && infectedSoFar(w.town) <= 10],
    ["range", { first: 1 }, false, ({ series }) => Boolean(series) && series.n === 50 && series.small >= 5 && series.bins.slice(4).reduce((a, b) => a + b, 0) >= 5],
    ["match", { setup: "mixed", people: 600, first: 10 }, false, ({ world: w, settings: s }) => w.over && w.town.setup === "mixed" && w.town.n === 600 && !w.marks.length && basicR(s) >= 1.5 && share(w) >= 0.3 && Math.abs(share(w) - expectedFinal(w.town, s)) <= 0.03],
    ["border", { setup: "two" }, false, ({ world: w, settings: s }) => {
      if (!w.over || w.town.towns !== 2 || s.travel < 1 || infectedSoFar(w.town) < 10) return false;
      return w.town.order.every((i) => w.town.town[i] === 0);
    }],
    ["late", {}, false, ({ world: w, settings: s }) => w.over && basicR(s) >= 2.5 && w.measuresAt !== null && w.measuresAt >= 0.05 && share(w) < 0.5],
    ["almost", {}, false, ({ world: w, settings: s }) => w.over && basicR(s) >= 12 && share(w) >= 0.9],
    ["turn", {}, false, ({ world: w, settings: s }) => free(w, s) && !w.over && basicR(s) >= 1.5 && share(w) >= threshold(basicR(s)) && effectiveR(w, s) < 1],
  ].map(([id, start, compare, test]) => Object.freeze({ id, start: Object.freeze({ ...defaults(), ...start }), compare, test })),
);
export const CHALLENGE_IDS = Object.freeze(CHALLENGES.map((c) => c.id));

/** The ids of the challenges that the current state solves. */
export const solvedBy = (state) => CHALLENGES.filter((c) => c.test(state)).map((c) => c.id);
