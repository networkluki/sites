// The sources behind the numbers on the page: the same entries as on the sister page
// (sites/big-bang, sources.js), limited to those this page refers to. Titles stay in their original
// language. Every readout and epoch points to one or more of these ids, and the sources section
// lists them all. Pure data.

// short: the label used where a figure refers to the source.
const source = (id, short, title, publisher, year, url) => Object.freeze({ id, short, title, publisher, year, url });

export const SOURCES = Object.freeze([
  source("planck2018", "Planck Collaboration 2020", "Planck 2018 results. VI. Cosmological parameters", "Planck Collaboration, Astronomy & Astrophysics 641, A6", 2020, "https://doi.org/10.1051/0004-6361/201833910"),
  source("fixsen2009", "Fixsen 2009", "The Temperature of the Cosmic Microwave Background", "D. J. Fixsen, The Astrophysical Journal 707, 916", 2009, "https://arxiv.org/abs/0911.1955"),
  source("nasaWmap", "NASA: WMAP", "Wilkinson Microwave Anisotropy Probe (WMAP)", "NASA Science", 2024, "https://science.nasa.gov/mission/wmap/"),
  source("wmapInflation", "NASA: inflation", "What is the Inflation Theory?", "NASA Goddard Space Flight Center", 2010, "https://map.gsfc.nasa.gov/universe/bb_cosmo_infl.html"),
  source("guth1981", "Guth 1981", "Inflationary universe: A possible solution to the horizon and flatness problems", "A. H. Guth, Physical Review D 23, 347", 1981, "https://doi.org/10.1103/PhysRevD.23.347"),
  source("pdgBbn", "PDG: nucleosynthesis", "Big-Bang Nucleosynthesis (review)", "B. D. Fields, P. Molaro and S. Sarkar, Particle Data Group, Review of Particle Physics", 2025, "https://pdg.lbl.gov/2025/reviews/rpp2025-rev-bbang-nucleosynthesis.pdf"),
  source("pdgCosmology", "PDG: cosmology", "Big-Bang Cosmology (review)", "Particle Data Group, Review of Particle Physics", 2025, "https://pdg.lbl.gov/2025/reviews/rpp2025-rev-bbang-cosmology.pdf"),
  source("hotqcd2018", "HotQCD 2019", "The QCD crossover at zero and non-zero baryon densities from Lattice QCD", "P. Steinbrecher for the HotQCD Collaboration, Nuclear Physics A 982, 847", 2019, "https://arxiv.org/abs/1807.05607"),
  source("donofrio2016", "D'Onofrio & Rummukainen 2016", "The Standard Model cross-over on the lattice", "M. D'Onofrio and K. Rummukainen, Physical Review D 93, 025003", 2016, "https://arxiv.org/abs/1508.07161"),
  source("cernLhc", "CERN: LHC", "The Large Hadron Collider", "CERN", 2024, "https://home.cern/science/accelerators/large-hadron-collider"),
  source("codata2018", "CODATA 2018", "CODATA recommended values of the fundamental physical constants: 2018", "E. Tiesinga et al., Reviews of Modern Physics 93, 025010", 2021, "https://doi.org/10.1103/RevModPhys.93.025010"),
  source("davis2004", "Davis & Lineweaver 2004", "Expanding Confusion: Common Misconceptions of Cosmological Horizons and the Superluminal Expansion of the Universe", "T. M. Davis and C. H. Lineweaver, Publications of the Astronomical Society of Australia 21, 97", 2004, "https://arxiv.org/abs/astro-ph/0310808"),
  source("webbDistant", "NASA: Webb 2026", "NASA Webb Pushes Boundaries of Observable Universe Closer to Big Bang", "NASA Science", 2026, "https://science.nasa.gov/missions/webb/nasa-webb-pushes-boundaries-of-observable-universe-closer-to-big-bang/"),
  source("nasaUniverse", "NASA: Universe", "Universe: overview", "NASA Science", 2024, "https://science.nasa.gov/universe/overview/"),
]);

export const SOURCE_IDS = Object.freeze(SOURCES.map((s) => s.id));
export const getSource = (id) => SOURCES.find((s) => s.id === id) ?? null;

/** True for an https link without credentials: the only kind of URL the page turns into a link. */
export function isSafeUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && parsed.username === "" && parsed.password === "";
  } catch {
    return false;
  }
}
