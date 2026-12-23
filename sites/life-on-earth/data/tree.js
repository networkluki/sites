// A simplified tree of life. Every node is a shared ancestor, every leaf a living species. The
// lines between other branches of the tree are left out. Ages are in millions of years. A node
// with `entry` takes its age from the timeline entry, so the two can never disagree.
// Node: { id, parent, entry | older/younger/ma, certainty, sources, sv, en }
export const NODES = [
  { id: "n-life", parent: null, entry: "luca", sv: "Allt nutida liv", en: "All living things" },
  { id: "n-cells", parent: "n-life", entry: "leca", sv: "Eukaryoter: celler med kärna", en: "Eukaryotes: cells with a nucleus" },
  { id: "n-plant", parent: "n-cells", ma: 1576, older: 1842, younger: 1210, certainty: "debated", sources: ["wang99", "betts18"], sv: "Växter, djur och svampar", en: "Plants, animals and fungi" },
  { id: "n-fungus", parent: "n-plant", ma: null, older: 1707, younger: 1125, certainty: "debated", sources: ["betts18"], sv: "Djur och svampar", en: "Animals and fungi" },
  { id: "n-animal", parent: "n-fungus", ma: null, older: 720, younger: 635, certainty: "debated", sources: ["dosreis15", "ics"], sv: "Alla djur", en: "All animals" },
  { id: "n-bilateral", parent: "n-animal", ma: null, older: 635, younger: 538.8, certainty: "debated", sources: ["dosreis15", "ics"], sv: "Djur med två lika sidor", en: "Animals with two matching sides" },
  { id: "n-jaw", parent: "n-bilateral", ma: 458, older: 465, younger: 438, certainty: "established", sources: ["irisarri17"], sv: "Ryggradsdjur med käkar", en: "Vertebrates with jaws" },
  { id: "n-bone", parent: "n-jaw", ma: 449, older: 462, younger: 431, certainty: "established", sources: ["irisarri17"], sv: "Ryggradsdjur med ben i skelettet", en: "Vertebrates with skeletons of bone" },
  { id: "n-leg", parent: "n-bone", ma: 346, older: 351, younger: 333, certainty: "established", sources: ["irisarri17"], sv: "Fyrfotadjur", en: "Four-limbed animals" },
  { id: "n-egg", parent: "n-leg", ma: 317, older: 330, younger: 299, certainty: "established", sources: ["irisarri17"], sv: "Djur vars foster skyddas på land", en: "Animals whose embryos are protected on land" },
  { id: "n-milk", parent: "n-egg", ma: 214, older: 257, younger: 169, certainty: "established", sources: ["irisarri17"], sv: "Däggdjur som föder levande ungar", en: "Mammals that give birth to live young" },
  { id: "n-placenta", parent: "n-milk", ma: null, older: 102, younger: 66, certainty: "debated", sources: ["irisarri17", "alvarezcarretero22", "oleary13"], sv: "Gnagare och primater", en: "Rodents and primates" },
  { id: "n-monkey", parent: "n-placenta", ma: null, older: 30, younger: 25, certainty: "established", sources: ["stevens13"], sv: "Smalnäsor: markattor och människoapor", en: "Old World monkeys and apes" },
  { id: "n-greatape", parent: "n-monkey", ma: null, older: 19.6, younger: 18.2, certainty: "established", sources: ["yoo25"], sv: "Stora människoapor", en: "Great apes" },
  { id: "n-africanape", parent: "n-greatape", ma: null, older: 10.9, younger: 10, certainty: "established", sources: ["yoo25", "scally12"], sv: "Afrikanska människoapor och vi", en: "African apes and us" },
  { id: "n-chimp", parent: "n-africanape", entry: "human-chimp", sv: "Schimpanser och människor", en: "Chimpanzees and humans" },
];
/** Leaves: [id, parent node, silhouette, scientific name, Swedish, English] */
export const LEAF_ROWS = [
  ["bacterium", "n-life", "bacterium", "Escherichia coli", "Kolibakterie", "Gut bacterium"],
  ["amoeba", "n-cells", "amoeba", "Amoebozoa", "Amöba", "Amoeba"],
  ["banana", "n-plant", "banana", "Musa", "Banan", "Banana"],
  ["mushroom", "n-fungus", "mushroom", "Agaricus bisporus", "Champinjon", "Button mushroom"],
  ["sponge", "n-animal", "sponge", "Porifera", "Svampdjur", "Sponge"],
  ["fly", "n-bilateral", "fly", "Drosophila melanogaster", "Bananfluga", "Fruit fly"],
  ["shark", "n-jaw", "shark", "Selachii", "Haj", "Shark"],
  ["perch", "n-bone", "fish", "Perca fluviatilis", "Abborre", "Perch"],
  ["frog", "n-leg", "frog", "Rana temporaria", "Groda", "Frog"],
  ["hen", "n-egg", "hen", "Gallus gallus", "Höna", "Hen"],
  ["kangaroo", "n-milk", "kangaroo", "Osphranter rufus", "Känguru", "Kangaroo"],
  ["mouse", "n-placenta", "mouse", "Mus musculus", "Mus", "Mouse"],
  ["macaque", "n-monkey", "monkey", "Macaca mulatta", "Rhesusapa", "Rhesus macaque"],
  ["orangutan", "n-greatape", "ape", "Pongo", "Orangutang", "Orangutan"],
  ["gorilla", "n-africanape", "ape", "Gorilla gorilla", "Gorilla", "Gorilla"],
  ["chimpanzee", "n-chimp", "ape", "Pan troglodytes", "Schimpans", "Chimpanzee"],
  ["human", "n-chimp", "human", "Homo sapiens", "Människa", "Human"],
];
