// The structure of the story, independent of language: the sections and their order, which quiz
// option is correct, the epochs of the timeline, the milestones, and the numbers behind the
// static figures with their sources. The words are in content-en.js and content-sv.js.
import { JULIAN_YEAR } from "./constants.js?v=e6bed3822c";

const section = (id, answers, sources) => Object.freeze({ id, answers: Object.freeze(answers), sources: Object.freeze(sources) });

// answers: for every quiz question [index of the correct option, number of options].
// sources: what the section's text and static figure rest on (the demos list their own).
export const SECTIONS = Object.freeze([
  section("what", [[1, 3], [1, 3], [2, 3]], ["nasaUniverse", "davis2004", "cernLhc"]),
  section("timeline", [[1, 3], [0, 3], [1, 3]], ["pdgCosmology", "planck2018", "nasaWmap"]),
  section("expansion", [[1, 3], [0, 3], [2, 3]], ["hubble1929", "lemaitre1927", "iau2018", "planck2018", "riess2022"]),
  section("evidence", [[0, 3], [1, 3], [2, 3]], ["friedmann1922", "peebles2014", "penzias1965", "cobe", "nobel2006", "pdgBbn", "nasaWmap", "esaPlanck"]),
  section("composition", [[0, 3], [1, 3]], ["planck2018", "planck2013"]),
  section("age", [[1, 3], [0, 3], [1, 3]], ["planck2018", "riess2022", "davis2004"]),
  section("open", [[1, 3], [0, 3]], ["guth1981", "wmapInflation", "pdgBbn", "planck2018"]),
  section("myths", [[1, 3], [1, 3]], ["kragh2024", "davis2004"]),
  section("people", [[1, 3], [1, 3]], ["nobel1978", "nobel2006", "nobel2011"]),
]);

export const SECTION_IDS = Object.freeze(SECTIONS.map((s) => s.id));
export const EXTRA_IDS = Object.freeze(["glossary", "sources", "progress"]);
export const NAV_IDS = Object.freeze([...SECTION_IDS, ...EXTRA_IDS]);
export const getSection = (id) => SECTIONS.find((s) => s.id === id) ?? null;

/** Every quiz question as { id: "what.0", section, index, answer, options }. */
export const QUESTIONS = Object.freeze(
  SECTIONS.flatMap((s) => s.answers.map(([answer, options], index) => Object.freeze({ id: `${s.id}.${index}`, section: s.id, index, answer, options }))),
);

// --- The timeline --------------------------------------------------------------------------------------

const years = (n) => Math.log10(n * JULIAN_YEAR);
const epoch = (id, from, at, status, sources) => Object.freeze({ id, from, at, status, sources: Object.freeze(sources) });

// from: log10 of the time in seconds when the epoch starts (it lasts until the next one starts).
// at: where the scrubber stops for the epoch. status: "open" (not established), "tested" (rests on
// physics tested in laboratories) or "observed" (there is direct observational evidence).
export const EPOCHS = Object.freeze([
  epoch("planck", -44, -44, "open", ["codata2018"]),
  epoch("gut", -43, -40, "open", ["pdgCosmology"]),
  epoch("inflation", -36, -34, "open", ["guth1981", "wmapInflation"]),
  epoch("soup", -32, -20, "open", ["pdgCosmology", "cernLhc"]),
  epoch("quark", -12, -11, "tested", ["donofrio2016", "cernLhc"]),
  epoch("hadron", -5, -5, "tested", ["hotqcd2018", "pdgBbn"]),
  epoch("neutrino", 0, 0, "tested", ["pdgBbn"]),
  epoch("bbn", 1, Math.log10(180), "observed", ["pdgBbn"]),
  epoch("radiation", Math.log10(1200), years(1000), "observed", ["pdgCosmology"]),
  epoch("equality", years(51_000), years(51_000), "observed", ["planck2018"]),
  epoch("recombination", years(380_000), years(380_000), "observed", ["nasaWmap", "planck2018", "fixsen2009"]),
  epoch("darkAges", years(1e6), years(1e7), "observed", ["nasaWmap"]),
  epoch("firstStars", years(1e8), years(2e8), "observed", ["webbDistant"]),
  epoch("reionisation", years(4e8), years(6.7e8), "observed", ["planck2018"]),
  epoch("galaxies", years(1e9), years(3e9), "observed", ["nasaUniverse"]),
  epoch("acceleration", years(7.6e9), years(7.6e9), "observed", ["nobel2011", "planck2018"]),
  epoch("solarSystem", years(9.2e9), years(9.2e9), "observed", ["connelly2012"]),
  epoch("today", years(13.78e9), 18, "observed", ["planck2018", "fixsen2009"]),
]);
export const EPOCH_IDS = Object.freeze(EPOCHS.map((e) => e.id));
export const EPOCH_STATUSES = Object.freeze(["open", "tested", "observed"]);
export const getEpoch = (id) => EPOCHS.find((e) => e.id === id) ?? null;

/** The epoch that a time (log10 seconds) belongs to: the last one that has started. */
export function epochAt(logSeconds) {
  if (typeof logSeconds !== "number" || Number.isNaN(logSeconds)) throw new RangeError("time must be a number");
  let found = EPOCHS[0];
  for (const e of EPOCHS) if (e.from <= logSeconds) found = e;
  return found;
}

// --- Static figures ------------------------------------------------------------------------------------

// What the universe consists of today, in percent of the total energy density. Planck 2018,
// Table 2, column TT,TE,EE+lowE+lensing+BAO: Ωm = 0.3111 (of which ordinary matter 0.0490 and
// neutrinos with a total mass of 0.06 eV about 0.0014), ΩΛ = 0.6889; photons add 0.005 %.
export const COMPOSITION = Object.freeze([
  Object.freeze({ id: "ordinary", share: 4.9 }),
  Object.freeze({ id: "darkMatter", share: 26.1 }),
  Object.freeze({ id: "darkEnergy", share: 68.9 }),
  Object.freeze({ id: "other", share: 0.1 }),
]);
export const COMPOSITION_SOURCES = Object.freeze(["planck2018", "planck2013"]);

// The light elements after the first minutes. Mass shares in percent (rounded); the others as
// numbers of nuclei per hydrogen nucleus, order of magnitude. status: does the measurement agree
// with the prediction?
export const ELEMENTS = Object.freeze({
  mass: Object.freeze([Object.freeze({ id: "hydrogen", share: 75 }), Object.freeze({ id: "helium4", share: 25 })]),
  traces: Object.freeze([
    Object.freeze({ id: "deuterium", mantissa: 2.5, exponent: -5, agrees: true }),
    Object.freeze({ id: "helium3", mantissa: 1, exponent: -5, agrees: true }),
    Object.freeze({ id: "lithium7", mantissa: null, exponent: -10, agrees: false }),
  ]),
  sources: Object.freeze(["pdgBbn"]),
});

// The uneven background: 2.725 K with variations of about one part in 100 000.
export const CMB = Object.freeze({ temperature: 2.725, relativeVariation: 1e-5, sources: Object.freeze(["fixsen2009", "cobe", "nobel2006"]) });

export const MYTH_IDS = Object.freeze(["explosion", "into", "place", "everything", "faster", "theory"]);
export const OPEN_IDS = Object.freeze(["before", "inflation", "antimatter", "dark", "tension", "fate", "why"]);
export const KNOWLEDGE_IDS = Object.freeze(["measured", "inferred", "hypothesis", "unknown"]);

const milestone = (id, year, sources) => Object.freeze({ id, year, sources: Object.freeze(sources) });

export const MILESTONES = Object.freeze([
  milestone("friedmann", "1922", ["friedmann1922"]),
  milestone("lemaitre", "1927", ["lemaitre1927", "iau2018"]),
  milestone("hubble", "1929", ["hubble1929"]),
  milestone("atom", "1931", ["lemaitre1931"]),
  milestone("alpher", "1948", ["abg1948", "peebles2014"]),
  milestone("hoyle", "1949", ["kragh2024"]),
  milestone("penzias", "1965", ["penzias1965", "nobel1978"]),
  milestone("guth", "1981", ["guth1981"]),
  milestone("cobe", "1989–1992", ["cobe", "nobel2006"]),
  milestone("supernovae", "1998", ["nobel2011"]),
  milestone("wmap", "2001", ["nasaWmap", "wmap9"]),
  milestone("planck", "2009–2013", ["esaPlanck", "planck2013", "planck2018"]),
  milestone("iau", "2018", ["iau2018"]),
  milestone("webb", "2021", ["webbLaunch", "webbDistant"]),
]);
export const MILESTONE_IDS = Object.freeze(MILESTONES.map((m) => m.id));

// Spectral lines offered in the redshift calculator: rest wavelengths in nanometres (NIST).
export const LINES = Object.freeze([
  Object.freeze({ id: "lymanAlpha", nm: 121.567 }),
  Object.freeze({ id: "hAlpha", nm: 656.28 }),
]);
export const LINE_IDS = Object.freeze(LINES.map((l) => l.id));
export const getLine = (id) => LINES.find((l) => l.id === id) ?? null;

// Temperatures offered next to the black-body slider (K).
export const TEMPERATURES = Object.freeze([
  Object.freeze({ id: "cmb", kelvin: 2.725, sources: Object.freeze(["fixsen2009", "nobel2006"]) }),
  Object.freeze({ id: "recombination", kelvin: 3000, sources: Object.freeze(["nasaWmap"]) }),
  Object.freeze({ id: "sun", kelvin: 5772, sources: Object.freeze(["iau2015b3"]) }),
]);
export const TEMPERATURE_IDS = Object.freeze(TEMPERATURES.map((t) => t.id));
