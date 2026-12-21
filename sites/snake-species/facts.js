// The fact cards, record holders, myths, the Swedish comparison and the first-aid lists. Pure data
// in both languages; `src` points to sources.js. First-aid points without a source are left out.
const f = (id, src, en, sv) => Object.freeze({ id, src: Object.freeze(src), en: Object.freeze(en), sv: Object.freeze(sv) });

export const FACTS = Object.freeze([
  f("count", ["ne-ormar", "rdb-stat"],
    { title: "How many are there?", text: "About 4,000 species of snake are known, and new ones are described every year. They live almost everywhere except in the coldest regions and on some islands: Ireland and New Zealand have no native land snakes." },
    { title: "Hur många finns det?", text: "Omkring 4 000 ormarter är kända, och nya beskrivs varje år. De lever nästan överallt utom i de kallaste områdena och på vissa öar: Irland och Nya Zeeland har inga inhemska landlevande ormar." }),
  f("smell", ["tongue"],
    { title: "Smelling with the tongue", text: "A snake flicks out its tongue to collect scent particles and carries them to the Jacobson's organ in the roof of the mouth. Each tip of the forked tongue samples its own side, so the snake can tell from which direction a scent is strongest. The tongue cannot sting." },
    { title: "Luktar med tungan", text: "Ormen spelar med tungan för att fånga doftpartiklar och för dem till Jacobsons organ i gommen. Varje spets på den kluvna tungan tar prov på sin sida, så ormen kan avgöra varifrån doften är starkast. Tungan kan inte stickas." }),
  f("heat", ["gracheva"],
    { title: "Seeing heat", text: "Pit vipers, pythons and many boas have small pits on the face that sense infrared heat. They let the snake find a warm animal in complete darkness. The signal is carried by an ion channel called TRPA1, the same one that lets us feel the sting of wasabi." },
    { title: "Ser värme", text: "Gropormar, pytonormar och många boaormar har små gropar i ansiktet som känner av värmestrålning. Med dem kan ormen hitta ett varmt djur i totalt mörker. Signalen förs vidare av jonkanalen TRPA1, samma som får oss att känna hettan i wasabi." }),
  f("hearing", ["uq-hearing"],
    { title: "No outer ears, but not deaf", text: "Snakes have no ear openings. They feel vibrations in the ground, and tests published in 2023 showed that they also react to sound in the air." },
    { title: "Inga öron, men inte döva", text: "Ormar har inga öronöppningar. De känner vibrationer i marken, och försök som publicerades 2023 visade att de också reagerar på ljud i luften." }),
  f("jaws", ["ls-swallow"],
    { title: "Swallowing something wider than the head", text: "The jaws do not come out of joint. The two halves of the lower jaw are joined at the front by stretchy tissue, and a movable bone at the back lets the mouth open very wide. The snake then walks its jaws over the prey, one side at a time." },
    { title: "Sväljer byten som är bredare än huvudet", text: "Käkarna går inte ur led. Underkäkens två halvor hålls ihop framtill av töjbar vävnad, och ett rörligt ben längst bak låter munnen öppnas mycket stort. Sedan \"går\" ormen med käkarna över bytet, en sida i taget." }),
  f("shedding", ["shedding"],
    { title: "Changing skin", text: "A snake sheds its outer skin several times a year, and more often while it is growing fast. Before that the eyes turn cloudy, because even the clear scale that covers each eye is replaced. The old skin usually comes off in one piece, inside out." },
    { title: "Ömsar skinn", text: "Ormen ömsar sitt yttre skinn flera gånger om året, och oftare när den växer snabbt. Innan dess blir ögonen grumliga, för även det genomskinliga fjäll som täcker ögat byts ut. Det gamla skinnet lossnar oftast i ett stycke, ut och in." }),
  f("venomtypes", ["medicina", "who-treatment"],
    { title: "What venom does", text: "Snake venom is a mixture of many substances. Neurotoxins block the signals between nerves and muscles and can stop breathing. Haemotoxins disturb blood clotting and blood vessels and cause bleeding. Cytotoxins destroy tissue around the bite. Many species have more than one kind." },
    { title: "Vad giftet gör", text: "Ormgift är en blandning av många ämnen. Nervgifter blockerar signalerna mellan nerver och muskler och kan slå ut andningen. Blodgifter stör blodets levring och blodkärlen och ger blödningar. Cellgifter förstör vävnaden runt bettet. Många arter har mer än en sort." }),
  f("venompoison", ["nhm-venom"],
    { title: "Two ways to be toxic", text: "Venom is injected, by a bite or a sting. Poison does harm when it is touched or eaten. Snakes with toxic bites are therefore venomous. A few, like the tiger keelback, are both venomous and poisonous." },
    { title: "Giftig på två sätt", text: "Engelskan skiljer mellan venom, gift som sprutas in med bett eller stick, och poison, gift som skadar när man rör vid eller äter något. På svenska säger vi giftorm om ormar som biter med gift. Några få arter, som Rhabdophis tigrinus, är giftiga på båda sätten." }),
  f("constriction", ["boback"],
    { title: "Constriction stops the blood", text: "Constrictors were long said to suffocate their prey. Measurements on rats squeezed by boas showed that the blood pressure in the arteries fell by half within seconds: the heart can no longer pump blood around the body." },
    { title: "Att krama stoppar blodet", text: "Länge sades det att ormar som kramar sina byten kväver dem. Mätningar på råttor som kramades av boaormar visade att blodtrycket i artärerna halverades på några sekunder: hjärtat orkar inte längre pumpa runt blodet." }),
  f("ntd", ["who-facts", "who-strategy"],
    { title: "A neglected health problem", text: "The World Health Organization (WHO) estimates that about 5.4 million people are bitten by snakes each year and that roughly 81,000 to 138,000 die. About three times as many are left with amputations or other permanent injuries. In 2017 WHO put snakebite envenoming on its list of neglected tropical diseases; the goal is to halve deaths and disability by 2030." },
    { title: "Ett bortglömt hälsoproblem", text: "Världshälsoorganisationen (WHO) uppskattar att omkring 5,4 miljoner människor blir ormbitna varje år och att ungefär 81 000 till 138 000 dör. Omkring tre gånger så många får amputationer eller andra bestående skador. 2017 satte WHO upp förgiftning av ormbett på sin lista över försummade tropiska sjukdomar; målet är att halvera dödsfallen och skadorna till 2030." }),
  f("nature", ["cornell-seeds", "ksu-benefit", "nvv-orm"],
    { title: "Why snakes matter", text: "Snakes keep the numbers of mice, voles and rats down, and are food for birds of prey and other animals. Researchers at Cornell University found 971 seeds in the guts of 50 rattlesnakes: by eating seed-eating rodents, snakes may even help plants spread." },
    { title: "Varför ormar är viktiga", text: "Ormar håller nere antalet möss, sorkar och råttor och är mat åt rovfåglar och andra djur. Forskare vid Cornell University hittade 971 frön i magarna på 50 skallerormar: genom att äta fröätande gnagare kan ormar till och med hjälpa växter att spridas." }),
]);

/** The four classic ways of moving; each has a drawing in diagrams.js. */
export const MOVES = Object.freeze([
  f("lateral", ["nzp-move", "jayne"],
    { title: "Lateral undulation", text: "The body bends in waves and pushes sideways against stones, grass or water. This is the most common way of moving." },
    { title: "Slingrande (lateral undulation)", text: "Kroppen böjer sig i vågor och trycker i sidled mot stenar, gräs eller vatten. Det är det vanligaste sättet." }),
  f("rectilinear", ["nzp-move", "jayne"],
    { title: "Rectilinear", text: "The snake moves straight ahead. Muscles lift the belly scales, move them forward and pull the body after. Heavy vipers, boas and pythons often do this." },
    { title: "Rakt fram (rectilinear)", text: "Ormen rör sig rakt framåt. Muskler lyfter bukfjällen, för dem framåt och drar kroppen efter. Tunga huggormsarter, boaormar och pytonormar gör ofta så." }),
  f("concertina", ["nzp-move", "jayne"],
    { title: "Concertina", text: "The body is folded like an accordion to get a grip, then the front stretches forward and the rest is pulled up. Useful in tunnels and when climbing." },
    { title: "Dragspel (concertina)", text: "Kroppen veckas som ett dragspel för att få grepp, sedan sträcks framdelen fram och resten dras efter. Bra i gångar och vid klättring." }),
  f("sidewinding", ["nzp-move", "jayne"],
    { title: "Sidewinding", text: "Parts of the body are lifted and laid down sideways, so the snake rolls across loose sand and leaves separate, slanting tracks." },
    { title: "Sidvindning (sidewinding)", text: "Delar av kroppen lyfts och läggs ner i sidled, så att ormen rullar fram över lös sand och lämnar separata, sneda spår." }),
]);

/** Record holders; `species` opens the detail view. */
export const RECORDS = Object.freeze([
  Object.freeze({ id: "longest", species: "malayopython-reticulatus", src: ["gwr-wild"],
    en: { label: "Longest", text: "7.22 m is the longest measured wild snake; one in captivity reached 7.67 m." }, sv: { label: "Längst", text: "7,22 m är den längsta uppmätta vilda ormen; en i fångenskap nådde 7,67 m." } }),
  Object.freeze({ id: "heaviest", species: "eunectes-murinus", src: ["gwr-anaconda"],
    en: { label: "Heaviest", text: "Among 780 wild anacondas measured by researchers the heaviest weighed 97.5 kg. Higher figures are often quoted but poorly documented." }, sv: { label: "Tyngst", text: "Bland 780 vilda anakondor som forskare mätt vägde den tyngsta 97,5 kg. Högre siffror nämns ofta men är dåligt belagda." } }),
  Object.freeze({ id: "smallest", species: "tetracheilostoma-carlae", src: ["wiki-carlae", "pbs-carlae"],
    en: { label: "Smallest", text: "About 10 cm when fully grown." }, sv: { label: "Minst", text: "Omkring 10 cm som fullvuxen." } }),
  Object.freeze({ id: "longestvenomous", species: "ophiophagus-hannah", src: ["adw-ophiophagus", "natgeo-king-cobra"],
    en: { label: "Longest venomous snake", text: "Up to about 5.7 m." }, sv: { label: "Längsta giftormen", text: "Upp till omkring 5,7 m." } }),
  Object.freeze({ id: "fangs", species: "bitis-gabonica", src: ["adw-bitis-gabonica"],
    en: { label: "Longest fangs", text: "Up to about 5 cm." }, sv: { label: "Längsta gifttänderna", text: "Upp till omkring 5 cm." } }),
  Object.freeze({ id: "toxic", species: "oxyuranus-microlepidotus", src: ["am-inland-taipan"],
    en: { label: "Most toxic venom in tests on mice", text: "This is not the same as the most dangerous snake for people. That also depends on how often it meets people, how much venom it injects and whether there is care nearby." }, sv: { label: "Giftigast gift i försök på möss", text: "Det är inte samma sak som den farligaste ormen för människor. Det beror också på hur ofta den möter människor, hur mycket gift den sprutar in och om det finns vård i närheten." } }),
]);

export const MYTHS = Object.freeze([
  f("jaw", ["ls-swallow"], { title: "Snakes dislocate their jaws to swallow", text: "No. The jaw bones are loosely joined and connected by stretchy tissue, so the mouth can open very wide without anything coming out of joint." },
    { title: "Ormar drar käken ur led när de sväljer", text: "Nej. Käkbenen är löst fogade och hålls ihop av töjbar vävnad, så munnen kan öppnas mycket stort utan att något går ur led." }),
  f("rhyme", ["rm-rhyme", "natgeo-coral"], { title: "Colour rhymes tell you if a coral snake is dangerous", text: "Do not trust them. The rhyme about red and yellow rings has many exceptions: snakes with unusual patterns occur, and in Mexico and further south it does not work at all. Keep your distance from every snake you cannot identify with certainty." },
    { title: "Färgramsor avslöjar om en korallorm är farlig", text: "Lita inte på dem. Ramsan om röda och gula ringar har många undantag: ormar med ovanliga mönster förekommer, och från Mexiko och söderut stämmer den inte alls. Håll avstånd till varje orm du inte säkert känner igen." }),
  f("head", ["ag-heads"], { title: "You can recognise a venomous snake by its triangular head", text: "No. Many venomous snakes, such as kraits and coral snakes, have narrow, rounded heads, and many snakes without venom flatten their heads into a triangle when frightened. Pupil shape is not a safe sign either: cobras and mambas have round pupils." },
    { title: "Man känner igen en giftorm på det trekantiga huvudet", text: "Nej. Många giftormar, som kraiter och korallormar, har smala, rundade huvuden, och många giftfria ormar plattar till huvudet till en trekant när de blir rädda. Pupillens form är inte heller säker: kobror och mambor har runda pupiller." }),
  f("baby", ["llu-baby"], { title: "Young rattlesnakes are more dangerous than adults", text: "No. Adults inject more venom and their bites are on average more severe. A bite from a young snake is still an emergency." },
    { title: "Unga skallerormar är farligare än vuxna", text: "Nej. Vuxna sprutar in mer gift och deras bett är i genomsnitt allvarligare. Ett bett av en ung orm är ändå en nödsituation." }),
  f("chase", ["gibbons-dorcas"], { title: "Snakes chase people", text: "Snakes defend themselves; they do not hunt people. When researchers approached 45 wild cottonmouths, about half tried to get away, and most of the rest warned before biting. A snake that comes towards you is probably on its way to shelter." },
    { title: "Ormar jagar människor", text: "Ormar försvarar sig, men de jagar inte människor. När forskare gick fram till 45 vilda vattenmockasiner försökte ungefär hälften ta sig därifrån, och de flesta andra varnade innan de bet. En orm som kommer mot dig är troligen på väg till skydd." }),
  f("milk", ["mdc-milksnake"], { title: "Milksnakes drink milk from cows", text: "No. They visit barns to catch mice. A snake's mouth full of small sharp teeth is not made for sucking." },
    { title: "Mjölksnokar diar kor", text: "Nej. De kommer till lador för att fånga möss. En ormmun full av små vassa tänder är inte gjord för att suga." }),
  f("suck", ["1177-huggorm", "medicina", "who-treatment"], { title: "You should suck out the venom", text: "No. It does not help and can do harm, and so can cutting the wound, tying a tourniquet or using ice. Keep still and call for help at once." },
    { title: "Man ska suga ut giftet", text: "Nej. Det hjälper inte och kan skada, och detsamma gäller att skära i såret, dra åt ett skärp eller kyla med is. Håll dig stilla och ring efter hjälp genast." }),
  f("deaf", ["uq-hearing"], { title: "Snakes are deaf", text: "No. They have an inner ear and react both to vibrations in the ground and to sound in the air, although they hear less well than we do." },
    { title: "Ormar är döva", text: "Nej. De har ett inneröra och reagerar både på vibrationer i marken och på ljud i luften, även om de hör sämre än vi." }),
  f("dead", ["smithsonian-dead"], { title: "A dead snake cannot bite", text: "It can. The bite reflex can remain for hours, even in a severed head. Never touch a dead venomous snake." },
    { title: "En död orm kan inte bitas", text: "Det kan den. Bettreflexen kan finnas kvar i timmar, även i ett avhugget huvud. Rör aldrig en död giftorm." }),
  f("slimy", ["shedding"], { title: "Snakes are slimy", text: "No. The skin is dry and covered with scales of keratin, the same material as in our nails. It can look wet because it shines." },
    { title: "Ormar är slemmiga", text: "Nej. Huden är torr och täckt av fjäll av keratin, samma ämne som i våra naglar. Den kan se våt ut för att den blänker." }),
]);

/** The three Swedish snakes side by side: row label and one cell per species (same order as SWEDISH_IDS). */
export const SWEDISH_ROWS = Object.freeze([
  Object.freeze({ id: "venom", en: ["Venom", "Yes. Always seek care after a bite", "No", "No"], sv: ["Gift", "Ja. Sök alltid vård efter ett bett", "Nej", "Nej"] }),
  Object.freeze({ id: "back", en: ["Back", "Usually a dark zigzag band; some are completely black", "Usually plain grey, brown or black", "Two rows of small dark spots, sometimes joined"], sv: ["Rygg", "Oftast ett mörkt sicksackband; vissa är helt svarta", "Oftast enfärgat grå, brun eller svart", "Två rader små mörka fläckar, ibland sammanväxta"] }),
  Object.freeze({ id: "head", en: ["Head and neck", "Often a dark X or V on the back of the head", "Usually two yellow or white patches on the neck; they can be missing", "A dark stripe through the eye"], sv: ["Huvud och nacke", "Ofta ett mörkt X eller V baktill på huvudet", "Oftast två gula eller vita nackfläckar; de kan saknas", "Ett mörkt streck genom ögat"] }),
  Object.freeze({ id: "pupil", en: ["Pupil", "A vertical slit", "Round", "Round"], sv: ["Pupill", "Lodrät springa", "Rund", "Rund"] }),
  Object.freeze({ id: "body", en: ["Body and scales", "Stout; scales with a ridge", "Slender; scales with a ridge", "Slender; smooth, shiny scales"], sv: ["Kropp och fjäll", "Kraftig; fjäll med köl", "Slank; fjäll med köl", "Slank; släta, blanka fjäll"] }),
  Object.freeze({ id: "size", en: ["Length", "Rarely over 70 cm", "Up to about 125 cm", "About 60–70 cm"], sv: ["Längd", "Sällan över 70 cm", "Upp till omkring 125 cm", "Omkring 60–70 cm"] }),
  Object.freeze({ id: "young", en: ["Young", "Live young", "Eggs, often in compost or manure", "Live young"], sv: ["Ungar", "Föder levande ungar", "Lägger ägg, ofta i kompost eller gödsel", "Föder levande ungar"] }),
  Object.freeze({ id: "where", en: ["Where", "Almost all of Sweden", "Mostly southern and central Sweden, near water", "Southern and central Sweden, warm and stony places; rare"], sv: ["Var", "Nästan hela landet", "Mest i södra och mellersta Sverige, nära vatten", "Södra och mellersta Sverige, varma och steniga platser; ovanlig"] }),
]);

const step = (id, src, en, sv) => Object.freeze({ id, src: Object.freeze(src), en, sv });
export const BITE_DO = Object.freeze([
  step("call", ["1177-huggorm", "who-treatment"], "Call the emergency number at once: 112 in Sweden, your local number elsewhere. Do it even if the person feels well; a serious reaction can come later.", "Ring nödnumret genast: 112 i Sverige, det lokala numret i andra länder. Gör det även om personen mår bra; en allvarlig reaktion kan komma senare."),
  step("away", ["msd", "niosh"], "Move away, out of the snake's reach.", "Gå undan, utom räckhåll för ormen."),
  step("calm", ["1177-huggorm", "medicina"], "Stay calm and rest. The venom spreads faster if you move around.", "Håll dig lugn och vila. Giftet sprids fortare om du anstränger dig."),
  step("still", ["1177-huggorm", "medicina"], "Keep the bitten part of the body still.", "Håll den bitna kroppsdelen stilla."),
  step("tight", ["1177-huggorm", "medicina"], "Take off rings, watches, shoes and tight clothes near the bite, because the area can swell.", "Ta av ringar, klocka, skor och åtsittande kläder nära bettet, eftersom området kan svullna."),
  step("care", ["who-treatment", "niosh"], "Get to medical care without delay, and let someone else drive.", "Ta dig till vård utan dröjsmål, och låt någon annan köra."),
  step("look", ["niosh"], "If it can be done safely and without losing time, remember what the snake looked like or take a photo from a distance.", "Om det går säkert och utan att ni förlorar tid: lägg märke till hur ormen såg ut eller ta en bild på avstånd."),
]);
export const BITE_DONT = Object.freeze([
  step("cut", ["who-treatment", "medicina"], "Do not cut the wound.", "Skär inte i såret."),
  step("suck", ["1177-huggorm", "who-treatment", "medicina"], "Do not try to suck out the venom.", "Försök inte suga ut giftet."),
  step("tourniquet", ["1177-huggorm", "medicina"], "Do not tie a tourniquet, belt or cord around the limb.", "Dra inte åt ett skärp, snöre eller liknande runt kroppsdelen."),
  step("ice", ["1177-huggorm", "medicina"], "Do not cool with ice and do not heat the bite.", "Kyl inte med is och värm inte bettet."),
  step("chase", ["livescience-bitten"], "Do not chase, catch or kill the snake.", "Jaga, fånga eller döda inte ormen."),
  step("remedy", ["who-treatment"], "Do not use traditional medicines or \"black stones\"; they delay real care.", "Använd inte huskurer eller \"svarta stenar\"; de fördröjer riktig vård."),
]);
