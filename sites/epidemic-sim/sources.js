// Sources: [id, title, publisher, url, how]. how: "abstract" when the authors' summary was read,
// "excerpt" when only a search excerpt could be read while the page was made, "memory" when the
// entry is a pointer that was not opened.
const doi = (d) => `https://doi.org/${d}`;
const ROWS = [
  ["guerra", "Guerra et al. (2017): The basic reproduction number (R0) of measles: a systematic review", "The Lancet Infectious Diseases", doi("10.1016/S1473-3099(17)30307-9"), "abstract"],
  ["biggerstaff", "Biggerstaff et al. (2014): Estimates of the reproduction number for seasonal, pandemic, and zoonotic influenza: a systematic review", "BMC Infectious Diseases", doi("10.1186/1471-2334-14-480"), "abstract"],
  ["gani", "Gani and Leach (2001): Transmission potential of smallpox in contemporary populations", "Nature", doi("10.1038/414748a"), "abstract"],
  ["polio-r0", "Fine and Carneiro (1999): Transmissibility and persistence of oral polio vaccine viruses", "American Journal of Epidemiology", doi("10.1093/oxfordjournals.aje.a009924"), "abstract"],
  ["alimohamadi", "Alimohamadi et al. (2020): Estimate of the Basic Reproduction Number for COVID-19: A Systematic Review and Meta-analysis", "Journal of Preventive Medicine and Public Health", doi("10.3961/jpmph.20.076"), "abstract"],
  ["omicron", "Liu and Rocklöv (2022): The effective reproductive number of the Omicron variant of SARS-CoV-2 is several times relative to Delta", "Journal of Travel Medicine", doi("10.1093/jtm/taac037"), "excerpt"],
  ["lipsitch", "Lipsitch et al. (2003): Transmission dynamics and control of severe acute respiratory syndrome", "Science", doi("10.1126/science.1086616"), "abstract"],
  ["mers", "Cauchemez et al. (2014): Middle East respiratory syndrome coronavirus: quantification of the extent of the epidemic, surveillance biases, and transmissibility", "The Lancet Infectious Diseases", doi("10.1016/S1473-3099(13)70304-9"), "abstract"],
  ["ebola", "WHO Ebola Response Team (2014): Ebola virus disease in West Africa – the first 9 months of the epidemic and forward projections", "New England Journal of Medicine", doi("10.1056/NEJMoa1411100"), "abstract"],
  ["fine", "Fine, Eames and Heymann (2011): “Herd immunity”: a rough guide", "Clinical Infectious Diseases", doi("10.1093/cid/cir007"), "abstract"],
  ["wallinga", "Wallinga and Lipsitch (2007): How generation intervals shape the relationship between growth rates and reproductive numbers", "Proceedings of the Royal Society B", doi("10.1098/rspb.2006.3754"), "abstract"],
  ["lloyd", "Lloyd-Smith et al. (2005): Superspreading and the effect of individual variation on disease emergence", "Nature", doi("10.1038/nature04153"), "abstract"],
  ["primer", "Modeling the COVID-19 pandemic: A primer and overview of mathematical epidemiology", "arXiv", "https://arxiv.org/pdf/2104.08118", "excerpt"],
  ["bmj", "Altman and Bland (1994): Diagnostic tests 2: predictive values", "BMJ", "https://www.bmj.com/content/309/6947/102.1.long", "excerpt"],
  ["cdc-snow", "150th Anniversary of John Snow and the Pump Handle (2004)", "CDC, Morbidity and Mortality Weekly Report", "https://www.cdc.gov/mmwr/preview/mmwrhtml/mm5334a1.htm", "excerpt"],
  ["ucla-snow", "The Broad Street pump outbreak", "UCLA Fielding School of Public Health", "https://epi-snow.ph.ucla.edu/Stream2_BSPoutbreak_f.html", "excerpt"],
  ["johnson", "Johnson and Mueller (2002): Updating the accounts: global mortality of the 1918–1920 “Spanish” influenza pandemic", "Bulletin of the History of Medicine", doi("10.1353/bhm.2002.0022"), "abstract"],
  ["cdc-1918", "History of 1918 Flu Pandemic", "CDC (archive)", "https://archive.cdc.gov/www_cdc_gov/flu/pandemic-resources/1918-commemoration/1918-pandemic-history.htm", "excerpt"],
  ["uppsala", "Holtenius and Gillman (2014): The Spanish flu in Uppsala", "Infection Ecology & Epidemiology", doi("10.3402/iee.v4.21528"), "abstract"],
  ["scb-smallpox", "När vaccinationerna utrotade smittkopporna", "SCB", "https://www.scb.se/hitta-statistik/redaktionellt/nar-vaccinationerna-utrotade-smittkopporna/", "excerpt"],
  ["lt-smallpox", "Smittkoppor – utrotad sjukdom och potentiellt terroristvapen (2002)", "Läkartidningen", "https://lakartidningen.se/digitala-arkivet/digitala-arkivet-2002/smittkoppor-utrotad-sjukdom-och-potentiellt-terroristvapen-summary/", "excerpt"],
  ["scb-polio", "Polio, epidemi och vaccin i SCB:s källor", "SCB", "https://www.scb.se/hitta-statistik/redaktionellt/polio-epidemi-och-vaccin-i-scbs-kallor/", "excerpt"],
  ["who-smallpox", "WHO commemorates the 40th anniversary of smallpox eradication (2019)", "World Health Organization", "https://www.who.int/news/item/13-12-2019-who-commemorates-the-40th-anniversary-of-smallpox-eradication", "excerpt"],
  ["who-covid", "WHO Director-General's opening remarks at the media briefing – 5 May 2023", "World Health Organization", "https://www.who.int/news-room/speeches/item/who-director-general-s-opening-remarks-at-the-media-briefing---5-may-2023", "excerpt"],
  ["excess", "Msemburi et al. (2023): The WHO estimates of excess mortality associated with the COVID-19 pandemic", "Nature", doi("10.1038/s41586-022-05522-2"), "abstract"],
  ["svt-covid", "Coronaviruset bekräftat i Jönköping (2020)", "SVT Nyheter", "https://www.svt.se/nyheter/lokalt/jonkoping/coronaviruset-bekraftat-i-jonkoping", "excerpt"],
  ["fohm", "Folkhälsomyndigheten, start page", "Public Health Agency of Sweden", "https://www.folkhalsomyndigheten.se/", "memory"],
  ["1177", "Vaccinationer", "1177", "https://www.1177.se/undersokning-behandling/vaccinationer/", "excerpt"],
];
export const SOURCES = Object.freeze(ROWS.map(([id, title, publisher, url, how]) => Object.freeze({ id, title, publisher, url, how })));
export const SOURCE_IDS = Object.freeze(SOURCES.map((s) => s.id));
export const getSource = (id) => SOURCES.find((s) => s.id === id) ?? null;
/** What the model, the equations and the calculators build on. */
export const PART_SOURCES = Object.freeze({
  equations: ["primer", "wallinga", "fine"],
  test: ["bmj"],
  help: ["fohm", "1177"],
});
/** Only plain https links without credentials may become links on the page. */
export function isSafeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}
