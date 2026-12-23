// The five great mass extinctions. When they happened is stored once, in the era files, under the
// entry with the same id. `loss` is the estimated share of species lost, in per cent. It is
// counted mostly on marine animals with shells, and the studies disagree.
// Row: [id, loss from, loss to, how sure the cause is, sources, [Swedish causes, note], [English causes, note]]
export const EXTINCTION_ROWS = [
  ["ext-ordovician", 60, 86, "debated", ["harper24", "owid-ext", "phys-ext"],
    ["Snabb avkylning, sänkt havsyta och syrefattigt vatten. Vulkaner kan ligga bakom.", "De flesta källor säger omkring 85 procent, men nyare beräkningar hamnar lägre."],
    ["Rapid cooling, a falling sea and water short of oxygen. Volcanoes may lie behind it.", "Most sources say about 85 per cent, but newer calculations come out lower."]],
  ["ext-devonian", 70, 80, "debated", ["scientist-ext", "sciam-ext", "kazmierczak12"],
    ["Syrefattigt hav, kanske för att de nya skogarna sköljde ut näring. Vulkaner och kyla föreslås också.", "En utdragen kris. Hur mycket som räknas in avgör siffran."],
    ["Seas short of oxygen, perhaps because the new forests washed out nutrients. Volcanoes and cold are also proposed.", "A drawn-out crisis. The figure depends on how much of it is counted."]],
  ["ext-permian", 81, 96, "established", ["stanley16", "burgess14", "jurikova25"],
    ["Vulkanutbrott i Sibirien gav stark uppvärmning, surt hav och syrebrist.", "Siffran 96 procent är vanlig i böcker. En noggrann studie från 2016 visar att den är för hög och landar på 81."],
    ["Eruptions in Siberia caused strong warming, acid seas and lack of oxygen.", "The figure of 96 per cent is common in books. A careful study from 2016 shows that it is too high and arrives at 81."]],
  ["ext-triassic", 70, 80, "established", ["blackburn13", "sciam-ext"],
    ["Vulkanutbrott när Pangea sprack, med koldioxid, uppvärmning och surt hav.", "Utbrott och utdöende är daterade till samma tid."],
    ["Eruptions as Pangaea split, with carbon dioxide, warming and acid seas.", "Eruptions and extinction are dated to the same time."]],
  ["ext-cretaceous", 75, 76, "established", ["renne13", "chiarenza20", "hull20", "sprain19", "natgeo-ext"],
    ["Asteroiden vid Chicxulub. Vulkanerna i Deccan i Indien pågick samtidigt, men modeller visar att de inte räckte.", "Hur stor del vulkanerna hade är den fråga som ännu diskuteras."],
    ["The asteroid at Chicxulub. The Deccan volcanoes in India were active at the time, but models show that they were not enough.", "How large a part the volcanoes played is the question still debated."]],
];
