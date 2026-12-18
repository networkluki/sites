// Kurstexten på svenska. Samma nycklar och samma blockstruktur som content-en.js (kontrolleras av
// enhetstesterna). Block: { p } stycke, { h } underrubrik, { ul } / { ol } listor, { f } formel,
// { note } ruta, { table: { caption, head, rows } }. Text mellan `grav accent` visas som kod.

export const CONTENT_SV = {
  intro: {
    title: "Vad data science är",
    lead: "Data science är hantverket att besvara frågor med data: samla in den, städa den, titta på den, bygga modeller och förklara vad man kom fram till.",
    explain: [
      { p: "De flesta projekt följer samma varv, oavsett ämne. Man går sällan igenom det bara en gång: det man ser när man utforskar skickar en ofta tillbaka för att samla in eller städa mer." },
      { h: "Arbetsflödet" },
      {
        ol: [
          "Fråga: bestäm vad du vill veta och hur ett användbart svar skulle se ut.",
          "Samla in: hitta eller ta fram data: filer, databaser, enkäter, sensorer.",
          "Städa: rätta datatyper, hantera saknade värden och ta bort dubbletter och uppenbara fel.",
          "Utforska: sammanfatta och rita upp data tills du förstår vad som finns i den.",
          "Modellera: beskriv ett mönster med statistik eller maskininlärning.",
          "Utvärdera: kontrollera hur bra modellen fungerar på data den inte har sett.",
          "Kommunicera: förklara resultatet, och hur säker du är, för dem som behöver det.",
        ],
      },
      { h: "Roller" },
      {
        ul: [
          "En dataanalytiker (data analyst) besvarar frågor med befintlig data: frågor mot databaser, sammanställningar, diagram och rapporter.",
          "En data scientist bygger dessutom modeller: experiment, prognoser och statistisk slutledning.",
          "En data engineer bygger och sköter de flöden och databaser som gör data tillgänglig och pålitlig.",
        ],
      },
      { p: "Titlarna överlappar och skiljer sig mellan arbetsplatser. I ett litet team gör ofta en person alla tre sakerna." },
      { h: "Vad man ska lära sig, och i vilken ordning" },
      {
        ol: [
          "Tillräckligt med programmering för att läsa in en fil och arbeta med en tabell (Python är ett vanligt förstaval).",
          "Beskrivande statistik och diagram, så att du kan granska data kritiskt.",
          "Sannolikhet och vad ett stickprov är, så att du vet vad slumpen ensam kan åstadkomma.",
          "Regression och grunderna i maskininlärning, också hur man utvärderar en modell ärligt.",
          "Övning på riktig, rörig data, och övning i att förklara vad du kom fram till.",
        ],
      },
      { p: "Kursen följer den ordningen. Varje modul har en kort förklaring, ett genomräknat exempel, något att prova, ett Python-exempel och några frågor." },
    ],
    example: [
      { p: "En kaféägare undrar: säljer vi mer kaffe soliga dagar? Det är frågan. Hon samlar in en veckas försäljning och antecknar vädret. En dag saknas siffran, så den dagen utelämnas (städning). Medelvärdet är 115 koppar regniga dagar och ungefär 182 soliga dagar (utforskning)." },
      { p: "Är det ett svar? Inte än. Sex dagar är mycket lite data, och lördagar kan skilja sig från vardagar oavsett väder. En ärlig rapport säger: soliga dagar sålde mer den här veckan, och vi behöver fler veckor för att veta om det håller." },
    ],
    code: [{ title: "Kaféexemplet i pandas", lead: "pandas är det mest använda Python-biblioteket för tabeller. Här läser det in veckan, tar bort den ofullständiga dagen och räknar ut medelvärdet per vädertyp." }],
    mistakes: [
      "Att börja med verktyget eller modellen i stället för frågan.",
      "Att hoppa över utforskandet och lita på en siffra man aldrig har sett uppritad.",
      "Att redovisa ett resultat utan att säga hur mycket data det bygger på.",
      "Att se städningen som en syssla att skynda sig igenom: den tar oftast mest tid, och misstag där följer med hela vägen.",
    ],
    quiz: [
      {
        q: "Vilket steg kommer först i ett data science-projekt?",
        options: ["Att välja modell", "Att bestämma frågan", "Att rita ett diagram", "Att städa data"],
        explain: "Allt annat beror på frågan: vilken data som behövs, vad som räknas som städat och hur resultatet ska bedömas.",
      },
      {
        q: "Vem bygger främst de flöden och databaser som gör data tillgänglig?",
        options: ["Data engineer", "Dataanalytikern", "Data scientist"],
        explain: "En data engineer bygger och sköter flöden och lagring. Analytiker och data scientists använder mest data.",
      },
      {
        q: "Kaféet sålde mer soliga dagar under en vecka. Vad är en rimlig slutsats?",
        options: ["Sol får folk att köpa kaffe", "Vädret har ingen betydelse", "Det är ett mönster värt att kontrollera med mer data"],
        explain: "En vecka är för lite för att utesluta slumpen eller andra förklaringar, till exempel veckodagen.",
      },
    ],
  },

  data: {
    title: "Grunderna om data",
    lead: "Nästan all data du möter är, eller kan göras om till, en tabell. Att veta vad rader, kolumner och värden betyder är början på varje analys.",
    explain: [
      { p: "I en tabell är en rad en observation (en person, en order, en dag) och en kolumn en variabel (ålder, pris, datum). En tabell över 500 kunder med 8 uppgifter om var och en har 500 rader och 8 kolumner." },
      { h: "Variabeltyper" },
      {
        table: {
          caption: "De fyra typer du möter oftast",
          head: ["Typ", "Exempel", "Vad du kan göra med den"],
          rows: [
            ["Numerisk", "ålder, pris, temperatur", "addera, räkna medelvärde, jämföra"],
            ["Kategorisk", "stad, produkt, färg", "räkna, gruppera"],
            ["Ordinal", "storlek S/M/L, betyg A–F", "räkna, gruppera, sortera (det finns en ordning, men stegen är inte lika stora)"],
            ["Datum och tid", "orderdatum, tidsstämpel", "sortera, räkna skillnader, gruppera per månad eller veckodag"],
          ],
        },
      },
      { p: "Typen avgör vad som är meningsfullt. Medelvärdet av postnummer är ett tal, men det betyder ingenting: ett postnummer är en kategori skriven med siffror." },
      { h: "Prydlig data (tidy data)" },
      { p: "En tabell är prydlig när varje variabel har sin egen kolumn, varje observation sin egen rad och varje värde sin egen cell. Verktyg som pandas och SQL är byggda för den formen, så ett första steg är ofta att forma om en tabell till den." },
      { h: "Saknade värden och extremvärden" },
      { p: "Ett saknat värde är en cell utan värde: frågan besvarades inte eller sensorn var avstängd. Ta först reda på varför det saknas. Sedan kan du utelämna de raderna, fylla i ett värde (och tala om att du gjorde det) eller behålla dem och använda metoder som klarar luckor. Låt aldrig ett saknat värde i tysthet bli 0." },
      { p: "Ett extremvärde (outlier) är ett värde långt från de övriga. Det kan vara ett fel (en ålder på 440) eller verkligt och viktigt (en mycket stor order). Titta på det innan du bestämmer dig; ta inte bort värden bara för att de är obekväma." },
    ],
    example: [
      { p: "Den här tabellen är lätt att läsa men inte prydlig: åren är kolumnnamn, fast år är en variabel." },
      { table: { caption: "Bred: en kolumn per år", head: ["Stad", "2023", "2024"], rows: [["Lund", "120", "135"], ["Visby", "80", "–"]] } },
      { p: "Den prydliga versionen har en rad per stad och år. Det saknade värdet för Visby 2024 är nu en tydligt tom cell." },
      { table: { caption: "Prydlig: en rad per observation", head: ["Stad", "År", "Försäljning"], rows: [["Lund", "2023", "120"], ["Lund", "2024", "135"], ["Visby", "2023", "80"], ["Visby", "2024", "(saknas)"]] } },
    ],
    code: [{ title: "Typer och saknade värden i pandas", lead: "pandas gissar typen för varje kolumn. Datum och ordnade kategorier måste du ange själv." }],
    mistakes: [
      "Att räkna medelvärde på tal som egentligen är kategorier: postnummer, id-nummer, enkätsvar kodade 1–5 utan eftertanke.",
      "Att låta saknade värden bli 0, eller ta bort rader utan att räkna hur många som försvann.",
      "Att ta bort extremvärden utan att titta på dem.",
      "Att lagra datum som text, så att de sorteras i bokstavsordning i stället för i tidsordning.",
    ],
    quiz: [
      {
        q: "Vilken variabeltyp är en t-shirtstorlek (S, M, L)?",
        options: ["Numerisk", "Kategorisk utan ordning", "Ordinal", "Datum"],
        explain: "Storlekarna har en ordning, men stegen mellan dem är inte tal som går att räkna med.",
      },
      {
        q: "Vad innehåller en rad i en prydlig tabell?",
        options: ["En variabel", "En observation", "En datatyp"],
        explain: "Prydlig data: varje variabel är en kolumn, varje observation en rad och varje värde en cell.",
      },
      {
        q: "En kolumn med åldrar innehåller värdet 440. Vad bör du göra först?",
        options: ["Ta bort raden", "Ersätta det med medelvärdet", "Ta reda på om det är ett fel", "Ingenting; alla värden är lika giltiga"],
        explain: "Ett extremvärde kan vara ett fel eller ett verkligt värde. Titta på det, och på var det kom ifrån, innan du bestämmer dig.",
      },
    ],
  },

  stats: {
    title: "Beskrivande statistik",
    lead: "Några få tal kan beskriva tusentals värden: var mitten ligger och hur utspridda de är. Varje mått döljer något, så lär dig vad vart och ett gör.",
    explain: [
      { h: "Mitten" },
      {
        ul: [
          "Medelvärdet (mean) är summan av värdena delad med antalet. Varje värde drar i det, så ett enda extremt värde flyttar det.",
          "Medianen är det mittersta värdet när värdena är sorterade (vid ett jämnt antal: medelvärdet av de två i mitten). Extrema värden påverkar den knappt.",
          "Typvärdet (mode) är det vanligaste värdet. Det kan finnas flera typvärden, eller inget som är värt att nämna.",
        ],
      },
      { h: "Spridningen" },
      {
        ul: [
          "Variationsbredden (range) är det största värdet minus det minsta.",
          "Variansen är det genomsnittliga kvadrerade avståndet till medelvärdet, och standardavvikelsen är roten ur den, i samma enhet som data.",
          "Kvartilerna Q1, Q2 (medianen) och Q3 delar de sorterade värdena i fyra delar med lika många värden. Kvartilavståndet IQR = Q3 − Q1 täcker den mittersta halvan.",
        ],
      },
      { h: "Två definitioner av varians" },
      { f: "population: σ² = Σ(xᵢ − x̄)² / n        stickprov: s² = Σ(xᵢ − x̄)² / (n − 1)" },
      { p: "Dela med n när dina värden är hela den population du är intresserad av. Dela med n − 1 när de är ett stickprov som används för att skatta spridningen i något större: ett stickprov tenderar att ligga närmare sitt eget medelvärde än det sanna, och n − 1 rättar till det. Verktygen skiljer sig åt: NumPys `std` delar med n om du inte anger `ddof=1`, medan pandas och miniräknarens s delar med n − 1. Den här sidan visar båda." },
      { h: "Vilka kvartiler?" },
      { p: "Det finns flera vedertagna sätt att räkna ut kvartiler, och de kan ge något olika svar för små datamängder. Den här sidan använder linjär interpolation mellan de två närmaste värdena, vid position (n − 1)·p räknat från 0 i den sorterade listan. Det är standard i NumPy, pandas, R och Excels KVARTIL.INK (QUARTILE.INC). Lådagrammen här drar morrhåren till de mest extrema värdena inom 1,5 × IQR från lådan; värden utanför ritas som egna punkter." },
    ],
    example: [
      { p: "Ta de fem värdena 2, 4, 4, 5 och 10." },
      {
        ul: [
          "Medelvärde: (2 + 4 + 4 + 5 + 10) / 5 = 25 / 5 = 5.",
          "Median: mitten av 2, 4, 4, 5, 10 är 4. Typvärde: 4 (förekommer två gånger). Variationsbredd: 10 − 2 = 8.",
          "Kvadrerade avstånd till medelvärdet: 9, 1, 1, 0 och 25, som tillsammans blir 36.",
          "Populationsvarians: 36 / 5 = 7,2, standardavvikelse √7,2 ≈ 2,68.",
          "Stickprovsvarians: 36 / 4 = 9, standardavvikelse √9 = 3.",
          "Kvartiler: Q1 ligger vid position (5 − 1) × 0,25 = 1, alltså värdet 4; Q3 ligger vid position 3, alltså värdet 5. IQR = 5 − 4 = 1.",
        ],
      },
      { p: "Värdet 10 drar upp medelvärdet till 5, över fyra av de fem värdena. Medianen ligger kvar på 4." },
    ],
    code: [{ title: "Samma mått i Python", lead: "Löneuppgifterna från demon. Lägg märke till `ddof=1` för stickprovets standardavvikelse." }],
    mistakes: [
      "Att bara redovisa medelvärdet för sned data som löner eller huspriser; ange medianen också.",
      "Att blanda ihop de två standardavvikelserna, eller inte säga vilken man använt.",
      "Att jämföra kvartiler från två verktyg utan att kontrollera att de använder samma metod.",
      "Att läsa en standardavvikelse utan att titta på formen: två helt olika datamängder kan ha samma medelvärde och spridning.",
    ],
    quiz: [
      {
        q: "Nio personer tjänar omkring 30 000 och en tjänar 500 000. Vilket mått beskriver bäst en typisk persons lön?",
        options: ["Medelvärdet", "Medianen", "Variationsbredden"],
        explain: "Det enda mycket höga värdet drar upp medelvärdet kraftigt. Medianen stannar hos de nio.",
      },
      {
        q: "Du har mätt 20 av en fabriks 10 000 skruvar och vill skatta spridningen hos alla. Vad delar du med i variansen?",
        options: ["n = 20", "n − 1 = 19", "10 000"],
        explain: "De 20 är ett stickprov som används för att skatta spridningen i en större population, så dela med n − 1.",
      },
      {
        q: "Vad täcker kvartilavståndet (IQR)?",
        options: ["Alla värden", "Den mittersta halvan av värdena", "Värdena inom en standardavvikelse", "Den största fjärdedelen av värdena"],
        explain: "IQR = Q3 − Q1: en fjärdedel av värdena ligger under Q1 och en fjärdedel över Q3, så hälften ligger däremellan.",
      },
    ],
  },

  charts: {
    title: "Visualisering",
    lead: "Ett diagram låter dig se mönster som en tabell döljer, och låter en läsare ta in dem med en blick. Välj diagram efter frågan, och rita det så att det inte kan misstolkas.",
    explain: [
      { h: "Vilket diagram till vilken fråga?" },
      {
        table: {
          caption: "Fem diagram som täcker de flesta behov",
          head: ["Fråga", "Diagram", "Visar"],
          rows: [
            ["Hur står sig grupperna mot varandra?", "Stapeldiagram", "ett tal per kategori, som längden på en stapel"],
            ["Hur förändras det över tid?", "Linjediagram", "ett värde längs en ordnad axel, oftast tid"],
            ["Hur är värdena fördelade?", "Histogram", "hur många värden som hamnar i varje intervall"],
            ["Hänger två variabler ihop?", "Spridningsdiagram (scatter plot)", "en punkt per observation, x mot y"],
            ["Hur står sig flera fördelningar mot varandra?", "Lådagram (box plot)", "median, kvartiler och extremvärden per grupp"],
          ],
        },
      },
      { h: "Diagram som vilseleder" },
      {
        ul: [
          "Kapad axel: ett stapeldiagram vars värdeaxel inte börjar på noll. Staplar jämförs på längden, så när de kapas ser små skillnader stora ut. (För linjediagram och spridningsdiagram går en inzoomad axel ofta bra, eftersom man läser av läget och inte längden. Märk ut det tydligt.)",
          "Två olika y-axlar i samma diagram: genom valet av de två skalorna kan man få vilka två linjer som helst att se ut att följa varandra, eller korsa varandra var man vill.",
          "Cirkeldiagram med många tårtbitar: vinklar och ytor är svåra att jämföra. Med fler än några få kategorier: använd ett stapeldiagram.",
          "Dekoration som förvränger: 3D-effekter, bilder som skalas i både höjd och bredd, axlar utan etiketter.",
        ],
      },
      { p: "Varje diagram behöver en rubrik eller bildtext som säger vad som visas, axlar med etiketter och enheter, och uppgift om var data kommer ifrån." },
    ],
    example: [
      { p: "Fyra produkter har 82, 84, 85 och 87 procent nöjda kunder. Produkt D ligger 5 procentenheter före A: 87 / 82 ≈ 1,06, ungefär 6 procent mer." },
      { p: "Rita staplarna från 80 i stället för 0, och stapel A blir 2 enheter lång medan stapel D blir 7: D ser nu tre och en halv gånger så stor ut som A. Talen är desamma; bara bilden har ändrats. Prova nedan." },
    ],
    code: [{ title: "Ett stapeldiagram med Matplotlib", lead: "Matplotlib är det grundläggande diagrambiblioteket i Python. `set_ylim(0, 100)` gör skalan uttalad." }],
    mistakes: [
      "Att kapa värdeaxeln i ett stapeldiagram.",
      "Att välja ett diagram för att det ser imponerande ut och inte för att det besvarar frågan.",
      "Att utelämna axeletiketter, enheter eller antalet observationer.",
      "Att bara använda färg för att skilja serier åt: en del läsare ser inte skillnaden, och i en svartvit utskrift försvinner den.",
    ],
    quiz: [
      {
        q: "Du vill visa hur temperaturen ändrades timme för timme under ett dygn. Vilket diagram passar bäst?",
        options: ["Cirkeldiagram", "Linjediagram", "Lådagram"],
        explain: "Ett linjediagram visar ett värde längs en ordnad axel som tid.",
      },
      {
        q: "Varför är ett stapeldiagram vars axel börjar på 80 vilseledande?",
        options: ["Staplar jämförs på längden, och längderna stämmer inte längre med värdena", "Stapeldiagram får bara visa heltal", "Axlar måste alltid sluta på 100"],
        explain: "Ögat jämför staplarnas längd. Kapar man axeln är längderna inte längre proportionella mot värdena.",
      },
      {
        q: "Vilket diagram visar om två numeriska variabler hänger ihop?",
        options: ["Histogram", "Stapeldiagram", "Spridningsdiagram", "Cirkeldiagram"],
        explain: "Ett spridningsdiagram har en punkt per observation, med en variabel på varje axel.",
      },
    ],
  },

  probability: {
    title: "Sannolikhet och fördelningar",
    lead: "Data är nästan alltid ett stickprov ur något större, och stickprov varierar av en slump. Sannolikhetslära är verktyget för att säga hur mycket.",
    explain: [
      { p: "En sannolikhet är ett tal mellan 0 (kan inte hända) och 1 (säkert). Om alla utfall är lika troliga är sannolikheten för en händelse antalet utfall i händelsen delat med antalet möjliga utfall. Sannolikheten att något inte händer är 1 minus sannolikheten att det händer. För oberoende händelser, som två tärningskast, är sannolikheten att båda inträffar produkten av de två." },
      { h: "Fördelningar" },
      { p: "En fördelning anger vilka värden en variabel kan anta och hur troliga de är. Ett histogram över dina data visar deras observerade fördelning." },
      { h: "Normalfördelningen" },
      { p: "Normalfördelningen är den symmetriska klockkurvan. Den beskrivs helt av sitt medelvärde μ (mitten) och sin standardavvikelse σ (bredden). Många mätvärden som är summor av små oberoende effekter är ungefär normalfördelade; många andra, som inkomster och väntetider, är det tydligt inte. Kontrollera innan du antar det." },
      { h: "68–95–99,7-regeln" },
      {
        ul: [
          "Ungefär 68 % av en normalfördelning ligger inom 1 standardavvikelse från medelvärdet (68,27 %).",
          "Ungefär 95 % ligger inom 2 standardavvikelser (95,45 %).",
          "Ungefär 99,7 % ligger inom 3 standardavvikelser (99,73 %).",
        ],
      },
      { h: "Stickprov och centrala gränsvärdessatsen" },
      { p: "Ett stickprov (sample) är den del av en population som du faktiskt mäter. Dra ett nytt stickprov och dess medelvärde blir lite annorlunda: stickprovsmedelvärdet har en egen fördelning. Centrala gränsvärdessatsen säger att för oberoende värden ur en fördelning med ändlig varians närmar sig stickprovsmedelvärdets fördelning en normalfördelning när stickprovsstorleken n växer, oavsett formen på den ursprungliga fördelningen. Dess standardavvikelse, som kallas medelfelet (standard error), är σ / √n: fyra gånger så många värden ger halva osäkerheten." },
    ],
    example: [
      { p: "Två tärningar: det finns 6 × 6 = 36 lika troliga utfall. Sex av dem ger summan 7 (1+6, 2+5, 3+4, 4+3, 5+2, 6+1), så sannolikheten för en sjua är 6 / 36 = 1/6 ≈ 0,17." },
      { p: "Anta att längderna i en grupp är ungefär normalfördelade med medelvärde 170 cm och standardavvikelse 7 cm (påhittade runda tal). Då är ungefär 68 % mellan 163 och 177 cm, ungefär 95 % mellan 156 och 184 cm och ungefär 99,7 % mellan 149 och 191 cm." },
      { p: "Om du mäter 49 personer ur den gruppen är medelfelet för deras medellängd 7 / √49 = 1 cm: stickprovets medelvärde hamnar för det mesta inom 2 cm från 170." },
    ],
    code: [{ title: "Regeln och satsen i NumPy och SciPy", lead: "Ett frö (seed) gör slumptalen upprepbara. Standardavvikelsen för stickprovsmedelvärdena stämmer med σ / √n." }],
    mistakes: [
      "Att anta att data är normalfördelad utan att titta på ett histogram.",
      "Att tro att centrala gränsvärdessatsen gör data normalfördelad. Den handlar om medelvärdet av stickprov, inte om de enskilda värdena.",
      "Att blanda ihop standardavvikelsen (spridningen hos värdena) och medelfelet (osäkerheten i ett medelvärde).",
      "Att vänta sig att ett litet stickprov ska likna populationen, eller läsa in ett mönster i en svit i slumpmässig data.",
    ],
    quiz: [
      {
        q: "En variabel är normalfördelad med medelvärde 100 och standardavvikelse 15. Ungefär hur stor andel av värdena ligger mellan 70 och 130?",
        options: ["68 %", "95 %", "99,7 %"],
        explain: "70 och 130 ligger två standardavvikelser (2 × 15) från medelvärdet, och ungefär 95 % ligger inom två.",
      },
      {
        q: "Vad händer med medelfelet när stickprovet blir fyra gånger så stort?",
        options: ["Det är oförändrat", "Det blir hälften så stort", "Det blir en fjärdedel så stort"],
        explain: "Medelfelet är σ / √n, och √4 = 2, så det halveras.",
      },
      {
        q: "Vad beskriver centrala gränsvärdessatsen?",
        options: ["Att all data är normalfördelad", "Att stora stickprov saknar extremvärden", "Fördelningen för stickprovsmedelvärden när stickprovet växer"],
        explain: "Den säger att stickprovsmedelvärden blir ungefär normalfördelade när n växer. De enskilda värdena behåller sin egen fördelning.",
      },
      {
        q: "Hur stor är sannolikheten för två sexor på två kast med en vanlig tärning?",
        options: ["1/36", "1/12", "1/6", "2/6"],
        explain: "Kasten är oberoende: 1/6 × 1/6 = 1/36.",
      },
    ],
  },

  regression: {
    title: "Korrelation och regression",
    lead: "Hänger två variabler ihop, och hur mycket? Korrelationen anger styrkan i ett rätlinjigt samband som ett enda tal; regressionen ger linjen.",
    explain: [
      { h: "Korrelation" },
      { p: "Pearsons korrelationskoefficient r ligger mellan −1 och 1. Nära 1 ligger punkterna tätt kring en stigande rät linje; nära −1 kring en fallande; nära 0 finns inget rätlinjigt samband. r mäter bara linjära samband: en perfekt kurva kan ha r nära 0." },
      { h: "Korrelation är inte orsakssamband" },
      { p: "Två variabler kan följas åt utan att den ena orsakar den andra. En tredje variabel kan styra båda (glassförsäljning och drunkningsolyckor ökar båda när det är varmt), orsaken kan gå åt andra hållet, eller så är det slumpen. För att visa orsak krävs mer än en korrelation: helst ett experiment där man själv ändrar en sak." },
      { h: "Minsta kvadrat-linjen" },
      { p: "En regressionslinje y = a + b·x förutsäger y utifrån x. Residualen för en punkt är dess verkliga y minus det förutsagda y: det lodräta avståndet till linjen. Minsta kvadrat-linjen är den linje som gör summan av de kvadrerade residualerna så liten som möjligt." },
      { f: "b = Σ(xᵢ − x̄)(yᵢ − ȳ) / Σ(xᵢ − x̄)²        a = ȳ − b·x̄" },
      { h: "R²" },
      { f: "R² = 1 − Σ(residual²) / Σ(yᵢ − ȳ)²" },
      { p: "R² (förklaringsgraden) är den andel av variationen i y som linjen fångar: 1 betyder att alla punkter ligger på linjen, 0 att linjen inte är bättre än att alltid gissa på medelvärdet av y. För en rät linje med ett x är R² lika med r²." },
      { h: "Rita alltid upp data" },
      { p: "Anscombes kvartett (1973) är fyra små datamängder med nästan samma medelvärden, varianser, korrelation (r ≈ 0,816) och regressionslinje (y ≈ 3,00 + 0,500x), och helt olika form: en brusig linje, en kurva, en linje med ett extremvärde och en lodrät stapel med en avlägsen punkt. Talen ensamma kan inte skilja dem åt. Demon nedan har alla fyra." },
    ],
    example: [
      { p: "Fyra punkter: (1, 2), (2, 3), (3, 5) och (4, 6). Medelvärdena är x̄ = 2,5 och ȳ = 4." },
      {
        ul: [
          "Σ(x − x̄)(y − ȳ) = 3 + 0,5 + 0,5 + 3 = 7 och Σ(x − x̄)² = 2,25 + 0,25 + 0,25 + 2,25 = 5.",
          "Lutning: b = 7 / 5 = 1,4. Skärning med y-axeln: a = 4 − 1,4 × 2,5 = 0,5. Linjen är y = 0,5 + 1,4x.",
          "Förutsägelser: 1,9, 3,3, 4,7 och 6,1. Residualer: 0,1, −0,3, 0,3 och −0,1; deras kvadrater blir tillsammans 0,2.",
          "Σ(y − ȳ)² = 4 + 1 + 1 + 4 = 10, så R² = 1 − 0,2 / 10 = 0,98 och r = √0,98 ≈ 0,99.",
        ],
      },
    ],
    code: [{ title: "Korrelation och en linje med NumPy", lead: "Den första av Anscombes fyra datamängder." }],
    mistakes: [
      "Att läsa en korrelation som bevis för orsak.",
      "Att räkna ut r utan att rita spridningsdiagrammet: kurvor, kluster och enstaka extremvärden gömmer sig alla bakom talet.",
      "Att förutsäga långt utanför det område där data finns (extrapolering).",
      "Att tro att ett högt R² betyder att modellen är rätt, eller att ett lågt betyder att den är oanvändbar.",
    ],
    quiz: [
      {
        q: "Glassförsäljning och drunkningsolyckor ökar och minskar tillsammans. Vilken är den rimligaste förklaringen?",
        options: ["Glass orsakar drunkningsolyckor", "En tredje faktor, varmt väder, påverkar båda", "Drunkningsolyckor får folk att köpa glass"],
        explain: "Varmt väder ökar båda. En korrelation visar inte ensam att det ena orsakar det andra.",
      },
      {
        q: "Vad betyder r = −0,9?",
        options: ["Nästan inget samband", "Ett starkt samband där y sjunker när x ökar", "Ett fel: r kan inte vara negativt"],
        explain: "Tecknet anger riktningen och storleken styrkan. −0,9 är ett starkt fallande rätlinjigt samband.",
      },
      {
        q: "Vad är en residual?",
        options: ["Linjens lutning", "Verkligt y minus förutsagt y", "Medelvärdet av x-värdena", "Avståndet mellan två punkter"],
        explain: "Residualen är det linjen missar för en punkt: verkligt värde minus förutsagt.",
      },
      {
        q: "Vad visar Anscombes kvartett?",
        options: ["Att samma sammanfattande mått kan komma från helt olika data", "Att r alltid är 0,816", "Att regression bara fungerar för elva punkter"],
        explain: "De fyra datamängderna delar medelvärden, varianser, r och linje, och ser helt olika ut. Rita upp dina data.",
      },
    ],
  },

  ml: {
    title: "Grunderna i maskininlärning",
    lead: "I maskininlärning hittar ett program ett mönster i exempel i stället för att få regeln given. Det svåra är inte att passa de exempel man har, utan att fungera på dem man inte har sett.",
    explain: [
      { h: "Övervakad och oövervakad inlärning" },
      {
        ul: [
          "Övervakad inlärning (supervised learning): varje exempel har ett facit, etiketten (label). Modellen lär sig förutsäga etiketten utifrån de övriga kolumnerna, egenskaperna (features). Att förutsäga ett tal (ett pris) kallas regression; att förutsäga en kategori (skräppost eller inte) kallas klassificering.",
          "Oövervakad inlärning (unsupervised learning): det finns inga etiketter. Modellen letar efter struktur, till exempel grupper av liknande rader (klustring).",
        ],
      },
      { h: "Träningsdata och testdata" },
      { p: "En modell kan alltid fås att passa den data den byggdes på. Det man vill veta är hur den klarar ny data. Därför delar man data innan man börjar: träningsdata används för att anpassa modellen, och testdata läggs åt sidan och används bara en gång, på slutet, för att mäta felet. En vanlig delning är 80 % för träning och 20 % för test." },
      { h: "Överanpassning och underanpassning" },
      {
        ul: [
          "En underanpassad modell (underfitting) är för enkel för att fånga mönstret: felet är stort på både träningsdata och testdata.",
          "En överanpassad modell (overfitting) är så flexibel att den har lärt sig bruset i träningsdata: träningsfelet är mycket litet och testfelet stort.",
        ],
      },
      { p: "När en modell blir mer flexibel fortsätter träningsfelet att sjunka. Testfelet sjunker först och stiger sedan igen. Den bästa modellen är den med lägst fel på data den inte har sett, inte den med lägst träningsfel." },
      { note: "Om du provar många modeller och väljer den med bäst testresultat har testdata i tysthet blivit en del av träningen. Därför används en tredje del, valideringsdata, eller korsvalidering för att välja mellan modeller." },
    ],
    example: [
      { p: "Fyrtio brusiga punkter ligger kring en sinuskurva. Hälften används för träning och hälften för test, och tre polynommodeller anpassas (Python-exemplet nedan skriver ut de här talen)." },
      {
        table: {
          caption: "Medelkvadratfel för tre modeller",
          head: ["Modell", "Träningsfel", "Testfel", "Bedömning"],
          rows: [
            ["Grad 1 (en rät linje)", "0,23", "0,36", "underanpassad: en linje kan inte följa en våg"],
            ["Grad 3", "0,07", "0,14", "ungefär rätt"],
            ["Grad 9", "0,02", "3,28", "överanpassad: bäst på träningsdata, sämst på ny data"],
          ],
        },
      },
    ],
    code: [{ title: "Träning, test och tre modeller med scikit-learn", lead: "scikit-learn är standardbiblioteket i Python för klassisk maskininlärning. Varje modell har `fit` och `predict`." }],
    mistakes: [
      "Att mäta felet på träningsdata och kalla det modellens träffsäkerhet.",
      "Att låta information från testdata läcka in i träningen, till exempel genom att skala eller välja egenskaper med all data före delningen.",
      "Att välja den mest komplexa modellen för att den passar träningsdata bäst.",
      "Att dela data slumpmässigt när rader hör ihop (samma patient, senare tidpunkter): testet blir då lättare än verkligheten.",
    ],
    quiz: [
      {
        q: "Vad är en etikett (label) i övervakad inlärning?",
        options: ["Det facit som modellen ska lära sig förutsäga", "Namnet på en kolumn", "En grupp som klustringen hittat"],
        explain: "Egenskaperna är indata; etiketten är det kända svaret för varje exempel.",
      },
      {
        q: "En modell har mycket litet träningsfel och stort testfel. Vad kallas det?",
        options: ["Underanpassning", "Överanpassning", "Klustring"],
        explain: "Den har lärt sig träningsdata, inklusive bruset, och generaliserar inte.",
      },
      {
        q: "Varför läggs testdata åt sidan?",
        options: ["För att träningen ska gå fortare", "För att skatta hur modellen fungerar på data den inte har sett", "För att få mer data att anpassa till"],
        explain: "Bara data som modellen aldrig har använt kan visa hur den klarar nya fall.",
      },
    ],
  },

  classification: {
    title: "Klassificering och utvärdering",
    lead: "En klassificerare placerar varje fall i en kategori: skräppost eller inte, sjuk eller frisk. Hur bra den är beror på vilka misstag den gör, inte bara på hur många.",
    explain: [
      { h: "En enkel klassificerare: k närmaste grannar" },
      { p: "För att klassificera ett nytt fall letar k närmaste grannar (k-nearest neighbours, k-NN) upp de k mest liknande fallen i träningsdata och håller omröstning: den vanligaste klassen bland grannarna vinner. Ett litet k följer träningsdata tätt och kan överanpassa; ett stort k ger jämnare, grövre beslut. Eftersom metoden bygger på avstånd måste egenskaperna ha jämförbara skalor." },
      { h: "Förväxlingsmatrisen" },
      { p: "Med två klasser kallar man den man letar efter för positiv. Varje fall hamnar då i en av fyra rutor (förväxlingsmatrisen, confusion matrix):" },
      {
        ul: [
          "Sann positiv (TP): positiv, och modellen sa positiv.",
          "Falsk positiv (FP): negativ, men modellen sa positiv. Ett falsklarm.",
          "Falsk negativ (FN): positiv, men modellen sa negativ. En miss.",
          "Sann negativ (TN): negativ, och modellen sa negativ.",
        ],
      },
      { h: "Fyra mått" },
      { f: "träffsäkerhet = (TP + TN) / alla        precision = TP / (TP + FP)" },
      { f: "täckning = TP / (TP + FN)        F1 = 2 · precision · täckning / (precision + täckning)" },
      {
        ul: [
          "Träffsäkerhet (accuracy): andelen av alla fall som klassificerades rätt.",
          "Precision: av de fall modellen kallade positiva, andelen som verkligen var det.",
          "Täckning (recall): av de fall som verkligen var positiva, andelen som modellen hittade.",
          "F1: det harmoniska medelvärdet av precision och täckning. Det är högt bara när båda är det.",
        ],
      },
      { h: "Varför träffsäkerheten vilseleder vid obalanserad data" },
      { p: "Om bara 1 fall av 100 är positivt har en modell som alltid svarar negativ 99 % träffsäkerhet och hittar ingenting. Med obalanserade klasser: titta på precision och täckning, och på själva förväxlingsmatrisen." },
      { h: "Tröskeln" },
      { p: "Många modeller ger en poäng, och du väljer den tröskel över vilken ett fall kallas positivt. En lägre tröskel hittar fler av de positiva (högre täckning) och ger fler falsklarm (lägre precision). Vilken avvägning som är rätt beror på vad varje sorts misstag kostar." },
    ],
    example: [
      { p: "Ett skräppostfilter testas på 40 mejl, varav 8 är skräppost. Med tröskeln på 50 ger det TP = 6, FP = 3, FN = 2 och TN = 29." },
      {
        ul: [
          "Träffsäkerhet: (6 + 29) / 40 = 0,875.",
          "Precision: 6 / (6 + 3) = 0,667. En tredjedel av de mejl som stoppas är inte skräppost.",
          "Täckning: 6 / (6 + 2) = 0,75. En fjärdedel av skräpposten slinker igenom.",
          "F1: 2 × 0,667 × 0,75 / (0,667 + 0,75) = 0,706.",
        ],
      },
      { p: "Ett filter som aldrig stoppar något skulle ha rätt om de 32 vanliga mejlen: träffsäkerhet 32 / 40 = 0,80, täckning 0. Träffsäkerheten ser hygglig ut; filtret är värdelöst." },
    ],
    code: [{ title: "Samma tal med scikit-learn", lead: "Samma 40 mejl som i demon, med tröskeln på 50." }],
    mistakes: [
      "Att bara redovisa träffsäkerheten när klasserna är obalanserade.",
      "Att blanda ihop precision och täckning. Precision utgår från det modellen flaggade; täckning från det som verkligen fanns.",
      "Att ta standardtröskeln 0,5 för given i stället för att välja den utifrån vad de två sorternas fel kostar.",
      "Att använda k-NN med egenskaper på helt olika skalor, så att en enda egenskap avgör alla avstånd.",
    ],
    quiz: [
      {
        q: "Ett test för en sjukdom missar en person som är sjuk. Vad kallas det?",
        options: ["En falsk positiv", "En falsk negativ", "En sann negativ"],
        explain: "Personen är positiv (sjuk), och testet sa negativ: en falsk negativ.",
      },
      {
        q: "1 % av transaktionerna är bedrägerier. Vilken träffsäkerhet har en modell som aldrig flaggar något?",
        options: ["1 %", "50 %", "99 %"],
        explain: "Den har rätt om de 99 % som inte är bedrägerier, och hittar inget av bedrägerierna. Därför vilseleder träffsäkerheten ensam här.",
      },
      {
        q: "Du sänker tröskeln så att fler fall kallas positiva. Vad händer oftast?",
        options: ["Täckningen ökar och precisionen minskar", "Båda ökar", "Täckningen minskar och precisionen ökar"],
        explain: "Fler av de verkligt positiva fångas, till priset av fler falsklarm.",
      },
      {
        q: "TP = 8, FP = 2, FN = 8. Vad är precisionen?",
        options: ["0,5", "0,8", "0,2", "1,0"],
        explain: "Precision = TP / (TP + FP) = 8 / 10 = 0,8. (Täckningen är 8 / 16 = 0,5.)",
      },
    ],
  },

  clustering: {
    title: "Klustring",
    lead: "Klustring letar efter grupper i data utan etiketter: kunder som beter sig lika, dokument om samma ämne. k-means är den klassiska metoden, och enkel nog att följa för hand.",
    explain: [
      { h: "k-means, steg för steg" },
      {
        ol: [
          "Välj antalet kluster, k, och placera ut k centroider, till exempel på k slumpvis valda punkter.",
          "Tilldela: ge varje punkt till den närmaste centroiden.",
          "Uppdatera: flytta varje centroid till medelvärdet av de punkter den har tilldelats.",
          "Upprepa de två stegen tills ingen punkt byter kluster.",
        ],
      },
      { p: "Varje steg kan bara sänka (eller behålla) summan av de kvadrerade avstånden från punkterna till deras centroider, så metoden stannar alltid. Men den stannar vid en lösning som beror på var centroiderna började, och det behöver inte vara den bästa. I praktiken kör man den flera gånger från olika startlägen och behåller den körning som ger minst summa." },
      { h: "Att välja k" },
      { p: "k-means talar inte om hur många kluster det finns. Fler kluster ger alltid en mindre summa av kvadrerade avstånd, ända ner till noll när varje punkt är sitt eget kluster. Ett vanligt hjälpmedel är att rita upp summan för flera k och leta efter punkten där förbättringen planar ut (armbågen), och framför allt att fråga sig om klustren betyder något för frågan." },
      { h: "Begränsningar" },
      {
        ul: [
          "Metoden bygger på avstånd, så egenskaperna måste ha jämförbara skalor; standardisera dem först.",
          "Den hittar runda, ungefär lika stora grupper bäst, och ger en gruppering även när det inte finns några verkliga grupper.",
          "Ett kluster är en beskrivning av data, inte en upptäckt sanning. Stäm av mot det du vet.",
        ],
      },
    ],
    example: [
      { p: "Sex värden på en linje: 1, 2, 3, 10, 11 och 12, med k = 2 och centroider som startar dåligt, på 1 och 2." },
      {
        ol: [
          "Tilldela: bara 1 ligger närmast centroiden på 1; de andra fem ligger närmast centroiden på 2.",
          "Uppdatera: centroiderna flyttas till 1 och (2 + 3 + 10 + 11 + 12) / 5 = 7,6.",
          "Tilldela: nu ligger 1, 2 och 3 närmast den första centroiden, och 10, 11 och 12 närmast den andra.",
          "Uppdatera: centroiderna flyttas till 2 och 11.",
          "Tilldela: ingenting ändras, så algoritmen har konvergerat.",
        ],
      },
    ],
    code: [{ title: "k-means med scikit-learn", lead: "`n_init=10` kör algoritmen från tio olika startlägen och behåller den bästa. Klusternumren i sig betyder ingenting." }],
    mistakes: [
      "Att behandla klustren som verkliga kategorier utan att kontrollera att de betyder något.",
      "Att glömma att skala egenskaperna, så att den med störst tal avgör allt.",
      "Att köra k-means en gång och lita på resultatet; ett annat startläge kan ge ett annat svar.",
      "Att välja k bara för att det ger minst summa av kvadrerade avstånd. Det gör alltid ett större k.",
    ],
    quiz: [
      {
        q: "Vad händer i uppdateringssteget i k-means?",
        options: ["Varje punkt ges till sin närmaste centroid", "Varje centroid flyttas till medelvärdet av sina punkter", "Ett nytt kluster läggs till"],
        explain: "Tilldelningen ger punkter till centroider; uppdateringen flyttar varje centroid till medelvärdet av dess punkter.",
      },
      {
        q: "Varför körs k-means oftast flera gånger?",
        options: ["Resultatet beror på var centroiderna börjar", "Det blir mer exakt för varje körning", "För att hitta etiketterna"],
        explain: "Olika startlägen kan sluta i olika lösningar. Den körning som ger minst summa av kvadrerade avstånd behålls.",
      },
      {
        q: "Är klustring övervakad eller oövervakad inlärning?",
        options: ["Övervakad: den behöver etiketter", "Oövervakad: det finns inga etiketter"],
        explain: "Klustring letar efter grupper i data som saknar facit.",
      },
    ],
  },

  practice: {
    title: "Att arbeta med data i praktiken",
    lead: "Verkliga projekt handlar mest om att få data i ordning, ställa enkla frågor till den och se till att någon annan kan upprepa det man gjort.",
    explain: [
      { h: "En checklista för städning" },
      {
        ol: [
          "Titta först: antal rader och kolumner, de första raderna, typen för varje kolumn.",
          "Rätta typerna: tal som lagrats som text, datum, kategorier.",
          "Räkna de saknade värdena per kolumn och bestäm, kolumn för kolumn, vad du gör med dem.",
          "Leta efter dubbletter och efter värden som inte kan stämma (negativa åldrar, datum i framtiden).",
          "Gör kategorier enhetliga: \"Lund\", \"lund\" och \"Lund \" är tre olika värden för en dator.",
          "Skriv ner varje beslut, och låt rådata vara orörd.",
        ],
      },
      { h: "pandas och SQL" },
      { p: "Två verktyg gör det mesta av vardagsarbetet. pandas hanterar tabeller i Python: läsa in, filtrera, gruppera, sammanfatta, rita. SQL är språket för relationsdatabaser, där mycket data finns: du beskriver vilka rader du vill ha, och databasen räknar ut hur de ska hämtas. De två exemplen nedan ställer samma frågor till samma order, så att du kan jämföra dem rad för rad." },
      { h: "Reproducerbarhet" },
      {
        ul: [
          "Gör arbetet i kod (ett skript eller en notebook), inte för hand i ett kalkylblad, så att varje steg kan köras igen.",
          "Sätt ett frö (seed) överallt där slumptal används.",
          "Anteckna vilka versioner av biblioteken du använde.",
          "Håll rådata skrivskyddad och under ett tydligt namn; spara städad data separat.",
          "Använd versionshantering som Git för koden.",
        ],
      },
      { h: "Etik och integritet" },
      { p: "Data om människor är data om någon. En modell lär sig av det förflutna, också av dess orättvisor: om tidigare beslut var snedvridna (bias) upprepar en modell som tränats på dem snedvridningen, och den kan fungera sämre för grupper som är dåligt representerade i data. Kontrollera resultaten per grupp, och fråga vem som kan ta skada om modellen har fel." },
      { p: "I EU ställer dataskyddsförordningen (GDPR, förordning (EU) 2016/679, som tillämpas sedan den 25 maj 2018) regler för hantering av personuppgifter: varje upplysning som avser en identifierad eller identifierbar levande person. Till dess principer hör att personuppgifter ska behandlas lagligt, korrekt och öppet, samlas in för angivna ändamål, begränsas till det som är nödvändigt och hållas säkra. Att ta bort namn gör inte nödvändigtvis data anonym, om personer ändå kan pekas ut. Det här är en översikt och inte juridisk rådgivning: fråga organisationens dataskyddsombud eller tillsynsmyndigheten (i Sverige IMY) inför ett verkligt projekt." },
    ],
    example: [
      { p: "En fil med sju order har kolumnerna order_id, city, product, quantity och unit_price. En order saknar antal." },
      {
        ol: [
          "Inspektera: 7 rader, 5 kolumner; 1 saknat värde i quantity.",
          "Städa: utelämna ordern utan antal, och tala om det. Sex order återstår.",
          "Lägg till en kolumn: total = antal × styckpris.",
          "Filtrera: order med en total över 200 är nummer 3 (267) och nummer 6 (240).",
          "Gruppera och aggregera: Lund har 3 order värda 597, Visby 2 värda 223, Umeå 1 värd 89.",
        ],
      },
    ],
    code: [
      { title: "En typisk pandas-session", lead: "Läs in, inspektera, städa, filtrera, gruppera, aggregera och rita. Normalt kommer data från en fil med `pd.read_csv(\"orders.csv\")`." },
      { title: "Samma frågor i SQL", lead: "Kört med SQLite. `WHERE` filtrerar rader, `GROUP BY` bildar grupper och `COUNT` och `SUM` sammanfattar varje grupp. Utdata visar resultatet av de två SELECT-satserna." },
    ],
    mistakes: [
      "Att redigera råfilen för hand, så att ingen kan se vad som ändrats.",
      "Att ta bort rader med saknade värden utan att räkna dem eller fråga varför de saknas.",
      "Att glömma att NULL i SQL inte är lika med någonting, inte ens NULL: använd `IS NULL`, inte `= NULL`.",
      "Att dela eller publicera data om människor utan att kontrollera att man får.",
    ],
    quiz: [
      {
        q: "Vilket SQL-nyckelord filtrerar rader innan de grupperas?",
        options: ["WHERE", "GROUP BY", "ORDER BY"],
        explain: "WHERE behåller de rader som uppfyller ett villkor; GROUP BY bildar sedan grupper, och ORDER BY sorterar resultatet.",
      },
      {
        q: "Vad gör en analys reproducerbar?",
        options: ["Att den gjordes snabbt", "Att stegen finns i kod, med frön och versioner antecknade", "Att resultatet sparades som en bild"],
        explain: "Någon annan, eller du själv om ett halvår, ska kunna köra samma steg och få samma resultat.",
      },
      {
        q: "En datamängd har fått namnen borttagna men innehåller postnummer, födelsedatum och yrke. Är den säkert anonym?",
        options: ["Ja, utan namn kan ingen identifieras", "Nej, en kombination av uppgifter kan peka ut en person"],
        explain: "Människor kan ofta identifieras genom en kombination av uppgifter. Data som kan kopplas till en person är fortfarande personuppgifter.",
      },
    ],
  },

  next: {
    title: "Vart du går härnäst",
    lead: "Du har sett hela vägen en gång. Nästa steg är att gå den själv, långsamt, med riktig data. Bocka av listan efter hand; den sparas i den här webbläsaren.",
    explain: [
      { p: "Lär dig lite av varje sak och använd det sedan, hellre än att göra klart ett ämne innan du börjar på nästa. Ett litet projekt som du slutför lär dig mer än ett stort som du överger." },
    ],
    example: [
      { p: "Ett bra första projekt har en tydlig fråga och en datamängd som är liten nog att se igenom: till exempel \"Vilken veckodag har mest cykeltrafik i min stad, och har det ändrats över åren?\" Hämta data från en öppen källa, städa den, rita två eller tre diagram, besvara frågan med några meningar och säg vad data inte kan berätta." },
    ],
    roadmapTitle: "En lärstig",
    roadmap: {
      math: { title: "Matematik", text: "Procent, logaritmer, att läsa formler med Σ, räta linjens ekvation. Senare: lite linjär algebra och analys." },
      python: { title: "Python", text: "Variabler, listor, dictionaries, loopar, funktioner, att läsa filer. Arbeta i notebooks." },
      pandas: { title: "pandas och NumPy", text: "Läsa in en tabell, välja och filtrera, gruppera och aggregera, slå ihop två tabeller, hantera saknade värden." },
      sql: { title: "SQL", text: "SELECT, WHERE, GROUP BY, ORDER BY och JOIN räcker för de flesta vardagsfrågor." },
      viz: { title: "Visualisering", text: "Stapel, linje, histogram, spridningsdiagram och lådagram; etiketter och ärliga axlar." },
      stats: { title: "Statistik", text: "Beskrivande mått, fördelningar, stickprov, konfidensintervall och hypotesprövning." },
      ml: { title: "Maskininlärning", text: "Träning och test, regression, klassificering, utvärdering, överanpassning, korsvalidering." },
      project: { title: "Ett portfolioprojekt", text: "En fråga, riktig data, en kort läsbar rapport med kod som andra kan köra." },
    },
    projectsTitle: "Projektidéer",
    projects: [
      "Väder: hur har temperaturen där du bor ändrats under 50 år? (Öppna data från en nationell vädertjänst.)",
      "Din egen data: steg, sömn, utgifter eller läsning under några månader. Vilka mönster finns?",
      "En offentlig undersökning eller officiell statistik: jämför regioner eller år, och öva på ärliga diagram.",
      "En klassisk övningsdatamängd med känt facit, för att prova en första modell och utvärdera den ordentligt.",
    ],
    linksTitle: "Officiell dokumentation",
    linksLead: "De här webbplatserna är referensen för verktygen som nämns i kursen (på engelska). Länkarna öppnas i den här fliken.",
    links: {
      python: "Pythons handledning",
      pandas: "pandas: kom igång",
      numpy: "NumPy: grunderna för nybörjare",
      sklearn: "scikit-learn: kom igång",
      matplotlib: "Matplotlib: handledningar",
      jupyter: "Project Jupyter",
      kaggle: "Kaggle Learn: korta gratiskurser",
    },
    code: [{ title: "Kontrollera din installation", lead: "Utdata visar de versioner som användes när exemplen på den här sidan kördes; dina är andra." }],
    mistakes: [
      "Att samla på kurser i stället för att slutföra projekt.",
      "Att vänta tills man \"kan tillräckligt med matte\" innan man rör data. Lär dig båda sida vid sida.",
      "Att kopiera kod som fungerar utan att förstå vad den gör.",
      "Att hoppa över sammanfattningen. Att förklara ett resultat är halva jobbet.",
    ],
    quiz: [
      {
        q: "Vad är ett bra första projekt?",
        options: ["Ett stort system med många modeller", "En tydlig fråga och en liten, riktig datamängd", "Att läsa tre läroböcker till"],
        explain: "Ett litet projekt som du slutför, med fråga, data, diagram och en kort slutsats, lär dig hela arbetsflödet.",
      },
      {
        q: "Vilka SQL-nyckelord räcker för de flesta vardagsfrågor?",
        options: ["SELECT, WHERE, GROUP BY, ORDER BY och JOIN", "Bara CREATE TABLE", "Man behöver hela SQL först"],
        explain: "Att välja, filtrera, gruppera, sortera och slå ihop täcker det mesta av vardagsanalysen.",
      },
    ],
  },
};
