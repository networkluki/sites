// The history cards: [id, year, sources, [English title, text], [Swedish title, text]].
const ROWS = [
  ["vaccine-se", "1801–1816", ["scb-smallpox"],
    ["Sweden starts to vaccinate", "The first vaccination against smallpox in Sweden was made in 1801. In 1816 vaccination of children became compulsory."],
    ["Sverige börjar vaccinera", "Den första vaccinationen mot smittkoppor i Sverige gjordes 1801. År 1816 infördes obligatorisk vaccination av barn."]],
  ["snow", "1854", ["cdc-snow", "ucla-snow"],
    ["The pump on Broad Street", "In late August cholera struck a part of London. The physician John Snow traced the deaths and suspected one water pump on Broad Street. Its handle was removed on 8 September 1854. The outbreak was probably already waning by then, but the method – to ask who fell ill, where, and what they had in common – became a model for epidemiology."],
    ["Pumpen på Broad Street", "I slutet av augusti drabbades en del av London av kolera. Läkaren John Snow kartlade dödsfallen och misstänkte en vattenpump på Broad Street. Pumphandtaget togs bort den 8 september 1854. Utbrottet var troligen redan på väg att avta, men metoden – att fråga vilka som blev sjuka, var och vad de hade gemensamt – blev en förebild för epidemiologin."]],
  ["flu-world", "1918–1920", ["johnson", "cdc-1918"],
    ["The Spanish flu in the world", "The influenza came in waves, in many places three. About a third of the people in the world are estimated to have been infected. One study puts the deaths at the order of 50 million, and stresses that the real number may be considerably higher."],
    ["Spanska sjukan i världen", "Influensan kom i vågor, på många håll tre. Ungefär en tredjedel av världens befolkning beräknas ha smittats. En studie anger antalet döda till i storleksordningen 50 miljoner och betonar att det verkliga antalet kan vara betydligt högre."]],
  ["flu-se", "1918–1919", ["uppsala"],
    ["The Spanish flu in Sweden", "The disease reached Sweden in June 1918. At least a third of the 5.8 million inhabitants were infected, and about 34,500 people died of influenza during the first year. In Uppsala, most of those who died in hospital were young adults."],
    ["Spanska sjukan i Sverige", "Sjukdomen nådde Sverige i juni 1918. Minst en tredjedel av de 5,8 miljoner invånarna smittades, och omkring 34 500 personer dog i influensa under det första året. I Uppsala var de flesta som dog på sjukhuset unga vuxna."]],
  ["polio-se", "1953", ["scb-polio"],
    ["The last large polio epidemic in Sweden", "About 5,000 people fell ill in 1953, of whom around 3,000 were paralysed. General vaccination began in 1957, and in 1963 no cases were reported."],
    ["Den sista stora polioepidemin i Sverige", "Omkring 5 000 personer insjuknade 1953, och cirka 3 000 av dem fick förlamningar. Allmän vaccination började 1957, och 1963 rapporterades inga fall."]],
  ["stockholm", "1963", ["lt-smallpox"],
    ["Smallpox in Stockholm", "The last cases of smallpox in Sweden occurred in Stockholm from March to June 1963."],
    ["Smittkoppor i Stockholm", "De sista fallen av smittkoppor i Sverige inträffade i Stockholm från mars till juni 1963."]],
  ["eradication", "1977–1980", ["who-smallpox"],
    ["Smallpox disappears", "The last known natural case was in Somalia in 1977. The end of smallpox was confirmed in December 1979, and in May 1980 the World Health Assembly declared the world free from it. It is the only human disease that has been eradicated."],
    ["Smittkopporna försvinner", "Det sista kända naturliga fallet var i Somalia 1977. I december 1979 bekräftades att sjukdomen var borta, och i maj 1980 förklarade Världshälsoförsamlingen världen fri från smittkoppor. Det är den enda sjukdom hos människor som har utrotats."]],
  ["covid", "2020–2023", ["who-covid", "excess", "svt-covid"],
    ["COVID-19", "WHO declared an international public health emergency on 30 January 2020, and the first case in Sweden was announced the next day. From 11 March 2020 WHO described the outbreak as a pandemic. The emergency ended on 5 May 2023, but the disease remains. WHO estimates that 14.8 million more people than expected died in the world in 2020 and 2021. Countries chose different measures, and how those worked is still being studied; this page does not take a side."],
    ["Covid-19", "WHO utlyste ett internationellt hälsonödläge den 30 januari 2020, och dagen därpå meddelades det första fallet i Sverige. Från den 11 mars 2020 beskrev WHO utbrottet som en pandemi. Nödläget upphörde den 5 maj 2023, men sjukdomen finns kvar. WHO beräknar att 14,8 miljoner fler människor än väntat dog i världen under 2020 och 2021. Länder valde olika åtgärder, och hur de fungerade studeras fortfarande; den här sidan tar inte ställning."]],
];
const word = ([title, text]) => Object.freeze({ title, text });
export const HISTORY = Object.freeze(ROWS.map(([id, year, src, en, sv]) => Object.freeze({ id, year, src: Object.freeze(src), en: word(en), sv: word(sv) })));
