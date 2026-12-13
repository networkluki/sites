// Bilingual long texts and data. Facts are kept general and checked against the sources in
// SOURCES; anything approximate or invented for a toy model says so. Every { sv, en } pair must
// be complete (checked by the tests). Texts are rendered with textContent, never as HTML.

export const TEXT = {
  lead: {
    sv: [
      "En 3D-skrivare bygger saker lager på lager, direkt från en digital modell. Här kan du se hur det går till, leka med inställningarna och upptäcka vad som händer när man kopplar ihop skrivaren med AI: former som räknas fram av datorn, kameror som upptäcker misslyckade utskrifter, skrivare som rättar sig själva och robotlabb som hittar nya konstruktioner.",
    ],
    en: [
      "A 3D printer builds objects layer by layer, straight from a digital model. Here you can watch how it works, play with the settings and see what happens when the printer is combined with AI: shapes worked out by a computer, cameras that spot failed prints, printers that correct themselves and robot labs that find new designs.",
    ],
  },
  printerIntro: {
    sv: [
      "Det vanligaste sättet att skriva ut hemma är materialextrudering (FDM/FFF): ett uppvärmt munstycke smälter en plasttråd, filament, och lägger ut den som en tunn sträng. Ett program, en slicer, skär modellen i tunna lager och räknar ut verktygsbanan – exakt var munstycket ska gå. Varje lager får väggar runt kanten och en glesare fyllnad (infill) inuti; botten och toppen görs massiva.",
      "Välj objekt och inställningar nedan. Den vänstra vyn visar delen som växer, den högra visar banan i det lager som skrivs just nu.",
    ],
    en: [
      "The most common way to print at home is material extrusion (FDM/FFF): a heated nozzle melts a plastic wire, the filament, and lays it down as a thin bead. A program called a slicer cuts the model into thin layers and works out the toolpath – exactly where the nozzle should go. Each layer gets walls around the edge and a sparser infill inside; the bottom and top are made solid.",
      "Choose an object and settings below. The left view shows the part growing, the right one shows the path in the layer being printed right now.",
    ],
  },
  assumptions: {
    sv: [
      "Filament 1,75 mm i diameter, tvärsnittsarea A = π · (1,75/2)² ≈ 2,405 mm².",
      "Plastvolym = banans längd × strängbredd 0,45 mm × lagerhöjd (strängen räknas som en rektangel).",
      "Filamentlängd = plastvolym / A. Vikt = volym × 1,24 g/cm³ (ett typiskt databladsvärde för PLA).",
      "Tid = utskriftsbana / utskriftshastighet + förflyttningar / 150 mm/s + 0,5 s per lagerbyte. Acceleration ignoreras, så riktiga skrivare tar längre tid.",
      "Två väggar, 0,8 mm massiv botten och topp (vasen har öppen topp och bara väggar).",
      "Smältgränsen 2 + 0,4 · (T − 180) mm³/s är en påhittad leksaksmodell av ett vanligt munstycke – inte data för någon riktig skrivare.",
    ],
    en: [
      "Filament 1.75 mm in diameter, cross-section A = π · (1.75/2)² ≈ 2.405 mm².",
      "Plastic volume = path length × line width 0.45 mm × layer height (the bead is treated as a rectangle).",
      "Filament length = plastic volume / A. Mass = volume × 1.24 g/cm³ (a typical datasheet value for PLA).",
      "Time = printing path / print speed + travel / 150 mm/s + 0.5 s per layer change. Acceleration is ignored, so real printers take longer.",
      "Two walls, 0.8 mm solid bottom and top (the vase has an open top and walls only).",
      "The melt limit 2 + 0.4 · (T − 180) mm³/s is a made-up toy model of a generic hotend – not data for any real printer.",
    ],
  },
  buildIntro: {
    sv: [
      "Från reservdelar på köksbordet till raketmotorer: 3D-utskrift är bäst när delen är unik, har krånglig inre form, ska ersätta många hopsatta delar eller behövs snabbt. Filtrera efter skala och mognad, eller låt ”Matcha mitt mål” föreslå en process.",
    ],
    en: [
      "From spare parts on the kitchen table to rocket engines: 3D printing shines when a part is unique, has a complex inside, replaces many assembled parts or is needed quickly. Filter by scale and maturity, or let “Match my goal” suggest a process.",
    ],
  },
  techIntro: {
    sv: [
      "Standarden ISO/ASTM 52900 delar in additiv tillverkning i sju processkategorier. Här är de fyra tekniker man oftast möter, med standardens namn på kategorin.",
    ],
    en: [
      "The ISO/ASTM 52900 standard groups additive manufacturing into seven process categories. Here are the four technologies you meet most often, with the standard's name for each category.",
    ],
  },
  aiIntro: {
    sv: [
      "AI kan hjälpa till i varje steg: när delen konstrueras, när inställningarna väljs, medan den skrivs ut och när resultatet ska provas. Demona nedan är små leksaksversioner som räknas lokalt – de använder enkla algoritmer, inte tränade AI-modeller – men idéerna är desamma som i verkliga system.",
    ],
    en: [
      "AI can help at every step: when the part is designed, when the settings are chosen, while it prints and when the result is tested. The demos below are small toy versions computed locally – they use simple algorithms, not trained AI models – but the ideas are the same as in real systems.",
    ],
  },
  topoIntro: {
    sv: [
      "Topologioptimering låter datorn bestämma var materialet ska sitta. Du anger var delen hålls fast, var den belastas och hur mycket material som får användas; algoritmen tar sedan bort material där det gör minst nytta. Generativ design bygger vidare på samma idé och tar fram många förslag att välja mellan.",
      "Leksaken räknar med finita element på ett grovt rutnät (32 × 16 rutor, plant spänningstillstånd) och uppdaterar tätheten i varje ruta med SIMP-metoden, som i Ole Sigmunds undervisningskod på 99 rader från 2001.",
    ],
    en: [
      "Topology optimisation lets the computer decide where material should go. You say where the part is held, where it is loaded and how much material it may use; the algorithm then removes material where it does the least good. Generative design builds on the same idea and produces many options to choose from.",
      "The toy uses finite elements on a coarse grid (32 × 16 cells, plane stress) and updates the density of each cell with the SIMP method, as in Ole Sigmund's 99-line teaching code from 2001.",
    ],
  },
  topoReal: {
    sv: [
      "Riktiga verktyg räknar i 3D med miljontals element, flera lastfall och tillverkningsregler (till exempel största överhäng och minsta väggtjocklek). Resultatet måste alltid kontrolleras med noggrannare simulering och provning – optimeringen vet bara det den har fått veta om lasterna.",
    ],
    en: [
      "Real tools work in 3D with millions of elements, several load cases and manufacturing rules (for example maximum overhang and minimum wall thickness). The result must always be checked with more detailed simulation and testing – the optimiser only knows what it was told about the loads.",
    ],
  },
  camIntro: {
    sv: [
      "En kamera som tittar på utskriften kan upptäcka när något går fel och pausa skrivaren innan timmar av plast går till spillo. Här visas en simulerad, grovkornig kamerabild. Lägg in ett fel och se om detektorn hittar det.",
      "Detektorn är regelbaserad – några handskrivna regler på pixlarna, ingen tränad modell. Den jämför bilden med vad skrivaren planerat att bygga och litar bara på det den ser i minst två av de tre senaste bildrutorna.",
    ],
    en: [
      "A camera watching the print can notice when something goes wrong and pause the printer before hours of plastic are wasted. This is a simulated, low-resolution camera image. Inject a failure and see whether the detector finds it.",
      "The detector is rule-based – a few hand-written rules on the pixels, not a trained model. It compares the image with what the printer planned to build and only trusts what it sees in at least two of the last three frames.",
    ],
  },
  camReal: {
    sv: [
      "Riktiga system använder datorseende med neurala nätverk som tränats på många bilder av lyckade och misslyckade utskrifter. Ett exempel är öppen källkod-projektet Obico (tidigare The Spaghetti Detective), som analyserar webbkamerabilder och kan pausa utskriften. Alla sådana system kan ge falsklarm och missa fel, så de är ett stöd – inte en garanti.",
    ],
    en: [
      "Real systems use computer vision with neural networks trained on many images of good and failed prints. One example is the open-source project Obico (formerly The Spaghetti Detective), which analyses webcam images and can pause the print. Any such system can raise false alarms and miss faults, so it is an aid – not a guarantee.",
    ],
  },
  camRules: {
    sv: [
      "Spaghetti: lager som borde finnas men är nästan tomma, plus lösa plaststumpar utanför delen.",
      "Lagerförskjutning: båda kanterna på ett välfyllt lager hoppar åt samma håll jämfört med lagret under.",
      "Vridning: tomma pixlar under hörnen i de tre första lagren.",
      "Underextrudering: luckor inne i de senaste lagren.",
      "Larm: när säkerheten ligger över gränsen i tre bildrutor i rad pausas utskriften.",
    ],
    en: [
      "Spaghetti: layers that should exist but are almost empty, plus loose bits of plastic outside the part.",
      "Layer shift: both edges of a well-filled layer jump the same way compared with the layer below.",
      "Warping: empty pixels under the corners in the first three layers.",
      "Under-extrusion: gaps inside the most recent layers.",
      "Alarm: when a confidence stays above the threshold for three frames in a row, the print is paused.",
    ],
  },
  ctlIntro: {
    sv: [
      "En skrivare med öppen styrning gör bara som den blir tillsagd. Med sluten reglering mäter en sensor resultatet och en regulator justerar hela tiden. Skrivares munstyckestemperatur styrs redan så, med PID-regulatorer i firmware.",
      "Här drabbas två skrivare av samma störningar. Den ena har fast effekt (öppen styrning), den andra en PI-regulator som läser en brusig, lite fördröjd sensor. Ändra förstärkningarna: för lite gör regleringen långsam, för mycket gör den nervös eller får den att svänga.",
    ],
    en: [
      "An open-loop printer just does what it is told. With closed-loop control a sensor measures the result and a controller keeps adjusting. Printers already control the nozzle temperature this way, with PID controllers in the firmware.",
      "Here two printers face the same disturbances. One has fixed power (open loop), the other a PI controller reading a noisy, slightly delayed sensor. Change the gains: too little makes the control slow, too much makes it jittery or makes it oscillate.",
    ],
  },
  ctlReal: {
    sv: [
      "AI kommer in när sensorn är en kamera. Forskare vid University of Cambridge beskrev 2022 ett system där vanliga webbkameror och ett neuralt nätverk upptäcker fel i extruderingen och justerar inställningarna medan utskriften pågår. Modellens siffror här (värmeförluster, igensättning, brus) är påhittade för att göra beteendet tydligt.",
    ],
    en: [
      "AI comes in when the sensor is a camera. In 2022 researchers at the University of Cambridge described a system in which ordinary webcams and a neural network detect extrusion errors and adjust the settings while the print is running. The model's numbers here (heat losses, clog, noise) are made up to make the behaviour clear.",
    ],
  },
  optIntro: {
    sv: [
      "En slicer har hundratals inställningar och de påverkar varandra: snabbare utskrift kräver mer smält plast per sekund, högre temperatur ger mer trådar, grövre lager syns mer. Ange vad du kräver av kvalitet och hållfasthet, så letar en enkel sökalgoritm efter den snabbaste inställningen som ändå klarar kraven.",
      "Testdelen är en låda på 40 × 40 × 20 mm. Kvalitets- och hållfasthetsmodellen är påhittad men har rimlig form – den är inte mätdata.",
    ],
    en: [
      "A slicer has hundreds of settings and they interact: faster printing needs more molten plastic per second, a higher temperature causes more stringing, coarser layers show more. Set what you require in quality and strength, and a simple search looks for the fastest setting that still meets them.",
      "The test part is a 40 × 40 × 20 mm box. The quality and strength model is made up but has a plausible shape – it is not measured data.",
    ],
  },
  optReal: {
    sv: [
      "I verkligheten kostar varje provutskrift tid och material, så man vill hitta bra inställningar med få försök. Det är därför smartare metoder som bayesiansk optimering (se labbdemot längre ner) används i forskning, ofta tillsammans med kameror eller mätningar av de färdiga delarna.",
    ],
    en: [
      "In reality every test print costs time and material, so you want to find good settings with few attempts. That is why smarter methods such as Bayesian optimisation (see the lab demo further down) are used in research, often together with cameras or measurements of the finished parts.",
    ],
  },
  t3dIntro: {
    sv: [
      "Text-till-3D-modeller försöker skapa en 3D-form från en beskrivning. Forskningssystem som DreamFusion (Google) och Point-E (OpenAI) publicerades 2022; Point-E skapar till exempel ett punktmoln från en text via en genererad bild.",
      "Men en form är inte samma sak som en utskrivbar del. Genererade modeller har ofta hål i ytan (de är inte vattentäta eller ”manifold”), för tunna väggar, överhäng som kräver stöd eller fel storlek – och de vet inget om laster eller material.",
      "Leksaken nedan är ingen AI: den letar efter nyckelord och bygger en parametrisk form, och kör sedan samma slags utskrivbarhetskontroller som en riktig arbetsgång behöver.",
    ],
    en: [
      "Text-to-3D models try to create a 3D shape from a description. Research systems such as DreamFusion (Google) and Point-E (OpenAI) were published in 2022; Point-E, for example, creates a point cloud from text via a generated image.",
      "But a shape is not the same as a printable part. Generated models often have holes in the surface (they are not watertight or “manifold”), walls that are too thin, overhangs that need support or the wrong size – and they know nothing about loads or materials.",
      "The toy below is not AI: it looks for keywords and builds a parametric shape, then runs the same kind of printability checks a real workflow needs.",
    ],
  },
  labIntro: {
    sv: [
      "I ett självkörande labb sköter maskiner experimenten och en AI väljer vad som ska provas härnäst. Varje resultat gör modellen lite klokare, så labbet kan hitta bra lösningar med färre försök än om man provade på måfå.",
      "Forskare vid Boston University byggde ett sådant system med fem 3D-skrivare, en robotarm, en våg och en provningsmaskin. Det använde bayesiansk optimering för att leta efter sega konstruktioner (Science Advances, 2020).",
      "I leksaken letar labbet efter det värde på en designparameter som ger högst seghet. Den dolda kurvan är påhittad. AI:n är en liten gaussprocessmodell som väljer där ”förväntat värde + 2 × osäkerhet” är störst.",
    ],
    en: [
      "In a self-driving lab, machines run the experiments and an AI chooses what to try next. Every result makes the model a little wiser, so the lab can find good solutions with fewer experiments than trying things at random.",
      "Researchers at Boston University built such a system with five 3D printers, a robot arm, a scale and a testing machine. It used Bayesian optimisation to search for tough designs (Science Advances, 2020).",
      "In the toy, the lab searches for the value of one design parameter that gives the highest toughness. The hidden curve is made up. The AI is a small Gaussian-process model that picks where “expected value + 2 × uncertainty” is largest.",
    ],
  },
  combosIntro: {
    sv: [
      "Välj två eller tre områden så visas ett scenario: vad som blir möjligt, ett exempel, hur moget det är och vilka risker som finns. Scenarierna är skrivna för den här sidan. Spekulativa idéer märks som spekulativa, och påhittade exempel märks som påhittade.",
    ],
    en: [
      "Pick two or three fields to see a scenario: what becomes possible, an example, how mature it is and what the risks are. The scenarios are written for this page. Speculative ideas are marked as speculative, and made-up examples are marked as made up.",
    ],
  },
  promptsIntro: {
    sv: [
      "Det här är ditt eget promptbibliotek, ord för ord. Sök, filtrera, spara favoriter och fyll i slutet på en prompt. Arbetsbänken kan också lägga till fakta om din 3D-skrivare först i prompten, så att svaret blir mer användbart.",
    ],
    en: [
      "This is your own prompt library, word for word. Search, filter, save favourites and fill in the ending of a prompt. The workbench can also put facts about your 3D printer at the start of the prompt, so the answer is more useful.",
    ],
  },
  combineIntro: {
    sv: [
      "Avsnitt 17 i biblioteket parar ihop områden med ett resulterande system. Rader som innehåller områden från kombinationsutforskaren ovan kan öppnas där.",
    ],
    en: [
      "Section 17 of the library pairs fields with a resulting system. Rows that include fields from the combinations explorer above can be opened there.",
    ],
  },
  risksIntro: {
    sv: [
      "3D-utskrift och AI är kraftfulla verktyg, och med det följer ansvar. Här är de viktigaste riskerna, sakligt beskrivna.",
    ],
    en: [
      "3D printing and AI are powerful tools, and that comes with responsibility. These are the main risks, described plainly.",
    ],
  },
  method: {
    sv: [
      "Faktapåståenden på sidan har kontrollerats mot källorna nedan och hålls medvetet allmänna. Där en siffra eller ett påstående inte gick att kontrollera har det utelämnats eller märkts som ungefärligt eller påhittat.",
      "Alla simuleringar körs lokalt i din webbläsare utan nätverk. De är förenklade leksaksmodeller: slicern ignorerar acceleration, topologioptimeringen är 2D och grov, detektorn är regelbaserad, regleringen och slicer-optimeringen använder påhittade modeller och text-till-3D-demot letar bara efter nyckelord.",
    ],
    en: [
      "Factual statements on this page were checked against the sources below and are deliberately kept general. Where a number or claim could not be checked it was left out or marked as approximate or made up.",
      "All simulations run locally in your browser with no network. They are simplified toy models: the slicer ignores acceleration, the topology optimisation is 2D and coarse, the detector is rule-based, the control and slicer-optimisation demos use made-up models and the text-to-3D demo only looks for keywords.",
    ],
  },
};

// --- technologies ---------------------------------------------------------------------------

export const TECHNOLOGIES = [
  {
    id: "fdm",
    name: { sv: "FDM/FFF – smält plasttråd", en: "FDM/FFF – melted plastic filament" },
    category: { sv: "Materialextrudering", en: "Material extrusion" },
    how: {
      sv: "Ett uppvärmt munstycke smälter en plasttråd och lägger ut den sträng för sträng, lager för lager. FDM är ett varumärke; FFF är det allmänna namnet.",
      en: "A heated nozzle melts a plastic filament and lays it down bead by bead, layer by layer. FDM is a trademark; FFF is the generic name.",
    },
    strengths: {
      sv: ["Billiga skrivare och material", "Många olika plaster", "Lätt att komma igång"],
      en: ["Affordable printers and materials", "Many different plastics", "Easy to get started"],
    },
    weaknesses: {
      sv: ["Synliga lager och svagare mellan lagren", "Överhäng behöver stöd", "Långsamt för fina detaljer"],
      en: ["Visible layers and weaker between them", "Overhangs need supports", "Slow for fine detail"],
    },
    uses: {
      sv: ["Prototyper", "Jiggar och fixturer", "Reservdelar", "Hobby och undervisning"],
      en: ["Prototypes", "Jigs and fixtures", "Spare parts", "Hobby and education"],
    },
  },
  {
    id: "resin",
    name: { sv: "SLA/resin – flytande plast som härdas med ljus", en: "SLA/resin – liquid plastic cured by light" },
    category: { sv: "Vat-fotopolymerisation (härdning i kar)", en: "Vat photopolymerization" },
    how: {
      sv: "Ljus från en laser eller en skärm härdar ett tunt lager flytande resin åt gången i ett kar.",
      en: "Light from a laser or a screen cures one thin layer of liquid resin at a time in a vat.",
    },
    strengths: {
      sv: ["Mycket fina detaljer", "Släta ytor"],
      en: ["Very fine detail", "Smooth surfaces"],
    },
    weaknesses: {
      sv: ["Flytande resin kräver handskar och ventilation", "Delarna måste tvättas och efterhärdas", "Stöd behövs, och många resiner är spröda"],
      en: ["Liquid resin needs gloves and ventilation", "Parts must be washed and post-cured", "Supports are needed, and many resins are brittle"],
    },
    uses: {
      sv: ["Tandmodeller och kirurgiska guider", "Smyckesprototyper", "Detaljerade modeller"],
      en: ["Dental models and surgical guides", "Jewellery prototypes", "Detailed models"],
    },
  },
  {
    id: "sls",
    name: { sv: "SLS – plastpulver som smälts med laser", en: "SLS – plastic powder fused by a laser" },
    category: { sv: "Pulverbäddsfusion (plast)", en: "Powder bed fusion (polymer)" },
    how: {
      sv: "En laser smälter samman tunna lager plastpulver, ofta nylon (PA12). Det osmälta pulvret runt delen håller upp den.",
      en: "A laser fuses thin layers of plastic powder, often nylon (PA12). The unfused powder around the part holds it up.",
    },
    strengths: {
      sv: ["Inga stödstrukturer behövs", "Starka funktionsdelar", "Inre kanaler och färdigmonterade gångjärn är möjliga"],
      en: ["No support structures needed", "Strong functional parts", "Internal channels and pre-assembled hinges are possible"],
    },
    weaknesses: {
      sv: ["Dyra maskiner", "Pulverhantering och rengöring", "Kornig yta"],
      en: ["Expensive machines", "Powder handling and cleaning", "Grainy surface"],
    },
    uses: {
      sv: ["Funktionsprototyper", "Småserier av slutdelar", "Kapslingar och kanaler"],
      en: ["Functional prototypes", "Small series of end-use parts", "Housings and ducts"],
    },
  },
  {
    id: "metal",
    name: { sv: "Metall L-PBF – metallpulver som smälts med laser", en: "Metal L-PBF – metal powder melted by a laser" },
    category: { sv: "Pulverbäddsfusion (metall)", en: "Powder bed fusion (metal)" },
    how: {
      sv: "En kraftig laser smälter tunna lager metallpulver. Delen sitter fast på en byggplatta med stöd som leder bort värme och håller emot spänningar.",
      en: "A powerful laser melts thin layers of metal powder. The part is anchored to a build plate with supports that carry away heat and resist stresses.",
    },
    strengths: {
      sv: ["Komplexa metalldelar med inre kanaler", "Många delar kan bli en", "Lätta, optimerade former"],
      en: ["Complex metal parts with internal channels", "Many parts can become one", "Light, optimised shapes"],
    },
    weaknesses: {
      sv: ["Mycket dyrt", "Restspänningar och formförändring", "Mycket efterbearbetning och noggrann kvalificering"],
      en: ["Very expensive", "Residual stress and distortion", "Heavy post-processing and careful qualification"],
    },
    uses: {
      sv: ["Flyg- och rymdkomponenter", "Raketmotordelar", "Komplexa metalldelar i små serier"],
      en: ["Aerospace and space components", "Rocket-engine parts", "Complex metal parts in small series"],
    },
  },
];

export const OTHER_CATEGORIES = [
  { sv: "Binder jetting – ett flytande bindemedel limmar ihop pulver", en: "Binder jetting – a liquid binder glues powder together" },
  { sv: "Riktad energideponering (DED) – material smälts samtidigt som det läggs på", en: "Directed energy deposition (DED) – material is melted as it is deposited" },
  { sv: "Materialjetting – droppar av material sprutas ut och härdas, ungefär som en bläckstråleskrivare", en: "Material jetting – droplets of material are jetted and cured, rather like an inkjet printer" },
  { sv: "Arklaminering – ark fogas samman och skärs till", en: "Sheet lamination – sheets are bonded together and cut to shape" },
];

// --- risks ------------------------------------------------------------------------------------

export const RISKS = [
  {
    id: "fumes",
    title: { sv: "Ångor och partiklar", en: "Fumes and particles" },
    text: {
      sv: [
        "NIOSH (den amerikanska myndigheten för arbetsmiljöforskning) har mätt utsläpp av partiklar och organiska ämnen från skrivare som använder PLA och ABS. De minsta partiklarna kan nå djupt ner i lungorna.",
        "Ställ skrivaren i ett ventilerat utrymme, gärna i en kapsling med utsug, och inte där någon sover. Det finns inga särskilda gränsvärden för just 3D-skrivarutsläpp.",
      ],
      en: [
        "NIOSH (the US institute for occupational safety research) has measured emissions of particles and organic chemicals from printers using PLA and ABS. The smallest particles can reach deep into the lungs.",
        "Put the printer in a ventilated space, ideally in an enclosure with extraction, and not where someone sleeps. There are no specific exposure limits for 3D-printer emissions.",
      ],
    },
  },
  {
    id: "resin",
    title: { sv: "Hantering av resin", en: "Resin handling" },
    text: {
      sv: [
        "Flytande resin kan göra huden överkänslig vid upprepad kontakt, så att allergi utvecklas. Använd nitrilhandskar för flytande resin och ohärdade delar, tvätta av hud med tvål och vatten och läs materialets säkerhetsdatablad om ventilation.",
      ],
      en: [
        "Liquid resin can sensitise the skin with repeated contact, so that an allergy develops. Use nitrile gloves for liquid resin and uncured parts, wash skin with soap and water and read the material's safety data sheet about ventilation.",
      ],
    },
  },
  {
    id: "industrial",
    title: { sv: "Industriella maskiner", en: "Industrial machines" },
    text: {
      sv: [
        "Pulverbäddsmaskiner använder fina pulver och kraftiga lasrar. De körs med särskild skyddsutrustning och rutiner för pulverhantering – inget för hemmabruk.",
      ],
      en: [
        "Powder-bed machines use fine powders and powerful lasers. They are run with special protective equipment and powder-handling routines – not something for home use.",
      ],
    },
  },
  {
    id: "quality",
    title: { sv: "Kvalitet och certifiering av AI-konstruerade delar", en: "Quality and certification of AI-designed parts" },
    text: {
      sv: [
        "En form som en optimerare eller AI föreslagit är inte bevisat säker. Delar för flyg, fordon eller medicin måste kvalificeras: materialprov, kontroll av restspänningar och defekter, provning och dokumentation. NASA har till exempel en egen specifikation för att kvalificera metallutskrift med laser.",
        "Ett AI-förslag är ett utkast. Någon med rätt kunskap måste kontrollera det mot verkliga laster, material och regler.",
      ],
      en: [
        "A shape proposed by an optimiser or an AI is not proven safe. Parts for aviation, vehicles or medicine must be qualified: material tests, checks for residual stress and defects, testing and documentation. NASA, for example, has its own specification for qualifying laser metal printing.",
        "An AI suggestion is a draft. Someone with the right knowledge has to check it against real loads, materials and rules.",
      ],
    },
  },
  {
    id: "ip",
    title: { sv: "Upphovsrätt och immaterialrätt", en: "Copyright and intellectual property" },
    text: {
      sv: [
        "3D-modeller kan skyddas av upphovsrätt, mönsterskydd eller patent. Modeller på delningssajter har ofta licenser, till exempel Creative Commons, som anger vad du får göra. Vem som äger AI-genererade modeller och vilken träningsdata som fått användas är öppna frågor som besvaras olika i olika länder.",
      ],
      en: [
        "3D models can be protected by copyright, design rights or patents. Models on sharing sites often carry licences, for example Creative Commons, that say what you may do. Who owns AI-generated models and what training data could be used are open questions answered differently in different countries.",
      ],
    },
  },
  {
    id: "misuse",
    title: { sv: "Missbruk", en: "Misuse" },
    text: {
      sv: [
        "Tekniken kan missbrukas, till exempel för att tillverka vapen. Europol har varnat för att 3D-utskrivna vapen är ett växande hot och att de är svåra att spåra. Sidan ger inga instruktioner eller filer, och i många länder är det olagligt att tillverka vapen utan tillstånd.",
      ],
      en: [
        "The technology can be misused, for example to make weapons. Europol has warned that 3D-printed weapons are a growing threat and that they are hard to trace. This page gives no instructions or files, and in many countries making weapons without a licence is illegal.",
      ],
    },
  },
  {
    id: "environment",
    title: { sv: "Miljöpåverkan", en: "Environmental impact" },
    text: {
      sv: [
        "Skrivare drar el, misslyckade utskrifter och stödmaterial blir avfall och de flesta material är plaster. Å andra sidan kan optimerade former använda mindre material, och en reservdel som skrivs ut lokalt kan rädda en hel produkt. Om nettoeffekten blir positiv beror på hur tekniken används.",
      ],
      en: [
        "Printers use electricity, failed prints and supports become waste and most materials are plastics. On the other hand, optimised shapes can use less material, and a spare part printed locally can save a whole product. Whether the net effect is positive depends on how the technology is used.",
      ],
    },
  },
  {
    id: "verify",
    title: { sv: "AI:s svar måste kontrolleras", en: "AI output must be verified" },
    text: {
      sv: [
        "AI-modeller kan låta säkra och ändå ha fel: påhittade mått, fel material, modeller med hål i ytan eller inställningar som inte fungerar på just din skrivare. Mät, provskriv och testa innan du litar på resultatet – särskilt för delar som bär last eller rör säkerhet.",
      ],
      en: [
        "AI models can sound confident and still be wrong: made-up dimensions, the wrong material, meshes with holes or settings that do not work on your particular printer. Measure, test-print and test before you trust the result – especially for parts that carry load or affect safety.",
      ],
    },
  },
];

// --- glossary ---------------------------------------------------------------------------------

export const GLOSSARY = [
  { term: { sv: "3MF", en: "3MF" }, def: { sv: "Ett öppet filformat för 3D-utskrift från 3MF Consortium. Kan till skillnad från STL lagra enheter, färger, material och flera objekt.", en: "An open file format for 3D printing from the 3MF Consortium. Unlike STL it can store units, colours, materials and several objects." } },
  { term: { sv: "Brim", en: "Brim" }, def: { sv: "Några extra strängar runt delens första lager som ger bättre fäste mot bädden.", en: "A few extra lines around the part's first layer that improve adhesion to the bed." } },
  { term: { sv: "Byggplatta (bädd)", en: "Build plate (bed)" }, def: { sv: "Ytan som delen byggs på.", en: "The surface the part is built on." } },
  { term: { sv: "Digital tvilling", en: "Digital twin" }, def: { sv: "En virtuell representation av en verklig sak, process eller ett system som utbyter data med sin fysiska motsvarighet. Det finns ingen enda allmänt accepterad definition (NIST).", en: "A virtual representation of a real thing, process or system that exchanges data with its physical counterpart. There is no single universally accepted definition (NIST)." } },
  { term: { sv: "Efterhärdning", en: "Post-curing" }, def: { sv: "Extra belysning med UV-ljus (och ofta värme) som gör resindelar färdighärdade.", en: "Extra exposure to UV light (often with heat) that fully cures resin parts." } },
  { term: { sv: "Extruder", en: "Extruder" }, def: { sv: "Mekanismen som matar fram filamentet till munstycket.", en: "The mechanism that feeds filament into the nozzle." } },
  { term: { sv: "Filament", en: "Filament" }, def: { sv: "Plasttråd på rulle, oftast 1,75 mm i diameter, som FDM-skrivare smälter.", en: "Plastic wire on a spool, most often 1.75 mm in diameter, that FDM printers melt." } },
  { term: { sv: "Fyllnad (infill)", en: "Infill" }, def: { sv: "Det glesa mönstret inuti en del. Mindre fyllnad sparar tid och material men ger svagare delar.", en: "The sparse pattern inside a part. Less infill saves time and material but gives weaker parts." } },
  { term: { sv: "G-kod", en: "G-code" }, def: { sv: "Instruktionsspråket som skrivaren följer, rad för rad. G1 flyttar till en punkt och kan samtidigt mata fram filament (E).", en: "The instruction language the printer follows, line by line. G1 moves to a point and can feed filament (E) at the same time." } },
  { term: { sv: "Generativ design", en: "Generative design" }, def: { sv: "Programvara som tar fram många konstruktionsförslag utifrån krav, laster och begränsningar.", en: "Software that produces many design options from requirements, loads and constraints." } },
  { term: { sv: "Lagerhöjd", en: "Layer height" }, def: { sv: "Hur tjockt varje lager är. Tunnare lager ger finare yta men längre utskriftstid.", en: "How thick each layer is. Thinner layers give a finer surface but take longer." } },
  { term: { sv: "Lagerförskjutning", en: "Layer shift" }, def: { sv: "Ett fel där lagren plötsligt hamnar förskjutna i sidled, till exempel om en motor tappar steg.", en: "A failure where layers suddenly end up offset sideways, for example when a motor skips steps." } },
  { term: { sv: "Manifold (vattentät)", en: "Manifold (watertight)" }, def: { sv: "En sluten yta utan hål eller lösa kanter – krävs för att en slicer säkert ska veta vad som är inuti.", en: "A closed surface without holes or loose edges – needed for a slicer to know reliably what is inside." } },
  { term: { sv: "Munstycke (hotend)", en: "Nozzle (hotend)" }, def: { sv: "Den uppvärmda delen som smälter plasten och formar strängen.", en: "The heated part that melts the plastic and shapes the bead." } },
  { term: { sv: "Överhäng", en: "Overhang" }, def: { sv: "En del av modellen som sticker ut över lagret under. En vanlig tumregel är att över cirka 45° från lodlinjen behövs stöd.", en: "A part of the model that sticks out over the layer below. A common rule of thumb is that beyond about 45° from vertical, supports are needed." } },
  { term: { sv: "PID-regulator", en: "PID controller" }, def: { sv: "En regulator som justerar utifrån felet nu (P), summan av tidigare fel (I) och hur snabbt felet ändras (D).", en: "A controller that adjusts based on the error now (P), the sum of past errors (I) and how fast the error changes (D)." } },
  { term: { sv: "Sintring", en: "Sintering" }, def: { sv: "Att foga samman pulverkorn med värme, som i SLS.", en: "Joining powder grains with heat, as in SLS." } },
  { term: { sv: "Slicer", en: "Slicer" }, def: { sv: "Programmet som skär modellen i lager och skapar verktygsbanan och G-koden.", en: "The program that cuts the model into layers and creates the toolpath and G-code." } },
  { term: { sv: "Sluten reglering", en: "Closed-loop control" }, def: { sv: "Styrning där en sensor mäter resultatet och regulatorn rättar avvikelser.", en: "Control where a sensor measures the result and the controller corrects deviations." } },
  { term: { sv: "Spaghetti", en: "Spaghetti" }, def: { sv: "Ett misslyckande där skrivaren fortsätter att spruta plast i luften, ofta efter att delen lossnat.", en: "A failure where the printer keeps extruding plastic into mid-air, often after the part has come loose." } },
  { term: { sv: "STL", en: "STL" }, def: { sv: "Ett vanligt filformat som bara lagrar ytan som trianglar – utan enheter, färg eller material.", en: "A common file format that stores only the surface as triangles – without units, colour or material." } },
  { term: { sv: "Stöd (support)", en: "Support" }, def: { sv: "Tillfälligt material som håller upp överhäng under utskriften och tas bort efteråt.", en: "Temporary material that holds up overhangs during printing and is removed afterwards." } },
  { term: { sv: "Topologioptimering", en: "Topology optimisation" }, def: { sv: "En metod som räknar ut var material behövs för att en del ska bli så styv som möjligt med en given materialmängd.", en: "A method that works out where material is needed to make a part as stiff as possible for a given amount of material." } },
  { term: { sv: "Underextrudering", en: "Under-extrusion" }, def: { sv: "För lite plast kommer ut, så lagren får luckor och blir svaga.", en: "Too little plastic comes out, so layers get gaps and become weak." } },
  { term: { sv: "Vridning (warping)", en: "Warping" }, def: { sv: "När plasten krymper vid avsvalning och hörnen lyfter från bädden.", en: "When plastic shrinks as it cools and the corners lift off the bed." } },
  { term: { sv: "Verktygsbana", en: "Toolpath" }, def: { sv: "Den väg munstycket (eller lasern) följer i varje lager.", en: "The path the nozzle (or laser) follows in each layer." } },
];

// --- sources ----------------------------------------------------------------------------------

export const SOURCES = [
  { id: "iso52900", group: "standards", label: "ISO/ASTM 52900:2021 – Additive manufacturing – General principles – Fundamentals and vocabulary (ISO)", url: "https://www.iso.org/standard/74514.html" },
  { id: "niosh-office", group: "standards", label: "NIOSH: Characterizing 3D printing emissions and controls in an office environment", url: "https://www.cdc.gov/niosh/bulletin/2018/3d-printing.html" },
  { id: "niosh-schools", group: "standards", label: "NIOSH: 3D printing in non-industrial spaces – emissions evaluations in 11 school settings", url: "https://stacks.cdc.gov/view/cdc/208674" },
  { id: "resin-safety", group: "standards", label: "Formlabs: resin safety FAQ (vendor guidance; always read the resin's safety data sheet)", url: "https://formlabs.com/blog/resin-safety-resin-terms-faq/" },
  { id: "europol", group: "standards", label: "Europol podcast episode on 3D-printed weapons (transcript)", url: "https://www.europol.europa.eu/cms/sites/default/files/documents/The_Europol_Podcast_E15_3D_Printed_Weapons.pdf" },
  { id: "nasa-lpbf", group: "standards", label: "NASA MSFC-SPEC-3717: specification for control and qualification of laser powder bed fusion metallurgical processes", url: "https://www.nasa.gov/sites/default/files/atoms/files/msfcspec3717baseline.pdf" },
  { id: "nist-dt", group: "formats", label: "NIST: Digital twins – definitions and state of the art", url: "https://www.nist.gov/digital-twins/definitions-and-state-art" },
  { id: "sigmund", group: "ai", label: "Sigmund (2001): A 99 line topology optimization code written in Matlab. Structural and Multidisciplinary Optimization 21, 120–127", url: "https://doi.org/10.1007/s001580050176" },
  { id: "topopt-dtu", group: "ai", label: "DTU TopOpt group: the 99-line code and its successors", url: "https://www.topopt.mek.dtu.dk/apps-and-software/a-99-line-topology-optimization-code-written-in-matlab" },
  { id: "caxton", group: "ai", label: "Brion & Pattinson (2022): Generalisable 3D printing error detection and correction via multi-head neural networks. Nature Communications", url: "https://doi.org/10.1038/s41467-022-31985-y" },
  { id: "bear", group: "ai", label: "Gongora et al. (2020): A Bayesian experimental autonomous researcher for mechanical design. Science Advances", url: "https://doi.org/10.1126/sciadv.aaz1708" },
  { id: "bu-bear", group: "ai", label: "Boston University (2020): When the robot becomes the researcher", url: "https://www.bu.edu/eng/2020/07/08/when-the-robot-becomes-the-researcher" },
  { id: "pointe", group: "ai", label: "Nichol et al. (2022): Point-E – a system for generating 3D point clouds from complex prompts (arXiv)", url: "https://arxiv.org/abs/2212.08751" },
  { id: "obico", group: "ai", label: "Obico (formerly The Spaghetti Detective): open-source print monitoring", url: "https://www.obico.io/" },
  { id: "nasa-iss", group: "applications", label: "NASA: 3D printer creates first object in space on the International Space Station (2014)", url: "https://www.nasa.gov/missions/station/open-for-business-3-d-printer-creates-first-object-in-space-on-international-space-station" },
  { id: "nasa-bio", group: "applications", label: "NASA: 3D bioprinting research on the space station", url: "https://www.nasa.gov/missions/station/iss-research/3d-bioprinting/" },
  { id: "nasa-injector", group: "applications", label: "NASA: hot-fire test of a 3D-printed rocket injector", url: "https://www.nasa.gov/news-release/nasa-tests-limits-of-3-d-printing-with-powerful-rocket-engine-check/" },
  { id: "nasm-engine", group: "applications", label: "Smithsonian National Air and Space Museum: a flown rocket engine with 3D-printed main components", url: "https://airandspace.si.edu/collection-objects/engine-rutherford-rocket-lab/nasm_A20220292000" },
  { id: "ge-nozzle", group: "applications", label: "GE Aerospace: additive fuel-nozzle tips (manufacturer-reported figures)", url: "https://www.ge.com/additive/blog/new-manufacturing-milestone-30000-additive-fuel-nozzles" },
  { id: "cmu-bio", group: "applications", label: "Carnegie Mellon University (2022): a path for clinical translation of 3D-bioprinted human tissues", url: "https://engineering.cmu.edu/news-events/news/2022/10/18-3d-bioprinted-tissues.html" },
  { id: "sockets", group: "applications", label: "State-of-the-art review (2025): requirements for load-bearing 3D-printed transtibial prosthetic sockets (PubMed Central)", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC12710985/" },
  { id: "aligners", group: "applications", label: "Review (2021): Direct 3D printing of clear orthodontic aligners – current state and future possibilities (PubMed)", url: "https://pubmed.ncbi.nlm.nih.gov/33916462/" },
  { id: "pew-medical", group: "applications", label: "Pew (2022): FDA's regulatory framework for 3D printing of medical devices needs more clarity", url: "https://www.pew.org/en/research-and-analysis/issue-briefs/2022/07/fdas-regulatory-framework-for-3d-printing-of-medical-devices-needs-more-clarity" },
  { id: "concrete", group: "applications", label: "Open-access review of 3D concrete printing: materials and challenges (PubMed Central)", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8304820" },
  { id: "reprap-gcode", group: "formats", label: "RepRap wiki: G-code", url: "https://reprap.org/wiki/G-code" },
  { id: "marlin-pid", group: "formats", label: "Marlin firmware: M303 – PID autotune", url: "https://marlinfw.org/docs/gcode/M303.html" },
  { id: "3mf", group: "formats", label: "3MF Consortium: frequently asked questions", url: "https://3mf.io/resources/faq/" },
  { id: "prusa-pla", group: "formats", label: "Prusa knowledge base: PLA (vendor print-temperature guidance)", url: "https://help.prusa3d.com/article/pla_2062" },
];
