// The parts of the story, in order, and what each holds. Language-independent structure: the
// texts live in content-en.js and content-sv.js. Pure data.

export const SECTION_IDS = Object.freeze(["what", "anatomy", "size", "kinds", "time", "falling", "evidence", "hawking", "myths", "history"]);
export const EXTRA_IDS = Object.freeze(["glossary", "sources", "progress"]);
export const VIEW_IDS = Object.freeze([...SECTION_IDS, ...EXTRA_IDS]);

/** Figures and demos by section (the order they appear in is set by the content blocks). */
export const FIGURES = Object.freeze({
  what: ["escape"],
  anatomy: ["anatomy", "spin"],
  size: ["size"],
  kinds: ["kinds"],
  time: ["time", "lensing"],
  falling: ["tidal"],
  evidence: ["orbit"],
  hawking: ["hawking"],
  myths: [],
  history: [],
});
export const FIGURE_IDS = Object.freeze(Object.values(FIGURES).flat());

/** Sources each figure or demo rests on (shown under it as links into the sources list). */
export const FIGURE_SOURCES = Object.freeze({
  hero: ["carroll1997"],
  escape: ["codata2018", "iau2015", "carroll1997"],
  anatomy: ["carroll1997", "mtw1973"],
  spin: ["bardeen1972", "kerr1963"],
  size: ["codata2018", "iau2015", "iau2012", "nasaPlanets", "millerJones2021", "gravity2022", "eht2019", "shemmer2004"],
  kinds: ["nasaBlackHoles", "millerJones2021", "ligo2016", "gw190521", "gravity2022", "eht2019", "shemmer2004", "carr2021"],
  time: ["carroll1997", "mtw1973"],
  lensing: ["carroll1997", "dyson1920", "iau2015"],
  tidal: ["codata2018", "iau2015", "mtw1973", "millerJones2021", "ligo2016", "gravity2022", "eht2019", "shemmer2004"],
  orbit: ["gravity2018", "gravity2022", "nasaPlanets", "codata2018", "iau2015"],
  hawking: ["hawking1974", "hawking1975", "page1976", "codata2018", "fixsen2009", "planck2018"],
});

/** Milestones in the history section: year text and sources; the words are in the content files. */
export const MILESTONES = Object.freeze([
  { id: "michell", year: "1783", sources: ["michell1784"] },
  { id: "schwarzschild", year: "1916", sources: ["schwarzschild1916"] },
  { id: "chandrasekhar", year: "1931", sources: ["chandrasekhar1931"] },
  { id: "oppenheimer", year: "1939", sources: ["oppenheimerVolkoff1939", "oppenheimerSnyder1939"] },
  { id: "kerr", year: "1963", sources: ["kerr1963", "schmidt1963"] },
  { id: "cygnus", year: "1964–1972", sources: ["bowyer1965", "websterMurdin1972"] },
  { id: "penrose", year: "1965", sources: ["penrose1965", "nobel2020"] },
  { id: "wheeler", year: "1967", sources: ["herdeiro2018"] },
  { id: "hawking", year: "1974", sources: ["hawking1974"] },
  { id: "sstars", year: "1990s", sources: ["nobel2020", "gravity2018"] },
  { id: "ligo", year: "2015", sources: ["ligo2016", "ligoPress2016", "nobel2017"] },
  { id: "eht", year: "2019–2022", sources: ["eht2019", "eht2022"] },
]);
export const MILESTONE_IDS = Object.freeze(MILESTONES.map((m) => m.id));

/** The kinds of evidence in the evidence section, with their sources. */
export const EVIDENCE = Object.freeze([
  { id: "xray", sources: ["bowyer1965", "websterMurdin1972", "millerJones2021"] },
  { id: "stars", sources: ["gravity2018", "gravity2022", "nobel2020"] },
  { id: "waves", sources: ["ligo2016", "ligoPress2016", "nobel2017", "gwtc4"] },
  { id: "images", sources: ["eht2019", "eht2022"] },
  { id: "quasars", sources: ["schmidt1963", "nasaBlackHoles"] },
]);
export const EVIDENCE_IDS = Object.freeze(EVIDENCE.map((e) => e.id));

export const MYTH_IDS = Object.freeze(["suck", "lhc", "future", "hole", "nothing", "wormholes"]);
/** Sources for the misconceptions that state numbers or name a study. */
export const MYTH_SOURCES = Object.freeze({ suck: ["carroll1997"], lhc: ["lsag2008", "hawking1974"], future: ["mtw1973"], hole: ["carroll1997"], nothing: ["nasaBlackHoles", "eht2019"], wormholes: ["mtw1973"] });

/** Sources for the statements in each section's text (figures and demos list their own). */
export const SECTION_SOURCES = Object.freeze({
  what: ["michell1784", "iau2015", "carroll1997", "nasaBlackHoles"],
  anatomy: ["schwarzschild1916", "kerr1963", "bardeen1972", "carroll1997", "eht2019", "nasaBlackHoles"],
  size: ["schwarzschild1916", "codata2018", "iau2015", "eht2019", "gravity2022", "millerJones2021", "shemmer2004"],
  kinds: ["nasaBlackHoles", "elBadry2023", "oppenheimerVolkoff1939", "rezzolla2018", "gravity2022", "gw190521", "carr2021"],
  time: ["carroll1997", "mtw1973", "dyson1920", "gravity2018"],
  falling: ["mtw1973", "carroll1997", "codata2018", "gravity2022"],
  evidence: [...new Set(EVIDENCE.flatMap((e) => e.sources))],
  hawking: ["hawking1974", "hawking1975", "page1976", "fixsen2009", "planck2018", "codata2018"],
  myths: [...new Set(Object.values(MYTH_SOURCES).flat())],
  history: [...new Set(MILESTONES.flatMap((m) => m.sources))],
});
