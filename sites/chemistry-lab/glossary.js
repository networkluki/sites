// The glossary. Pure data: [id, English term, English text, Swedish term, Swedish text].
const ROWS = [
  ["acid", "acid", "A substance that gives away hydrogen ions (H⁺) in water.", "syra", "Ett ämne som lämnar ifrån sig vätejoner (H⁺) i vatten."],
  ["activation", "activation energy", "The energy a collision must have for the particles to react. The top of the energy hill.", "aktiveringsenergi", "Energin en krock måste ha för att partiklarna ska reagera. Toppen på energiberget."],
  ["alcohol", "alcohol", "A carbon compound with an –OH group on a carbon atom that has only single bonds.", "alkohol", "En kolförening med en –OH-grupp på en kolatom som bara har enkelbindningar."],
  ["arrhenius", "Arrhenius equation", "k = A·e^(−Ea/RT): how the speed of a reaction depends on temperature and activation energy.", "Arrhenius ekvation", "k = A·e^(−Ea/RT): hur en reaktions fart beror på temperatur och aktiveringsenergi."],
  ["atom", "atom", "The smallest piece of an element. A nucleus with electrons around it.", "atom", "Den minsta delen av ett grundämne. En kärna med elektroner runt om."],
  ["weight", "atomic weight", "The average mass of an element's atoms compared with 1/12 of a carbon-12 atom.", "atommassa", "Den genomsnittliga massan hos ett grundämnes atomer jämfört med 1/12 av en kol-12-atom."],
  ["base", "base", "A substance that takes up hydrogen ions. Many bases give hydroxide ions (OH⁻) in water.", "bas", "Ett ämne som tar upp vätejoner. Många baser ger hydroxidjoner (OH⁻) i vatten."],
  ["buffer", "buffer", "A solution of a weak acid and its base that keeps the pH almost constant.", "buffert", "En lösning av en svag syra och dess bas som håller pH nästan konstant."],
  ["catalyst", "catalyst", "A substance that speeds up a reaction without being used up.", "katalysator", "Ett ämne som gör en reaktion snabbare utan att förbrukas."],
  ["equation", "chemical equation", "The starting substances and the products, with the number of each, on either side of an arrow.", "reaktionsformel", "Utgångsämnena och produkterna, med antalet av var och en, på var sin sida om en pil."],
  ["coefficient", "coefficient", "The number in front of a formula in an equation.", "koefficient", "Talet framför en formel i en reaktionsformel."],
  ["concentration", "concentration", "How much of a substance there is in a certain volume, often in moles per litre.", "koncentration", "Hur mycket av ett ämne det finns i en viss volym, ofta i mol per liter."],
  ["covalent", "covalent bond", "A bond in which atoms share electron pairs. Double bonds share two pairs, triple bonds three.", "kovalent bindning", "En bindning där atomer delar elektronpar. Dubbelbindningar delar två par, trippelbindningar tre."],
  ["dissociation", "dissociation", "A substance splits into ions or smaller parts, for example when an acid dissolves in water.", "dissociation", "Ett ämne delar upp sig i joner eller mindre delar, till exempel när en syra löses i vatten."],
  ["element", "element", "A substance whose atoms all have the same number of protons.", "grundämne", "Ett ämne där alla atomer har lika många protoner."],
  ["equilibrium", "equilibrium", "A reaction goes equally fast in both directions, so that the amounts stay the same.", "jämvikt", "En reaktion går lika fort åt båda hållen, så att mängderna är oförändrade."],
  ["equivalence", "equivalence point", "The point in a titration when exactly as much base as acid has been added.", "ekvivalenspunkt", "Läget i en titrering när det har tillsatts precis lika mycket bas som syra."],
  ["henry", "Henry's law", "At balance, the amount of dissolved gas is proportional to the pressure of that gas.", "Henrys lag", "Vid jämvikt är mängden löst gas proportionell mot gasens tryck."],
  ["indicator", "indicator", "A dye that has different colours at different pH.", "indikator", "Ett färgämne som har olika färg vid olika pH."],
  ["ion", "ion", "An atom or a group of atoms with an electric charge.", "jon", "En atom eller en grupp av atomer med elektrisk laddning."],
  ["ionic", "ionic compound", "A substance of positive and negative ions in a lattice, such as table salt.", "jonförening", "Ett ämne av positiva och negativa joner i ett gitter, till exempel koksalt."],
  ["isomer", "isomers", "Substances with the same formula, but with the atoms put together in different ways.", "isomerer", "Ämnen med samma formel men med atomerna hopsatta på olika sätt."],
  ["latent", "latent heat", "The heat needed to melt or boil a substance without changing its temperature.", "latent värme", "Värmen som behövs för att smälta eller koka ett ämne utan att temperaturen ändras."],
  ["lechatelier", "Le Chatelier's principle", "If a balance is disturbed, it shifts so that the disturbance is partly undone.", "Le Chateliers princip", "Om en jämvikt störs förskjuts den så att störningen delvis motverkas."],
  ["lone", "lone pair", "A pair of outer electrons that does not take part in a bond, but takes up room.", "fritt elektronpar", "Ett par yttre elektroner som inte deltar i en bindning men tar plats."],
  ["mole", "mole", "6.02214076 × 10²³ particles, for example molecules.", "mol", "6,02214076 × 10²³ partiklar, till exempel molekyler."],
  ["molar", "molar mass", "The mass of one mole of a substance, in grams per mole.", "molmassa", "Massan av en mol av ett ämne, i gram per mol."],
  ["molecule", "molecule", "Two or more atoms held together by covalent bonds.", "molekyl", "Två eller flera atomer som hålls ihop av kovalenta bindningar."],
  ["neutralisation", "neutralisation", "An acid and a base react to form a salt, and most often water.", "neutralisation", "En syra och en bas reagerar och bildar ett salt och oftast vatten."],
  ["oxidation", "oxidation", "A substance loses electrons, as when iron rusts or something burns.", "oxidation", "Ett ämne lämnar ifrån sig elektroner, till exempel när järn rostar eller något brinner."],
  ["ph", "pH", "A measure of acidity: −log of the concentration of hydrogen ions. Below 7 is acidic at 25 °C, above 7 basic.", "pH", "Ett mått på surhet: −log av vätejonernas koncentration. Under 7 är surt vid 25 °C, över 7 basiskt."],
  ["pka", "pKa", "A measure of how strong an acid is. At pH = pKa half of it has given away its hydrogen ion.", "pKa", "Ett mått på hur stark en syra är. Vid pH = pKa har hälften lämnat ifrån sig sin vätejon."],
  ["polar", "polar molecule", "A molecule with a slightly negative and a slightly positive end.", "polär molekyl", "En molekyl med en något negativ och en något positiv ände."],
  ["capacity", "specific heat capacity", "The heat needed to warm one kilogram of a substance by one degree.", "specifik värmekapacitet", "Värmen som behövs för att värma ett kilo av ett ämne en grad."],
  ["strong", "strong acid", "An acid that splits up almost completely in water. Strong is not the same as concentrated.", "stark syra", "En syra som delar upp sig nästan helt i vatten. Stark är inte samma sak som koncentrerad."],
  ["structural", "structural formula", "A drawing of which atoms are bonded to which.", "strukturformel", "En ritning som visar vilka atomer som är bundna till varandra."],
  ["titration", "titration", "Finding a concentration by adding a known solution little by little.", "titrering", "Att bestämma en koncentration genom att tillsätta en känd lösning lite i taget."],
  ["valence", "valence", "How many bonds an atom usually forms: 1 for hydrogen, 4 for carbon.", "valens", "Hur många bindningar en atom brukar bilda: 1 för väte, 4 för kol."],
  ["vsepr", "VSEPR", "A model that gives a molecule's shape from the rule that electron pairs keep as far apart as they can.", "VSEPR", "En modell som ger en molekyls form ur regeln att elektronpar håller sig så långt isär som möjligt."],
];
export const TERMS = Object.freeze(ROWS.map(([id, en, enText, sv, svText]) => Object.freeze({ id, en: Object.freeze({ term: en, text: enText }), sv: Object.freeze({ term: sv, text: svText }) })));

/** The terms that contain the search words, in the language's own order. */
export function searchTerms(query, lang) {
  const words = String(query ?? "").toLowerCase().trim().slice(0, 60);
  return TERMS.filter((t) => !words || `${t[lang].term} ${t[lang].text}`.toLowerCase().includes(words)).sort((a, b) => a[lang].term.localeCompare(b[lang].term, lang));
}
