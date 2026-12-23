// The glossary: [id, English term, explanation, Swedish term, explanation].
const ROWS = [
  ["alveolus", "alveolus", "A tiny air sac in the lungs where oxygen passes into the blood.", "alveol", "En liten luftsäck i lungorna där syre går över i blodet. Kallas också lungblåsa."],
  ["aorta", "aorta", "The largest artery. It leads blood from the left ventricle to the body.", "aorta", "Den största artären. Den för blodet från vänster kammare ut i kroppen."],
  ["artery", "artery", "A blood vessel that leads away from the heart.", "artär", "Ett blodkärl som leder bort från hjärtat. Kallas också pulsåder."],
  ["atrium", "atrium", "One of the two upper chambers of the heart, which receive blood.", "förmak", "Ett av hjärtats två övre rum, som tar emot blod."],
  ["bile", "bile", "A fluid from the liver that breaks fat up into small drops.", "galla", "En vätska från levern som finfördelar fett i små droppar."],
  ["capillary", "capillary", "The thinnest kind of blood vessel, where substances pass to and from the cells.", "kapillär", "Den tunnaste sortens blodkärl, där ämnen går över till och från cellerna."],
  ["cardiac-output", "cardiac output", "How much blood one half of the heart pumps in a minute: pulse × stroke volume.", "hjärtminutvolym", "Hur mycket blod en hjärthalva pumpar på en minut: puls × slagvolym."],
  ["cartilage", "cartilage", "Firm, smooth tissue that covers the ends of bones in joints and stiffens the ears and nose.", "brosk", "Fast och glatt vävnad som täcker benens ändar i lederna och stadgar öron och näsa."],
  ["cell", "cell", "The smallest living unit of the body. There are about 30 trillion of them.", "cell", "Kroppens minsta levande enhet. Det finns ungefär 30 biljoner."],
  ["cortex", "cerebral cortex", "The folded outer layer of the brain.", "hjärnbark", "Hjärnans veckade yttersta lager."],
  ["diaphragm", "diaphragm", "The dome-shaped breathing muscle between the chest and the belly.", "mellangärde", "Den kupolformade andningsmuskeln mellan bröstet och buken. Kallas också diafragma."],
  ["diastole", "diastole", "The part of a heartbeat when the ventricles relax and fill.", "diastole", "Den del av hjärtslaget då kamrarna slappnar av och fylls."],
  ["ecg", "ECG", "A recording of the heart's electrical signals from the skin.", "EKG", "En registrering av hjärtats elektriska signaler från huden."],
  ["enzyme", "enzyme", "A protein that speeds up a chemical reaction, for example the breakdown of food.", "enzym", "Ett protein som skyndar på en kemisk reaktion, till exempel nedbrytningen av mat."],
  ["gland", "gland", "An organ that makes and gives out a substance, such as sweat, saliva or hormones.", "körtel", "Ett organ som bildar och lämnar ifrån sig ett ämne, till exempel svett, saliv eller hormoner."],
  ["haemoglobin", "haemoglobin", "The iron-holding protein in red blood cells that carries oxygen and makes blood red.", "hemoglobin", "Det järnhaltiga proteinet i röda blodkroppar som bär syre och gör blodet rött."],
  ["hormone", "hormone", "A signal substance that travels with the blood.", "hormon", "Ett signalämne som färdas med blodet."],
  ["immune-system", "immune system", "The cells and organs that defend the body against infection.", "immunförsvar", "De celler och organ som försvarar kroppen mot infektioner."],
  ["joint", "joint", "A place where two bones meet.", "led", "Ett ställe där två ben möts."],
  ["ligament", "ligament", "A strong band that holds bones together.", "ledband", "Ett starkt band som håller ihop ben. Kallas också ligament."],
  ["lymph", "lymph", "Fluid that has leaked out of the blood vessels and is led back through vessels of its own.", "lymfa", "Vätska som har läckt ut ur blodkärlen och leds tillbaka i egna kärl."],
  ["median", "median", "The middle value when all values are placed in order.", "median", "Det mittersta värdet när alla värden ställs i ordning."],
  ["metabolism", "metabolism", "All the chemical reactions that keep the body going.", "ämnesomsättning", "Alla kemiska reaktioner som håller kroppen i gång."],
  ["nephron", "nephron", "One of the kidney's roughly one million small filters.", "nefron", "Ett av njurens ungefär en miljon små filter."],
  ["neuron", "neuron", "A nerve cell. It sends electrical signals through a long thread.", "neuron", "En nervcell. Den skickar elektriska signaler genom en lång tråd."],
  ["peristalsis", "peristalsis", "The waves of muscle movement that push food through the gut.", "peristaltik", "Vågorna av muskelrörelser som för maten genom tarmarna."],
  ["plasma", "plasma", "The liquid part of the blood.", "plasma", "Blodets flytande del."],
  ["reflex", "reflex", "A quick answer that does not wait for a decision in the brain.", "reflex", "Ett snabbt svar som inte väntar på något beslut i hjärnan."],
  ["retina", "retina", "The light-sensitive layer at the back of the eye.", "näthinna", "Det ljuskänsliga lagret längst bak i ögat."],
  ["sesamoid", "sesamoid bone", "A bone that lies inside a tendon, such as the kneecap.", "sesamben", "Ett ben som ligger inne i en sena, till exempel knäskålen."],
  ["stroke-volume", "stroke volume", "How much blood a ventricle pumps out in one beat, often about 70 ml at rest.", "slagvolym", "Hur mycket blod en kammare pumpar ut i ett slag, ofta ungefär 70 ml i vila."],
  ["synapse", "synapse", "The junction where a nerve cell passes its signal on.", "synaps", "Kopplingen där en nervcell lämnar sin signal vidare."],
  ["systole", "systole", "The part of a heartbeat when the ventricles squeeze and pump.", "systole", "Den del av hjärtslaget då kamrarna drar ihop sig och pumpar."],
  ["tendon", "tendon", "A tough cord that joins a muscle to a bone.", "sena", "Ett segt band som fäster en muskel vid ett ben."],
  ["tidal-volume", "tidal volume", "The amount of air in one calm breath.", "tidalvolym", "Luftmängden i ett lugnt andetag."],
  ["valve", "valve", "A flap that lets blood through one way only.", "klaff", "En flik som bara släpper igenom blodet åt ett håll."],
  ["vein", "vein", "A blood vessel that leads towards the heart.", "ven", "Ett blodkärl som leder till hjärtat."],
  ["ventricle", "ventricle", "One of the two lower chambers of the heart, which pump blood out.", "kammare", "Ett av hjärtats två nedre rum, som pumpar ut blod."],
  ["villus", "villus", "One of the millions of tiny fingers that enlarge the surface of the small intestine.", "tarmludd", "Miljontals små fingrar som gör tunntarmens yta större."],
];
export const TERMS = Object.freeze(ROWS.map(([id, en, enText, sv, svText]) => Object.freeze({ id, en: Object.freeze({ term: en, text: enText }), sv: Object.freeze({ term: sv, text: svText }) })));

/** The terms that contain the search words, in the language's own order. */
export function searchTerms(query, lang) {
  const words = String(query ?? "").toLowerCase().trim().slice(0, 60);
  return TERMS.filter((t) => !words || `${t[lang].term} ${t[lang].text}`.toLowerCase().includes(words)).sort((a, b) => a[lang].term.localeCompare(b[lang].term, lang));
}
