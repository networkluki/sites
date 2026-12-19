// The glossary: every term in English and Swedish with a short definition. Search ignores case
// and diacritics and looks in both languages, so "rodforskjutning" finds "Rödförskjutning".

const t = (id, en, enDef, sv, svDef) => Object.freeze({ id, en: Object.freeze({ term: en, def: enDef }), sv: Object.freeze({ term: sv, def: svDef }) });

export const GLOSSARY = Object.freeze([
  t("absolute-zero", "Absolute zero", "The lowest possible temperature, 0 K or −273.15 °C.", "Absoluta nollpunkten", "Den lägsta möjliga temperaturen, 0 K eller −273,15 °C."),
  t("age", "Age of the universe", "The time since the expansion began: about 13.8 billion years.", "Universums ålder", "Tiden sedan utvidgningen började: ungefär 13,8 miljarder år."),
  t("antimatter", "Antimatter", "Particles with the same mass as ordinary particles but the opposite charge. Matter and antimatter destroy each other when they meet.", "Antimateria", "Partiklar med samma massa som vanliga partiklar men motsatt laddning. Materia och antimateria förintar varandra när de möts."),
  t("atom", "Atom", "A nucleus surrounded by electrons. The first atoms formed about 380,000 years after the beginning.", "Atom", "En atomkärna omgiven av elektroner. De första atomerna bildades ungefär 380 000 år efter början."),
  t("baryonic", "Ordinary (baryonic) matter", "Matter made of protons, neutrons and electrons: everything that atoms are made of.", "Vanlig (baryonisk) materia", "Materia som består av protoner, neutroner och elektroner: allt som atomer är gjorda av."),
  t("big-bang", "Big Bang", "The hot, dense early stage of the universe, and the theory of how the universe has expanded and cooled since then.", "Big bang (stora smällen)", "Universums heta, täta tidiga skede, och teorin om hur universum har utvidgats och svalnat sedan dess."),
  t("black-body", "Black body", "An ideal object that absorbs all light and glows only because of its temperature.", "Svartkropp", "Ett idealt föremål som tar upp allt ljus och lyser enbart på grund av sin temperatur."),
  t("cmb", "Cosmic microwave background (CMB)", "The light released when the first atoms formed, now stretched into microwaves at 2.725 K. It comes from every direction.", "Kosmisk bakgrundsstrålning (CMB)", "Ljuset som frigjordes när de första atomerna bildades, nu uttänjt till mikrovågor vid 2,725 K. Det kommer från alla håll."),
  t("cosmological-constant", "Cosmological constant (Λ)", "A constant energy of empty space in Einstein's equations: the simplest form of dark energy.", "Kosmologisk konstant (Λ)", "En konstant energi hos den tomma rymden i Einsteins ekvationer: den enklaste formen av mörk energi."),
  t("cosmology", "Cosmology", "The science of the universe as a whole: its history, contents and structure.", "Kosmologi", "Vetenskapen om universum som helhet: dess historia, innehåll och struktur."),
  t("dark-ages", "Dark ages", "The time between the release of the microwave background and the first stars, when nothing shone.", "Den mörka tiden", "Tiden mellan att bakgrundsstrålningen frigjordes och de första stjärnorna, då ingenting lyste."),
  t("dark-energy", "Dark energy", "A name for whatever makes the expansion accelerate. About 68–69% of the energy content. Its nature is unknown.", "Mörk energi", "Ett namn på det som får utvidgningen att accelerera. Ungefär 68–69 % av energiinnehållet. Vad den är vet ingen."),
  t("dark-matter", "Dark matter", "A name for matter that is known only through its gravity. About 26–27% of the energy content. Not yet identified.", "Mörk materia", "Ett namn på materia som bara är känd genom sin gravitation. Ungefär 26–27 % av energiinnehållet. Ännu inte identifierad."),
  t("deuterium", "Deuterium", "Heavy hydrogen: a nucleus of one proton and one neutron. Almost all of it was made in the first minutes.", "Deuterium", "Tungt väte: en kärna med en proton och en neutron. Nästan allt bildades under de första minuterna."),
  t("electronvolt", "Electronvolt (eV)", "A unit of energy for particles. 1 MeV is a million eV, 1 GeV a billion.", "Elektronvolt (eV)", "En energienhet för partiklar. 1 MeV är en miljon eV, 1 GeV en miljard."),
  t("expansion", "Expansion of the universe", "The growth of the distances between galaxies as space itself stretches.", "Universums utvidgning", "Att avstånden mellan galaxerna växer när rymden själv tänjs ut."),
  t("flat", "Flat universe", "A universe whose space follows ordinary geometry on large scales. The measurements are consistent with that.", "Platt universum", "Ett universum där rymden följer vanlig geometri i stor skala. Mätningarna stämmer med det."),
  t("galaxy", "Galaxy", "A system of stars, gas and dark matter held together by gravity. The Milky Way is one.", "Galax", "Ett system av stjärnor, gas och mörk materia som hålls ihop av gravitationen. Vintergatan är en galax."),
  t("general-relativity", "General relativity", "Einstein's theory of gravity (1915), in which matter and energy shape space and time.", "Allmänna relativitetsteorin", "Einsteins gravitationsteori (1915), där materia och energi formar rum och tid."),
  t("grand-unification", "Grand unification", "The hypothesis that the strong, weak and electromagnetic forces are one force at very high energies. Not confirmed.", "Storförening (GUT)", "Hypotesen att den starka, den svaga och den elektromagnetiska kraften är en enda kraft vid mycket höga energier. Inte bekräftad."),
  t("helium", "Helium", "The second lightest element. About a quarter of the ordinary matter, by mass, became helium in the first minutes.", "Helium", "Det näst lättaste grundämnet. Ungefär en fjärdedel av den vanliga materien, räknat i massa, blev helium under de första minuterna."),
  t("hubble-constant", "Hubble constant (H₀)", "The rate of expansion today: about 67–73 km/s for every megaparsec of distance.", "Hubblekonstanten (H₀)", "Utvidgningens takt i dag: ungefär 67–73 km/s för varje megaparsec avstånd."),
  t("hubble-law", "Hubble–Lemaître law", "The recession speed of a galaxy is proportional to its distance: v = H₀ × d.", "Hubble–Lemaîtres lag", "En galax hastighet bort är proportionell mot dess avstånd: v = H₀ × d."),
  t("hubble-tension", "Hubble tension", "The unexplained difference between two ways of measuring the Hubble constant (about 67 and about 73).", "Hubblespänningen", "Den oförklarade skillnaden mellan två sätt att mäta Hubblekonstanten (ungefär 67 och ungefär 73)."),
  t("hydrogen", "Hydrogen", "The lightest element: one proton and one electron. About three quarters of the ordinary matter, by mass.", "Väte", "Det lättaste grundämnet: en proton och en elektron. Ungefär tre fjärdedelar av den vanliga materien, räknat i massa."),
  t("inflation", "Inflation", "A hypothetical burst of extremely fast expansion in the first fraction of a second. Supported by evidence but not confirmed in detail.", "Inflation", "En hypotetisk period av extremt snabb utvidgning under den första bråkdelen av en sekund. Stöds av belägg men är inte bekräftad i detalj."),
  t("kelvin", "Kelvin (K)", "The unit of temperature counted from absolute zero. 0 °C is 273.15 K.", "Kelvin (K)", "Temperaturenheten som räknas från absoluta nollpunkten. 0 °C är 273,15 K."),
  t("lcdm", "ΛCDM", "The standard model of cosmology: a universe with a cosmological constant (Λ) and cold dark matter (CDM).", "ΛCDM", "Kosmologins standardmodell: ett universum med en kosmologisk konstant (Λ) och kall mörk materia (CDM)."),
  t("light-year", "Light-year", "The distance light travels in a year: about 9.46 trillion kilometres.", "Ljusår", "Den sträcka ljuset färdas på ett år: ungefär 9,46 biljoner kilometer."),
  t("lithium-problem", "Lithium problem", "Old stars contain about a third of the lithium-7 that the theory predicts. Not explained.", "Litiumproblemet", "Gamla stjärnor innehåller ungefär en tredjedel av det litium-7 som teorin förutsäger. Inte förklarat."),
  t("lookback-time", "Lookback time", "How long the light from a distant object has travelled before it reaches us.", "Tillbakablickstid", "Hur länge ljuset från ett avlägset objekt har färdats innan det når oss."),
  t("megaparsec", "Megaparsec (Mpc)", "A unit of distance: 3.26 million light-years.", "Megaparsec (Mpc)", "En avståndsenhet: 3,26 miljoner ljusår."),
  t("multiverse", "Multiverse", "The hypothesis that our universe is one of many. It has not been tested.", "Multiversum", "Hypotesen att vårt universum är ett av många. Den har inte prövats."),
  t("neutrino", "Neutrino", "A very light particle without charge that hardly interacts with anything.", "Neutrino", "En mycket lätt partikel utan laddning som knappt växelverkar med någonting."),
  t("nucleosynthesis", "Nucleosynthesis", "The formation of atomic nuclei. Big Bang nucleosynthesis made the lightest ones in the first minutes; stars make the rest.", "Nukleosyntes", "Bildandet av atomkärnor. Nukleosyntesen efter big bang gav de lättaste under de första minuterna; stjärnor bildar resten."),
  t("nucleus", "Atomic nucleus", "The core of an atom, made of protons and neutrons.", "Atomkärna", "Atomens kärna, som består av protoner och neutroner."),
  t("observable-universe", "Observable universe", "The part of the universe from which light has had time to reach us. Its radius is about 46 billion light-years.", "Observerbara universum", "Den del av universum varifrån ljuset har hunnit nå oss. Radien är ungefär 46 miljarder ljusår."),
  t("photon", "Photon", "A particle of light.", "Foton", "En ljuspartikel."),
  t("planck-epoch", "Planck epoch", "The time before about 10⁻⁴³ s, which known physics cannot describe.", "Planckepoken", "Tiden före ungefär 10⁻⁴³ s, som den kända fysiken inte kan beskriva."),
  t("planck-law", "Planck's law", "The formula for how much light a black body gives off at each wavelength.", "Plancks strålningslag", "Formeln för hur mycket ljus en svartkropp sänder ut vid varje våglängd."),
  t("plasma", "Plasma", "A gas so hot that the electrons have come loose from the nuclei. It is opaque to light.", "Plasma", "En gas som är så het att elektronerna har lossnat från atomkärnorna. Den är ogenomskinlig för ljus."),
  t("quark", "Quark", "An elementary particle. Protons and neutrons consist of three quarks each.", "Kvark", "En elementarpartikel. Protoner och neutroner består av tre kvarkar var."),
  t("quark-gluon-plasma", "Quark–gluon plasma", "A state so hot that quarks and gluons move freely instead of being bound into protons and neutrons.", "Kvark-gluonplasma", "Ett tillstånd så hett att kvarkar och gluoner rör sig fritt i stället för att vara bundna i protoner och neutroner."),
  t("recombination", "Recombination", "When electrons and nuclei joined into neutral atoms, about 380,000 years after the beginning, and light was set free.", "Rekombination", "När elektroner och atomkärnor förenades till neutrala atomer, ungefär 380 000 år efter början, och ljuset släpptes fritt."),
  t("redshift", "Redshift (z)", "The stretching of light to longer wavelengths. 1 + z is the factor by which the universe has expanded since the light set out.", "Rödförskjutning (z)", "Att ljus tänjs ut till längre våglängder. 1 + z är den faktor som universum har utvidgats med sedan ljuset gav sig av."),
  t("reionisation", "Reionisation", "When light from the first stars and galaxies stripped the electrons from the gas between the galaxies again.", "Återjonisering", "När ljus från de första stjärnorna och galaxerna åter slog loss elektronerna från gasen mellan galaxerna."),
  t("scale-factor", "Scale factor (a)", "The relative size of the universe: 1 today, 0.5 when all distances were half as large.", "Skalfaktor (a)", "Universums relativa storlek: 1 i dag, 0,5 när alla avstånd var hälften så stora."),
  t("spectrum", "Spectrum", "Light divided up by wavelength. Lines in the spectrum reveal which elements are present and how the light has been shifted.", "Spektrum", "Ljus uppdelat efter våglängd. Linjer i spektrumet visar vilka grundämnen som finns och hur ljuset har förskjutits."),
  t("steady-state", "Steady-state theory", "An older rival theory in which the universe always looks the same. It could not explain the microwave background.", "Steady state-teorin", "En äldre konkurrerande teori där universum alltid ser likadant ut. Den kunde inte förklara bakgrundsstrålningen."),
  t("supernova", "Supernova", "An exploding star. One kind has a known brightness and is used to measure large distances.", "Supernova", "En exploderande stjärna. En sort har känd ljusstyrka och används för att mäta stora avstånd."),
  t("wien-law", "Wien's displacement law", "The hotter a black body is, the shorter the wavelength where it shines most: peak wavelength = 2.898 mm·K / T.", "Wiens förskjutningslag", "Ju hetare en svartkropp är, desto kortare är våglängden där den lyser starkast: toppvåglängd = 2,898 mm·K / T."),
]);

export const MAX_GLOSSARY_QUERY = 60;

/** Lower case without diacritics: "Rödförskjutning" → "rodforskjutning", "Lemaître" → "lemaitre". */
export function fold(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

/**
 * The entries that match a query, sorted by the term in `lang`. Every word of the query must occur
 * in the term or the definition, in either language. An empty query gives every entry.
 */
export function searchGlossary(query, lang = "en") {
  const words = fold(String(query ?? "").slice(0, MAX_GLOSSARY_QUERY))
    .split(/\s+/)
    .filter(Boolean);
  const key = lang === "sv" ? "sv" : "en";
  const collator = new Intl.Collator(key);
  return GLOSSARY.filter((entry) => {
    const haystack = fold(`${entry.en.term} ${entry.en.def} ${entry.sv.term} ${entry.sv.def}`);
    return words.every((word) => haystack.includes(word));
  }).sort((a, b) => collator.compare(a[key].term, b[key].term));
}
