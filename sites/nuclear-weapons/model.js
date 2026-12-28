// Simplified effects of a nuclear explosion. Pure functions, no DOM.
//
// Every constant comes from an open, published source (see sources.js). The model answers "how far
// do the damage zones reach, roughly" for flat ground and clear weather. It is not a prediction and
// offers no tuning: the visitor chooses between an air burst and a ground burst, nothing else.

export const KM_PER_MILE = 1.609344;
const KM_PER_FOOT = 0.0003048;
export const YIELD = Object.freeze({ min: 1, max: 50000 }); // kilotons of TNT
export const BURSTS = Object.freeze(["air", "ground"]);

/** Weapons in history and in today's arsenals. kt = yield in kilotons (published estimates). */
export const WEAPONS = Object.freeze([
  { id: "littleboy", kt: 15, year: 1945, kind: "used" },
  { id: "fatman", kt: 21, year: 1945, kind: "used" },
  { id: "w76", kt: 90, year: null, kind: "service" },
  { id: "dprk", kt: 140, year: 2017, kind: "test" },
  { id: "w87", kt: 300, year: null, kind: "service" },
  { id: "w88", kt: 455, year: null, kind: "service" },
  { id: "b83", kt: 1200, year: 1983, kind: "service" },
  { id: "mike", kt: 10400, year: 1952, kind: "test" },
  { id: "bravo", kt: 15000, year: 1954, kind: "test" },
  { id: "tsar", kt: 50000, year: 1961, kind: "test" },
].map(Object.freeze));
export const weaponById = (id) => WEAPONS.find((w) => w.id === id) ?? null;

// Blast, km = k · W^(1/3). Air burst: fitted to the published 1 kt / 20 kt / 1 Mt / 20 Mt table
// (20, 9, 5 and 1 psi rows); 12 and 2 psi are interpolated between its rows. Ground burst: the
// 1 Mt surface-burst distances of the Office of Technology Assessment (1.7, 2.7, 4.7 and 7.4 miles
// for 12, 5, 2 and 1 psi) divided by 10, the cube root of 1000 kt.
const BLAST = Object.freeze({
  air: Object.freeze({ 12: 0.333, 5: 0.62, 2: 1.11, 1: 1.73 }),
  ground: Object.freeze({ 12: 0.274, 5: 0.435, 2: 0.756, 1: 1.19 }),
});

// Skin burns in clear weather, km = c · W^p (Nuclear Weapons FAQ, about ±10 % from 1 kt to 20 Mt).
const BURN = Object.freeze({ burn3: [0.67, 0.41], burn2: [0.87, 0.4], burn1: [1.2, 0.38] });
// A ground burst sends out about 18 % of its energy as heat instead of 35 % (Glasstone & Dolan);
// with inverse-square spreading the same burn then reaches √(0.18/0.35) of the distance.
export const GROUND_HEAT = Math.sqrt(0.18 / 0.35);

// Slant range in km for a deadly dose of initial radiation (same table), by yield in kt.
const RADIATION = Object.freeze([[1, 0.8], [20, 1.4], [1000, 2.3], [20000, 4.7]]);

/** Straight-line (slant) range in km, interpolated on logarithmic axes and extended past the ends. */
export function radiationSlantKm(kt) {
  let i = 0;
  while (i < RADIATION.length - 2 && kt > RADIATION[i + 1][0]) i += 1;
  const [x0, y0] = RADIATION[i];
  const [x1, y1] = RADIATION[i + 1];
  const t = Math.log(kt / x0) / Math.log(x1 / x0);
  return y0 * (y1 / y0) ** t;
}

/** The ring kinds, in the order they are listed. `group` decides how a ring is drawn. */
export const ZONES = Object.freeze([
  { id: "fireball", group: "core" },
  { id: "radiation", group: "ray" },
  { id: "psi12", group: "blast" },
  { id: "psi5", group: "blast" },
  { id: "psi2", group: "blast" },
  { id: "psi1", group: "blast" },
  { id: "burn3", group: "heat" },
  { id: "burn2", group: "heat" },
  { id: "burn1", group: "heat" },
].map(Object.freeze));

/** Radii in km on the ground for every zone; 0 means that the zone does not reach the ground. */
export function radii(kt, burst) {
  const cube = Math.cbrt(kt);
  const blast = BLAST[burst];
  const heat = burst === "ground" ? GROUND_HEAT : 1;
  const slant = radiationSlantKm(kt);
  // The air-burst figures of the table assume a height that grows with the cube root of the yield.
  const height = burst === "air" ? 0.2 * cube : 0;
  const out = {
    // Largest radius = twice the radius at "breakaway", 110 (air) or 145 (ground) · W^0.4 feet.
    fireball: 2 * (burst === "air" ? 110 : 145) * kt ** 0.4 * KM_PER_FOOT,
    radiation: slant > height ? Math.sqrt(slant * slant - height * height) : 0,
    psi12: blast[12] * cube,
    psi5: blast[5] * cube,
    psi2: blast[2] * cube,
    psi1: blast[1] * cube,
  };
  for (const [id, [c, p]] of Object.entries(BURN)) out[id] = c * kt ** p * heat;
  return out;
}

export const circleArea = (r) => Math.PI * r * r;

// --- Fallout from a ground burst -------------------------------------------------------------------

// Idealised contours of Glasstone & Dolan, table 9.93, for a 15 mph (24 km/h) wind: dose rate one
// hour after the explosion in Gy/h, and downwind length and largest width in miles as c · W^p.
export const FALLOUT = Object.freeze([
  { id: "f10", rate: 10, length: [1.8, 0.45], width: [0.036, 0.76] },
  { id: "f1", rate: 1, length: [8.9, 0.45], width: [0.38, 0.6] },
  { id: "f01", rate: 0.1, length: [24, 0.45], width: [1.4, 0.53] },
].map(Object.freeze));
export const WIND_KMH = 24;
/** Above this the patterns are longer than the map and the simple scaling is not used. */
export const FALLOUT_MAX_KT = 2000;

export function fallout(kt, burst) {
  if (burst !== "ground" || kt > FALLOUT_MAX_KT) return [];
  const km = ([c, p]) => c * kt ** p * KM_PER_MILE;
  return FALLOUT.map((f) => ({ id: f.id, rate: f.rate, length: km(f.length), width: km(f.width) }));
}

/** Half the width of the cigar-shaped pattern at the share t (0–1) of its length. */
export const plumeHalfWidth = (width, t) => (t <= 0 || t >= 1 ? 0 : (width / 2) * Math.sin(Math.PI * t ** 0.7) ** 0.6);

/** Share of the one-hour dose rate that is left after `hours` (t^-1.2, the "7–10 rule"). */
export const decay = (hours) => hours ** -1.2;

// --- People ----------------------------------------------------------------------------------------

// Shares killed and injured by blast pressure (Office of Technology Assessment, 1979).
export const BLAST_BANDS = Object.freeze([
  { outer: "psi12", dead: 0.98, hurt: 0.02 },
  { outer: "psi5", dead: 0.5, hurt: 0.4 },
  { outer: "psi2", dead: 0.05, hurt: 0.45 },
  { outer: "psi1", dead: 0, hurt: 0.25 },
].map(Object.freeze));

/** Rough numbers of dead and injured from the blast alone; `within(r)` gives people within r km. */
export function casualties(zones, within) {
  let inner = 0;
  let dead = 0;
  let hurt = 0;
  for (const b of BLAST_BANDS) {
    const all = within(zones[b.outer]);
    const here = Math.max(0, all - inner);
    dead += here * b.dead;
    hurt += here * b.hurt;
    inner = Math.max(inner, all);
  }
  return { dead, hurt };
}
