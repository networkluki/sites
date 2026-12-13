// Combinations explorer: pick two or three fields and get a scenario. Every pair has a written
// scenario; selected trios have their own, other trios are composed from their three pairs.
// Examples marked `illustrative` are made up to explain the idea; `speculative` scenarios are
// not real today. Only verified facts appear as non-illustrative examples.

export const ITEMS = [
  { id: "ai", label: { sv: "AI", en: "AI" } },
  { id: "print", label: { sv: "3D-utskrift", en: "3D printing" } },
  { id: "robot", label: { sv: "Robotik", en: "Robotics" } },
  { id: "sensors", label: { sv: "Sensorer/IoT", en: "Sensors/IoT" } },
  { id: "materials", label: { sv: "Nya material", en: "New materials" } },
  { id: "twin", label: { sv: "Digitala tvillingar", en: "Digital twins" } },
  { id: "bio", label: { sv: "Biologi/bioprinting", en: "Biology/bioprinting" } },
  { id: "space", label: { sv: "Rymden", en: "Space" } },
];
export const ITEM_IDS = ITEMS.map((i) => i.id);
export const MATURITY_ORDER = ["research", "early", "established"];
export const MAX_PICK = 3;

const S = (sv, en) => ({ sv, en });

/** Written scenarios keyed by the sorted ids joined with "+". */
export const SCENARIOS = {
  "ai+print": {
    title: S("AI-stödd 3D-utskrift", "AI-assisted 3D printing"),
    possible: S("Program som föreslår lättare former, väljer inställningar och bevakar utskriften med kamera, så att färre utskrifter misslyckas och delarna kräver mindre material.", "Software that suggests lighter shapes, picks settings and watches the print through a camera, so fewer prints fail and parts use less material."),
    example: S("Kamerabaserad felupptäckt finns för hobbyskrivare, till exempel öppen källkod-projektet Obico (tidigare The Spaghetti Detective).", "Camera-based failure detection is available for hobby printers, for example the open-source project Obico (formerly The Spaghetti Detective)."),
    illustrative: false,
    maturity: "early",
    risks: S("AI-förslag kan se rimliga ut och ändå vara fel; kameraövervakning kan ge falsklarm eller missa fel.", "AI suggestions can look plausible and still be wrong; camera monitoring can raise false alarms or miss faults."),
  },
  "ai+robot": {
    title: S("Robotar som lär sig", "Robots that learn"),
    possible: S("Robotar som med maskininlärning ser och greppar olika föremål, till exempel för att plocka ut färdiga utskrifter och sortera dem.", "Robots that use machine learning to see and grasp varied objects, for example to take finished prints out of a printer and sort them."),
    example: S("En utskriftsfarm där en robotarm tar ut färdiga delar och startar nästa jobb, och en kameramodell avgör hur varje del ska greppas.", "A print farm where a robot arm removes finished parts and starts the next job, with a camera model deciding how to grip each part."),
    illustrative: true,
    maturity: "early",
    risks: S("Rörliga maskiner nära människor kräver skyddssystem; inlärt beteende kan fallera i lägen som det inte tränats på.", "Moving machines near people need safety systems; learned behaviour can fail in situations it was not trained for."),
  },
  "ai+sensors": {
    title: S("Förutsägande underhåll", "Predictive maintenance"),
    possible: S("Sensorer för temperatur, vibration och ström på skrivarna matar en modell som varnar innan en fläkt, ett värmeelement eller ett munstycke går sönder.", "Temperature, vibration and current sensors on printers feed a model that warns before a fan, heater or nozzle fails."),
    example: S("Skrivaren varnar för att munstycket värms upp långsammare än förra veckan – ett tecken på att något håller på att slitas ut.", "The printer warns that its nozzle heats up more slowly than last week – a sign that something is wearing out."),
    illustrative: true,
    maturity: "early",
    risks: S("Sensordata kan vara brusiga eller missvisande, för många varningar gör att de ignoreras, och uppkopplade maskiner väcker frågor om säkerhet och integritet.", "Sensor data can be noisy or misleading, too many warnings get ignored, and connected machines raise security and privacy questions."),
  },
  "ai+materials": {
    title: S("AI letar nya material", "AI searches for new materials"),
    possible: S("Maskininlärning föreslår lovande materialrecept – blandningar, tillsatser, legeringar – så att färre laboratorieförsök behövs.", "Machine learning suggests promising material recipes – blends, additives, alloys – so that fewer lab experiments are needed."),
    example: S("En modell gallrar fram en handfull blandningar värda att prova bland hundratals möjliga.", "A model narrows hundreds of possible blends down to a handful worth trying."),
    illustrative: true,
    maturity: "research",
    risks: S("Förutsägelser utanför känd data är osäkra; varje lovande material måste ändå tillverkas och provas.", "Predictions outside known data are uncertain; every promising material still has to be made and tested."),
  },
  "ai+twin": {
    title: S("En tvilling som förutser problem", "A twin that predicts problems"),
    possible: S("En digital tvilling – en virtuell modell som hålls i takt med den verkliga skrivaren eller delen – låter AI förutse problem som formförändring innan utskriften och jämföra resultatet med planen.", "A digital twin – a virtual model kept in step with the real printer or part – lets AI predict problems such as distortion before printing and compare the result with the plan."),
    example: S("Man simulerar hur en metalldel slår sig när den svalnar och förvränger konstruktionen i förväg så att den blir rak.", "You simulate how a metal part warps as it cools and pre-distort the design so it comes out straight."),
    illustrative: true,
    maturity: "early",
    risks: S("En tvilling är aldrig bättre än sin modell och sina data; blind tillit kan dölja verkliga fel.", "A twin is never better than its model and data; blind trust can hide real defects."),
  },
  "ai+bio": {
    title: S("AI inom bioprinting", "AI in bioprinting"),
    possible: S("Modeller hjälper till att välja utskriftsinställningar och strukturer så att de utskrivna cellerna överlever och växer.", "Models help choose printing settings and structures so that the printed cells survive and grow."),
    example: S("En modell föreslår tryck och hastighet för ett nytt cellbläck utifrån tidigare försök.", "A model suggests pressure and speed for a new cell-laden ink based on earlier experiments."),
    illustrative: true,
    maturity: "research",
    risks: S("Biologiska resultat varierar mycket; medicinsk användning kräver långa studier och godkännanden.", "Biological results vary a lot; medical use needs long trials and approval."),
  },
  "ai+space": {
    title: S("Självständig tillverkning långt bort", "Self-reliant manufacturing far away"),
    possible: S("Långt från jorden gör radiofördröjningen fjärrstyrning långsam, så skrivare och robotar skulle behöva planera och kontrollera sitt eget arbete.", "Far from Earth, radio delays make remote control slow, so printers and robots would need to plan and check their own work."),
    example: S("En månbas som skriver ut reservdelar vid behov, där AI kontrollerar varje del innan den används.", "A Moon base that prints spare parts on demand, with AI checking each part before it is used."),
    illustrative: true,
    speculative: true,
    maturity: "research",
    risks: S("Det är svårt att reparera eller kontrollera något långt borta, och fel kan bli kritiska för besättningens säkerhet.", "It is hard to repair or verify anything far away, and failures can be critical for crew safety."),
  },
  "print+robot": {
    title: S("Robotarmar som skriver ut", "Robot arms that print"),
    possible: S("Ett skrivhuvud på en robotarm är inte begränsat till en lådformad byggvolym: stora delar, utskrift på böjda ytor eller från flera håll.", "A print head on a robot arm is not limited to a box-shaped build volume: large parts, printing on curved surfaces or from several directions."),
    example: S("Robotarmar och portalskrivare används för att skriva ut betongväggar i byggskala; översikter beskriver det som ett område med många öppna utmaningar.", "Robot arms and gantries are used to print concrete walls at construction scale; reviews describe it as a field with many open challenges."),
    illustrative: false,
    maturity: "early",
    risks: S("Stora konstruktioner kräver bygglov och provning, och robotceller behöver skydd.", "Large structures need permits and testing, and robot cells need safety guarding."),
  },
  "print+sensors": {
    title: S("Skrivare som känner efter", "Printers that sense"),
    possible: S("Sensorer gör skrivare pålitligare: givare mäter bädden för första lagret, filamentsensorer pausar när rullen tar slut, och temperaturgivare håller munstycket på rätt temperatur.", "Sensors make printers more reliable: probes measure the bed for the first layer, filament sensors pause when the spool runs out, and temperature sensors keep the nozzle at the right temperature."),
    example: S("Skrivarfirmware som Marlin reglerar munstyckets temperatur med en PID-regulator och kan kalibrera den automatiskt.", "Printer firmware such as Marlin controls the nozzle temperature with a PID controller and can tune it automatically."),
    illustrative: false,
    maturity: "established",
    risks: S("Sensorer kan gå sönder eller vara felkalibrerade, och en skrivare som litar på en trasig sensor kan förstöra utskriften eller överhettas.", "Sensors can fail or be miscalibrated, and a printer that trusts a broken sensor can ruin a print or overheat."),
  },
  "materials+print": {
    title: S("Nya material att skriva ut", "New materials to print"),
    possible: S("Nya råmaterial vidgar vad som går att skriva ut: fiberförstärkta och flexibla filament, värmetåliga plaster, metallegeringar och keramer.", "New feedstocks widen what can be printed: fibre-reinforced and flexible filaments, heat-resistant plastics, metal alloys and ceramics."),
    example: S("Flexibla och fiberfyllda filament säljs för skrivbordsskrivare, och metallpulver används i industriella pulverbäddsmaskiner.", "Flexible and fibre-filled filaments are sold for desktop printers, and metal powders are used in industrial powder-bed machines."),
    illustrative: false,
    maturity: "established",
    risks: S("Varje material behöver egna inställningar och säkerhetsdata, och vissa ger mer ångor eller partiklar.", "Each material needs its own settings and safety data, and some give off more fumes or particles."),
  },
  "print+twin": {
    title: S("Ett digitalt födelsebevis per del", "A digital birth certificate for every part"),
    possible: S("Data från varje lager – temperaturer, kamerabilder, lasereffekt – ger varje del en digital historik som kan jämföras med planen och sparas för spårbarhet.", "Data from every layer – temperatures, camera images, laser power – gives each part a digital record that can be compared with the plan and kept for traceability."),
    example: S("En leverantör sparar lagerbilder av varje metalldel som stöd för kvalitetskontrollen.", "A supplier keeps layer images of every metal part to support quality control."),
    illustrative: true,
    maturity: "early",
    risks: S("Enorma datamängder; historiken hjälper bara om någon granskar den, och den måste lagras säkert.", "Huge amounts of data; the record only helps if someone checks it, and it must be stored securely."),
  },
  "bio+print": {
    title: S("Bioprinting", "Bioprinting"),
    possible: S("Utskrift med ”cellbläck” som innehåller levande celler, för att bygga vävnadsliknande strukturer för forskning.", "Printing with cell-laden “bioinks” to build tissue-like structures for research."),
    example: S("Vävnadsmodeller skrivs ut i forskningslabb, men utskrivna organ för transplantation finns inte; forskare beskriver stora hinder kvar.", "Tissue models are printed in research labs, but printed organs for transplantation do not exist; researchers describe major hurdles ahead."),
    illustrative: false,
    maturity: "research",
    risks: S("Etiska frågor och säkerhetsfrågor; överdrivna förväntningar kan ge patienter falska förhoppningar.", "Ethical and safety questions; hype can give patients false hope."),
  },
  "print+space": {
    title: S("Utskrift i rymden", "Printing in space"),
    possible: S("Verktyg och reservdelar tillverkas ombord i stället för att varje tänkbar del skickas upp från jorden.", "Tools and spare parts are made on board instead of launching every possible part from Earth."),
    example: S("I november 2014 skrev en 3D-skrivare byggd för NASA ut sitt första föremål på den internationella rymdstationen.", "In November 2014 a 3D printer built for NASA printed its first object on the International Space Station."),
    illustrative: false,
    maturity: "research",
    risks: S("Tyngdlöshet, ångor i en sluten kabin och begränsad el gör utskrift svårare än på jorden; delarna måste ändå kontrolleras.", "Weightlessness, fumes in a closed cabin and limited power make printing harder than on Earth; the parts must still be checked."),
  },
  "robot+sensors": {
    title: S("Robotar som kontrollerar", "Robots that inspect"),
    possible: S("Robotar med kameror och mätprober mäter utskrivna delar automatiskt och sorterar bort dem som inte stämmer med ritningen.", "Robots with cameras and probes measure printed parts automatically and sort out those that do not match the drawing."),
    example: S("En robot lägger varje utskrift i en skanner och jämför den med CAD-modellen.", "A robot places every print in a scanner and compares it with the CAD model."),
    illustrative: true,
    maturity: "early",
    risks: S("Mätsystemet måste självt vara kalibrerat; automatisk kassering kan slänga bra delar eller släppa igenom dåliga.", "The measuring system must itself be calibrated; automatic rejection can scrap good parts or pass bad ones."),
  },
  "materials+robot": {
    title: S("Robotlabb för material", "Robot labs for materials"),
    possible: S("Robotar blandar, bearbetar och provar materialprover dygnet runt, så att många fler varianter kan provas.", "Robots mix, process and test material samples around the clock, so many more variants can be tried."),
    example: S("Ett labb där en robot väger upp, blandar och skriver ut provstavar och lägger dem i en dragprovare.", "A lab where a robot weighs, mixes and prints test bars and puts them in a tensile tester."),
    illustrative: true,
    maturity: "early",
    risks: S("Dyr utrustning, och kemikaliehantering kräver fortfarande strikta säkerhetsrutiner.", "Expensive equipment, and chemical handling still needs strict safety routines."),
  },
  "robot+twin": {
    title: S("Prova robotcellen virtuellt", "Try the robot cell virtually"),
    possible: S("Genom att först simulera en robotcell i en virtuell modell hittar man kollisioner och kan förbereda programmen utan att stoppa produktionen.", "Simulating a robot cell in a virtual model first catches collisions and lets programs be prepared without stopping production."),
    example: S("Utskriftsfarmens robotrörelser repeteras i en simulering innan roboten rör riktiga skrivare.", "The print farm's robot moves are rehearsed in a simulation before the robot touches real printers."),
    illustrative: true,
    maturity: "early",
    risks: S("Skillnader mellan simulering och verklighet kan ändå leda till krockar.", "Differences between simulation and reality can still lead to crashes."),
  },
  "bio+robot": {
    title: S("Automatiserad biologi", "Automated biology"),
    possible: S("Labbrobotar sköter pipettering och cellodling, så att försök med utskriven vävnad kan upprepas mer likformigt.", "Lab robots handle pipetting and cell culture, so experiments with printed tissue can be repeated more consistently."),
    example: S("En robot matar och fotograferar utskrivna vävnadsprover med några timmars mellanrum.", "A robot feeds and photographs printed tissue samples every few hours."),
    illustrative: true,
    maturity: "research",
    risks: S("Kontaminering och biosäkerhet; en maskin kan upprepa samma misstag många gånger.", "Contamination and biosafety; a machine can repeat the same mistake many times."),
  },
  "robot+space": {
    title: S("Robotar som bygger i rymden", "Robots that build in space"),
    possible: S("Robotar som monterar eller skriver ut konstruktioner i omloppsbana eller på andra himlakroppar, så att astronauter slipper riskabla arbeten utanför.", "Robots that assemble or print structures in orbit or on other worlds, so astronauts avoid risky work outside."),
    example: S("Robotar skriver ut en landningsplats eller ett skydd av lokal jord innan besättningen kommer.", "Robots print a landing pad or a shelter from local soil before the crew arrives."),
    illustrative: true,
    speculative: true,
    maturity: "research",
    risks: S("Mycket svårt att prova på jorden, och ett fel kan vara omöjligt att åtgärda.", "Very hard to test on Earth, and one failure can be impossible to fix."),
  },
  "materials+sensors": {
    title: S("Material som känner", "Materials that sense"),
    possible: S("Material med inbyggd avkänning, till exempel ledande banor, så att en del själv kan rapportera töjning, temperatur eller skador.", "Materials with built-in sensing, for example conductive tracks, so a part can report strain, temperature or damage itself."),
    example: S("Ett utskrivet fäste med en ledande bana vars resistans ändras när fästet böjs.", "A printed bracket with a conductive track whose resistance changes when it bends."),
    illustrative: true,
    maturity: "research",
    risks: S("Hållbarhet och kalibrering av inbyggda sensorer är öppna frågor.", "The durability and calibration of embedded sensors are open questions."),
  },
  "sensors+twin": {
    title: S("Den klassiska digitala tvillingen", "The classic digital twin"),
    possible: S("Sensordata i realtid håller en virtuell kopia av en maskin eller del uppdaterad, så att dess skick kan följas och förutsägas.", "Live sensor data keeps a virtual copy of a machine or part up to date, so its condition can be followed and predicted."),
    example: S("NIST beskriver digitala tvillingar som virtuella representationer som utbyter data med sin fysiska motsvarighet och används för att observera, diagnostisera, förutsäga och optimera tillverkningssystem.", "NIST describes digital twins as virtual representations that exchange data with their physical counterpart and are used to observe, diagnose, predict and optimise manufacturing systems."),
    illustrative: false,
    maturity: "early",
    risks: S("Uppkopplade maskiner ger fler vägar för cyberangrepp, och det finns ingen enhetlig definition av ”digital tvilling”.", "Connected machines open more paths for cyber attacks, and there is no single agreed definition of “digital twin”."),
  },
  "bio+sensors": {
    title: S("Sensorer i odlingen", "Sensors in the culture"),
    possible: S("Sensorer i bioreaktorer följer syre, temperatur och surhet runt utskriven vävnad så att forskarna ser om cellerna trivs.", "Sensors in bioreactors track oxygen, temperature and acidity around printed tissue so researchers can see whether the cells thrive."),
    example: S("Ett utskrivet vävnadsprov vars tillväxt följs med sensorer och kamera.", "A printed tissue sample whose growth is followed with sensors and a camera."),
    illustrative: true,
    maturity: "research",
    risks: S("Mätningar kan störa cellerna, och resultat från labbmodeller gäller inte automatiskt för människor.", "Measurements can disturb the cells, and results from lab models do not automatically apply to people."),
  },
  "sensors+space": {
    title: S("Fjärrövervakad utskrift", "Remotely monitored printing"),
    possible: S("Sensorer och kameror låter team på marken följa och styra maskiner i omloppsbana.", "Sensors and cameras let teams on the ground follow and control machines in orbit."),
    example: S("Enligt NASA styrdes det mesta av utskrifterna med rymdstationens första 3D-skrivare från marken.", "According to NASA, most of the printing with the space station's first 3D printer was commanded from the ground."),
    illustrative: false,
    maturity: "early",
    risks: S("Fördröjningar och avbrott; sensorfel måste hanteras automatiskt.", "Delays and dropouts; sensor failures must be handled automatically."),
  },
  "materials+twin": {
    title: S("Virtuella materialprov", "Virtual material tests"),
    possible: S("Simuleringar av hur ett nytt material beter sig vid utskrift och användning minskar antalet fysiska prov.", "Simulating how a new material behaves during printing and use reduces the number of physical tests."),
    example: S("Man simulerar hur en ny legering svalnar lager för lager för att förutse sprickor.", "You simulate how a new alloy cools layer by layer to predict cracks."),
    illustrative: true,
    maturity: "research",
    risks: S("Simuleringar missar effekter som inte modellerats; fysiska prov krävs ändå för certifiering.", "Simulations miss effects that were not modelled; physical tests are still needed for certification."),
  },
  "bio+materials": {
    title: S("Cellbläck", "Bioinks"),
    possible: S("Gelartade ”bioinks” som bär celler och måste vara mjuka nog att skriva ut men fasta nog att behålla formen.", "Gel-like bioinks that carry cells and must be soft enough to print yet firm enough to keep their shape."),
    example: S("Utveckling av cellbläck är ett aktivt forskningsområde.", "Developing bioinks is an active field of research."),
    illustrative: false,
    maturity: "research",
    risks: S("Materialvalet påverkar om cellerna överlever, och beteendet i kroppen på lång sikt är till stor del okänt.", "The choice of material affects whether cells survive, and long-term behaviour in the body is largely unknown."),
  },
  "materials+space": {
    title: S("Bygga med det som finns på plats", "Building with what is there"),
    possible: S("Att använda lokalt material – som mån- eller marsjord, eller återvunnen plast på en station – i stället för att frakta allt från jorden.", "Using local material – such as lunar or Martian soil, or recycled plastic on a station – instead of shipping everything from Earth."),
    example: S("Strålskydd eller byggblock som skrivs ut av månstoft.", "Radiation shielding or building blocks printed from Moon dust."),
    illustrative: true,
    speculative: true,
    maturity: "research",
    risks: S("Lokala material varierar och är dåligt kända, och damm kan skada utrustning och hälsa.", "Local materials vary and are poorly understood, and dust can damage equipment and health."),
  },
  "bio+twin": {
    title: S("Virtuella organ", "Virtual organs"),
    possible: S("Patientspecifika datormodeller av organ eller vävnader skulle kunna hjälpa till att planera behandlingar och konstruera implantat.", "Patient-specific computer models of organs or tissues could help plan treatments and design implants."),
    example: S("Man simulerar först hur ett utskrivet implantat passar och belastar en viss patients ben.", "You first simulate how a printed implant would fit and load a particular patient's bone."),
    illustrative: true,
    speculative: true,
    maturity: "research",
    risks: S("Medicinska beslut kräver validerade modeller, och hälsodata måste skyddas.", "Medical decisions need validated models, and health data must be protected."),
  },
  "space+twin": {
    title: S("Rymdfarkostens tvilling", "The spacecraft's twin"),
    possible: S("En virtuell kopia av en farkost eller station, matad med telemetri, hjälper ingenjörer att förutse slitage och prova lösningar innan de skickas upp.", "A virtual copy of a spacecraft or station, fed with telemetry, helps engineers predict wear and test fixes before sending them."),
    example: S("Man kontrollerar i simulering att en utskriven reservdel passar och håller innan den monteras.", "You check in simulation that a printed spare part fits and is strong enough before it is installed."),
    illustrative: true,
    maturity: "early",
    risks: S("Modellfel kan ge falsk trygghet, och data från rymden är begränsade.", "Model errors can give false confidence, and data from space is limited."),
  },
  "bio+space": {
    title: S("Biologi i rymden", "Biology in space"),
    possible: S("Att studera vävnadstillväxt och bioprinting i tyngdlöshet, där mjuk vävnad inte sjunker ihop av sin egen vikt.", "Studying tissue growth and bioprinting in weightlessness, where soft tissue does not slump under its own weight."),
    example: S("En bioskrivare skickades till den internationella rymdstationen 2019 för forskning om att skriva ut vävnad i tyngdlöshet.", "A bioprinter was sent to the International Space Station in 2019 for research on printing tissue in weightlessness."),
    illustrative: false,
    maturity: "research",
    risks: S("Små, dyra försök som är svåra att upprepa; organ för transplantation är fortfarande ett långsiktigt mål.", "Small, expensive experiments that are hard to repeat; organs for transplantation remain a long-term goal."),
  },
  // --- trios -------------------------------------------------------------------------------
  "ai+print+robot": {
    title: S("Ett automatiserat uppfinningslabb", "An automated invention lab"),
    possible: S("Robotar sköter skrivare och provningsmaskiner dygnet runt medan AI bestämmer vad som ska provas härnäst och upptäcker misslyckade utskrifter.", "Robots run printers and test machines around the clock while AI decides what to try next and spots failed prints."),
    example: S("Forskare vid Boston University kopplade ihop fem 3D-skrivare, en robotarm, en våg och en provningsmaskin med bayesiansk optimering för att leta efter sega strukturer (Science Advances, 2020).", "Researchers at Boston University combined five 3D printers, a robot arm, a scale and a testing machine with Bayesian optimisation to search for tough structures (Science Advances, 2020)."),
    illustrative: false,
    maturity: "research",
    risks: S("Obevakade maskiner är en brand- och säkerhetsrisk, och ett systematiskt fel kan förstöra många delar innan någon märker det.", "Unattended machines are a fire and safety risk, and a systematic error can ruin many parts before anyone notices."),
  },
  "ai+print+sensors": {
    title: S("Utskrift med sluten reglering", "Closed-loop printing"),
    possible: S("Kameror och sensorer mäter varje lager medan det skrivs ut, och en modell justerar flöde, hastighet eller temperatur direkt.", "Cameras and sensors measure each layer while it prints, and a model adjusts flow, speed or temperature on the fly."),
    example: S("2022 beskrev forskare vid University of Cambridge ett system (CAXTON) där webbkameror och ett neuralt nätverk upptäcker och rättar extruderingsfel under utskriften.", "In 2022 researchers at the University of Cambridge described a system (CAXTON) in which webcams and a neural network detect and correct extrusion errors during printing."),
    illustrative: false,
    maturity: "research",
    risks: S("Rättningar gjorda av en modell är svåra att granska, och en felaktig rättning kan skapa nya defekter.", "Corrections made by a model are hard to audit, and a wrong correction can create new defects."),
  },
  "ai+materials+print": {
    title: S("Utskrivbara material på beställning", "Printable materials by design"),
    possible: S("Modeller föreslår nya recept på filament eller pulver och inställningarna som hör till; provutskrifter matas tillbaka till modellen.", "Models suggest new filament or powder recipes and the settings that go with them; test prints feed back into the model."),
    example: S("En modell gallrar hundratals tänkbara blandningar ner till några få som är värda att skriva ut.", "A model narrows hundreds of possible blends down to a few worth printing."),
    illustrative: true,
    maturity: "research",
    risks: S("Data om nya material är knappa, så förutsägelser kan bli för självsäkra; säkerhetsdata för nya material kommer i efterhand.", "Data on new materials is scarce, so predictions can be overconfident; safety data for new materials comes later."),
  },
  "ai+print+twin": {
    title: S("Rätt redan första gången", "Right the first time"),
    possible: S("En simulerad tvilling av bygget förutser formförändring och restspänningar, och AI justerar konstruktionen eller stöden innan den riktiga utskriften.", "A simulated twin of the build predicts distortion and residual stress, and AI adjusts the design or supports before the real print."),
    example: S("En metalldel som brukar slå sig förvrängs i förväg i modellen så att den blir rak efter utskrift och avsvalning.", "A metal part that tends to warp is pre-distorted in the model so it comes out straight after printing and cooling."),
    illustrative: true,
    maturity: "early",
    risks: S("Modellfel kan ge falsk trygghet; delarna måste fortfarande kontrolleras.", "Model errors can give false confidence; the parts must still be inspected."),
  },
  "ai+bio+print": {
    title: S("Smartare bioprinting", "Smarter bioprinting"),
    possible: S("AI väljer utskriftsinställningar och analyserar bilder av vävnaden så att fler försök lyckas.", "AI chooses printing settings and analyses images of the tissue so that more experiments succeed."),
    example: S("En bildmodell räknar levande celler i varje utskrivet prov och föreslår ändringar till nästa omgång.", "An image model counts living cells in each printed sample and suggests changes for the next round."),
    illustrative: true,
    maturity: "research",
    risks: S("Små datamängder och stor biologisk variation; ingen genväg förbi kliniska prövningar.", "Small datasets and large biological variation; no shortcut past clinical trials."),
  },
  "ai+print+space": {
    title: S("En självförsörjande verkstad i rymden", "A self-reliant workshop in space"),
    possible: S("En utpost som konstruerar, skriver ut och kontrollerar sina egna reservdelar utan att vänta på hjälp från jorden.", "An outpost that designs, prints and checks its own spare parts without waiting for help from Earth."),
    example: S("En AI föreslår en reservdel när en sensor larmar, skriver ut den och kontrollerar den med kamera innan besättningen monterar den.", "An AI proposes a spare part when a sensor raises an alarm, prints it and checks it with a camera before the crew installs it."),
    illustrative: true,
    speculative: true,
    maturity: "research",
    risks: S("Fel långt borta kan vara livsfarliga, och det går inte att prova allt i förväg.", "Failures far away can be life-threatening, and not everything can be tested in advance."),
  },
  "print+robot+space": {
    title: S("Robotar som skriver ut skydd", "Robots that print shelters"),
    possible: S("Robotar som skriver ut stora konstruktioner av lokalt material innan människor kommer fram.", "Robots that print large structures from local material before people arrive."),
    example: S("Ett skydd mot strålning och mikrometeoriter som skrivs ut av månens jord.", "A shelter against radiation and micrometeorites printed from lunar soil."),
    illustrative: true,
    speculative: true,
    maturity: "research",
    risks: S("Okända materialegenskaper, damm och extrema temperaturer; svårt att verifiera hållfastheten.", "Unknown material properties, dust and extreme temperatures; hard to verify strength."),
  },
  "print+sensors+twin": {
    title: S("Kvalitetsprotokoll för varje del", "A quality record for every part"),
    possible: S("Sensorer loggar varje lager och jämför mot tvillingen, så att avvikelser hittas medan delen byggs och historiken följer med delen.", "Sensors log every layer and compare it with the twin, so deviations are found while the part is being built and the record travels with the part."),
    example: S("Avvikande lager flaggas i loggen så att just den delen röntgas extra noga.", "Unusual layers are flagged in the log so that this particular part gets an extra-careful X-ray inspection."),
    illustrative: true,
    maturity: "early",
    risks: S("Data utan granskning ger falsk trygghet; loggar måste skyddas mot manipulation.", "Data without review gives false confidence; logs must be protected against tampering."),
  },
  "materials+print+space": {
    title: S("Återvinn och skriv ut i omloppsbana", "Recycle and print in orbit"),
    possible: S("Gammal plast och förpackningar mals ner till nytt filament ombord, så att färre råvaror behöver skjutas upp.", "Old plastic and packaging are ground into new filament on board, so fewer raw materials need to be launched."),
    example: S("Ett slutet kretslopp på en station där trasiga verktyg blir nya.", "A closed loop on a station where broken tools become new ones."),
    illustrative: true,
    speculative: true,
    maturity: "research",
    risks: S("Återvunnen plast blir sämre för varje varv, och ångor i en sluten kabin är ett problem.", "Recycled plastic degrades with every cycle, and fumes in a closed cabin are a problem."),
  },
  "bio+materials+print": {
    title: S("Cellbläck och byggnadsställningar", "Bioinks and scaffolds"),
    possible: S("Nya cellbläck och ställningsmaterial gör det möjligt att skriva ut mer komplexa vävnadsmodeller för forskning.", "New bioinks and scaffold materials make it possible to print more complex tissue models for research."),
    example: S("Utskrivna vävnadsmodeller används i forskning, men transplanterbara organ är fortfarande ett långsiktigt mål.", "Printed tissue models are used in research, but transplantable organs remain a long-term goal."),
    illustrative: false,
    maturity: "research",
    risks: S("Biokompatibilitet och långtidsbeteende är dåligt kända; överdrivna förväntningar.", "Biocompatibility and long-term behaviour are poorly known; hype."),
  },
  "ai+materials+robot": {
    title: S("Självkörande materiallabb", "Self-driving materials lab"),
    possible: S("AI föreslår recept, robotar blandar och provar dem, och resultaten styr nästa försök – utan att någon väljer för hand.", "AI proposes recipes, robots mix and test them, and the results steer the next experiment – without anyone choosing by hand."),
    example: S("Samma loop som i labbdemot ovan, men med kemiska recept i stället för en designparameter.", "The same loop as in the lab demo above, but with chemical recipes instead of a design parameter."),
    illustrative: true,
    maturity: "research",
    risks: S("Kemikaliesäkerhet, dyr utrustning och risk att optimera mot fel mått.", "Chemical safety, expensive equipment and the risk of optimising the wrong measure."),
  },
  "ai+sensors+twin": {
    title: S("En fabrik som förutser sina problem", "A factory that predicts its problems"),
    possible: S("Sensorer håller tvillingen uppdaterad, och AI hittar mönster som förebådar fel innan de inträffar.", "Sensors keep the twin up to date, and AI finds patterns that announce failures before they happen."),
    example: S("Tvillingen ser att en skrivares motorström ökar långsamt och föreslår service innan en utskrift misslyckas.", "The twin notices that a printer's motor current is slowly rising and suggests maintenance before a print fails."),
    illustrative: true,
    maturity: "early",
    risks: S("Falsklarm och missade fel; uppkoppling ger cybersäkerhetsrisker.", "False alarms and missed faults; connectivity brings cybersecurity risks."),
  },
  "ai+robot+sensors": {
    title: S("Robotar med ögon och omdöme", "Robots with eyes and judgement"),
    possible: S("Robotar som ser, känner och anpassar sig: de hittar delen, känner hur hårt de greppar och upptäcker när något gått snett.", "Robots that see, feel and adapt: they find the part, sense how hard they grip and notice when something has gone wrong."),
    example: S("En robot plockar utskrifter av olika former från bädden och känner efter om en del sitter fast innan den drar.", "A robot picks prints of different shapes off the bed and feels whether a part is stuck before it pulls."),
    illustrative: true,
    maturity: "early",
    risks: S("Säkerhet nära människor; inlärda beteenden kan misslyckas i nya situationer.", "Safety near people; learned behaviour can fail in new situations."),
  },
};

/** Canonical key for a selection: valid ids, de-duplicated, sorted. */
export function keyFor(ids) {
  return [...new Set((ids ?? []).filter((id) => ITEM_IDS.includes(id)))].sort().join("+");
}

/** Least mature level among several. */
export function leastMature(levels) {
  return levels.reduce((a, b) => (MATURITY_ORDER.indexOf(b) < MATURITY_ORDER.indexOf(a) ? b : a), "established");
}

/**
 * Scenario for a selection. Returns { kind: "none" | "written" | "composed", ... }.
 * Written trios win; other trios are composed from their three pair scenarios.
 */
export function scenarioFor(ids) {
  const key = keyFor(ids);
  const picked = key ? key.split("+") : [];
  if (picked.length < 2 || picked.length > MAX_PICK) return { kind: "none", ids: picked };
  if (SCENARIOS[key]) return { kind: "written", ids: picked, key, ...SCENARIOS[key] };
  const pairs = [];
  for (let i = 0; i < picked.length; i += 1) {
    for (let j = i + 1; j < picked.length; j += 1) {
      const pk = keyFor([picked[i], picked[j]]);
      pairs.push({ key: pk, ...SCENARIOS[pk] });
    }
  }
  return {
    kind: "composed",
    ids: picked,
    key,
    pairs,
    maturity: leastMature(pairs.map((p) => p.maturity)),
    speculative: pairs.some((p) => p.speculative),
  };
}

/** Explorer ids for a field name in the prompt library's section 17, if any. */
export const PROMPT_FIELD_IDS = { AI: "ai", "3D Printing": "print", Robotics: "robot", Sensors: "sensors" };

export function idsForFields(fields) {
  return keyFor(
    String(fields)
      .split("+")
      .map((f) => PROMPT_FIELD_IDS[f.trim()])
      .filter(Boolean),
  )
    .split("+")
    .filter(Boolean);
}
