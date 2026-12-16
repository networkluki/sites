// Every number the page presents as a fact, with its unit, year, source and kind.
// kind: "exact" (true by definition), "count" (counted or measured by the source), "event" (a dated event),
// "estimate", "projection" (a forecast) or "survey" (an average of survey answers).
// Labels for facts and units are in i18n.js; the page renders the value, unit, year,
// source link and kind for each one.

export const SOURCES = [
  { id: "itu-ff2026", publisher: "ITU", title: "Facts and Figures 2026: Internet use", url: "https://www.itu.int/itu-d/reports/statistics/2026/10/13/ff26-internet-use/", date: "2026-10" },
  { id: "itu-ff2026-pr", publisher: "ITU", title: "Facts and Figures 2026, press release", url: "https://www.itu.int/en/mediacentre/Pages/PR-2026-11-03-Facts-and-Figures.aspx", date: "2026-11" },
  { id: "itu-ff2025", publisher: "ITU", title: "Facts and Figures 2025: Internet use", url: "https://www.itu.int/itu-d/reports/statistics/2025/10/15/ff25-internet-use", date: "2025-10" },
  { id: "itu-ff2019", publisher: "ITU", title: "Measuring digital development: Facts and Figures 2019", url: "https://www.itu.int/hub/publication/d-ind-ict_mdd-2019/", date: "2019-11" },
  { id: "idc-datasphere", publisher: "IDC", title: "What are the Global DataSphere and Global StorageSphere?", url: "https://www.idc.com/resource-center/definitions/what-are-the-global-datasphere-and-global-storagesphere/", date: "2026-06" },
  { id: "ericsson-2026", publisher: "Ericsson", title: "Ericsson Mobility Report, November 2026", url: "https://www.ericsson.com/en/press-releases/2026/11/ericsson-mobility-report-november-2026-the-green-shoots-of-genai-traffic-are-growing", date: "2026-11" },
  { id: "decix-2025", publisher: "DE-CIX", title: "Global data traffic volume hits record-breaking 79 exabytes in 2025", url: "https://www.de-cix.net/en/about-de-cix/media/press-releases/de-cix-global-data-traffic-volume-hits-record-breaking-79-exabytes-at-internet-exchanges-in-2025", date: "2026-01" },
  { id: "decix-2024", publisher: "DE-CIX", title: "New record with 68 exabytes of global data traffic in 2024", url: "https://www.de-cix.net/en/about-de-cix/news/de-cix-sets-new-record-with-68-exabytes-of-global-data-traffic-in-2024", date: "2025-01" },
  { id: "decix-2023", publisher: "DE-CIX", title: "Global data traffic in 2023 jumps by 23 percent to 59 exabytes", url: "https://de-cix.net/en/about-de-cix/media/press-releases/de-cix-internet-exchanges-global-data-traffic-in-2023-jumps-by-23-percent-to-59-exabytes", date: "2024-01" },
  { id: "decix-2022", publisher: "DE-CIX", title: "Data traffic at DE-CIX worldwide increases by a quarter to 48 exabytes in 2022", url: "https://de-cix.net/_Resources/Persistent/0/5/d/d/05ddc5d81339d7fb22b8d254fa2b2aba45301451/Number%20of%20the%20year%20-%20Data%20traffic%20at%20DE-CIX%20Internet%20Exchanges%20worldwide%20increases%20by%20a%20quarter%20to%2048%20exabytes%20in%202022.pdf", date: "2023-01" },
  { id: "decix-2021", publisher: "DE-CIX", title: "Number of the year: data traffic at DE-CIX 2021", url: "https://de-cix.net/_Resources/Persistent/a/b/e/b/abeba26a00e3c87043b339c0199d7d387c51fc45/2022-21-01%20Number%20of%20the%20year%20-%20Data%20traffic%20at%20DE-CIX%202021.pdf", date: "2022-01" },
  { id: "decix-2020", publisher: "DE-CIX", title: "Number of the year 2020: 32 exabytes of data traffic", url: "https://www.de-cix.net/en/about-de-cix/media/press-releases/number-of-the-year-2020-32-exabytes-of-data-traffic-at-de-cix-internet-exchanges-worldwide", date: "2021-02" },
  { id: "decix-peak", publisher: "DE-CIX", title: "GTA VI: Global data traffic hits record-breaking high", url: "https://www.de-cix.net/en/about-de-cix/media/press-releases/gta-vi-global-data-traffic-hits-record-breaking-high", date: "2026-11" },
  { id: "netcraft-2026-07", publisher: "Netcraft", title: "July 2026 Web Server Survey", url: "https://www.netcraft.com/blog/july-2026-web-server-survey", date: "2026-07" },
  { id: "netcraft-2026-01", publisher: "Netcraft", title: "January 2026 Web Server Survey", url: "https://www.netcraft.com/blog/january-2026-web-server-survey", date: "2026-01" },
  { id: "netcraft-2025-01", publisher: "Netcraft", title: "January 2025 Web Server Survey", url: "https://www.netcraft.com/blog/january-2025-web-server-survey", date: "2025-01" },
  { id: "netcraft-2024-01", publisher: "Netcraft", title: "January 2024 Web Server Survey", url: "https://www.netcraft.com/blog/january-2024-web-server-survey", date: "2024-01" },
  { id: "netcraft-2023-01", publisher: "Netcraft", title: "January 2023 Web Server Survey", url: "https://www.netcraft.com/blog/january-2023-web-server-survey/", date: "2023-01" },
  { id: "dnib-2026q3", publisher: "DNIB.com (via CircleID)", title: "DNIB reports 411.6 million domain name registrations in Q3 2026", url: "https://circleid.com/posts/dnib-reports-411.6-million-domain-name-registrations-in-q3-2026", date: "2026-11" },
  { id: "dnib-2025q4", publisher: "Verisign / DNIB.com", title: "Internet has 386.9 million domain name registrations at the end of Q4 2025", url: "https://investor.verisign.com/news-releases/news-release-details/dnibcom-reports-internet-has-3869-million-domain-name", date: "2026-02" },
  { id: "dnib-2024q4", publisher: "Verisign / DNIB.com", title: "Internet has 364.3 million domain name registrations at the end of Q4 2024", url: "https://investor.verisign.com/news-releases/news-release-details/dnibcom-reports-internet-has-3643-million-domain-name", date: "2025-02" },
  { id: "tg-count", publisher: "TeleGeography", title: "How many submarine cables are there, anyway?", url: "https://blog.telegeography.com/how-many-submarine-cables-are-there-anyway", date: "2026-09" },
  { id: "tg-faq", publisher: "TeleGeography", title: "Submarine cable frequently asked questions", url: "https://www2.telegeography.com/submarine-cable-faqs-frequently-asked-questions", date: "2024" },
  { id: "google-dunant", publisher: "Google Cloud", title: "Google's Dunant subsea cable is now ready for service", url: "https://cloud.google.com/blog/products/infrastructure/googles-dunant-subsea-cable-is-now-ready-for-service/", date: "2021-02" },
  { id: "dcd-cable", publisher: "DatacenterDynamics", title: "What is a submarine cable? Subsea fiber explained", url: "https://datacenterdynamics.com/en/analysis/what-is-a-submarine-cable-subsea-fiber-explained", date: "2023" },
  { id: "apnic-cables", publisher: "APNIC Blog", title: "Frequently asked questions: submarine cables 101", url: "https://blog.apnic.net/2017/03/22/frequently-asked-questions-submarine-cables-101/", date: "2017-03" },
  { id: "ieee-cables", publisher: "IEEE", title: "Underwater cables (technology navigator)", url: "https://technav.ieee.org/topic/underwater-cables/", date: "n.d." },
  { id: "iea-ai", publisher: "IEA", title: "Energy and AI: executive summary", url: "https://www.iea.org/reports/energy-and-ai/executive-summary", date: "2025-04" },
  { id: "iea-networks", publisher: "IEA", title: "Data centres and data transmission networks", url: "https://iea.org/fuels-and-technologies/data-centres-networks", date: "2023" },
  { id: "uptime-2026", publisher: "Uptime Institute", title: "Global Data Center Survey 2026", url: "https://intelligence.uptimeinstitute.com/resource/uptime-institute-global-data-center-survey-2026", date: "2026" },
  { id: "google-pue", publisher: "Google", title: "Data centers: efficiency", url: "https://www.datacenters.google/efficiency", date: "2025" },
  { id: "iso-pue", publisher: "ISO/IEC", title: "ISO/IEC 30134-2: Power usage effectiveness (PUE)", url: "https://www.iso.org/standard/30134-2", date: "2026-01" },
  { id: "google-searches", publisher: "Google", title: "Search trends and marketing takeaways (Think with Google)", url: "https://business.google.com/us/think/search-and-video/search-trends-marketing-takeaways/", date: "2025" },
  { id: "google-index", publisher: "Google", title: "How Search works: organizing information", url: "https://google.com/intl/en_us/search/howsearchworks/how-search-works/organizing-information/", date: "n.d." },
  { id: "archive-1t", publisher: "Internet Archive", title: "One trillion web pages archived", url: "https://blog.archive.org/2025/10/31/one-trillion-web-pages-archived-internet-archive-celebrates-a-civilization-scale-milestone/", date: "2025-10" },
  { id: "google-ipv6", publisher: "Google", title: "IPv6 statistics", url: "https://www.google.com/intl/en/ipv6/statistics.html", date: "live" },
  { id: "isoc-ipv6-2026", publisher: "Internet Society Pulse", title: "18 years later, IPv6 reaches majority", url: "https://pulse.internetsociety.org/blog/18-years-later-ipv6-reaches-majority", date: "2026-04" },
  { id: "isoc-ipv6-2022", publisher: "Internet Society Pulse", title: "IPv6 deployment passes another milestone", url: "https://pulse.internetsociety.org/blog/ipv6-deployment-passes-another-milestone", date: "2022-05" },
  { id: "isoc-ipv6-2015", publisher: "Internet Society", title: "Google stats now showing over 8% IPv6", url: "https://www.internetsociety.org/blog/2015/09/google-stats-now-showing-over-8-ipv6/", date: "2015-09" },
  { id: "isoc-ipv6-2014", publisher: "Internet Society", title: "Google IPv6 traffic passes 5%", url: "https://www.internetsociety.org/blog/tech-matters/2014/12/google-ipv6-traffic-passes-5-ipv6-internet-growing-faster-ipv4", date: "2014-12" },
  { id: "nro-ipv4", publisher: "NRO", title: "Free pool of IPv4 address space depleted", url: "https://www.nro.net/ipv4-free-pool-depleted", date: "2011-02" },
  { id: "huston-bgp", publisher: "APNIC Blog (Geoff Huston)", title: "BGP in 2025", url: "https://blog.apnic.net/2026/01/08/bgp-in-2025/", date: "2026-01" },
  { id: "apnic-weekly", publisher: "APNIC weekly routing table report (NANOG list copy)", title: "Weekly Global IPv4 Routing Table Report, 22 Aug 2026", url: "https://seclists.org/nanog/2026/Aug/61", date: "2026-08" },
  { id: "root-servers", publisher: "Root Server Operators", title: "root-servers.org FAQ", url: "https://root-servers.org/faq/", date: "live" },
  { id: "rfc1034", publisher: "IETF", title: "RFC 1034: Domain names – concepts and facilities", url: "https://www.rfc-editor.org/rfc/rfc1034", date: "1987-11" },
  { id: "rfc5737", publisher: "IETF", title: "RFC 5737: IPv4 address blocks reserved for documentation", url: "https://www.rfc-editor.org/rfc/rfc5737", date: "2010-01" },
  { id: "rfc791", publisher: "IETF", title: "RFC 791: Internet Protocol", url: "https://www.rfc-editor.org/rfc/rfc791", date: "1981-09" },
  { id: "rfc8200", publisher: "IETF", title: "RFC 8200: Internet Protocol, Version 6 (IPv6)", url: "https://www.rfc-editor.org/rfc/rfc8200", date: "2017-07" },
  { id: "rfc4271", publisher: "IETF", title: "RFC 4271: A Border Gateway Protocol 4 (BGP-4)", url: "https://www.rfc-editor.org/rfc/rfc4271", date: "2006-01" },
  { id: "bipm-prefixes", publisher: "BIPM", title: "CGPM 2022, Resolution 3: extension of the range of SI prefixes", url: "https://www.bipm.org/en/cgpm-2022/resolution-3", date: "2022-11" },
  { id: "nist-binary", publisher: "NIST", title: "Prefixes for binary multiples", url: "https://physics.nist.gov/cuu/Units/binary.html", date: "n.d." },
  { id: "bipm-si", publisher: "BIPM", title: "The International System of Units (SI brochure)", url: "https://www.bipm.org/en/publications/si-brochure", date: "2019" },
  { id: "corning-fibre", publisher: "Corning", title: "SMF-28e+ LL optical fiber product information", url: "https://www.corning.com/media/worldwide/coc/documents/Fiber/SMF-28e%2BLL.pdf", date: "n.d." },
  { id: "nasa-earth", publisher: "NASA", title: "Earth fact sheet", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html", date: "live" },
  { id: "nasa-moon", publisher: "NASA/JPL", title: "Earth's Moon: fast facts", url: "https://www.jpl.nasa.gov/_edu/pdfs/ss_earthmoon.pdf", date: "n.d." },
  { id: "iau-au", publisher: "IAU", title: "Resolution B2 (2012): the astronomical unit", url: "https://syrte.obspm.fr/IAU_resolutions/IAUResol_2012_0.html", date: "2012-08" },
  { id: "planck-2018", publisher: "Planck Collaboration", title: "Planck 2018 results VI: cosmological parameters", url: "https://arxiv.org/abs/1807.06209", date: "2018-07" },
  { id: "bd-spec", publisher: "Panasonic", title: "Blu-ray Disc specifications", url: "https://docs.connect.panasonic.com/blu-ray_disc", date: "n.d." },
  { id: "3gpp-sms", publisher: "3GPP", title: "TS 23.040: Technical realization of the Short Message Service", url: "https://www.3gpp.org/DynaReport/23040.htm", date: "2026-09" },
  { id: "tor-metrics", publisher: "The Tor Project", title: "Tor Metrics", url: "https://metrics.torproject.org/", date: "live" },
];

export const SOURCE_BY_ID = new Map(SOURCES.map((s) => [s.id, s]));

// bound: "over" (the source says "more than") or "nearly".
const F = (id, value, unit, year, source, kind, period = null, bound = null) => ({ id, value, unit, year, source, kind, period, bound });

export const FACTS = [
  // People
  F("users", 6.3e9, "people", 2026, "itu-ff2026", "estimate"),
  F("usersShare", 76, "percentOfPopulation", 2026, "itu-ff2026", "estimate"),
  F("offline", 2.0e9, "people", 2026, "itu-ff2026-pr", "estimate"),
  F("usersAfrica", 42, "percentOfPopulation", 2026, "itu-ff2026", "estimate"),
  F("usersArab", 74, "percentOfPopulation", 2026, "itu-ff2026", "estimate"),
  F("usersAsiaPacific", 80, "percentOfPopulation", 2026, "itu-ff2026", "estimate"),
  F("usersCisEuropeAmericas", { min: 87, max: 93 }, "percentOfPopulation", 2026, "itu-ff2026", "estimate"),
  F("users2025", 6.1e9, "people", 2025, "itu-ff2026-pr", "estimate"),
  F("users2024", 5.8e9, "people", 2024, "itu-ff2025", "estimate"),
  F("users2019", 4.1e9, "people", 2019, "itu-ff2019", "estimate"),
  // Data
  F("datasphere", 218_433, "EB", 2025, "idc-datasphere", "estimate"),
  F("datasphere2030", 718_484, "EB", 2030, "idc-datasphere", "projection"),
  F("storage2030", 26, "ZB", 2030, "idc-datasphere", "projection", null, "over"),
  F("mobileTraffic", 229, "EBPerMonth", 2026, "ericsson-2026", "estimate", "Q3", "over"),
  F("decix2025", 79, "EBPerYear", 2025, "decix-2025", "count"),
  F("decixFrankfurt2025", 48, "EBPerYear", 2025, "decix-2025", "count"),
  F("decixPeak", 33.03, "TbitPerS", 2026, "decix-peak", "count", "18nov"),
  F("googleIndex", 100_000_000, "GB", 2026, "google-index", "estimate", null, "over"),
  F("googleSearches", 5e12, "searchesPerYear", 2025, "google-searches", "estimate", null, "over"),
  F("wayback", 1e12, "pages", 2025, "archive-1t", "count", "oct"),
  // Web
  F("sites", 1_494_915_628, "sites", 2026, "netcraft-2026-07", "count", "jul"),
  F("domains", 411.6e6, "domains", 2026, "dnib-2026q3", "count", "Q3"),
  F("domains2025", 386.9e6, "domains", 2025, "dnib-2025q4", "count", "Q4"),
  F("domains2024", 364.3e6, "domains", 2024, "dnib-2024q4", "count", "Q4"),
  // Cables
  F("cables", 607, "cableSystems", 2026, "tg-count", "count"),
  F("cablesPlanned", 102, "cableSystems", 2026, "tg-count", "count"),
  F("cableKm", 1.4e6, "km", 2024, "tg-faq", "estimate", null, "nearly"),
  F("dunantCapacity", 250, "TbitPerS", 2021, "google-dunant", "count"),
  F("dunantPairs", 12, "fibrePairs", 2021, "google-dunant", "count"),
  F("repeaterSpacing", { min: 50, max: 100 }, "km", 2026, "ieee-cables", "estimate"),
  // Energy
  F("dcElectricity", 415, "TWh", 2024, "iea-ai", "estimate"),
  F("dcShare", 1.5, "percentOfElectricity", 2024, "iea-ai", "estimate"),
  F("dcElectricity2030", 945, "TWh", 2030, "iea-ai", "projection"),
  F("networkElectricity", { min: 260, max: 360 }, "TWh", 2022, "iea-networks", "estimate"),
  F("networkShare", { min: 1, max: 1.5 }, "percentOfElectricity", 2022, "iea-networks", "estimate"),
  F("pueAverage", 1.52, "pue", 2026, "uptime-2026", "survey"),
  F("pueGoogle", 1.09, "pue", 2024, "google-pue", "count"),
  // Addresses and routing
  F("ipv4", 2 ** 32, "addresses", 1981, "rfc791", "exact"),
  F("ipv6", 2 ** 128, "addresses", 2017, "rfc8200", "exact"),
  F("ipv4Exhausted", "2011-02-03", "date", 2011, "nro-ipv4", "event"),
  F("ipv6Share", 50.1, "percentOfGoogleUsers", 2026, "isoc-ipv6-2026", "count", "28mar"),
  F("ases", 79_127, "ases", 2026, "apnic-weekly", "count", "22aug"),
  F("transitAses", 11_115, "ases", 2026, "apnic-weekly", "count", "22aug"),
  F("bgpRoutes", 1e6, "routes", 2025, "huston-bgp", "count", null, "over"),
  F("rootIdentities", 13, "rootIdentities", 2026, "root-servers", "count"),
  F("rootOperators", 12, "operators", 2026, "root-servers", "count"),
  // Physics and units (exact or standard values used by the calculators)
  F("lightVacuum", 299_792_458, "metresPerSecond", 2019, "bipm-si", "exact"),
  F("fibreIndex", 1.4682, "groupIndex", 2026, "corning-fibre", "count"),
  F("earthRadius", 6371, "km", 2026, "nasa-earth", "count"),
  F("moonDistance", 384_400, "km", 2026, "nasa-moon", "count"),
  F("au", 149_597_870_700, "metres", 2012, "iau-au", "exact"),
  F("universeAge", 13.8e9, "years", 2018, "planck-2018", "estimate"),
  F("blurayCapacity", 25, "GBPerLayer", 2026, "bd-spec", "count"),
  F("blurayThickness", 1.2, "mm", 2026, "bd-spec", "count"),
  F("smsBytes", 140, "bytes", 2026, "3gpp-sms", "exact"),
  F("siQuetta", 1e30, "factor", 2022, "bipm-prefixes", "exact"),
  F("iecKibi", 1024, "factor", 1998, "nist-binary", "exact"),
];

export const FACT_BY_ID = new Map(FACTS.map((f) => [f.id, f]));

/** The facts shown as cards at the top of the page. */
export const HEADLINE_FACTS = ["users", "sites", "domains", "cables", "datasphere", "dcElectricity"];

/**
 * Yearly series for the growth chart. Only years with a sourced value are listed;
 * missing years are gaps. `source` per point, because revisions differ between editions.
 */
export const SERIES = [
  {
    id: "users",
    unit: "people",
    kind: "estimate",
    points: [
      { year: 2019, value: 4.1e9, source: "itu-ff2019" },
      { year: 2024, value: 5.8e9, source: "itu-ff2025" },
      { year: 2025, value: 6.1e9, source: "itu-ff2026-pr" },
      { year: 2026, value: 6.3e9, source: "itu-ff2026" },
    ],
  },
  {
    id: "sites",
    unit: "sites",
    kind: "count",
    points: [
      { year: 2023, value: 1_132_268_801, source: "netcraft-2023-01", period: "jan" },
      { year: 2024, value: 1_079_154_539, source: "netcraft-2024-01", period: "jan" },
      { year: 2025, value: 1_161_445_625, source: "netcraft-2025-01", period: "jan" },
      { year: 2026, value: 1_376_952_390, source: "netcraft-2026-01", period: "jan" },
    ],
  },
  {
    id: "domains",
    unit: "domains",
    kind: "count",
    points: [
      { year: 2024, value: 364.3e6, source: "dnib-2024q4", period: "Q4" },
      { year: 2025, value: 386.9e6, source: "dnib-2025q4", period: "Q4" },
      { year: 2026, value: 411.6e6, source: "dnib-2026q3", period: "Q3" },
    ],
  },
  {
    id: "ixTraffic",
    unit: "EBPerYear",
    kind: "count",
    points: [
      { year: 2020, value: 32, source: "decix-2020" },
      { year: 2021, value: 38, source: "decix-2021" },
      { year: 2022, value: 48, source: "decix-2022" },
      { year: 2023, value: 59, source: "decix-2023" },
      { year: 2024, value: 68, source: "decix-2024" },
      { year: 2025, value: 79, source: "decix-2025" },
    ],
  },
  {
    id: "ipv6",
    unit: "percentOfGoogleUsers",
    kind: "count",
    points: [
      { year: 2014, value: 5, source: "isoc-ipv6-2014", period: "dec" },
      { year: 2015, value: 8, source: "isoc-ipv6-2015", period: "sep" },
      { year: 2022, value: 40, source: "isoc-ipv6-2022", period: "30apr" },
      { year: 2025, value: 49.56, source: "isoc-ipv6-2026", period: "21jun" },
      { year: 2026, value: 50.1, source: "isoc-ipv6-2026", period: "28mar" },
    ],
  },
];
export const SERIES_YEARS = { min: 2014, max: 2026 };
