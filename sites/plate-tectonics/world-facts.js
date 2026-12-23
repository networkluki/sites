// Today's plates, volcano belts and well-known places: numbers and positions. The words are in
// places-text.js. Pure.
import { inRing } from "./geo.js?v=7074266cf0";
import { PLATES, POLES } from "./plates-data.js?v=7074266cf0";

export const PLATE_IDS = Object.freeze(Object.keys(PLATES));
/** Where the name of each plate is written: [longitude, latitude]. */
export const PLATE_AT = Object.freeze({ PA: [-150, 8], NA: [-95, 52], EU: [72, 54], AF: [8, 10], SO: [55, -18], AN: [60, -72], AU: [122, -32], IN: [79, 14], SA: [-52, -16], NZ: [-90, -20], PS: [134, 20], AR: [47, 24], CA: [-73, 15], CO: [-94, 9], SC: [-46, -57.5], JF: [-128, 46] });
/** Extra places for arrows that show the movement on the big plates. */
export const ARROWS = Object.freeze({ PA: [[-120, -45], [-170, 40], [170, -5], [-130, 20]], NA: [[-60, 38], [-110, 36], [-45, 70]], EU: [[15, 50], [105, 30], [100, 65]], AF: [[-10, -20], [20, -12], [15, 27]], AN: [[-60, -75], [150, -70]], AU: [[150, -20], [95, -20], [160, -40]], SA: [[-60, 0], [-65, -38], [-28, -25]], NZ: [[-82, -36]], IN: [[78, 24]], SO: [[42, -2]] });
const EARTH_AREA = 4 * Math.PI;
/** Mean speed in cm per year and share of the globe in per cent, from the table in plates-data.js. */
export const plateNumbers = (id) => ({ speed: POLES[id][3] / 10, share: (100 * POLES[id][4]) / EARTH_AREA, area: (POLES[id][4] * 6371 ** 2) / 1e6 });
const plateHere = (at) => PLATE_IDS.find((id) => PLATES[id].some((ring) => inRing(at, ring))) ?? null;
/** The plate at [lon, lat]. The hand-made outlines leave hair-thin gaps: there, the plate next to it. */
export function plateAt([lon, lat]) {
  for (const d of [0, 0.3, -0.3, 1, -1]) {
    const id = plateHere([lon, Math.max(-90, Math.min(90, lat + d))]);
    if (id) return id;
  }
  return null;
}

/** Volcano belts, as single marks: a schematic choice of well-known volcanic areas. */
export const VOLCANOES = Object.freeze([
  [-72, -39.5], [-71, -33.5], [-68, -22], [-72, -16], [-78.5, -1], [-75.5, 5], [-84, 10], [-86.5, 12.5], [-91, 14.5], [-98.6, 19], [-103.6, 19.5],
  [-122, 41.4], [-122.2, 46.2], [-153, 60], [-158, 56], [-165, 54.5], [-175, 52], [179, 51.5], [160.6, 56], [157, 51], [150, 46], [142.5, 43], [139.5, 37.5], [138.7, 35.4], [130.5, 32], [129.5, 28.5],
  [140.3, 30.5], [145.5, 18], [121, 14], [123.7, 13.3], [124.8, 1.3], [127.5, 1], [118, -8.3], [112.9, -8], [107.5, -7], [105.4, -6.1], [101.3, -1.7], [98.9, 2.6], [148, -5.5], [152, -4.3], [155, -6.5], [168, -16.3], [-175.4, -20.5], [175.6, -39.2], [-61.2, 14.8], [-62.2, 16.7],
  [-19, 64], [-17, 65], [-28.3, 38.5], [14.4, 40.8], [15, 37.7], [25.4, 36.4], [40.7, 13.6], [36, -2.8], [37.4, -3.1], [29.2, -1.5], [-155.5, 19.4], [-91, -0.7], [55.7, -21.2], [9.2, 4.2], [167.2, -77.5],
].map((p) => Object.freeze(p)));

/** kind: quake, volcano or place. m = magnitude. year is negative or missing for long processes. */
export const EVENTS = Object.freeze([
  { id: "valdivia", kind: "quake", at: [-73, -38.2], date: "1960-05-22", m: 9.5, type: "c", src: ["usgs20"] },
  { id: "alaska", kind: "quake", at: [-147.5, 61], date: "1964-03-28", m: 9.2, type: "c", src: ["usgs20"] },
  { id: "sumatra", kind: "quake", at: [95.98, 3.3], date: "2004-12-26", m: 9.1, type: "c", src: ["sumatra"] },
  { id: "tohoku", kind: "quake", at: [142.4, 38.3], date: "2011-03-11", m: 9.1, type: "c", src: ["tohoku"] },
  { id: "kamchatka", kind: "quake", at: [160.3, 52.5], date: "2025-07-29", m: 8.8, type: "c", src: ["kamchatka"] },
  { id: "sanfrancisco", kind: "quake", at: [-122.5, 37.7], date: "1906-04-18", m: 7.9, type: "t", src: ["sf1906"] },
  { id: "nepal", kind: "quake", at: [84.7, 28.2], date: "2015-04-25", m: 7.8, type: "c", src: ["nepal"] },
  { id: "turkey", kind: "quake", at: [37, 37.2], date: "2023-02-06", m: 7.8, type: "t", src: ["turkey"] },
  { id: "kiruna", kind: "quake", at: [20.2, 67.85], date: "2020-05-18", m: 4.2, type: null, src: ["kiruna", "kiruna2"] },
  { id: "koster", kind: "quake", at: [11, 58.9], date: "1904", m: 5.4, type: null, src: ["snsn"] },
  { id: "krakatau", kind: "volcano", at: [105.4, -6.1], date: "1883-08-27", type: "c", src: ["krakatau"] },
  { id: "vesuvius", kind: "volcano", at: [14.4, 40.8], date: "79", type: "c", src: ["vesuvius"] },
  { id: "pinatubo", kind: "volcano", at: [120.35, 15.1], date: "1991-06-15", type: "c", src: ["krakatau"] },
  { id: "sthelens", kind: "volcano", at: [-122.2, 46.2], date: "1980-05-18", m: 5.1, type: "c", src: ["sthelens"] },
  { id: "eyjafjalla", kind: "volcano", at: [-19.6, 63.6], date: "2010-04", type: "d", src: ["eyja"] },
  { id: "iceland", kind: "place", at: [-21.1, 64.3], type: "d", src: ["thingvellir", "morvel"] },
  { id: "hawaii", kind: "place", at: [-155.3, 19.4], type: null, src: ["hawaiiAges", "hawaiiChain"] },
  { id: "himalaya", kind: "place", at: [86.9, 28], type: "c", src: ["himalaya", "tibetCrust"] },
  { id: "mariana", kind: "place", at: [142.2, 11.35], type: "c", src: ["mariana"] },
  { id: "africanrift", kind: "place", at: [36.2, -1], type: "d", src: ["eastAfrica"] },
  { id: "sanandreas", kind: "place", at: [-119.8, 35.1], type: "t", src: ["sanAndreas", "morvel"] },
  { id: "highcoast", kind: "place", at: [18.5, 63.1], type: null, src: ["sguHighCoast", "smhiUplift"] },
].map((e) => Object.freeze({ ...e, src: Object.freeze(e.src) })));
export const EVENT_IDS = Object.freeze(EVENTS.map((e) => e.id));
