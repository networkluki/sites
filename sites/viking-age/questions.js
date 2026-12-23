// Eight questions, each with the picture you get from all kinds of sources and the picture that is
// left when only evidence from the time itself counts. The statements are in claims.js.
const Q = (id, en, sv) => Object.freeze({ id, en, sv });
export const QUESTIONS_ASKED = Object.freeze([
  Q("vinland",
    { title: "Who reached America?", all: "Leif Eriksson, son of Erik the Red, found Vinland. Others followed, spent a few winters there and left after conflicts with the people who already lived in the land.", near: "Somebody from the north cut wood with metal tools in Newfoundland in the year 1021 and built houses there. We have no names and no story." },
    { title: "Vem kom till Amerika?", all: "Leif Eriksson, son till Erik Röde, hittade Vinland. Andra följde efter, stannade några vintrar och gav sig av efter strider med människorna som redan bodde där.", near: "Någon från Norden högg trä med metallverktyg på Newfoundland år 1021 och byggde hus där. Vi har inga namn och ingen berättelse." }),
  Q("who",
    { title: "Who were the Vikings?", all: "Brave seafarers and heroes, sung about in the sagas: a people called the Vikings.", near: "Farmers, traders, craftspeople, slaves and warriors in Scandinavia. “Viking” was something a few men did or were, and to some it meant the enemy." },
    { title: "Vilka var vikingarna?", all: "Modiga sjöfarare och hjältar som sagorna berättar om: ett folk som hette vikingar.", near: "Bönder, handelsmän, hantverkare, slavar och krigare i Norden. ”Viking” var något några män gjorde eller var, och för en del betydde ordet fienden." }),
  Q("raids",
    { title: "Why did the raids begin?", all: "The sons of Ragnar Lodbrok took revenge for their father, and bold men from a poor land sailed out.", near: "Attacks are well documented from 793 on, and warriors were crossing the Baltic Sea before that. No source from the time says why." },
    { title: "Varför började plundringstågen?", all: "Ragnar Lodbroks söner hämnades sin far, och djärva män från ett fattigt land seglade ut.", near: "Anfallen är väl belagda från 793, och krigare for över Östersjön redan före det. Ingen källa från tiden säger varför." }),
  Q("gods",
    { title: "What did they believe?", all: "Nine worlds around the ash tree Yggdrasil, Odin on his throne, Loki’s tricks and in the end Ragnarök: a complete story.", near: "Thor was called on to protect graves and runes, people wore hammer amulets, and they gave the dead things to take with them. No complete story is known from the time." },
    { title: "Vad trodde de på?", all: "Nio världar runt asken Yggdrasil, Oden på sin tron, Lokes knep och till sist Ragnarök: en hel berättelse.", near: "Tor bads skydda gravar och runor, folk bar hammare som smycke, och de döda fick saker med sig. Ingen hel berättelse är känd från tiden." }),
  Q("warriors",
    { title: "Did women fight?", all: "Shield-maidens fought beside the men.", near: "One woman in Birka was buried with a warrior’s full equipment. What she did in life the grave cannot tell for certain, and researchers disagree." },
    { title: "Stred kvinnor?", all: "Sköldmör stred vid männens sida.", near: "En kvinna i Birka begravdes med en krigares hela utrustning. Vad hon gjorde i livet kan graven inte säga säkert, och forskarna är oense." }),
  Q("kings",
    { title: "Who ruled Sweden?", all: "A long line of kings in Uppsala, descended from the god Frey, ruled all of Sweden.", near: "A few kings are named, and they had to ask the assembly. Local great men boasted that they owned whole districts. Nobody from the time tells how or when the kingdom came together." },
    { title: "Vem styrde Sverige?", all: "En lång rad kungar i Uppsala, som stammade från guden Frej, styrde hela Sverige.", near: "Några få kungar nämns, och de måste fråga tinget. Lokala stormän skröt med att de ägde hela bygder. Ingen från tiden berättar hur eller när riket blev ett." }),
  Q("iceland",
    { title: "How was Iceland settled?", all: "Ingólfr Arnarson was the first settler. Chiefs who fled from King Harald Fairhair followed him.", near: "People began to live there around 870: a layer of ash, dated to about 877, lies under almost all the farms. Their names we do not know." },
    { title: "Hur fick Island sina invånare?", all: "Ingólfr Arnarson var den förste nybyggaren. Efter honom kom hövdingar som flydde från kung Harald Hårfagre.", near: "Människor började bo där omkring 870: ett lager aska från ungefär 877 ligger under nästan alla gårdar. Deras namn vet vi inte." }),
  Q("funeral",
    { title: "How were the dead buried?", all: "Like the god Balder: the ship was pushed out on the water and set on fire.", near: "In many ways: burnt or unburnt, in the ground, in chambers, in boats, under mounds and inside stone ships. One traveller saw a ship burnt, on land." },
    { title: "Hur begravdes de döda?", all: "Som guden Balder: skeppet sköts ut på vattnet och tändes på.", near: "På många sätt: brända eller obrända, i jorden, i kammare, i båtar, under högar och inuti skeppssättningar. En resenär såg ett skepp brännas, på land." }),
]);
export const QUESTION_IDS = Object.freeze(QUESTIONS_ASKED.map((q) => q.id));
