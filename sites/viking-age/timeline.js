// The timeline: [id, year, last year or null, about?, side, evidence, sources, English, Swedish, flags].
// side: "north" (Scandinavia and Scandinavians abroad) or "world". flags as in claims.js.
import { isNear } from "./evidence.js?v=655997b2db";
const ROWS = [
  ["ribe", 700, null, true, "north", ["arch"], ["philippsen", "natmus"], "A market place begins at Ribe, the first town in Denmark.", "En marknadsplats börjar i Ribe, Danmarks första stad."],
  ["birka", 750, null, true, "north", ["arch"], ["unesco"], "Birka begins on an island in Mälaren.", "Birka börjar växa på en ö i Mälaren."],
  ["salme", 750, null, true, "north", ["arch"], ["salme"], "Two ships with 41 dead warriors are buried at Salme on the other side of the Baltic Sea.", "Två skepp med 41 döda krigare begravs i Salme på andra sidan Östersjön."],
  ["baghdad", 762, null, false, "world", ["research"], ["world"], "The caliph founds Baghdad. It grows into one of the largest cities in the world.", "Kalifen grundar Bagdad. Den växer till en av världens största städer.", "m"],
  ["trade790", 790, null, true, "north", ["arch"], ["philippsen"], "Goods from Arctic Norway and the Middle East increase in Ribe: some researchers let the Viking Age begin here.", "Varor från Nordnorge och Mellanöstern ökar i Ribe: en del forskare låter vikingatiden börja här."],
  ["lindisfarne", 793, null, false, "north", ["written"], ["alcuin"], "The monastery on Lindisfarne is attacked. This is the start of the Viking Age in many schoolbooks.", "Klostret på Lindisfarne anfalls. Det är vikingatidens början i många skolböcker."],
  ["charlemagne", 800, null, false, "world", ["written"], ["world"], "Charlemagne is crowned emperor in Rome.", "Karl den store kröns till kejsare i Rom."],
  ["hedeby", 808, null, false, "north", ["written"], ["unesco"], "The Danish king moves the merchants of Reric to Hedeby.", "Danernas kung flyttar köpmännen från Reric till Hedeby."],
  ["ulster", 821, null, false, "north", ["written"], ["ulster"], "Raiders take many women prisoners near Dublin.", "Plundrare tar många kvinnor till fånga nära Dublin."],
  ["ansgar", 829, null, false, "north", ["written"], ["rimbert"], "Ansgar preaches in Birka.", "Ansgar predikar i Birka."],
  ["oseberg", 834, null, false, "north", ["arch"], ["khm"], "Two women are buried in the Oseberg ship.", "Två kvinnor begravs i Osebergsskeppet."],
  ["rhos", 839, null, false, "north", ["written"], ["bertin"], "Men called Rhos come to the emperor’s court. They turn out to be Swedes.", "Män som kallas Rhos kommer till kejsarens hov. De visar sig vara svear."],
  ["paris", 845, null, false, "north", ["written"], ["bertin"], "A fleet sails up the Seine to Paris and is paid to leave.", "En flotta seglar uppför Seine till Paris och får betalt för att fara."],
  ["constantinople860", 860, null, false, "north", ["written"], ["photius"], "Ships of the Rus attack Constantinople. Photius preaches about it at once.", "Rusernas skepp anfaller Konstantinopel. Photius predikar om det genast."],
  ["rurik", 862, null, false, "north", ["later"], ["nestor"], "Rurik is invited to rule among the Rus, says a chronicle some 250 years later.", "Rurik bjuds in att styra bland ruserna, säger en krönika omkring 250 år senare."],
  ["diamond", 868, null, false, "world", ["arch"], ["world"], "The Diamond Sutra is printed in China: the oldest printed book with a date.", "Diamantsutran trycks i Kina: den äldsta tryckta boken med datum.", "m"],
  ["army", 873, null, false, "north", ["arch", "written"], ["heathwood", "alcuin"], "The great army spends the winter at Repton in England.", "Den stora hären övervintrar i Repton i England."],
  ["ash", 877, null, true, "north", ["arch"], ["tephra"], "Ash falls over Iceland. The first farms lie just above it.", "Aska faller över Island. De första gårdarna ligger strax ovanför."],
  ["gokstad", 900, null, true, "north", ["arch"], ["khm"], "A man is buried in the Gokstad ship.", "En man begravs i Gokstadsskeppet."],
  ["tang", 907, null, false, "world", ["research"], ["world"], "The Tang dynasty in China falls.", "Tangdynastin i Kina faller."],
  ["fadlan", 922, null, false, "north", ["written"], ["fadlan"], "Ibn Fadlan meets the Rus at the Volga.", "Ibn Fadlan möter ruserna vid Volga."],
  ["althing", 930, null, true, "north", ["later"], ["ari"], "Iceland gets a common assembly, the Althing, according to Ari.", "Island får ett gemensamt ting, alltinget, enligt Ari.", "m"],
  ["song", 960, null, false, "world", ["research"], ["world"], "The Song dynasty begins in China.", "Songdynastin börjar i Kina."],
  ["harald", 965, null, true, "north", ["written", "rune"], ["widukind", "rundata"], "Harald Bluetooth of Denmark is baptised.", "Harald Blåtand av Danmark döps."],
  ["cairo", 969, null, false, "world", ["research"], ["world"], "Cairo is founded.", "Kairo grundas.", "m"],
  ["birkaend", 975, null, true, "north", ["arch"], ["unesco"], "Birka is abandoned. Sigtuna takes over.", "Birka överges. Sigtuna tar över."],
  ["greenland", 985, null, true, "north", ["later"], ["ari"], "Erik the Red settles in Greenland, according to Ari. Finds agree roughly.", "Erik Röde bosätter sig på Grönland, enligt Ari. Fynden stämmer ungefär."],
  ["danegeld", 991, null, false, "north", ["written"], ["alcuin"], "England pays 10,000 pounds to make a fleet leave.", "England betalar 10 000 pund för att en flotta ska fara."],
  ["coins", 995, null, true, "north", ["arch"], ["jonsson"], "Olof Skötkonung has the first Swedish coins struck in Sigtuna.", "Olof Skötkonung låter slå de första svenska mynten i Sigtuna."],
  ["icelandfaith", 1000, null, true, "north", ["later"], ["ari"], "The Althing decides that Iceland shall be Christian (999 or 1000).", "Alltinget beslutar att Island ska vara kristet (999 eller 1000)."],
  ["newfoundland", 1021, null, false, "north", ["arch"], ["kuitems"], "Norse people fell trees at L’Anse aux Meadows in Newfoundland.", "Nordbor fäller träd vid L’Anse aux Meadows på Newfoundland."],
  ["ingvar", 1041, null, true, "north", ["later", "rune"], ["ingvarsaga", "rundata"], "Ingvar’s voyage to the east ends in disaster. The stones tell of it; the year comes from later annals.", "Ingvars färd österut slutar i katastrof. Stenarna berättar om den; året kommer från senare annaler."],
  ["skuldelev", 1042, null, true, "north", ["arch"], ["vsm"], "The longship later found at Skuldelev is built near Dublin.", "Långskeppet som senare hittas i Skuldelev byggs nära Dublin."],
  ["supernova", 1054, null, false, "world", ["written"], ["world"], "Chinese astronomers see a new star, bright enough to be seen by day. Its remains are the Crab Nebula.", "Kinesiska astronomer ser en ny stjärna, så stark att den syns på dagen. Resterna är Krabbnebulosan.", "m"],
  ["stamford", 1066, null, false, "north", ["written"], ["alcuin"], "King Harald of Norway falls at Stamford Bridge in England. In English books the Viking Age ends here.", "Kung Harald av Norge faller vid Stamford Bridge i England. I engelska böcker slutar vikingatiden här."],
  ["adam", 1075, null, true, "north", ["written"], ["adam"], "Adam of Bremen describes the peoples and islands of the north.", "Adam av Bremen beskriver Nordens folk och öar."],
  ["crusade", 1096, null, false, "world", ["written"], ["world"], "The First Crusade sets out.", "Det första korståget ger sig av.", "m"],
  ["laststones", 1100, null, true, "north", ["rune"], ["rundata", "raa"], "The custom of raising runestones fades away in Uppland. In Sweden the Viking Age is usually said to end around here.", "Seden att resa runstenar dör ut i Uppland. I Sverige brukar man säga att vikingatiden slutar ungefär här."],
];
export const EVENTS = Object.freeze(ROWS.map(([id, year, end, about, side, evidence, sources, en, sv, flags = ""]) => Object.freeze({
  id, year, end, about, side, evidence, sources, en, sv, memory: flags.includes("m"), near: isNear(evidence),
})));
export const PERIOD = Object.freeze([700, 1100]);
/** Different ways to draw the borders: [first, last, English, Swedish]. */
export const BORDERS = Object.freeze([
  Object.freeze({ id: "school", from: 793, to: 1066, en: "English books: Lindisfarne to Stamford Bridge", sv: "Engelska böcker: Lindisfarne till Stamford Bridge" }),
  Object.freeze({ id: "sweden", from: 750, to: 1100, en: "Often in Sweden: Birka to the last runestones", sv: "Ofta i Sverige: Birka till de sista runstenarna" }),
  Object.freeze({ id: "denmark", from: 800, to: 1050, en: "Round numbers in Denmark and Norway", sv: "Runda tal i Danmark och Norge" }),
  Object.freeze({ id: "trade", from: 790, to: 1050, en: "Start by the trade goods in Ribe (790, give or take 10 years)", sv: "Början efter handelsvarorna i Ribe (790, tio år hit eller dit)" }),
]);
