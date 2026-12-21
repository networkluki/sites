// The sources behind the events. Each event cites one source id. "wp<year>" is the English
// Wikipedia overview of that year and "wpse<year>" the overview "<year> in Sweden"; the named
// sources are pages about one event. Titles stay in their original language. Pure.
import { EVENTS } from "./data/index.js?v=aa0b3af35e";

const source = (id, title, publisher, year, url) => Object.freeze({ id, title, publisher, year, url });

export const NAMED = Object.freeze([
  source("nobelFirst", "The very first Nobel Prizes", "NobelPrize.org", 1901, "https://www.nobelprize.org/prizes/lists/the-very-first-nobel-prizes/"),
  source("snlUnion", "Unionsoppløsningen i 1905", "Store norske leksikon", 1905, "https://snl.no/Unionsoppl%C3%B8sningen_i_1905"),
  source("versailles", "The Treaty of Versailles", "The National Archives (UK)", 1919, "https://www.nationalarchives.gov.uk/explore-the-collection/stories/the-treaty-of-versailles/"),
  source("rostratt", "Kampen om rösträtten", "Sveriges riksdag", 1921, "https://www.riksdagen.se/sv/sa-fungerar-riksdagen/riksdagens-historia/kampen-om-rostratten/"),
  source("league", "League of Nations", "United Nations Geneva", 1920, "https://www.ungeneva.org/en/history/league-of-nations"),
  source("hitler", "Hitler appointed chancellor", "United States Holocaust Memorial Museum", 1933, "https://encyclopedia.ushmm.org/content/en/timeline-event/holocaust/1933-1938/hitler-appointed-chancellor"),
  source("poland", "German invasion of Poland", "United States Holocaust Memorial Museum", 1939, "https://encyclopedia.ushmm.org/content/en/timeline-event/german-invasion-of-poland"),
  source("ve", "What you need to know about VE Day", "Imperial War Museums", 1945, "https://www.iwm.org.uk/history/what-you-need-to-know-about-ve-day"),
  source("udhr", "Universal Declaration of Human Rights", "United Nations", 1948, "https://www.un.org/en/universal-declaration-human-rights/"),
  source("sputnik", "Sputnik and the dawn of the space age", "NASA", 1957, "https://www.nasa.gov/history/sputnik/index.html"),
  source("gagarin", "“I see Earth! It is so beautiful!”", "European Space Agency (ESA)", 1961, "https://www.esa.int/Science_Exploration/Human_and_Robotic_Exploration/I_see_Earth!_It_is_so_beautiful!"),
  source("dagenH", "Högertrafikomläggningen 50 år", "Sveriges Radio", 1967, "https://sverigesradio.se/artikel/6765227"),
  source("apollo11", "Apollo 11 mission overview", "NASA", 1969, "https://www.nasa.gov/missions/apollo/apollo-11-mission-overview/"),
  source("chernobyl", "Chernobyl accident 1986", "World Nuclear Association", 1986, "https://world-nuclear.org/ukraine-information/chernobyl-accident.aspx"),
  source("berlinWall", "The day the Berlin Wall fell in November 1989", "The Federal Government of Germany", 1989, "https://www.bundesregierung.de/breg-en/service/the-day-berlin-wall-fell-in-november-1989-404490"),
  source("estonia", "852 die as the Estonia sinks in the Baltic Sea", "History (UK)", 1994, "https://www.history.co.uk/this-day-in-history/28-september/852-die-as-the-estonia-sinks-in-the-baltic-sea"),
  source("euSweden", "Sveriges väg till EU-medlemskap", "Regeringskansliet", 1995, "https://regeringen.se/sa-styrs-sverige/regeringens-arbete-pa-eu-niva/sveriges-vag-till-eu-medlemskap/"),
  source("paris", "Key aspects of the Paris Agreement", "UNFCCC", 2015, "https://unfccc.int/most-requested/key-aspects-of-the-paris-agreement"),
  source("covid", "WHO declares that virus crisis is now a pandemic", "PBS NewsHour", 2020, "https://www.pbs.org/newshour/world/who-declares-that-virus-crisis-is-now-a-pandemic"),
  source("brexit", "UK to formally leave EU on Friday 31 January 2020", "Greenberg Traurig", 2020, "https://gtlaw.com/en/insights/2020/1/uk-to-formally-leave-eu-on-friday-31-january-2020"),
  source("floyd", "George Floyd reverberates globally", "NPR", 2020, "https://www.npr.org/2020/05/31/866428272/george-floyd-reverberates-globally-thousands-protest-in-germany-u-k-canada"),
  source("biden", "Biden wins the presidency", "PBS NewsHour", 2020, "https://www.pbs.org/newshour/live-update/elections-2020-updates/biden-wins-the-presidency"),
  source("vaccine", "UK marks one year since deploying world’s first COVID-19 vaccine", "GOV.UK", 2021, "https://www.gov.uk/government/news/uk-marks-one-year-since-deploying-worlds-first-covid-19-vaccine"),
  source("capitol", "A timeline of the Jan. 6 Capitol attack", "NPR", 2022, "https://www.npr.org/2022/01/05/1069977469/a-timeline-of-how-the-jan-6-attackunfolded-including-who-said-what-and-when"),
  source("kabul", "The Taliban win control of Afghanistan as the U.S.-backed government collapses", "NPR", 2021, "https://www.npr.org/2021/08/15/1027860324/the-taliban-win-control-of-afghanistan-as-the-u-s-backed-government-collapses"),
  source("andersson", "Sweden's first female leader quit after a few hours; she was just reelected", "NPR / NHPR", 2021, "https://www.nhpr.org/2021-11-29/swedens-first-female-leader-quit-last-week-after-a-few-hours-she-was-just-reelected"),
  source("webb", "Webb liftoff on Ariane 5 to unlock secrets of the Universe", "European Space Agency (ESA)", 2021, "https://esa.int/Science_Exploration/Space_Science/Webb/Webb_liftoff_on_Ariane_5_to_unlock_secrets_of_the_Universe"),
  source("natoSweden", "History of Sweden and NATO", "Government Offices of Sweden", 2024, "https://government.se/government-policy/sweden-in-nato/history-of-sweden-and-nato/"),
  source("election2022", "Ulf Kristersson approved as Prime Minister", "Sveriges riksdag", 2022, "https://www.riksdagen.se/en/news/articles/2022/oct/17/ulf-kristersson-approved-as-prime-minister_cms40110c18-74aa-4e0b-a28e-19df166633dben/"),
  source("queen", "Announcement of the death of the Queen", "The Royal Household", 2022, "https://royal.gov.uk/announcement-death-queen"),
  source("pop8", "Day of Eight Billion, 15 November 2022", "UN DESA Population Division", 2022, "https://www.un.org/development/desa/pd/node/4259"),
  source("chatgpt", "ChatGPT turns one today", "RTÉ", 2023, "https://www.rte.ie/news/business/2023/1130/1419291-chatgpt-turns-one-today"),
  source("turkeyQuake", "M 7.8 – Pazarcik earthquake, Kahramanmaras earthquake sequence", "USGS", 2023, "https://earthquake.usgs.gov/earthquakes/eventpage/us6000jllz"),
  source("covidEnd", "WHO ends global health emergency declaration for COVID-19", "NPR", 2023, "https://www.npr.org/sections/goatsandsoda/2023/05/05/1174269442/who-ends-global-health-emergency-declaration-for-covid-19"),
  source("oct7", "1 year into the Israel-Hamas war: The grim human toll by the numbers", "ABC News", 2024, "https://abcnews.com/International/israel-hamas-war-death-toll-1-year/story?id=114458943"),
  source("chandrayaan", "India on the moon! Chandrayaan-3 becomes 1st probe to land near lunar south pole", "Space.com", 2023, "https://www.space.com/india-chandrayaan-3-moon-landing-success"),
  source("finlandNato", "President Niinistö: “A new era begins”", "President of the Republic of Finland", 2023, "https://www.presidentti.fi/en/news/president-niinisto-a-new-era-begins-finland-becomes-a-member-of-the-defence-alliance-nato/"),
  source("euPresidency", "Inriktningen för Sveriges ordförandeskap i EU", "Regeringskansliet", 2023, "https://www.regeringen.se/regeringens-politik/sveriges-eu-ordforandeskap/inriktningen-for-sveriges-ordforandeskap-i-eu/"),
  source("copernicus2024", "Global Climate Highlights 2024", "Copernicus Climate Change Service", 2025, "https://climate.copernicus.eu/global-climate-highlights-2024"),
  source("trump2024", "Trump sworn in as the 47th president of the United States", "BYU Universe", 2025, "https://universe.byu.edu/metro/nation/trump-sworn-in-as-the-47th-president-of-the-united-states"),
  source("assad", "Assad regime collapses as Syrian rebels seize control of Damascus", "Axios", 2024, "https://www.axios.com/2024/12/08/syria-damascus-assad-regime-collapse"),
  source("paris2024", "The competition schedule for Olympic Games Paris 2024", "Olympics.com", 2024, "https://olympics.com/en/news/the-competition-schedule-for-olympic-games-paris-2024-has-been-released"),
  source("laFires", "Eaton and Palisades Fires anniversary fact sheet", "County of Los Angeles", 2026, "https://file.lacounty.gov/SDSInter/lac/1199046_Eaton_Palisades_Fires_Anniversary_Fact_Sheet.pdf"),
  source("orebro", "School shooting in Örebro", "Krisinformation.se", 2025, "https://www.krisinformation.se/en/hazards-and-risks/disasters-and-incidents/2025/school-shooting-in-orebro/"),
  source("myanmar", "Myanmar: Earthquake – Mar 2025", "ReliefWeb (UN OCHA)", 2025, "https://reliefweb.int/disaster/eq-2025-000043-mmr"),
  source("tariffs", "Trump unveils sweeping 10% tariff and 'reciprocal' tariffs on dozens of nations", "NPR", 2025, "https://www.npr.org/2025/04/02/nx-s1-5345802/trump-tariffs-liberation-day"),
  source("pope", "Pope Francis, a towering figure on the world stage, dies at 88", "NPR", 2025, "https://www.npr.org/live-updates/pope-francis-death-catholic-church"),
  source("gaza2025", "Living hostages and Palestinian prisoners released as part of Gaza ceasefire", "PBS NewsHour", 2025, "https://www.pbs.org/newshour/world/living-hostages-and-palestinian-prisoners-released-as-part-of-gaza-ceasefire"),
  source("nobel2025", "The Nobel Peace Prize 2025 – Press release", "NobelPrize.org", 2025, "https://www.nobelprize.org/prizes/peace/2025/press-release/"),
  source("cop30", "COP30 outcome", "UN News", 2025, "https://news.un.org/en/story/2025/11/1166433"),
  source("iran2026", "U.S. and Israel say Iran supreme leader Khamenei is dead", "Axios", 2026, "https://www.axios.com/2026/02/28/iran-khamenei-killed-israel"),
  source("olympics2026", "Milano Cortina 2026", "Olympedia", 2026, "https://www.olympedia.org/editions/72"),
  source("artemis2", "Artemis II flight day 10: crew sets for final burn, splashdown", "NASA", 2026, "https://www.nasa.gov/blogs/missions/2026/04/10/artemis-ii-flight-day-10-crew-sets-for-final-burn-splashdown/"),
  source("hungary2026", "Peter Magyar wins Hungary election, unseating Viktor Orban after 16 years", "Al Jazeera", 2026, "https://www.aljazeera.com/news/2026/4/12/hungary-election-early-results-show-magyars-tisza-ahead-of-orbans-fidesz"),
  source("ebola2026", "Epidemic of Ebola disease in the DRC and Uganda determined a PHEIC", "World Health Organization", 2026, "https://www.who.int/news/item/17-05-2026-epidemic-of-ebola-disease-in-the-democratic-republic-of-the-congo-and-uganda-determined-a-public-health-emergency-of-international-concern"),
  source("worldcup2026", "Spain: unprecedented global double, new milestones at historic World Cup 2026", "FIFA", 2026, "https://inside.fifa.com/organisation/news/spain-unprecedented-global-double-new-milestones-historic-world-cup-2026"),
  source("election2026", "Results of the 2026 elections", "Valmyndigheten", 2026, "https://www.val.se/english/election-results/elections-to-the-riksdag-and-regional-and-municipal-councils/election-results-2026"),
  source("kristersson2026", "Ulf Kristersson (Mod) approved as Prime Minister", "Sveriges riksdag", 2026, "https://www.riksdagen.se/en/news/articles/2026/nov/30/ulf-kristersson-mod-approved-as-prime-minister_cmsf4457cab-d100-459b-a560-e21975e5b7e2en/"),
  source("nobel2026", "The Nobel Peace Prize 2026 – Press release", "NobelPrize.org", 2026, "https://www.nobelprize.org/prizes/peace/2026/press-release/"),
  source("midterms2026", "Democrats win full control of Congress", "OPB / NPR", 2026, "https://www.opb.org/article/2026/11/04/2026-midterms-democrats-win-the-senate/"),
]);

/** The year overviews that some event cites, built from the data (ids wp<year> and wpse<year>). */
function yearSources() {
  const out = [];
  const seen = new Set();
  for (const e of EVENTS) {
    const m = /^(wp|wpse)(\d{4})$/.exec(e.src);
    if (!m || seen.has(e.src)) continue;
    seen.add(e.src);
    const y = m[2];
    out.push(m[1] === "wp" ? source(e.src, y, "Wikipedia (English)", Number(y), `https://en.wikipedia.org/wiki/${y}`) : source(e.src, `${y} in Sweden`, "Wikipedia (English)", Number(y), `https://en.wikipedia.org/wiki/${y}_in_Sweden`));
  }
  return out;
}

export const SOURCES = Object.freeze([...NAMED, ...yearSources()]);
const BY_ID = new Map(SOURCES.map((s) => [s.id, s]));
export const getSource = (id) => BY_ID.get(id) ?? null;
export const isSafeUrl = (url) => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
};
