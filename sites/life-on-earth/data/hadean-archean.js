// Hadean and Archean, 4,567 to 2,500 million years ago.
// Row: [id, best age, older limit, younger limit, limits are "u" uncertainty or "d" duration,
//       category, certainty, importance 1–3, sources, [Swedish title, text], [English title, text]]
// Ages are in millions of years (Ma). Best age null means the middle of the limits. See CONTRIBUTING.md.
export const FROM = 4600;
export const TO = 2500;
export const ROWS = [
  ["earth", 4540, 4585, 4495, "u", "earth", "established", 3, ["usgs-age"],
    ["Jorden bildas", "Bly i järnmeteoriter ger jordens ålder med mindre än en procents osäkerhet. Inga stenar på jorden är lika gamla, för skorpan har smälts om gång på gång."],
    ["The Earth forms", "Lead in iron meteorites gives the age of the Earth with an uncertainty of less than one per cent. No rock on Earth is as old, because the crust has been recycled again and again."]],
  ["moon", 4510, 4540, 4350, "u", "earth", "debated", 2, ["barboni17", "usgs-age"],
    ["Månen bildas", "Troligen slog en planetstor kropp in i den unga jorden, och resterna blev månen. Zirkoner från Apollo 14 talar för en tidig smäll. Andra beräkningar ger en något yngre måne."],
    ["The Moon forms", "A body the size of a planet probably struck the young Earth, and the debris became the Moon. Zircons brought back by Apollo 14 point to an early impact. Other calculations give a somewhat younger Moon."]],
  ["zircon", 4404, 4412, 4396, "u", "earth", "established", 2, ["wilde01"],
    ["Äldsta kända mineralkornet", "Ett zirkonkorn från Western Australia är äldre än alla kända bergarter. Syret i det tyder på att det redan fanns kontinentskorpa och flytande vatten."],
    ["Oldest known grain of mineral", "A zircon grain from Western Australia is older than any known rock. The oxygen in it suggests that there was already continental crust and liquid water."]],
  ["luca", 4200, 4519, 3900, "u", "cells", "debated", 3, ["moody24", "betts18"],
    ["Allt nutida livs senaste gemensamma förfader (LUCA)", "Allt levande i dag delar samma genetiska kod och härstammar från en och samma grupp av celler. Åldern är beräknad med molekylära klockor och skiljer sig mellan studier: en ger 4,09–4,33 miljarder år, en annan minst 3,9."],
    ["Last universal common ancestor of today's life (LUCA)", "Everything alive today shares one genetic code and descends from one population of cells. The age is calculated with molecular clocks and differs between studies: one gives 4.09–4.33 billion years, another at least 3.9."]],
  ["carbon-zircon", 4100, 4110, 4090, "u", "cells", "hypothesis", 1, ["bell15"],
    ["Kol som kan komma från liv", "I en zirkon från Jack Hills sitter grafit med lätt kol, som levande celler brukar bilda. Forskarna kallar det själva möjligen biologiskt; andra förklaringar finns."],
    ["Carbon that may come from life", "A zircon from Jack Hills holds graphite rich in light carbon, as living cells tend to make. The authors themselves call it potentially biogenic; there are other explanations."]],
  ["nuvvuagittuq", 3770, 4280, 3770, "u", "cells", "hypothesis", 2, ["dodd17", "papineau22"],
    ["Möjliga mikrofossil från heta källor på havsbotten", "Rör och trådar av järnmineral i Québec liknar dem som bakterier bildar vid varma källor i dag. Berget är minst 3 770 miljoner år och kanske 4 280. Om det verkligen är liv är omstritt."],
    ["Possible microfossils from hot springs on the sea floor", "Tubes and filaments of iron minerals in Quebec resemble those that bacteria make at hot vents today. The rock is at least 3,770 million years old and perhaps 4,280. Whether this is life is disputed."]],
  ["isua", 3700, 3710, 3690, "u", "cells", "debated", 1, ["nutman16", "allwood18"],
    ["Omstridda stromatoliter på Grönland", "Små toppar i berget vid Isua tolkades 2016 som stromatoliter, mattor byggda av mikrober. En annan grupp visade 2018 att formen kan ha pressats fram när berget veckades. Årtalet är bergets ålder; gränserna är avrundade."],
    ["Disputed stromatolites in Greenland", "Small peaks in the rock at Isua were read in 2016 as stromatolites, mats built by microbes. In 2018 another team showed that the shapes could have been squeezed out when the rock was deformed. The date is the age of the rock; the limits are rounded."]],
  ["dresser", 3480, 3490, 3470, "u", "cells", "established", 3, ["djokic17"],
    ["Några av de tidigaste övertygande spåren av liv", "Dresserformationen i Western Australia har stromatoliter, mikrofossil och kemiska spår av celler, delvis från heta källor på land. De flesta forskare godtar dem som liv. Gränserna är avrundade."],
    ["Some of the earliest convincing traces of life", "The Dresser Formation in Western Australia has stromatolites, microfossils and chemical traces of cells, some of them from hot springs on land. Most researchers accept them as life. The limits are rounded."]],
  ["strelley", 3430, 3440, 3420, "u", "cells", "established", 2, ["allwood06", "betts18"],
    ["Ett rev byggt av mikrober", "I Strelley Pool i Australien ligger ett helt rev av stromatoliter med många former, och där finns mikrofossil i kedjor. Det räknas ofta som det äldsta helt säkra beviset för liv. Gränserna är avrundade."],
    ["A reef built by microbes", "At Strelley Pool in Australia there is a whole reef of stromatolites in many shapes, and microfossils in chains. It is often counted as the oldest quite certain evidence of life. The limits are rounded."]],
  ["photosynthesis", null, 3400, 2430, "u", "cells", "debated", 3, ["fournier21", "luo16"],
    ["Cyanobakterier börjar göra syre", "Fotosyntes som ger syre bör ha uppstått före den stora syrekatastrofen, enligt en genetisk studie flera hundra miljoner år före. När är osäkert, så gränserna här är medvetet vida och satta av den här sidan."],
    ["Cyanobacteria begin to make oxygen", "Photosynthesis that gives off oxygen must have begun before the Great Oxidation, several hundred million years before according to one genetic study. When is uncertain, so the limits here are deliberately wide and set by this page."]],
];
