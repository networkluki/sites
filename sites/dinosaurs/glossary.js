// Words that are used on the page. Row: [id, [English word, text], [Swedish word, text]]
const ROWS = [
  ["archosaur", ["Archosaurs", "The group of reptiles that holds crocodiles, pterosaurs, dinosaurs and birds."], ["Arkosaurier", "Gruppen av kräldjur som omfattar krokodiler, flygödlor, dinosaurier och fåglar."]],
  ["bed", ["Bed", "A single layer of rock."], ["Lager", "Ett enskilt skikt i berget."]],
  ["biped", ["Biped", "An animal that walks on two legs."], ["Tvåbent djur", "Ett djur som går på två ben."]],
  ["boneBed", ["Bone bed", "A layer with bones from many animals."], ["Benlager", "Ett lager med ben från många djur."]],
  ["ceratopsians", ["Ceratopsians", "Horned dinosaurs with a beak, most of them with a frill at the back of the skull."], ["Horndinosaurier", "Dinosaurier med näbb och oftast en krage baktill på skallen."]],
  ["clade", ["Clade", "An ancestor and everything that descends from it. A family tree is built of clades."], ["Klad", "En förfader och allt som härstammar från den. Ett släktträd är byggt av klader."]],
  ["countershading", ["Countershading", "A dark back and a pale belly, which makes the body look flat and hard to see."], ["Countershading", "Det engelska ordet för mörk rygg och ljus mage, vilket får kroppen att se platt ut och bli svår att upptäcka."]],
  ["cretaceous", ["Cretaceous", "The last of the three periods of the dinosaurs, 143.1 to 66 million years ago."], ["Krita", "Den sista av dinosauriernas tre perioder, för 143,1 till 66 miljoner år sedan."]],
  ["deccan", ["Deccan Traps", "Enormous lava fields in India that formed around the end of the Cretaceous."], ["Deccantrapporna", "Enorma lavafält i Indien som bildades kring slutet av krita."]],
  ["dinosaur", ["Dinosaur", "The last common ancestor of Triceratops and birds, and all its descendants. Their legs stood straight under the body."], ["Dinosaurie", "Den sista gemensamma förfadern till Triceratops och fåglarna, och alla dess ättlingar. Benen stod rakt under kroppen."]],
  ["dromaeosaurs", ["Dromaeosaurs", "Feathered meat-eaters with a large claw on each foot, often called raptors."], ["Dromaeosaurier", "Befjädrade köttätare med en stor klo på varje fot, ofta kallade raptorer."]],
  ["formation", ["Formation", "A body of rock layers with a name, formed in one kind of place during a certain time."], ["Formation", "En samling berglager med ett eget namn, bildade i en viss miljö under en viss tid."]],
  ["fossil", ["Fossil", "Remains or traces of life in rock: bones, shells, tracks, skin or droppings."], ["Fossil", "Rester eller spår av liv i berg: ben, skal, fotspår, hud eller spillning."]],
  ["gastrolith", ["Stomach stone", "A stone swallowed and kept in the stomach."], ["Magsten", "En sten som svalts och blivit kvar i magen."]],
  ["genus", ["Genus", "A group of closely related species. Tyrannosaurus is a genus, Tyrannosaurus rex a species."], ["Släkte", "En grupp nära besläktade arter. Tyrannosaurus är ett släkte, Tyrannosaurus rex en art."]],
  ["gondwana", ["Gondwana", "The southern land of South America, Africa, India, Australia and Antarctica together."], ["Gondwana", "Sydlandet av Sydamerika, Afrika, Indien, Australien och Antarktis tillsammans."]],
  ["hadrosaurs", ["Hadrosaurs", "Duck-billed plant-eaters with many rows of teeth, common late in the Cretaceous."], ["Hadrosaurier", "Växtätare med anklik nos och många rader av tänder, vanliga sent under krita."]],
  ["halflife", ["Half-life", "The time it takes for half of a radioactive substance to decay."], ["Halveringstid", "Tiden det tar för hälften av ett radioaktivt ämne att sönderfalla."]],
  ["histology", ["Bone histology", "The study of thin slices of bone under a microscope."], ["Benhistologi", "Studiet av tunna skivor ben i mikroskop."]],
  ["holotype", ["Holotype", "The single specimen that a species name is tied to."], ["Holotyp", "Det exemplar som ett artnamn är knutet till."]],
  ["ichnology", ["Ichnology", "The study of tracks, burrows and other traces."], ["Iknologi", "Studiet av fotspår, gångar och andra spår."]],
  ["iridescent", ["Iridescent", "Shimmering, with colours that change with the angle, as on a starling."], ["Iriserande", "Skimrande, med färger som ändras med vinkeln, som på en stare."]],
  ["iridium", ["Iridium", "A metal that is rare in the Earth's crust but more common in asteroids."], ["Iridium", "En metall som är sällsynt i jordskorpan men vanligare i asteroider."]],
  ["jurassic", ["Jurassic", "The middle period of the dinosaurs, 201.4 to 143.1 million years ago."], ["Jura", "Dinosauriernas mellersta period, för 201,4 till 143,1 miljoner år sedan."]],
  ["melanosome", ["Melanosome", "A tiny grain of pigment. Its shape hints at the colour."], ["Melanosom", "Ett mycket litet pigmentkorn. Formen ger en ledtråd om färgen."]],
  ["mesozoic", ["Mesozoic", "The time of the Triassic, the Jurassic and the Cretaceous."], ["Mesozoikum", "Tiden som består av trias, jura och krita."]],
  ["ornithischia", ["Ornithischia", "One of the two classic main groups: plant-eaters with a beak. The name means bird-hipped, yet birds do not belong here."], ["Ornithischia", "En av de två klassiska huvudgrupperna: växtätare med näbb. Namnet betyder fågelhöftade, men fåglarna hör inte hit."]],
  ["osteoderm", ["Osteoderm", "A plate of bone in the skin, as in the armour of Ankylosaurus."], ["Osteoderm", "En benplatta i huden, som i pansaret på Ankylosaurus."]],
  ["palaeontologist", ["Palaeontologist", "A person who studies ancient life."], ["Paleontolog", "En person som studerar forntida liv."]],
  ["pangaea", ["Pangaea", "The one great continent of the Triassic."], ["Pangea", "Den enda stora kontinenten under trias."]],
  ["quillknob", ["Quill knob", "A bump on the arm bone where a large feather is anchored."], ["Fjäderknöl", "En upphöjning på armbenet där en stor fjäder sitter fast."]],
  ["saurischia", ["Saurischia", "The other classic main group: meat-eaters, birds and the long-necked giants. The name means lizard-hipped."], ["Saurischia", "Den andra klassiska huvudgruppen: köttätarna, fåglarna och de långhalsade jättarna. Namnet betyder ödlehöftade."]],
  ["sauropods", ["Sauropods", "The long-necked giants on four pillar-like legs."], ["Sauropoder", "De långhalsade jättarna på fyra pelarlika ben."]],
  ["stride", ["Stride", "The distance from one print to the next print of the same foot."], ["Steglängd", "Avståndet från ett avtryck till nästa avtryck av samma fot."]],
  ["synapsid", ["Synapsids", "The line that mammals belong to. Dimetrodon is one of its early members."], ["Synapsider", "Grenen som däggdjuren hör till. Dimetrodon är en av dess tidiga medlemmar."]],
  ["theropods", ["Theropods", "Two-legged dinosaurs, most of them meat-eaters. Birds are theropods."], ["Theropoder", "Tvåbenta dinosaurier, de flesta köttätare. Fåglarna är theropoder."]],
  ["triassic", ["Triassic", "The period when the first dinosaurs appeared, 251.9 to 201.4 million years ago."], ["Trias", "Perioden då de första dinosaurierna dök upp, för 251,9 till 201,4 miljoner år sedan."]],
  ["zircon", ["Zircon", "A hard crystal that takes in uranium but almost no lead when it forms, which makes it a good clock."], ["Zirkon", "En hård kristall som tar upp uran men nästan inget bly när den bildas, vilket gör den till en bra klocka."]],
];
export const TERMS = Object.freeze(ROWS.map(([id, en, sv]) => Object.freeze({ id, en: Object.freeze({ term: en[0], text: en[1] }), sv: Object.freeze({ term: sv[0], text: sv[1] }) })));
const simple = (text) => text.toLocaleLowerCase("sv").normalize("NFC").trim();
/** The words that hold the query in either language's word or in the chosen language's text, sorted. */
export function searchTerms(query, lang) {
  const q = simple(String(query ?? "").slice(0, 60));
  return TERMS.filter((t) => !q || [t.en.term, t.sv.term, t[lang].text].some((s) => simple(s).includes(q))).sort((a, b) => a[lang].term.localeCompare(b[lang].term, lang));
}
