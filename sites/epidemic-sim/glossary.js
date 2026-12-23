// The glossary. Pure data: [id, English term, English text, Swedish term, Swedish text].
const ROWS = [
  ["agent", "agent-based model", "A model that follows separate individuals, like the crowd on this page.", "individbaserad modell", "En modell som följer enskilda individer, som folkmängden på den här sidan."],
  ["asymptomatic", "asymptomatic", "Infected without having symptoms.", "asymtomatisk", "Smittad utan att ha symtom."],
  ["cluster", "cluster", "Several cases close together in time and place.", "kluster", "Flera fall nära varandra i tid och rum."],
  ["compartment", "compartmental model", "A model that sorts a population into groups such as susceptible, infectious and recovered. SEIR is one.", "kompartmentmodell", "En modell som delar in en befolkning i grupper, till exempel mottagliga, smittsamma och tillfrisknade. SEIR är en sådan."],
  ["contact", "contact", "In the model: a meeting in which the infection could be passed on.", "kontakt", "I modellen: ett möte där smittan skulle kunna föras vidare."],
  ["coverage", "vaccination coverage", "The share of a population that has been vaccinated.", "vaccinationstäckning", "Andelen av en befolkning som är vaccinerad."],
  ["deterministic", "deterministic", "Without chance: the same start always gives the same result. The equations are deterministic.", "deterministisk", "Utan slump: samma start ger alltid samma resultat. Ekvationerna är deterministiska."],
  ["doubling", "doubling time", "The time it takes for the number of cases to double.", "fördubblingstid", "Den tid det tar för antalet fall att fördubblas."],
  ["efficacy", "vaccine efficacy", "How well a vaccine protects. In the model: the share of vaccinated people who become fully immune.", "vaccineffekt", "Hur väl ett vaccin skyddar. I modellen: andelen vaccinerade som blir helt immuna."],
  ["endemic", "endemic", "Constantly present in an area, without having to be brought in.", "endemisk", "Ständigt förekommande i ett område, utan att behöva föras in utifrån."],
  ["epidemic", "epidemic", "More cases of a disease than expected in an area during a certain time.", "epidemi", "Fler fall av en sjukdom än väntat i ett område under en viss tid."],
  ["epidemiology", "epidemiology", "The study of how diseases and health are distributed in populations, and why.", "epidemiologi", "Läran om hur sjukdomar och hälsa är fördelade i befolkningar, och varför."],
  ["excess", "excess mortality", "The number of deaths above what would be expected in normal times.", "överdödlighet", "Antalet dödsfall utöver vad som är att vänta under normala förhållanden."],
  ["exponential", "exponential growth", "Growth by the same share in every period, so that the doubling time stays the same.", "exponentiell tillväxt", "Tillväxt med samma andel varje period, så att fördubblingstiden är oförändrad."],
  ["exposed", "exposed (E)", "Infected but not yet able to infect others.", "exponerad (E)", "Smittad men ännu inte smittsam."],
  ["fatality", "case fatality rate", "The share of known cases that die. It depends on how many of the cases are found.", "letalitet", "Andelen av de kända fallen som dör. Den beror på hur många av fallen som upptäcks."],
  ["final", "final size", "The share of a population that has been infected when an outbreak is over.", "slutstorlek", "Andelen av en befolkning som har smittats när ett utbrott är över."],
  ["generation", "generation time", "The time from when a person is infected until that person infects someone else.", "generationstid", "Tiden från att en person smittas till att personen smittar någon annan."],
  ["herd", "herd immunity", "So many are immune that the infection cannot keep going, which also protects those who are not immune.", "flockimmunitet", "Så många är immuna att smittan inte kan hålla sig kvar, vilket också skyddar dem som inte är immuna."],
  ["immunity", "immunity", "Protection against an infection, after a disease or a vaccination. It can be partial and can fade.", "immunitet", "Skydd mot en smitta, efter sjukdom eller vaccination. Det kan vara ofullständigt och avta."],
  ["incidence", "incidence", "The number of new cases during a certain time.", "incidens", "Antalet nya fall under en viss tid."],
  ["incubation", "incubation period", "The time from infection to the first symptoms. It is not always the same as the time until a person can infect others.", "inkubationstid", "Tiden från smittotillfället till de första symtomen. Den är inte alltid densamma som tiden tills man blir smittsam."],
  ["infectious", "infectious (I)", "Able to infect others.", "smittsam (I)", "Kan smitta andra."],
  ["isolation", "isolation", "Keeping ill people apart from others. Quarantine is for people who may have been infected but are not ill.", "isolering", "Att hålla sjuka åtskilda från andra. Karantän gäller personer som kan ha smittats men inte är sjuka."],
  ["mortality", "mortality", "The number of deaths in relation to the whole population.", "mortalitet", "Antalet döda i förhållande till hela befolkningen."],
  ["npv", "negative predictive value", "The probability that a person with a negative test does not have the disease.", "negativt prediktivt värde", "Sannolikheten att en person med negativt test inte har sjukdomen."],
  ["pandemic", "pandemic", "An epidemic over a very large area, often several continents.", "pandemi", "En epidemi över ett mycket stort område, ofta flera världsdelar."],
  ["ppv", "positive predictive value", "The probability that a person with a positive test has the disease. It depends on how common the disease is.", "positivt prediktivt värde", "Sannolikheten att en person med positivt test har sjukdomen. Det beror på hur vanlig sjukdomen är."],
  ["prevalence", "prevalence", "The share of a population that has a disease at a certain time.", "prevalens", "Andelen av en befolkning som har en sjukdom vid en viss tidpunkt."],
  ["r0", "basic reproduction number (R0)", "How many a typical case infects on average when nobody is immune and nothing is done.", "basalt reproduktionstal (R0)", "Hur många ett typiskt fall i genomsnitt smittar när ingen är immun och inga åtgärder vidtas."],
  ["re", "effective reproduction number (Re)", "How many each case infects on average right now, with the immunity and the measures there are.", "effektivt reproduktionstal (Re)", "Hur många varje fall i genomsnitt smittar just nu, med den immunitet och de åtgärder som finns."],
  ["sensitivity", "sensitivity", "The share of ill people whom a test finds.", "sensitivitet", "Andelen sjuka som ett test hittar."],
  ["specificity", "specificity", "The share of healthy people for whom a test is negative.", "specificitet", "Andelen friska som får negativt svar på ett test."],
  ["stochastic", "stochastic", "With chance: the same start can give different results. The crowd is stochastic.", "stokastisk", "Med slump: samma start kan ge olika resultat. Folkmängden är stokastisk."],
  ["superspreading", "superspreading", "When a few people or events are behind a large share of the infections.", "superspridning", "När några få personer eller händelser ligger bakom en stor del av smittspridningen."],
  ["susceptible", "susceptible (S)", "Not immune: can be infected.", "mottaglig (S)", "Inte immun: kan smittas."],
];
export const TERMS = Object.freeze(ROWS.map(([id, en, enText, sv, svText]) => Object.freeze({ id, en: Object.freeze({ term: en, text: enText }), sv: Object.freeze({ term: sv, text: svText }) })));

/** The terms that contain the search words, in the language's own order. */
export function searchTerms(query, lang) {
  const words = String(query ?? "").toLowerCase().trim().slice(0, 60);
  return TERMS.filter((t) => !words || `${t[lang].term} ${t[lang].text}`.toLowerCase().includes(words)).sort((a, b) => a[lang].term.localeCompare(b[lang].term, lang));
}
