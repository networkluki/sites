// The warning-signs game: a volcano wakes, and may or may not erupt. The instruments are noisy, so no
// reader and no computer can be sure. The probability is worked out exactly (Bayes) from the same model
// that made the readings, which is better than anyone can do with a real volcano. Pure functions, no DOM.
import { makeRandom } from "./prng.js?v=6739e8b288";

export const WEEKS = 10; // weeks in a case
const SOON = 4; // "within four weeks" in the probability
export const LEVELS = Object.freeze(["green", "yellow", "orange", "red"]);
const WARNED = 2; // from orange the people nearby are prepared to leave

// How each instrument answers: value = base · exp(gain · unrest + noise · sd). Invented sizes, in the
// order of magnitude of real ones; the direction is what observatories look for.
export const SIGNALS = Object.freeze({
  quakes: Object.freeze({ base: 4, gain: 4.4, sd: 0.95 }), // small earthquakes per day
  swelling: Object.freeze({ base: 1.2, gain: 3.8, sd: 0.85 }), // mm per week
  gas: Object.freeze({ base: 90, gain: 3.4, sd: 0.75 }), // tonnes of sulphur dioxide per day
  heat: Object.freeze({ base: 70, gain: 1.4, sd: 0.4 }), // °C in the hottest steam vent
});
export const SIGNAL_IDS = Object.freeze(Object.keys(SIGNALS));

// Everything that can be going on, with its probability before anything has been measured. Of the cases
// with real unrest 47 % end in an eruption, as in a worldwide count for 2000–2011 (Phillipson et al. 2013).
const QUIET = 0.3;
const ERUPTS = 0.47;
export const HYPOTHESES = Object.freeze(
  (() => {
    const list = [{ kind: "quiet", week: null, size: 0, prior: QUIET }];
    const eruptions = [];
    for (let week = 4; week <= WEEKS; week += 1) for (const [size, share] of [[1, 0.8], [0.35, 0.2]]) eruptions.push({ kind: "eruption", week, size, share });
    const fading = [];
    for (let week = 3; week <= 8; week += 1) for (const [size, share] of [[0.9, 0.45], [0.55, 0.55]]) fading.push({ kind: "fades", week, size, share });
    const add = (group, total) => {
      const sum = group.reduce((s, g) => s + g.share, 0);
      for (const { kind, week, size, share } of group) list.push({ kind, week, size, prior: (total * share) / sum });
    };
    add(eruptions, (1 - QUIET) * ERUPTS);
    add(fading, (1 - QUIET) * (1 - ERUPTS));
    return list.map((one) => Object.freeze(one));
  })(),
);

/** How restless the volcano is in a week (1 …), from 0 to 1. An eruption comes at the start of its week. */
export function unrest(one, week) {
  if (one.kind === "eruption") return week >= one.week ? one.size : one.size * Math.exp(-(one.week - 1 - week) / 2.2);
  if (one.kind === "fades") return one.size * Math.exp(-(((week - one.week) / 1.9) ** 2));
  return 0;
}

const gauss = (random) => Math.sqrt(-2 * Math.log(1 - random() * 0.999999)) * Math.cos(2 * Math.PI * random());

/** A new case from a seed: what is really going on, and the readings of every week until it ends. */
export function makeCase(seed) {
  const random = makeRandom(seed);
  let pick = random();
  const truth = HYPOTHESES.find((one) => (pick -= one.prior) < 0) ?? HYPOTHESES[0];
  const last = truth.kind === "eruption" ? truth.week - 1 : WEEKS;
  const readings = [];
  for (let week = 1; week <= last; week += 1) {
    const s = unrest(truth, week);
    readings.push(Object.freeze(Object.fromEntries(SIGNAL_IDS.map((id) => [id, SIGNALS[id].base * Math.exp(SIGNALS[id].gain * s + SIGNALS[id].sd * gauss(random))]))));
  }
  return Object.freeze({ seed, truth, readings: Object.freeze(readings) });
}

/** The probability of each hypothesis after the readings so far (none has erupted yet). */
export function posterior(readings) {
  const seen = readings.length;
  const logs = HYPOTHESES.map((one) => {
    if (one.kind === "eruption" && one.week <= seen) return -Infinity; // it would have erupted already
    let sum = Math.log(one.prior);
    readings.forEach((reading, i) => {
      for (const id of SIGNAL_IDS) {
        const { base, gain, sd } = SIGNALS[id];
        const z = (Math.log(reading[id] / base) - gain * unrest(one, i + 1)) / sd;
        sum -= (z * z) / 2;
      }
    });
    return sum;
  });
  const top = Math.max(...logs);
  const weights = logs.map((l) => Math.exp(l - top));
  const total = weights.reduce((s, w) => s + w, 0);
  return weights.map((w) => w / total);
}

/** Chance of an eruption in the coming week, within four weeks, and at any time in the case. */
export function forecast(readings) {
  const seen = readings.length;
  const p = posterior(readings);
  const sum = (test) => HYPOTHESES.reduce((s, one, i) => s + (one.kind === "eruption" && test(one.week) ? p[i] : 0), 0);
  return { next: sum((w) => w === seen + 1), soon: sum((w) => w <= seen + SOON), ever: sum(() => true) };
}

/**
 * How it went. levels[i] is the level set after week i + 1; it holds until the next one is set.
 * "warned" and "evacuated": raised before the eruption; "missed": not raised; "false": red for nothing.
 */
export function judge({ truth }, levels) {
  const red = levels.filter((level) => level === 3).length;
  const inForce = levels.at(-1) ?? 0;
  if (truth.kind === "eruption") {
    if (inForce === 3) return { result: "evacuated", red };
    return { result: inForce >= WARNED ? "warned" : "missed", red };
  }
  return { result: red ? "false" : "calm", red };
}
export const RESULTS = Object.freeze(["evacuated", "warned", "missed", "false", "calm"]);
