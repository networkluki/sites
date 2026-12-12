// Bilingual content (Swedish / English). Facts are checked against the sources
// listed in SOURCES; figures that are estimates are labelled as such in the text.

export const LANGS = ["sv", "en"];

export const UI = {
  sv: {
    back: "Dashboard",
    title: "Ocean Deep",
    intro:
      "Dyk från ytan ner till Challengerdjupet, nästan elva kilometer ner. Följ trycket, kylan och mörkret, möt djuren som lever på olika djup och se vad som händer med olika farkoster – och vad som gick fel när Titan imploderade 2023.",
    scrollHint: "Scrolla nedåt för att dyka ↓",
    vesselLabel: "Farkost",
    jumpLabel: "Hoppa till",
    jumpPlaceholder: "Välj djup …",
    hudTitle: "Instrument",
    depth: "Djup",
    pressure: "Tryck",
    load: "Last per cm²",
    temperature: "Temperatur (typisk)",
    light: "Solljus",
    zone: "Zon",
    lightLevels: { sunlit: "Solljus", dim: "Svagt skymningsljus", dark: "Inget solljus" },
    status: {
      ok: "Inom gränsen",
      warning: "Nära gränsen",
      beyond: "Bortom gränsen",
      turnback: "Vänder",
      strain: "Skrovet belastas",
      lost: "Kontakten bruten",
    },
    hullCaption: (pct, label, depth) => `${pct} % av ${label} (${depth})`,
    kgPerCm2: (kg) => `≈ ${kg} kg`,
    reset: "Simuleringen är återställd.",
    sourcesTitle: "Källor och modeller",
    modelNote:
      "Trycket räknas med konstant densitet för havsvatten (ungefär en atmosfär per tio meter). Temperatur och ljus är typiska värden som varierar med plats och årstid. Djur och farkoster är förenklade illustrationer, och implosionen är en visualisering – inte en exakt återgivning.",
    backToTop: "Tillbaka till ytan ↑",
    close: "Stäng",
    infoDepth: (from, to) => `Lever på ungefär ${from}–${to}`,
    kinds: { zone: "Zon", fact: "Fakta", risk: "Risk", life: "Liv", vessel: "Farkost", event: "Händelse" },
    visualisation: "Visualisering",
    surface: "Ytan",
  },
  en: {
    back: "Dashboard",
    title: "Ocean Deep",
    intro:
      "Dive from the surface to the Challenger Deep, almost eleven kilometres down. Follow the pressure, the cold and the dark, meet the animals that live at each depth, and see what happens to different vessels – and what went wrong when Titan imploded in 2023.",
    scrollHint: "Scroll down to dive ↓",
    vesselLabel: "Vessel",
    jumpLabel: "Jump to",
    jumpPlaceholder: "Choose a depth …",
    hudTitle: "Instruments",
    depth: "Depth",
    pressure: "Pressure",
    load: "Load per cm²",
    temperature: "Temperature (typical)",
    light: "Sunlight",
    zone: "Zone",
    lightLevels: { sunlit: "Sunlit", dim: "Dim twilight", dark: "No sunlight" },
    status: {
      ok: "Within limits",
      warning: "Near the limit",
      beyond: "Beyond the limit",
      turnback: "Turning back",
      strain: "Hull under strain",
      lost: "Contact lost",
    },
    hullCaption: (pct, label, depth) => `${pct}% of ${label} (${depth})`,
    kgPerCm2: (kg) => `≈ ${kg} kg`,
    reset: "Simulation reset.",
    sourcesTitle: "Sources and models",
    modelNote:
      "Pressure uses a constant seawater density (about one atmosphere per ten metres). Temperature and light are typical values that vary by place and season. Animals and vessels are simplified illustrations, and the implosion is a visualisation – not an exact reconstruction.",
    backToTop: "Back to the surface ↑",
    close: "Close",
    infoDepth: (from, to) => `Lives at about ${from}–${to}`,
    kinds: { zone: "Zone", fact: "Fact", risk: "Risk", life: "Life", vessel: "Vessel", event: "Event" },
    visualisation: "Visualisation",
    surface: "Surface",
  },
};

export const ZONES_TEXT = {
  sunlight: {
    sv: {
      name: "Solljuszonen",
      text: "Hit når solljuset, och växtplankton gör fotosyntes. Här lever de flesta havsdjur vi känner till: fiskstim, hajar, sköldpaddor och delfiner.",
    },
    en: {
      name: "Sunlight zone",
      text: "Sunlight reaches this far and phytoplankton photosynthesise. Most of the sea life we know lives here: schools of fish, sharks, turtles and dolphins.",
    },
  },
  twilight: {
    sv: {
      name: "Skymningszonen",
      text: "Ljuset blir allt svagare och räcker inte till fotosyntes. Många djur lyser själva och vandrar upp mot ytan på natten för att äta.",
    },
    en: {
      name: "Twilight zone",
      text: "The light fades and is too weak for photosynthesis. Many animals make their own light and migrate towards the surface at night to feed.",
    },
  },
  midnight: {
    sv: {
      name: "Midnattszonen",
      text: "Inget solljus når hit. Det enda ljuset kommer från djuren själva. Vattnet håller runt 4 °C och trycket är hundratals gånger högre än vid ytan.",
    },
    en: {
      name: "Midnight zone",
      text: "No sunlight reaches here. The only light comes from the animals themselves. The water is around 4 °C and the pressure is hundreds of times that at the surface.",
    },
  },
  abyss: {
    sv: {
      name: "Abyssen",
      text: "Kolsvart, nära fryspunkten och ett tryck på 400–600 bar. Botten är vidsträckta slätter av mjukt slam.",
    },
    en: {
      name: "Abyssal zone",
      text: "Pitch dark, close to freezing and a pressure of 400–600 bar. The seafloor is vast plains of soft sediment.",
    },
  },
  hadal: {
    sv: {
      name: "Hadalzonen",
      text: "Djuphavsgravarna. Namnet kommer från Hades, dödsrikets gud i grekisk mytologi. Bara ett fåtal farkoster har någonsin tagit människor hit.",
    },
    en: {
      name: "Hadal zone",
      text: "The deep-sea trenches, named after Hades, the Greek god of the underworld. Only a handful of vessels have ever carried people here.",
    },
  },
};

// Vessels you can dive with. Depths in metres; see depth.js vesselStatus().
export const VESSELS = [
  {
    id: "titan",
    art: "titan",
    ratedDepth: 3800,
    lostDepth: 3350,
    strainRange: 250,
    name: { sv: "Titan (OceanGate, 2023)", en: "Titan (OceanGate, 2023)" },
    limitLabel: { sv: "måldjupet, Titanic", en: "the target depth, Titanic" },
    messages: {
      ok: {
        sv: "Kolfiberskrov, aldrig certifierat av något oberoende klassningssällskap.",
        en: "Carbon-fibre hull, never certified by an independent classification society.",
      },
      strain: {
        sv: "Visualisering: skrovet var redan försvagat av skador från tidigare dyk.",
        en: "Visualisation: the hull had already been weakened by damage from earlier dives.",
      },
      lost: {
        sv: "Kontakten bröts på cirka 3 350 m. Titan imploderade den 18 juni 2023. Fem människor omkom.",
        en: "Contact lost at about 3,350 m. Titan imploded on 18 June 2023. Five people died.",
      },
    },
  },
  {
    id: "military",
    art: "military",
    ratedDepth: 396,
    lostDepth: 730,
    strainRange: 150,
    name: { sv: "Atomubåt (USS Thresher, 1963)", en: "Nuclear submarine (USS Thresher, 1963)" },
    limitLabel: { sv: "testdjupet", en: "test depth" },
    messages: {
      ok: { sv: "Testdjup 396 m (1 300 fot).", en: "Test depth 396 m (1,300 ft)." },
      warning: { sv: "Nära testdjupet.", en: "Approaching test depth." },
      beyond: {
        sv: "Under testdjupet. Thresher hamnade här efter ett fel under ett provdyk 1963.",
        en: "Below test depth. Thresher ended up here after a failure during a test dive in 1963.",
      },
      strain: { sv: "Skrovet närmar sig kollapsdjupet.", en: "The hull is approaching collapse depth." },
      lost: {
        sv: "Kollaps vid uppskattningsvis 730 m. USS Thresher gick förlorad den 10 april 1963 med 129 personer ombord.",
        en: "Collapse at an estimated 730 m. USS Thresher was lost on 10 April 1963 with 129 people aboard.",
      },
    },
  },
  {
    id: "diver",
    art: "diver",
    ratedDepth: 40,
    turnBackDepth: 332,
    warnFraction: 0.75,
    name: { sv: "Dykare med tuber", en: "Scuba diver" },
    limitLabel: { sv: "sportdykgränsen", en: "the recreational limit" },
    messages: {
      ok: { sv: "Sportdykare håller sig grundare än 40 m.", en: "Recreational divers stay shallower than 40 m." },
      warning: { sv: "Kväveberusning kan börja märkas från cirka 30 m.", en: "Nitrogen narcosis can start to be felt from about 30 m." },
      beyond: {
        sv: "Bortom sportdykgränsen: dykarsjuka, kväveberusning och syreförgiftning. Bara tekniska dykare med specialgaser kommer hit.",
        en: "Beyond the recreational limit: decompression sickness, narcosis and oxygen toxicity. Only technical divers on special gas mixes go here.",
      },
      turnback: {
        sv: "Ingen har dykt djupare med tuber än 332 m. Dykaren vänder uppåt.",
        en: "No one has dived deeper on scuba than 332 m. The diver turns back.",
      },
    },
  },
  {
    id: "alvin",
    art: "alvin",
    ratedDepth: 6500,
    turnBackDepth: 6500,
    name: { sv: "Alvin (forskningsubåt)", en: "Alvin (research submersible)" },
    limitLabel: { sv: "certifierat djup", en: "certified depth" },
    messages: {
      ok: { sv: "Titansfär, certifierad för 6 500 m sedan 2022.", en: "Titanium sphere, certified to 6,500 m since 2022." },
      turnback: {
        sv: "Alvin är certifierad för 6 500 m och dyker inte djupare. Den vänder här.",
        en: "Alvin is certified to 6,500 m and does not go deeper. It turns back here.",
      },
    },
  },
  {
    id: "limiting",
    art: "limiting",
    ratedDepth: 11000,
    name: { sv: "Limiting Factor (fullt havsdjup)", en: "Limiting Factor (full ocean depth)" },
    limitLabel: { sv: "fullt havsdjup", en: "full ocean depth" },
    messages: {
      ok: {
        sv: "Titansfär, 90 mm tjock, klassad av DNV för upprepade dyk till största havsdjupet.",
        en: "Titanium sphere, 90 mm thick, classed by DNV for repeated dives to full ocean depth.",
      },
      bottom: {
        sv: "Botten! Limiting Factor har nått Challengerdjupet flera gånger.",
        en: "The bottom! Limiting Factor has reached the Challenger Deep several times.",
      },
    },
  },
];

// Info cards along the dive. body is a list of paragraphs.
export const MARKERS = [
  {
    depth: 0,
    kind: "fact",
    title: { sv: "Ytan: 1 atmosfär", en: "The surface: 1 atmosphere" },
    body: {
      sv: ["Luften trycker på dig med ungefär 1 bar. För varje tionde meter havsvatten ökar trycket med ungefär en atmosfär till."],
      en: ["The air presses on you with about 1 bar. Every ten metres of seawater adds roughly one more atmosphere."],
    },
  },
  {
    depth: 10,
    kind: "risk",
    title: { sv: "10 m: trycket har fördubblats", en: "10 m: the pressure has doubled" },
    body: {
      sv: [
        "Luft i lungor, öron och bihålor pressas ihop till halva volymen. Den som inte tryckutjämnar får ont i öronen.",
        "En dykare som andas tryckluft och håller andan på väg upp kan skada lungorna när luften utvidgas igen (barotrauma).",
      ],
      en: [
        "Air in your lungs, ears and sinuses is squeezed to half its volume. If you do not equalise, your ears hurt.",
        "A diver breathing compressed air who holds their breath on the way up can injure their lungs as the air expands again (barotrauma).",
      ],
    },
  },
  {
    depth: 30,
    kind: "risk",
    title: { sv: "30 m: kväveberusning", en: "30 m: nitrogen narcosis" },
    body: {
      sv: ["Kvävet i luften börjar påverka hjärnan hos vissa dykare, ungefär som alkohol: sämre omdöme, långsammare reaktioner och ibland panik. Det går över när dykaren stiger."],
      en: ["The nitrogen in air starts to affect some divers' brains, a bit like alcohol: poorer judgement, slower reactions and sometimes panic. It wears off as the diver ascends."],
    },
  },
  {
    depth: 40,
    kind: "risk",
    title: { sv: "40 m: gränsen för sportdykning", en: "40 m: the recreational diving limit" },
    body: {
      sv: [
        "PADI:s gräns för fritidsdykning. Ju djupare och längre man är nere, desto mer kväve löses i blodet.",
        "Stiger man för fort bildas bubblor i kroppen – dykarsjuka – som kan ge ledsmärta, förlamning eller död. Därför stiger dykare långsamt och gör säkerhetsstopp.",
      ],
      en: [
        "PADI's limit for recreational diving. The deeper and longer you stay, the more nitrogen dissolves in your blood.",
        "Ascend too fast and bubbles form in the body – decompression sickness – which can cause joint pain, paralysis or death. That is why divers ascend slowly and make safety stops.",
      ],
    },
  },
  {
    depth: 57,
    kind: "risk",
    title: { sv: "57–66 m: syret blir giftigt", en: "57–66 m: oxygen turns toxic" },
    body: {
      sv: ["Med vanlig luft når syrets deltryck 1,4–1,6 bar här, de gränser dykare räknar med. Över det kan syret ge kramper under vattnet. Djupa tekniska dyk görs därför med specialblandningar, till exempel med helium."],
      en: ["Breathing ordinary air, the partial pressure of oxygen reaches 1.4–1.6 bar here, the limits divers plan with. Beyond that, oxygen can cause seizures underwater. Deep technical dives therefore use special mixes, for example with helium."],
    },
  },
  {
    depth: 108,
    kind: "event",
    jump: true,
    title: { sv: "108 m: Kursk (2000)", en: "108 m: Kursk (2000)" },
    body: {
      sv: ["Den ryska atomubåten Kursk sjönk i Barents hav den 12 augusti 2000 efter explosioner ombord. Den låg på bara 108 meters djup, ändå omkom alla 118 ombord. Djupet i sig var inte det avgörande – explosionerna förstörde stora delar av ubåten."],
      en: ["The Russian nuclear submarine Kursk sank in the Barents Sea on 12 August 2000 after explosions on board. It lay at only 108 m, yet all 118 aboard died. Depth was not the decisive factor – the explosions destroyed much of the submarine."],
    },
  },
  {
    depth: 200,
    kind: "fact",
    title: { sv: "Under 200 m: knappt något solljus", en: "Below 200 m: hardly any sunlight" },
    body: {
      sv: ["Under 200 meter når sällan något betydande solljus ner. Rött ljus försvinner först och sedan gult; det som finns kvar är svagt blått."],
      en: ["Below 200 m there is rarely any significant sunlight. Red light disappears first, then yellow; what remains is a faint blue."],
    },
  },
  {
    depth: 214,
    kind: "fact",
    title: { sv: "214 m: på ett enda andetag", en: "214 m: on a single breath" },
    body: {
      sv: ["Herbert Nitsch nådde 214 meter på ett andetag 2007 – det AIDA-godkända rekordet i grenen no limits, med släde ner och ballong upp. Han dök senare till 253 meter (2012) men drabbades av svår dykarsjuka på vägen upp."],
      en: ["Herbert Nitsch reached 214 m on one breath in 2007 – the AIDA-certified no-limits record, riding a sled down and a balloon up. He later dived to 253 m (2012) but suffered severe decompression sickness on the way up."],
    },
  },
  {
    depth: 332,
    kind: "fact",
    title: { sv: "332 m: djupaste dyket med tuber", en: "332 m: the deepest scuba dive" },
    body: {
      sv: ["Ahmed Gabr dök till 332,35 meter i Röda havet 2014 med flera olika gasblandningar. Uppstigningen krävde många timmars dekompression."],
      en: ["Ahmed Gabr dived to 332.35 m in the Red Sea in 2014 using several gas mixes. The ascent took many hours of decompression."],
    },
  },
  {
    depth: 396,
    kind: "vessel",
    title: { sv: "396 m: USS Threshers testdjup", en: "396 m: USS Thresher's test depth" },
    body: {
      sv: ["Den amerikanska atomubåten USS Thresher var konstruerad för ett testdjup på 396 meter (1 300 fot). Militära ubåtars exakta gränser är hemliga, men de flesta opererar på några hundra meters djup."],
      en: ["The US nuclear submarine USS Thresher was designed for a test depth of 396 m (1,300 ft). The exact limits of military submarines are secret, but most operate a few hundred metres down."],
    },
  },
  {
    depth: 500,
    kind: "life",
    title: { sv: "Djur som lyser", en: "Animals that glow" },
    body: {
      sv: ["I en stor studie utanför Kalifornien, från ytan ner till 3 900 meter, kunde 76 % av alla observerade djur lysa själva. Ljuset används för att locka byten, hitta en partner eller gömma sig mot det svaga ljuset ovanifrån."],
      en: ["In a large study off California, from the surface to 3,900 m, 76% of all observed animals could make their own light. They use it to lure prey, find a mate or hide against the faint light from above."],
    },
  },
  {
    depth: 730,
    kind: "event",
    jump: true,
    title: { sv: "≈730 m: Thresher går förlorad (1963)", en: "≈730 m: Thresher is lost (1963)" },
    body: {
      sv: [
        "Den 10 april 1963 förlorades USS Thresher under ett provdyk utanför Massachusetts. Ubåten sjönk under sitt kollapsdjup och bröts sönder; alla 129 ombord omkom.",
        "Akustiska analyser tyder på att skrovet kollapsade runt 730 meter (cirka 2 400 fot). Det är ingen officiell siffra från flottan, och orsaken diskuteras fortfarande. Olyckan ledde till den amerikanska flottans säkerhetsprogram SUBSAFE.",
      ],
      en: [
        "On 10 April 1963 USS Thresher was lost during a test dive off Massachusetts. She went below collapse depth and broke apart; all 129 aboard died.",
        "Acoustic analysis suggests the hull collapsed at around 730 m (about 2,400 ft). That is not an official Navy figure, and the cause is still debated. The loss led to the US Navy's SUBSAFE safety programme.",
      ],
    },
  },
  {
    depth: 1000,
    kind: "fact",
    title: { sv: "1 000 m: hundra gånger ytans tryck", en: "1,000 m: a hundred times the surface pressure" },
    body: {
      sv: ["Trycket är runt 100 bar – ungefär som om en vuxen människa stod på varje kvadratcentimeter av kroppen. Vattnet håller omkring 4 °C, och inget solljus når hit längre."],
      en: ["The pressure is around 100 bar – roughly like an adult standing on every square centimetre of your body. The water is about 4 °C, and no sunlight reaches this deep."],
    },
  },
  {
    depth: 1200,
    kind: "life",
    title: { sv: "1 200 m: dit hajar och valar dyker", en: "1,200 m: where sharks and whales dive" },
    body: {
      sv: ["En sändarmärkt vithaj från Nya Zeeland dök till runt 1 200 meter. Kaskeloter jagar bläckfisk regelbundet på 400–1 200 meters djup, och kanske ännu djupare."],
      en: ["A tagged great white shark from New Zealand dived to around 1,200 m. Sperm whales regularly hunt squid at 400–1,200 m, and possibly deeper."],
    },
  },
  {
    depth: 1600,
    kind: "risk",
    jump: true,
    title: { sv: "Därför är djupdykning farligt", en: "Why deep diving is dangerous" },
    body: {
      sv: [
        "Tryck och skrov: skrovet måste tåla hundratals bar, gång på gång. Ett fel i materialet kan leda till en implosion på en bråkdel av en sekund.",
        "Livsuppehållande system: syre måste tillföras och koldioxid tas bort. Om farkosten fastnar räknar man timmar.",
        "Kyla: vattnet håller bara några grader, och kabinen kyls ner under ett långt dyk.",
        "Kommunikation: radio fungerar inte under vatten. Kontakten med ytan sker med långsamma ljudsignaler.",
        "Mörker och hinder: strömmar, vrak och fiskenät kan fånga en farkost i totalt mörker.",
        "Brand: en eld i en sluten kabin är livsfarlig.",
        "Nödstigning: farkosten måste kunna släppa barlast och stiga även om strömmen går.",
        "Klassning: oberoende klassningssällskap som DNV och ABS granskar konstruktion, tester och underhåll. Det är ett av de viktigaste skydden – och Titan saknade det.",
      ],
      en: [
        "Pressure and hull: the hull must withstand hundreds of bar, dive after dive. A flaw in the material can lead to an implosion in a fraction of a second.",
        "Life support: oxygen must be supplied and carbon dioxide removed. If the vessel gets stuck, the clock is counted in hours.",
        "Cold: the water is only a few degrees, and the cabin cools down during a long dive.",
        "Communication: radio does not work underwater. Contact with the surface relies on slow acoustic signals.",
        "Darkness and obstacles: currents, wrecks and fishing nets can trap a vessel in total darkness.",
        "Fire: a fire in a sealed cabin is deadly.",
        "Emergency ascent: the vessel must be able to drop ballast and rise even if power fails.",
        "Classification: independent classification societies such as DNV and ABS review design, testing and maintenance. It is one of the most important safeguards – and Titan did not have it.",
      ],
    },
  },
  {
    depth: 2560,
    kind: "event",
    title: { sv: "2 560 m: Threshers vrak", en: "2,560 m: Thresher's wreck" },
    body: {
      sv: ["Delarna av USS Thresher ligger utspridda på havsbotten på omkring 2 560 meters djup (8 400 fot)."],
      en: ["The remains of USS Thresher lie scattered on the seafloor at about 2,560 m (8,400 ft)."],
    },
  },
  {
    depth: 2992,
    kind: "life",
    title: { sv: "2 992 m: djupaste dyket av ett däggdjur", en: "2,992 m: the deepest dive by a mammal" },
    body: {
      sv: ["En Cuviers näbbval dök till 2 992 meter och höll sig under vattnet i 137,5 minuter (Schorr m.fl. 2014)."],
      en: ["A Cuvier's beaked whale dived to 2,992 m and stayed under for 137.5 minutes (Schorr et al. 2014)."],
    },
  },
  {
    depth: 3350,
    kind: "event",
    jump: true,
    id: "titan",
    title: { sv: "≈3 350 m: Titan imploderar (2023)", en: "≈3,350 m: Titan implodes (2023)" },
    body: {
      sv: [
        "Den 18 juni 2023 dök OceanGates farkost Titan mot Titanics vrak med fem personer ombord. Ungefär en och en halv timme in i dyket, runt klockan 10.47 lokal tid, bröts kontakten. Det sista meddelandet från farkosten var ”Dropped two wts” – två barlastvikter hade släppts.",
        "På cirka 3 350 meters djup, ungefär 500 meter över botten, gav skrovet vika. Trycket var runt 340 bar, alltså mer än 3 400 ton mot varje kvadratmeter. Farkosten imploderade på en bråkdel av en sekund. Alla fem omkom.",
        "Skrovet var en cirka 13 centimeter tjock cylinder av kolfiberkomposit med limmade titanringar och fastbultade titankupoler i ändarna. Kolfiberkomposit kan få dolda skador när lagren släpper från varandra (delaminering), och sådana skador är svåra att upptäcka.",
        "Tre utredningar – amerikanska kustbevakningens haverikommission (augusti 2025), NTSB (oktober 2025) och kanadensiska TSB (juni 2026) – kom fram till att kolfiberskrovet gav vika och att OceanGates konstruktion, tester och tillsyn var otillräckliga. Kustbevakningen kallade olyckan förebyggbar. Enligt NTSB skadades skrovet troligen redan under tidigare dyk, med delaminering efter dyk 80, vilket ledde till att det bucklade under dyk 88. Titan var aldrig certifierad av något oberoende klassningssällskap.",
        "Fyra dagar senare hittades vrakdelar på havsbotten, några hundra meter från Titanics för.",
      ],
      en: [
        "On 18 June 2023 OceanGate's submersible Titan dived towards the Titanic wreck with five people aboard. About an hour and a half into the dive, at around 10:47 local time, contact was lost. Its last message was “Dropped two wts” – two ballast weights had been released.",
        "At about 3,350 m, roughly 500 m above the seafloor, the hull failed. The pressure was around 340 bar, more than 3,400 tonnes on every square metre. The vessel imploded in a fraction of a second. All five people died.",
        "The hull was a carbon-fibre composite cylinder about 13 cm thick, with titanium rings glued on and titanium domes bolted to the ends. Carbon-fibre composite can suffer hidden damage when its layers separate (delamination), and such damage is hard to detect.",
        "Three investigations – the US Coast Guard's Marine Board (August 2025), the NTSB (October 2025) and Canada's TSB (June 2026) – concluded that the carbon-fibre hull failed and that OceanGate's design, testing and oversight were inadequate. The Coast Guard called the disaster preventable. According to the NTSB, the hull was probably damaged on earlier dives, delaminating after dive 80, which led to it buckling on dive 88. Titan was never certified by an independent classification society.",
        "Four days later, debris was found on the seafloor a few hundred metres from the Titanic's bow.",
      ],
    },
  },
  {
    depth: 3800,
    kind: "event",
    jump: true,
    title: { sv: "3 800 m: Titanic", en: "3,800 m: Titanic" },
    body: {
      sv: ["RMS Titanic sjönk 1912 och vilar på cirka 3 800 meters djup (12 500 fot) i Nordatlanten. Trycket här är runt 380 bar. Vraket hittades 1985."],
      en: ["RMS Titanic sank in 1912 and rests at about 3,800 m (12,500 ft) in the North Atlantic. The pressure here is around 380 bar. The wreck was found in 1985."],
    },
  },
  {
    depth: 4200,
    kind: "fact",
    title: { sv: "Bortom 4 000 m", en: "Beyond 4,000 m" },
    body: {
      sv: ["Bara ett fåtal bemannade farkoster i världen kan dyka djupare än så här. Temperaturen ligger nära fryspunkten, runt 0–3 °C."],
      en: ["Only a handful of crewed vessels in the world can go deeper than this. The temperature is close to freezing, around 0–3 °C."],
    },
  },
  {
    depth: 6500,
    kind: "vessel",
    jump: true,
    title: { sv: "6 500 m: Alvin och Shinkai 6500", en: "6,500 m: Alvin and Shinkai 6500" },
    body: {
      sv: ["Den amerikanska forskningsubåten Alvin är certifierad för 6 500 meter sedan 2022, och japanska Shinkai 6500 har samma maxdjup. Besättningen sitter i en sfär av titan – en sfär fördelar trycket jämnt över hela ytan."],
      en: ["The US research submersible Alvin has been certified to 6,500 m since 2022, and Japan's Shinkai 6500 has the same maximum depth. The crew sit in a titanium sphere – a sphere spreads the pressure evenly over its whole surface."],
    },
  },
  {
    depth: 6957,
    kind: "life",
    title: { sv: "6 957 m: djupaste dumbobläckfisken", en: "6,957 m: the deepest dumbo octopus" },
    body: {
      sv: ["Dumbobläckfiskar lever oftast på 3 000–4 000 meter, men en har filmats på 6 957 meter i Javagraven (2019)."],
      en: ["Dumbo octopuses usually live at 3,000–4,000 m, but one was filmed at 6,957 m in the Java Trench (2019)."],
    },
  },
  {
    depth: 8336,
    kind: "life",
    jump: true,
    title: { sv: "8 336 m: djupaste fisken som filmats", en: "8,336 m: the deepest fish ever filmed" },
    body: {
      sv: ["En ung snigelfisk filmades på 8 336 meter i Izu–Ogasawaragraven 2022. Forskare tror att gränsen för fiskar ligger runt 8 200–8 400 meter, eftersom deras celler inte klarar högre tryck."],
      en: ["A young snailfish was filmed at 8,336 m in the Izu–Ogasawara Trench in 2022. Scientists think the limit for fish is around 8,200–8,400 m, because their cells cannot cope with higher pressure."],
    },
  },
  {
    depth: 10935,
    kind: "vessel",
    jump: true,
    title: { sv: "10 935 m: Challengerdjupet", en: "10,935 m: the Challenger Deep" },
    body: {
      sv: [
        "Den djupaste kända punkten i havet, i Marianergraven: 10 935 ± 6 meter. Trycket är över 1 000 bar. Om Mount Everest stod här skulle toppen ligga mer än två kilometer under ytan.",
        "Jacques Piccard och Don Walsh nådde botten i Trieste den 23 januari 1960 (omkring 10 916 m). James Cameron dök hit ensam i Deepsea Challenger 2012 (10 908 m), och Victor Vescovo nådde 10 925 ± 4 m i Limiting Factor 2019 – en titansfär klassad av DNV, raka motsatsen till Titans oklassade kolfiberskrov.",
      ],
      en: [
        "The deepest known point in the ocean, in the Mariana Trench: 10,935 ± 6 m. The pressure is over 1,000 bar. If Mount Everest stood here, its summit would be more than two kilometres below the surface.",
        "Jacques Piccard and Don Walsh reached the bottom in Trieste on 23 January 1960 (about 10,916 m). James Cameron dived here alone in Deepsea Challenger in 2012 (10,908 m), and Victor Vescovo reached 10,925 ± 4 m in Limiting Factor in 2019 – a titanium sphere classed by DNV, the opposite of Titan's unclassed carbon-fibre hull.",
      ],
    },
  },
];

// Creatures: depth ranges in metres. count is how many appear; school is fish per group.
export const CREATURES = [
  {
    id: "fish",
    art: "fish",
    from: 2,
    to: 190,
    count: 30,
    school: [8, 18],
    width: 34,
    colours: ["#f4b942", "#ff8a5b", "#9be15d", "#5bc0eb", "#f7f7f7"],
    name: { sv: "Fiskstim", en: "School of fish" },
    fact: {
      sv: "Småfiskar simmar i stim för att förvirra rovdjur. Solljuszonen har mest liv i hela havet.",
      en: "Small fish swim in schools to confuse predators. The sunlight zone holds more life than any other part of the ocean.",
    },
    range: [0, 200],
  },
  {
    id: "turtle",
    art: "turtle",
    from: 5,
    to: 90,
    count: 3,
    width: 70,
    name: { sv: "Havssköldpadda", en: "Sea turtle" },
    fact: { sv: "Andas luft och måste upp till ytan för att andas.", en: "Breathes air and has to return to the surface to breathe." },
    range: [0, 100],
  },
  {
    id: "hammerhead",
    art: "hammerhead",
    from: 15,
    to: 280,
    count: 6,
    width: 150,
    name: { sv: "Hammarhaj", en: "Hammerhead shark" },
    fact: {
      sv: "Det breda huvudet är fullt av sinnesorgan som känner av elektriska fält från byten.",
      en: "Its wide head is packed with sense organs that detect the electric fields of prey.",
    },
    range: [0, 300],
  },
  {
    id: "shark",
    art: "shark",
    from: 10,
    to: 1150,
    count: 12,
    width: 170,
    name: { sv: "Vithaj", en: "Great white shark" },
    fact: {
      sv: "Ofta nära ytan, men en sändarmärkt vithaj har dykt till runt 1 200 meter.",
      en: "Often near the surface, but a tagged great white has dived to around 1,200 m.",
    },
    range: [0, 1200],
  },
  {
    id: "jellyfish",
    art: "jellyfish",
    from: 120,
    to: 1500,
    count: 16,
    width: 34,
    drift: true,
    name: { sv: "Manet", en: "Jellyfish" },
    fact: {
      sv: "Många maneter i djuphavet lyser när de störs, för att skrämma eller avleda rovdjur.",
      en: "Many deep-sea jellyfish glow when disturbed, to startle or distract predators.",
    },
    range: [0, 1500],
  },
  {
    id: "lanternfish",
    art: "lanternfish",
    from: 300,
    to: 900,
    count: 14,
    school: [5, 10],
    width: 30,
    name: { sv: "Prickfiskar", en: "Lanternfish" },
    fact: {
      sv: "På dagen lever de på 300–900 m, på natten simmar de upp till 0–150 m för att äta. Små ljusorgan längs kroppen lyser.",
      en: "By day they live at 300–900 m; at night they swim up to 0–150 m to feed. Small light organs along the body glow.",
    },
    range: [300, 900],
  },
  {
    id: "squid",
    art: "squid",
    from: 500,
    to: 1000,
    count: 2,
    width: 210,
    name: { sv: "Jättebläckfisk", en: "Giant squid" },
    fact: {
      sv: "Lever på ungefär 500–1 000 meter och har filmats på 759 meters djup. Ögonen hör till de största i djurriket.",
      en: "Lives at about 500–1,000 m and has been filmed at 759 m. Its eyes are among the largest in the animal kingdom.",
    },
    range: [500, 1000],
  },
  {
    id: "whale",
    art: "whale",
    from: 450,
    to: 1200,
    count: 2,
    width: 280,
    name: { sv: "Kaskelot", en: "Sperm whale" },
    fact: {
      sv: "Världens största tandval. Jagar bläckfisk regelbundet på 400–1 200 meter, och kanske ännu djupare.",
      en: "The largest toothed whale. Regularly hunts squid at 400–1,200 m, and possibly deeper.",
    },
    range: [400, 1200],
  },
  {
    id: "greenland",
    art: "greenland",
    from: 250,
    to: 2150,
    count: 2,
    width: 170,
    name: { sv: "Grönlandshaj", en: "Greenland shark" },
    fact: {
      sv: "Lever oftast på 200–600 meter men har setts ner till runt 2 200 meter. Anses kunna bli flera hundra år gammal.",
      en: "Usually lives at 200–600 m but has been seen down to about 2,200 m. Thought to live for several hundred years.",
    },
    range: [200, 2200],
  },
  {
    id: "angler",
    art: "angler",
    from: 1000,
    to: 3900,
    count: 6,
    width: 80,
    name: { sv: "Djuphavsmarulk", en: "Deep-sea anglerfish" },
    fact: {
      sv: "Lockar byten med ett lysande ”metspö” på huvudet. Arterna lever på 300–4 000 m, de vuxna mest under 1 000 m.",
      en: "Lures prey with a glowing “fishing rod” on its head. The species live at 300–4,000 m, adults mostly below 1,000 m.",
    },
    range: [300, 4000],
  },
  {
    id: "eel",
    art: "eel",
    from: 1000,
    to: 2400,
    count: 3,
    width: 140,
    name: { sv: "Pelikanål", en: "Gulper eel" },
    fact: {
      sv: "Har en enorm mun i förhållande till kroppen. Lever oftast på 1 200–1 400 meter.",
      en: "Has an enormous mouth for its body size. Usually lives at 1,200–1,400 m.",
    },
    range: [500, 2000],
  },
  {
    id: "dumbo",
    art: "dumbo",
    from: 3000,
    to: 6900,
    count: 4,
    width: 60,
    drift: true,
    name: { sv: "Dumbobläckfisk", en: "Dumbo octopus" },
    fact: {
      sv: "Har två fenor som liknar elefantöron. Oftast på 3 000–4 000 m; den djupaste har filmats på 6 957 m.",
      en: "Has two fins that look like elephant ears. Usually at 3,000–4,000 m; the deepest was filmed at 6,957 m.",
    },
    range: [3000, 6957],
  },
  {
    id: "snailfish",
    art: "snailfish",
    from: 6500,
    to: 8300,
    count: 4,
    width: 60,
    name: { sv: "Snigelfisk", en: "Snailfish" },
    fact: {
      sv: "Den djupaste fisk som filmats (8 336 m). Mjuk, nästan genomskinlig kropp.",
      en: "The deepest fish ever filmed (8,336 m). Soft, almost translucent body.",
    },
    range: [6000, 8336],
  },
  {
    id: "amphipod",
    art: "amphipod",
    from: 9500,
    to: 10900,
    count: 8,
    width: 26,
    name: { sv: "Märlkräftor", en: "Amphipods" },
    fact: {
      sv: "Små kräftdjur som finns ända nere i de djupaste gravarna och äter det som sjunker ner.",
      en: "Small crustaceans found even in the deepest trenches, feeding on whatever sinks down.",
    },
    range: [6000, 10935],
  },
];

export const SOURCES = [
  { label: "US Coast Guard – Titan Marine Board of Investigation", url: "https://www.news.uscg.mil/News-by-Region/Headquarters/Titan-Submersible/" },
  { label: "NTSB – Marine Investigation Report MIR-25-36 (Titan)", url: "https://www.ntsb.gov/investigations/AccidentReports/Reports/MIR2536.pdf" },
  { label: "TSB Canada – Investigation M23A0169 (Titan)", url: "https://www.tsb.gc.ca/eng/medias-media/communiques/marine/2026/m23a0169-20260617.html" },
  { label: "NOAA – Layers of the ocean", url: "https://www.noaa.gov/jetstream/ocean/layers-of-ocean" },
  { label: "NOAA – How far does light travel in the ocean?", url: "https://oceanservice.noaa.gov/facts/light_travel.html" },
  { label: "NOAA – Pressure in the ocean", url: "https://oceanservice.noaa.gov/facts/pressure.html" },
  { label: "NOAA Ocean Exploration – Ocean temperature", url: "https://oceanexplorer.noaa.gov/ocean-fact/temp-vary/" },
  { label: "Naval History and Heritage Command – USS Thresher", url: "https://www.history.navy.mil/browse-by-topic/ships/submarines/uss-thresher--ssn-593-.html" },
  { label: "USNI Proceedings – Thresher acoustic data", url: "https://www.usni.org/magazines/proceedings/2018/july/declassify-thresher-data" },
  { label: "Greenaway et al. 2021 – Challenger Deep depth", url: "https://doi.org/10.1016/j.dsr.2021.103644" },
  { label: "University of Western Australia – Deepest fish (2023)", url: "https://www.uwa.edu.au/news/article/2023/april/scientists-break-new-record-after-finding-worlds-deepest-fish" },
  { label: "Schorr et al. 2014 – Cuvier's beaked whale dives", url: "https://pubmed.ncbi.nlm.nih.gov/24670984/" },
  { label: "Martini & Haddock 2017 – Bioluminescence in the deep", url: "https://www.nature.com/articles/srep45750" },
  { label: "WHOI – Alvin certified to 6,500 m", url: "https://ndsf.whoi.edu/its-official/" },
  { label: "DNV – Limiting Factor classification", url: "https://www.dnv.com/expert-story/maritime-impact/Dive-to-the-ultimate-abyss/" },
  { label: "Guinness World Records – Deepest scuba dive", url: "https://www.guinnessworldrecords.com/world-records/deepest-scuba-dive-(male)" },
  { label: "PADI – Recreational depth limits", url: "https://www.padi.com/help/scuba-certification-faq" },
  { label: "Smithsonian Ocean – Giant squid", url: "https://ocean.si.edu/ocean-life/invertebrates/giant-squid" },
  { label: "MBARI – Deep-sea anglerfish", url: "https://www.mbari.org/animal/deep-sea-anglerfish/" },
  { label: "NIWA – Great white sharks dive deep", url: "https://niwa.co.nz/water-atmosphere/water-atmosphere-1-july-2010/sharks-dive-deep" },
];
