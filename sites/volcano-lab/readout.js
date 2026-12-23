// The figures of an eruption as text. Pure: no DOM, and nothing is worked out here that is not in
// eruption.js, except how much of it has happened so far.
import { vei } from "./eruption.js?v=6739e8b288";
import { distance, distances, duration, fill, fixed, sig, span, volume } from "./format.js?v=6739e8b288";
import { usualTemperature } from "./magma.js?v=6739e8b288";

export const OUTPUTS = Object.freeze(["plume", "vei", "sofar", "exit", "fountain", "lava", "flow", "rise", "viscosity", "degassed", "holds", "burst", "rock", "usual"]);
const NB = "\u00a0";

const speedText = (v, lang) => (v < 0.001 ? `${sig(v * 1000, lang, 2)}${NB}mm/s` : `${sig(v, lang, 2)}${NB}m/s`);
const stickiness = (log, error, lang) => `${sig(10 ** (log - error), lang, 1)} – ${sig(10 ** (log + error), lang, 1)}${NB}Pa·s`;
const kmSpan = ({ low, high }, lang) => (high < 1 ? distances(low * 1000, high * 1000, lang) : span(sig(low, lang, 2), sig(high, lang, 2), "km"));

/** The value of a control as text, for example "4.6 %". */
export function controlText(id, value, lang, t) {
  switch (id) {
    case "silica":
      return `${fixed(value, lang, 1)}${NB}%`;
    case "gas":
      return `${fixed(value, lang, 2)}${NB}%`;
    case "temperature":
      return `${fixed(value, lang, 0)}${NB}°C`;
    case "vent":
      return `${sig(value, lang, 3)}${NB}m`;
    case "fissure":
      return value === 0 ? t.noFissure : distance(value, lang);
    case "supply":
      return `${sig(value, lang, 3)}${NB}m³/s`;
    case "water":
      return value === 0 ? t.noWater : fill(t.perKg, { n: fixed(value, lang, 2) });
    case "wind":
      return `${fixed(value, lang, 0)}${NB}m/s`;
    default:
      return duration(value * 3600, lang);
  }
}

/** [key, text] for every reading. sofar: share of the eruption that has passed. */
export function readings(e, sofar, lang, t) {
  const { none } = t;
  const { low, high } = usualTemperature(e.input.silica);
  const { temperature } = e.input;
  const range = span(fixed(low, lang, 0), fixed(high, lang, 0), "°C");
  const lava = e.lava && e.lava.mid >= 1 ? distances(e.lava.low * Math.sqrt(sofar), e.lava.high * Math.sqrt(sofar), lang) : none;
  const texts = {
    rock: `${t.rocks[e.rock]}, ${fixed(e.input.silica, lang, 1)}${NB}% SiO₂`,
    usual: temperature < low || temperature > high ? fill(t.unusual, { range, now: fixed(temperature, lang, 0) }) : range,
    viscosity: stickiness(e.viscosity.deep, e.viscosity.error, lang),
    degassed: stickiness(e.viscosity.degassed, e.viscosity.error, lang),
    holds: `${fixed(e.holds, lang, 1)}${NB}%`,
    rise: speedText(e.rise, lang),
    flow: `${sig(e.flow, lang, 2)}${NB}m³/s`,
    exit: e.speed.mid > 0 ? span(sig(e.speed.low, lang, 2), sig(e.speed.mid, lang, 2), "m/s") : none,
    fountain: e.fountain && e.fountain.high >= 1 ? distances(e.fountain.low, e.fountain.high, lang) : none,
    plume: e.plume.mid > 0 ? kmSpan(e.plume, lang) : none,
    burst: e.burst ? `${volume(e.burst.volume, lang)}, ${fill(t.every, { time: duration(e.burst.every, lang) })}` : none,
    lava: sofar > 0 ? lava : none,
    sofar: e.tephraVolume * sofar >= 1 ? volume(e.tephraVolume * sofar, lang) : none,
    vei: String(vei(e.tephraVolume * sofar)),
  };
  return OUTPUTS.map((key) => [key, texts[key]]);
}

/** The name of the style and the reason for it, in sentences with this eruption's own numbers. */
export function explain(e, lang, t) {
  const { name, why } = t.styles[e.style];
  const flow = (v) => `${sig(v, lang, 2)}${NB}m³/s`;
  const values = {
    gas: `${fixed(e.freeGas, lang, 2)}${NB}%`,
    rise: speedText(e.rise, lang),
    bubble: speedText(e.bubbleSpeed, lang),
    crack: distance(e.input.fissure, lang),
    foam: distance(e.foamDepth, lang),
    water: `${fixed(e.input.water, lang, 2)}${NB}kg`,
    limit: `${fixed(e.contact.most, lang, 2)}${NB}kg`,
  };
  const parts = [fill(why, values), t.collapseWhy[e.collapse === "partial" && e.style === "vulcanian" ? "none" : e.collapse]];
  if (e.limited) parts.push(fill(t.limited, { flow: flow(e.flow), supply: flow(e.input.supply) }));
  return { name, why: parts.filter(Boolean).join(" ") };
}

export const elapsed = (e, sofar, lang, t) => fill(t.elapsed, { now: duration(e.input.hours * 3600 * sofar, lang), all: duration(e.input.hours * 3600, lang) });

/** One sentence for screen readers. */
export function summary(e, sofar, lang, t) {
  const text = Object.fromEntries(readings(e, sofar, lang, t));
  return fill(t.summary, { style: t.styles[e.style].name, plume: text.plume, lava: text.lava, elapsed: elapsed(e, sofar, lang, t) });
}
