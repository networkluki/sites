// Every figure the page presents as a fact, with its unit, year, source and kind.
// kind: "count" (counted or registered by the source), "estimate" (a sample survey, model or
// rounded estimate, which is what most forest statistics are), "projection" (a forecast) or
// "target" (an official goal, not a measurement).
// Labels and unit words are in text-en.js / text-sv.js; numbers are formatted by format.js.

export const SOURCES = [
  // SLU Riksskogstaxeringen (the Swedish National Forest Inventory)
  { id: "slu-all-land", publisher: "SLU Riksskogstaxeringen", title: "The latest statistics: All land", url: "https://www.slu.se/en/about-slu/organisation/departments/forest-resource-management/miljoanalys/nfi/our-data/the-latest-statistics/all-land/", date: "2026" },
  { id: "slu-productive", publisher: "SLU Riksskogstaxeringen", title: "The latest statistics: Productive forest land", url: "https://www.slu.se/en/about-slu/organisation/departments/forest-resource-management/miljoanalys/nfi/our-data/the-latest-statistics/productive-forest-land/", date: "2026" },
  { id: "slu-productive-sv", publisher: "SLU Riksskogstaxeringen", title: "Senaste statistiken: Produktiv skogsmark", url: "https://www.slu.se/om-slu/organisation/institutioner/skoglig-resurshushallning/miljoanalys/riksskogstaxeringen/vara-data/senaste-statistiken/produktiv-skogsmark/", date: "2026" },
  { id: "slu-felling", publisher: "SLU Riksskogstaxeringen", title: "Senaste statistiken: Avverkning", url: "https://www.slu.se/om-slu/organisation/institutioner/skoglig-resurshushallning/miljoanalys/riksskogstaxeringen/vara-data/senaste-statistiken/avverkning/", date: "2026" },
  { id: "slu-news-2026", publisher: "SLU", title: "Mer virke i svenska skogen enligt ny officiell statistik (Skogsdata 2026)", url: "https://www.slu.se/nyheter/2026/05/mer-virke-i-svenska-skogen-enligt-ny-officiell-statistik/", date: "2026-05-27" },
  { id: "skogsdata-2026", publisher: "SLU Riksskogstaxeringen", title: "Skogsdata 2026 (official statistics, PDF)", url: "https://www.slu.se/globalassets/slu.se/om-slu/organisation/institutioner/skoglig-resurshushallning/riksskogstaxeringen/dokument/skogsdata/skogsdata_2026_web.pdf", date: "2026-05" },
  { id: "slu-nfi-100", publisher: "SLU", title: "Riksskogstaxeringen 75 år (history of the national forest inventory, PDF)", url: "https://www.slu.se/globalassets/ew/org/centrb/rt/dokument/arsskrift-1999-s-20-37-g-von-segebaden-riksskogstaxeringen-75-ar.pdf", date: "1999" },
  // Land use
  { id: "scb-landuse-2020", publisher: "SCB", title: "Markanvändningen i Sverige 2020: table by county (hectares)", url: "https://www.scb.se/hitta-statistik/statistik-efter-amne/boende-bebyggelse-och-mark/markanvandning/markanvandningen-i-sverige/pong/tabell-och-diagram/markanvandningen-i-sverige/", date: "2022-09" },
  { id: "scb-marken", publisher: "SCB", title: "Marken i Sverige (Sverige i siffror)", url: "https://www.scb.se/hitta-statistik/sverige-i-siffror/miljo/marken-i-sverige/", date: "2023" },
  // Skogsstyrelsen
  { id: "sks-felling-2025", publisher: "Skogsstyrelsen", title: "Felling continued to decrease in 2025", url: "https://www.skogsstyrelsen.se/en/news/felling-continued-to-decrease-in-2025/", date: "2026" },
  { id: "sks-forecast-2026", publisher: "Skogsstyrelsen", title: "The felling is expected to decrease in 2026", url: "https://www.skogsstyrelsen.se/en/news/the-felling-is-expected-to-decrease-in-2026/", date: "2026-09-22" },
  { id: "sks-owners", publisher: "Skogsstyrelsen", title: "Fastigheter och ägare (statistics on properties and owners)", url: "https://www.skogsstyrelsen.se/statistik/fastighets--och-agarstruktur/", date: "2026" },
  { id: "sks-structure", publisher: "Skogsstyrelsen", title: "Rapport 2024/11: Strukturella förändringar i skogssektorn sedan 1993 (PDF)", url: "https://www.skogsstyrelsen.se/globalassets/om-oss/rapporter/rapporter-2024/rapport-2024-11-strukturella-forandringar-i-skogssektorn-sedan-1993.pdf", date: "2024" },
  { id: "sks-voluntary-2025", publisher: "Skogsstyrelsen", title: "Den certifierade arealen och de frivilliga avsättningarna har ökat under 2025", url: "https://www.skogsstyrelsen.se/nyhetslista/den-certifierade-arealen-och-de-frivilliga-avsattningarna-har-okat-under-2025/", date: "2026" },
  { id: "sks-damage-2025", publisher: "Skogsstyrelsen", title: "Rapport 2026/05: Skogsskador i Sverige 2025 (PDF)", url: "https://www.skogsstyrelsen.se/globalassets/om-oss/rapporter/rapporter-2026/rapport-2026-05-skogsskador-i-sverige-2025.pdf", date: "2026" },
  { id: "sks-zones", publisher: "Skogsstyrelsen", title: "Rapport 2020/4: Forest management in Sweden (PDF)", url: "https://www.skogsstyrelsen.se/globalassets/om-oss/rapporter/rapporter-20222021202020192018/rapport-2020-4-forest-management-in-sweden.pdf", date: "2020" },
  // Spruce bark beetle inventories (carried out by SLU for Skogsstyrelsen)
  { id: "beetle-2019", publisher: "Skogsstyrelsen", title: "Inventering: granbarkborrens angrepp fördubblades – har dödat 7 miljoner kubikmeter skog", url: "https://via.tt.se/pressmeddelande/3265077/inventering-granbarkborrens-angrepp-fordubblades---har-dodat-7-miljoner-kubikmeter-skog?publisherId=415163", date: "2019" },
  { id: "beetle-2021", publisher: "SLU / Skogsstyrelsen", title: "Skadorna av granbarkborre större än väntat – kvar på rekordhöga nivåer", url: "https://via.tt.se/pressmeddelande/3311681/skadorna-av-granbarkborre-storre-an-vantat-kvar-pa-rekordhoga-nivaer?publisherId=415163", date: "2021-11" },
  { id: "beetle-2022", publisher: "SLU", title: "Fem miljoner kubikmeter gran dödades av granbarkborren 2022", url: "https://internt.slu.se/nyheter-originalen/2022/12/fem-miljoner-kubikmeter-dodades-av-granbarkborren-2022/", date: "2022-12" },
  { id: "beetle-2024", publisher: "Skogsstyrelsen", title: "Granbarkborrens rekordangrepp över – kraftig minskning visar inventering", url: "https://via.tt.se/pressmeddelande/3722337/granbarkborrens-rekordangrepp-over-kraftig-minskning-visar-inventering?publisherId=415163&lang=sv", date: "2024" },
  // Owners and economy
  { id: "sveaskog-2020", publisher: "Sveaskog", title: "Års- och hållbarhetsredovisning 2020 (PDF)", url: "https://www.sveaskog.se/globalassets/trycksaker/finansiella-rapporter/ars-och-hallbarhetsredovisning-2020.pdf", date: "2021" },
  { id: "sveaskog-about", publisher: "Sveaskog", title: "This is Sveaskog", url: "https://www.sveaskog.se/en/about-sveaskog/this-is-sveaskog/", date: "2026" },
  { id: "skogsind-2025", publisher: "Skogsindustrierna", title: "Koll på svensk skogsindustri 2025 (PDF)", url: "https://www.skogsindustrierna.se/siteassets/bilder-och-dokument/rapporter/koll-pa-svensk-skogsindustri/koll-pa-svensk-skogsindustri_2025.pdf", date: "2025" },
  { id: "iag-export-2026", publisher: "Industriarbetsgivarna", title: "Den svenska basindustrins export 2026 (PDF)", url: "https://industriarbetsgivarna.se/wp-content/uploads/2026/04/Basindustrins-export-2025.pdf", date: "2026-04" },
  // Carbon
  { id: "nv-ghg-2025", publisher: "Naturvårdsverket", title: "Svårt att nå klimatmålen men en ljusning för upptaget av växthusgaser i skog och mark", url: "https://www.naturvardsverket.se/om-oss/aktuellt/nyheter-och-pressmeddelanden/2025/december/svart-att-na-klimatmalen-men-en-ljusning-for-upptaget-av-vaxthusgaser-i-skog-och-mark/", date: "2025-12-16" },
  { id: "slu-soil-carbon", publisher: "SLU", title: "Nya perspektiv på kollagring i skogsmarken (knowledge bank)", url: "https://www.slu.se/forskning/kunskapsbanken/nj/nya-perspektiv-pa-kollagring-i-skogsmarken/", date: "n.d." },
  { id: "slu-forest-climate", publisher: "SLU", title: "Rapport Skog: Skogen och klimatet (PDF)", url: "https://pub.epsilon.slu.se/34538/1/hannerz-m-et-al-20240701.pdf", date: "2024-07" },
  { id: "gov-climate-benefit", publisher: "Regeringen", title: "Skogsstyrelsen ska beräkna skogens samlade klimatnytta", url: "https://www.regeringen.se/pressmeddelanden/2026/07/skogsstyrelsen-ska-berakna-skogens-samlade-klimatnytta/", date: "2026-07" },
  // Nature
  { id: "scb-protected-2025", publisher: "SCB", title: "Formellt skyddad produktiv skogsmark uppgick till 6,2 procent 2025", url: "https://www.scb.se/hitta-statistik/statistik-efter-amne/boende-bebyggelse-och-mark/markanvandning/skogsmark-for-naturvardsandamal/pong/statistiknyhet/formellt-skyddad-skogsmark-frivilliga-avsattningar-hansynsytor-samt-improduktiv-skogsmark-2025/", date: "2026" },
  { id: "redlist-2025", publisher: "SLU Artdatabanken", title: "Rödlistade arter i Sverige 2025 (PDF)", url: "https://pub.epsilon.slu.se/39759/3/slu-artdatabanken-rodlistan-2025.pdf", date: "2025" },
  { id: "redlist-news", publisher: "SLU Artdatabanken", title: "Nytt i rödlistan (PDF)", url: "https://www.slu.se/globalassets/ew/subw/artd/6-publikationer/21.-tillstand-och-trender/nytt-i-roedlistan.pdf", date: "n.d." },
  // Events
  { id: "smhi-gudrun", publisher: "SMHI", title: "Gudrun – januaristormen 2005", url: "https://www.smhi.se/kunskapsbanken/meteorologi/stormar-i-sverige/gudrun---januaristormen-2005", date: "n.d." },
  { id: "msb-2014", publisher: "MSB", title: "Tio år sedan branden i Västmanland (press release, PDF)", url: "https://msb.mynewsdesk.com/pressreleases/tio-aar-sedan-branden-i-vaestmanland-3333649.pdf", date: "2024-07" },
  { id: "sou-2019-7", publisher: "Regeringen (SOU 2019:7)", title: "Skogsbränderna sommaren 2018 (PDF)", url: "https://www.regeringen.se/contentassets/8a43cbc3286c4eb39be8b347ce78da16/skogsbranderna-sommaren-2018-sou-2019-7.pdf", date: "2019-02" },
  // Species and zones
  { id: "skogskunskap-volume", publisher: "Skogskunskap (Skogforsk), based on SLU Skogsdata 2026", title: "Virkesförrådet i Sverige", url: "https://www.skogskunskap.se/aga-skog/fakta-om-skogen/fakta-om-skogen/lovskogen-i-sverige/", date: "2026" },
  { id: "skogskunskap-species", publisher: "Skogskunskap (Skogforsk)", title: "Trädslag i våra skogar", url: "https://www.skogskunskap.se/aga-skog/fakta-om-skogen/tradslag-i-vara-skogar/", date: "n.d." },
  { id: "skogskunskap-south", publisher: "Skogskunskap (Skogforsk)", title: "Södra lövskogsregionen", url: "https://www.skogskunskap.se/hansyn/naturhansyn/naturmiljoer-fran-norr-till-soder/sodra-lovskogsregionen/", date: "n.d." },
  // History and law
  { id: "wiki-svl", publisher: "Wikipedia (sv)", title: "Skogsvårdslagen", url: "https://sv.wikipedia.org/wiki/Skogsv%C3%A5rdslagen", date: "2026" },
  { id: "prop-1993", publisher: "Sveriges riksdag", title: "Proposition 1992/93:226 om en ny skogspolitik", url: "https://www.riksdagen.se/sv/dokument-och-lagar/dokument/proposition/om-en-ny-skogspolitik_gg03226/", date: "1993" },
  { id: "gov-bill-2026", publisher: "Regeringen", title: "Regeringen går vidare med ett tydligt regelverk för ett aktivt skogsbruk", url: "https://www.regeringen.se/pressmeddelanden/2026/04/regeringen-gar-vidare-med-ett-tydligt-regelverk-for-ett-aktivt-skogsbruk/", date: "2026-04-16" },
  { id: "riksdag-2026", publisher: "Sveriges riksdag", title: "Betänkande 2025/26:MJU29 Ett tydligt regelverk för aktivt skogsbruk", url: "https://www.riksdagen.se/sv/dokument-och-lagar/dokument/betankande/ett-tydligt-regelverk-for-aktivt-skogsbruk_hd01mju29/", date: "2026-06-16" },
  // Right of public access
  { id: "nv-access-faq", publisher: "Naturvårdsverket", title: "Frågor och svar om allemansrätten", url: "https://www.naturvardsverket.se/amnesomraden/allemansratten/for-dig-som-arbetar-med-fragan/fragor-och-svar/", date: "n.d." },
  { id: "nv-access-sv", publisher: "Naturvårdsverket", title: "Din handbok i naturen – lätt att göra rätt (PDF)", url: "https://www.naturvardsverket.se/495e3e/globalassets/vagledning/allemansratten/material/2025-handbok-lattlast-latt-att-gora-allemansratt-a4-enskilda-sidor.pdf", date: "2025" },
  { id: "nv-access-en", publisher: "Naturvårdsverket", title: "Your outdoor access code for enjoying Sweden's nature responsibly (PDF)", url: "https://www.naturvardsverket.se/499a9c/globalassets/vagledning/allemansratten/material/2025-handbok-engelska-latt-att-gora-allemansratt-a4-enskilda-sidor.pdf", date: "2025" },
  { id: "nv-protected-areas", publisher: "Naturvårdsverket", title: "The right of public access: protected areas", url: "https://www.naturvardsverket.se/en/topics/the-right-of-public-access/activities-and-places/protected-areas/", date: "n.d." },
  // Map
  { id: "natural-earth", publisher: "Natural Earth (public domain)", title: "1:10m Cultural Vectors, Admin 1 – States, Provinces", url: "https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/", date: "v5" },
];

export const SOURCE_BY_ID = new Map(SOURCES.map((s) => [s.id, s]));

// bound: "over" (the source says "more than"), "about", "nearly" or "atMost". period: a
// free-text span shown instead of the year where the figure covers several years. calc: the
// value is calculated on this page from published figures. fixed: keep a trailing ".0".
const F = (id, value, unit, year, source, kind, { period = null, bound = null, calc = false, fixed = false } = {}) => ({ id, value, unit, year, source, kind, period, bound, calc, fixed });

export const FACTS = [
  // Land and volume
  F("forestLand", 27.9e6, "ha", 2026, "slu-all-land", "estimate"),
  F("landArea", 40.7e6, "ha", 2026, "slu-all-land", "estimate"),
  F("forestShare", 69, "pctLand", 2026, "slu-all-land", "estimate", { calc: true }),
  F("productiveForest", 23.5e6, "ha", 2026, "slu-productive", "estimate"),
  F("productiveShare", 58, "pctLand", 2026, "slu-productive", "estimate"),
  F("scbForestShare", 68, "pctLand", 2020, "scb-landuse-2020", "estimate"),
  F("standingVolume", 3.6e9, "m3sk", 2026, "slu-news-2026", "estimate", { bound: "over" }),
  F("growth", 117e6, "m3skYear", 2026, "slu-productive-sv", "estimate"),
  F("harvestNfi", 85e6, "m3skYear", 2025, "slu-felling", "estimate", { period: "2020/21–2024/25" }),
  F("felling2024", 87.7e6, "m3sk", 2024, "sks-felling-2025", "estimate"),
  F("felling2025", 87.0e6, "m3sk", 2025, "sks-felling-2025", "estimate", { fixed: true }),
  F("felling2026", 84.6e6, "m3sk", 2026, "sks-forecast-2026", "projection"),
  // Species, share of the total standing volume
  F("speciesPine", 40.0, "pctVolume", 2026, "skogskunskap-volume", "estimate"),
  F("speciesSpruce", 38.5, "pctVolume", 2026, "skogskunskap-volume", "estimate"),
  F("speciesBirch", 13.2, "pctVolume", 2026, "skogskunskap-volume", "estimate"),
  F("speciesAspen", 1.8, "pctVolume", 2026, "skogskunskap-volume", "estimate"),
  F("speciesAlder", 1.7, "pctVolume", 2026, "skogskunskap-volume", "estimate"),
  F("speciesOak", 1.3, "pctVolume", 2026, "skogskunskap-volume", "estimate"),
  F("speciesBeech", 0.6, "pctVolume", 2026, "skogskunskap-volume", "estimate"),
  F("speciesOther", 2.9, "pctVolume", 2026, "skogskunskap-volume", "estimate", { calc: true }),
  // Owners and economy
  F("privateOwners", 307665, "people", 2025, "sks-owners", "count"),
  F("ownIndividuals", 49, "pctProductive", 2023, "sks-structure", "count"),
  F("ownCompanies", 25, "pctProductive", 2023, "sks-structure", "count"),
  F("ownPublic", 20, "pctProductive", 2023, "sks-structure", "count"),
  F("ownOtherPrivate", 6, "pctProductive", 2023, "sks-structure", "count", { calc: true }),
  F("sveaskogShare", 14, "pctForest", 2020, "sveaskog-2020", "count"),
  F("exports2024", 185e9, "sek", 2024, "skogsind-2025", "count", { bound: "about" }),
  F("exportShare", 9, "pctGoods", 2024, "skogsind-2025", "count"),
  F("exports2025", 181e9, "sek", 2025, "iag-export-2026", "count"),
  // Carbon
  F("lulucf2024", 54.3e6, "tco2e", 2024, "nv-ghg-2025", "estimate"),
  F("treeSink2024", 32e6, "tco2", 2024, "nv-ghg-2025", "estimate"),
  F("treeSink2020", 5e6, "tco2", 2020, "nv-ghg-2025", "estimate"),
  // Protection and biodiversity
  F("protectedProductive", 6.2, "pctProductive", 2025, "scb-protected-2025", "count"),
  F("protectedProductiveHa", 1.5e6, "ha", 2025, "scb-protected-2025", "count", { bound: "nearly" }),
  F("protectedForest", 9.6, "pctForest", 2025, "scb-protected-2025", "count"),
  F("voluntarySetAside", 1405400, "ha", 2025, "sks-voluntary-2025", "count"),
  F("certified", 14.9e6, "ha", 2025, "sks-voluntary-2025", "count"),
  F("redListed", 5217, "species", 2025, "redlist-2025", "count"),
  F("threatened", 2373, "species", 2025, "redlist-2025", "count"),
  F("redListedForest", 2235, "species", 2025, "redlist-2025", "count"),
  F("redListedForestry", 1744, "species", 2025, "redlist-2025", "count"),
  // Threats and events
  F("beetle2018", { min: 3e6, max: 4e6 }, "m3sk", 2018, "beetle-2019", "estimate"),
  F("beetle2019", 7e6, "m3sk", 2019, "beetle-2019", "estimate", { bound: "nearly" }),
  F("beetle2020", 8e6, "m3sk", 2020, "beetle-2021", "estimate", { bound: "about" }),
  F("beetle2021", 8e6, "m3sk", 2021, "beetle-2021", "estimate", { bound: "over" }),
  F("beetle2022", 5e6, "m3sk", 2022, "beetle-2022", "estimate", { bound: "over" }),
  F("beetle2023", 2e6, "m3sk", 2023, "beetle-2024", "estimate", { bound: "over" }),
  F("beetle2024", 0.3e6, "m3sk", 2024, "beetle-2024", "estimate", { bound: "about" }),
  F("beetleTotal", 34e6, "m3sk", 2025, "sks-damage-2025", "estimate", { bound: "over", period: "2018–2024" }),
  F("browsing2025", 9, "pctYoungPine", 2025, "sks-damage-2025", "estimate"),
  F("browsingTarget", 5, "pctYoungPine", 2025, "sks-damage-2025", "target", { bound: "atMost" }),
  F("gudrun", 75e6, "m3sk", 2005, "smhi-gudrun", "estimate", { bound: "about" }),
  F("fire2014", 13800, "ha", 2014, "msb-2014", "estimate"),
  F("fires2018", 25000, "ha", 2018, "sou-2019-7", "estimate", { bound: "about" }),
];

export const FACT_BY_ID = new Map(FACTS.map((f) => [f.id, f]));

export const HEADLINE_FACTS = ["forestShare", "forestLand", "productiveForest", "standingVolume", "growth", "harvestNfi", "felling2025", "privateOwners"];

export const KINDS = ["count", "estimate", "projection", "target"];
export const BOUNDS = ["over", "about", "nearly", "atMost"];

// Spruce killed by the spruce bark beetle per year (Götaland and Svealand). null: no inventory.
export const BEETLE_YEARS = [
  { year: 2018, fact: "beetle2018" },
  { year: 2019, fact: "beetle2019" },
  { year: 2020, fact: "beetle2020" },
  { year: 2021, fact: "beetle2021" },
  { year: 2022, fact: "beetle2022" },
  { year: 2023, fact: "beetle2023" },
  { year: 2024, fact: "beetle2024" },
  { year: 2025, fact: null, source: "sks-damage-2025" },
];

// Forest land by county, SCB "Markanvändningen i Sverige 2020" (hectares; forest figures
// rounded by SCB to thousands). Forest land = productive + unproductive forest land.
const C = (code, short, sv, en, productive, unproductive, land) => ({ code, short, sv, en, productive, unproductive, land });

export const COUNTIES = [
  C("01", "Stockholm", "Stockholms län", "Stockholm County", 304000, 55000, 654858),
  C("03", "Uppsala", "Uppsala län", "Uppsala County", 519000, 22000, 823097),
  C("04", "Södermanland", "Södermanlands län", "Södermanland County", 351000, 24000, 609879),
  C("05", "Östergötland", "Östergötlands län", "Östergötland County", 629000, 62000, 1060373),
  C("06", "Jönköping", "Jönköpings län", "Jönköping County", 718000, 26000, 1048105),
  C("07", "Kronoberg", "Kronobergs län", "Kronoberg County", 661000, 28000, 845836),
  C("08", "Kalmar", "Kalmar län", "Kalmar County", 734000, 47000, 1120714),
  C("09", "Gotland", "Gotlands län", "Gotland County", 118000, 20000, 315104),
  C("10", "Blekinge", "Blekinge län", "Blekinge County", 202000, 8000, 294303),
  C("12", "Skåne", "Skåne län", "Skåne County", 425000, 10000, 1100868),
  C("13", "Halland", "Hallands län", "Halland County", 300000, 20000, 545129),
  C("14", "Västra Götaland", "Västra Götalands län", "Västra Götaland County", 1285000, 127000, 2391520),
  C("17", "Värmland", "Värmlands län", "Värmland County", 1342000, 118000, 1761352),
  C("18", "Örebro", "Örebro län", "Örebro County", 608000, 36000, 854243),
  C("19", "Västmanland", "Västmanlands län", "Västmanland County", 328000, 13000, 514138),
  C("20", "Dalarna", "Dalarnas län", "Dalarna County", 1965000, 263000, 2817333),
  C("21", "Gävleborg", "Gävleborgs län", "Gävleborg County", 1518000, 95000, 1820807),
  C("22", "Västernorrland", "Västernorrlands län", "Västernorrland County", 1644000, 206000, 2167325),
  C("23", "Jämtland", "Jämtlands län", "Jämtland County", 2718000, 726000, 4920525),
  C("24", "Västerbotten", "Västerbottens län", "Västerbotten County", 3163000, 783000, 5501366),
  C("25", "Norrbotten", "Norrbottens län", "Norrbotten County", 3899000, 1753000, 9797474),
];

export const COUNTY_SOURCE = "scb-landuse-2020";
export const COUNTY_YEAR = 2020;
export const COUNTY_CODES = COUNTIES.map((c) => c.code);
export const COUNTY_BY_CODE = new Map(COUNTIES.map((c) => [c.code, c]));
// SCB's national totals for 2020, used to check the county rows.
export const SCB_TOTALS = { productive: 23431000, unproductive: 4442000 };

/** Derived county figures: forest land and shares of the land area (per cent). */
export function countyStats(county) {
  const forest = county.productive + county.unproductive;
  return {
    forest,
    share: (forest / county.land) * 100,
    productiveShare: (county.productive / county.land) * 100,
  };
}

// The map can colour counties by three measures. Each has five classes (upper bounds).
export const METRICS = {
  share: { breaks: [50, 60, 70, 80], value: (c) => countyStats(c).share },
  forest: { breaks: [500000, 1000000, 2000000, 3000000], value: (c) => countyStats(c).forest },
  productiveShare: { breaks: [40, 50, 60, 70], value: (c) => countyStats(c).productiveShare },
};
export const METRIC_IDS = Object.keys(METRICS);

/** Class 0–4 of a value for a metric's breaks. */
export function classOf(value, breaks) {
  let i = 0;
  while (i < breaks.length && value >= breaks[i]) i += 1;
  return i;
}

// Tree species. share: fact id for the share of the standing volume, or null where no
// separate figure is published.
export const SPECIES = [
  { id: "pine", latin: "Pinus sylvestris", share: "speciesPine" },
  { id: "spruce", latin: "Picea abies", share: "speciesSpruce" },
  { id: "birch", latin: "Betula pendula, Betula pubescens", share: "speciesBirch" },
  { id: "aspen", latin: "Populus tremula", share: "speciesAspen" },
  { id: "alder", latin: "Alnus glutinosa, Alnus incana", share: "speciesAlder" },
  { id: "oak", latin: "Quercus robur, Quercus petraea", share: "speciesOak" },
  { id: "beech", latin: "Fagus sylvatica", share: "speciesBeech" },
  { id: "lime", latin: "Tilia cordata", share: null },
  { id: "ash", latin: "Fraxinus excelsior", share: null },
  { id: "rowan", latin: "Sorbus aucuparia", share: null },
];
export const SPECIES_IDS = SPECIES.map((s) => s.id);
export const SPECIES_SOURCES = ["skogskunskap-volume", "skogskunskap-species"];

// Vegetation zones, south to north. Texts are in the language files.
export const ZONES = ["nemoral", "hemiboreal", "southernBoreal", "northernBoreal", "mountainBirch"];
export const ZONE_SOURCES = ["sks-zones", "skogskunskap-south"];

// History: year and the source for each entry; texts are in the language files.
export const HISTORY = [
  { id: "law1903", year: 1903, sources: ["wiki-svl"] },
  { id: "nfi1923", year: 1923, sources: ["slu-nfi-100"] },
  { id: "policy1993", year: 1993, sources: ["prop-1993"] },
  { id: "access1994", year: 1994, sources: ["nv-access-faq"] },
  { id: "sveaskog1999", year: 1999, sources: ["sveaskog-about"] },
  { id: "gudrun2005", year: 2005, sources: ["smhi-gudrun"], facts: ["gudrun"] },
  { id: "fire2014", year: 2014, sources: ["msb-2014"], facts: ["fire2014"] },
  { id: "summer2018", year: 2018, sources: ["sou-2019-7", "beetle-2019"], facts: ["fires2018"] },
  { id: "beetle2021", year: 2021, sources: ["beetle-2021"], facts: ["beetle2021"] },
  { id: "reform2026", year: 2026, sources: ["gov-bill-2026", "riksdag-2026"] },
];
