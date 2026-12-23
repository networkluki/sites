// Where the facts come from, and how each source was read when the page was written:
// "full" the article itself, "abstract" its summary, "excerpt" only what a search showed of the page,
// "memory" not opened at all. Row: [id, title, publisher, address, how].
const doi = (id) => `https://doi.org/${id}`;
const ROWS = [
  ["ics", "International Chronostratigraphic Chart 2026/06", "International Commission on Stratigraphy", "https://stratigraphy.org/chart", "excerpt"],
  ["nhm", "Dino Directory", "Natural History Museum, London", "https://www.nhm.ac.uk/discover/dino-directory.html", "excerpt"],
  ["wiki", "Articles about single animals", "Wikipedia", "https://en.wikipedia.org/wiki/List_of_dinosaur_genera", "excerpt"],
  ["count", "A count of the known dinosaur species at the end of 2025", "PeerJ", doi("10.7717/peerj.21351"), "excerpt"],

  ["campione", "Campione and Evans 2012: a universal scaling relationship between body mass and limb bone dimensions", "BMC Biology", doi("10.1186/1741-7007-10-60"), "full"],
  ["campione14", "Campione and others 2014: body mass estimation in non-avian bipeds", "Methods in Ecology and Evolution", doi("10.1111/2041-210X.12226"), "excerpt"],
  ["campione20", "Campione and Evans 2020: the accuracy and precision of body mass estimation in non-avian dinosaurs", "Biological Reviews", doi("10.1111/brv.12638"), "abstract"],
  ["scotty", "Persons, Currie and Erickson 2019: an older and exceptionally large adult specimen of Tyrannosaurus rex", "The Anatomical Record", doi("10.1002/ar.24118"), "excerpt"],
  ["hutchinson", "Hutchinson and others 2011: a computational analysis of limb and body dimensions in Tyrannosaurus rex", "PLOS ONE", doi("10.1371/journal.pone.0026037"), "abstract"],
  ["sue", "SUE the T. rex", "Field Museum, Chicago", "https://www.fieldmuseum.org/blog/sue-t-rex", "excerpt"],
  ["girth", "How slender were the humeri of Giraffatitan? (the girths of its leg bones)", "SV-POW!", doi("10.59350/9mhzt-6k932"), "excerpt"],

  ["alexander", "Alexander 1976: estimates of speeds of dinosaurs", "Nature", doi("10.1038/261129a0"), "excerpt"],
  ["latorre", "Navarro-Lorbés and others 2021: fast-running theropods tracks from the Early Cretaceous of La Rioja, Spain", "Scientific Reports", doi("10.1038/s41598-021-02557-9"), "full"],
  ["guineafowl", "Falkingham and others 2025: speed from fossil trackways: calculations not validated by extant birds on compliant substrates", "Biology Letters", doi("10.1098/rsbl.2025.0191"), "full"],

  ["bates12", "Bates and Falkingham 2012: estimating maximum bite performance in Tyrannosaurus rex", "Biology Letters", doi("10.1098/rsbl.2012.0056"), "abstract"],
  ["gignac", "Gignac and Erickson 2017: the biomechanics behind extreme osteophagy in Tyrannosaurus rex", "Scientific Reports", doi("10.1038/s41598-017-02161-w"), "abstract"],
  ["juvenile", "Bite force estimates in juvenile Tyrannosaurus rex based on simulated puncture marks, 2021", "PeerJ", doi("10.7717/peerj.11450"), "abstract"],
  ["allobite", "Rayfield and others 2001: cranial design and function in a large theropod dinosaur", "Nature", doi("10.1038/35059070"), "abstract"],

  ["erickson", "Erickson and others 2004: gigantism and comparative life-history parameters of tyrannosaurid dinosaurs", "Nature", doi("10.1038/nature02699"), "abstract"],
  ["woodward", "Woodward and others 2026: prolonged growth and extended subadult development in the Tyrannosaurus rex species complex", "PeerJ", doi("10.7717/peerj.20469"), "full"],
  ["marshall", "Marshall and others 2021: absolute abundance and preservation rate of Tyrannosaurus rex", "Science", doi("10.1126/science.abc8300"), "abstract"],
  ["yixiandate", "Zircon dating of the Yixian Formation, China", "UC Davis", "https://www.ucdavis.edu/blog/dating-dinosaur-pompeii", "excerpt"],

  ["zhang", "Zhang and others 2010: fossilized melanosomes and the colour of Cretaceous dinosaurs and birds", "Nature", doi("10.1038/nature08740"), "abstract"],
  ["microraptor", "Li and others 2012: reconstruction of Microraptor and the evolution of iridescent plumage", "Science", doi("10.1126/science.1213780"), "abstract"],
  ["archaeo", "Carney and others 2012: new evidence on the colour and nature of the isolated Archaeopteryx feather", "Nature Communications", doi("10.1038/ncomms1642"), "abstract"],
  ["vinther", "Vinther and others 2016: 3D camouflage in an ornithischian dinosaur (Psittacosaurus)", "Current Biology", doi("10.1016/j.cub.2016.06.065"), "abstract"],
  ["borealopelta", "Brown and others 2017: an exceptionally preserved three-dimensional armored dinosaur", "Current Biology", doi("10.1016/j.cub.2017.06.071"), "abstract"],
  ["anchiornis", "Wing morphology of Anchiornis huxleyi and the evolution of molt strategies in paravian dinosaurs, 2025", "Communications Biology", doi("10.1038/s42003-025-09019-2"), "abstract"],
  ["glide", "Microraptor reveals specialized gliding capabilities in multiwinged early paravians, 2026", "PNAS", doi("10.1073/pnas.2518106123"), "abstract"],
  ["kulinda", "Skin structures of early ornithischian dinosaurs", "PeerJ", doi("10.7717/peerj.6239"), "excerpt"],
  ["turner", "Turner, Makovicky and Norell 2007: feather quill knobs in the dinosaur Velociraptor", "Science", doi("10.1126/science.1145076"), "excerpt"],
  ["yutyrannus", "Xu and others 2012: a gigantic feathered dinosaur from the Lower Cretaceous of China", "Nature", doi("10.1038/nature10906"), "excerpt"],
  ["bell", "Bell and others 2017: tyrannosauroid integument reveals conflicting patterns of gigantism and feather evolution", "Biology Letters", doi("10.1098/rsbl.2017.0092"), "abstract"],
  ["mummy", "Duck-billed dinosaur fleshy midline and hooves, 2025", "Science", doi("10.1126/science.adw3536"), "abstract"],
  ["brooding", "Microscopic and immunohistochemical analyses of the claw of the nesting dinosaur Citipati osmolskae, 2017", "Proceedings of the Royal Society B", doi("10.1098/rspb.2016.1997"), "abstract"],
  ["fowler", "Fowler and others 2011: the predatory ecology of Deinonychus and the origin of flapping in birds", "PLOS ONE", doi("10.1371/journal.pone.0028964"), "abstract"],
  ["sound", "Riede and others 2016: coos, booms, and hoots: closed-mouth vocal behaviour in birds", "University of Texas at Austin and Evolution", "https://news.utexas.edu/2016/07/11/dinosaurs-may-have-cooed-like-doves", "excerpt"],

  ["spino20", "Ibrahim and others 2020: tail-propelled aquatic locomotion in a theropod dinosaur", "Nature", doi("10.1038/s41586-020-2190-3"), "memory"],
  ["spino22", "Sereno and others 2022: Spinosaurus is not an aquatic dinosaur", "eLife", doi("10.7554/eLife.80092"), "abstract"],
  ["spino26", "Scimitar-crested Spinosaurus species from the Sahara caps stepwise spinosaurid radiation, 2026", "Science", doi("10.1126/science.adx5486"), "abstract"],
  ["posture", "A century of T. rex: the mount of 1915 and the new one of the 1990s", "American Museum of Natural History", "https://www.amnh.org/explore/news-blogs/t-rex-centennial", "excerpt"],
  ["iguanodon", "The discovery of Iguanodon", "Natural History Museum, London", "https://www.nhm.ac.uk/discover/the-discovery-of-iguanodon.html", "excerpt"],
  ["bronto", "Brontosaurus: reinstating a prehistoric icon", "Natural History Museum, London", "https://www.nhm.ac.uk/discover/brontosaurus-reinstating-a-prehistoric-icon.html", "excerpt"],
  ["berlin", "Tallest dinosaur skeleton mounted", "Guinness World Records", "https://www.guinnessworldrecords.com/world-records/tallest-dinosaur-skeleton-mounted", "excerpt"],
  ["sander", "Sander and others 2006: bone histology indicates insular dwarfism in a new Late Jurassic sauropod", "Nature", doi("10.1038/nature04633"), "excerpt"],
  ["patagotitan", "Otero and others 2020: the appendicular osteology of Patagotitan mayorum", "Journal of Vertebrate Paleontology", doi("10.1080/02724634.2020.1793158"), "excerpt"],
  ["deinocheirus", "Lee and others 2014: resolving the long-standing enigmas of Deinocheirus mirificus", "Nature", doi("10.1038/nature13874"), "excerpt"],
  ["ankylosaurus", "Arbour and Mallon 2017: unusual cranial and postcranial anatomy in the archetypal ankylosaur", "FACETS", doi("10.1139/facets-2017-0063"), "excerpt"],
  ["nano", "Zanno and Napoli 2025: Nanotyrannus and Tyrannosaurus coexisted at the close of the Cretaceous", "Nature", doi("10.1038/s41586-025-09801-6"), "abstract"],

  ["baron", "Baron, Norman and Barrett 2017: a new hypothesis of dinosaur relationships and early dinosaur evolution", "Nature", doi("10.1038/nature21700"), "abstract"],
  ["benson", "Benson and others 2014: rates of dinosaur body mass evolution (gives about 10,000 living bird species)", "PLOS Biology", doi("10.1371/journal.pbio.1001853"), "abstract"],
  ["nyasa", "Nesbitt and others 2012: Nyasasaurus, the oldest dinosaur or its closest relative", "University of Washington", "https://www.washington.edu/news/2012/12/04/scientists-find-oldest-dinosaur-or-closest-relative-yet/", "excerpt"],

  ["poropat", "Poropat and others 2016: Late Cretaceous dinosaurian remains from the Kristianstad Basin of southern Sweden", "Geological Society, London, Special Publications", "https://lup.lub.lu.se/record/7661dec0-3cae-42d3-a477-51aa8b60c300", "abstract"],
  ["lindgren", "Lindgren and others 2007: the first neoceratopsian dinosaur remains from Europe", "Palaeontology", "https://lup.lub.lu.se/record/688752", "abstract"],
  ["vajda", "Vajda and others 2013: Triassic and Jurassic dinosaur footprints from Vallåkra, Scania", "GFF", doi("10.1080/11035897.2013.799223"), "excerpt"],
  ["ahlberg", "Gierliński and Ahlberg 1994: Late Triassic and Early Jurassic dinosaur footprints in the Höganäs Formation", "Ichnos", doi("10.1080/10420949409386377"), "excerpt"],
  ["billesholm", "Large predatory dinosaurs discovered in Skåne, 2022", "Uppsala University", "https://www.uu.se/en/news/2022/2022-10-13-large-predatory-dinosaurs-discovered-in-skane", "excerpt"],

  ["chiarenza", "Chiarenza and others 2020: asteroid impact, not volcanism, caused the end-Cretaceous dinosaur extinction", "PNAS", doi("10.1073/pnas.2006087117"), "abstract"],
  ["schoene", "Schoene and others 2015: U-Pb geochronology of the Deccan Traps", "Science", doi("10.1126/science.aaa0118"), "abstract"],
  ["sprain", "Sprain and others 2019: the eruptive tempo of Deccan volcanism", "Science", doi("10.1126/science.aav1446"), "abstract"],
  ["renne", "Renne and others 2015: state shift in Deccan volcanism at the Cretaceous-Paleogene boundary", "Science", doi("10.1126/science.aac7549"), "abstract"],
  ["mexico", "Late-surviving New Mexican dinosaurs illuminate high end-Cretaceous diversity and provinciality, 2025", "Science", doi("10.1126/science.adw3282"), "abstract"],
  ["iridium", "Iridium in undersea crater confirms asteroid wiped out the dinosaurs", "Physics World", "https://physicsworld.com/a/iridium-in-undersea-crater-confirms-asteroid-wiped-out-the-dinosaurs/", "excerpt"],

  ["films", "Debunking dinosaur myths and movie misconceptions", "Natural History Museum, London", "https://nhm.ac.uk/discover/debunking-dinosaur-myths-and-movie-misconceptions.html", "excerpt"],
  ["twobrains", "The double dinosaur brain myth", "Smithsonian Magazine", "https://www.smithsonianmag.com/science-nature/the-double-dinosaur-brain-myth-12155823/", "excerpt"],
  ["ostrich", "Ostrich", "San Diego Zoo and Smithsonian's National Zoo", "https://animals.sandiegozoo.org/node/118", "excerpt"],
  ["chicken", "Domestic chicken, sizes", "Dimensions.com", "https://www.dimensions.com/element/domestic-chicken-gallus-gallus-domesticus", "excerpt"],
];
export const HOWS = Object.freeze(["full", "abstract", "excerpt", "memory"]);
export const SOURCES = Object.freeze(ROWS.map(([id, title, publisher, url, how]) => Object.freeze({ id, title, publisher, url, how })));
export const getSource = (id) => SOURCES.find((s) => s.id === id) ?? null;

/** Only ordinary https addresses may become links. */
export function isSafeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}
// The page about one animal in the two reference works. Some have another name there than here.
const WIKI = { chicken: "Chicken", ostrich: "Common_ostrich" };
export function pageAbout(work, animal) {
  if (work === "nhm") return `https://www.nhm.ac.uk/discover/dino-directory/${animal.id}.html`;
  if (work === "wiki") return `https://en.wikipedia.org/wiki/${WIKI[animal.id] ?? animal.name.split(" ")[0]}`;
  return null;
}
