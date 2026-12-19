// Berättelsen på svenska. Samma nycklar och samma blockstruktur som content-en.js (kontrolleras av
// enhetstesterna). Block: { p } stycke, { h } underrubrik, { ul } lista, { note } faktaruta.
// Vilket svarsalternativ som är rätt står i story.js, inte här.

export const CONTENT_SV = {
  sections: {
    what: {
      nav: "Vad det är",
      title: "Vad big bang är – och inte är",
      lead: "Big bang-teorin (på svenska ibland ”stora smällen”) säger att det universum vi kan se en gång var extremt hett och tätt, och att det har utvidgats och svalnat sedan dess. Den beskriver hur universum har förändrats, och den vilar på mätningar. Den är ingen berättelse om en explosion.",
      body: [
        { p: "För ungefär 13,8 miljarder år sedan var allt vi kan observera i dag sammanpressat mycket tätare än nu, vid så höga temperaturer att inte ens atomer kunde finnas. Sedan dess har rymden utvidgats, och innehållet har tunnats ut och svalnat. Ur den svalnande gasen kom de första atomerna, och långt senare stjärnor, galaxer och planeter." },
        { h: "Vad teorin inte säger" },
        {
          ul: [
            "Det var ingen explosion på en plats. Ingenting sprängdes ut i ett tomt rum som redan fanns. Det var rymden själv som utvidgades, överallt på en gång.",
            "Det finns ingen mittpunkt och ingen kant. Från varje galax ser man de andra röra sig bort; ingen av dem ligger i mitten. Teorin säger inte om universum som helhet är ändligt eller oändligt.",
            "Den beskriver inte det allra första ögonblicket. De kända naturlagarna går att följa tillbaka till en liten bråkdel av en sekund efter att utvidgningen började, inte till en tidpunkt noll.",
            "Den säger inte vad som fanns före, om ”före” ens betyder något, eller varför det finns ett universum över huvud taget. De frågorna har vetenskapen inget svar på i dag.",
          ],
        },
        { p: "”Big bang” är alltså bäst att läsa som namnet på det heta, täta tidiga skedet, och på teorin om vad som hände sedan." },
      ],
      figure: {
        title: "Två bilder av början",
        wrongLabel: "Inte så här",
        wrongText: "En explosion: materia kastas ut från en punkt, ut i en rymd som redan finns. Det finns en mittpunkt och en kant.",
        rightLabel: "Utan så här",
        rightText: "Utvidgning: rymden själv tänjs ut. Alla avstånd växer, och det ser likadant ut från varje punkt.",
        wrongAlt: "Teckning av splitter som flyger utåt från en enda punkt, överkryssad.",
        rightAlt: "Teckning av ett rutnät av jämnt spridda punkter med pilar mellan grannarna: varje mellanrum växer.",
      },
      how: [
        { p: "Tre oberoende slags mätningar pekar på en het och tät början. Galaxer avlägsnar sig från oss med hastigheter som växer med avståndet. Hela himlen lyser svagt av mikrovågsstrålning som blivit över från det heta skedet. Och den äldsta gasen innehåller väte och helium i just de proportioner som några minuters kärnreaktioner i ett hett tidigt universum skulle ge. Avsnitten nedan går igenom dem ett i taget." },
        { p: "Teorin begränsas också av vad som går att pröva. Partikelacceleratorer når de energier som materien hade ungefär en miljondels miljondels sekund (10⁻¹² s) efter starten. Tidigare än så bygger beskrivningen på extrapolering och på idéer som inte har bekräftats." },
      ],
      quiz: [
        {
          q: "Vad beskriver big bang-teorin?",
          options: ["En explosion i universums mitt", "Hur ett hett och tätt universum utvidgades och svalnade", "Hur universum skapades ur ingenting"],
          explain: "Teorin beskriver utvecklingen från ett hett, tätt tillstånd. Den har ingen mittpunkt, och den förklarar inte vad som eventuellt fanns före.",
        },
        {
          q: "Var hände big bang?",
          options: ["I en punkt som astronomerna har hittat", "Överallt: hela rymden var med", "Vid kanten av det observerbara universum"],
          explain: "Utvidgningen skedde i hela rymden samtidigt. Varje plats i dagens universum var en gång en del av det heta, täta skedet.",
        },
        {
          q: "Vilken fråga lämnar teorin öppen?",
          options: ["Om avlägsna galaxer rör sig bort", "Varför himlen lyser i mikrovågor", "Vad som fanns före det heta, täta skedet – om något"],
          explain: "Galaxernas rörelse bort och mikrovågsbakgrunden är uppmätta och förklarade. Vad som fanns före, om något, är okänt.",
        },
      ],
    },

    timeline: {
      nav: "Tidslinje",
      title: "De första ögonblicken, och allt därefter",
      lead: "Universum förändrades snabbast när det var som yngst. Därför berättas historien bäst med en logaritmisk klocka: varje steg åt höger är tio gånger senare.",
      body: [
        { p: "Dra reglaget från de första ögonblicken till i dag. För varje tidpunkt visar sidan ungefär hur varmt universum var, hur mycket energi en typisk partikel hade, hur stort det område som vi kan se i dag var då, och vad som fanns." },
        { note: "Tider och temperaturer före de första minuterna är storleksordningar, inte exakta värden. De tidigaste skedena (Planckepoken, den storförenade tiden, inflationen och tiden strax efter den) är märkta ”inte belagt”: de går bortom den fysik som har prövats." },
      ],
      how: [
        { p: "Den senare delen av tidslinjen är direkt observerad. Att se långt bort är att se bakåt i tiden, eftersom ljuset behöver tid för att komma fram: teleskop visar galaxer som de såg ut när universum var några hundra miljoner år gammalt, och mikrovågsbakgrunden visar det vid ungefär 380 000 år." },
        { p: "Dessförinnan var universum ogenomskinligt, så beläggen är indirekta. Mängderna av de lättaste grundämnena visar vad som hände under de första minuterna. Ännu tidigare vilar beskrivningen på partikelfysik som har prövats i acceleratorer, tillbaka till ungefär 10⁻¹² sekunder. För tiden före det finns bara hypoteser." },
        { p: "Talen i demon kommer från en enda modell. Före 1 000 sekunder är det läroböckernas samband mellan tid och temperatur i ett universum fyllt av strålning. Därefter är det kosmologins standardmodell, ΛCDM, med de värden som Plancksatelliten har mätt." },
      ],
      quiz: [
        {
          q: "Varför är tidslinjen logaritmisk?",
          options: ["För att tiden gick långsammare i det tidiga universum", "För att de viktiga förändringarna kom tätare ju yngre universum var", "För att ingen vet de verkliga tiderna"],
          explain: "Det hände mer mellan 10⁻¹² s och 1 s än under många miljoner år senare. En logaritmisk skala ger varje tiopotens lika mycket plats.",
        },
        {
          q: "Vilket av de här skedena är märkt ”inte belagt”?",
          options: ["Inflationen", "Bildandet av de första atomkärnorna", "Frigörandet av den kosmiska bakgrundsstrålningen"],
          explain: "Inflationen är en väl utarbetad hypotes med belägg som talar för den, men orsaken och detaljerna är inte bekräftade. De två andra stöds av direkta mätningar.",
        },
        {
          q: "Ungefär hur gammalt var universum när den kosmiska bakgrundsstrålningen frigjordes?",
          options: ["3 minuter", "380 000 år", "1 miljard år"],
          explain: "Efter ungefär 380 000 år hade gasen svalnat till omkring 3 000 K, atomer bildades och ljuset kunde färdas fritt.",
        },
      ],
    },

    expansion: {
      nav: "Utvidgningen",
      title: "Rymden själv tänjs ut",
      lead: "Avlägsna galaxer rör sig bort från oss, och ju längre bort de ligger, desto snabbare avlägsnar de sig. Den förklaring som stämmer med alla mätningar är att rymden mellan galaxerna växer.",
      body: [
        { h: "Hubble–Lemaîtres lag" },
        { p: "För galaxer som inte ligger alltför långt bort är hastigheten bort proportionell mot avståndet: v = H₀ × d. Talet H₀ kallas Hubblekonstanten. Dagens mätningar ger ungefär 67 till 73 km/s för varje megaparsec avstånd (en megaparsec är 3,26 miljoner ljusår)." },
        { p: "En lag av den formen har en märklig egenskap: den ser likadan ut från varje galax. Pröva nedan. Välj vilken galax som helst som hemgalax, och alla de andra rör sig ändå rakt bort från den, med hastigheter som är proportionella mot avstånden. Det finns ingen mittpunkt." },
        { h: "Rödförskjutning" },
        { p: "Medan ljus färdas genom en rymd som utvidgas tänjs ljusvågorna ut tillsammans med den. Om universum har blivit dubbelt så stort medan ljuset var på väg har också våglängden fördubblats. Astronomer skriver det som 1 + z = a(nu) / a(då), där a är skalfaktorn (universums relativa storlek) och z är rödförskjutningen (redshift). Samma uttänjning kyler bakgrundsstrålningen: T = 2,725 K × (1 + z)." },
        { note: "Galaxerna flyger inte genom rymden som splitter. De ligger i stort sett kvar där de är medan rymden mellan dem växer. Gravitationen och andra krafter håller ihop galaxer, solsystemet och atomer, så de utvidgas inte." },
      ],
      how: [
        { p: "Spektrumet från en galax innehåller linjer från kända grundämnen, till exempel väte. Hos avlägsna galaxer är hela mönstret förskjutet mot längre våglängder, och förskjutningens storlek ger rödförskjutningen. Avstånden mäts för sig, med stjärnor och supernovor vars verkliga ljusstyrka är känd." },
        { p: "År 1927 härledde Georges Lemaître proportionaliteten ur Einsteins gravitationsteori och uppskattade dess storlek. År 1929 visade Edwin Hubble sambandet i mätningar av 24 galaxer. Hubbles värde, ungefär 500 km/s per megaparsec, var alldeles för högt eftersom avstånden var underskattade. Sedan 2018 rekommenderar Internationella astronomiska unionen namnet Hubble–Lemaîtres lag." },
      ],
      quiz: [
        {
          q: "En galax ligger dubbelt så långt bort som en annan. Enligt Hubble–Lemaîtres lag är dess hastighet bort …",
          options: ["densamma", "dubbelt så hög", "fyra gånger så hög"],
          explain: "Hastigheten är proportionell mot avståndet: v = H₀ × d. Dubbla avståndet ger dubbla hastigheten.",
        },
        {
          q: "Ljus kommer fram med rödförskjutningen z = 1. Hur mycket har universum utvidgats sedan ljuset gav sig av?",
          options: ["Alla avstånd har fördubblats", "Alla avstånd har vuxit med 1 %", "Inte alls"],
          explain: "1 + z är den faktor som rymden har tänjts ut med. Med z = 1 är faktorn 2.",
        },
        {
          q: "Vad händer i demon om du väljer en annan hemgalax?",
          options: ["De andra galaxerna rör sig nu mot den", "Bara den första hemgalaxen ser de andra röra sig bort", "Alla andra rör sig fortfarande bort, snabbare ju längre bort de ligger"],
          explain: "Lagen ser likadan ut från varje galax. Det är därför utvidgningen saknar mittpunkt.",
        },
      ],
    },

    evidence: {
      nav: "Beläggen",
      title: "Beläggen",
      lead: "Teorin gjorde förutsägelser som hade kunnat slå fel. Här är fyra av dem, var och en med vad som väntades och vad som uppmättes.",
      predictedLabel: "Förutsagt",
      measuredLabel: "Uppmätt",
      parts: {
        recession: {
          title: "1. Galaxerna rör sig bort",
          predicted: "Om rymden utvidgas jämnt måste hastigheten bort växa i proportion till avståndet (Friedmann 1922, Lemaître 1927).",
          measured: "Hubble fann sambandet 1929. I dag har det följts ut till miljarder ljusår med hjälp av supernovor, och rödförskjutningen har mätts för miljontals galaxer.",
        },
        cmb: {
          title: "2. Efterglöden: den kosmiska bakgrundsstrålningen",
          predicted: "Om universum en gång var hett och tätt måste strålning från den tiden fortfarande fylla rymden, avkyld av utvidgningen till några få kelvin. Ralph Alpher och Robert Herman, som arbetade med George Gamow, uppskattade 1948 temperaturen till ungefär 5 K.",
          measured: "Arno Penzias och Robert Wilson hittade strålningen av en slump 1964 (publicerat 1965): ett svagt brus i en radioantenn, likadant från alla håll. Satelliten COBE, som sköts upp 1989, visade att dess spektrum är en nästan perfekt svartkroppskurva vid 2,725 K – precis den form som ljus från en het, tät gas ska ha.",
          body: [
            { p: "En svartkropp är ett föremål som tar upp allt ljus som faller på det och som lyser enbart på grund av sin temperatur. Glödens färg beror bara på temperaturen. Wiens förskjutningslag säger att den våglängd där glöden är starkast är 2,898 mm delat med temperaturen i kelvin." },
            { p: "När ljuset frigjordes var gasen ungefär 3 000 K. Kurvan hade då sin topp strax bortom det röda ljuset, i nära infrarött (0,97 µm), med gott om synligt ljus också. Sedan dess har varje våglängd tänjts ut ungefär 1 100 gånger, och toppen ligger nu vid ungefär 1,06 mm: mikrovågor. Dra i reglaget och följ toppen." },
          ],
        },
        elements: {
          title: "3. De lättaste grundämnena",
          predicted: "Under de första minuterna var hela universum tillräckligt hett för kärnfusion, men bara en kort stund. Beräkningarna ger ungefär 75 % väte och 25 % helium-4 räknat i massa, med spår av deuterium, helium-3 och litium-7, och nästan ingenting tyngre. De exakta mängderna beror på ett enda tal: hur mycket vanlig materia det finns per ljuspartikel.",
          measured: "Den äldsta, minst bearbetade gasen visar just detta: ungefär en fjärdedel helium räknat i massa, och ungefär 25 deuteriumkärnor per miljon vätekärnor. Det stämmer med den mängd vanlig materia som har mätts oberoende ur mikrovågsbakgrunden. Stjärnor kan inte förklara så mycket helium överallt, och de förstör deuterium snarare än bildar det.",
          problem: "En avvikelse finns kvar. Gamla stjärnor innehåller bara ungefär en tredjedel av det förutsagda litium-7. Om orsaken ligger i stjärnorna, i mätningarna eller i okänd fysik är inte avgjort. Det kallas litiumproblemet.",
        },
        structure: {
          title: "4. Fröna till galaxerna",
          predicted: "Galaxer måste ha vuxit fram ur små ojämnheter i den tidiga gasen. Modeller med mörk materia förutsade att mikrovågsbakgrunden skulle visa temperaturvariationer på ungefär en del på 100 000, med ett särskilt mönster av storlekar som ljudvågor i det tidiga plasmat lämnat efter sig.",
          measured: "COBE fann variationerna 1992, på nivån en del på 100 000. Satelliterna WMAP och Planck kartlade dem i detalj. Mönstret av fläckstorlekar stämmer med förutsägelserna, och samma mönster återfinns, uppförstorat, i hur galaxerna är fördelade i rymden i dag.",
        },
      },
      elementsFigure: {
        title: "De lätta grundämnena efter de första minuterna",
        massCaption: "Andel av den vanliga materiens massa",
        hydrogen: "Väte",
        helium4: "Helium-4",
        traceCaption: "Spår: kärnor per vätekärna (avrundat)",
        deuterium: "Deuterium",
        helium3: "Helium-3",
        lithium7: "Litium-7",
        lithiumValue: "några per tio miljarder",
        agrees: "förutsägelse och mätning stämmer överens",
        disagrees: "uppmätt: ungefär en tredjedel av det förutsagda",
        columns: ["Kärna", "Mängd", "Förutsägelse och mätning"],
      },
      cmbFigure: {
        title: "Hur jämn är efterglöden?",
        mean: "Temperatur i alla riktningar",
        variation: "Typisk skillnad mellan riktningar",
        text: "I skala: om temperaturen vore ett torn som är 100 km högt skulle skillnaderna mellan olika riktningar vara ungefär en meter.",
      },
      how: [
        { p: "Vart och ett av de här resultaten hade kunnat bli annorlunda. Bakgrundsstrålningen kunde ha haft fel spektrum; helium kunde ha varit sällsynt i gammal gas; de varma och kalla fläckarna kunde ha saknats. Andra förklaringar prövades. Steady state-teorin, där universum alltid har sett likadant ut, var en seriös konkurrent fram till 1960-talet, men den kunde inte förklara mikrovågsbakgrunden och de lätta grundämnena." },
        { p: "Det som gör teorin övertygande är att flera oberoende mätningar ger samma tal." },
      ],
      quiz: [
        {
          q: "Vilken temperatur har den kosmiska bakgrundsstrålningen i dag?",
          options: ["2,725 K", "273 K", "3 000 K"],
          explain: "2,725 K, mindre än tre grader över absoluta nollpunkten. Den var ungefär 3 000 K när ljuset frigjordes.",
        },
        {
          q: "Varför ligger bakgrundsstrålningen i mikrovågsområdet i dag?",
          options: ["Den sändes ut som mikrovågor", "Våglängderna har tänjts ut ungefär 1 100 gånger av utvidgningen", "Den har bromsats av stoft"],
          explain: "Ljuset frigjordes som synligt och infrarött ljus. Rymdens utvidgning har tänjt ut det till mikrovågor.",
        },
        {
          q: "Vilken förutsägelse stämmer hittills inte med mätningarna?",
          options: ["Mängden helium-4", "Mängden deuterium", "Mängden litium-7"],
          explain: "Helium-4 och deuterium stämmer väl. Gamla stjärnor innehåller ungefär en tredjedel av det förutsagda litium-7: litiumproblemet.",
        },
      ],
    },

    composition: {
      nav: "Innehållet",
      title: "Vad universum består av",
      lead: "Allt vi kan se – stjärnor, planeter, gas, människor – är vanlig materia. Den utgör bara ungefär en tjugondel av universums energiinnehåll.",
      body: [
        { p: "Diagrammet visar de andelar som Plancksatelliten har mätt (2018 års resultat, kombinerade med kartläggningar av galaxer): ungefär 5 % vanlig materia, 26–27 % mörk materia och 68–69 % mörk energi. De exakta siffrorna skiljer sig med ungefär en procentenhet mellan olika analyser." },
        {
          ul: [
            "Vanlig materia är atomer: mest väte- och heliumgas, och det mesta finns mellan galaxerna snarare än i stjärnor.",
            "Mörk materia (dark matter) är ett namn på något som har gravitation men varken sänder ut eller tar upp ljus. Man sluter sig till den av hur galaxer roterar, hur galaxhopar håller ihop, hur ljus böjs av och av mönstret i mikrovågsbakgrunden. Vad den består av är inte känt; ingen partikel av mörk materia har påvisats.",
            "Mörk energi (dark energy) är ett namn på det som får utvidgningen att accelerera. I standardmodellen är den en konstant energi hos den tomma rymden (Einsteins kosmologiska konstant, Λ). Vad den egentligen är, och om den är konstant, är inte känt.",
          ],
        },
        { note: "”Mörk” betyder här osynlig och okänd. Båda orden är namn på effekter som har uppmätts, inte på något som har identifierats." },
      ],
      how: [
        { p: "Andelarna kommer främst från mönstret av varma och kalla fläckar i mikrovågsbakgrunden: fläckarnas storlek och styrka beror på hur mycket vanlig materia, mörk materia och mörk energi det finns. Mängden vanlig materia stämmer med vad de lätta grundämnena ger, och mängden mörk energi stämmer med vad avlägsna supernovor ger. Tre metoder ger samma svar." },
      ],
      quiz: [
        {
          q: "Ungefär hur stor del av universums energiinnehåll är vanlig materia?",
          options: ["5 %", "27 %", "68 %"],
          explain: "Ungefär 5 %. Resten är mörk materia (26–27 %) och mörk energi (68–69 %).",
        },
        {
          q: "Vad är mörk materia, enligt den här sidan?",
          options: ["Svarta hål som har fotograferats", "Ett namn på något man sluter sig till genom dess gravitation, ännu inte identifierat", "Vanlig gas som är för kall för att synas"],
          explain: "Mörk materia är känd enbart genom sin gravitation. Vad den består av är en öppen fråga.",
        },
      ],
    },

    age: {
      nav: "Ålder och storlek",
      title: "Hur gammalt, och hur stort?",
      lead: "Universum är ungefär 13,8 miljarder år gammalt, och den del vi kan se sträcker sig ungefär 46 miljarder ljusår åt alla håll. Båda talen kommer ur samma beräkning.",
      body: [
        { h: "Åldern" },
        { p: "Om man vet hur snabbt universum utvidgas i dag (Hubblekonstanten, H₀) och vad det innehåller, ger Einsteins gravitationsteori hur utvidgningen har gått till och hur länge den har pågått. Med Plancks värden blir svaret 13,787 ± 0,020 miljarder år. Räknaren nedan gör samma slags beräkning i en förenklad modell." },
        { h: "Större än sin ålder?" },
        { p: "Ljuset från de mest avlägsna områden vi kan se har färdats i nästan 13,8 miljarder år. Men de områden som ljuset lämnade har förts bort av utvidgningen medan ljuset var på väg, och ligger nu ungefär 46 miljarder ljusår från oss. Ingenting har rört sig genom rymden snabbare än ljuset: det är rymden som har vuxit. Universum som helhet är större än den del vi kan se. Hur mycket större vet ingen." },
        { h: "Hubblespänningen" },
        { p: "Det finns två huvudsakliga sätt att bestämma H₀. Det ena mäter det tidiga universum (mönstret i mikrovågsbakgrunden) och räknar ut vad H₀ måste vara i dag om standardmodellen stämmer: ungefär 67 km/s per megaparsec. Det andra mäter galaxers avstånd och hastigheter direkt, steg för steg utåt med hjälp av pulserande stjärnor och supernovor: ungefär 73. Vart och ett har en osäkerhet på ungefär 1 eller mindre, så skillnaden är större än slumpen borde tillåta. Antingen finns det ett oupptäckt fel i någon mätning, eller så saknas något i standardmodellen. Frågan är öppen och kallas Hubblespänningen (the Hubble tension)." },
      ],
      how: [
        { p: "Åldern kan stämmas av mot det äldsta som går att datera. De äldsta stjärnhoparna i Vintergatan uppskattas till ungefär 12–13 miljarder år: nära universums ålder, men inte över den." },
        { p: "Ett universum som bara innehöll materia skulle vara blott 9–10 miljarder år gammalt med dagens utvidgningstakt, yngre än sina äldsta stjärnor. Den motsägelsen var en av de tidiga ledtrådarna till mörk energi. Pröva förvalet ”bara materia” i räknaren." },
      ],
      quiz: [
        {
          q: "Hur kan det observerbara universum ha en radie på 46 miljarder ljusår när det är 13,8 miljarder år gammalt?",
          options: ["Ljuset gick fortare förr", "De områden ljuset kom från har förts längre bort av utvidgningen sedan dess", "Åldern måste vara fel"],
          explain: "Ljuset har färdats i 13,8 miljarder år, men rymden har fortsatt att utvidgas, så ljuskällorna ligger nu mycket längre bort.",
        },
        {
          q: "Vad är ”Hubblespänningen”?",
          options: ["Två slags mätningar ger olika värden på Hubblekonstanten", "Rymden är spänd som ett gummiband", "Hubbleteleskopet är felinställt"],
          explain: "Det tidiga universum ger ungefär 67 km/s per megaparsec, direkta mätningar i närheten ungefär 73. Ingen vet ännu varför.",
        },
        {
          q: "Vad händer med åldern i räknaren om du höjer H₀ och låter resten vara?",
          options: ["Den blir högre", "Den blir lägre", "Ingenting"],
          explain: "En snabbare utvidgning i dag betyder att det tog kortare tid att nå dagens storlek. Åldern är proportionell mot 1/H₀.",
        },
      ],
    },

    open: {
      nav: "Öppna frågor",
      title: "Öppna frågor",
      lead: "En bra teori känner sina gränser. Det här är frågor som big bang-teorin väcker men ännu inte kan besvara.",
      items: {
        before: { title: "Vad fanns före – om något?", text: "Teorin beskriver universum från en bråkdel av en sekund efter att utvidgningen började. Om själva tiden började då, eller om något fanns tidigare, är okänt. Det finns hypoteser, till exempel ett universum som studsar eller ett som är en del av ett ”multiversum”, men ingen av dem har prövats, och det är inte klart att alla går att pröva." },
        inflation: { title: "Ägde inflationen rum, och vad orsakade den?", text: "Inflationen förklarar flera observerade egenskaper hos universum, och mönstret i mikrovågsbakgrunden stämmer med dess enklaste varianter. Men det fält som skulle driva den är okänt, och ett förutsagt spår, en svag vridning i mikrovågsbakgrundens polarisation orsakad av gravitationsvågor, har inte hittats." },
        antimatter: { title: "Varför finns det mer materia än antimateria?", text: "Energi blir till materia och antimateria i lika stora mängder, och de två förintar varandra när de möts. Ändå består universum i dag av materia: ungefär en partikel på en miljard måste ha blivit över. De kända skillnaderna mellan materia och antimateria är alldeles för små för att förklara det." },
        dark: { title: "Vad är mörk materia och mörk energi?", text: "Tillsammans utgör de ungefär 95 % av energiinnehållet, och ingen av dem har identifierats. Experiment letar efter partiklar av mörk materia, och stora kartläggningar mäter om den mörka energin förändras med tiden." },
        tension: { title: "Varför ger mätningarna av Hubblekonstanten olika svar?", text: "Det tidiga universum ger ungefär 67 km/s per megaparsec, direkta mätningar i närheten ungefär 73. Det kan vara ett dolt fel i någon mätning, eller ett tecken på att standardmodellen är ofullständig." },
        fate: { title: "Hur slutar det?", text: "Om den mörka energin förblir konstant fortsätter utvidgningen för alltid, och universum blir allt kallare och tommare. Om den mörka energin förändras är andra framtider möjliga. Ingen vet." },
        why: { title: "Varför finns det ett universum över huvud taget?", text: "Det försöker teorin inte besvara, och vetenskapen har inget svar på det i dag." },
      },
      figure: {
        title: "Hur säkert är det?",
        columns: ["Status", "Exempel"],
        rows: {
          measured: { label: "Direkt uppmätt", text: "Galaxernas rödförskjutningar. Mikrovågsbakgrunden, dess spektrum och dess mönster. Mängderna av de lätta grundämnena. De äldsta stjärnornas åldrar." },
          inferred: { label: "Beräknat ur mätningar med hjälp av teorin", text: "Åldern 13,8 miljarder år. Att mörk materia och mörk energi finns (genom deras verkningar). Vad som hände under de första minuterna." },
          hypothesis: { label: "Hypoteser", text: "Inflationen. En storförening av krafterna. Vad mörk materia består av. Ett multiversum." },
          unknown: { label: "Okänt", text: "Vad som fanns före, om något. Varför det finns mer materia än antimateria. Vad mörk energi är. Det slutliga ödet. Varför det finns ett universum." },
        },
      },
      how: [
        { p: "Genom att se efter var beläggen tar slut. Varje påstående på den här sidan är antingen knutet till en mätning eller märkt som en hypotes. Idéer som multiversum diskuteras av seriösa forskare, men tills de ger förutsägelser som går att pröva förblir de hypoteser, inte resultat." },
      ],
      quiz: [
        {
          q: "Vilken status har idén om ett multiversum?",
          options: ["En bekräftad del av teorin", "En hypotes som inte har prövats", "Den har motbevisats"],
          explain: "Den är en hypotes. Ingen mätning har bekräftat den eller uteslutit den.",
        },
        {
          q: "Vad vet man om vad som fanns före big bang?",
          options: ["Ingenting: det är en öppen fråga", "Att ett tidigare universum störtade samman", "Att ett svart hål exploderade"],
          explain: "Teorin börjar en bråkdel av en sekund efter att utvidgningen började. Om det fanns något ”före” är inte känt.",
        },
      ],
    },

    myths: {
      nav: "Missuppfattningar",
      title: "Vanliga missuppfattningar",
      lead: "Sex saker som ofta sägs om big bang, och vad teorin faktiskt säger. Öppna ett påstående för att läsa svaret.",
      items: {
        explosion: { claim: "”Det var en explosion.”", text: "Nej. En explosion kastar materia utåt från en mittpunkt, ut i en rymd som redan finns. I big bang var det rymden själv som utvidgades, överallt på en gång, utan mittpunkt och utan något utanför att utvidgas i. Namnet myntades av Fred Hoyle i ett radioföredrag 1949. Han föredrog en annan teori, men namnet fastnade." },
        into: { claim: "”Universum utvidgas ut i något.”", text: "Inte enligt teorin. Utvidgning betyder att avstånden mellan galaxerna växer, och det kräver ingen rymd utanför universum. Om universum är oändligt har det alltid varit oändligt, bara tätare. Om det är ändligt kan det ändå sakna kant, på samma sätt som ytan på en boll saknar kant." },
        place: { claim: "”Big bang hände på en bestämd plats.”", text: "Det hände överallt. Varje punkt i dagens universum var en del av det heta, täta tidiga skedet. Därför kommer efterglöden från alla håll på himlen, och därför kan inget teleskop riktas mot platsen där det hände." },
        everything: { claim: "”Big bang-teorin förklarar alltings ursprung.”", text: "Den förklarar hur universum utvecklades från ett tidigt hett och tätt tillstånd: hur de lättaste grundämnena, bakgrundsljuset och så småningom galaxerna kom till. Den förklarar inte varför det tillståndet fanns eller vad som föregick det. Hur livet uppstod är en annan fråga, för kemin och biologin." },
        faster: { claim: "”Galaxerna rör sig genom rymden snabbare än ljuset.”", text: "Ingenting rör sig genom rymden snabbare än ljuset. Men avståndet till en avlägsen galax kan växa snabbare än ljusets hastighet, eftersom det är rymden som växer, och hastighetsgränsen gäller rörelse genom rymden. Med dagens utvidgningstakt gäller det allt som ligger mer än ungefär 14 miljarder ljusår bort. Många sådana galaxer kan vi ändå se, eftersom deras ljus gav sig av för länge sedan." },
        theory: { claim: "”Det är bara en teori.”", text: "I vardagsspråk är en teori en gissning. I vetenskapen är den en förklaring som binder ihop många observationer och som har klarat prövningar som hade kunnat visa att den var fel. Big bang-teorin förutsade bakgrundsstrålningen och mängderna av de lätta grundämnena innan de mättes. Den är ofullständig, och de öppna frågorna står ovan, men dess kärna vilar på flera oberoende slags belägg." },
      },
      how: [
        { p: "De flesta av de här missförstånden kommer av namnet och av bilder på en explosion sedd utifrån. Någon sådan utsida finns inte. En bättre bild är rutnätet som tänjs ut i demon om utvidgningen, sett inifrån av en betraktare som kan stå var som helst." },
      ],
      quiz: [
        {
          q: "Varför kommer den kosmiska bakgrundsstrålningen från alla håll?",
          options: ["För att jorden ligger i mitten", "För att det heta tidiga skedet fanns överallt", "För att den reflekteras av stoft"],
          explain: "Hela rymden var fylld av den heta gasen, så dess ljus når oss från alla sidor, var vi än befinner oss.",
        },
        {
          q: "Vad betyder ”teori” i ”big bang-teorin”?",
          options: ["En gissning", "En väl prövad förklaring som binder ihop många observationer", "Ett bevisat faktum som aldrig kan ändras"],
          explain: "En vetenskaplig teori är en förklaring som har klarat många prövningar. Den kan ändå förbättras eller ersättas om nya mätningar kräver det.",
        },
      ],
    },

    people: {
      nav: "Milstolpar",
      title: "Människor och milstolpar",
      lead: "Ett århundrade av idéer och mätningar, i korthet.",
      items: {
        friedmann: "Alexander Friedmann visar att Einsteins gravitationsteori tillåter ett universum som utvidgas eller drar ihop sig.",
        lemaitre: "Georges Lemaître härleder ett universum som utvidgas ur teorin och kopplar det till galaxernas rödförskjutningar: hastighet bort i proportion till avståndet.",
        hubble: "Edwin Hubble publicerar mätningar som visar sambandet mellan avstånd och hastighet för galaxer.",
        atom: "Lemaître föreslår att universum började i ett extremt tätt tillstånd, som han kallar ”uratomen”.",
        alpher: "Ralph Alpher och George Gamow beskriver hur lätta grundämnen kunde bildas i ett hett tidigt universum. Alpher och Robert Herman förutsäger kvarbliven strålning vid ungefär 5 K.",
        hoyle: "Fred Hoyle, som var kritisk till idén, använder orden ”big bang” i ett radioföredrag i BBC. Namnet fastnar.",
        penzias: "Arno Penzias och Robert Wilson publicerar sin upptäckt av den kosmiska bakgrundsstrålningen, uppmätt 1964. De får Nobelpriset 1978.",
        guth: "Alan Guth föreslår inflationen: en kort period av extremt snabb utvidgning allra först.",
        cobe: "Satelliten COBE visar att bakgrundsstrålningen har ett nästan perfekt svartkroppsspektrum vid 2,725 K, och hittar ytterst små temperaturvariationer i den. John Mather och George Smoot får Nobelpriset 2006.",
        supernovae: "Två forskarlag som studerar avlägsna supernovor finner att utvidgningen accelererar. Saul Perlmutter, Brian Schmidt och Adam Riess får Nobelpriset 2011.",
        wmap: "Satelliten WMAP skjuts upp och kartlägger variationerna över hela himlen. Dess slutresultat ger åldern 13,77 miljarder år.",
        planck: "Den europeiska satelliten Planck, uppskjuten 2009, mäter bakgrundsstrålningen ännu noggrannare. De första kosmologiska resultaten kommer 2013 och de slutliga 2018: 13,8 miljarder år.",
        iau: "Internationella astronomiska unionen rekommenderar namnet Hubble–Lemaîtres lag.",
        webb: "Rymdteleskopet James Webb skjuts upp. Det har sedan dess bekräftat galaxer vars ljus gav sig av mindre än 300 miljoner år efter början.",
      },
      how: [
        { p: "Årtalen är de som gäller för originalpublikationerna och för rymdorganisationernas egna redogörelser för sina uppdrag. De finns bland källorna." },
      ],
      quiz: [
        {
          q: "Vem myntade namnet ”big bang”?",
          options: ["Georges Lemaître", "Fred Hoyle", "Edwin Hubble"],
          explain: "Fred Hoyle använde orden i ett radioföredrag 1949. Själv föredrog han den konkurrerande steady state-teorin.",
        },
        {
          q: "Vad upptäckte Penzias och Wilson?",
          options: ["Universums utvidgning", "Den kosmiska bakgrundsstrålningen", "Mörk energi"],
          explain: "De hittade den svaga mikrovågsstrålning som kommer från alla håll: efterglöden från det heta tidiga universum.",
        },
      ],
    },
  },

  epochs: {
    planck: { name: "Planckepoken", when: "före ungefär 10⁻⁴³ s", what: "De kända naturlagarna fungerar inte här. För att beskriva den här tiden krävs en teori som förenar gravitationen med kvantfysiken, och ingen sådan teori har prövats. Ingenting kan sägas med säkerhet.", exists: "Okänt." },
    gut: { name: "Den storförenade tiden (hypotes)", when: "ungefär 10⁻⁴³ till 10⁻³⁶ s", what: "Vissa teorier föreslår att den starka, den svaga och den elektromagnetiska kraften var en enda kraft vid de här energierna. Det finns hittills inga experimentella belägg för det.", exists: "Okänt. Möjligen en enda förenad kraft vid sidan av gravitationen." },
    inflation: { name: "Inflationen (hypotes)", when: "kanske ungefär 10⁻³⁶ till 10⁻³² s", what: "En föreslagen period av extremt snabb utvidgning som tänjde ut rymden med en faktor på minst 10²⁶. Den skulle förklara varför universum ser så jämnt ut, och var de första små ojämnheterna kom ifrån. Mönstret hos ojämnheterna stämmer med vad inflationen förutsäger, men vad som drev den, och exakt när den ägde rum, är inte känt.", exists: "Enligt hypotesen: ett fält som driver utvidgningen. När det sönderfaller blir dess energi till en het gas av partiklar." },
    soup: { name: "En partikelsoppa utom räckhåll för experiment", when: "ungefär 10⁻³² till 10⁻¹² s", what: "Universum är fyllt av en extremt het gas av elementarpartiklar. Energierna är högre än någon accelerator har nått, så bilden är en extrapolering av känd fysik. Någonstans här, eller lite senare, måste ett litet överskott av materia över antimateria ha uppstått. Hur vet ingen.", exists: "Förmodligen kvarkar, elektroner och deras släktingar samt de partiklar som förmedlar krafterna, alla utan massa. Möjligen också okända partiklar." },
    quark: { name: "Kvarkepoken", when: "ungefär 10⁻¹² till 10⁻⁵ s", what: "Ungefär härifrån har energierna återskapats i partikelacceleratorer. Vid omkring 10¹⁵ K lägger sig Higgsfältet till ro och ger partiklarna deras massa, och den elektromagnetiska och den svaga kraften går skilda vägar. Kvarkar och gluoner rör sig fritt i ett hett plasma.", exists: "Ett plasma av kvarkar och gluoner, elektroner, neutriner och ljus, och nästan lika mycket antimateria som materia." },
    hadron: { name: "Kvarkarna blir protoner och neutroner", when: "ungefär 10⁻⁵ s till 1 s", what: "Vid omkring 10¹² K binds kvarkarna samman, tre och tre, till protoner och neutroner. Nästan all materia och antimateria förintar varandra. Ungefär en materiepartikel på en miljard blir över, och allt vi ser består av den resten.", exists: "Protoner, neutroner, elektroner, positroner, neutriner och ljus." },
    neutrino: { name: "Neutrinerna går sin egen väg", when: "ungefär 1 s", what: "Vid omkring 10¹⁰ K är gasen så tunn att neutrinerna slutar krocka med andra partiklar. De har färdats fritt sedan dess och bör fortfarande fylla universum. Den neutrinobakgrunden har inte påvisats direkt, men dess verkan syns i mängderna av de lätta grundämnena och i mikrovågsbakgrunden. Strax därefter förintar elektronerna och positronerna varandra.", exists: "Protoner, neutroner, elektroner, positroner, fria neutriner och ljus." },
    bbn: { name: "De första atomkärnorna (nukleosyntesen)", when: "ungefär 10 s till 20 minuter", what: "Vid omkring 10⁹ K slås protoner och neutroner samman till atomkärnor: först deuterium, sedan helium-4, med spår av helium-3 och litium-7. Efter ungefär tjugo minuter är gasen för tunn och för sval för fusion. Då är ungefär en fjärdedel av den vanliga materien, räknat i massa, helium.", exists: "Kärnor av väte och helium, elektroner, ljus, neutriner och mörk materia." },
    radiation: { name: "Strålningseran fortsätter", when: "ungefär 20 minuter till 50 000 år", what: "Under lång tid händer inget dramatiskt. Universum är ett glödande, ogenomskinligt plasma där ljuset inte hinner långt innan det träffar en elektron. Det mesta av energin finns i strålning snarare än i materia. Ljudvågor går genom plasmat, och deras avtryck syns i mikrovågsbakgrunden i dag.", exists: "Ett plasma av atomkärnor och elektroner, ljus, neutriner och mörk materia." },
    equality: { name: "Materien tar över", when: "ungefär 50 000 år", what: "Strålningens energi tunnas ut snabbare än materiens. Vid en rödförskjutning på ungefär 3 400 är de lika stora, och därefter dominerar materien. Den mörka materien kan nu börja samlas i klumpar av sin egen gravitation.", exists: "Ett plasma av atomkärnor och elektroner, ljus, neutriner och mörk materia som börjar klumpa ihop sig." },
    recombination: { name: "De första atomerna: ljuset släpps fritt (rekombinationen)", when: "ungefär 380 000 år", what: "Vid omkring 3 000 K förenas elektroner och atomkärnor till neutrala atomer. Dimman lättar, och ljuset kan färdas fritt för första gången. Det ljuset kommer fortfarande från alla håll, uttänjt ungefär 1 100 gånger till mikrovågor: den kosmiska bakgrundsstrålningen.", exists: "Neutral väte- och heliumgas, fritt ljus, neutriner och mörk materia." },
    darkAges: { name: "Den mörka tiden", when: "från ungefär 380 000 år till något hundratal miljoner år", what: "Det finns inga stjärnor ännu. Gasen är neutral och mörk, och det enda ljuset är den falnande efterglöden. Gravitationen drar långsamt gasen mot de tätare områdena av mörk materia.", exists: "Väte- och heliumgas, mörk materia och det svalnande bakgrundsljuset." },
    firstStars: { name: "De första stjärnorna och galaxerna", when: "från omkring 100–200 miljoner år (osäkert)", what: "De första stjärnorna tänds i de tätaste molnen och samlas till små galaxer. Rymdteleskopet James Webb har bekräftat galaxer vars ljus gav sig av mindre än 300 miljoner år efter början. Exakt när de allra första stjärnorna bildades är inte känt.", exists: "De första stjärnorna och små galaxer, de första tyngre grundämnena (bildade i stjärnor), gas och mörk materia." },
    reionisation: { name: "Återjoniseringen", when: "gradvis, avslutad efter ungefär 1 miljard år", what: "Ultraviolett ljus från de första stjärnorna och galaxerna slår åter loss elektronerna från väteatomerna mellan galaxerna. Plancks mätningar lägger mitten av den förändringen vid en rödförskjutning på ungefär 7 till 8, när universum var omkring 700 miljoner år gammalt.", exists: "Galaxer, joniserad gas mellan dem och mörk materia." },
    galaxies: { name: "Galaxer och galaxhopar växer", when: "från ungefär 1 miljard år", what: "Galaxer slås ihop och växer, och samlas i grupper, hopar och ett nät av trådar. Stjärnor bygger upp tyngre grundämnen och sprider dem när de dör. Stjärnbildningen når sin topp efter några miljarder år och avtar sedan långsamt.", exists: "Galaxer, stjärnor, planeter, gas, stoft, svarta hål och mörk materia." },
    acceleration: { name: "Utvidgningen börjar gå fortare", when: "ungefär 7,6 miljarder år (enligt modellen)", what: "Materien har tunnats ut så mycket att den mörka energin, som inte tunnas ut, börjar ta över. Utvidgningen, som dittills hade bromsats, börjar accelerera. Det upptäcktes 1998 med hjälp av avlägsna supernovor.", exists: "Galaxer, stjärnor, planeter, gas och mörk materia, med mörk energi som nu bestämmer takten." },
    solarSystem: { name: "Solen och planeterna bildas", when: "ungefär 9,2 miljarder år (för 4,57 miljarder år sedan)", what: "Ett moln av gas och stoft i Vintergatan, berikat med grundämnen från tidigare generationer av stjärnor, drar ihop sig och bildar solen och dess planeter. De äldsta fasta kornen i meteoriter är 4,567 miljarder år gamla.", exists: "Samma som förut, och nu också solen, jorden och de andra planeterna." },
    today: { name: "I dag", when: "13,8 miljarder år", what: "Bakgrundsstrålningen har svalnat till 2,725 K. Den del av universum som vi kan se har en radie på ungefär 46 miljarder ljusår. Utvidgningen fortsätter, och den accelererar.", exists: "Galaxer, stjärnor, planeter och, på åtminstone en planet, människor som undrar hur allt började." },
  },

  status: {
    open: { label: "Inte belagt", text: "Går bortom den fysik som har prövats. Hypotes eller extrapolering." },
    tested: { label: "Prövad fysik", text: "Vilar på fysik som har prövats i laboratorier. Ingenting från den här tiden har observerats direkt." },
    observed: { label: "Observerat", text: "Det finns direkta observationer som visar vad som hände." },
  },
};
