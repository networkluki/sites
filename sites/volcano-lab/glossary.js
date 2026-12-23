// The glossary. Pure data: [id, English term, English text, Swedish term, Swedish text].
const ROWS = [
  ["ash", "volcanic ash", "Pieces of rock, mineral and glass smaller than 2 mm. It does not burn and does not dissolve in water.", "vulkanisk aska", "Bitar av sten, mineral och glas som är mindre än 2 mm. Den brinner inte och löser sig inte i vatten."],
  ["aerosol", "sulphate aerosol", "Tiny droplets of sulphuric acid that form from sulphur dioxide and reflect sunlight.", "sulfataerosol", "Mycket små droppar av svavelsyra som bildas av svaveldioxid och reflekterar solljus."],
  ["andesite", "andesite", "Rock with 52–63 % silica, common in volcanoes above sinking plates.", "andesit", "Bergart med 52–63 % kiseldioxid, vanlig i vulkaner ovanför plattor som sjunker."],
  ["basalt", "basalt", "Dark rock with less than 52 % silica. As magma it is hot and runny.", "basalt", "Mörk bergart med mindre än 52 % kiseldioxid. Som magma är den het och lättflytande."],
  ["bomb", "volcanic bomb", "A piece of lava larger than 64 mm that was thrown out while soft.", "vulkanisk bomb", "En lavaklump större än 64 mm som kastats ut medan den var mjuk."],
  ["caldera", "caldera", "A large hollow that forms when the ground sinks into an emptied magma chamber.", "kaldera", "En stor sänka som bildas när marken sjunker ner i en tömd magmakammare."],
  ["chamber", "magma chamber", "A volume of melt and crystals in the crust, usually some kilometres down.", "magmakammare", "Ett område med smälta och kristaller i jordskorpan, oftast några kilometer ner."],
  ["cinder", "cinder cone", "A small steep cone of loose lava pieces around a vent.", "askkon", "En liten brant kon av lösa lavabitar runt en öppning."],
  ["column", "eruption column", "The mixture of gas, ash and heated air that rises above the vent. Also called the plume.", "utbrottspelare", "Blandningen av gas, aska och uppvärmd luft som stiger över öppningen. Kallas också askpelare eller plym."],
  ["conduit", "conduit", "The passage that magma follows up to the surface.", "magmakanal", "Den väg som magman tar upp till ytan."],
  ["crater", "crater", "The hollow around a vent, made by explosions or collapse.", "krater", "Gropen runt en öppning, bildad av explosioner eller ras."],
  ["dacite", "dacite", "Light rock with about 63–69 % silica. Typical of large explosive eruptions.", "dacit", "Ljus bergart med ungefär 63–69 % kiseldioxid. Typisk för stora explosiva utbrott."],
  ["dome", "lava dome", "A heap of lava too sticky to flow away.", "lavadom", "En hög av lava som är för seg för att rinna i väg."],
  ["dre", "dense-rock equivalent (DRE)", "An eruption's volume counted as solid rock, without the air between and inside the grains.", "volym som tät bergart (DRE)", "Utbrottets volym räknad som massivt berg, utan luften i och mellan kornen."],
  ["fissure", "fissure eruption", "An eruption along a crack, often several kilometres long.", "sprickutbrott", "Ett utbrott längs en spricka, ofta flera kilometer lång."],
  ["fragmentation", "fragmentation", "The moment when magma with bubbles becomes gas with pieces of magma in it.", "fragmentering", "När magma med bubblor övergår till gas med bitar av magma i."],
  ["hawaiian", "Hawaiian eruption", "Runny lava in fountains and flows.", "hawaiiskt utbrott", "Lättflytande lava i fontäner och strömmar."],
  ["hotspot", "hotspot", "A place where unusually hot mantle rises and feeds volcanoes, also far from the plate edges.", "hetfläck", "En plats där ovanligt het mantel stiger och matar vulkaner, även långt från plattgränser."],
  ["lahar", "lahar", "A mudflow of water, ash and stones from a volcano. It can come during an eruption or years after it.", "lahar (slamström)", "En ström av vatten, aska och sten från en vulkan. Den kan komma under utbrottet eller flera år senare."],
  ["lava", "lava", "Magma that has reached the surface.", "lava", "Magma som har nått ytan."],
  ["magma", "magma", "Molten rock under the ground, with crystals and dissolved gases.", "magma", "Smält berg under marken, med kristaller och lösta gaser."],
  ["phreatic", "phreatic eruption", "A steam explosion in which no new magma comes out.", "freatiskt utbrott", "En ångexplosion där ingen ny magma kommer upp."],
  ["phreatomagmatic", "phreatomagmatic eruption", "An eruption in which magma meets water and is blown to fine ash.", "freatomagmatiskt utbrott", "Ett utbrott där magma möter vatten och sprängs till fin aska."],
  ["pillow", "pillow lava", "Rounded lumps of lava formed under water.", "kuddlava", "Rundade klumpar av lava som bildats under vatten."],
  ["plinian", "Plinian eruption", "A steady, very powerful eruption with a column of 20 km or more.", "pliniskt utbrott", "Ett ihållande och mycket kraftigt utbrott med en pelare på 20 km eller mer."],
  ["pumice", "pumice", "Frozen magma froth, so light that it often floats.", "pimpsten", "Stelnat magmaskum, så lätt att det ofta flyter."],
  ["pyroclastic", "pyroclastic flow", "A hot avalanche of gas, ash and stones that hugs the ground. Cannot be outrun.", "pyroklastiskt flöde (askflöde)", "En het lavin av gas, aska och sten längs marken. Den går inte att springa ifrån."],
  ["rhyolite", "rhyolite", "Light rock with more than 69 % silica. As magma extremely sticky.", "ryolit", "Ljus bergart med mer än 69 % kiseldioxid. Som magma extremt seg."],
  ["shield", "shield volcano", "A wide, gently sloping volcano built by runny lava.", "sköldvulkan", "En bred och flack vulkan som byggts upp av lättflytande lava."],
  ["silica", "silica (SiO₂)", "Silicon and oxygen, the main ingredient of most magma. More of it makes magma stickier.", "kiseldioxid (SiO₂)", "Kisel och syre, huvudingrediensen i de flesta magmor. Ju mer, desto segare magma."],
  ["stratosphere", "stratosphere", "The layer of air above the weather, from about 10–17 km up to 50 km.", "stratosfären", "Luftlagret ovanför vädret, från ungefär 10–17 km upp till 50 km."],
  ["strato", "stratovolcano", "A steep volcano built of layers of lava and ash.", "stratovulkan", "En brant vulkan uppbyggd av lager av lava och aska."],
  ["strombolian", "Strombolian eruption", "Separate bursts when large gas bubbles break at the surface.", "strombolianskt utbrott", "Enskilda smällar när stora gasbubblor spricker vid ytan."],
  ["tephra", "tephra", "Everything an eruption throws into the air, from dust to blocks.", "tefra", "Allt som ett utbrott kastar upp i luften, från damm till block."],
  ["tremor", "volcanic tremor", "A steady shaking of the ground from moving magma or gas.", "vulkaniskt tremor", "En ihållande skakning i marken från magma eller gas i rörelse."],
  ["unrest", "volcanic unrest", "Measurements that differ clearly from the volcano's normal state.", "vulkanisk oro", "Mätvärden som tydligt skiljer sig från vulkanens normala tillstånd."],
  ["vei", "volcanic explosivity index (VEI)", "A scale from 0 to 8, mostly based on the volume of ash and pumice.", "vulkaniskt explosivitetsindex (VEI)", "En skala från 0 till 8 som mest bygger på volymen aska och pimpsten."],
  ["viscosity", "viscosity", "How sticky something is. Measured in pascal seconds (Pa·s): water 0.001, honey about 10, rhyolite up to billions and more.", "viskositet", "Hur trögflytande något är. Mäts i pascalsekunder (Pa·s): vatten 0,001, honung ungefär 10, ryolit upp till miljarder och mer."],
  ["vulcanian", "Vulcanian eruption", "Short, violent explosions that throw out a hardened plug.", "vulkanianskt utbrott", "Korta, våldsamma explosioner som kastar ut en stelnad propp."],
];
export const TERMS = Object.freeze(ROWS.map(([id, en, enText, sv, svText]) => Object.freeze({ id, en: Object.freeze({ term: en, text: enText }), sv: Object.freeze({ term: sv, text: svText }) })));

/** The terms that contain the search words, in the language's own order. */
export function searchTerms(query, lang) {
  const words = String(query ?? "").toLowerCase().trim().slice(0, 60);
  return TERMS.filter((t) => !words || `${t[lang].term} ${t[lang].text}`.toLowerCase().includes(words)).sort((a, b) => a[lang].term.localeCompare(b[lang].term, lang));
}
