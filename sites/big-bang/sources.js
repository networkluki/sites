// The sources behind the numbers and dates on the page. Titles stay in their original language.
// Every figure, demo and milestone points to one or more of these ids, and the sources section
// lists them all. Links open in the same tab. Pure data.

// short: the label used where a figure refers to the source.
const source = (id, short, title, publisher, year, url) => Object.freeze({ id, short, title, publisher, year, url });

export const SOURCES = Object.freeze([
  source("planck2018", "Planck Collaboration 2020", "Planck 2018 results. VI. Cosmological parameters", "Planck Collaboration, Astronomy & Astrophysics 641, A6", 2020, "https://doi.org/10.1051/0004-6361/201833910"),
  source("planck2013", "ESA 2013", "Planck reveals an almost perfect Universe", "European Space Agency (ESA)", 2013, "https://www.esa.int/For_Media/Press_Releases/Planck_reveals_an_almost_perfect_Universe"),
  source("esaPlanck", "ESA: Planck", "Planck: mission overview", "European Space Agency (ESA)", 2018, "https://www.esa.int/Science_Exploration/Space_Science/Planck"),
  source("fixsen2009", "Fixsen 2009", "The Temperature of the Cosmic Microwave Background", "D. J. Fixsen, The Astrophysical Journal 707, 916", 2009, "https://arxiv.org/abs/0911.1955"),
  source("wmap9", "Hinshaw et al. 2013", "Nine-year Wilkinson Microwave Anisotropy Probe (WMAP) Observations: Cosmological Parameter Results", "G. Hinshaw et al., The Astrophysical Journal Supplement Series 208, 19", 2013, "https://arxiv.org/abs/1212.5226"),
  source("nasaWmap", "NASA: WMAP", "Wilkinson Microwave Anisotropy Probe (WMAP)", "NASA Science", 2024, "https://science.nasa.gov/mission/wmap/"),
  source("wmapInflation", "NASA: inflation", "What is the Inflation Theory?", "NASA Goddard Space Flight Center", 2010, "https://map.gsfc.nasa.gov/universe/bb_cosmo_infl.html"),
  source("riess2022", "Riess et al. 2022", "A Comprehensive Measurement of the Local Value of the Hubble Constant with 1 km s⁻¹ Mpc⁻¹ Uncertainty from the Hubble Space Telescope and the SH0ES Team", "A. G. Riess et al., The Astrophysical Journal Letters 934, L7", 2022, "https://doi.org/10.3847/2041-8213/ac5c5b"),
  source("friedmann1922", "Friedmann 1922", "Über die Krümmung des Raumes", "A. Friedmann, Zeitschrift für Physik 10, 377", 1922, "https://doi.org/10.1007/BF01332580"),
  source("lemaitre1927", "Lemaître 1927", "Un Univers homogène de masse constante et de rayon croissant rendant compte de la vitesse radiale des nébuleuses extra-galactiques", "G. Lemaître, Annales de la Société Scientifique de Bruxelles A47, 49", 1927, "https://ui.adsabs.harvard.edu/abs/1927ASSB...47...49L/abstract"),
  source("hubble1929", "Hubble 1929", "A Relation between Distance and Radial Velocity among Extra-Galactic Nebulae", "E. Hubble, Proceedings of the National Academy of Sciences 15, 168", 1929, "https://ui.adsabs.harvard.edu/abs/1929PNAS...15..168H/abstract"),
  source("lemaitre1931", "Lemaître 1931", "The Beginning of the World from the Point of View of Quantum Theory", "G. Lemaître, Nature 127, 706", 1931, "https://doi.org/10.1038/127706b0"),
  source("iau2018", "IAU 2018", "IAU members vote to recommend renaming the Hubble law as the Hubble–Lemaître law", "International Astronomical Union, press release iau1812", 2018, "https://www.iau.org/news/pressreleases/detail/iau1812/"),
  source("abg1948", "Alpher, Bethe & Gamow 1948", "The Origin of Chemical Elements", "R. A. Alpher, H. Bethe and G. Gamow, Physical Review 73, 803", 1948, "https://doi.org/10.1103/PhysRev.73.803"),
  source("peebles2014", "Peebles 2014", "Discovery of the Hot Big Bang: What happened in 1948", "P. J. E. Peebles, The European Physical Journal H 39, 205", 2014, "https://arxiv.org/abs/1310.2146"),
  source("kragh2024", "Kragh 2024", "How the Big Bang got its name", "H. Kragh, Nature (essay)", 2024, "https://doi.org/10.1038/d41586-024-00894-z"),
  source("penzias1965", "Penzias & Wilson 1965", "A Measurement of Excess Antenna Temperature at 4080 Mc/s", "A. A. Penzias and R. W. Wilson, The Astrophysical Journal 142, 419", 1965, "https://ui.adsabs.harvard.edu/abs/1965ApJ...142..419P/abstract"),
  source("nobel1978", "Nobel Prize 1978", "The Nobel Prize in Physics 1978", "Nobel Prize Outreach", 1978, "https://www.nobelprize.org/prizes/physics/1978/summary/"),
  source("nobel2006", "Nobel Prize 2006", "The Nobel Prize in Physics 2006", "Nobel Prize Outreach", 2006, "https://www.nobelprize.org/prizes/physics/2006/summary/"),
  source("nobel2011", "Nobel Prize 2011", "The Nobel Prize in Physics 2011", "Nobel Prize Outreach", 2011, "https://www.nobelprize.org/prizes/physics/2011/summary/"),
  source("cobe", "NASA: COBE", "Cosmic Background Explorer (COBE)", "NASA, Legacy Archive for Microwave Background Data Analysis (LAMBDA)", 2024, "https://lambda.gsfc.nasa.gov/product/cobe/"),
  source("guth1981", "Guth 1981", "Inflationary universe: A possible solution to the horizon and flatness problems", "A. H. Guth, Physical Review D 23, 347", 1981, "https://doi.org/10.1103/PhysRevD.23.347"),
  source("pdgBbn", "PDG: nucleosynthesis", "Big-Bang Nucleosynthesis (review)", "B. D. Fields, P. Molaro and S. Sarkar, Particle Data Group, Review of Particle Physics", 2025, "https://pdg.lbl.gov/2025/reviews/rpp2025-rev-bbang-nucleosynthesis.pdf"),
  source("pdgCosmology", "PDG: cosmology", "Big-Bang Cosmology (review)", "Particle Data Group, Review of Particle Physics", 2025, "https://pdg.lbl.gov/2025/reviews/rpp2025-rev-bbang-cosmology.pdf"),
  source("pdgConstants", "PDG: constants", "Astrophysical Constants and Parameters", "Particle Data Group, Review of Particle Physics", 2022, "https://pdg.lbl.gov/2022/reviews/rpp2022-rev-astrophysical-constants.pdf"),
  source("hotqcd2018", "HotQCD 2019", "The QCD crossover at zero and non-zero baryon densities from Lattice QCD", "P. Steinbrecher for the HotQCD Collaboration, Nuclear Physics A 982, 847", 2019, "https://arxiv.org/abs/1807.05607"),
  source("donofrio2016", "D'Onofrio & Rummukainen 2016", "The Standard Model cross-over on the lattice", "M. D'Onofrio and K. Rummukainen, Physical Review D 93, 025003", 2016, "https://arxiv.org/abs/1508.07161"),
  source("cernLhc", "CERN: LHC", "The Large Hadron Collider", "CERN", 2024, "https://home.cern/science/accelerators/large-hadron-collider"),
  source("codata2018", "CODATA 2018", "CODATA recommended values of the fundamental physical constants: 2018", "E. Tiesinga et al., Reviews of Modern Physics 93, 025010", 2021, "https://doi.org/10.1103/RevModPhys.93.025010"),
  source("iau2015b2", "IAU 2015 B2", "IAU 2015 Resolution B2 on Recommended Zero Points for the Absolute and Apparent Bolometric Magnitude Scales", "International Astronomical Union (E. E. Mamajek et al.)", 2015, "https://arxiv.org/abs/1510.06262"),
  source("iau2015b3", "IAU 2015 B3", "Nominal Values for Selected Solar and Planetary Quantities: IAU 2015 Resolution B3", "A. Prša et al., The Astronomical Journal 152, 41", 2016, "https://doi.org/10.3847/0004-6256/152/2/41"),
  source("nistHydrogen", "NIST: hydrogen", "Handbook of Basic Atomic Spectroscopic Data: Hydrogen, strong lines", "National Institute of Standards and Technology (NIST)", 2005, "https://physics.nist.gov/PhysRefData/Handbook/Tables/hydrogentable2.htm"),
  source("davis2004", "Davis & Lineweaver 2004", "Expanding Confusion: Common Misconceptions of Cosmological Horizons and the Superluminal Expansion of the Universe", "T. M. Davis and C. H. Lineweaver, Publications of the Astronomical Society of Australia 21, 97", 2004, "https://arxiv.org/abs/astro-ph/0310808"),
  source("connelly2012", "Connelly et al. 2012", "The Absolute Chronology and Thermal Processing of Solids in the Solar Protoplanetary Disk", "J. N. Connelly et al., Science 338, 651", 2012, "https://doi.org/10.1126/science.1226919"),
  source("webbLaunch", "NASA: Webb launch", "Webb: launch", "NASA Science", 2021, "https://science.nasa.gov/mission/webb/launch/"),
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
