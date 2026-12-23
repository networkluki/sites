// Sources: [id, title, publisher, url, how]. how: "read" when the data file or text was read in full while
// the page was made, "excerpt" when only a search excerpt could be read, "memory" when the entry is a
// pointer that was not opened.
const ROWS = [
  ["morvel", "Geologically current motion of 56 plates relative to the no-net-rotation reference frame (NNR-MORVEL56), table 1, as three data files that agree", "Argus, Gordon & DeMets, Geochemistry, Geophysics, Geosystems 12 (2011)", "https://doi.org/10.1029/2011GC003751", "read"],
  ["pb2002", "PB2002, an updated digital model of plate boundaries (2003). GeoJSON edition by Hugo Ahlenius, Nordpil and Peter Bird, Open Data Commons Attribution Licence", "Peter Bird; Hugo Ahlenius, Nordpil", "https://github.com/fraxen/tectonicplates", "read"],
  ["paleomap", "PALEOMAP plate model, rotation file (2016), as distributed with the GPlates tutorials", "C. R. Scotese; EarthByte", "https://github.com/GPlates/pygplates-tutorials", "read"],
  ["naturalearth", "Natural Earth land, 1:110m: only used to check our own outlines", "Natural Earth", "https://www.naturalearthdata.com/", "read"],
  ["usgs20", "20 largest earthquakes in the world since 1900", "U.S. Geological Survey", "https://www.usgs.gov/programs/earthquake-hazards/science/20-largest-earthquakes-world-1900", "excerpt"],
  ["sumatra", "Indian Ocean tsunami remembered: scientists reflect on the 2004 Indian Ocean that killed thousands", "U.S. Geological Survey", "https://www.usgs.gov/news/featured-story/indian-ocean-tsunami-remembered-scientists-reflect-2004-indian-ocean-killed", "excerpt"],
  ["tohoku", "M 9.1, 2011 Great Tohoku Earthquake, Japan", "U.S. Geological Survey", "https://earthquake.usgs.gov/earthquakes/eventpage/official20110311054624120_30", "excerpt"],
  ["kamchatka", "Earthquake of magnitude M 8.8 in Kamchatka", "GFZ Helmholtz Centre for Geosciences", "https://www.gfz.de/en/press/news/details/erdbeben-der-staerke-m-88-in-kamtschatka", "excerpt"],
  ["sf1906", "1906 Earthquake", "Berkeley Seismology Lab", "https://earthquakes.berkeley.edu/eqInfo/1906_quake.html", "excerpt"],
  ["nepal", "M 7.8 Nepal Earthquake, 2015: A Small Push to Mt. Everest", "U.S. Geological Survey", "https://www.usgs.gov/programs/earthquake-hazards/science/m78-nepal-earthquake-2015-small-push-mt-everest", "excerpt"],
  ["turkey", "M 7.8, Pazarcik earthquake, Kahramanmaras earthquake sequence", "U.S. Geological Survey", "https://earthquake.usgs.gov/earthquakes/eventpage/us6000jllz", "excerpt"],
  ["kiruna", "Analysis of the seismic event in Kiruna on May 18th completed", "LKAB", "https://lkab.com/en/news/analysis-of-the-seismic-event-in-kiruna-on-may-18th-completed/", "excerpt"],
  ["kiruna2", "Near and far-field seismo-acoustic analysis of mb 4.9 mining induced earthquake nearby Kiruna, Sweden", "EGU General Assembly 2021", "https://ui.adsabs.harvard.edu/abs/2021EGUGA..23.8343T/abstract", "excerpt"],
  ["snsn", "Skalv som kändes i Sverige", "Svenska nationella seismiska nätet, Uppsala universitet", "https://www.uu.se/forskning/svenska-nationella-seismiska-natet/jordbavningar/stora-svenska-skalv", "excerpt"],
  ["krakatau", "Significant volcanic eruptions (poster)", "NOAA National Centers for Environmental Information", "https://www.ncei.noaa.gov/sites/g/files/anmtlf171/files/2024-05/2023_vol_poster_20240502_a2.pdf", "excerpt"],
  ["vesuvius", "Benchmarks: March 17, 1944: The most recent eruption of Mount Vesuvius", "EARTH Magazine", "https://www.earthmagazine.org/article/benchmarks-march-17-1944-most-recent-eruption-mount-vesuvius/", "excerpt"],
  ["sthelens", "Mount St. Helens erupts (copy of a USGS text)", "University of Nevada, Las Vegas", "https://www.physics.unlv.edu/~jeffery/astro/earth/geology/volcano_mt_st_helens.html", "excerpt"],
  ["eyja", "Ash clouds and air routes: Eyjafjallajökull", "U.S. Geological Survey", "https://volcanoes.usgs.gov/volcanic_ash/ash_clouds_air_routes_eyjafjallajokull.html", "excerpt"],
  ["thingvellir", "This Dynamic Earth: Thingvellir", "U.S. Geological Survey", "https://pubs.usgs.gov/gip/dynamic/Thingvellir.html", "excerpt"],
  ["hawaiiAges", "The Formation of the Hawaiian Islands (table of ages and distances)", "University of Hawai‘i at Mānoa", "https://www.soest.hawaii.edu/GG/HCV/haw_formation.html", "excerpt"],
  ["hawaiiChain", "This Dynamic Earth: \"Hotspots\": Mantle thermal plumes", "U.S. Geological Survey", "https://pubs.usgs.gov/gip/dynamic/hotspots.html", "excerpt"],
  ["himalaya", "This Dynamic Earth: The Himalayas: Two continents collide", "U.S. Geological Survey", "https://pubs.usgs.gov/gip/dynamic/himalaya.html", "excerpt"],
  ["tibetCrust", "Crust and lithospheric structure: Global crustal structure", "U.S. Geological Survey", "https://pubs.usgs.gov/publication/70242044", "excerpt"],
  ["mariana", "How deep is the ocean?", "NOAA Ocean Exploration", "https://oceanexplorer.noaa.gov/?p=1795", "excerpt"],
  ["eastAfrica", "East African Rift", "Wikipedia", "https://en.wikipedia.org/wiki/East_African_Rift", "excerpt"],
  ["sanAndreas", "Earthquake geology and paleoseismology of major strands of the San Andreas fault system", "U.S. Geological Survey", "https://pubs.usgs.gov/publication/70177065", "excerpt"],
  ["ringOfFire", "What is the \"Ring of Fire\"?", "U.S. Geological Survey", "https://www.usgs.gov/faqs/what-ring-fire", "excerpt"],
  ["sguHighCoast", "Geologisk beskrivning (landhöjningen vid Höga kusten)", "Sveriges geologiska undersökning", "https://resource.sgu.se/produkter/k/k1-karta.pdf", "excerpt"],
  ["smhiUplift", "Landhöjning och vattenstånd", "SMHI", "https://www.smhi.se/kunskapsbanken/oceanografi/vattenstand-och-klimat/landhojning-och-vattenstand", "excerpt"],
  ["highCoastHeritage", "Hojning fakta 4 (the highest shoreline, 286 m)", "High Coast / Kvarken Archipelago World Heritage", "https://highcoastkvarken.org/wp-content/uploads/2019/12/Hojning-fakta-4.pdf", "excerpt"],
  ["depthAge", "An analysis of the variation of ocean floor bathymetry and heat flow with age", "Parsons & Sclater, Journal of Geophysical Research 82 (1977)", "https://topex.ucsd.edu/geodynamics/parsons_sclater77.pdf", "excerpt"],
  ["floorAge", "Age of the ocean floor", "NOAA National Centers for Environmental Information", "https://www.ngdc.noaa.gov/mgg/ocean_age", "excerpt"],
  ["crust", "This Dynamic Earth: Inside the Earth", "U.S. Geological Survey", "https://pubs.usgs.gov/gip/dynamic/inside.html", "excerpt"],
  ["isostasy", "Airy Isostasy: Continental and Oceanic Crust", "Charles University, Prague", "https://web.natur.cuni.cz/ugp/main/staff/martinek/airy.htm", "excerpt"],
  ["arcDepth", "Global compilation of variations in slab depth beneath arc volcanoes and implications", "Syracuse & Abers, Geochemistry, Geophysics, Geosystems 7 (2006)", "https://avo.alaska.edu/explore/reference/4313", "excerpt"],
  ["quakeDepth", "At what depth do earthquakes occur? What is the significance of the depth?", "U.S. Geological Survey", "https://www.usgs.gov/faqs/what-depth-do-earthquakes-occur-what-significance-depth", "excerpt"],
  ["magnitude", "Earthquake Magnitude, Energy Release, and Shaking Intensity", "U.S. Geological Survey", "https://www.usgs.gov/programs/earthquake-hazards/earthquake-magnitude-energy-release-and-shaking-intensity", "excerpt"],
  ["waves", "Understanding Earth through Seismology", "eCampusOntario, Physical Geology", "https://ecampusontario.pressbooks.pub/geology/chapter/9-1-understanding-earth-through-seismology/", "excerpt"],
  ["epicentre", "Epicenter worksheet: time lag and distance", "UC San Diego, Earthguide", "https://earthguide.ucsd.edu/mystery_detectives/teach/epicenter/pdf/worksheet_timelag_distance_teacher_answer", "excerpt"],
  ["pangaea", "Pangaea", "Wikipedia", "https://en.wikipedia.org/wiki/Pangaea", "excerpt"],
  ["fossils", "Fossil Evidence from the Southern Hemisphere", "The Geological Society", "https://www.geolsoc.org.uk/Plate-Tectonics/Chap1-Pioneers-of-Plate-Tectonics/Alfred-Wegener/Fossil-Evidence-from-the-Southern-Hemisphere.html", "excerpt"],
  ["wegener", "Wegener's Puzzling Continental Drift Evidence", "U.S. Geological Survey", "https://www.usgs.gov/educational-resources/wegeners-puzzling-continental-drift-evidence", "excerpt"],
  ["stripes", "This Dynamic Earth: Magnetic stripes and isotopic clocks", "U.S. Geological Survey", "https://pubs.usgs.gov/gip/dynamic/stripes.html", "excerpt"],
  ["vine", "Frederick Vine and Drummond Matthews", "The Geological Society", "https://www.geolsoc.org.uk/Plate-Tectonics/Chap1-Pioneers-of-Plate-Tectonics/Vine-and-Matthews.html", "excerpt"],
  ["futures", "Back to the future: Testing different scenarios for the next supercontinent gathering", "Davies, Green & Duarte, Global and Planetary Change 169 (2018)", "https://research.bangor.ac.uk/portal/en/researchoutputs/back-to-the-future-testing-different-scenarios-for-the-next-supercontinent-gathering(ecd06778-2f5b-4afd-8c23-4605b904e380).html", "excerpt"],
  ["futuresPopular", "What planet Earth might look like when the next supercontinent forms: four scenarios", "World Economic Forum / The Conversation", "https://www.weforum.org/stories/2018/12/what-planet-earth-might-look-like-when-the-next-supercontinent-forms-four-scenarios/", "excerpt"],
  ["amasia", "As next supercontinent forms, Arctic Ocean, Caribbean will vanish first", "Yale News (2012)", "https://news.yale.edu/2012/02/08/next-supercontinent-forms-arctic-ocean-caribbean-will-vanish-first", "excerpt"],
  ["baltica", "Baltica. A synopsis of Vendian–Permian palaeomagnetic data and their palaeotectonic implications", "Torsvik and others, Earth-Science Reviews 33 (1992)", "https://deepblue.lib.umich.edu/items/5aa926d1-d2d7-4ebd-9fc3-eac88d4496f2", "excerpt"],
  ["baltica2", "Cambrian–Ordovician paleogeography of Baltica", "The University of Western Australia", "https://research-repository.uwa.edu.au/en/publications/cambrian-ordovician-paleogeography-of-baltica/", "excerpt"],
  ["silurian", "Silurian period 443–419 million years ago", "Naturhistoriska riksmuseet", "https://utstallning.nrm.se/fossilochevolution/en/silur/fossils.4.4f4d16d8151338bf603d2765.html", "excerpt"],
  ["tsunamiSpeed", "Tsunami propagation (JetStream)", "NOAA", "https://www.noaa.gov/jetstream/tsunamis/tsunami-propagation", "excerpt"],
  ["udCrisis", "Råd i en krissituation utomlands", "Regeringskansliet, Utrikesdepartementet", "https://www.regeringen.se/uds-reseinformation/storre-kriser-och-katastrofer-utomlands/rad-i-en-krissituation-utomlands/", "excerpt"],
  ["readyQuake", "Earthquakes", "Ready.gov (U.S. government)", "https://www.ready.gov/earthquakes", "excerpt"],
  ["readyTsunami", "Tsunamis", "Ready.gov (U.S. government)", "https://www.ready.gov/tsunamis", "excerpt"],
  ["cdcQuake", "Safety Guidelines: During an Earthquake", "CDC (U.S. government)", "https://www.cdc.gov/earthquakes/safety/stay-safe-during-an-earthquake.html", "excerpt"],
  ["caloes", "Tsunami Alerts and Evacuation", "California Governor's Office of Emergency Services", "https://www.caloes.ca.gov/office-of-the-director/operations/planning-preparedness-prevention/seismic-hazards/tsunami-program/tsunami-alerts/", "excerpt"],
];
export const HOW = Object.freeze(["read", "excerpt", "memory"]);
export const SOURCES = Object.freeze(ROWS.map(([id, title, publisher, url, how]) => Object.freeze({ id, title, publisher, url, how })));
export const SOURCE_IDS = Object.freeze(SOURCES.map((s) => s.id));
export const getSource = (id) => SOURCES.find((s) => s.id === id) ?? null;
/** Only https links are made clickable. */
export function isSafeUrl(url) {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}
