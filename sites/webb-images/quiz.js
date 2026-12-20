// Quiz questions. Each answer is backed by an ESA/Webb page in sources.js, and links to an image or a
// section of the page. Pure data.
const q = (id, answer, link, src, en, sv) => Object.freeze({ id, answer, link, src, options: en.options.length, en: Object.freeze(en), sv: Object.freeze(sv) });

export const QUESTIONS = Object.freeze([
  q("q1", 1, "#about", "factsheet",
    { q: "When was Webb launched?", options: ["1 January 2020", "25 December 2021", "12 July 2022"], explain: "Webb was launched on 25 December 2021 on an Ariane 5 rocket. Its first images were released on 12 July 2022." },
    { q: "När sköts Webb upp?", options: ["1 januari 2020", "25 december 2021", "12 juli 2022"], explain: "Webb sköts upp den 25 december 2021 med en Ariane 5-raket. De första bilderna släpptes den 12 juli 2022." }),
  q("q2", 2, "#about", "orbit",
    { q: "Where is Webb?", options: ["In low orbit around Earth", "On the far side of the Moon", "Around the Sun–Earth L2 point"], explain: "Webb orbits the second Sun–Earth Lagrange point, L2, about 1.5 million km from Earth. There it can keep its instruments shaded and cold." },
    { q: "Var befinner sig Webb?", options: ["I låg bana runt jorden", "På månens baksida", "Runt punkten L2 mellan solen och jorden"], explain: "Webb kretsar kring den andra lagrangepunkten mellan solen och jorden, L2, omkring 1,5 miljoner km från jorden. Där kan instrumenten hållas skuggade och kalla." }),
  q("q3", 0, "#about", "mirrors",
    { q: "How many segments make up Webb's 6.5-metre main mirror?", options: ["18", "6", "36"], explain: "The primary mirror has 18 gold-coated hexagonal segments, each 1.32 metres across." },
    { q: "Hur många segment består Webbs 6,5 meter stora huvudspegel av?", options: ["18", "6", "36"], explain: "Huvudspegeln har 18 sexkantiga, guldbelagda segment, vart och ett 1,32 meter brett." }),
  q("q4", 1, "#infrared", "miri",
    { q: "Which instrument sees mid-infrared light (5–28 microns)?", options: ["NIRCam", "MIRI", "NIRISS"], explain: "MIRI, the Mid-Infrared Instrument, covers 5 to 28 microns and is kept at −266 °C." },
    { q: "Vilket instrument ser mellaninfrarött ljus (5–28 mikrometer)?", options: ["NIRCam", "MIRI", "NIRISS"], explain: "MIRI, instrumentet för mellaninfrarött, täcker 5 till 28 mikrometer och hålls vid −266 °C." }),
  q("q5", 2, "#img=saturn1", "saturn1",
    { q: "Why does Saturn look so dark in Webb's near-infrared image?", options: ["It is in Earth's shadow", "Webb's camera was turned off", "Methane absorbs almost all the sunlight"], explain: "At that wavelength methane gas in Saturn's atmosphere absorbs almost all the sunlight, while the icy rings stay bright." },
    { q: "Varför ser Saturnus så mörk ut i Webbs bild i nära infrarött?", options: ["Den ligger i jordens skugga", "Webbs kamera var avstängd", "Metan tar upp nästan allt solljus"], explain: "Vid den våglängden tar metangas i Saturnus atmosfär upp nästan allt solljus, medan de isiga ringarna förblir ljusa." }),
  q("q6", 0, "#colours", "processing",
    { q: "Which colour is usually given to the longest-wavelength filter in a Webb image?", options: ["Red", "Blue", "Green"], explain: "By convention, longer wavelengths are shown in red and shorter ones in blue, keeping the order of the rainbow." },
    { q: "Vilken färg får oftast filtret med längst våglängd i en Webbbild?", options: ["Röd", "Blå", "Grön"], explain: "Enligt konvention visas längre våglängder i rött och kortare i blått, så att regnbågens ordning behålls." }),
  q("q7", 1, "#img=sunrisearc1", "sunrisearc1",
    { q: "What is Earendel?", options: ["A moon of Jupiter", "The most distant single star ever detected", "A comet"], explain: "Earendel sits in the Sunrise Arc, magnified by the galaxy cluster WHL0137-08. It is the most distant star ever detected." },
    { q: "Vad är Earendel?", options: ["En av Jupiters månar", "Den mest avlägsna enskilda stjärna som upptäckts", "En komet"], explain: "Earendel finns i Soluppgångsbågen, förstorad av galaxhopen WHL0137-08. Den är den mest avlägsna stjärna som någonsin upptäckts." }),
  q("q8", 2, "#img=weic2311a", "weic2311a",
    { q: "What is Cassiopeia A?", options: ["A planet-forming disc", "A spiral galaxy", "The remains of a supernova"], explain: "Cassiopeia A is a supernova remnant about 11,000 light-years away, spanning about 10 light-years." },
    { q: "Vad är Cassiopeia A?", options: ["En planetbildande skiva", "En spiralgalax", "Resterna efter en supernova"], explain: "Cassiopeia A är en supernovarest omkring 11 000 ljusår bort, omkring 10 ljusår bred." }),
]);
