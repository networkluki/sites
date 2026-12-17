// What the impact does at a given distance, the radii of the six main zones drawn on the map and
// of every damage level the model gives (the "All levels" rings). Pure, no DOM. Builds on
// physics.js (Collins, Melosh & Marcus 2005; page and table numbers below refer to that paper).
import {
  BLAST_DAMAGE,
  C,
  MAX_DISTANCE,
  THERMAL_1MT,
  THERMAL_EFFECTS,
  blastArrival,
  effectiveMagnitude,
  ejectaArrival,
  ejectaThickness,
  mercalli,
  overpressure,
  thermalExposure,
  thermalThreshold,
  windSpeed,
} from "./physics.js?v=1838b64ad6";

/** The zones drawn on the map, innermost first, with what defines each. */
export const ZONES = Object.freeze(["crater", "fireball", "burns", "collapse", "windows", "shaking"]);
export const COLLAPSE_PA = 26800; // wood-frame buildings almost completely collapse
export const WINDOWS_PA = 6900; // glass windows shatter
export const SHAKING_MEFF = 6; // effective magnitude 6 or more: Mercalli VII–VIII or stronger
export const MIN_DISTANCE = 1; // m; effects are not evaluated closer than this

/**
 * The largest distance r in [lo, hi] where f(r) ≥ threshold, or 0 if there is none. Works for
 * functions that are not monotonic (the airburst blast model jumps at the Mach-stem boundary):
 * scans a logarithmic grid from the outside in, then refines by bisection.
 */
export function outerRadius(f, threshold, lo = MIN_DISTANCE, hi = MAX_DISTANCE, steps = 480) {
  if (!(hi > lo)) return 0;
  const ratio = Math.log(hi / lo);
  let prev = hi;
  if (f(hi) >= threshold) return hi;
  for (let i = steps - 1; i >= 0; i -= 1) {
    const r = lo * Math.exp((ratio * i) / steps);
    if (f(r) >= threshold) {
      let a = r;
      let b = prev;
      for (let k = 0; k < 60; k += 1) {
        const mid = (a + b) / 2;
        if (f(mid) >= threshold) a = mid;
        else b = mid;
      }
      return a;
    }
    prev = r;
  }
  return 0;
}

const finiteOr = (x, fallback = 0) => (Number.isFinite(x) ? x : fallback);

/**
 * Outer radius (m) of the heat level `key` (a key of THERMAL_1MT): the farthest distance where the
 * exposure (Eqs. 34, 36, 37, with the share of the fireball above the horizon) reaches the
 * threshold scaled with Eq. 39. Searched from the fireball's edge out to the horizon. 0 when there
 * is no fireball or the threshold is not reached outside it.
 */
export function thermalRadius(res, key) {
  if (!res.fireball) return 0;
  const E = res.surfaceEnergy;
  const limit = thermalThreshold(key, E);
  let r = outerRadius((x) => thermalExposure(E, x).exposure, limit, Math.max(MIN_DISTANCE, res.fireball.radius), Math.min(MAX_DISTANCE, res.fireball.horizon));
  if (r === 0 && thermalExposure(E, res.fireball.radius).exposure >= limit) r = res.fireball.radius;
  return r;
}

/** Radii (m) of the map zones; 0 where a zone does not exist. */
export function zoneRadii(res) {
  const out = { crater: 0, fireball: 0, burns: 0, collapse: 0, windows: 0, shaking: 0 };
  if (res.crater) out.crater = res.crater.diameter / 2;
  else if (res.water && res.water.cavityDiameter > 0) out.crater = res.water.cavityDiameter / 2;
  if (res.fireball) {
    out.fireball = res.fireball.radius;
    out.burns = thermalRadius(res, "burns3");
  }
  if (res.blastEnergy > 0) {
    const p = (r) => overpressure(res.blastEnergy, r, res.blastAltitude);
    out.collapse = outerRadius(p, COLLAPSE_PA);
    out.windows = outerRadius(p, WINDOWS_PA);
  }
  if (res.magnitude !== null && res.magnitude >= SHAKING_MEFF) {
    out.shaking = outerRadius((r) => effectiveMagnitude(res.magnitude, r), SHAKING_MEFF);
  }
  for (const key of ZONES) out[key] = Math.min(MAX_DISTANCE, Math.max(0, finiteOr(out[key])));
  return out;
}

/** The largest zone radius (m), for choosing the map view. */
export const largestZone = (radii) => Math.max(0, ...ZONES.map((k) => radii[k]));

/**
 * Everything someone at ground distance r (m) from the impact point would experience.
 * Each part is null when the model has nothing for it (for example no fireball at low speed).
 */
export function effectsAt(res, distance) {
  if (typeof distance !== "number" || !Number.isFinite(distance)) throw new RangeError("distance must be a finite number");
  const r = Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, distance));
  const out = { distance: r, insideCrater: false, insideCavity: false, thermal: null, seismic: null, blast: null, ejecta: null };
  if (res.crater && r < res.crater.diameter / 2) out.insideCrater = true;
  if (res.water && !res.crater && r < res.water.cavityDiameter / 2) out.insideCavity = true;

  if (res.fireball) {
    const E = res.surfaceEnergy;
    const t = thermalExposure(E, r);
    out.thermal = {
      insideFireball: r < res.fireball.radius,
      belowHorizon: t.belowHorizon,
      exposure: t.exposure,
      peakTime: res.fireball.peakTime,
      duration: res.fireball.duration,
      effects: THERMAL_EFFECTS.filter((key) => t.exposure >= thermalThreshold(key, E)),
    };
  }

  if (res.magnitude !== null) {
    const Meff = effectiveMagnitude(res.magnitude, r);
    out.seismic = { magnitude: res.magnitude, effective: Meff, mercalli: mercalli(Meff), arrival: r / C.vSeismic };
  }

  if (res.blastEnergy > 0) {
    const p = overpressure(res.blastEnergy, r, res.blastAltitude);
    out.blast = {
      overpressure: p,
      wind: windSpeed(p),
      arrival: blastArrival(r, res.blastAltitude),
      damage: BLAST_DAMAGE.filter(([, limit]) => p >= limit).map(([key]) => key),
    };
  }

  if (res.crater) {
    const transient = res.crater.transient;
    const E = res.surfaceEnergy;
    let status = "deposit";
    let thickness = 0;
    let arrival = null;
    if (r <= transient / 2) status = "excavated";
    else if (r < res.crater.diameter / 2) status = "collapse";
    else if (E / C.JPerMt < 200 && r > 0.002 * Math.cbrt(E)) status = "blocked"; // program rule: the air stops most ejecta
    else {
      arrival = ejectaArrival(r);
      thickness = ejectaThickness(transient, r);
      if (arrival >= 3600) status = "vapour";
      else if (thickness < 1e-6) status = "none";
    }
    out.ejecta = { status, thickness: finiteOr(thickness), arrival: arrival === null ? null : finiteOr(arrival, null) };
  }
  return out;
}

/** The headline damage at a place, for a one-word summary in tables (strongest first). */
export function severity(e) {
  if (e.insideCrater || e.insideCavity) return "crater";
  if (e.thermal && e.thermal.insideFireball) return "fireball";
  if (e.blast && e.blast.damage.includes("woodCollapse")) return "collapse";
  if (e.thermal && e.thermal.effects.includes("burns3")) return "burns";
  if (e.seismic && e.seismic.mercalli && e.seismic.mercalli[0] >= 7) return "shaking";
  if (e.blast && e.blast.damage.includes("windows")) return "windows";
  if ((e.seismic && e.seismic.mercalli) || (e.blast && e.blast.overpressure >= 1)) return "felt"; // program: below 1 Pa the blast is not noticed
  return "none";
}

// --- Every damage level the model gives ----------------------------------------------------------

/** The ring categories, in the order they are listed. */
export const CATEGORIES = Object.freeze(["crater", "heat", "blast", "quake", "ejecta"]);

/**
 * Tree blow-down by peak wind speed (m/s, Eq. 59): "about 30% of trees are blown down" above 40 m/s
 * and "up to 90 percent of trees blown down" above 62 m/s. Collins et al. (2005), p. 831, quoting
 * Glasstone & Dolan (1977), p. 225. (The authors' program also uses 62 m/s for 90 %; its branch for
 * 30 % uses 297 kPa instead, which can never apply after the 62 m/s test, so the paper's 40 m/s is
 * used here.)
 */
export const TREE_WIND = Object.freeze({ trees90: 62, trees30: 40 });

/**
 * "Glass windows may shatter" above 690 Pa: the authors' program (templates/AirBlast.html in
 * github.com/ImperialCollegeLondon/impact). Not in the paper's Table 4, which starts at 6.9 kPa.
 */
export const WINDOWS_MAY_PA = 690;

/**
 * Ejecta thickness levels (m), thickest first. The thickness is Eq. 47; the program reports the
 * radii for 100 m, 10 m, 1 m, 10 cm and 1 cm (find_ejecta); 1 mm is added here with the same
 * equation (the program only calls a deposit "almost none" below 1 µm).
 */
export const EJECTA_LEVELS = Object.freeze([
  ["e100m", 100],
  ["e10m", 10],
  ["e1m", 1],
  ["e10cm", 0.1],
  ["e1cm", 0.01],
  ["e1mm", 0.001],
]);

/**
 * Earthquake levels: the effective magnitudes where the paper's Mercalli table (Table 2, after
 * Richter 1958; mercalli() in physics.js) moves to the next band, strongest first. Each ring is the
 * outer edge of the area where shaking is at least that band.
 */
export const QUAKE_LEVELS = Object.freeze([9, 8, 7, 6, 5, 4, 3, 2]);

/** Ejecta land only where they arrive within an hour (Collins et al. 2005, p. 829). */
export const EJECTA_MAX_SECONDS = 3600;
/** Below 200 Mt the air stops the ejecta at the edge of the fireball (Collins et al. 2005, p. 829). */
export const EJECTA_FREE_MT = 200;

/**
 * Overpressure (Pa) at which the peak wind (Eq. 59) is `u` m/s: Eq. 59 solved for p. With
 * a = u / c0 and x = p / P0:  x = (7/50) (6a² + a √(36a² + 100)).
 */
export function pressureForWind(u) {
  const a = u / C.c0;
  return C.P0 * (7 / 50) * (6 * a * a + a * Math.sqrt(36 * a * a + 100));
}

/** Blast levels, strongest first: [key, threshold Pa, kind]. The tree levels sit by their pressure. */
export const BLAST_LEVELS = Object.freeze(
  [
    ...BLAST_DAMAGE.map(([key, pa]) => [key, pa, "pa"]),
    ["trees90", pressureForWind(TREE_WIND.trees90), "wind"],
    ["trees30", pressureForWind(TREE_WIND.trees30), "wind"],
    ["windowsMay", WINDOWS_MAY_PA, "pa"],
  ]
    .sort((a, b) => b[1] - a[1])
    .map(Object.freeze),
);

/**
 * The level definitions, by category, strongest (smallest ring) first:
 *   { id, cat, key, rank (0 = strongest in its category), kind, value, main }
 * kind/value describe the threshold: "edge" (a size, no threshold), "jm2" (J/m² for 1 Mt, scaled
 * with Eq. 39), "pa", "wind" (m/s), "meff" (effective magnitude), "m" (ejecta thickness).
 * `main` names the main zone the level equals, if any.
 */
export const LEVEL_DEFS = Object.freeze(
  [
    ...[
      ["crater-transient", "transient", "edge", null, null],
      ["crater-final", "final", "edge", null, "crater"],
      ["crater-cavity", "cavity", "edge", null, null],
      ["fireball", "fireball", "edge", null, "fireball"],
    ].map(([id, key, kind, value, main], rank) => ({ id, cat: "crater", key, rank, kind, value, main })),
    ...THERMAL_EFFECTS.map((key, rank) => ({ id: `heat-${key}`, cat: "heat", key, rank, kind: "jm2", value: THERMAL_1MT[key], main: key === "burns3" ? "burns" : null })),
    ...BLAST_LEVELS.map(([key, pa, kind], rank) => ({
      id: `blast-${key}`,
      cat: "blast",
      key,
      rank,
      kind,
      value: kind === "wind" ? TREE_WIND[key] : pa,
      pa,
      main: key === "woodCollapse" ? "collapse" : key === "windows" ? "windows" : null,
    })),
    ...QUAKE_LEVELS.map((m, rank) => ({ id: `quake-m${m}`, cat: "quake", key: `m${m}`, rank, kind: "meff", value: m, main: m === 6 ? "shaking" : null })),
    ...EJECTA_LEVELS.map(([key, t], rank) => ({ id: `ejecta-${key}`, cat: "ejecta", key, rank, kind: "m", value: t, main: null })),
  ].map(Object.freeze),
);
export const LEVEL_IDS = Object.freeze(LEVEL_DEFS.map((d) => d.id));
export const levelDef = (id) => LEVEL_DEFS.find((d) => d.id === id) ?? null;

/** Area (m²) of a spherical cap: everything within ground distance r of a point. */
export function capArea(r) {
  if (!(r > 0)) return 0;
  if (r >= MAX_DISTANCE) return 4 * Math.PI * C.RE * C.RE;
  return 2 * Math.PI * C.RE * C.RE * (1 - Math.cos(r / C.RE));
}

/**
 * The farthest distance (m) from the crater centre where ejecta still land, and why it ends there:
 * { limit, by } with by "blocked" (the air stops them at the fireball's edge below 200 Mt),
 * "vapour" (they would arrive after more than an hour) or null (nothing stops them on Earth).
 * Same rules as the "blocked" and "vapour" states in effectsAt.
 */
export function ejectaLimit(res) {
  let limit = MAX_DISTANCE;
  let by = null;
  const E = res.surfaceEnergy;
  if (E / C.JPerMt < EJECTA_FREE_MT) {
    limit = 0.002 * Math.cbrt(E);
    by = "blocked";
  }
  const vapour = outerRadius((r) => -ejectaArrival(r), -EJECTA_MAX_SECONDS);
  if (vapour < limit) {
    limit = vapour;
    by = "vapour";
  }
  return { limit, by };
}

function levelBlocked(res) {
  if (res.airburst) return "airburst";
  if (!res.crater) return res.water ? "noSeafloor" : "noCrater";
  return null;
}

/**
 * Every damage level for an impact result, as
 *   { ...definition, radius (m), status: "ok" | "none", reason, cut, arrival (s) | null, arrivalKind }
 * radius is 0 and status "none" where the level does not occur; `reason` then says why:
 *   airburst    the body bursts in the air (no crater, fireball, earthquake or ejecta modelled)
 *   slow        no fireball below 15 km/s
 *   noSeafloor  the water stops the body before the seafloor
 *   noCrater    no crater forms
 *   notWater    a cavity in water only forms for impacts into water
 *   notReached  the threshold is not reached anywhere on the ground
 *   thinAtRim   the ejecta layer is already thinner than this at the crater rim
 *   blocked     the ejecta are stopped (air or arrival time) before they leave the crater
 * `cut` is set where something other than the threshold ends the ring: "horizon" (heat: the
 * fireball sinks below the horizon), "blocked" or "vapour" (ejecta, see ejectaLimit).
 * arrivalKind: "blast", "quake", "ejecta", "heat" (the time of peak heat) or null.
 */
export function ringLevels(res) {
  const blocked = levelBlocked(res);
  const out = [];
  const add = (def, radius, extra = {}) => {
    const r = Math.min(MAX_DISTANCE, Math.max(0, finiteOr(radius)));
    out.push({ ...def, radius: r, status: r > 0 ? "ok" : "none", reason: r > 0 ? null : extra.reason ?? "notReached", cut: r > 0 ? extra.cut ?? null : null, arrival: null, arrivalKind: null });
  };
  const ejecta = res.crater ? ejectaLimit(res) : null;
  const rim = res.crater ? res.crater.diameter / 2 : 0;
  for (const def of LEVEL_DEFS) {
    if (def.cat === "crater") {
      if (def.key === "cavity") add(def, res.water ? res.water.cavityDiameter / 2 : 0, { reason: res.airburst ? "airburst" : "notWater" });
      else if (def.key === "fireball") add(def, res.fireball ? res.fireball.radius : 0, { reason: res.airburst ? "airburst" : "slow" });
      else add(def, res.crater ? (def.key === "final" ? rim : res.crater.transient / 2) : 0, { reason: blocked ?? "noCrater" });
    } else if (def.cat === "heat") {
      const r = thermalRadius(res, def.key);
      const cut = res.fireball && r >= 0.98 * res.fireball.horizon ? "horizon" : null;
      add(def, r, { reason: !res.fireball ? (res.airburst ? "airburst" : "slow") : "notReached", cut });
    } else if (def.cat === "blast") {
      const r = res.blastEnergy > 0 ? outerRadius((x) => overpressure(res.blastEnergy, x, res.blastAltitude), def.pa) : 0;
      add(def, r);
    } else if (def.cat === "quake") {
      const r = res.magnitude !== null && res.magnitude >= def.value ? outerRadius((x) => effectiveMagnitude(res.magnitude, x), def.value) : 0;
      add(def, r, { reason: blocked ?? "notReached" });
    } else if (def.cat === "ejecta") {
      if (blocked) {
        add(def, 0, { reason: blocked });
        continue;
      }
      // Eq. 47 solved for r: the layer is at least `value` m thick out to (D_tc⁴ / (112 t))^⅓.
      const reach = Math.cbrt(res.crater.transient ** 4 / (112 * def.value));
      if (ejecta.limit <= rim) add(def, 0, { reason: "blocked" });
      else if (reach <= rim) add(def, 0, { reason: "thinAtRim" });
      else if (reach > ejecta.limit) add(def, ejecta.limit, { cut: ejecta.by ?? null });
      else add(def, reach);
    }
  }
  const zb = res.blastAltitude || 0;
  for (const level of out) {
    if (level.status !== "ok") continue;
    if (level.cat === "blast") [level.arrival, level.arrivalKind] = [blastArrival(level.radius, zb), "blast"];
    else if (level.cat === "quake") [level.arrival, level.arrivalKind] = [level.radius / C.vSeismic, "quake"];
    else if (level.cat === "ejecta") [level.arrival, level.arrivalKind] = [ejectaArrival(level.radius), "ejecta"];
    else if (level.cat === "heat") [level.arrival, level.arrivalKind] = [res.fireball.peakTime, "heat"];
    if (level.arrival !== null) level.arrival = finiteOr(level.arrival, null);
  }
  return out.map(Object.freeze);
}

/** The Mercalli band a quake level stands for, e.g. [7, 8] for effective magnitude 6. */
export const quakeBand = (def) => mercalli(def.value);

/** The threshold of a level for this impact, in SI units: J/m² (heat, scaled with Eq. 39), Pa, … */
export function levelThreshold(res, def) {
  if (def.kind === "jm2") return res.fireball ? thermalThreshold(def.key, res.surfaceEnergy) : def.value;
  if (def.cat === "blast") return def.pa;
  return def.value;
}

/** Levels sorted by radius, smallest first; levels that do not occur last, in definition order. */
export function sortLevels(levels) {
  const ok = levels.filter((l) => l.status === "ok").sort((a, b) => a.radius - b.radius || a.cat.localeCompare(b.cat) || a.rank - b.rank);
  return [...ok, ...levels.filter((l) => l.status !== "ok")];
}
