// Bilingual content: body names, facts with their sources, explanations, the tour and
// the source list. Every { sv, en } pair must be complete (tested).

export const NAMES = {
  sun: { sv: "Solen", en: "Sun" },
  mercury: { sv: "Merkurius", en: "Mercury" },
  venus: { sv: "Venus", en: "Venus" },
  earth: { sv: "Jorden", en: "Earth" },
  moon: { sv: "Månen", en: "Moon" },
  mars: { sv: "Mars", en: "Mars" },
  phobos: { sv: "Phobos", en: "Phobos" },
  deimos: { sv: "Deimos", en: "Deimos" },
  ceres: { sv: "Ceres", en: "Ceres" },
  jupiter: { sv: "Jupiter", en: "Jupiter" },
  io: { sv: "Io", en: "Io" },
  europa: { sv: "Europa", en: "Europa" },
  ganymede: { sv: "Ganymedes", en: "Ganymede" },
  callisto: { sv: "Callisto", en: "Callisto" },
  saturn: { sv: "Saturnus", en: "Saturn" },
  titan: { sv: "Titan", en: "Titan" },
  uranus: { sv: "Uranus", en: "Uranus" },
  neptune: { sv: "Neptunus", en: "Neptune" },
  triton: { sv: "Triton", en: "Triton" },
  pluto: { sv: "Pluto", en: "Pluto" },
  charon: { sv: "Charon", en: "Charon" },
  halley: { sv: "Halleys komet (1P)", en: "Halley's Comet (1P)" },
  haleBopp: { sv: "Hale-Bopp (C/1995 O1)", en: "Hale-Bopp (C/1995 O1)" },
};

/** One fact per body, with the sources that support it. */
export const FACTS = {
  sun: { sv: "Solen står för 99,8 procent av hela solsystemets massa.", en: "The Sun holds 99.8% of the mass of the whole solar system.", sources: ["nasa-sun"] },
  mercury: { sv: "Merkurius är den minsta planeten – bara lite större än vår måne – och varvar runt solen på 88 dygn.", en: "Mercury is the smallest planet – only slightly larger than our Moon – and circles the Sun every 88 days.", sources: ["nasa-mercury"] },
  venus: { sv: "Venus är den hetaste planeten, omkring 464 °C, eftersom den tjocka atmosfären fångar värmen i en skenande växthuseffekt. Den roterar dessutom baklänges, och ett varv runt axeln (243 jorddygn) tar längre tid än ett varv runt solen (225 dygn).", en: "Venus is the hottest planet, around 464 °C, because its thick atmosphere traps heat in a runaway greenhouse effect. It also spins backwards, and one turn on its axis (243 Earth days) takes longer than one trip around the Sun (225 days).", sources: ["nasa-venus", "fs-venus"] },
  earth: { sv: "Jorden är solsystemets tätaste planet: i genomsnitt cirka 5 500 kg per kubikmeter.", en: "Earth is the densest planet in the solar system: about 5,500 kg per cubic metre on average.", sources: ["fs-table"] },
  moon: { sv: "Månen glider bort från jorden med ungefär 3,8 centimeter per år.", en: "The Moon is drifting away from Earth by about 3.8 centimetres a year.", sources: ["fs-moon"] },
  mars: { sv: "På Mars finns Olympus Mons, den största kända vulkanen i solsystemet.", en: "Mars has Olympus Mons, the largest known volcano in the solar system.", sources: ["nasa-olympus", "nasa-mars"] },
  phobos: { sv: "Phobos närmar sig Mars med ungefär 1,8 meter per sekel. Om cirka 50 miljoner år kraschar den in i Mars eller slits sönder till en ring.", en: "Phobos is creeping towards Mars by about 1.8 metres per century. In about 50 million years it will crash into Mars or be torn apart into a ring.", sources: ["nasa-phobos"] },
  deimos: { sv: "Deimos mäter bara ungefär 16 × 12 × 10 kilometer.", en: "Deimos measures only about 16 × 12 × 10 kilometres.", sources: ["fs-mars"] },
  ceres: { sv: "Ceres är den enda dvärgplaneten i det inre solsystemet, och ett dygn där varar bara cirka nio timmar.", en: "Ceres is the only dwarf planet in the inner solar system, and a day there lasts only about nine hours.", sources: ["nasa-moons", "nasa-ceres"] },
  jupiter: { sv: "Den stora röda fläcken är en storm som är större än jorden och har observerats i mer än 300 år.", en: "The Great Red Spot is a storm bigger than Earth that has been observed for more than 300 years.", sources: ["nasa-jupiter"] },
  io: { sv: "Io är den mest vulkaniskt aktiva världen i solsystemet, med hundratals vulkaner.", en: "Io is the most volcanically active world in the solar system, with hundreds of volcanoes.", sources: ["nasa-io"] },
  europa: { sv: "Forskarna tror att ett salt hav döljer sig under Europas isskal – med ungefär dubbelt så mycket vatten som alla jordens hav.", en: "Scientists think a salty ocean lies beneath Europa's icy shell – holding about twice as much water as all of Earth's oceans.", sources: ["nasa-jupiter-moons"] },
  ganymede: { sv: "Ganymedes är solsystemets största måne – större än planeten Merkurius.", en: "Ganymede is the largest moon in the solar system – larger than the planet Mercury.", sources: ["fs-jovian-sats", "fs-table"] },
  callisto: { sv: "Callistos yta är den mest kraterbeströdda i hela solsystemet.", en: "Callisto's surface is the most heavily cratered in the solar system.", sources: ["nasa-callisto"] },
  saturn: { sv: "Saturnus medeldensitet, 687 kg per kubikmeter, är lägre än vattnets.", en: "Saturn's mean density, 687 kg per cubic metre, is lower than that of water.", sources: ["fs-table"] },
  titan: { sv: "Titan har stora sjöar av flytande metan på ytan.", en: "Titan has large lakes of liquid methane on its surface.", sources: ["nasa-moons-10"] },
  uranus: { sv: "Uranus ligger på sidan: axeln lutar 97,8 grader, och planeten roterar baklänges.", en: "Uranus lies on its side: its axis is tilted by 97.8 degrees, and it rotates backwards.", sources: ["fs-uranus"] },
  neptune: { sv: "Neptunus är solsystemets blåsigaste värld, med vindar på mer än 2 000 km/h.", en: "Neptune is the windiest world in the solar system, with winds of more than 2,000 km/h.", sources: ["nasa-neptune"] },
  triton: { sv: "Triton går baklänges runt Neptunus – åt motsatt håll mot planetens rotation.", en: "Triton orbits Neptune backwards – opposite to the planet's rotation.", sources: ["fs-neptune-sats"] },
  pluto: { sv: "Plutos ljusa ”hjärta” heter Tombaugh Regio efter upptäckaren Clyde Tombaugh. En del av det är en enorm glaciär av kväveis.", en: "Pluto's bright 'heart' is called Tombaugh Regio after its discoverer, Clyde Tombaugh. Part of it is a huge glacier of nitrogen ice.", sources: ["nasa-pluto-heart"] },
  charon: { sv: "Charon är ungefär hälften så bred som Pluto, och de två visar alltid samma sida mot varandra.", en: "Charon is about half as wide as Pluto, and the two always show the same face to each other.", sources: ["fs-pluto"] },
  halley: { sv: "Halleys komet kommer tillbaka ungefär vart 76:e år. Senaste perihelium var den 9 februari 1986, och nästa är den 28 juli 2061.", en: "Halley's Comet returns about every 76 years. Its last perihelion was on 9 February 1986, and the next is on 28 July 2061.", sources: ["nasa-halley", "jpl-halley-1986", "nasa-halley-history"] },
  haleBopp: { sv: "Hale-Bopp, den stora kometen 1997, passerade perihelium den 1 april 1997. Enligt NASA tar ett varv runt solen omkring 2 500 år.", en: "Hale-Bopp, the great comet of 1997, passed perihelion on 1 April 1997. According to NASA one orbit around the Sun takes about 2,500 years.", sources: ["nasa-hale-bopp"] },
};

/** Longer explanatory texts (arrays of paragraphs). */
export const TEXT = {
  lead: {
    sv: [
      "Här ser du solsystemet med planeterna där de faktiskt befinner sig – för i dag eller för vilket datum som helst mellan år 1800 och 2050. Positionerna räknas fram med JPL:s banelement och Keplers ekvation. Välj en himlakropp för fakta från NASA.",
    ],
    en: [
      "This is the solar system with the planets where they really are – today, or on any date between 1800 and 2050. The positions are computed from JPL's orbital elements and Kepler's equation. Choose a body to read facts from NASA.",
    ],
  },
  scaleVisible: {
    sv: [
      "Synlig skala: avstånden från solen är hoptryckta logaritmiskt och himlakropparna är kraftigt förstorade, så att allt syns samtidigt. Riktningarna stämmer, men storlekar och avstånd gör det inte. Månarna ligger också närmare sina planeter än i verkligheten.",
    ],
    en: [
      "Visible scale: distances from the Sun are compressed logarithmically and the bodies are greatly enlarged, so everything fits on screen at once. Directions are right, but sizes and distances are not. Moons are also drawn closer to their planets than they really are.",
    ],
  },
  scaleTrue: {
    sv: [
      "Verklig skala: storlekar och avstånd är äkta (1 AE = 10 enheter i scenen). Nu blir planeterna osynligt små prickar – därför markeras de med ringar när ”Hitta planeterna” är påslaget. Partiklarna i asteroid- och Kuiperbältet ritas ändå mycket större än verkliga asteroider.",
    ],
    en: [
      "True scale: sizes and distances are real (1 au = 10 scene units). The planets become invisibly small dots – which is why they are circled when “Find the planets” is on. The particles of the asteroid and Kuiper belts are still drawn far larger than real asteroids.",
    ],
  },
  lagrange: {
    sv: [
      "I lagrangepunkterna tar solens och jordens dragningskraft ut varandra så att en liten kropp kan följa med jorden runt solen. L1 och L2 ligger ungefär 1,5 miljoner kilometer från jorden, mot respektive bort från solen. L4 och L5 ligger i jordens bana, 60 grader före och efter jorden. L1, L2 och L3 är instabila; L4 och L5 är stabila.",
      "Rymdteleskopet James Webb kretsar runt L2, cirka 1,5 miljoner kilometer från jorden. Teleskopets läge här är ungefärligt och illustrativt.",
    ],
    en: [
      "At the Lagrange points the gravity of the Sun and the Earth balances so that a small body can travel around the Sun together with the Earth. L1 and L2 lie about 1.5 million kilometres from Earth, towards and away from the Sun. L4 and L5 lie on Earth's orbit, 60 degrees ahead of and behind the Earth. L1, L2 and L3 are unstable; L4 and L5 are stable.",
      "The James Webb Space Telescope orbits around L2, about 1.5 million kilometres from Earth. Its position here is approximate and illustrative.",
    ],
  },
  method: {
    sv: [
      "Planeternas och Plutos positioner räknas med JPL:s tabell ”Approximate Positions of the Planets” (Keplerelement och deras förändring per sekel, giltiga 1800–2050): elementen för datumet ger medelanomalin, Keplers ekvation löses numeriskt och resultatet roteras till ekliptikan för J2000. Felen ligger på bågsekunder till några bågminuter. Jorden ritas i jord–månsystemets tyngdpunkt.",
      "Ceres och kometerna följer oskulerande element från JPL Horizons (JPL:s databas för småkroppar) som tvåkropparsbanor, så läget blir ungefärligt långt från elementens epok. Månarnas banor är förenklade till cirklar med rätt radie och omloppstid. Axellutningar och rotationsperioder kommer från NASA:s faktablad; polriktningarna ger rätt lutning relativt banan.",
      "Antalet kända månar ändras när nya bekräftas; siffrorna gäller enligt NASA:s faktablad den 18 mars 2025.",
    ],
    en: [
      "The positions of the planets and Pluto use JPL's “Approximate Positions of the Planets” table (Keplerian elements and their rates per century, valid 1800–2050): the elements for the date give the mean anomaly, Kepler's equation is solved numerically and the result is rotated into the J2000 ecliptic. Errors are arcseconds to a few arcminutes. The Earth is drawn at the Earth–Moon barycentre.",
      "Ceres and the comets follow osculating elements from JPL Horizons (JPL's small-body database) as two-body orbits, so positions are approximate far from the elements' epoch. The moons' orbits are simplified to circles with the right radius and period. Axial tilts and rotation periods come from NASA's fact sheets; the pole directions reproduce the tilt relative to each orbit.",
      "The number of known moons changes as new ones are confirmed; the counts are as given by NASA's fact sheet on 18 March 2025.",
    ],
  },
};

/** Stops of the guided tour, in order. */
export const TOUR = ["sun", "mercury", "venus", "earth", "moon", "mars", "ceres", "jupiter", "io", "europa", "saturn", "titan", "uranus", "neptune", "triton", "pluto", "halley"];

export const SOURCES = [
  { id: "jpl-approx", group: "orbits", label: "JPL Solar System Dynamics: Approximate Positions of the Planets (E. M. Standish)", url: "https://ssd.jpl.nasa.gov/planets/approx_pos.html" },
  { id: "horizons", group: "orbits", label: "JPL Horizons: osculating elements and state vectors (Ceres, Halley, Hale-Bopp)", url: "https://ssd.jpl.nasa.gov/horizons/" },
  { id: "nasa-lagrange", group: "orbits", label: "NASA Science: What are Lagrange points?", url: "https://science.nasa.gov/solar-system/resources/faq/what-are-lagrange-points/" },
  { id: "nasa-webb-orbit", group: "orbits", label: "NASA Science: Webb's orbit", url: "https://science.nasa.gov/mission/webb/orbit/" },
  { id: "nasa-kuiper", group: "orbits", label: "NASA Science: Kuiper belt facts", url: "https://science.nasa.gov/solar-system/kuiper-belt/facts/" },
  { id: "fs-table", group: "facts", label: "NASA NSSDCA: Planetary Fact Sheet – Metric (updated 18 March 2025)", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/" },
  { id: "fs-notes", group: "facts", label: "NASA NSSDCA: Notes on the Planetary Fact Sheets", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/planetfact_notes.html" },
  { id: "fs-sun", group: "facts", label: "NASA NSSDCA: Sun Fact Sheet", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html" },
  { id: "fs-mercury", group: "facts", label: "NASA NSSDCA: Mercury Fact Sheet", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/mercuryfact.html" },
  { id: "fs-venus", group: "facts", label: "NASA NSSDCA: Venus Fact Sheet", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/venusfact.html" },
  { id: "fs-earth", group: "facts", label: "NASA NSSDCA: Earth Fact Sheet", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html" },
  { id: "fs-moon", group: "facts", label: "NASA NSSDCA: Moon Fact Sheet", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html" },
  { id: "fs-mars", group: "facts", label: "NASA NSSDCA: Mars Fact Sheet (with Phobos and Deimos)", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/marsfact.html" },
  { id: "fs-jupiter", group: "facts", label: "NASA NSSDCA: Jupiter Fact Sheet", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/jupiterfact.html" },
  { id: "fs-jovian-sats", group: "facts", label: "NASA NSSDCA: Jovian Satellite Fact Sheet", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/joviansatfact.html" },
  { id: "fs-saturn", group: "facts", label: "NASA NSSDCA: Saturn Fact Sheet", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/saturnfact.html" },
  { id: "fs-saturn-rings", group: "facts", label: "NASA NSSDCA: Saturnian Rings Fact Sheet", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/satringfact.html" },
  { id: "fs-saturn-sats", group: "facts", label: "NASA NSSDCA: Saturnian Satellite Fact Sheet", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/saturniansatfact.html" },
  { id: "fs-uranus", group: "facts", label: "NASA NSSDCA: Uranus Fact Sheet", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/uranusfact.html" },
  { id: "fs-neptune", group: "facts", label: "NASA NSSDCA: Neptune Fact Sheet", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/neptunefact.html" },
  { id: "fs-neptune-sats", group: "facts", label: "NASA NSSDCA: Neptunian Satellite Fact Sheet", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/neptuniansatfact.html" },
  { id: "fs-pluto", group: "facts", label: "NASA NSSDCA: Pluto Fact Sheet (with Charon)", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/plutofact.html" },
  { id: "fs-asteroids", group: "facts", label: "NASA NSSDCA: Asteroid Fact Sheet (Ceres)", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/asteroidfact.html" },
  { id: "nasa-sun", group: "facts", label: "NASA Science: Sun facts", url: "https://science.nasa.gov/sun/facts/" },
  { id: "nasa-mercury", group: "facts", label: "NASA Science: About the planets", url: "https://science.nasa.gov/solar-system/planets/" },
  { id: "nasa-mercury-facts", group: "facts", label: "NASA Science: Mercury facts (core radius about 2,074 km)", url: "https://science.nasa.gov/mercury/facts/" },
  { id: "nasa-earth-facts", group: "facts", label: "NASA Science: Facts about Earth (layers)", url: "https://science.nasa.gov/earth/facts/" },
  { id: "nasa-insight", group: "facts", label: "NASA: InSight reveals the deep interior of Mars (core radius 1,830 km)", url: "https://www.nasa.gov/centers-and-facilities/jpl/nasas-insight-reveals-the-deep-interior-of-mars/" },
  { id: "nasa-venus", group: "facts", label: "NASA Science: Venus", url: "https://science.nasa.gov/venus/" },
  { id: "nasa-mars", group: "facts", label: "NASA Science: Mars facts", url: "https://science.nasa.gov/mars/facts/" },
  { id: "nasa-olympus", group: "facts", label: "NASA Science Photojournal: Olympus Mons", url: "https://science.nasa.gov/photojournal/olympus-mons/" },
  { id: "nasa-phobos", group: "facts", label: "NASA Science: Phobos", url: "https://science.nasa.gov/mars/moons/phobos/" },
  { id: "nasa-ceres", group: "facts", label: "NASA Science: Ceres facts", url: "https://science.nasa.gov/dwarf-planets/ceres/facts/" },
  { id: "nasa-moons", group: "facts", label: "NASA Science: Moons – facts", url: "https://science.nasa.gov/solar-system/moons/facts/" },
  { id: "jpl-ceres-temp", group: "facts", label: "NASA JPL: New clues to Ceres' bright spots and origins (surface temperatures)", url: "https://www.jpl.nasa.gov/news/new-clues-to-ceres-bright-spots-and-origins/" },
  { id: "nasa-jupiter", group: "facts", label: "NASA Science: Jupiter facts", url: "https://science.nasa.gov/jupiter/jupiter-facts/" },
  { id: "nasa-jupiter-moons", group: "facts", label: "NASA Science: Jupiter's moons", url: "https://science.nasa.gov/jupiter/jupiter-moons/" },
  { id: "nasa-io", group: "facts", label: "NASA Science: Io facts", url: "https://science.nasa.gov/jupiter/jupiter-moons/io/facts/" },
  { id: "nasa-callisto", group: "facts", label: "NASA Science: Callisto facts", url: "https://science.nasa.gov/jupiter/jupiter-moons/callisto/facts/" },
  { id: "nasa-moons-10", group: "facts", label: "NASA Science: 10 things – our solar system's most marvelous moons", url: "https://science.nasa.gov/solar-system/moons/10-things-about-our-solar-systems-most-marvelous-moons/" },
  { id: "nasa-neptune", group: "facts", label: "NASA Science: Neptune facts", url: "https://science.nasa.gov/neptune/neptune-facts/" },
  { id: "nasa-pluto-heart", group: "facts", label: "NASA Science: Gravity Assist – Pluto with Alan Stern", url: "https://science.nasa.gov/solar-system/gravity-assist-pluto-with-alan-stern/" },
  { id: "nasa-halley", group: "facts", label: "NASA Science: 1P/Halley", url: "https://science.nasa.gov/solar-system/comets/1p-halley/" },
  { id: "nasa-halley-history", group: "facts", label: "NASA History: Halley's Comet and the Battle of Hastings (next perihelion 28 July 2061)", url: "https://www.nasa.gov/history/955-years-ago-halleys-comet-and-the-battle-of-hastings/" },
  { id: "jpl-halley-1986", group: "facts", label: "NASA JPL: Return of Halley's Comet (perihelion 9 February 1986)", url: "https://www.jpl.nasa.gov/news/return-of-halleys-comet/" },
  { id: "nasa-hale-bopp", group: "facts", label: "NASA Science: C/1995 O1 (Hale-Bopp)", url: "https://science.nasa.gov/solar-system/comets/c-1995-o1-hale-bopp/" },
  { id: "nasa-new-horizons", group: "other", label: "NASA: New Horizons reaches a rare space milestone (launch speed 58,500 km/h)", url: "https://www.nasa.gov/solar-system/nasas-new-horizons-reaches-a-rare-space-milestone/" },
  { id: "naoj-2026", group: "other", label: "National Astronomical Observatory of Japan: Celestial phenomena 2026", url: "https://eco.mtk.nao.ac.jp/cgi-bin/koyomi/cande/phenomena_en.cgi?year=2026" },
  { id: "mars-oppositions", group: "other", label: "Sky at Night Magazine: Mars opposition (16 January 2025, 19 February 2027)", url: "https://www.skyatnightmagazine.com/advice/skills/mars-opposition" },
  { id: "usno-gmst", group: "other", label: "US Naval Observatory: Approximate sidereal time", url: "https://aa.usno.navy.mil/faq/GAST" },
  { id: "iau-precession", group: "other", label: "IAU 2006 Resolution B1 (P03 precession, 5028.796″ per century)", url: "https://iauarchive.eso.org/static/resolutions/IAU2006_Resol1.pdf" },
];

/** Sources listed under each part of the page. */
export const SECTION_SOURCES = {
  sim: ["jpl-approx", "horizons", "fs-table", "nasa-kuiper"],
  travel: ["nasa-new-horizons"],
  age: ["fs-table", "fs-notes"],
  mission: ["fs-sun", "jpl-approx"],
  events: ["naoj-2026", "mars-oppositions", "jpl-approx"],
  lagrange: ["nasa-lagrange", "nasa-webb-orbit"],
  earth: ["usno-gmst", "iau-precession", "fs-earth"],
};
