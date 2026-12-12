// Bilingual content and data. Facts are checked against the sources in SOURCES;
// approximate figures are labelled as such in the text. Every { sv, en } pair must be
// complete (checked by the tests).

// --- long texts (arrays of paragraphs) ---------------------------------------------------

export const TEXT = {
  lead: {
    sv: [
      "Den 18 juni 2023 imploderade ubåten Titan, byggd och driven av det amerikanska företaget OceanGate, under ett dyk till Titanics vrak i Nordatlanten. Alla fem ombord omkom. Här förklaras hur Titan var byggd, vad djuphavet gör med ett tryckskrov och vad de tre officiella utredningarna kom fram till.",
    ],
    en: [
      "On 18 June 2023 the submersible Titan, built and operated by the US company OceanGate, imploded during a dive to the wreck of the Titanic in the North Atlantic. All five people aboard died. This page explains how Titan was built, what deep water does to a pressure hull, and what the three official investigations found.",
    ],
  },
  notice: {
    sv: [
      "Varje simulering på sidan är en idealiserad illustration byggd på läroboksfysik – inte en rekonstruktion av vad som hände. Människor visas aldrig i modellen eller animationerna.",
    ],
    en: [
      "Every simulation on this page is an idealised illustration based on textbook physics – not a reconstruction of what happened. People are never shown in the model or the animations.",
    ],
  },
  modelIntro: {
    sv: [
      "Titan var en ubåt för fem personer: cirka 6,7 meter lång, 2,8 meter bred och 2,5 meter hög enligt OceanGates publicerade uppgifter, och vägde omkring 10 ton (uppgifterna om vikten varierar). OceanGate marknadsförde ett maxdjup på 4 000 meter och livsuppehållande system för upp till 96 timmar.",
      "Tryckskrovet – den del som höll människorna inne vid yttryck – var en cylinder av kolfiberkomposit, cirka 127 mm (5 tum) tjock och cirka 2,4 meter lång, med en innerdiameter på cirka 1,42 meter. Titanringar var limmade på båda ändarna, och två titankupoler var bultade mot ringarna. Titan klassades aldrig av något oberoende klassningssällskap.",
    ],
    en: [
      "Titan was a submersible for five people: about 6.7 m long, 2.8 m wide and 2.5 m high according to OceanGate's published figures, and roughly 10 tonnes (published weights differ). OceanGate advertised a maximum depth of 4,000 m and life support for up to 96 hours.",
      "The pressure hull – the part that kept the people inside at surface pressure – was a carbon-fibre composite cylinder about 127 mm (5 in) thick and about 2.4 m long, with an inner diameter of about 1.42 m. Titanium rings were glued to both ends, and two titanium domes were bolted to the rings. Titan was never classed by an independent classification society.",
    ],
  },
  implosionIntro: {
    sv: [
      "I havet ökar trycket med ungefär en atmosfär för var tionde meter (NOAA). Vid Titanics vrak, cirka 3 800 meter ner, är det ungefär 380 gånger trycket vid ytan. Titan gick förlorad på cirka 3 350 meters djup – rapporterna anger 3 341–3 363 meter – ungefär 500 meter över havsbotten.",
      "En implosion är motsatsen till en explosion: trycket utifrån krossar farkosten inåt. När ett tryckskrov ger vika på det här djupet blir kollapsen total. Ingen utredningsrapport anger någon exakt tid för förloppet. Experter har i efterhand uppskattat det till millisekunder – till exempel under 20 millisekunder (Eric Fusil, University of Adelaide, i The Conversation).",
      "Dra i djupreglaget eller tryck på ”Dyk” för att följa trycket. Värdena räknas fram med idealiserade formler.",
    ],
    en: [
      "In the sea, the pressure rises by about one atmosphere for every 10 metres of depth (NOAA). At the Titanic wreck, about 3,800 m down, it is roughly 380 times the pressure at the surface. Titan was lost at about 3,350 m – the reports give 3,341–3,363 m – roughly 500 m above the seafloor.",
      "An implosion is the opposite of an explosion: the pressure outside crushes the vessel inward. When a pressure hull fails at this depth, the failure is total. No investigation report gives an exact duration. Expert estimates published afterwards speak of milliseconds – for example under 20 milliseconds (Eric Fusil, University of Adelaide, writing in The Conversation).",
      "Move the depth slider or press “Descend” to follow the pressure. The values are computed with idealised formulas.",
    ],
  },
  adiabaticText: {
    sv: [
      "När en gas trycks ihop så snabbt att ingen värme hinner försvinna (adiabatisk kompression) blir den varmare: T₂ = T₁ · (V₁/V₂)^(γ−1), där γ = 1,4 för luft (NASA Glenn Research Center).",
      "Det här är en idealiserad läroboksmodell av en ideal gas utan värmeförluster. Den illustrerar fysiken; den säger inget säkert om förhållandena inne i Titan.",
    ],
    en: [
      "When a gas is compressed so quickly that no heat can escape (adiabatic compression), it heats up: T₂ = T₁ · (V₁/V₂)^(γ−1), with γ = 1.4 for air (NASA Glenn Research Center).",
      "This is an idealised textbook model of an ideal gas with no heat loss. It illustrates the physics; it says nothing certain about the conditions inside Titan.",
    ],
  },
  crackIntro: {
    sv: [
      "Simulatorn använder idealiserade läroboksformler för att visa varför även en liten läcka är så allvarlig på djupet. Den beskriver inte vad som hände Titan: alla tre utredningarna kom fram till att det var kolfiberskrovet som gav vika.",
    ],
    en: [
      "This simulator uses idealised textbook formulas to show why even a small leak is so serious at depth. It does not describe what happened to Titan: all three investigations concluded that it was the carbon-fibre hull that failed.",
    ],
  },
  crackAssumptions: {
    sv: [
      "Antaganden: konstant densitet; konstant tryckskillnad (den instängda luften trycker emot märkbart först när den är nästan helt hoptryckt); ett runt, skarpkantat hål som inte växer; en utflödeskoefficient Cd ≈ 0,6, typisk för skarpkantade öppningar (US Bureau of Reclamation). I verkligheten kan en spricka i ett hårt belastat fönster eller skrov växa mycket snabbt.",
    ],
    en: [
      "Assumptions: constant density; a constant pressure difference (the trapped air only pushes back noticeably once it is almost completely compressed); a round, sharp-edged hole that does not grow; a discharge coefficient Cd ≈ 0.6, typical for sharp-edged openings (US Bureau of Reclamation). In reality a crack in a heavily loaded window or hull can grow very quickly.",
    ],
  },
  viewportText: {
    sv: [
      "Fönster för djuphavet görs oftast av akrylplast (PMMA) formad som en stympad kon – en kon med spetsen avskuren. Fönstret sitter i ett passande koniskt säte i en metallfläns, med den breda sidan mot havet. Trycket utifrån pressar in fönstret i sätet och klämmer åt tätningen, så ju högre tryck, desto fastare sitter det (Marine Advanced Technology Education, MATE).",
      "För tryckkärl där människor vistas – bland annat ubåtar – ställer säkerhetsstandarden ASME PVHO-1 krav på fönstrens material, konstruktion, tillverkning, provning, kontroll, certifiering och märkning.",
    ],
    en: [
      "Deep-sea viewports are usually made of acrylic plastic (PMMA) shaped as a conical frustum – a cone with its tip cut off. The window sits in a matching conical seat in a metal flange, with the wide face towards the sea. The outside pressure pushes the window into its seat and squeezes the seal, so the higher the pressure, the more firmly it is held (Marine Advanced Technology Education, MATE).",
      "For pressure vessels for human occupancy – including submersibles – the ASME PVHO-1 safety standard sets requirements for the windows' material, design, fabrication, testing, inspection, certification and marking.",
    ],
  },
  dangerText: {
    sv: [
      "På 3 350 meter är tryckskillnaden över skrovet cirka 340 bar. I den idealiserade modellen skulle vatten pressas genom ett hål på bara 1 mm med cirka 250 m/s – ungefär 900 km/h – som en tunn, extremt kraftig stråle.",
      "Genom ett hål på en centimeter skulle kabinen i modellen fyllas på några minuter, genom ett på en millimeter på flera timmar. Men den verkliga faran är strukturell: en spricka i ett fönster eller skrov som bär hundratals ton kan växa, och ett strukturellt brott på det här djupet skulle med största sannolikhet bli totalt och nästan ögonblickligt.",
    ],
    en: [
      "At 3,350 m the pressure difference across the hull is about 340 bar. In the idealised model, water would be forced through even a 1 mm hole at about 250 m/s – roughly 900 km/h – as a thin, extremely powerful jet.",
      "Through a one-centimetre hole the model's cabin would fill in a few minutes, through a one-millimetre hole in several hours. But the real danger is structural: a crack in a window or hull that is carrying hundreds of tonnes can grow, and a structural failure at this depth would most likely be total and near-instant.",
    ],
  },
  titanViewportText: {
    sv: [
      "I en rättslig inlaga 2018, i en tvist med OceanGate, påstod David Lochridge, företagets tidigare chef för marina operationer, att Titans fönster bara var certifierat för 1 300 meter på grund av sin experimentella konstruktion, och att OceanGate inte ville betala för ett fönster för 4 000 meter. OceanGate bestred hans beskrivning, och tvisten förliktes i november 2018 (CBS News).",
      "Det är påståenden i en rättstvist, inte slutsatser från utredningarna. Utredningarna förklarade implosionen med att kolfiberskrovet gav vika.",
    ],
    en: [
      "In a 2018 court filing in a dispute with OceanGate, David Lochridge, the company's former director of marine operations, alleged that Titan's viewport was only certified to 1,300 m because of its experimental design, and that OceanGate would not pay for a viewport rated to 4,000 m. OceanGate disputed his account, and the case was settled in November 2018 (CBS News).",
      "These are allegations made in a lawsuit, not findings of the investigations. The investigations attributed the implosion to the failure of the carbon-fibre hull.",
    ],
  },
  materialsIntro: {
    sv: [
      "Varför sitter besättningen i djupdykande forskningsubåtar som Alvin och Limiting Factor i en titansfär, medan Titan hade en kolfibercylinder? Jämför idealiserade skrov i tryckleken och läs förklaringarna nedan.",
    ],
    en: [
      "Why do deep-diving research submersibles such as Alvin and Limiting Factor carry their crew in a titanium sphere, while Titan used a carbon-fibre cylinder? Compare idealised hulls in the playground and read the explanations below.",
    ],
  },
  diveIntro: {
    sv: ["NTSB numrerade Titans dyk och följde skadorna genom dem. Varje ruta nedan är ett dyk."],
    en: ["The NTSB numbered Titan's dives and traced the damage through them. Each square below is one dive."],
  },
  diveNote: {
    sv: [
      "OceanGates analys av data från realtidsövervakningen var bristfällig, så företaget insåg inte att Titan borde ha tagits ur drift efter dyk 80 (NTSB). Dyknumren är NTSB:s.",
    ],
    en: [
      "OceanGate's analysis of its real-time monitoring data was flawed, so the company did not realise that Titan should have been taken out of service after dive 80 (NTSB). Dive numbers as used by the NTSB.",
    ],
  },
  timelineIntro: {
    sv: ["Tiderna är ungefärliga. Tidiga uppgifter och utredningarnas senare redovisning skiljer sig något åt."],
    en: ["Times are approximate. Early statements and the investigations' later accounts differ slightly."],
  },
  investigationsIntro: {
    sv: [
      "Tre myndigheter utredde olyckan: amerikanska kustbevakningens haverikommission (Marine Board of Investigation), amerikanska NTSB och kanadensiska TSB. Deras viktigaste slutsatser, i klartext:",
    ],
    en: [
      "Three authorities investigated the loss: the US Coast Guard's Marine Board of Investigation, the US National Transportation Safety Board (NTSB) and the Transportation Safety Board of Canada (TSB). Their key findings, in plain language:",
    ],
  },
  memoryIntro: {
    sv: ["Fem människor omkom när Titan gick förlorad den 18 juni 2023. De nämns här med uppgifter som rapporterades offentligt då."],
    en: ["Five people died when Titan was lost on 18 June 2023. They are remembered here with facts that were publicly reported at the time."],
  },
  sourcesIntro: {
    sv: ["Fakta på sidan är kontrollerade mot de här källorna. Simuleringarna bygger på läroboksformler och är märkta som idealiserade där de visas."],
    en: ["The facts on this page were checked against these sources. The simulations use textbook formulas and are labelled as idealised where they appear."],
  },
};

// Explanations under the pressure playground: { title, paras }.
export const MATERIAL_TEXT = [
  {
    id: "sphere",
    title: { sv: "Varför sfärer?", en: "Why spheres?" },
    paras: {
      sv: [
        "En sfär fördelar lasten lika i alla riktningar. Med samma radie och väggtjocklek blir spänningen i en sfärs vägg hälften så stor som ringspänningen i en cylinders vägg, och det finns inga ändar som behöver egna förslutningar. Därför sitter besättningen i en sfär i djupdykande ubåtar som Alvin och Limiting Factor.",
      ],
      en: [
        "A sphere shares the load equally in every direction. For the same radius and wall thickness, the stress in a sphere's wall is half the hoop stress in a cylinder's wall, and there are no ends that need separate closures. That is why deep-diving submersibles such as Alvin and Limiting Factor carry their crew in a sphere.",
      ],
    },
  },
  {
    id: "titanium",
    title: { sv: "Varför titan?", en: "Why titanium?" },
    paras: {
      sv: [
        "Titanlegeringar som Ti-6Al-4V är starka – standardkvaliteten har en minsta sträckgräns på cirka 830 MPa (ASTM B265 Grade 5) – men väger bara cirka 4,4 ton per kubikmeter, och de står emot korrosion i havsvatten. Som andra metaller deformeras de märkbart innan de går sönder. Limiting Factors tryckskrov, klassat av DNV, är en titansfär med 1,5 meters innerdiameter och 90 mm tjock vägg.",
      ],
      en: [
        "Titanium alloys such as Ti-6Al-4V are strong – the standard grade has a minimum yield strength of about 830 MPa (ASTM B265 Grade 5) – yet weigh only about 4.4 tonnes per cubic metre, and they resist corrosion in seawater. Like other metals, they deform noticeably before they break. Limiting Factor's DNV-classed pressure hull is a titanium sphere with an inner diameter of 1.5 m and a 90 mm thick wall.",
      ],
    },
  },
  {
    id: "steel",
    title: { sv: "Stål", en: "Steel" },
    paras: {
      sv: [
        "Höghållfasta stål som HY-100 (minsta sträckgräns 100 ksi, cirka 690 MPa) används i militära ubåtar. Stål är starkt och välbeprövat men ungefär 1,8 gånger så tungt som titan för samma volym (cirka 7,85 mot 4,43 ton per kubikmeter), så ett djupt stålskrov behöver mycket extra flytkraft.",
      ],
      en: [
        "High-strength steels such as HY-100 (minimum yield strength 100 ksi, about 690 MPa) are used in military submarines. Steel is strong and well proven but about 1.8 times as heavy as titanium for the same volume (about 7.85 versus 4.43 tonnes per cubic metre), so a deep steel hull needs a lot of extra buoyancy.",
      ],
    },
  },
  {
    id: "composite",
    title: { sv: "Kolfiberkomposit, utmattning och delaminering", en: "Carbon-fibre composite, fatigue and delamination" },
    paras: {
      sv: [
        "Kolfiberkomposit är mycket stark i förhållande till sin vikt (typiskt cirka 1,5–1,6 ton per kubikmeter), och den låga vikten gör den lockande för ett stort skrov. Men kompositer är långt mindre beprövade som tryckskrov under upprepat yttre tryck.",
        "Varje dyk belastar lagren på nytt. Skador som delaminering (att lagren släpper från varandra) och hålrum kan växa från dyk till dyk – en form av utmattning – och samtidigt vara dolda inne i materialet. NTSB fann att Titans skrov hade tillverkningsdefekter och skadades under tidigare dyk; TSB fann att skrovet försämrades successivt under dyken.",
      ],
      en: [
        "Carbon-fibre composite is very strong for its weight (typically about 1.5–1.6 tonnes per cubic metre), and that low weight makes it tempting for a large hull. But composites are far less proven as pressure hulls under repeated external pressure.",
        "Every dive loads the layers again. Damage such as delamination (layers coming apart) and voids can grow from dive to dive – a form of fatigue – while staying hidden inside the material. The NTSB found that Titan's hull contained manufacturing anomalies and was damaged on earlier dives; the TSB found that the hull degraded progressively over its dives.",
      ],
    },
  },
  {
    id: "class",
    title: { sv: "Klassning", en: "Classification" },
    paras: {
      sv: [
        "Klassningssällskap som DNV och ABS ger ut regler för ubåtar och kontrollerar en farkosts konstruktion, material, byggnation, provning och underhåll mot dem, oberoende av tillverkaren. Det är ett av de viktigaste skydden för bemannade ubåtar. Titan klassades aldrig; enligt kustbevakningens haverikommission undvek OceanGate oberoende granskning.",
      ],
      en: [
        "Classification societies such as DNV and ABS publish rules for submersibles and check a vessel's design, materials, construction, testing and maintenance against them, independently of the builder. It is one of the main safeguards for crewed submersibles. Titan was never classed; according to the Coast Guard's Marine Board, OceanGate avoided independent review.",
      ],
    },
  },
];

// --- 3D model parts ------------------------------------------------------------------

export const PART_INFO = {
  hull: {
    name: { sv: "Kolfibercylindern", en: "Carbon-fibre hull cylinder" },
    fact: {
      sv: "Mitten av tryckskrovet: en lindad cylinder av kolfiberkomposit, cirka 127 mm (5 tum) tjock, cirka 2,4 meter lång och med en innerdiameter på cirka 1,42 meter. Skador mellan lagren (delaminering) kan vara dolda och svåra att upptäcka. NTSB kom fram till att cylindern skadades under tidigare dyk och till slut bucklades lokalt.",
      en: "The centre of the pressure hull: a wound carbon-fibre composite cylinder, about 127 mm (5 in) thick, about 2.4 m long, with an inner diameter of about 1.42 m. Damage between the layers (delamination) can be hidden and hard to detect. The NTSB concluded that the cylinder was damaged on earlier dives and finally failed by local buckling.",
    },
  },
  rings: {
    name: { sv: "Titanringarna", en: "Titanium interface rings" },
    fact: {
      sv: "Titanringar var limmade på cylinderns båda ändar och höll ihop skrovets delar. De förenade två mycket olika material: kolfiber och titan beter sig olika under tryck, vilket belastar fogen.",
      en: "Titanium rings were glued to both ends of the cylinder and held the hull together. They joined two very different materials: carbon fibre and titanium behave differently under pressure, which loads the joint.",
    },
  },
  domes: {
    name: { sv: "Titankupolerna", en: "Titanium end domes" },
    fact: {
      sv: "Två halvsfäriska titankupoler, cirka 83 mm (3¼ tum) tjocka, var bultade mot ringarna och stängde skrovets ändar. Den främre kupolen bar fönstret.",
      en: "Two hemispherical titanium domes, about 83 mm (3¼ in) thick, were bolted to the rings and closed the ends of the hull. The forward dome carried the viewport.",
    },
  },
  viewport: {
    name: { sv: "Akrylfönstret", en: "Forward acrylic viewport" },
    fact: {
      sv: "Ett tjockt fönster av akrylplast i den främre kupolen. Uppgifterna om storleken varierar; modellen använder cirka 380 mm i diameter. En tidigare anställd påstod 2018 att fönstret bara var certifierat för 1 300 meter – se ”Om fönstret spricker”.",
      en: "A thick acrylic window in the forward dome. Published figures for its size differ; the model uses a diameter of about 380 mm. A former employee alleged in 2018 that it was only certified to 1,300 m – see “What if the window cracks?”.",
    },
  },
  tail: {
    name: { sv: "Stjärtkonen och propellrarna", en: "Tail cone and thrusters" },
    fact: {
      sv: "En kåpa i aktern med utrustning och elektriska propellrar för att manövrera. Stjärtkonen hittades på havsbotten den 22 juni 2023, cirka 490 meter (1 600 fot) från Titanics för.",
      en: "A fairing at the stern with equipment and electric thrusters for manoeuvring. The tail cone was found on the seafloor on 22 June 2023, about 1,600 ft (≈ 490 m) from Titanic's bow.",
    },
  },
  frame: {
    name: { sv: "Ramen och medarna", en: "Landing frame and skids" },
    fact: {
      sv: "En yttre ram med medar bar skrovet, barlasten och utrustning, och farkosten kunde stå på den. Ramen sitter utanför tryckskrovet och är fylld med vatten, så den behöver inte stå emot trycket.",
      en: "An external frame with skids carried the hull, the ballast and equipment, and the vessel could stand on it. The frame sits outside the pressure hull and is flooded, so it does not have to resist the pressure.",
    },
  },
  ballast: {
    name: { sv: "Barlastvikterna", en: "External drop weights" },
    fact: {
      sv: "Vikter på utsidan hjälper farkosten att sjunka. När de släpps blir den lättare och kan sluta sjunka eller stiga. Titans sista meddelande till ytan, ”Dropped two wts”, rapporterade att två vikter hade släppts.",
      en: "Weights on the outside help the vessel sink. Releasing them makes it lighter so that it can stop descending or rise. Titan's last message to the surface, “Dropped two wts”, reported that two weights had been released.",
    },
  },
  cabin: {
    name: { sv: "Kabinen", en: "Cabin space" },
    fact: {
      sv: "Kabinen hade inga stolar: de fem personerna satt på golvet i ett utrymme som var cirka 1,42 meter brett. Genomskärningen visar bara det tomma utrymmet.",
      en: "The cabin had no seats: the five people sat on the floor of a space about 1.42 m across. The cut-away shows only the empty space.",
    },
  },
};

// --- pressure playground data ----------------------------------------------------------

// Representative values; see MATERIAL_TEXT for sources and caveats. Composite strength has
// no single representative value, so it is left out.
export const MATERIALS = Object.freeze({
  cfrp: { density: 1550, yieldStrength: null },
  titanium: { density: 4430, yieldStrength: 828e6 },
  steel: { density: 7850, yieldStrength: 690e6 },
});

export const PRESETS = Object.freeze({
  titan: { shape: "cylinder", material: "cfrp", innerRadius: 0.71, thicknessMm: 127 },
  titanium: { shape: "sphere", material: "titanium", innerRadius: 0.75, thicknessMm: 90 },
  steel: { shape: "sphere", material: "steel", innerRadius: 0.75, thicknessMm: 90 },
});

// --- timeline ------------------------------------------------------------------------------

// date: ISO day or month; end: optional last day of a range; time: optional { sv, en }.
export const TIMELINE = [
  {
    date: "2023-06-18",
    time: { sv: "Förmiddag", en: "Morning" },
    title: { sv: "Titan påbörjar dyket", en: "Titan begins its dive" },
    text: {
      sv: "Titan dyker från sitt kanadensiska följefartyg Polar Prince, cirka 370 nautiska mil (cirka 690 km) sydost om St. John's på Newfoundland, med fem personer ombord. Målet är Titanics vrak på cirka 3 800 meters djup.",
      en: "Titan dives from its Canadian-flagged support ship, Polar Prince, about 370 nautical miles (about 690 km) south-east of St. John's, Newfoundland, with five people aboard. The target is the Titanic wreck at about 3,800 m.",
    },
    sources: ["ntsb-report", "tsb-launch", "noaa-titanic"],
  },
  {
    date: "2023-06-18",
    time: { sv: "≈ 10.47 lokal tid", en: "≈ 10:47 local time" },
    title: { sv: "Kontakten bryts", en: "Contact is lost" },
    text: {
      sv: "Omkring en och en halv timme in i dyket (tidiga uppgifter från kustbevakningen sa 1 timme och 45 minuter) upphör kommunikationen med följefartyget. Titans sista meddelande var ”Dropped two wts” – två vikter hade släppts. Utredningarna fann att Titan imploderade på cirka 3 350 meters djup.",
      en: "About 1½ hours into the dive (early Coast Guard statements said 1 hour 45 minutes), communication with the support ship ends. Titan's last message was “Dropped two wts” – two weights had been released. The investigations found that Titan imploded at about 3,350 m.",
    },
    sources: ["cnn-hearing", "uscg-mbi"],
  },
  {
    date: "2023-06-18",
    time: { sv: "17.40 (amerikansk östkusttid)", en: "5:40 p.m. EDT" },
    title: { sv: "Anmäld som försenad", en: "Reported overdue" },
    text: {
      sv: "USA:s kustbevakning får rapporten att ubåten är försenad, och en sökinsats inleds.",
      en: "The US Coast Guard receives a report that the submersible is overdue, and a search begins.",
    },
    sources: ["uscg-search"],
  },
  {
    date: "2023-06-19",
    end: "2023-06-22",
    title: { sv: "Internationellt sökande", en: "International search" },
    text: {
      sv: "USA:s kustbevakning, amerikanska flottan, Kanadas kustbevakning och OceanGate bildar en gemensam ledning, och fartyg, flygplan och undervattensfarkoster söker i området.",
      en: "The US Coast Guard, the US Navy, the Canadian Coast Guard and OceanGate form a unified command, and ships, aircraft and underwater vehicles search the area.",
    },
    sources: ["uscg-unified"],
  },
  {
    date: "2023-06-22",
    title: { sv: "Vrakdelar hittas", en: "Debris found" },
    text: {
      sv: "En fjärrstyrd undervattensfarkost hittar Titans stjärtkon och andra vrakdelar på havsbotten, cirka 490 meter (1 600 fot) från Titanics för. Kustbevakningen meddelar att fynden stämmer med en katastrofal kollaps av tryckkammaren och att alla fem ombord har omkommit.",
      en: "A remotely operated vehicle finds Titan's tail cone and other debris on the seafloor, about 1,600 ft (≈ 490 m) from Titanic's bow. The Coast Guard announces that the debris is consistent with a catastrophic loss of the pressure chamber and that all five people aboard have died.",
    },
    sources: ["uscg-debris"],
  },
  {
    date: "2023-06-23",
    title: { sv: "Kanada inleder en utredning", en: "Canada opens an investigation" },
    text: {
      sv: "Kanadas haverikommission TSB inleder utredningen M23A0169 om händelsen med Polar Prince och Titan.",
      en: "The Transportation Safety Board of Canada opens investigation M23A0169 into the occurrence involving Polar Prince and Titan.",
    },
    sources: ["tsb-launch"],
  },
  {
    date: "2023-06-30",
    title: { sv: "NTSB ansluter", en: "The NTSB joins" },
    text: {
      sv: "NTSB meddelar att myndigheten utreder olyckan som en del av kustbevakningens haverikommission.",
      en: "The NTSB announces that it is investigating as part of the Coast Guard's Marine Board of Investigation.",
    },
    sources: ["ntsb-2023"],
  },
  {
    date: "2024-09",
    title: { sv: "Offentlig utfrågning", en: "Public hearing" },
    text: {
      sv: "Kustbevakningens haverikommission håller en två veckor lång offentlig utfrågning där mer än två dussin vittnen hörs.",
      en: "The Coast Guard's Marine Board holds a two-week public hearing at which more than two dozen witnesses testify.",
    },
    sources: ["cnn-hearing"],
  },
  {
    date: "2025-08-05",
    title: { sv: "Kustbevakningens rapport", en: "Coast Guard report" },
    text: {
      sv: "Haverikommissionen publicerar sin rapport och kallar förlusten av fem liv förebyggbar.",
      en: "The Marine Board publishes its report and calls the loss of five lives preventable.",
    },
    sources: ["uscg-report"],
  },
  {
    date: "2025-10",
    title: { sv: "NTSB:s rapport", en: "NTSB report" },
    text: {
      sv: "NTSB publicerar rapporten MIR-25-36 och pekar ut OceanGates bristfälliga ingenjörsarbete som den sannolika orsaken.",
      en: "The NTSB publishes report MIR-25-36, naming OceanGate's inadequate engineering process as the probable cause.",
    },
    sources: ["ntsb-report", "cbs-ntsb"],
  },
  {
    date: "2026-06-17",
    title: { sv: "TSB:s rapport", en: "TSB report" },
    text: {
      sv: "TSB publicerar rapporten M23A0169: Titan verkade i Kanada utan myndighetstillsyn. Rapporten innehåller sex rekommendationer.",
      en: "The TSB publishes report M23A0169: Titan operated in Canada without regulatory oversight. The report makes six recommendations.",
    },
    sources: ["tsb-release"],
  },
];

// --- investigations ------------------------------------------------------------------------

export const REPORTS = [
  {
    id: "uscg",
    agency: { sv: "USA:s kustbevakning", en: "US Coast Guard" },
    name: { sv: "Haverikommissionens rapport (Marine Board of Investigation)", en: "Marine Board of Investigation report" },
    released: "2025-08-05",
    findings: {
      sv: [
        "”Den här olyckan och förlusten av fem liv gick att förebygga”, sa kommissionens ordförande Jason Neubauer.",
        "De främsta bidragande orsakerna var OceanGates bristfälliga konstruktion, certifiering, underhåll och inspektion av Titan.",
        "OceanGate prioriterade gång på gång verksamhetsmål och ekonomi framför säkerhet och struntade i varningar från experter och egen personal. Kommissionen beskrev också en giftig arbetsplatskultur.",
        "Titan fortsatte att användas efter händelser som försvagade skrovet, utan ordentlig bedömning eller inspektion, och kända avvikelser i skrovet efter Titanic-expeditionen 2022 utreddes inte ordentligt.",
        "Rapporten innehåller 17 säkerhetsrekommendationer för bättre tillsyn över ubåtsverksamhet.",
      ],
      en: [
        "“This marine casualty and the loss of five lives was preventable,” said the board's chair, Jason Neubauer.",
        "The primary contributing factors were OceanGate's inadequate design, certification, maintenance and inspection process for Titan.",
        "OceanGate repeatedly put operational goals and financial considerations ahead of safety, ignoring warnings from experts and its own staff. The board also described a toxic workplace culture.",
        "Titan kept operating after incidents that compromised the hull, without proper assessment or inspection, and known hull anomalies after the 2022 Titanic expedition were not properly investigated.",
        "The report makes 17 safety recommendations to strengthen the oversight of submersible operations.",
      ],
    },
    report: "uscg-mbi",
    release: "uscg-report",
  },
  {
    id: "ntsb",
    agency: { sv: "NTSB (USA)", en: "NTSB (United States)" },
    name: { sv: "Marine Investigation Report MIR-25-36", en: "Marine Investigation Report MIR-25-36" },
    released: "2025-10",
    findings: {
      sv: [
        "Sannolik orsak: OceanGates bristfälliga ingenjörsarbete, som gav ett tryckkärl av kolfiberkomposit med flera defekter som inte uppfyllde nödvändiga krav på hållfasthet och livslängd.",
        "Skrovet fick troligen delamineringsskador efter dyk 80 och ytterligare skador efter dyk 82. Under dyk 88 ledde ett lokalt bucklingsbrott till implosionen.",
        "OceanGates analys av övervakningsdata var bristfällig, så företaget visste inte att Titan borde ha tagits ur drift efter dyk 80.",
        "Befintliga frivilliga standarder räcker inte för att göra djuphavsturer med passagerare säkra. NTSB rekommenderar att kustbevakningen tillsätter en expertpanel och tar fram regler för bemannade ubåtar.",
      ],
      en: [
        "Probable cause: OceanGate's inadequate engineering process, which produced a carbon-fibre composite pressure vessel with multiple anomalies that did not meet the necessary strength and durability requirements.",
        "The hull likely developed delaminations after dive 80 and further damage after dive 82. On dive 88 a local buckling failure led to the implosion.",
        "OceanGate's analysis of its monitoring data was flawed, so the company did not know that Titan should have been taken out of service after dive 80.",
        "Existing voluntary standards do not adequately ensure the safety of deep-sea passenger operations. The NTSB recommends that the Coast Guard convene an expert panel and write regulations for human-occupied submersibles.",
      ],
    },
    report: "ntsb-report",
    release: "cbs-ntsb",
  },
  {
    id: "tsb",
    agency: { sv: "TSB (Kanada)", en: "TSB (Canada)" },
    name: { sv: "Utredningsrapport M23A0169", en: "Marine transportation safety investigation report M23A0169" },
    released: "2026-06-17",
    findings: {
      sv: [
        "Titan verkade i Kanada utan myndighetstillsyn. OceanGate hade kontakt med flera federala myndigheter, men den informationen nådde aldrig Transport Canada.",
        "Titans kolfiberskrov försämrades troligen under hela sin tid i drift, och OceanGates byggnation och provning av Titan följde inte vedertagen ingenjörspraxis.",
        "Utredningen visade systematiska brister i tillsynen av ubåtsverksamhet, både i Kanada och internationellt. TSB gav sex rekommendationer.",
        "TSB fördelar inte skuld och avgör inte civilrättsligt eller straffrättsligt ansvar.",
      ],
      en: [
        "Titan operated in Canada without regulatory oversight. OceanGate dealt with several federal departments, but that information never reached Transport Canada.",
        "Titan's carbon-fibre hull likely degraded throughout its dives, and OceanGate's construction and testing of Titan did not follow standard engineering practices.",
        "The investigation revealed systemic safety gaps in the oversight of submersible operations, in Canada and internationally. The TSB issued six recommendations.",
        "The TSB does not assign fault or determine civil or criminal liability.",
      ],
    },
    report: "tsb-report",
    release: "tsb-release",
  },
];

// --- in memory ------------------------------------------------------------------------------

export const MEMORIAL = [
  {
    name: "Stockton Rush",
    age: 61,
    text: {
      sv: "Vd och medgrundare av OceanGate, och Titans pilot under dyket.",
      en: "Chief executive and co-founder of OceanGate, and Titan's pilot on the dive.",
    },
  },
  {
    name: "Hamish Harding",
    age: 58,
    text: {
      sv: "Brittisk affärsman och upptäcktsresande, ordförande för Action Aviation, med flera världsrekord.",
      en: "British businessman and explorer, chairman of Action Aviation, who had set several world records.",
    },
  },
  {
    name: "Paul-Henri Nargeolet",
    age: 77,
    text: {
      sv: "Fransk djuphavsforskare, tidigare officer och dykare i franska flottan och chef för undervattensforskning vid RMS Titanic Inc. – en av de främsta experterna på Titanics vrak.",
      en: "French deep-sea explorer, a former French Navy officer and diver, and director of underwater research at RMS Titanic Inc. – one of the leading experts on the Titanic wreck.",
    },
  },
  {
    name: "Shahzada Dawood",
    age: 48,
    text: {
      sv: "Brittisk-pakistansk affärsman, vice ordförande i Engro Corporation i Pakistan.",
      en: "British-Pakistani businessman, vice chairman of Engro Corporation in Pakistan.",
    },
  },
  {
    name: "Suleman Dawood",
    age: 19,
    text: {
      sv: "Shahzada Dawoods son, som studerade ekonomi vid University of Strathclyde i Glasgow.",
      en: "Shahzada Dawood's son, a business student at the University of Strathclyde in Glasgow.",
    },
  },
];

// --- sources ----------------------------------------------------------------------------------

export const SOURCES = [
  // Investigations and authorities
  { id: "uscg-report", group: "investigations", label: "US Coast Guard – Marine Board of Investigation releases report on Titan submersible (5 Aug 2025)", url: "https://www.news.uscg.mil/Press-Releases/Article/4265651/coast-guard-marine-board-of-investigation-releases-report-on-titan-submersible/" },
  { id: "uscg-mbi", group: "investigations", label: "US Coast Guard – Titan Submersible Marine Board of Investigation", url: "https://www.news.uscg.mil/News-by-Region/Headquarters/Titan-Submersible/" },
  { id: "uscg-search", group: "investigations", label: "US Coast Guard – Joint search continues for missing submersible Titan (June 2023)", url: "https://www.news.uscg.mil/Press-Releases/Article/3435166/joint-search-continues-for-missing-submersible-titan/" },
  { id: "uscg-unified", group: "investigations", label: "US Coast Guard – Unified command established for missing submersible from Polar Prince (June 2023)", url: "https://www.news.uscg.mil/Press-Releases/Article/3433572/unified-command-established-for-missing-submersible-from-polar-prince/" },
  { id: "uscg-debris", group: "investigations", label: "US Coast Guard – Unified Command locates debris field near Titanic (22 June 2023)", url: "https://www.news.uscg.mil/Press-Releases/Article/3436499/unified-command-locates-debris-field-near-titanic-continues-rov-search-efforts/" },
  { id: "ntsb-report", group: "investigations", label: "NTSB – Marine Investigation Report MIR-25-36: Hull Failure and Implosion of Submersible Titan", url: "https://www.ntsb.gov/investigations/AccidentReports/Reports/MIR2536.pdf" },
  { id: "ntsb-2023", group: "investigations", label: "NTSB – NTSB to investigate Titan submersible (30 June 2023)", url: "https://www.ntsb.gov/news/press-releases/Pages/NR20230630.aspx" },
  { id: "tsb-release", group: "investigations", label: "TSB Canada – Titan submersible operated without oversight (17 June 2026)", url: "https://www.tsb.gc.ca/eng/medias-media/communiques/marine/2026/m23a0169-20260617.html" },
  { id: "tsb-report", group: "investigations", label: "TSB Canada – Marine transportation safety investigation report M23A0169", url: "https://www.tsb.gc.ca/eng/rapports-reports/marine/2023/m23a0169/m23a0169.html" },
  { id: "tsb-launch", group: "investigations", label: "TSB Canada – Investigation launched into the occurrence involving Polar Prince and Titan (23 June 2023)", url: "https://tsb.gc.ca/eng/medias-media/deploiement-deployment/marine/2023/m23a0169-20230623.html" },
  // About Titan and the people aboard
  { id: "cbs-ntsb", group: "titan", label: "CBS News – Titan submersible was damaged in previous dives before fatal implosion, NTSB finds (Oct 2025)", url: "https://www.cbsnews.com/news/titan-submersible-damaged-previous-dives-fatal-implosion-ntsb-report" },
  { id: "nbc-uscg", group: "titan", label: "NBC News – Titan submersible disaster was 'preventable,' Coast Guard report says (Aug 2025)", url: "https://www.nbcnews.com/news/us-news/loss-five-lives-was-preventable-according-report-titan-submersible-rcna223096" },
  { id: "cnn-uscg", group: "titan", label: "CNN – US Coast Guard releases investigative findings in the implosion of Titan submersible (Aug 2025)", url: "https://www.cnn.com/2025/08/05/us/titan-submersible-implosion-us-coast-guard-report" },
  { id: "globalnews-tsb", group: "titan", label: "Global News – TSB report on the Titan submersible (June 2026)", url: "https://globalnews.ca/news/11909434/titan-submersible-report-tsb/" },
  { id: "cnn-hearing", group: "titan", label: "CNN – A haunting final message and other takeaways from the Coast Guard inquiry (Sept 2024)", url: "https://us.cnn.com/2024/09/22/us/titan-submersible-hearing-takeaways/index.html" },
  { id: "guardian-specs", group: "titan", label: "The Guardian – OceanGate's Titan submersible (graphic with published dimensions, June 2023)", url: "https://interactive.guim.co.uk/uploader/embed/2023/06/oceangate-titan/giv-13425NNKkFWM1hqFL/" },
  { id: "abc-inside", group: "titan", label: "ABC News – 9 feet wide, 8 feet tall, no seats: inside the Titanic submersible (June 2023)", url: "https://abc7ny.com/post/missing-submarine-submersible-sub-titanic/13409829/" },
  { id: "reuters-factbox", group: "titan", label: "Reuters factbox – What is the OceanGate submersible and how does it work? (June 2023)", url: "https://www.aol.com/news/factbox-oceangate-submersible-does-164545547.html" },
  { id: "cw-hull", group: "titan", label: "CompositesWorld – OceanGate CEO pilots carbon fiber submersible in 4,000-m solo dive", url: "https://compositesworld.com/news/oceangate-ceo-pilots-carbon-fiber-submersible-in-4000-m-solo-dive" },
  { id: "mtn-hull", group: "titan", label: "Marine Technology News – Manned submersible built to explore Titanic shipwreck", url: "https://www.marinetechnologynews.com/news/manned-submersible-built-explore-551695" },
  { id: "cbs-rush", group: "titan", label: "CBS News – Stockton Rush talks Titan's design, carbon fiber hull and safety (2022 interviews)", url: "https://www.cbsnews.com/news/titanic-submersible-interview-transcript-with-oceangate-ceo-stockton-rush/" },
  { id: "cbs-lochridge", group: "titan", label: "CBS News – Titan submersible maker OceanGate faced safety lawsuit in 2018", url: "https://www.cbsnews.com/news/titanic-submarine-oceangate-hull-safety-lawsuit/" },
  { id: "lochridge-filing", group: "titan", label: "Lochridge answer and counterclaims, case 2:18-cv-01083 (W.D. Wash., 15 Aug 2018), copy hosted by WBUR", url: "https://media.wbur.org/wp/2023/06/answer-to-complaint.pdf" },
  { id: "conversation", group: "titan", label: "The Conversation – What was the 'catastrophic implosion' of the Titan submersible? An expert explains (Eric Fusil, June 2023)", url: "https://theconversation.com/what-was-the-catastrophic-implosion-of-the-titan-submersible-an-expert-explains-208359" },
  { id: "npr-people", group: "titan", label: "NPR – What we know about the 5 men who were aboard the wrecked Titan sub (22 June 2023)", url: "https://www.npr.org/2023/06/22/1183778115/titanic-sub-titan-hamish-harding-stockton-rush" },
  { id: "cnn-people", group: "titan", label: "CNN – Titan submersible victims: remembering the five passengers (23 June 2023)", url: "https://www.cnn.com/2023/06/23/europe/titan-submersible-victims-intl/index.html" },
  // Physics and engineering
  { id: "noaa-pressure", group: "physics", label: "NOAA Ocean Service – How does pressure change with ocean depth?", url: "https://oceanservice.noaa.gov/facts/pressure.html" },
  { id: "noaa-titanic", group: "physics", label: "NOAA Office of National Marine Sanctuaries – Titanic 2010 expedition (wreck at about 3,800 m)", url: "https://sanctuaries.noaa.gov/maritime/titanic/2010_expedition.html" },
  { id: "nasa-compression", group: "physics", label: "NASA Glenn Research Center – Compression and expansion (isentropic relations, γ = 1.4 for air)", url: "https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/compression-and-expansion" },
  { id: "nasa-otto", group: "physics", label: "NASA Glenn Research Center – Otto cycle: temperature and compression ratio", url: "https://www.grc.nasa.gov/www/K-12/airplane/ottoa.html" },
  { id: "usbr-orifice", group: "physics", label: "US Bureau of Reclamation – Water Measurement Manual, chapter 2: flow through orifices", url: "https://www.usbr.gov/tsc/techreferences/mands/wmm/chap02_08.html" },
  { id: "cambridge-orifice", group: "physics", label: "University of Cambridge – Flow through a sharp-edged orifice", url: "https://www-mdp.eng.cam.ac.uk/web/library/enginfo/aerothermal_dvd_only/aero/fprops/cvanalysis/node43.html" },
  { id: "asme-pvho", group: "physics", label: "ASME PVHO-1 – Safety Standard for Pressure Vessels for Human Occupancy (ANSI webstore)", url: "https://webstore.ansi.org/standards/asme/asmepvho2019" },
  { id: "mate-viewports", group: "physics", label: "MATE – Underwater Robotics, chapter 5: pressure hulls and viewports", url: "https://www.marinetech.org/files/marine/files/Underwater%20Robotics%20Text/CH5%20Page%20236-7.pdf" },
  { id: "dnv-lf", group: "physics", label: "DNV – Dive to the ultimate abyss (Limiting Factor's classed titanium hull)", url: "https://www.dnv.com/expert-story/maritime-impact/Dive-to-the-ultimate-abyss/" },
  { id: "dnv-subs", group: "physics", label: "DNV – Exploring the deep blue with submersibles", url: "https://www.dnv.com/expert-story/maritime-impact/Exploring-the-Deep-Blue-with-submersibles/" },
  { id: "abs-rules", group: "physics", label: "ABS – Rules for Building and Classing Underwater Vehicles, Systems and Hyperbaric Facilities (2024)", url: "https://ww2.eagle.org/content/dam/eagle/rules-and-guides/current/special_service/7-rules-for-building-and-classing-underwater-vehicles,-systems-and-hyperbaric-facilities-2024/7-uwvs-rules-jan24.pdf" },
  { id: "whoi-alvin", group: "physics", label: "WHOI – Alvin certified to 6,500 m", url: "https://ndsf.whoi.edu/its-official/" },
  { id: "astm-ti", group: "physics", label: "Total Materia – ASTM B265 Grade 5 (Ti-6Al-4V) minimum properties", url: "https://www.totalmateria.com/en-us/material/3110111" },
  { id: "asm-ti", group: "physics", label: "ASM Aerospace Specification Metals – Ti-6Al-4V Grade 5, annealed (density)", url: "https://www.aerospacemetals.com/wp-content/uploads/2023/07/Titanium-Ti-6Al-4V-Grade-5-Annealed.pdf" },
  { id: "hy80", group: "physics", label: "Wikipedia – HY-80 and HY-100 submarine steels", url: "https://en.wikipedia.org/wiki/HY-80" },
];

// Source ids listed under each section.
export const SECTION_SOURCES = {
  model: ["guardian-specs", "abc-inside", "reuters-factbox", "cw-hull", "mtn-hull", "cbs-rush", "uscg-debris", "uscg-report"],
  implosion: ["noaa-pressure", "noaa-titanic", "ntsb-report", "uscg-mbi", "conversation", "nasa-compression", "nasa-otto"],
  crack: ["usbr-orifice", "cambridge-orifice", "mate-viewports", "asme-pvho", "cbs-lochridge", "lochridge-filing", "tsb-release"],
  materials: ["dnv-lf", "dnv-subs", "abs-rules", "whoi-alvin", "astm-ti", "asm-ti", "hy80", "ntsb-report", "cbs-ntsb", "tsb-release", "nbc-uscg"],
  timeline: ["uscg-search", "uscg-unified", "uscg-debris", "cnn-hearing", "tsb-launch", "ntsb-2023"],
  investigations: ["uscg-report", "nbc-uscg", "cnn-uscg", "ntsb-report", "cbs-ntsb", "tsb-release", "tsb-report", "globalnews-tsb"],
  memory: ["npr-people", "cnn-people"],
};
