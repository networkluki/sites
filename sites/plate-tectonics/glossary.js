// The glossary. Pure data: [id, English term, English text, Swedish term, Swedish text].
const ROWS = [
  ["aftershock", "aftershock", "A smaller earthquake that follows a large one in the same area.", "efterskalv", "Ett mindre skalv som följer efter ett stort i samma område."],
  ["asthenosphere", "asthenosphere", "The hot, weak part of the mantle under the plates. It is solid, but flows slowly.", "astenosfär", "Den heta, veka delen av manteln under plattorna. Den är fast men flyter långsamt."],
  ["basalt", "basalt", "Dark volcanic rock. The ocean crust is mostly basalt and its coarser relative gabbro.", "basalt", "Mörk vulkanisk bergart. Oceanskorpan är mest basalt och dess grövre släkting gabbro."],
  ["boundary", "plate boundary", "Where two plates meet. They move apart, together or past each other.", "plattgräns", "Där två plattor möts. De rör sig isär, ihop eller förbi varandra."],
  ["continental", "continental crust", "Thick, light crust, normally about 30–45 km. Too light to sink into the mantle.", "kontinentalskorpa", "Tjock, lätt jordskorpa, normalt ungefär 30–45 km. För lätt för att sjunka ner i manteln."],
  ["convergent", "convergent boundary", "A boundary where plates move towards each other.", "konvergent plattgräns", "En gräns där plattor rör sig mot varandra."],
  ["divergent", "divergent boundary", "A boundary where plates move apart and new crust forms.", "divergent plattgräns", "En gräns där plattor rör sig isär och ny skorpa bildas."],
  ["epicentre", "epicentre", "The place on the ground straight above the start of an earthquake.", "epicentrum", "Platsen på markytan rakt ovanför där skalvet börjar."],
  ["fault", "fault", "A crack where the rock on the two sides has moved.", "förkastning", "En spricka där berget på de två sidorna har rört sig."],
  ["hotspot", "hot spot", "A place where unusually hot rock rises from the mantle and makes volcanoes, often far from a plate boundary.", "het fläck (hotspot)", "En plats där ovanligt hett berg stiger upp ur manteln och bildar vulkaner, ofta långt från en plattgräns."],
  ["hypocentre", "hypocentre (focus)", "The place down in the Earth where an earthquake begins.", "hypocentrum", "Platsen nere i jorden där ett skalv börjar."],
  ["islandarc", "island arc", "A curved row of volcanic islands above a sinking plate.", "öbåge", "En böjd rad av vulkanöar ovanför en sjunkande platta."],
  ["isostasy", "isostasy", "The crust floats on the mantle: thick crust stands high and has deep roots, like an iceberg.", "isostasi", "Skorpan flyter på manteln: tjock skorpa står högt och har djupa rötter, som ett isberg."],
  ["lithosphere", "lithosphere", "The stiff outer shell: the crust and the top of the mantle. It is what the plates are made of.", "litosfär", "Det styva yttersta skalet: skorpan och mantelns översta del. Det är vad plattorna består av."],
  ["magma", "magma", "Melted rock under the ground. When it comes out it is called lava.", "magma", "Smält berg under marken. När den kommer ut kallas den lava."],
  ["magnitude", "magnitude", "A measure of how large an earthquake is. One step up is about 32 times more energy.", "magnitud", "Ett mått på hur stort ett skalv är. Ett steg upp är ungefär 32 gånger mer energi."],
  ["mantle", "mantle", "The thick layer of hot rock between the crust and the core.", "mantel", "Det tjocka lagret av hett berg mellan skorpan och kärnan."],
  ["milliony", "Ma", "Million years ago. 250 Ma means 250 million years ago.", "Ma", "Miljoner år sedan. 250 Ma betyder för 250 miljoner år sedan."],
  ["oceanic", "oceanic crust", "Thin, heavy crust under the sea, about 5–7 km thick.", "oceanskorpa", "Tunn, tung jordskorpa under havet, ungefär 5–7 km tjock."],
  ["paleomag", "palaeomagnetism", "Old rocks remember the direction of the magnetic field when they formed. It shows the latitude they had.", "paleomagnetism", "Gamla bergarter minns magnetfältets riktning när de bildades. Det visar vilken latitud de hade."],
  ["pangaea", "Pangaea", "The supercontinent that held almost all land from about 335 to 175 million years ago.", "Pangea", "Superkontinenten som samlade nästan allt land för ungefär 335 till 175 miljoner år sedan."],
  ["pwave", "P wave", "The fastest earthquake wave. It pushes and pulls the rock, like sound.", "P-våg", "Den snabbaste jordskalvsvågen. Den trycker och drar i berget, som ljud."],
  ["rebound", "post-glacial rebound", "Land that rises after an ice sheet has melted.", "landhöjning", "Land som höjer sig efter att en inlandsis har smält."],
  ["ridge", "mid-ocean ridge", "A long mountain range on the sea floor where new crust forms.", "mittoceanisk rygg", "En lång bergskedja på havsbotten där ny skorpa bildas."],
  ["rift", "rift valley", "A valley that sinks when a continent is stretched.", "riftdal", "En dal som sjunker ner när en kontinent sträcks ut."],
  ["seismometer", "seismometer", "An instrument that records how the ground moves. The curve is called a seismogram.", "seismometer", "Ett instrument som registrerar hur marken rör sig. Kurvan kallas seismogram."],
  ["subduction", "subduction", "When one plate sinks under another and down into the mantle.", "subduktion", "När en platta sjunker ner under en annan och vidare ner i manteln."],
  ["swave", "S wave", "A slower earthquake wave that shakes the rock from side to side. It cannot pass through liquid.", "S-våg", "En långsammare jordskalvsvåg som skakar berget i sidled. Den kan inte gå genom vätska."],
  ["transform", "transform fault", "A boundary where plates slide past each other sideways.", "transformförkastning", "En gräns där plattor glider förbi varandra i sidled."],
  ["trench", "deep-sea trench", "A long, deep furrow in the sea floor where a plate bends down.", "djuphavsgrav", "En lång, djup fåra i havsbotten där en platta böjer sig ner."],
  ["tsunami", "tsunami", "A row of long waves made when the sea floor suddenly moves.", "tsunami", "En rad långa vågor som uppstår när havsbotten plötsligt rör sig."],
  ["wilson", "Wilson cycle", "The story of an ocean: a continent splits, an ocean opens, and later it closes again.", "Wilsoncykeln", "Berättelsen om ett hav: en kontinent spricker, ett hav öppnas och senare stängs det igen."],
];
export const TERMS = Object.freeze(ROWS.map(([id, en, enText, sv, svText]) => Object.freeze({ id, en: Object.freeze({ term: en, text: enText }), sv: Object.freeze({ term: sv, text: svText }) })));

const plain = (text) => text.toLocaleLowerCase("sv").normalize("NFC").trim();
/** Terms that contain the text, in alphabetical order for the language. */
export function searchTerms(query, lang) {
  const wanted = plain(String(query ?? "").slice(0, 60));
  return TERMS.filter((t) => !wanted || [t[lang].term, t[lang].text, t[lang === "sv" ? "en" : "sv"].term].some((s) => plain(s).includes(wanted))).sort((a, b) => a[lang].term.localeCompare(b[lang].term, lang));
}
