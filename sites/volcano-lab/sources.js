// Sources: [id, title, publisher, url, how]. how: "excerpt" when only a search excerpt could be read while
// the page was made, "memory" when the entry is a pointer whose text was not seen.
const ROWS = [
  ["grd", "Viscosity of magmatic liquids: a model (Giordano, Russell & Dingwell 2008)", "Earth and Planetary Science Letters; tutorial at the University of British Columbia", "https://www.eoas.ubc.ca/~krussell/VISCOSITY/grdViscosity.html", "excerpt"],
  ["lemaitre", "The chemical variability of some common igneous rocks (Le Maitre 1976)", "Journal of Petrology", "https://doi.org/10.1093/petrology/17.4.589", "memory"],
  ["sparks78", "The dynamics of bubble formation and growth in magmas (Sparks 1978)", "Journal of Volcanology and Geothermal Research", "https://doi.org/10.1016/0377-0273(78)90002-1", "memory"],
  ["woodsbower", "The decompression of volcanic jets in a crater during explosive volcanic eruptions (Woods & Bower 1995)", "Earth and Planetary Science Letters; Caltech library", "https://authors.library.caltech.edu/107720", "excerpt"],
  ["cassidy", "Controls on explosive-effusive volcanic eruption styles (Cassidy et al. 2018)", "Nature Communications", "https://www.nature.com/articles/s41467-018-05293-3", "excerpt"],
  ["parfitt", "Explosive volcanic eruptions IX: the transition between Hawaiian-style lava fountaining and Strombolian activity (Parfitt & Wilson 1995)", "Geophysical Journal International", "https://doi.org/10.1111/j.1365-246X.1995.tb03523.x", "excerpt"],
  ["mastin", "A multidisciplinary effort to assign realistic source parameters to models of volcanic ash-cloud transport and dispersion (Mastin et al. 2009)", "Journal of Volcanology and Geothermal Research; USGS", "https://pages.mtu.edu/~raman/papers/MastinetalJVGR09.pdf", "excerpt"],
  ["degruyter", "Improving on mass flow rate estimates of volcanic eruptions (Degruyter & Bonadonna 2012)", "Geophysical Research Letters", "https://doi.org/10.1029/2012GL052566", "excerpt"],
  ["ucsb", "How volcanoes erupt: eruption columns and their collapse", "University of California, Santa Barbara", "https://volcanology.geol.ucsb.edu/erupt.htm", "excerpt"],
  ["wetdry", "Magmatic versus phreatomagmatic fragmentation: Absence of evidence is not evidence of absence (White & Valentine 2016)", "Geosphere", "https://pubs.geoscienceworld.org/gsa/geosphere/article/12/5/1478/189705/magmatic-versus-phreatomagmatic-fragmentation", "excerpt"],
  ["calvari", "Formation of lava tubes and extensive flow field during the 1991–1993 eruption of Mount Etna (Calvari & Pinkerton 1998)", "Journal of Geophysical Research", "https://doi.org/10.1029/97JB03388", "memory"],
  ["huppert", "The propagation of two-dimensional and axisymmetric viscous gravity currents over a rigid horizontal surface (Huppert 1982)", "Journal of Fluid Mechanics", "https://doi.org/10.1017/S0022112082001797", "memory"],
  ["carey", "Influence of particle aggregation on deposition of distal tephra from the May 18, 1980, eruption of Mount St. Helens volcano (Carey & Sigurdsson 1982)", "Journal of Geophysical Research", "https://ui.adsabs.harvard.edu/abs/1982JGR....87.7061C", "excerpt"],
  ["laharz", "Objective delineation of lahar-inundation hazard zones (Iverson, Schilling & Vallance 1998)", "USGS / Geological Society of America Bulletin", "https://pubs.usgs.gov/publication/70226932", "excerpt"],
  ["hayashi", "A comparison of pyroclastic flow and debris avalanche mobility (Hayashi & Self 1992)", "Journal of Geophysical Research", "https://doi.org/10.1029/92JB00173", "excerpt"],
  ["newhall", "The Volcanic Explosivity Index (VEI) (Newhall & Self 1982)", "Journal of Geophysical Research", "https://doi.org/10.1029/JC087iC02p01231", "memory"],
  ["veiusgs", "Volcanic Explosivity Index in USGS Volcano Hazards glossary and questions about supervolcanoes", "U.S. Geological Survey", "https://www.usgs.gov/volcanoes/yellowstone/questions-about-supervolcanoes", "excerpt"],
  ["fourplinian", "Eruption columns and rates of four large Plinian eruptions, in papers by Carey, Sigurdsson, Williams and Self", "Read through search excerpts of several papers", "https://volcano.oregonstate.edu/case-studies", "excerpt"],
  ["tamboravolume", "New estimates of the 1815 Tambora eruption volume (Kandlbauer & Sparks 2014)", "Journal of Volcanology and Geothermal Research", "https://www.sciencedirect.com/science/article/abs/pii/S0377027314002601", "excerpt"],
  ["pinatubo", "Fire and Mud: Eruptions and Lahars of Mount Pinatubo, Philippines", "U.S. Geological Survey / University of Washington Press", "https://pubs.usgs.gov/pinatubo/self/", "excerpt"],
  ["novarupta", "The plinian eruptions of 1912 at Novarupta, Katmai National Park, Alaska (Fierstein & Hildreth 1992)", "Bulletin of Volcanology", "https://link.springer.com/article/10.1007/BF00430778", "excerpt"],
  ["vesuvius", "Temporal variations in column height and magma discharge rate during the 79 A.D. eruption of Vesuvius (Carey & Sigurdsson 1987)", "Geological Society of America Bulletin", "https://pubs.geoscienceworld.org/gsa/gsabulletin/article-abstract/99/2/303/203275/Temporal-variations-in-column-height-and-magma", "excerpt"],
  ["helensash", "Mount St. Helens, with reports on the 1980 eruption", "Global Volcanism Program, Smithsonian Institution", "https://volcano.si.edu/volcano.cfm?vn=321050", "excerpt"],
  ["grimsvotn", "Grímsvötn 2011: plume heights and volume of the May eruption", "Global Volcanism Program, Smithsonian Institution, and search excerpts of papers", "https://volcano.si.edu/volcano.cfm?vn=373010", "excerpt"],
  ["cordoncaulle", "Dynamics of wind-affected volcanic plumes: the example of the 2011 Cordón Caulle eruption, Chile (Bonadonna et al. 2015)", "Journal of Geophysical Research: Solid Earth", "https://agupubs.onlinelibrary.wiley.com/doi/10.1002/2014jb011478", "excerpt"],
  ["hekla", "Hekla, with the eruption of 2000", "Global Volcanism Program, Smithsonian Institution", "https://volcano.si.edu/volcano.cfm?vn=372070", "excerpt"],
  ["eyja", "Ash generation and distribution from the April–May 2010 eruption of Eyjafjallajökull, Iceland (Gudmundsson et al. 2012)", "Scientific Reports", "https://www.nature.com/articles/srep00572", "excerpt"],
  ["montserrat", "Soufrière Hills, Montserrat: the 88 Vulcanian explosions of 1997", "Global Volcanism Program, and search excerpts of papers", "https://volcano.si.edu/volcano.cfm?vn=360050", "excerpt"],
  ["kilaueaiki", "1959 Kīlauea Iki Eruption", "U.S. Geological Survey", "https://www.usgs.gov/volcanoes/kilauea/science/1959-kilauea-iki-eruption", "excerpt"],
  ["holuhraun", "Lava field evolution and emplacement dynamics of the 2014–2015 basaltic fissure eruption at Holuhraun, Iceland", "Journal of Volcanology and Geothermal Research", "https://www.sciencedirect.com/science/article/abs/pii/S0377027316303225", "excerpt"],
  ["lapalma", "The 2021 La Palma eruption: social dilemmas resulting from life close to an active volcano", "Geology Today", "https://onlinelibrary.wiley.com/doi/10.1111/gto.12472", "excerpt"],
  ["osuclimate", "Climate cooling: sulphur dioxide and temperature after large eruptions", "Volcano World, Oregon State University", "https://volcano.oregonstate.edu/climate-cooling", "excerpt"],
  ["usgsclimate", "Volcanoes can affect climate", "U.S. Geological Survey", "https://www.usgs.gov/programs/VHP/volcanoes-can-affect-climate", "excerpt"],
  ["samalas", "The 1257 Samalas eruption (Lombok, Indonesia): the single greatest stratospheric gas release of the Common Era (Vidal et al. 2016)", "Scientific Reports", "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5056521/", "excerpt"],
  ["tamborareview", "Tambora 1815 as a test case for high impact volcanic eruptions: Earth system effects (Raible et al. 2016)", "WIREs Climate Change", "https://wires.onlinelibrary.wiley.com/doi/full/10.1002/wcc.407", "excerpt"],
  ["toba", "The Toba eruption 74,000 years ago: volume and climate in recent papers", "Paleoceanography and Paleoclimatology, and search excerpts of other papers", "https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2023PA004823", "excerpt"],
  ["hunga", "The unexpected radiative impact of the Hunga Tonga eruption of 15th January 2022 (Sellitto et al. 2022)", "Communications Earth & Environment", "https://www.nature.com/articles/s43247-022-00618-z", "excerpt"],
  ["laki", "Atmospheric and environmental effects of the 1783–1784 Laki eruption: a review and reassessment (Thordarson & Self 2003)", "Journal of Geophysical Research", "https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2001JD002042", "excerpt"],
  ["roofs", "Volcanic ash: roof loading and building damage", "U.S. Geological Survey, Volcanic Ash Impacts & Mitigation", "https://volcanoes.usgs.gov/volcanic_ash/roof_loading.html", "excerpt"],
  ["roads", "Volcanic ash: roads, airports and critical infrastructure (Wilson et al. and Blake et al.)", "Journal of Applied Volcanology and Sustainability", "https://www.mdpi.com/2071-1050/9/8/1389", "excerpt"],
  ["farming", "Volcanic ash: agriculture, plants and animals", "U.S. Geological Survey, Volcanic Ash Impacts & Mitigation", "https://volcanoes.usgs.gov/volcanic_ash/agriculture.html", "excerpt"],
  ["aviation", "A history of ash and aviation", "UK Civil Aviation Authority", "https://www.caa.co.uk/safety-initiatives/safety-projects/volcanic-ash/a-history-of-ash-and-aviation", "excerpt"],
  ["eurocontrol", "Ash-cloud of April and May 2010: impact on air traffic", "EUROCONTROL", "https://www.eurocontrol.int/archive_download/all/node/10542", "excerpt"],
  ["phillipson", "Global volcanic unrest in the 21st century: an analysis of the first decade (Phillipson, Sobradelo & Gottsmann 2013)", "Journal of Volcanology and Geothermal Research", "https://www.sciencedirect.com/science/article/abs/pii/S0377027313002382", "excerpt"],
  ["winson", "An analysis of the issuance of volcanic alert levels during volcanic crises (Winson et al. 2014)", "Journal of Applied Volcanology", "https://link.springer.com/article/10.1186/s13617-014-0014-6", "excerpt"],
  ["campi", "The problem of volcanic unrest: the Campi Flegrei case history", "Springer", "https://link.springer.com/chapter/10.1007/978-3-642-80087-0_23", "excerpt"],
  ["guadeloupe", "Retrospective analysis of uncertain eruption precursors at La Soufrière volcano, Guadeloupe, 1975–77 (Hincks et al. 2014)", "Journal of Applied Volcanology", "https://link.springer.com/article/10.1186/2191-5040-3-3", "excerpt"],
  ["brown", "Volcanic fatalities database: analysis of volcanic threat with distance and victim classification (Brown et al. 2017)", "Journal of Applied Volcanology", "https://link.springer.com/article/10.1186/s13617-017-0067-4", "excerpt"],
  ["usgsdeaths", "Which volcanic eruptions were the deadliest?", "U.S. Geological Survey", "https://www.usgs.gov/faqs/which-volcanic-eruptions-were-deadliest", "excerpt"],
  ["osudeaths", "Deadliest eruptions", "Volcano World, Oregon State University", "https://volcano.oregonstate.edu/deadliest-eruption", "excerpt"],
  ["armero", "Volcano Watch: Lessons Learned from the Armero, Colombia Tragedy", "U.S. Geological Survey", "https://www.usgs.gov/center-news/volcano-watch-lessons-learned-armero-colombia-tragedy", "excerpt"],
  ["anak", "Modelling of the tsunami from the December 22, 2018 lateral collapse of Anak Krakatau volcano (Grilli et al. 2019)", "Scientific Reports", "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6697749/", "excerpt"],
  ["heimaey", "Lava-cooling operations during the 1973 eruption of Eldfell volcano, Heimaey", "U.S. Geological Survey, Open-File Report 97-724", "https://pubs.usgs.gov/of/1997/of97-724/", "excerpt"],
  ["paricutin", "Parícutin", "How Volcanoes Work, San Diego State University", "https://volcanoes.sdsu.edu/Paricutin.html", "excerpt"],
  ["imo", "Situation on the Reykjanes Peninsula (9 November 2026)", "Icelandic Meteorological Office", "https://en.vedur.is/about-imo/news/ground-uplift-and-magma-accumulation-continue-beneath-svartsengi", "excerpt"],
  ["grindavik", "Managing the Sundhnúkagígar–Grindavík volcanic emergency in Iceland, 2023–2026", "Natural Hazards", "https://link.springer.com/article/10.1007/s11069-026-08084-y", "excerpt"],
  ["gvp", "Volcanoes of the World and questions about them", "Global Volcanism Program, Smithsonian Institution", "https://volcano.si.edu/", "excerpt"],
  ["ocean", "How much volcanic activity is under water?", "NOAA Ocean Exploration", "https://oceanexplorer.noaa.gov/facts/mid-ocean-ridge.html", "excerpt"],
  ["yellowstone", "Is Yellowstone overdue for an eruption?", "U.S. Geological Survey", "https://www.usgs.gov/faqs/yellowstone-overdue-eruption-when-will-yellowstone-erupt", "excerpt"],
  ["co2", "Volcanic versus anthropogenic carbon dioxide (Gerlach 2011)", "Eos; U.S. Geological Survey", "https://pubs.usgs.gov/publication/70036496", "excerpt"],
  ["ashfall", "Volcanic ash: what to do before, during and after ashfall", "U.S. Geological Survey", "https://volcanoes.usgs.gov/volcanic_ash/protecting_against_ash.html", "excerpt"],
  ["cdc", "Safety guidelines: during a volcanic eruption", "U.S. Centers for Disease Control and Prevention", "https://www.cdc.gov/volcanoes/safety/protecting-yourself-during-a-volcanic-eruption-safety.html", "excerpt"],
  ["krisinfo", "Krisinformation.se: emergency information from Swedish authorities", "Swedish authorities", "https://www.krisinformation.se/", "memory"],
];
export const SOURCES = Object.freeze(ROWS.map(([id, title, publisher, url, how]) => Object.freeze({ id, title, publisher, url, how })));
export const SOURCE_IDS = Object.freeze(SOURCES.map((s) => s.id));
export const getSource = (id) => SOURCES.find((s) => s.id === id) ?? null;
/** What the simulator and the map build on. */
export const MODEL_SOURCES = Object.freeze(["grd", "lemaitre", "sparks78", "woodsbower", "cassidy", "parfitt", "mastin", "degruyter", "ucsb", "wetdry", "calvari", "huppert"]);
export const MAP_SOURCES = Object.freeze(["carey", "laharz", "hayashi", "roofs", "roads", "farming", "aviation"]);
export const VEI_SOURCES = Object.freeze(["newhall", "veiusgs", "osuclimate", "usgsclimate", "tamborareview", "samalas", "hunga", "toba"]);

/** Only plain https links without credentials may become links on the page. */
export function isSafeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}
