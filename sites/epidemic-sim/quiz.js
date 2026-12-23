// Quiz questions. Pure data; src points to sources.js.
const q = (id, answer, src, en, sv) => {
  const words = ([question, options, explain]) => Object.freeze({ q: question, options: Object.freeze(options), explain });
  return Object.freeze({ id, answer, src, en: words(en), sv: words(sv) });
};
export const QUESTIONS = Object.freeze([
  q("q1", 1, "guerra",
    ["What does R0 tell you?", ["How many people die of a disease", "How many a typical case infects when nobody is immune", "How many days a person is ill"], "R0 is an average for a population where everyone can be infected. It says nothing about how ill people become."],
    ["Vad anger R0?", ["Hur många som dör av en sjukdom", "Hur många ett typiskt fall smittar när ingen är immun", "Hur många dagar en person är sjuk"], "R0 är ett medelvärde för en befolkning där alla kan smittas. Det säger inget om hur sjuk man blir."]),
  q("q2", 0, "primer",
    ["When does the number of ill people begin to fall?", ["When Re drops below 1", "When R0 drops below 1", "When everyone has been infected"], "Below 1 each case infects fewer than one other. That can happen long before everyone has been infected."],
    ["När börjar antalet sjuka minska?", ["När Re sjunker under 1", "När R0 sjunker under 1", "När alla har smittats"], "Under 1 smittar varje fall färre än en annan person. Det kan ske långt innan alla har smittats."]),
  q("q3", 2, "fine",
    ["R0 is 4 and people mix evenly. How many must be immune for outbreaks to shrink?", ["25%", "50%", "More than 75%"], "The threshold is 1 − 1/R0 = 1 − 1/4 = 75%."],
    ["R0 är 4 och alla blandas jämnt. Hur många måste vara immuna för att utbrott ska krympa?", ["25 %", "50 %", "Fler än 75 %"], "Tröskeln är 1 − 1/R0 = 1 − 1/4 = 75 %."]),
  q("q4", 1, "wallinga",
    ["Ten people are ill and the number doubles every third day. How many are ill after 30 days if nothing changes?", ["100", "About 10,000", "About 300"], "30 days are ten doublings, and 2 multiplied by itself ten times is 1,024. That makes 10,240 people."],
    ["Tio personer är sjuka och antalet fördubblas var tredje dag. Hur många är sjuka efter 30 dagar om inget ändras?", ["100", "Ungefär 10 000", "Ungefär 300"], "30 dagar är tio fördubblingar, och 2 multiplicerat med sig självt tio gånger är 1 024. Det blir 10 240 personer."]),
  q("q5", 2, "bmj",
    ["1% of the people have a disease. A test is right in 95% of the ill and in 95% of the healthy. You test positive. How likely is it that you have the disease?", ["95%", "About 50%", "About 16%"], "Of 10,000 people 95 of the 100 ill test positive, but so do 495 of the 9,900 healthy. 95 of 590 is 16%."],
    ["1 % av befolkningen har en sjukdom. Ett test ger rätt svar för 95 % av de sjuka och 95 % av de friska. Du testar positivt. Hur sannolikt är det att du har sjukdomen?", ["95 %", "Ungefär 50 %", "Ungefär 16 %"], "Av 10 000 personer testar 95 av de 100 sjuka positivt, men det gör också 495 av de 9 900 friska. 95 av 590 är 16 %."]),
  q("q6", 0, "lloyd",
    ["One infected person comes to a town, and R0 is 2. Is an outbreak certain?", ["No, by chance the infection can die out", "Yes, R0 is above 1", "Yes, but only in big towns"], "R0 is an average. The first person may infect nobody, and then it ends there. Outbreaks are uncertain while cases are few."],
    ["En smittad person kommer till en stad och R0 är 2. Är ett utbrott säkert?", ["Nej, smittan kan dö ut av en slump", "Ja, R0 är större än 1", "Ja, men bara i stora städer"], "R0 är ett medelvärde. Den första personen kanske inte smittar någon, och då tar det slut där. Utbrott är osäkra så länge fallen är få."]),
  q("q7", 1, "primer",
    ["Why does the crowd in this simulator usually infect fewer than the equations say?", ["The equations are wrong", "People meet the same few persons at home, at work and at school", "The crowd is healthier"], "Once your family has been infected, meeting them again leads nowhere. The equations let everybody meet everybody."],
    ["Varför smittas oftast färre i simulatorns folkmängd än enligt ekvationerna?", ["Ekvationerna är fel", "Människor träffar samma få personer hemma, på jobbet och i skolan", "Folkmängden är friskare"], "När familjen redan har smittats leder nya möten med den ingenvart. I ekvationerna möter alla varandra."]),
  q("q8", 2, "who-smallpox",
    ["Which human disease has been eradicated?", ["Polio", "Measles", "Smallpox"], "The last known natural case was in Somalia in 1977, and in May 1980 the World Health Assembly declared the world free from smallpox."],
    ["Vilken sjukdom hos människor har utrotats?", ["Polio", "Mässling", "Smittkoppor"], "Det sista kända naturliga fallet var i Somalia 1977, och i maj 1980 förklarade Världshälsoförsamlingen världen fri från smittkoppor."]),
  q("q9", 0, "cdc-snow",
    ["What did John Snow suspect in London in 1854?", ["That cholera spread through the water from a pump", "That cholera spread through bad smells", "That cholera came from rats"], "The handle of the pump on Broad Street was removed on 8 September 1854. What causes cholera was debated for decades after that."],
    ["Vad misstänkte John Snow i London 1854?", ["Att kolera spreds med vattnet från en pump", "Att kolera spreds med dålig lukt", "Att kolera kom från råttor"], "Handtaget till pumpen på Broad Street togs bort den 8 september 1854. Orsaken till kolera var omdebatterad i årtionden därefter."]),
  q("q10", 1, "primer",
    ["What does it mean to flatten the curve?", ["That nobody falls ill", "That fewer are ill at the same time", "That the outbreak ends sooner"], "The peak becomes lower and comes later. The outbreak then often lasts longer."],
    ["Vad betyder det att platta till kurvan?", ["Att ingen blir sjuk", "Att färre är sjuka samtidigt", "Att utbrottet tar slut tidigare"], "Toppen blir lägre och kommer senare. Utbrottet varar då ofta längre."]),
]);
