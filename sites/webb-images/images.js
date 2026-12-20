// The images: 32 James Webb Space Telescope images from the ESA/Webb archive (esawebb.org), licensed
// CC BY 4.0. Id, release date, instruments, distance, ESA title and credit line were copied from each
// image's own page; titles, captions and descriptions in both languages are our own plain-language
// summaries of the release text. Files were downloaded once at "screen" size and re-encoded to WebP
// (thumb: [width, height, bytes], large: [width, height, bytes]). Pure data.

export const UPDATED = "2026-12-20";
export const TYPES = Object.freeze(["galaxy", "nebula", "solar", "stellar", "deepfield", "exoplanet"]);
export const INSTRUMENTS = Object.freeze(["NIRCam", "MIRI", "NIRSpec", "NIRISS"]);
// Distance units: light-years, or billions of light-years ("Gly").
export const DIST_UNITS = Object.freeze(["ly", "Gly"]);
export const LICENCE = Object.freeze({ name: "Creative Commons Attribution 4.0 International (CC BY 4.0)", url: "https://creativecommons.org/licenses/by/4.0/" });

export const pageUrl = (id) => `https://esawebb.org/images/${id}/`;
export const thumbFile = (id) => `img/${id}-t.webp`;
export const largeFile = (id) => `img/${id}-l.webp`;

const deepFreeze = (o) => {
  for (const v of Object.values(o)) if (v && typeof v === "object") deepFreeze(v);
  return Object.freeze(o);
};
const img = (x) => deepFreeze({ ...x, url: pageUrl(x.id) });

export const IMAGES = Object.freeze([
  img({
    id: "weic2209a", date: "2022-07-12", type: "deepfield", instruments: ["NIRCam"], dist: null,
    esaTitle: "Webb’s First Deep Field (NIRCam Image)",
    credit: "NASA, ESA, CSA, and STScI",
    thumb: [480, 490, 25716], large: [1280, 1306, 101228],
    en: { title: "Webb's First Deep Field", caption: "Thousands of galaxies behind the galaxy cluster SMACS 0723.", text: "Webb's first deep field shows the galaxy cluster SMACS 0723 and thousands of galaxies far behind it. The mass of the cluster bends and magnifies the light from the distant galaxies, a natural lens. Some background galaxies appear as orange arcs, stretched or even mirrored." },
    sv: { title: "Webbs första djupfält", caption: "Tusentals galaxer bakom galaxhopen SMACS 0723.", text: "Webbs första djupfält visar galaxhopen SMACS 0723 och tusentals galaxer långt bakom den. Hopens massa böjer och förstorar ljuset från de avlägsna galaxerna, som en naturlig lins. Några bakgrundsgalaxer syns som orange bågar, utdragna eller till och med speglade." },
  }),
  img({
    id: "weic2205a", date: "2022-07-12", type: "nebula", instruments: ["NIRCam"], dist: [7600, "ly"],
    esaTitle: "NIRCam Image of the “Cosmic Cliffs” in Carina",
    credit: "NASA, ESA, CSA, and STScI",
    thumb: [480, 278, 29416], large: [1280, 741, 175558],
    en: { title: "The Cosmic Cliffs in Carina", caption: "The edge of the star-forming region NGC 3324, like mountains at night.", text: "What looks like a mountain range is the edge of a huge cavity in the star-forming region NGC 3324 in the Carina Nebula. Ultraviolet light and winds from very hot young stars above the picture are slowly eating the wall away. In infrared light Webb sees hundreds of young stars that were hidden by dust." },
    sv: { title: "De kosmiska klipporna i Carina", caption: "Kanten av stjärnbildningsområdet NGC 3324, som berg i månsken.", text: "Det som liknar en bergskedja är kanten av ett jättelikt hålrum i stjärnbildningsområdet NGC 3324 i Carinanebulosan. Ultraviolett ljus och vindar från mycket heta unga stjärnor ovanför bilden nöter långsamt bort väggen. I infrarött ljus ser Webb hundratals unga stjärnor som var dolda av stoft." },
  }),
  img({
    id: "weic2208a", date: "2022-07-12", type: "galaxy", instruments: ["NIRCam", "MIRI"], dist: null,
    esaTitle: "Stephan’s Quintet (NIRCam + MIRI Imaging)",
    credit: "NASA, ESA, CSA, and STScI",
    thumb: [480, 460, 23940], large: [1280, 1227, 125844],
    en: { title: "Stephan's Quintet", caption: "A group of five galaxies, with shock waves from a collision.", text: "This mosaic of five galaxies was Webb's largest image when it was released, with more than 150 million pixels made from almost 1,000 image files. Gravity pulls long tails of gas, dust and stars out of the galaxies. MIRI shows shock waves where the galaxy NGC 7318B smashes through the group." },
    sv: { title: "Stephans kvintett", caption: "En grupp av fem galaxer, med chockvågor från en kollision.", text: "Mosaiken av fem galaxer var Webbs största bild när den släpptes, med över 150 miljoner pixlar från nästan 1 000 bildfiler. Gravitationen drar ut långa svansar av gas, stoft och stjärnor ur galaxerna. MIRI visar chockvågor där galaxen NGC 7318B rusar genom gruppen." },
  }),
  img({
    id: "weic2207a", date: "2022-07-12", type: "stellar", instruments: ["NIRCam", "MIRI"], dist: null,
    esaTitle: "Southern Ring Nebula (NIRCam and MIRI Images Side by Side)",
    credit: "NASA, ESA, CSA, STScI, and the Webb ERO Production Team",
    thumb: [480, 223, 9928], large: [1280, 594, 48228],
    en: { title: "Southern Ring Nebula", caption: "The same dying star seen in near- and mid-infrared, side by side.", text: "Two views of the Southern Ring Nebula: near-infrared on the left and mid-infrared on the right. The shells of gas were thrown off by a star like the Sun that has become a white dwarf. In the MIRI view the white dwarf looks bigger and redder because it is wrapped in dust." },
    sv: { title: "Södra ringnebulosan", caption: "Samma döende stjärna i nära och mellaninfrarött, sida vid sida.", text: "Två vyer av Södra ringnebulosan: nära infrarött till vänster och mellaninfrarött till höger. Gasskalen kastades ut av en stjärna som liknar solen och som har blivit en vit dvärg. I MIRI-bilden ser den vita dvärgen större och rödare ut eftersom den är insvept i stoft." },
  }),
  img({
    id: "weic2211a", date: "2022-08-02", type: "galaxy", instruments: ["NIRCam", "MIRI"], dist: null,
    esaTitle: "Cartwheel Galaxy (NIRCam and MIRI Composite Image)",
    credit: "NASA, ESA, CSA, STScI",
    thumb: [480, 442, 21314], large: [1280, 1178, 127872],
    en: { title: "Cartwheel Galaxy", caption: "A galaxy with two rings after a high-speed collision.", text: "The Cartwheel Galaxy took its shape in a high-speed collision about 400 million years ago. It has a bright inner ring and a colourful outer ring that spread outwards like ripples. Red streaks between the rings, the spokes of the wheel, are traces of the spiral galaxy it once was." },
    sv: { title: "Vagnshjulsgalaxen", caption: "En galax med två ringar efter en kollision i hög fart.", text: "Vagnshjulsgalaxen fick sin form vid en kollision i hög fart för omkring 400 miljoner år sedan. Den har en ljus inre ring och en färgstark yttre ring som breder ut sig som vågor på vatten. Röda strimmor mellan ringarna, hjulets ekrar, är spår av spiralgalaxen den en gång var." },
  }),
  img({
    id: "weic2212a", date: "2022-09-06", type: "nebula", instruments: ["NIRCam"], dist: null,
    esaTitle: "Tarantula Nebula (NIRCam Image)",
    credit: "NASA, ESA, CSA, and STScI",
    thumb: [480, 278, 24390], large: [1280, 740, 149510],
    en: { title: "Tarantula Nebula", caption: "Tens of thousands of young stars in a 340-light-year mosaic.", text: "This mosaic stretches 340 light-years across the star-forming Tarantula Nebula. Webb found tens of thousands of young stars that had been hidden by dust. Massive young stars shine pale blue, while stars still buried in dust look red." },
    sv: { title: "Tarantelnebulosan", caption: "Tiotusentals unga stjärnor i en mosaik som är 340 ljusår bred.", text: "Mosaiken sträcker sig 340 ljusår över stjärnbildningsområdet Tarantelnebulosan. Webb hittade tiotusentals unga stjärnor som varit dolda av stoft. Tunga unga stjärnor lyser ljusblått, medan stjärnor som fortfarande ligger inbäddade i stoft ser röda ut." },
  }),
  img({
    id: "weic2214a", date: "2022-09-21", type: "solar", instruments: ["NIRCam"], dist: null,
    esaTitle: "Neptune Close-Up (NIRCam Image)",
    credit: "NASA, ESA, CSA, and STScI",
    thumb: [480, 480, 9312], large: [1280, 1280, 79466],
    en: { title: "Neptune and its rings", caption: "Neptune's rings in sharp focus for the first time in over 30 years.", text: "Webb took this picture of Neptune on 12 July 2022. It shows the planet's thin rings more clearly than any view for more than three decades. Bright patches in the south are high clouds of methane ice." },
    sv: { title: "Neptunus och dess ringar", caption: "Neptunus ringar skarpt för första gången på över 30 år.", text: "Webb tog bilden av Neptunus den 12 juli 2022. Den visar planetens tunna ringar tydligare än någon bild på mer än tre decennier. Ljusa fläckar i söder är höga moln av metanis." },
  }),
  img({
    id: "weic2216a", date: "2022-10-19", type: "nebula", instruments: ["NIRCam"], dist: [6500, "ly"],
    esaTitle: "Webb Takes a Stunning, Star-Filled Portrait of the Pillars of Creation (Cropped)",
    credit: "NASA, ESA, CSA, STScI; J. DePasquale, A. Koekemoer, A. Pagan (STScI).",
    thumb: [480, 480, 52892], large: [1280, 1280, 341276],
    en: { title: "Pillars of Creation", caption: "Towers of gas and dust where new stars are forming.", text: "The Pillars of Creation are towers of gas and dust in which young stars are forming. In this near-infrared view the pillars look semi-transparent. The bright red dots, some with eight spikes, are newly forming stars called protostars." },
    sv: { title: "Skapelsens pelare", caption: "Torn av gas och stoft där nya stjärnor bildas.", text: "Skapelsens pelare är torn av gas och stoft där unga stjärnor bildas. I nära infrarött ser pelarna halvgenomskinliga ut. De klarröda prickarna, en del med åtta spikar, är stjärnor under bildning, så kallade protostjärnor." },
  }),
  img({
    id: "weic2219a", date: "2022-11-16", type: "stellar", instruments: ["NIRCam"], dist: [460, "ly"],
    esaTitle: "Protostar L1527",
    credit: "NASA, ESA, CSA, and STScI, J. DePasquale (STScI)",
    thumb: [480, 490, 11762], large: [1280, 1306, 52332],
    en: { title: "Protostar L1527", caption: "A newborn star hidden in a cloud shaped like an hourglass.", text: "A very young star, L1527, is still growing inside a cloud of gas and dust. Material blown out by the star has cleared cavities above and below it, and their edges glow orange and blue in infrared light. The star itself is hidden in the dark band in the middle." },
    sv: { title: "Protostjärnan L1527", caption: "En nyfödd stjärna gömd i ett moln format som ett timglas.", text: "En mycket ung stjärna, L1527, växer fortfarande inne i ett moln av gas och stoft. Material som stjärnan blåser ut har röjt hålrum ovanför och under den, och deras kanter lyser orange och blått i infrarött ljus. Själva stjärnan döljs i det mörka bandet i mitten." },
  }),
  img({
    id: "weic2301a", date: "2023-01-11", type: "nebula", instruments: ["NIRCam"], dist: [210000, "ly"],
    esaTitle: "Webb Inspects NGC 346 (NIRCam Image)",
    credit: "NASA, ESA, CSA, STScI, A. Pagan (STScI)",
    thumb: [441, 640, 54110], large: [1102, 1600, 322432],
    en: { title: "Star cluster NGC 346", caption: "A busy star-forming region in the Small Magellanic Cloud.", text: "NGC 346 is one of the most active star-forming regions in the galaxies near us. It lies in the Small Magellanic Cloud, a dwarf galaxy close to the Milky Way. Webb shows many bright stars and countless smaller ones inside clouds of gas." },
    sv: { title: "Stjärnhopen NGC 346", caption: "Ett livligt stjärnbildningsområde i Lilla magellanska molnet.", text: "NGC 346 är ett av de mest aktiva stjärnbildningsområdena i galaxerna nära oss. Det ligger i Lilla magellanska molnet, en dvärggalax nära Vintergatan. Webb visar många ljusa stjärnor och otaliga mindre i moln av gas." },
  }),
  img({
    id: "weic2305a", date: "2023-02-15", type: "deepfield", instruments: ["NIRCam"], dist: [3, "Gly"],
    esaTitle: "Pandora’s Cluster (Abell 2744)",
    credit: "NASA, ESA, CSA, I. Labbe (Swinburne University of Technology), R. Bezanson (University of Pittsburgh), A. Pagan (STScI)",
    thumb: [480, 365, 25436], large: [1280, 974, 101890],
    en: { title: "Pandora's Cluster", caption: "About 50,000 sources of infrared light in one picture.", text: "Astronomers estimate that about 50,000 sources of near-infrared light are in this image. The hazy white galaxies belong to several galaxy clusters that are merging into a mega cluster called Pandora's Cluster. Its mass is so large that it bends space and magnifies galaxies far behind it." },
    sv: { title: "Pandoras hop", caption: "Omkring 50 000 källor av infrarött ljus i en bild.", text: "Astronomerna uppskattar att bilden innehåller omkring 50 000 källor av nära infrarött ljus. De disiga vita galaxerna hör till flera galaxhopar som håller på att slås ihop till en jättehop som kallas Pandoras hop. Dess massa är så stor att den böjer rummet och förstorar galaxer långt bakom." },
  }),
  img({
    id: "weic2307a", date: "2023-03-14", type: "stellar", instruments: ["NIRCam", "MIRI"], dist: [15000, "ly"],
    esaTitle: "Wolf-Rayet 124 (NIRCam and MIRI composite image)",
    credit: "NASA, ESA, CSA, STScI, Webb ERO Production Team",
    thumb: [480, 472, 54826], large: [1280, 1260, 224184],
    en: { title: "Wolf-Rayet 124", caption: "A massive star throwing off its outer layers.", text: "WR 124 is a hot, very bright star that is shedding its outer layers before it dies. The gas and dust it has thrown out form a nebula about 10 light-years across. NIRCam balances the bright star against the faint gas, while MIRI shows the shape of the nebula." },
    sv: { title: "Wolf-Rayet 124", caption: "En tung stjärna som kastar av sig sina yttre lager.", text: "WR 124 är en het, mycket ljusstark stjärna som kastar av sig sina yttre lager innan den dör. Gasen och stoftet den har kastat ut bildar en nebulosa som är omkring 10 ljusår bred. NIRCam balanserar den ljusa stjärnan mot den svaga gasen, medan MIRI visar nebulosans form." },
  }),
  img({
    id: "weic2310a", date: "2023-04-06", type: "solar", instruments: ["NIRCam"], dist: null,
    esaTitle: "Zoomed-in image of Uranus",
    credit: "NASA, ESA, CSA, STScI, J. DePasquale (STScI)",
    thumb: [480, 480, 9294], large: [1280, 1280, 35222],
    en: { title: "Uranus and its rings", caption: "The tilted planet with its rings and a bright polar cap.", text: "Webb took this image of Uranus on 6 February 2023. It combines two filters, 1.4 and 3.0 microns, shown as blue and orange. The bright area on the right is a polar cap on the side facing the Sun, and the planet's faint rings are clearly visible." },
    sv: { title: "Uranus och dess ringar", caption: "Den lutande planeten med ringar och en ljus polarkalott.", text: "Webb tog bilden av Uranus den 6 februari 2023. Den kombinerar två filter, 1,4 och 3,0 mikrometer, som visas i blått och orange. Det ljusa området till höger är en polarkalott på sidan som vetter mot solen, och planetens svaga ringar syns tydligt." },
  }),
  img({
    id: "weic2311a", date: "2023-04-07", type: "stellar", instruments: ["MIRI"], dist: [11000, "ly"],
    esaTitle: "Cassiopeia A (MIRI Image)",
    credit: "NASA, ESA, CSA, D. Milisavljevic (Purdue University), T. Temim (Princeton University), I. De Looze (UGent), J. DePasquale (STScI)",
    thumb: [480, 480, 27406], large: [1280, 1280, 120874],
    en: { title: "Cassiopeia A in mid-infrared", caption: "What is left of a star that exploded as a supernova.", text: "Cassiopeia A is the remains of a star that exploded as a supernova; the cloud spans about 10 light-years. On the outside, orange and red curtains show warm dust where the ejected material rams into its surroundings. Pink filaments inside are material from the star itself." },
    sv: { title: "Cassiopeia A i mellaninfrarött", caption: "Det som finns kvar av en stjärna som exploderade som supernova.", text: "Cassiopeia A är resterna av en stjärna som exploderade som supernova; molnet är omkring 10 ljusår brett. Ytterst visar orange och röda draperier varmt stoft där det utkastade materialet krockar med omgivningen. Rosa trådar inuti är material från själva stjärnan." },
  }),
  img({
    id: "weic2312a", date: "2023-05-08", type: "exoplanet", instruments: ["MIRI"], dist: [25, "ly"],
    esaTitle: "Webb inspects dusty debris disc around Fomalhaut",
    credit: "NASA, ESA, CSA, A. Pagan (STScI), A. Gáspár (University of Arizona)",
    thumb: [480, 429, 5440], large: [1280, 1145, 41130],
    en: { title: "Fomalhaut's dusty belts", caption: "Three nested belts of dust around a young star.", text: "MIRI shows three nested belts of dust around the young star Fomalhaut, reaching out to 23 billion kilometres from the star. The two inner belts had never been seen before. The belts are probably shaped by the gravity of planets that cannot be seen." },
    sv: { title: "Fomalhauts stoftbälten", caption: "Tre bälten av stoft, det ena innanför det andra, runt en ung stjärna.", text: "MIRI visar tre bälten av stoft runt den unga stjärnan Fomalhaut, ut till 23 miljarder kilometer från stjärnan. De två inre bältena hade aldrig setts förut. Bältena formas troligen av gravitationen från planeter som inte syns." },
  }),
  img({
    id: "weic2316a", date: "2023-07-12", type: "nebula", instruments: ["NIRCam"], dist: [390, "ly"],
    esaTitle: "Rho Ophiuchi cloud complex",
    credit: "NASA, ESA, CSA, STScI, K. Pontoppidan (STScI), A. Pagan (STScI)",
    thumb: [480, 450, 16812], large: [1280, 1199, 74958],
    en: { title: "Rho Ophiuchi", caption: "Webb's first-anniversary image: the closest star-forming region.", text: "Webb's first-anniversary image shows Rho Ophiuchi, the closest star-forming region to Earth. Jets from young stars crisscross the picture and make hydrogen molecules glow, shown in red. Some stars show the shadow of a disc around them, where planets may form." },
    sv: { title: "Rho Ophiuchi", caption: "Webbs bild till första årsdagen: det närmaste stjärnbildningsområdet.", text: "Webbs bild till första årsdagen visar Rho Ophiuchi, det stjärnbildningsområde som ligger närmast jorden. Strålar från unga stjärnor korsar bilden och får vätemolekyler att lysa, här i rött. Några stjärnor visar skuggan av en skiva runt sig, där planeter kan bildas." },
  }),
  img({
    id: "weic2320a", date: "2023-08-21", type: "stellar", instruments: ["NIRCam", "MIRI"], dist: [2500, "ly"],
    esaTitle: "Webb captures detailed beauty of Ring Nebula (NIRCam and MIRI images)",
    credit: "ESA/Webb, NASA, CSA, M. Barlow, N. Cox, R. Wesson",
    thumb: [480, 402, 28642], large: [1280, 1071, 126316],
    en: { title: "Ring Nebula", caption: "A classic planetary nebula in near- and mid-infrared.", text: "The Ring Nebula, also known as M57, formed when a star threw off its outer layers as it ran out of fuel. It is a textbook example of a planetary nebula. The NIRCam view on the left shows fine threads in the inner ring, and MIRI on the right shows the outer parts." },
    sv: { title: "Ringnebulosan", caption: "En klassisk planetarisk nebulosa i nära och mellaninfrarött.", text: "Ringnebulosan, även kallad M57, bildades när en stjärna kastade av sig sina yttre lager när bränslet tog slut. Den är ett skolboksexempel på en planetarisk nebulosa. NIRCam-bilden till vänster visar fina trådar i den inre ringen, och MIRI till höger visar de yttre delarna." },
  }),
  img({
    id: "weic2326a", date: "2023-10-30", type: "stellar", instruments: ["NIRCam", "MIRI"], dist: [6500, "ly"],
    esaTitle: "The Crab Nebula",
    credit: "NASA, ESA, CSA, STScI, T. Temim (Princeton University)",
    thumb: [480, 418, 35084], large: [1280, 1115, 171698],
    en: { title: "Crab Nebula", caption: "A supernova remnant like a cage of fluffy filaments.", text: "The Crab Nebula is what remains after a supernova. Webb shows a cage-like shell of red-orange filaments of gas that contain sulphur. Inside, yellow-white and green ridges mark where dust is found." },
    sv: { title: "Krabbnebulosan", caption: "En supernovarest som liknar en bur av luddiga trådar.", text: "Krabbnebulosan är det som finns kvar efter en supernova. Webb visar ett burlikt skal av rödorange gastrådar som innehåller svavel. Inuti markerar gulvita och gröna åsar var stoftet finns." },
  }),
  img({
    id: "weic2411a", date: "2024-04-29", type: "nebula", instruments: ["NIRCam"], dist: [1300, "ly"],
    esaTitle: "Horsehead Nebula (NIRCam image)",
    credit: "ESA/Webb, NASA, CSA, K. Misselt (University of Arizona) and A. Abergel (IAS/University Paris-Saclay, CNRS)",
    thumb: [480, 483, 14446], large: [1280, 1289, 62430],
    en: { title: "Horsehead Nebula", caption: "The sharpest infrared view yet of the famous horse's head.", text: "This is a close-up of the top of the Horsehead Nebula, also called Barnard 33, in the constellation Orion. Webb captured it in more detail than any earlier infrared image. The nebula formed from a collapsing cloud of gas and dust." },
    sv: { title: "Hästhuvudnebulosan", caption: "Den skarpaste infraröda bilden hittills av det kända hästhuvudet.", text: "Det här är en närbild av toppen av Hästhuvudnebulosan, även kallad Barnard 33, i stjärnbilden Orion. Webb fångade den i större detalj än någon tidigare infraröd bild. Nebulosan bildades ur ett moln av gas och stoft som drogs ihop." },
  }),
  img({
    id: "weic2420a", date: "2024-07-12", type: "galaxy", instruments: ["NIRCam", "MIRI"], dist: [326000000, "ly"],
    esaTitle: "Interacting galaxies Arp 142 (NIRCam and MIRI image)",
    credit: "NASA, ESA, CSA, STScI",
    thumb: [458, 640, 18354], large: [1145, 1600, 104080],
    en: { title: "Arp 142: the Penguin and the Egg", caption: "Two galaxies in an embrace, for Webb's second anniversary.", text: "The distorted spiral galaxy called the Penguin and the compact galaxy called the Egg are pulling at each other. Webb took the image to mark its second year of science. The galaxies first passed each other between 25 and 75 million years ago, which set off new star formation in the Penguin." },
    sv: { title: "Arp 142: Pingvinen och Ägget", caption: "Två galaxer i en omfamning, till Webbs andra årsdag.", text: "Den förvridna spiralgalaxen Pingvinen och den kompakta galaxen Ägget drar i varandra. Webb tog bilden för att fira sitt andra år av forskning. Galaxerna passerade varandra första gången för mellan 25 och 75 miljoner år sedan, vilket satte igång ny stjärnbildning i Pingvinen." },
  }),
  img({
    id: "weic2421a", date: "2024-07-24", type: "exoplanet", instruments: ["MIRI"], dist: [12, "ly"],
    esaTitle: "Exoplanet Epsilon Indi Ab (MIRI image)",
    credit: "ESA/Webb, NASA, CSA, STScI, E. Matthews (Max Planck Institute for Astronomy)",
    thumb: [480, 480, 3520], large: [1280, 1280, 16166],
    en: { title: "Exoplanet Epsilon Indi Ab", caption: "A cold giant planet, imaged directly with a coronagraph.", text: "The point of light is the gas giant Epsilon Indi Ab, one of the coldest exoplanets ever imaged directly. A coronagraph in MIRI blocked the light from its star, marked with a star symbol. Light at 10.6 microns is shown in blue and light at 15.5 microns in orange." },
    sv: { title: "Exoplaneten Epsilon Indi Ab", caption: "En kall jätteplanet, avbildad direkt med en koronagraf.", text: "Ljuspunkten är gasjätten Epsilon Indi Ab, en av de kallaste exoplaneter som någonsin avbildats direkt. En koronagraf i MIRI skärmade av ljuset från stjärnan, som markeras med en stjärnsymbol. Ljus vid 10,6 mikrometer visas i blått och ljus vid 15,5 mikrometer i orange." },
  }),
  img({
    id: "weic2427a", date: "2024-11-25", type: "galaxy", instruments: ["MIRI"], dist: [30000000, "ly"],
    esaTitle: "Sombrero galaxy (MIRI)",
    credit: "NASA, ESA, CSA, STScI",
    thumb: [480, 160, 5724], large: [1280, 428, 44794],
    en: { title: "Sombrero galaxy in mid-infrared", caption: "The clumpy dust ring of a famous galaxy.", text: "In mid-infrared light the Sombrero galaxy shows a clumpy ring of dust and gas. The rings form less than one solar mass of stars per year, while the Milky Way forms roughly two. It is not a busy place for star birth." },
    sv: { title: "Sombrerogalaxen i mellaninfrarött", caption: "Den klumpiga stoftringen i en känd galax.", text: "I mellaninfrarött visar Sombrerogalaxen en klumpig ring av stoft och gas. Ringarna bildar mindre än en solmassa stjärnor per år, medan Vintergatan bildar ungefär två. Det är ingen livlig plats för stjärnbildning." },
  }),
  img({
    id: "weic2504a", date: "2025-03-17", type: "exoplanet", instruments: ["NIRCam"], dist: null,
    esaTitle: "HR 8799 System (NIRCam image)",
    credit: "NASA, ESA, CSA, STScI, W. Balmer (JHU), L. Pueyo (STScI), M. Perrin (STScI)",
    thumb: [480, 480, 2206], large: [1280, 1280, 7644],
    en: { title: "The planets of HR 8799", caption: "Four giant planets around one star, imaged directly.", text: "This is the clearest look yet at the four giant planets of the HR 8799 system. A coronagraph blocks the light from the star, marked with a star symbol. Webb found carbon dioxide in each planet, a sign that they formed much like Jupiter and Saturn." },
    sv: { title: "Planeterna kring HR 8799", caption: "Fyra jätteplaneter kring en stjärna, avbildade direkt.", text: "Det här är den tydligaste bilden hittills av de fyra jätteplaneterna i systemet HR 8799. En koronagraf skärmar av ljuset från stjärnan, som markeras med en stjärnsymbol. Webb hittade koldioxid i varje planet, ett tecken på att de bildades ungefär som Jupiter och Saturnus." },
  }),
  img({
    id: "weic2505a", date: "2025-03-26", type: "deepfield", instruments: ["NIRCam"], dist: null,
    esaTitle: "JADES-GS-z13-1 in the GOODS-S field (NIRCam image, annotated)",
    credit: "ESA/Webb, NASA, STScI, CSA, JADES Collaboration, Brant Robertson (UC Santa Cruz), Ben Johnson (CfA), Sandro Tacchella (Cambridge), Phill Cargile (CfA), J. Witstok, P. Jakobsen, A. Pagan (STScI), M. Zamani (ESA/Webb)",
    thumb: [480, 243, 12768], large: [1280, 648, 67290],
    en: { title: "Galaxy JADES-GS-z13-1", caption: "A galaxy seen just 330 million years after the Big Bang.", text: "The galaxy in the zoomed-in box is seen as it was just 330 million years after the Big Bang. Webb found it in the deep JADES survey of the GOODS-S field. Astronomers then detected strong hydrogen light from it, probably a sign of some of the first hot stars." },
    sv: { title: "Galaxen JADES-GS-z13-1", caption: "En galax som vi ser bara 330 miljoner år efter big bang.", text: "Galaxen i den förstorade rutan syns som den var bara 330 miljoner år efter big bang. Webb hittade den i den djupa JADES-kartläggningen av fältet GOODS-S. Astronomerna upptäckte sedan starkt ljus från väte, troligen ett tecken på några av de första heta stjärnorna." },
  }),
  img({
    id: "weic2513a", date: "2025-07-10", type: "nebula", instruments: ["NIRCam"], dist: [4000, "ly"],
    esaTitle: "Cat’s Paw Nebula (NIRCam)",
    credit: "NASA, ESA, CSA, STScI",
    thumb: [480, 527, 46844], large: [1280, 1405, 308668],
    en: { title: "Cat's Paw Nebula", caption: "Webb's third-anniversary image of a star-forming region.", text: "For its third year of science Webb looked into the Cat's Paw Nebula, NGC 6334, a large star-forming region in our galaxy. The image zooms in on one of the 'toe beans' of the paw. Scientists use it to study how a turbulent cloud turns into stars." },
    sv: { title: "Kattassnebulosan", caption: "Webbs bild till tredje årsdagen av ett stjärnbildningsområde.", text: "Till sitt tredje år av forskning tittade Webb in i Kattassnebulosan, NGC 6334, ett stort stjärnbildningsområde i vår galax. Bilden zoomar in på en av tassens trampdynor. Forskarna använder den för att studera hur ett turbulent moln blir stjärnor." },
  }),
  img({
    id: "weic2601a", date: "2026-01-20", type: "stellar", instruments: ["NIRCam"], dist: null,
    esaTitle: "Helix Nebula (NIRCam image)",
    credit: "NASA, ESA, CSA, STScI, A. Pagan (STScI)",
    thumb: [480, 348, 50840], large: [1280, 928, 228032],
    en: { title: "Helix Nebula", caption: "Comet-like knots in the gas around a dying star.", text: "This close-up shows part of the Helix Nebula, layers of gas shed by a dying star. Thousands of comet-like knots stream outwards, shaped by fierce winds from the star. The image also shows the sharp change from the hottest gas near the central white dwarf to the coolest gas further out." },
    sv: { title: "Helixnebulosan", caption: "Kometliknande knutar i gasen runt en döende stjärna.", text: "Närbilden visar en del av Helixnebulosan, lager av gas som en döende stjärna har kastat av sig. Tusentals kometliknande knutar strömmar utåt, formade av kraftiga vindar från stjärnan. Bilden visar också det skarpa skiftet från den hetaste gasen nära den vita dvärgen i mitten till den svalaste gasen längre ut." },
  }),
  img({
    id: "weic2615a", date: "2026-07-06", type: "galaxy", instruments: ["MIRI"], dist: [11000000, "ly"],
    esaTitle: "Centaurus A (MIRI image)",
    credit: "NASA, ESA, CSA, STScI. Image Processing: A. Pagan (STScI), J. Depasquale (STScI), M. Garcia Marin (ESA Office at STScI)",
    thumb: [480, 199, 16460], large: [1280, 530, 138034],
    en: { title: "Centaurus A in mid-infrared", caption: "Webb looks through the dust lanes of an unusual galaxy.", text: "MIRI sees through the thick lanes of dust that hide much of the galaxy Centaurus A in visible light. It shows filaments, loops and clouds of warm dust across its centre. In the middle, a supermassive black hole is actively feeding and shines brightly." },
    sv: { title: "Centaurus A i mellaninfrarött", caption: "Webb ser genom stoftbanden i en ovanlig galax.", text: "MIRI ser genom de tjocka stoftband som döljer mycket av galaxen Centaurus A i synligt ljus. Den visar trådar, slingor och moln av varmt stoft över centrum. I mitten äter ett supermassivt svart hål aktivt och lyser starkt." },
  }),
  img({
    id: "weic2616a", date: "2026-08-10", type: "stellar", instruments: ["NIRCam", "MIRI"], dist: null,
    esaTitle: "Lion Nebula (NIRCam + MIRI image)",
    credit: "NASA, ESA, CSA, STScI. Image Processing: A. Pagan (STScI).",
    thumb: [480, 480, 8108], large: [1280, 1280, 35036],
    en: { title: "Lion Nebula", caption: "A planetary nebula that looks like a lion's face.", text: "The Lion Nebula, NGC 2392, is a planetary nebula shaped by the remains of a dying star. The hot white dwarf in the centre is the lion's nose. Its radiation heats the gas around it and blows a bubble of glowing hydrogen, the lion's face." },
    sv: { title: "Lejonnebulosan", caption: "En planetarisk nebulosa som liknar ett lejonansikte.", text: "Lejonnebulosan, NGC 2392, är en planetarisk nebulosa formad av resterna av en döende stjärna. Den heta vita dvärgen i mitten är lejonets nos. Dess strålning värmer gasen runt den och blåser upp en bubbla av lysande väte, lejonets ansikte." },
  }),
  img({
    id: "jupiter-auroras1", date: "2022-08-22", type: "solar", instruments: ["NIRCam"], dist: null,
    esaTitle: "Jupiter Showcases Auroras, Hazes (NIRCam Closeup)",
    credit: "NASA, ESA, Jupiter ERS Team; image processing by Judy Schmidt",
    thumb: [480, 455, 13702], large: [1280, 1214, 63682],
    en: { title: "Jupiter's auroras and hazes", caption: "Storms, auroras and hazes on the largest planet.", text: "This NIRCam image of Jupiter combines three infrared filters. Because infrared light is invisible to us, it has been mapped onto visible colours: the longest wavelengths look redder and the shortest bluer. Auroras glow near the poles and hazes swirl around the planet." },
    sv: { title: "Jupiters norrsken och dis", caption: "Stormar, norrsken och dis på den största planeten.", text: "NIRCam-bilden av Jupiter kombinerar tre infraröda filter. Eftersom infrarött ljus är osynligt för oss har det översatts till synliga färger: de längsta våglängderna ser rödare ut och de kortaste blåare. Norrsken lyser vid polerna och dis virvlar runt planeten." },
  }),
  img({
    id: "potm2208a", date: "2022-08-29", type: "galaxy", instruments: ["MIRI"], dist: [32000000, "ly"],
    esaTitle: "Webb Inspects the Heart of the Phantom Galaxy",
    credit: "ESA/Webb, NASA & CSA, J. Lee and the PHANGS-JWST Team. Acknowledgement: J. Schmidt",
    thumb: [480, 274, 34992], large: [1280, 732, 164610],
    en: { title: "The Phantom Galaxy, M74", caption: "Fine threads of gas and dust in a grand-design spiral.", text: "M74, the Phantom Galaxy, is a 'grand design' spiral with clear, well-defined arms. MIRI reveals fine threads of gas and dust winding out from the centre. Because there is little gas in the middle, the cluster of stars at the core is easy to see." },
    sv: { title: "Fantomgalaxen, M74", caption: "Fina trådar av gas och stoft i en välformad spiral.", text: "M74, Fantomgalaxen, är en spiralgalax med tydliga, välformade armar. MIRI visar fina trådar av gas och stoft som slingrar sig ut från centrum. Eftersom det finns lite gas i mitten syns stjärnhopen i kärnan tydligt." },
  }),
  img({
    id: "saturn1", date: "2023-06-30", type: "solar", instruments: ["NIRCam"], dist: null,
    esaTitle: "Saturn’s rings shine in Webb’s observations of ringed planet",
    credit: "NASA, ESA, CSA, STScI, M. Tiscareno (SETI Institute), M. Hedman (University of Idaho), M. El Moutamid (Cornell University), M. Showalter (SETI Institute), L. Fletcher (University of Leicester), H. Hammel (AURA), J. DePasquale (STScI)",
    thumb: [480, 270, 2194], large: [1280, 720, 8024],
    en: { title: "Saturn and its rings", caption: "A dark planet with bright rings in Webb's first look at Saturn.", text: "On 25 June 2023 Webb made its first near-infrared observations of Saturn. At this wavelength the planet looks very dark, because methane gas absorbs almost all the sunlight. The icy rings stay bright, which gives Saturn an unusual look." },
    sv: { title: "Saturnus och dess ringar", caption: "En mörk planet med ljusa ringar i Webbs första bild av Saturnus.", text: "Den 25 juni 2023 gjorde Webb sina första observationer av Saturnus i nära infrarött. Vid den här våglängden ser planeten mycket mörk ut, eftersom metangas tar upp nästan allt solljus. De isiga ringarna förblir ljusa, vilket ger Saturnus ett ovanligt utseende." },
  }),
  img({
    id: "sunrisearc1", date: "2023-08-09", type: "deepfield", instruments: ["NIRCam"], dist: null,
    esaTitle: "Galaxy cluster WHL0137-08",
    credit: "NASA, ESA, CSA, D. Coe (AURA/STScI for ESA), Z. Levay",
    thumb: [480, 488, 26732], large: [1280, 1301, 131448],
    en: { title: "Sunrise Arc and the star Earendel", caption: "The most distant single star ever detected, magnified by a cluster.", text: "The galaxy cluster WHL0137-08 bends and magnifies the light of a much more distant galaxy, the Sunrise Arc. Inside that arc is Earendel, the most distant star ever detected. Webb shows it is a massive B-type star more than twice as hot as the Sun and about a million times more luminous." },
    sv: { title: "Soluppgångsbågen och stjärnan Earendel", caption: "Den mest avlägsna enskilda stjärna som upptäckts, förstorad av en hop.", text: "Galaxhopen WHL0137-08 böjer och förstorar ljuset från en mycket mer avlägsen galax, Soluppgångsbågen. I bågen finns Earendel, den mest avlägsna stjärna som någonsin upptäckts. Webb visar att den är en tung stjärna av typ B, mer än dubbelt så het som solen och ungefär en miljon gånger mer ljusstark." },
  }),
]);
