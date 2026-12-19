// The sources behind every date and number on the page. Titles stay in their original language.
// Every timeline entry, the milestone chart, the methods section and the quiz point to these ids,
// and the sources section lists them all. Pure data.

const ads = (bibcode) => `https://ui.adsabs.harvard.edu/abs/${encodeURIComponent(bibcode)}/abstract`;
const doi = (id) => `https://doi.org/${id}`;
// short: the label shown where an entry refers to the source.
const source = (id, short, title, publisher, year, url) => Object.freeze({ id, short, title, publisher, year, url });

export const SOURCES = Object.freeze([
  source("wolszczan1992", "Wolszczan & Frail 1992", "A planetary system around the millisecond pulsar PSR1257 + 12", "A. Wolszczan, D. A. Frail, Nature 355, 145", 1992, doi("10.1038/355145a0")),
  source("wolszczan1994", "Wolszczan 1994", "Confirmation of Earth-Mass Planets Orbiting the Millisecond Pulsar PSR B1257+12", "A. Wolszczan, Science 264, 538", 1994, doi("10.1126/science.264.5158.538")),
  source("mayor1995", "Mayor & Queloz 1995", "A Jupiter-mass companion to a solar-type star", "M. Mayor, D. Queloz, Nature 378, 355", 1995, doi("10.1038/378355a0")),
  source("nobel2019", "Nobel Prize 2019", "The Nobel Prize in Physics 2019", "NobelPrize.org", 2019, "https://www.nobelprize.org/prizes/physics/2019/summary/"),
  source("butler1996", "Butler & Marcy 1996", "A Planet Orbiting 47 Ursae Majoris", "R. P. Butler, G. W. Marcy, The Astrophysical Journal Letters 464, L153", 1996, ads("1996ApJ...464L.153B")),
  source("butler1999", "Butler et al. 1999", "Evidence for Multiple Companions to υ Andromedae", "R. P. Butler et al., The Astrophysical Journal 526, 916", 1999, ads("1999ApJ...526..916B")),
  source("charbonneau2000", "Charbonneau et al. 2000", "Detection of Planetary Transits Across a Sun-like Star", "D. Charbonneau et al., The Astrophysical Journal Letters 529, L45", 2000, ads("2000ApJ...529L..45C")),
  source("charbonneau2002", "Charbonneau et al. 2002", "Detection of an Extrasolar Planet Atmosphere", "D. Charbonneau et al., The Astrophysical Journal 568, 377", 2002, ads("2002ApJ...568..377C")),
  source("konacki2003", "Konacki et al. 2003", "An extrasolar planet that transits the disk of its parent star", "M. Konacki et al., Nature 421, 507", 2003, doi("10.1038/nature01379")),
  source("bond2004", "Bond et al. 2004", "OGLE 2003-BLG-235/MOA 2003-BLG-53: A Planetary Microlensing Event", "I. A. Bond et al., The Astrophysical Journal Letters 606, L155", 2004, ads("2004ApJ...606L.155B")),
  source("chauvin2004", "Chauvin et al. 2004", "A giant planet candidate near a young brown dwarf", "G. Chauvin et al., Astronomy & Astrophysics 425, L29", 2004, ads("2004A&A...425L..29C")),
  source("deming2005", "Deming et al. 2005", "Infrared radiation from an extrasolar planet", "D. Deming et al., Nature 434, 740", 2005, doi("10.1038/nature03507")),
  source("beaulieu2006", "Beaulieu et al. 2006", "Discovery of a cool planet of 5.5 Earth masses through gravitational microlensing", "J.-P. Beaulieu et al., Nature 439, 437", 2006, doi("10.1038/nature04441")),
  source("esaCorot", "ESA: CoRoT", "COROT", "European Space Agency (ESA)", 2013, "https://www.esa.int/Science_Exploration/Space_Science/COROT"),
  source("knutson2007", "Knutson et al. 2007", "A map of the day–night contrast of the extrasolar planet HD 189733b", "H. A. Knutson et al., Nature 447, 183", 2007, doi("10.1038/nature05782")),
  source("marois2008", "Marois et al. 2008", "Direct Imaging of Multiple Planets Orbiting the Star HR 8799", "C. Marois et al., Science 322, 1348", 2008, doi("10.1126/science.1166585")),
  source("kalas2008", "Kalas et al. 2008", "Optical Images of an Exosolar Planet 25 Light-Years from Earth", "P. Kalas et al., Science 322, 1345", 2008, doi("10.1126/science.1166609")),
  source("leger2009", "Léger et al. 2009", "Transiting exoplanets from the CoRoT space mission. VIII. CoRoT-7b: the first super-Earth with measured radius", "A. Léger et al., Astronomy & Astrophysics 506, 287", 2009, ads("2009A&A...506..287L")),
  source("nasaKepler", "NASA: Kepler", "Kepler / K2", "NASA Science", 2024, "https://science.nasa.gov/mission/kepler/"),
  source("vogt2010", "Vogt et al. 2010", "The Lick-Carnegie Exoplanet Survey: A 3.1 M⊕ Planet in the Habitable Zone of the Nearby M3V Star Gliese 581", "S. S. Vogt et al., The Astrophysical Journal 723, 954", 2010, ads("2010ApJ...723..954V")),
  source("robertson2014", "Robertson et al. 2014", "Stellar activity masquerading as planets in the habitable zone of the M dwarf Gliese 581", "P. Robertson et al., Science 345, 440", 2014, doi("10.1126/science.1253253")),
  source("doyle2011", "Doyle et al. 2011", "Kepler-16: A Transiting Circumbinary Planet", "L. R. Doyle et al., Science 333, 1602", 2011, doi("10.1126/science.1210923")),
  source("borucki2012", "Borucki et al. 2012", "Kepler-22b: A 2.4 Earth-radius Planet in the Habitable Zone of a Sun-like Star", "W. J. Borucki et al., The Astrophysical Journal 745, 120", 2012, ads("2012ApJ...745..120B")),
  source("fressin2012", "Fressin et al. 2012", "Two Earth-sized planets orbiting Kepler-20", "F. Fressin et al., Nature 482, 195", 2012, doi("10.1038/nature10780")),
  source("dumusque2012", "Dumusque et al. 2012", "An Earth-mass planet orbiting α Centauri B", "X. Dumusque et al., Nature 491, 207", 2012, doi("10.1038/nature11572")),
  source("rajpaul2016", "Rajpaul et al. 2016", "Ghost in the time series: no planet for Alpha Cen B", "V. Rajpaul, S. Aigrain, S. Roberts, Monthly Notices of the Royal Astronomical Society 456, L6", 2016, ads("2016MNRAS.456L...6R")),
  source("rowe2014", "Rowe et al. 2014", "Validation of Kepler's Multiple Planet Candidates. III. Light Curve Analysis and Announcement of Hundreds of New Multi-planet Systems", "J. F. Rowe et al., The Astrophysical Journal 784, 45", 2014, ads("2014ApJ...784...45R")),
  source("quintana2014", "Quintana et al. 2014", "An Earth-Sized Planet in the Habitable Zone of a Cool Star", "E. V. Quintana et al., Science 344, 277", 2014, doi("10.1126/science.1249403")),
  source("macintosh2015", "Macintosh et al. 2015", "Discovery and spectroscopy of the young jovian planet 51 Eri b with the Gemini Planet Imager", "B. Macintosh et al., Science 350, 64", 2015, doi("10.1126/science.aac5891")),
  source("jenkins2015", "Jenkins et al. 2015", "Discovery and Validation of Kepler-452b: A 1.6 R⊕ Super Earth Exoplanet in the Habitable Zone of a G2 Star", "J. M. Jenkins et al., The Astronomical Journal 150, 56", 2015, ads("2015AJ....150...56J")),
  source("morton2016", "Morton et al. 2016", "False Positive Probabilities for all Kepler Objects of Interest: 1284 Newly Validated Planets and 428 Likely False Positives", "T. D. Morton et al., The Astrophysical Journal 822, 86", 2016, ads("2016ApJ...822...86M")),
  source("anglada2016", "Anglada-Escudé et al. 2016", "A terrestrial planet candidate in a temperate orbit around Proxima Centauri", "G. Anglada-Escudé et al., Nature 536, 437", 2016, doi("10.1038/nature19106")),
  source("gillon2016", "Gillon et al. 2016", "Temperate Earth-sized planets transiting a nearby ultracool dwarf star", "M. Gillon et al., Nature 533, 221", 2016, doi("10.1038/nature17448")),
  source("gillon2017", "Gillon et al. 2017", "Seven temperate terrestrial planets around the nearby ultracool dwarf star TRAPPIST-1", "M. Gillon et al., Nature 542, 456", 2017, doi("10.1038/nature21360")),
  source("gaudi2017", "Gaudi et al. 2017", "A giant planet undergoing extreme-ultraviolet irradiation by its hot massive-star host", "B. S. Gaudi et al., Nature 546, 514", 2017, doi("10.1038/nature22392")),
  source("nasaTess", "NASA: TESS", "TESS (Transiting Exoplanet Survey Satellite)", "NASA Science", 2024, "https://science.nasa.gov/mission/tess/"),
  source("ribas2018", "Ribas et al. 2018", "A candidate super-Earth planet orbiting near the snow line of Barnard's star", "I. Ribas et al., Nature 563, 365", 2018, doi("10.1038/s41586-018-0677-y")),
  source("lubin2021", "Lubin et al. 2021", "Stellar Activity Manifesting at a One-year Alias Explains Barnard b as a False Positive", "J. Lubin et al., The Astronomical Journal 162, 61", 2021, ads("2021AJ....162...61L")),
  source("keppler2018", "Keppler et al. 2018", "Discovery of a planetary-mass companion within the gap of the transition disk around PDS 70", "M. Keppler et al., Astronomy & Astrophysics 617, A44", 2018, ads("2018A&A...617A..44K")),
  source("ipac4000", "IPAC 2019", "Exoplanet Count Hits 4,000", "Caltech/IPAC, NASA Exoplanet Science Institute", 2019, "https://www.ipac.caltech.edu/news/exoplanet-count-hits-4000"),
  source("gilbert2020", "Gilbert et al. 2020", "The First Habitable-zone Earth-sized Planet from TESS. I. Validation of the TOI-700 System", "E. A. Gilbert et al., The Astronomical Journal 160, 116", 2020, ads("2020AJ....160..116G")),
  source("esaCheops", "ESA: Cheops", "Cheops", "European Space Agency (ESA)", 2024, "https://www.esa.int/Science_Exploration/Space_Science/Cheops"),
  source("gaspar2020", "Gáspár & Rieke 2020", "New HST data and modeling reveal a massive planetesimal collision around Fomalhaut", "A. Gáspár, G. H. Rieke, Proceedings of the National Academy of Sciences 117, 9712", 2020, doi("10.1073/pnas.1912506117")),
  source("vanderburg2020", "Vanderburg et al. 2020", "A giant planet candidate transiting a white dwarf", "A. Vanderburg et al., Nature 585, 363", 2020, doi("10.1038/s41586-020-2713-y")),
  source("nasaWebb", "NASA: Webb", "James Webb Space Telescope", "NASA Science", 2024, "https://science.nasa.gov/mission/webb/"),
  source("jpl5000", "NASA/JPL 2022", "Cosmic Milestone: NASA Confirms 5,000 Exoplanets", "NASA Jet Propulsion Laboratory", 2022, "https://www.jpl.nasa.gov/news/cosmic-milestone-nasa-confirms-5000-exoplanets"),
  source("jwstErs2023", "JWST ERS Team 2023", "Identification of carbon dioxide in an exoplanet atmosphere", "JWST Transiting Exoplanet Community Early Release Science Team, Nature 614, 649", 2023, doi("10.1038/s41586-022-05269-w")),
  source("tsai2023", "Tsai et al. 2023", "Photochemically produced SO2 in the atmosphere of WASP-39b", "S.-M. Tsai et al., Nature 617, 483", 2023, doi("10.1038/s41586-023-05902-2")),
  source("carter2023", "Carter et al. 2023", "The JWST Early Release Science Program for Direct Observations of Exoplanetary Systems I: High-contrast Imaging of the Exoplanet HIP 65426 b from 2 to 16 μm", "A. L. Carter et al., The Astrophysical Journal Letters 951, L20", 2023, ads("2023ApJ...951L..20C")),
  source("esaLhs475", "ESA 2023", "Exoplanet LHS 475 b NIRSpec transmission spectrum", "European Space Agency (ESA)", 2023, "https://www.esa.int/ESA_Multimedia/Images/2023/01/Exoplanet_LHS_475_b_NIRSpec_transmission_spectrum"),
  source("greene2023", "Greene et al. 2023", "Thermal emission from the Earth-sized exoplanet TRAPPIST-1 b using JWST", "T. P. Greene et al., Nature 618, 39", 2023, doi("10.1038/s41586-023-05951-7")),
  source("zieba2023", "Zieba et al. 2023", "No thick carbon dioxide atmosphere on the rocky exoplanet TRAPPIST-1 c", "S. Zieba et al., Nature 620, 746", 2023, doi("10.1038/s41586-023-06232-z")),
  source("madhu2023", "Madhusudhan et al. 2023", "Carbon-bearing Molecules in a Possible Hycean Atmosphere", "N. Madhusudhan et al., The Astrophysical Journal Letters 956, L13", 2023, ads("2023ApJ...956L..13M")),
  source("jpl55cnc", "NASA/JPL 2024", "NASA's Webb Hints at Possible Atmosphere Surrounding Rocky Exoplanet", "NASA Jet Propulsion Laboratory", 2024, "https://www.jpl.nasa.gov/news/nasas-webb-hints-at-possible-atmosphere-surrounding-rocky-exoplanet/"),
  source("aasnovaBarnard", "AAS Nova 2025", "Confirmed at Last: Barnard's Star Hosts Four Tiny Planets", "AAS Nova, American Astronomical Society", 2025, "https://aasnova.org/2025/03/11/confirmed-at-last-barnards-star-hosts-four-tiny-planets/"),
  source("basant2025", "Basant et al. 2025", "Four Sub-Earth Planets Orbiting Barnard's Star from MAROON-X and ESPRESSO", "R. Basant et al., The Astrophysical Journal Letters 982, L1", 2025, ads("2025ApJ...982L...1B")),
  source("stefansson2025", "Stefánsson et al. 2025", "Gaia-4b and 5b: Radial Velocity Confirmation of Gaia Astrometric Orbital Solutions Reveal a Massive Planet and a Brown Dwarf Orbiting Low-mass Stars", "G. Stefánsson et al., The Astronomical Journal (arXiv:2410.05654)", 2025, "https://arxiv.org/abs/2410.05654"),
  source("carnegieGaia4", "Carnegie 2025", "First Gaia astrometric planet discovery confirmed", "Carnegie Science", 2025, "https://carnegiescience.edu/news/first-gaia-astrometric-planet-discovery-confirmed"),
  source("madhu2025", "Madhusudhan et al. 2025", "New Constraints on DMS and DMDS in the Atmosphere of K2-18 b from JWST MIRI", "N. Madhusudhan et al., The Astrophysical Journal Letters 983, L40", 2025, ads("2025ApJ...983L..40M")),
  source("luque2025", "Luque et al. 2025", "Insufficient evidence for DMS and DMDS in the atmosphere of K2-18 b", "R. Luque et al., Astronomy & Astrophysics (arXiv:2505.13407)", 2025, "https://arxiv.org/abs/2505.13407"),
  source("schmidt2025", "Schmidt et al. 2025", "A Comprehensive Reanalysis of K2-18 b's JWST NIRISS+NIRSpec Transmission Spectrum", "S. P. Schmidt et al. (arXiv:2501.18477)", 2025, "https://arxiv.org/abs/2501.18477"),
  source("jpl6000", "NASA/JPL 2025", "NASA's Tally of Planets Outside Our Solar System Reaches 6,000", "NASA Jet Propulsion Laboratory", 2025, "https://www.jpl.nasa.gov/news/nasas-tally-of-planets-outside-our-solar-system-reaches-6000/"),
  source("eso2604", "ESO 2026a", "Two planets forming around young star WISPIT 2 (eso2604)", "European Southern Observatory (ESO)", 2026, "https://www.eso.org/public/news/eso2604/"),
  source("archiveNews", "NASA Exoplanet Archive news", "Exoplanet Archive News", "NASA Exoplanet Science Institute, Caltech/IPAC", 2026, "https://exoplanetarchive.ipac.caltech.edu/docs/exonews_archive.html"),
  source("eso2609", "ESO 2026b", "Faintest planet ever imaged from Earth found after more than 10 years of hide-and-seek (eso2609)", "European Southern Observatory (ESO)", 2026, "https://www.eso.org/public/news/eso2609/"),
  source("nasaElias", "NASA 2026", "Newfound Baby Planet Smashes Record for Youngest Known World", "NASA Science", 2026, "https://science.nasa.gov/universe/newfound-baby-planet-smashes-record-for-youngest-known-world/"),
  source("tess1000", "Astrobiology 2026", "More Than One Thousand TESS Planets", "Astrobiology.com (NASA Exoplanet Archive update)", 2026, "https://astrobiology.com/2026/10/09/more-than-one-thousand-tess-planets/"),
  source("nasaMethods", "NASA: ways to find", "Ways to Find a Planet", "NASA Science", 2024, "https://science.nasa.gov/exoplanets/how-we-find-and-characterize/"),
]);

export const SOURCE_IDS = Object.freeze(SOURCES.map((s) => s.id));
const BY_ID = new Map(SOURCES.map((s) => [s.id, s]));
export const getSource = (id) => BY_ID.get(id) ?? null;

/** Only plain https links are ever put on the page. */
export function isSafeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}
