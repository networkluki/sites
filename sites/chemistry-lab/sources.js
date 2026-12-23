// Sources: [id, title, publisher, url, how]. how: "excerpt" when only a search excerpt could be read
// while the page was made, "memory" when the entry is general knowledge or a pointer that was not opened.
const ROWS = [
  ["ciaaw", "Abridged Standard Atomic Weights", "IUPAC, Commission on Isotopic Abundances and Atomic Weights", "https://ciaaw.org/abridged-atomic-weights.htm", "excerpt"],
  ["iupac-names", "Nomenclature of Organic Chemistry and the Gold Book (names and terms)", "IUPAC", "https://goldbook.iupac.org/", "memory"],
  ["chembl", "ChEMBL database (structures of caffeine, menthol, vanillin, ascorbic acid and limonene)", "EMBL-EBI", "https://www.ebi.ac.uk/chembl/", "excerpt"],
  ["vsepr", "VSEPR and molecular shapes (water 104.5°, ammonia 107.3°, methane 109.5°)", "University of Wisconsin–Madison", "https://www2.chem.wisc.edu/deptfiles/genchem/sstutorial/Text7/Tx73/tx73.html", "excerpt"],
  ["os-equations", "Chemistry 2e, 4.1: Writing and Balancing Chemical Equations", "OpenStax", "https://openstax.org/books/chemistry-2e/pages/4-1-writing-and-balancing-chemical-equations", "memory"],
  ["os-weak", "Chemistry 2e, appendix H: Ionization Constants of Weak Acids", "OpenStax", "https://openstax.org/books/chemistry-2e/pages/h-ionization-constants-of-weak-acids", "excerpt"],
  ["os-strength", "Chemistry 2e, 14.3: Relative Strengths of Acids and Bases", "OpenStax", "https://openstax.org/books/chemistry-2e/pages/14-3-relative-strengths-of-acids-and-bases", "excerpt"],
  ["os-ph", "Chemistry 2e, 14.2: pH and pOH", "OpenStax", "https://openstax.org/books/chemistry-2e/pages/14-2-ph-and-poh", "excerpt"],
  ["indicators", "Properties of Several Indicators", "University of Wisconsin–Madison", "https://www2.chem.wisc.edu/deptfiles/genchem/tables/IndicatorTable.htm", "excerpt"],
  ["ph-list", "pH (table of common liquids)", "Encyclopedia.com", "https://www.encyclopedia.com/science/encyclopedias-almanacs-transcripts-and-maps/ph-3", "excerpt"],
  ["rain", "What is Acid Rain?", "U.S. EPA", "https://www.epa.gov/acid-rain/what-acid-rain", "excerpt"],
  ["os-collision", "Chemistry 2e, 12.5: Collision Theory", "OpenStax", "https://openstax.org/books/chemistry-2e/pages/12-5-collision-theory", "excerpt"],
  ["os-chatelier", "Chemistry 2e, 13.3: Shifting Equilibria, Le Châtelier's Principle (with a box on soft drinks)", "OpenStax", "https://openstax.org/books/chemistry-2e/pages/13-3-shifting-equilibria-le-chateliers-principle", "excerpt"],
  ["nist-co2", "Carbon dioxide: Henry's Law data", "NIST Chemistry WebBook", "https://webbook.nist.gov/cgi/cbook.cgi?ID=C124389&Mask=10", "excerpt"],
  ["os-latent", "College Physics for AP Courses 2e, 14.3: Phase Change and Latent Heat (2256 kJ/kg)", "OpenStax", "https://openstax.org/books/college-physics-ap-courses-2e/pages/14-3-phase-change-and-latent-heat", "excerpt"],
  ["ut-curve", "Heating curves (ice 2.09, melting 334)", "University of Texas at Austin", "https://ch301.cm.utexas.edu/help/ch302/heatingcurve3.pdf", "excerpt"],
  ["bc-heat", "Foundations of Physics: Energy and Heat (water 4187, steam 2020)", "BCcampus Open Textbooks", "https://opentextbc.ca/foundationsofphysics/chapter/energy-heat/", "excerpt"],
  ["wa-bleach", "Dangers of Mixing Bleach with Cleaners", "Washington State Department of Health", "https://doh.wa.gov/community-and-environment/contaminants/bleach-mixing-dangers", "excerpt"],
  ["nj-mix", "Hazard Alert: Mixing Cleaners", "New Jersey Department of Health", "https://www.nj.gov/health/workplacehealthandsafety/occupational-health-surveillance/Hazard_Alert-Mixing-Cleaners.pdf", "excerpt"],
  ["gic", "Giftinformationscentralen, in English (112 and 010-456 67 00)", "Swedish Poisons Information Centre", "https://giftinformation.se/servicemeny/in-english/", "excerpt"],
  ["gic-news", "Aktuellt: never mix cleaners that contain chlorine with other cleaners", "Swedish Poisons Information Centre", "https://giftinformation.se/aktuellt/", "excerpt"],
  ["v1177", "Förgiftning; Skräp eller frätande ämne i ögat", "1177", "https://www.1177.se/olyckor--skador/skador-pa-huvud-och-ogon/skrap-eller-fratande-amne-i-ogat/", "excerpt"],
  ["cdc-co", "Carbon Monoxide Poisoning Basics", "CDC", "https://www.cdc.gov/carbon-monoxide/about/", "excerpt"],
  ["memory-general", "Chemistry 2e (everyday chemistry in general)", "OpenStax", "https://openstax.org/details/books/chemistry-2e", "memory"],
];
export const SOURCES = Object.freeze(ROWS.map(([id, title, publisher, url, how]) => Object.freeze({ id, title, publisher, url, how })));
export const SOURCE_IDS = Object.freeze(SOURCES.map((s) => s.id));
export const getSource = (id) => SOURCES.find((s) => s.id === id) ?? null;
/** What the scenes of the lab build on. */
export const SCENE_SOURCES = Object.freeze({
  build: ["ciaaw", "vsepr", "chembl", "iupac-names"],
  balance: ["os-equations", "ciaaw"],
  ph: ["os-weak", "os-strength", "os-ph", "indicators", "ph-list", "rain"],
  rate: ["os-collision"],
  soda: ["os-chatelier", "nist-co2", "os-weak"],
  heat: ["os-latent", "ut-curve", "bc-heat"],
});
/** Only plain https links without credentials may become links on the page. */
export function isSafeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}
