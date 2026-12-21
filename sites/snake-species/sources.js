// Every source used on the page. Pure data: [id, title, publisher, url, year?]. Most could only be
// read as search excerpts (see the note on the page); the ones in READ were read as abstract or
// full text through PubMed.
const LONG = "https://www.ne.se/uppslagsverk/encyklopedi/l%C3%A5ng/";
const ne = (id, word, path = word) => [id, word, "Nationalencyklopedin (NE)", LONG + encodeURIComponent(path)];
const neAt = (id, word, path) => [id, word, "Nationalencyklopedin (NE)", `https://www.ne.se/uppslagsverk/encyklopedi/${path}`];
const adw = (id, page) => [id, page.replaceAll("_", " "), "Animal Diversity Web, University of Michigan", `https://animaldiversity.org/accounts/${page}/`];
const adwInfo = (id, page) => [id, page.replaceAll("_", " "), "Animal Diversity Web, University of Michigan", `https://animaldiversity.org/site/accounts/information/${page}.html`];
const wiki = (id, title) => [id, title, "Wikipedia", `https://en.wikipedia.org/wiki/${title.replaceAll(" ", "_")}`];

const ROWS = [
  // First aid and snakebite
  ["1177-huggorm", "Huggormsbett", "1177.se", "https://www.1177.se/olyckor--skador/bett-stick-och-vaxter/huggormsbett"],
  ["krisinfo", "Poisoning", "Krisinformation.se", "https://www.krisinformation.se/en/hazards-and-risks/injuries/poisoning/"],
  ["gic", "In English", "Giftinformationscentralen (Swedish Poisons Information Centre)", "https://giftinformation.se/servicemeny/in-english/"],
  ["who-facts", "Snakebite envenoming (fact sheet)", "World Health Organization (WHO)", "https://www.who.int/en/news-room/fact-sheets/detail/snakebite-envenoming"],
  ["who-treatment", "Snakebite envenoming: treatment", "World Health Organization (WHO)", "https://www.who.int/teams/control-of-neglected-tropical-diseases/snakebite-envenoming/treatment"],
  ["who-strategy", "WHO launches global strategy for prevention and control of snakebite envenoming", "World Health Organization (WHO)", "https://www.who.int/news/item/23-05-2019-who-launches-global-strategy-for-prevention-and-control-of-snanebite-envenoming", 2019],
  ["niosh", "Venomous snakes: symptoms and first aid", "CDC/NIOSH", "https://www.cdc.gov/niosh/topics/snakes/symptoms.html"],
  ["msd", "Snakebites", "MSD Manual", "https://www.msdmanuals.com/en-kr/home/injuries-and-poisoning/bites-and-stings/snakebites"],
  ["livescience-bitten", "What to do if you are bitten by a snake", "Live Science", "https://www.livescience.com/65614-what-if-bitten-by-snake.html"],
  ["lervik", "Clinical and biochemical changes in 53 Swedish dogs bitten by the European adder, Vipera berus", "Acta Veterinaria Scandinavica, via PubMed", "https://doi.org/10.1186/1751-0147-52-26", 2010],
  ["medicina", "Venomous snakebites", "Medicina (Kaunas) 47(8), via PubMed", "https://pubmed.ncbi.nlm.nih.gov/22123554/", 2011],
  ["mittendorf", "Anaphylaxis as probable cause of death in a rare case of fatal Vipera berus bite", "Forensic Science, Medicine and Pathology, via PubMed", "https://doi.org/10.1007/s12024-023-00776-2", 2024],
  ["birkun", "World practices of non-medical help for snakebites: a scoping review", "Transactions of the Royal Society of Tropical Medicine and Hygiene, via PubMed", "https://doi.org/10.1093/trstmh/traf131", 2026],
  // Sweden
  ["nvv-orm", "Orm på tomten", "Naturvårdsverket (Swedish Environmental Protection Agency)", "https://www.naturvardsverket.se/amnesomraden/arter-och-artskydd/rad-om-vilda-djur/orm-pa-tomten"],
  ["sfs", "Artskyddsförordning (2007:845)", "Sveriges riksdag", "https://data.riksdagen.se/dokument/sfs-2007-845.text", 2007],
  ["gov-2026", "Nationell fridlysning – beslut om ändrade bestämmelser och ny artlista", "Regeringen", "https://www.regeringen.se/pressmeddelanden/2026/07/nationell-fridlysning--beslut-om-andrade-bestammelser-och-ny-artlista/", 2026],
  ["nvv-art17", "Grod- och kräldjur (Article 17 reporting)", "Naturvårdsverket", "https://www.naturvardsverket.se/amnesomraden/biologisk-mangfald/vart-arbete-med-biologisk-mangfald/rapportering-av-status-for-arter-och-livsmiljotyper/arter/grod--och-kraldjur/"],
  ["nvv-kingsnake", "Kedjekungssnok", "Naturvårdsverket", "https://www.naturvardsverket.se/amnesomraden/invasiva-frammande-arter/forbjudna-invasiva-frammande-arter/djur-som-ej-ar-etablerade/kedjekungssnok/"],
  ["nylander", "Black adders (Vipera berus)", "J. A. A. Nylander", "https://www.abc.se/~nylander/abc.se/pdf/Nylander_2022c.pdf", 2022],
  ["tv4-orm", "Huggorm eller snok? Så känner du igen Sveriges ormar", "TV4", "https://www.tv4.se/artikel/6QNC8xA13PRIIKyPl6DPXL/huggorm-eller-snok-sa-kaenner-du-igen-sveriges-ormar"],
  ["lowenborg", "Agricultural by-products provide critical habitat components for cold-climate populations of an oviparous snake (Natrix natrix)", "Biodiversity and Conservation", "https://doi.org/10.1007/s10531-012-0308-0", 2012],
  // Swedish names and overviews
  ne("ne-ormar", "ormar"), ne("ne-huggorm", "huggorm"), ne("ne-snok", "snok"), ne("ne-hasselsnok", "hasselsnok"),
  neAt("ne-sandhuggorm", "sandhuggorm", "article/sandhuggorm"), ne("ne-aspisvipera", "aspisvipera"), ne("ne-kungskobra", "kobror"), neAt("ne-glasogonorm", "glasögonorm", "article/glas%C3%B6gonorm"),
  ne("ne-spottkobra", "spottkobra"), ne("ne-svart-mamba", "svart mamba", "svart-mamba"), ne("ne-taipan", "taipan"), ne("ne-dodsorm", "dödsorm"),
  ne("ne-sandrasselorm", "sandrasselorm"), ne("ne-russells", "Russells huggorm", "russells-huggorm"), ne("ne-kraiter", "kraiter", "bungarus"), ne("ne-puffadder", "puffadder"),
  neAt("ne-gabonhuggorm", "gabonhuggorm", "adult/gabonhuggorm"), ne("ne-boomslang", "boomslang"), ne("ne-diamantskallerormar", "diamantskallerormar"), ne("ne-sidvindare", "sidvindare"),
  ne("ne-korallormar", "korallormar"), ne("ne-buskmastare", "buskmästare", "lachesis"), ne("ne-lansormar", "lansormar"), ne("ne-palmhuggormar", "palmhuggormar"),
  ne("ne-pelamid", "tvåfärgad havsorm (pelamid)", "tvåfärgad-havsorm"), neAt("ne-vattenmockasin", "vattenmockasin", "adult/vattenmockasin"), ne("ne-eskulapsnok", "eskulapsnok"), ne("ne-odlesnok", "ödlesnok"),
  ne("ne-natpyton", "nätpyton"), ne("ne-anakonda", "anakonda"), ne("ne-kungspyton", "kungspyton"), ne("ne-kungsboa", "kungsboa"), ne("ne-mjolksnok", "mjölksnok"),
  ne("ne-strumpebandssnokar", "strumpebandssnokar"), ne("ne-svinsnokar", "svinsnokar"), ne("ne-aggsnokar", "äggsnokar"), ne("ne-paradissnokar", "paradissnokar"),
  ne("ne-maskormar", "maskormar"), ne("ne-vartormar", "vårtormar"),
  // Animal Diversity Web
  adw("adw-vipera-berus", "Vipera_berus"), adwInfo("adw-ophiophagus", "Ophiophagus_hannah"), adw("adw-naja-naja", "Naja_naja"), adw("adw-polylepis", "Dendroaspis_polylepis"),
  adw("adw-bitis-arietans", "Bitis_arietans"), adw("adw-bitis-gabonica", "Bitis_gabonica"), adw("adw-atrox", "Crotalus_atrox"), adw("adw-cerastes", "Crotalus_cerastes"),
  adw("adw-micrurus", "Micrurus_fulvius"), adw("adw-lachesis", "Lachesis_muta"), adw("adw-asper", "Bothrops_asper"), adw("adw-bothriechis", "Bothriechis_schlegelii"),
  adw("adw-pelamis", "Pelamis_platura"), adw("adw-laticauda", "Laticauda_colubrina"), adw("adw-piscivorus", "Agkistrodon_piscivorus"), adw("adw-eunectes", "Eunectes_murinus"),
  adw("adw-reticulatus", "Python_reticulatus"), adwInfo("adw-regius", "Python_regius"), adw("adw-corallus", "Corallus_caninus"), adw("adw-guttatus", "Pantherophis_guttatus"),
  adw("adw-sirtalis", "Thamnophis_sirtalis"), adw("adw-viridis", "Morelia_viridis"), adw("adw-irregularis", "Boiga_irregularis"), adw("adw-acrochordus", "Acrochordus_javanicus"),
  // Zoos, museums, agencies and research
  ["woodland-adder", "Adder", "Woodland Trust", "https://www.woodlandtrust.org.uk/trees-woods-and-wildlife/animals/reptiles-and-amphibians/adder/"],
  ["rdb-ammodytes", "Vipera ammodytes", "The Reptile Database", "https://reptile-database.reptarium.cz/Vipera/ammodytes"],
  ["redlist-mk-ammodytes", "Vipera ammodytes", "National Red List of North Macedonia", "https://redlist.moepp.gov.mk/?p=3360"],
  ["redlist-mk-tessellata", "Natrix tessellata", "National Red List of North Macedonia", "https://redlist.moepp.gov.mk/?p=3342"],
  ["natgeo-king-cobra", "King cobra", "National Geographic", "https://www.nationalgeographic.com/animals/reptiles/facts/king-cobra"],
  ["natgeo-indian-cobra", "Indian cobra", "National Geographic", "https://www.nationalgeographic.com/animals/reptiles/facts/indian-cobra"],
  ["natgeo-black-mamba", "Black mamba", "National Geographic", "https://www.nationalgeographic.com/animals/reptiles/facts/black-mamba"],
  ["natgeo-coral", "Eastern coral snake", "National Geographic", "https://www.nationalgeographic.com/animals/reptiles/facts/eastern-coral-snake"],
  ["indiaenv-king-cobra", "Now king cobra on 'endangered' list (IUCN Red List update)", "India Environment Portal", "https://www.indiaenvironmentportal.org.in/news-clippings/now-king-cobra-on-endangered-list", 2012],
  ["animalia-nigricollis", "Black-necked spitting cobra", "Animalia", "https://animalia.bio/black-necked-spitting-cobra"],
  ["sanbi-black-mamba", "Black mamba", "South African National Biodiversity Institute (SANBI)", "https://www.sanbi.org/animal-of-the-week/black-mamba/"],
  ["sanbi-puff-adder", "Puff adder", "South African National Biodiversity Institute (SANBI)", "https://www.sanbi.org/animal-of-the-week/puff-adder/"],
  ["snl-gronn-mamba", "Østlig grønn mamba", "Store norske leksikon", "https://snl.no/%C3%B8stlig_gr%C3%B8nn_mamba"],
  ["am-inland-taipan", "Inland Taipan", "Australian Museum", "https://australian.museum/learn/animals/reptiles/inland-taipan/"],
  ["am-coastal-taipan", "Coastal Taipan", "Australian Museum", "https://australian.museum/learn/animals/reptiles/coastal-taipan/"],
  ["am-brown-snake", "Eastern Brown Snake", "Australian Museum", "https://australian.museum/learn/animals/reptiles/eastern-brown-snake/"],
  ["am-tiger-snake", "Tiger Snake", "Australian Museum", "https://australian.museum/learn/animals/reptiles/tiger-snake/"],
  ["am-death-adder", "Common Death Adder", "Australian Museum", "https://australian.museum/common-death-adder"],
  ["am-yellow-sea", "Yellow-bellied Sea Snake", "Australian Museum", "https://australian.museum/learn/animals/reptiles/yellow-bellied-sea-snake/"],
  ["am-diamond", "Diamond Python", "Australian Museum", "https://australian.museum/learn/animals/reptiles/diamond-python/"],
  ["unimelb-deaths", "Fatal snake bites in Australia: facts, stats and stories", "University of Melbourne", "https://www.unimelb.edu.au/newsroom/news/2017/march/fatal-snake-bites-in-australia-facts-stats-and-stories", 2017],
  ["perth-death-adder", "Death adder", "Perth Zoo", "https://perthzoo.wa.gov.au/animal/death-adder"],
  ["lex-tigerslange", "Tigerslange", "Lex (Danish encyclopedia)", "https://lex.dk/tigerslange"],
  ["dw-echis", "Saw-scaled viper", "BBC Discover Wildlife", "https://www.discoverwildlife.com/animal-facts/reptiles/saw-scaled-viper"],
  ["dw-boomslang", "Boomslang", "BBC Discover Wildlife", "https://www.discoverwildlife.com/animal-facts/reptiles/boomslang-snake"],
  ["dw-grass-snake", "Grass snakes", "BBC Discover Wildlife", "https://www.discoverwildlife.com/animal-facts/reptiles/grass-snakes"],
  ["pmc-india", "Snakebite in India (research article)", "PubMed Central", "https://pmc.ncbi.nlm.nih.gov/articles/PMC7993602/"],
  ["krait-clutch", "Common krait clutch in captivity", "Reptiles & Amphibians", "https://journals.ku.edu/reptilesandamphibians/article/download/22337/20378/73209", 2024],
  ["nzp-edb", "Eastern diamondback rattlesnake", "Smithsonian's National Zoo", "https://nationalzoo.si.edu/animals/eastern-diamondback-rattlesnake"],
  ["nzp-copperhead", "Northern copperhead", "Smithsonian's National Zoo", "https://nationalzoo.si.edu/node/6855"],
  ["nzp-anaconda", "Green anaconda", "Smithsonian's National Zoo", "https://nationalzoo.si.edu/node/6847"],
  ["nzp-boa", "Boa constrictor", "Smithsonian's National Zoo", "https://nationalzoo.si.edu/animals/boa-constrictor"],
  ["nzp-burmese", "Burmese python", "Smithsonian's National Zoo", "https://nationalzoo.si.edu/animals/burmese-rock-python"],
  ["nzp-move", "How do snakes move without legs?", "Smithsonian's National Zoo", "https://nationalzoo.si.edu/news/news/how-do-snakes-move-without-legs"],
  ["desertmuseum", "Rattlesnakes", "Arizona-Sonora Desert Museum", "https://www.desertmuseum.org/books/nhsd_rattlesnakes3.php"],
  ["nps-sidewinder", "Sidewinder", "US National Park Service", "https://home.nps.gov/deva/learn/nature/sidewinder.htm"],
  ["uga-coral", "Eastern coral snake", "Savannah River Ecology Laboratory, University of Georgia", "https://srelherp.uga.edu/snakes/eastern-coral-snake"],
  ["uga-cottonmouth", "Cottonmouth (water moccasin)", "Savannah River Ecology Laboratory, University of Georgia", "https://srelherp.uga.edu/snakes/cottonmouth-water-moccasin/"],
  ["gibbons-dorcas", "Defensive behavior of cottonmouths (Agkistrodon piscivorus) toward humans", "Copeia 2002(1)", "https://doi.org/10.1643/0045-8511(2002)002[0195:DBOCAP]2.0.CO;2", 2002],
  ["lazoo-bushmaster", "South American bushmaster", "Los Angeles Zoo", "https://lazoo.org/explore-your-zoo/our-animals/reptiles/south-american-bushmaster/"],
  ["pmc-asper", "Bothrops asper (research article)", "PubMed Central", "https://pmc.ncbi.nlm.nih.gov/articles/PMC9921990/"],
  ["icp-bothriechis", "Bothriechis schlegelii", "Instituto Clodomiro Picado, University of Costa Rica", "https://icp.ucr.ac.cr/en/information-and-materials/venomous-snakes-costa-rica/bothriechis-schlegelii"],
  ["nparks-laticauda", "Laticauda colubrina", "National Parks Board, Singapore", "https://www.nparks.gov.sg/florafaunaweb/fauna/2/4/247"],
  ["nparks-paradisi", "Chrysopelea paradisi", "National Parks Board, Singapore", "https://www.nparks.gov.sg/florafaunaweb/fauna/8/3/832"],
  ["nparks-ahaetulla", "Oriental whip snake", "National Parks Board, Singapore", "https://nparks.gov.sg/nparksbuzz/jan-issue-2021/facts/oriental-whip-snake", 2021],
  ["hku-ahaetulla", "Ahaetulla prasina", "University of Hong Kong", "https://biosch.hku.hk/ecology/hkreptiles/snake/Ahaetulla_prasina.html"],
  ["hifumi", "Rhabdophis tigrinus (Yamakagashi) Bites in Japan Over the Last 50 Years: A Retrospective Survey", "Frontiers in Public Health, via PubMed", "https://doi.org/10.3389/fpubh.2021.775458", 2022],
  ["pmc-rhabdophis", "Dietary sequestration of defensive steroids in Rhabdophis tigrinus", "PNAS / PubMed Central", "https://pmc.ncbi.nlm.nih.gov/articles/PMC1892995/", 2007],
  ["wildlifeonline-smooth", "Smooth snake", "Wildlife Online", "https://www.wildlifeonline.me.uk/animals/species/smooth-snake"],
  ["coe-aesculapian", "Aesculapian snake action plan", "Council of Europe", "https://rm.coe.int/16807464d6", 2005],
  ["pmc-malpolon", "Malpolon monspessulanus envenomation (research article)", "PubMed Central", "https://pmc.ncbi.nlm.nih.gov/articles/PMC9201006/"],
  ["gwr-anaconda", "Heaviest snake", "Guinness World Records", "https://www.guinnessworldrecords.com/world-records/70277-heaviest-species-of-snake"],
  ["gwr-wild", "Indonesian python is the longest measured wild snake", "Guinness World Records", "https://www.guinnessworldrecords.com/news/2026/2/indonesian-python-makes-gwr-hissstory-as-the-longest-measured-wild-snake", 2026],
  ["npr-burmese", "A record-breaking Burmese python caught in Florida", "NPR", "https://www.npr.org/2023/07/13/1187497592", 2023],
  ["fof-python", "Frigivna pytonormar hotar Floridas natur", "Forskning & Framsteg", "https://fof.se/artikel/frigivna-pytonormar-hotar-floridas-natur/"],
  ["fof-guam", "Värktablett blir ormgift", "Forskning & Framsteg", "https://fof.se/artikel/2003/1/varktablett-blir-ormgift/", 2003],
  ["repfocus-boa", "IUCN Red List assessments: Boa", "RepFocus", "https://repfocus.dk/IUCN/Boa.html"],
  ["fm-corn", "Red cornsnake", "Florida Museum of Natural History", "https://www.floridamuseum.ufl.edu/florida-snake-id/snake/red-cornsnake/"],
  ["fm-kingsnake", "Eastern kingsnake", "Florida Museum of Natural History", "https://www.floridamuseum.ufl.edu/florida-snake-id/snake/eastern-kingsnake/"],
  ["fm-hognose", "Eastern hog-nosed snake", "Florida Museum of Natural History", "https://www.floridamuseum.ufl.edu/florida-snake-id/snake/eastern-hog-nosed-snake/"],
  ["pmc-kingsnake", "Kingsnakes and pit viper venom (research article)", "PubMed Central", "https://pmc.ncbi.nlm.nih.gov/articles/PMC6451346/"],
  ["mdc-milksnake", "Eastern milksnake", "Missouri Department of Conservation", "https://mdc.mo.gov/discover-nature/field-guide/eastern-milksnake"],
  ["mdc-hognose", "Eastern hog-nosed snake", "Missouri Department of Conservation", "https://mdc.mo.gov/discover-nature/field-guide/eastern-hog-nosed-snake"],
  ["vumc-garter", "Are garter snakes venomous?", "Vanderbilt University Medical Center, poison control", "https://www.vumc.org/poison-control/index.php/node/583", 2009],
  ["asi-dasypeltis", "Common egg-eater", "African Snakebite Institute", "https://www.africansnakebiteinstitute.com/snake/african-snake-common-egg-eater/"],
  ["nature-flying", "Gliding flight in the paradise tree snake", "Nature", "https://www.nature.com/articles/418603a", 2002],
  ["malmo-viridis", "Grön trädpyton", "Malmö stad, Akvariet", "https://malmo.se/Uppleva-och-gora/Konst-och-museer/Malmo-museum/Akvariet/Vara-djur/Gron-tradpyton.html"],
  ["pbs-carlae", "World's smallest-known snake slithers its way into rediscovery", "PBS NewsHour", "https://www.pbs.org/newshour/science/worlds-smallest-known-snake-slithers-its-way-into-rediscovery-in-aha-moment-for-scientists", 2025],
  ["belfast-mangrove", "Mangrove snake", "Belfast Zoo", "https://www.belfastcity.gov.uk/zoo/our-animals/reptiles/mangrove-snake"],
  ["usgs-faq-bts", "What is a brown treesnake?", "US Geological Survey (USGS)", "https://www.usgs.gov/faqs/what-brown-treesnake"],
  ["rodda-savidge", "Biology and Impacts of Pacific Island Invasive Species: Boiga irregularis", "Pacific Science 61(3)", "https://doi.org/10.2984/1534-6188(2007)61[307:BAIOPI]2.0.CO;2", 2007],
  ["fws-indigo", "Eastern indigo snake", "US Fish and Wildlife Service", "https://www.fws.gov/species/eastern-indigo-snake-drymarchon-couperi"],
  ["ifas-indigo", "Eastern indigo snake", "University of Florida, IFAS", "https://ask.ifas.ufl.edu/publication/UW475"],
  // Facts and myths
  ["rdb-stat", "Species statistics", "The Reptile Database", "https://www.reptile-database.com/db-info/SpeciesStat.html", 2026],
  ["tongue", "Explainer: why do snakes flick their tongues?", "The Conversation", "https://theconversation.com/explainer-why-do-snakes-flick-their-tongues-29935", 2014],
  ["gracheva", "Molecular basis of infrared detection by snakes", "Nature", "https://www.nature.com/articles/nature08943", 2010],
  ["jayne", "What defines different modes of snake locomotion?", "Integrative and Comparative Biology / PubMed Central", "https://pmc.ncbi.nlm.nih.gov/articles/PMC7391877/", 2020],
  ["ls-swallow", "How do snakes swallow large animals?", "Live Science", "https://www.livescience.com/32096-how-do-snakes-swallow-large-animals.html"],
  ["shedding", "Snake shedding", "WikiVet", "https://en.wikivet.net/Snake_Shedding"],
  ["boback", "Snake constriction rapidly induces circulatory arrest in rats", "Journal of Experimental Biology 218(14)", "https://cob.silverchair.com/jeb/article/218/14/2279/14389/Snake-constriction-rapidly-induces-circulatory", 2015],
  ["nhm-venom", "Bite or be bitten: venom and poison", "Natural History Museum, London", "https://www.nhm.ac.uk/discover/bite-or-be-bitten.html"],
  ["uq-hearing", "Snakes can hear more than you think", "University of Queensland", "https://news.uq.edu.au/2023-02-15-snakes-can-hear-more-you-think", 2023],
  ["llu-baby", "Myth defanged: baby rattlesnake bites aren't more dangerous", "Loma Linda University Health", "https://news.llu.edu/research/myth-defanged-baby-rattlesnake-bites-arent-more-dangerous-bites-adult-rattlesnakes", 2026],
  ["rm-rhyme", "Herp queries: red touch yellow doesn't always work", "Reptiles Magazine", "https://reptilesmagazine.com/herp-queries-red-touch-yellow-kill-a-fellow-doesnt-always-work/"],
  ["ag-heads", "Identifying venomous snakes", "Africa Geographic", "https://africageographic.com/stories/identifying-venomous-snakes/"],
  ["smithsonian-dead", "Why rattlesnakes are just as dangerous dead or alive", "Smithsonian Magazine", "https://www.smithsonianmag.com/smart-news/why-rattlesnakes-are-just-dangerous-dead-or-alive-180969284/", 2018],
  ["cornell-seeds", "Snakes act as 'ecosystem engineers' in seed dispersal", "Cornell University", "https://news.cornell.edu/node/294401"],
  ["ksu-benefit", "Snakes benefit the ecosystem", "Kansas State University", "https://www.ksre.k-state.edu/news/stories/2023/08/wildlife-snakes-benefit-the-ecosystem.html", 2023],
  // Wikipedia, where nothing better could be found
  wiki("wiki-ammodytes", "Vipera ammodytes"), wiki("wiki-aspis", "Vipera aspis"), wiki("wiki-nigricollis", "Black-necked spitting cobra"), wiki("wiki-angusticeps", "Eastern green mamba"),
  wiki("wiki-tiger-snake", "Tiger snake"), wiki("wiki-echis", "Echis carinatus"), wiki("wiki-daboia", "Russell's viper"), wiki("wiki-krait", "Common krait"),
  wiki("wiki-boomslang", "Boomslang"), wiki("wiki-copperhead", "Eastern copperhead"), wiki("wiki-grass-snake", "Grass snake"), wiki("wiki-smooth-snake", "Smooth snake"),
  wiki("wiki-aesculapian", "Aesculapian snake"), wiki("wiki-dice-snake", "Dice snake"), wiki("wiki-malpolon", "Malpolon monspessulanus"), wiki("wiki-ball-python", "Ball python"),
  wiki("wiki-garter", "Common garter snake"), wiki("wiki-dasypeltis", "Dasypeltis scabra"), wiki("wiki-paradisi", "Chrysopelea paradisi"), wiki("wiki-braminus", "Indotyphlops braminus"),
  wiki("wiki-spilota", "Morelia spilota"), wiki("wiki-carlae", "Barbados threadsnake"), wiki("wiki-dendrophila", "Boiga dendrophila"), wiki("wiki-acrochordus", "Elephant trunk snake"),
];

/** Read as abstract or full text (PubMed); the others were seen as search excerpts. */
export const READ = Object.freeze(["medicina", "mittendorf", "birkun", "hifumi", "lervik"]);

export const SOURCES = Object.freeze(ROWS.map(([id, title, publisher, url, year = null]) => Object.freeze({ id, title, publisher, url, year })));
export const SOURCE_IDS = Object.freeze(SOURCES.map((x) => x.id));
const BY_ID = new Map(SOURCES.map((x) => [x.id, x]));
export const getSource = (id) => BY_ID.get(id) ?? null;

/** Only plain https links are ever put on the page. */
export function isSafeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}
