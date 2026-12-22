// The glossary. Pure data: [id, English term, English text, Swedish term, Swedish text].
const ROWS = [
  ["acceleration", "acceleration", "How fast the velocity changes, in m/s².", "acceleration", "Hur snabbt hastigheten ändras, i m/s²."],
  ["air", "air resistance (drag)", "The braking force from air on something that moves through it.", "luftmotstånd", "Luftens bromsande kraft på något som rör sig genom den."],
  ["atom", "atom", "A nucleus of protons and neutrons with electrons around it, held together by the electric force.", "atom", "En kärna av protoner och neutroner med elektroner runt om, som hålls ihop av den elektriska kraften."],
  ["charge", "electric charge", "A property that is positive or negative. Like charges repel, opposite charges attract.", "elektrisk laddning", "En egenskap som är positiv eller negativ. Lika laddningar stöter bort varandra, olika dras till varandra."],
  ["collision", "elastic collision", "A collision in which no kinetic energy becomes heat.", "elastisk stöt", "En kollision där ingen rörelseenergi blir värme."],
  ["conservation", "conservation law", "A law saying that a quantity, such as energy, keeps its total amount.", "bevarandelag", "En lag som säger att den totala mängden av något, till exempel energi, är oförändrad."],
  ["demon", "Maxwell's demon", "An imagined being that sorts fast and slow molecules through a small door. A real one must store information, and clearing its memory costs at least as much entropy as it gained.", "Maxwells demon", "Ett tänkt väsen som sorterar snabba och långsamma molekyler genom en liten lucka. En verklig demon måste lagra information, och att tömma minnet kostar minst lika mycket entropi som den vann."],
  ["electron", "electron", "A light particle with negative charge that surrounds the atomic nucleus.", "elektron", "En lätt partikel med negativ laddning som finns runt atomkärnan."],
  ["energy", "energy", "What is needed to set things in motion, lift them or heat them. Measured in joules.", "energi", "Det som behövs för att sätta saker i rörelse, lyfta dem eller värma dem. Mäts i joule."],
  ["entropy", "entropy", "A measure of how many ways the parts of a system can be arranged without it looking different. Often called disorder.", "entropi", "Ett mått på hur många sätt delarna i ett system kan ordnas på utan att det ser annorlunda ut. Kallas ofta oordning."],
  ["exponent", "exponent", "The power n in 1/rⁿ. For gravity n = 2.", "exponent", "Talet n i 1/rⁿ. För tyngdkraften är n = 2."],
  ["force", "force", "A push or a pull. Measured in newtons.", "kraft", "En knuff eller ett drag. Mäts i newton."],
  ["friction", "friction", "The resistance when surfaces slide, or try to slide, against each other.", "friktion", "Motståndet när ytor glider, eller försöker glida, mot varandra."],
  ["gravity", "gravity", "The attraction between everything that has mass.", "tyngdkraft (gravitation)", "Dragningen mellan allt som har massa."],
  ["heat", "heat", "Energy in the disordered motion of atoms and molecules. (Strictly: thermal energy.)", "värme", "Energi i atomers och molekylers oordnade rörelse. (Egentligen: termisk energi.)"],
  ["inertia", "inertia", "A body keeps its velocity unless a force changes it.", "tröghet", "En kropp behåller sin hastighet om ingen kraft ändrar den."],
  ["inverse", "inverse-square law", "Twice the distance gives a quarter of the effect, three times gives a ninth.", "omvända kvadratlagen", "Dubbla avståndet ger en fjärdedel av verkan, tre gånger avståndet en niondel."],
  ["joule", "joule (J)", "The unit of energy. Lifting an apple of 0.1 kg by one metre takes about 1 J.", "joule (J)", "Enheten för energi. Att lyfta ett äpple på 0,1 kg en meter kräver ungefär 1 J."],
  ["kinetic", "kinetic energy", "The energy of motion, ½mv².", "rörelseenergi", "Energin i rörelse, ½mv²."],
  ["lightyear", "light-year", "How far light travels in a year: about 9.46 million million km.", "ljusår", "Så långt ljuset hinner på ett år: ungefär 9,46 biljoner km."],
  ["mass", "mass", "How much matter there is in a body, and how hard it is to get moving. In kilograms.", "massa", "Hur mycket materia en kropp innehåller, och hur trög den är att få i rörelse. I kilogram."],
  ["momentum", "momentum", "Mass times velocity. It has a direction.", "rörelsemängd", "Massa gånger hastighet. Den har en riktning."],
  ["noether", "Noether's theorem", "Every continuous symmetry in the laws of nature gives a conservation law. Emmy Noether published it in 1918.", "Noethers sats", "Varje kontinuerlig symmetri i naturlagarna ger en bevarandelag. Emmy Noether publicerade den 1918."],
  ["orbit", "orbit", "The path of a body round another one: it falls all the time but keeps missing.", "omloppsbana", "En kropps väg runt en annan: den faller hela tiden men missar."],
  ["pauli", "Pauli principle", "Two electrons cannot be in the same state at the same time.", "Pauliprincipen", "Två elektroner kan inte vara i samma tillstånd samtidigt."],
  ["potential", "potential energy", "Stored energy that depends on position, such as the height above the floor.", "lägesenergi (potentiell energi)", "Lagrad energi som beror på läget, till exempel höjden över golvet."],
  ["precession", "precession", "Here: the oval of an orbit turns a little for every lap.", "precession", "Här: banans oval vrider sig lite för varje varv."],
  ["reaction", "action and reaction", "Forces come in pairs, equally large, in opposite directions and on different bodies.", "verkan och motverkan", "Krafter kommer i par: lika stora, motsatt riktade och på olika kroppar."],
  ["second", "second law of thermodynamics", "The entropy of a closed system does not decrease. Heat goes by itself from hot to cold.", "värmelärans andra huvudsats", "Entropin i ett slutet system minskar inte. Värme går av sig själv från varmt till kallt."],
  ["symmetry", "symmetry", "Something stays the same when you change something else, for example the laws of nature when you move or wait.", "symmetri", "Något är oförändrat när man ändrar något annat, till exempel naturlagarna när man flyttar sig eller väntar."],
  ["tangent", "tangent", "A straight line that just touches a curve and has its direction there.", "tangent", "En rät linje som precis rör vid en kurva och har dess riktning där."],
  ["temperature", "temperature", "A measure of the mean energy of motion per molecule. In kelvin (K), where 0 K is −273.15 °C.", "temperatur", "Ett mått på molekylernas genomsnittliga rörelseenergi. I kelvin (K), där 0 K är −273,15 °C."],
  ["terminal", "terminal speed", "The speed at which air resistance balances gravity, so that a fall no longer gets faster.", "gränshastighet", "Farten där luftmotståndet är lika stort som tyngdkraften, så att fallet inte längre går fortare."],
  ["vacuum", "vacuum", "A space without air or other matter.", "vakuum", "Ett utrymme utan luft eller annan materia."],
];
export const TERMS = Object.freeze(ROWS.map(([id, en, enText, sv, svText]) => Object.freeze({ id, en: Object.freeze({ term: en, text: enText }), sv: Object.freeze({ term: sv, text: svText }) })));

/** The terms that contain the search words, in the language's own order. */
export function searchTerms(query, lang) {
  const words = String(query ?? "").toLowerCase().trim().slice(0, 60);
  return TERMS.filter((t) => !words || `${t[lang].term} ${t[lang].text}`.toLowerCase().includes(words)).sort((a, b) => a[lang].term.localeCompare(b[lang].term, lang));
}
