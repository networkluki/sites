// Real and hypothetical impacts. One click sets every input. Sizes, speeds and angles are
// published estimates where they exist (the sources are shown with each scenario); values marked
// as assumed in `assumed` are round choices made here where no estimate was found. Pure data.

export const SCENARIOS = Object.freeze([
  {
    id: "chelyabinsk",
    real: true,
    // Popova et al. 2013: 19.8 ± 4.6 m, 19.16 km/s, 18.3° from the horizontal, LL chondrite.
    // Location: CNEOS (peak brightness at 54.8° N, 61.1° E).
    input: { type: "stony", diameter: 19, density: 3300, speed: 19.16, angle: 18.3, target: "sedimentary" },
    place: { lat: 54.8, lon: 61.1 },
    assumed: ["target"],
    sources: ["popova2013", "cneosChelyabinsk", "rumpf2017"],
  },
  {
    id: "tunguska",
    real: true,
    // NASA Ames workshop 2018: 50–80 m, 10–20 Mt at about 10 km; Boslough & Crawford 2008: 3–5 Mt.
    // Size, density, speed and angle as in the Impact: Earth! examples (60 m, 2700 kg/m³, 20 km/s, 45°).
    input: { type: "stony", diameter: 60, density: 2700, speed: 20, angle: 45, target: "sedimentary" },
    place: { lat: 60.9, lon: 101.91 },
    assumed: ["speed", "angle", "target"],
    sources: ["nasaTunguska", "boslough2008", "impactEarthCode"],
  },
  {
    id: "meteor",
    real: true,
    // Melosh & Collins 2005: an iron body about 40 m across, slowed to about 12 km/s.
    // Entry speed and angle as in the Impact: Earth! examples (20 km/s, 45°).
    input: { type: "iron", diameter: 40, density: 8000, speed: 20, angle: 45, target: "sedimentary" },
    place: { lat: 35.03, lon: -111.02 },
    assumed: ["speed", "angle"],
    sources: ["melosh2005", "impactEarthCode"],
  },
  {
    id: "chicxulub",
    real: true,
    // Collins et al. 2020: steep impact, 45–60°. Size, speed and the shallow sea as in the
    // Impact: Earth! examples (17.5 km, 2700 kg/m³, 20 km/s, 100 m of water).
    input: { type: "stony", diameter: 17500, density: 2700, speed: 20, angle: 45, target: "water", waterDepth: 100 },
    place: { lat: 21.3, lon: -89.5 },
    assumed: ["speed", "waterDepth"],
    sources: ["collins2020", "impactEarthCode", "schmieder2020"],
  },
  {
    id: "siljan",
    real: true,
    // Lund University / Holm-Alwmark et al. 2017: an impactor about 5 km across; 60–65 km
    // original crater. Speed and angle are not given there: 20 km/s and 45° are assumed.
    input: { type: "stony", diameter: 5000, density: 3000, speed: 20, angle: 45, target: "crystalline" },
    place: { lat: 61.03, lon: 14.87 },
    assumed: ["density", "speed", "angle"],
    sources: ["lundSiljan", "holmAlwmark2017", "schmieder2020"],
  },
  {
    id: "lockne",
    real: true,
    // EGU 2026 abstract: a ~600 m projectile at 15 km/s and 45° into water slightly shallower
    // than the projectile diameter (500 m is used here).
    input: { type: "stony", diameter: 600, density: 3000, speed: 15, angle: 45, target: "water", waterDepth: 500 },
    place: { lat: 63.01, lon: 14.83 },
    assumed: ["density", "waterDepth"],
    sources: ["lockneEgu2026", "lockneUio", "schmieder2020"],
  },
  {
    id: "yr4",
    real: false,
    // JWST: 60 ± 7 m (Rivkin et al. 2025). CNEOS: an Earth impact would have been at about
    // 17 km/s. Earth impact ruled out February 2025, Moon impact ruled out February 2026.
    input: { type: "stony", diameter: 60, density: 3000, speed: 17, angle: 45, target: "crystalline" },
    place: { lat: 59.35, lon: 18.1 },
    assumed: ["density", "angle", "place"],
    sources: ["rivkin2025", "cneosYr4", "nasaYr4", "esaYr4Moon", "apjlYr4"],
  },
  {
    id: "apophis",
    real: false,
    // About 340 m (NASA) to 375 m (ESA); JPL Sentry gave an impact speed of 12.6 km/s before
    // Apophis was removed from the risk list in 2021. Passes 13 April 2029.
    input: { type: "stony", diameter: 340, density: 3000, speed: 12.6, angle: 45, target: "crystalline" },
    place: { lat: 59.35, lon: 18.1 },
    assumed: ["density", "angle", "place"],
    sources: ["cneosApophis", "esaRamses"],
  },
].map((s) => Object.freeze({ ...s, input: Object.freeze(s.input), place: Object.freeze(s.place), assumed: Object.freeze(s.assumed), sources: Object.freeze(s.sources) })));

export const SCENARIO_IDS = Object.freeze(SCENARIOS.map((s) => s.id));
export const scenarioById = (id) => SCENARIOS.find((s) => s.id === id) ?? null;
