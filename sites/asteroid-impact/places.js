// Preset places and Swedish impact structures. Pure data.
//
// City coordinates: Natural Earth 1:10m Populated Places (public domain), rounded to 0.01°.
// Sea and ocean points are chosen in open water; their default depths are the published means
// named in `depthNote` (the visitor can change them).
// Impact structures: diameters and coordinates as listed from the Earth Impact Database (via the
// Wikipedia list of Swedish impact structures); ages from Schmieder & Kring (2020) where they give
// one, Dellen from Mark et al. (2014). Coordinates rounded to 0.01°.

/** Swedish cities, also used for the "effects in Swedish cities" table. */
export const CITIES = Object.freeze([
  { id: "stockholm", name: "Stockholm", lat: 59.35, lon: 18.1 },
  { id: "goteborg", name: "Göteborg", lat: 57.75, lon: 12.0 },
  { id: "malmo", name: "Malmö", lat: 55.58, lon: 13.03 },
  { id: "uppsala", name: "Uppsala", lat: 59.86, lon: 17.64 },
  { id: "linkoping", name: "Linköping", lat: 58.41, lon: 15.63 },
  { id: "orebro", name: "Örebro", lat: 59.28, lon: 15.22 },
  { id: "jonkoping", name: "Jönköping", lat: 57.77, lon: 14.17 },
  { id: "karlstad", name: "Karlstad", lat: 59.37, lon: 13.5 },
  { id: "gavle", name: "Gävle", lat: 60.67, lon: 17.17 },
  { id: "visby", name: "Visby", lat: 57.63, lon: 18.3 },
  { id: "sundsvall", name: "Sundsvall", lat: 62.4, lon: 17.32 },
  { id: "ostersund", name: "Östersund", lat: 63.18, lon: 14.65 },
  { id: "umea", name: "Umeå", lat: 63.83, lon: 20.24 },
  { id: "lulea", name: "Luleå", lat: 65.6, lon: 22.16 },
  { id: "kiruna", name: "Kiruna", lat: 67.85, lon: 20.22 },
].map(Object.freeze));

/** Seas and lakes near Sweden. depth in m; depthNote names the source of the default. */
export const WATERS = Object.freeze([
  { id: "baltic", lat: 57.3, lon: 19.9, depth: 54, depthNote: "balticMean" },
  { id: "bothnia", lat: 62.0, lon: 19.6, depth: 54, depthNote: "balticMean" },
  { id: "kattegat", lat: 56.8, lon: 11.6, depth: 54, depthNote: "balticMean" },
  { id: "vanern", lat: 58.9, lon: 13.2, depth: 27, depthNote: "vanernMean" },
].map(Object.freeze));

/** Places elsewhere: a large city on each inhabited continent, two neighbours and two oceans. */
export const WORLD = Object.freeze([
  { id: "oslo", name: "Oslo", lat: 59.92, lon: 10.75 },
  { id: "helsinki", name: "Helsinki", lat: 60.18, lon: 24.93 },
  { id: "london", name: "London", lat: 51.5, lon: -0.12 },
  { id: "newyork", name: "New York", lat: 40.75, lon: -73.98 },
  { id: "saopaulo", name: "São Paulo", lat: -23.56, lon: -46.63 },
  { id: "cairo", name: "Cairo", lat: 30.05, lon: 31.25 },
  { id: "tokyo", name: "Tokyo", lat: 35.69, lon: 139.75 },
  { id: "sydney", name: "Sydney", lat: -33.92, lon: 151.18 },
  { id: "atlantic", lat: 30.0, lon: -40.0, depth: 3682, depthNote: "oceanMean" },
  { id: "pacific", lat: 0.0, lon: -140.0, depth: 3682, depthNote: "oceanMean" },
].map(Object.freeze));

export const PLACES = Object.freeze([...CITIES, ...WATERS, ...WORLD]);
export const PLACE_IDS = Object.freeze(PLACES.map((p) => p.id));
export const placeById = (id) => PLACES.find((p) => p.id === id) ?? null;

/**
 * Confirmed impact structures in Sweden. Diameter in km and age in million years (Ma); a pair
 * [low, high] where sources give a range. Ages are approximate (see the sources on the page).
 */
export const SWEDISH_CRATERS = Object.freeze([
  { id: "siljan", name: "Siljan", lat: 61.03, lon: 14.87, diameterKm: 52, ageMa: 381 },
  { id: "dellen", name: "Dellen", lat: 61.85, lon: 16.7, diameterKm: 19, ageMa: 141 },
  { id: "mien", name: "Mien", lat: 56.42, lon: 14.87, diameterKm: 9, ageMa: 122 },
  { id: "lockne", name: "Lockne", lat: 63.01, lon: 14.83, diameterKm: 7.5, ageMa: 458 },
  { id: "granby", name: "Granby", lat: 58.42, lon: 14.93, diameterKm: 3, ageMa: 470 },
  { id: "tvaren", name: "Tvären", lat: 58.77, lon: 17.42, diameterKm: 2, ageMa: 458 },
  { id: "hummeln", name: "Hummeln", lat: 57.37, lon: 16.25, diameterKm: 1.2, ageMa: [443, 470] },
  { id: "malingen", name: "Målingen", lat: 62.92, lon: 14.55, diameterKm: [0.7, 1], ageMa: 458 },
].map(Object.freeze));
