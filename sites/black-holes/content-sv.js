// Berättelsen på svenska. Same structure as content-en.js (checked by the unit tests): the block
// types, figure ids and the index of each right answer must match. "r_s" is shown as r with a
// subscript s. Numbers are rounded as the sources give them; see sections.js for the sources.

export const CONTENT_SV = {
  what: {
    nav: "Vad ett svart hål är",
    title: "Vad är ett svart hål?",
    lead: "Ett svart hål är ett område där gravitationen är så stark att ingenting som hamnar där inne, inte ens ljus, kan ta sig ut igen.",
    blocks: [
      ["p", "Gränsen för området kallas händelsehorisonten (event horizon). Den är ingen yta som går att ta på, utan gränsen utan återvändo. Utanför den kan ljus och materia fortfarande komma undan. Innanför leder varje tänkbar väg längre in."],
      ["h", "Bilden med flyktfart, och dess gränser"],
      ["p", "För att lämna jorden för gott utan motor måste man starta med cirka 11,2 km/s, och från solens yta med cirka 618 km/s. Pressar man ihop samma massa till ett mindre klot stiger flyktfarten (escape velocity) vid ytan. År 1783 räknade den engelske prästen John Michell ut att en tillräckligt tung och kompakt stjärna skulle hålla kvar till och med ljuset."],
      ["fig", "escape"],
      ["note", "Newtons resonemang ger rätt radie, r_s = 2GM/c², men det är en tillfällighet. I Newtons bild skulle ljuset stiga, bromsas och falla tillbaka, och en raket med motor skulle ändå kunna krypa ut. Den riktiga beskrivningen är Einsteins allmänna relativitetsteori: rum och tid är så starkt krökta att ingen riktning leder utåt innanför horisonten, oavsett fart och oavsett motor."],
      ["h", "Ingen kosmisk dammsugare"],
      ["p", "På avstånd är ett svart håls gravitation inget märkvärdigt: det drar precis lika hårt som en stjärna eller planet med samma massa. Om solen byttes ut mot ett svart hål med en solmassa skulle planeterna fortsätta i sina banor som förut. (Det kan inte hända: solen är alldeles för lätt för att bli ett.) Det skulle bli mörkt och kallt, men ingenting skulle sugas in. Först inom några få r_s skiljer sig gravitationen mycket från Newtons."],
    ],
    how: [
      "Ingen har besökt ett svart hål. Vi vet att de finns eftersom vi ser vad deras gravitation gör: stjärnor som rusar runt en osynlig massa, het gas som lyser i röntgenljus strax innan den försvinner, krusningar i rumtiden när två hål smälter samman och radiobilder av en mörk skugga med den förutsagda storleken. Del 7 går igenom vart och ett av dem.",
    ],
    status: {
      known: "Kompakta, mörka objekt med massor från några få till miljarder solmassor finns, och i alla tester hittills beter de sig som den allmänna relativitetsteorin säger att svarta hål ska göra.",
      inferred: "Att vart och ett av dem har en händelsehorisont. Ingen mätning kan bevisa en perfekt horisont, men alternativen är hårt trängda.",
      unknown: "Vad som händer i centrum, och hur gravitation och kvantfysik hänger ihop där.",
    },
    quiz: [
      { q: "Vad är händelsehorisonten?", a: ["En fast yta runt det svarta hålet", "Gränsen bortom vilken ingenting, inte ens ljus, kan ta sig ut igen", "Den ljusa ringen av gas runt hålet"], correct: 1, why: "Den är en gräns i rumtiden, ingen materiell yta. Den ljusa ringen är het gas utanför den." },
      { q: "Om solen byttes mot ett svart hål med samma massa, vad skulle hända med jordens bana?", a: ["Jorden skulle dras in inom några timmar", "Jorden skulle långsamt gå i spiral inåt", "Banan skulle förbli densamma"], correct: 2, why: "På jordens avstånd beror dragningen bara på massan, som är oförändrad. (Solen är för lätt för att någonsin bli ett svart hål.)" },
      { q: "Varför är ”flyktfarten når ljusets hastighet” inte den riktiga förklaringen?", a: ["Den ger fel radie", "Den behandlar ljus som en kanonkula som bromsas; den riktiga beskrivningen är krökt rumtid", "För att ljus saknar hastighetsgräns"], correct: 1, why: "Den råkar ge rätt radie, men resonemanget är Newtons. Den allmänna relativitetsteorin förklarar varför inte ens en raket kan ta sig ut." },
    ],
  },
  anatomy: {
    nav: "Anatomi",
    title: "Ett svart håls anatomi",
    lead: "Utifrån sett är ett svart hål förbluffande enkelt: massan och rotationen (och i princip en elektrisk laddning) beskriver det fullständigt. De intressanta platserna bestäms av avståndet från centrum.",
    blocks: [
      ["p", "Avstånd nära ett svart hål mäts i Schwarzschildradier, r_s: radien hos händelsehorisonten för ett hål som inte roterar. Diagrammet är skalenligt i den enheten."],
      ["fig", "anatomy"],
      ["h", "Inifrån och ut"],
      ["ul", [
        "Singularitet (singularity): där den allmänna relativitetsteorins ekvationer ger oändlig täthet och krökning. Det är ett tecken på att teorin bryter samman där, inte en beskrivning av en verklig plats. En teori för kvantgravitation väntas ersätta den; ingen sådan har prövats.",
        "Händelsehorisont (1 r_s): gränsen utan återvändo. Vid ett stort hål känns inget särskilt när man passerar den.",
        "Fotonsfär (1,5 r_s): avståndet där ljus kan kretsa runt hålet. Banorna är instabila: minsta knuff skickar ljuset inåt eller utåt. Den formar den ljusa ringen i teleskopbilderna.",
        "Innersta stabila cirkelbanan, ISCO (3 r_s): innanför den kan materia inte hålla sig kvar i en cirkelbana utan störtar in. Den markerar innerkanten av en typisk ackretionsskiva.",
        "Ackretionsskiva (accretion disk): gas som går i spiral inåt och hettas upp av friktion tills den lyser. Runt stellära hål lyser den i röntgenljus.",
        "Relativistiska jetstrålar: smala partikelstrålar som skjuts ut längs rotationsaxeln med nära ljusets hastighet, drivna av magnetfält strax utanför horisonten. Alla svarta hål har dem inte.",
      ]],
      ["h", "Ett roterande hål"],
      ["p", "Verkliga svarta hål roterar. Rotationen drar med sig rumtiden, gör horisonten mindre och låter materia kretsa närmare om den rör sig med rotationen. Runt horisonten ligger ergosfären (ergosphere), ett område där ingenting kan stå stilla i förhållande till de avlägsna stjärnorna; i princip går det att hämta energi ur den."],
      ["fig", "spin"],
    ],
    how: [
      "Anatomin kommer ur lösningar av Einsteins ekvationer: Karl Schwarzschilds lösning från 1916 för ett hål som inte roterar och Roy Kerrs från 1963 för ett som gör det. Observationer prövar den. Ringen i Event Horizon Telescopes bild av M87* är cirka 42 mikrobågsekunder tvärs över, den storlek som förutsägs för den uppmätta massan, och röntgenljus från ackretionsskivor visar en innerkant där den innersta stabila banan ska ligga.",
    ],
    status: {
      known: "Områdena utanför horisonten följer av den allmänna relativitetsteorin, som hittills har klarat alla tester nära svarta hål.",
      inferred: "Hur skivor och jetstrålar fungerar i detalj. De modelleras med stora datorsimuleringar som stämmer med många observationer, men inte alla.",
      unknown: "Vad en singularitet egentligen är. De flesta fysiker väntar sig att kvantgravitation ersätter den med något annat.",
    },
    quiz: [
      { q: "Var ligger fotonsfären hos ett icke-roterande svart hål?", a: ["Vid 1 r_s", "Vid 1,5 r_s", "Vid 3 r_s"], correct: 1, why: "Ljus kan kretsa vid 1,5 r_s. Horisonten ligger vid 1 r_s och den innersta stabila banan för materia vid 3 r_s." },
      { q: "Vad är singulariteten, så som fysiker ser det i dag?", a: ["Ett pyttelitet, extremt hårt klot av materia", "Ett tecken på att teorin bryter samman och att något nytt behövs", "Samma sak som händelsehorisonten"], correct: 1, why: "Oändligheterna betyder att den allmänna relativitetsteorin slutar fungera där. Vad som ersätter den är okänt." },
      { q: "Varifrån kommer jetstrålarna?", a: ["Inifrån händelsehorisonten", "Från materia och magnetfält strax utanför horisonten", "Från singulariteten"], correct: 1, why: "Ingenting kommer ut inifrån. Jetstrålar skjuts ut utanför horisonten, från hålets omgivning." },
    ],
  },
  size: {
    nav: "Storlek",
    title: "Hur stort är ett svart hål?",
    lead: "Ett svart håls storlek bestäms enbart av massan: fördubbla massan, och horisontens radie fördubblas.",
    blocks: [
      ["f", "r_s = 2GM / c²"],
      ["p", "G är gravitationskonstanten, M massan och c ljusets hastighet. Eftersom c² är enormt blir radien liten med vardagsmått: cirka 3 km per solmassa. Med jordens massa skulle horisonten få en radie på cirka 8,9 mm, med solens cirka 2,95 km. Sagittarius A*, i Vintergatans centrum, väger cirka 4,3 miljoner solmassor och M87* cirka 6,5 miljarder."],
      ["fig", "size"],
      ["h", "Densiteten: överraskningen"],
      ["p", "Dela massan med volymen av ett klot med Schwarzschildradien, så får du en medeldensitet. Radien växer i takt med massan, så volymen växer som massan i kubik och medeldensiteten sjunker som massan i kvadrat. För en solmassa är den cirka 2 · 10¹⁹ kg/m³. Över ungefär 140 miljoner solmassor är den lägre än vattnets densitet, och för M87* är den cirka 0,4 kg/m³."],
      ["note", "Medeldensiteten är bara bokföring. Det inre av ett svart hål är inget klot av jämnt utspridd materia, och ”volymen innanför horisonten” är inte ens väldefinierad i den allmänna relativitetsteorin. Det talet visar är att det inte behövs extrem hoppressning för att få ett svart hål: det räcker med tillräckligt mycket massa på ett ställe."],
    ],
    how: [
      "Formeln följer av Schwarzschilds lösning av Einsteins ekvationer från 1916. Massorna är uppmätta: ur stjärnors banor (Sagittarius A*), ur följeslagarstjärnans rörelse (Cygnus X-1), ur skuggans storlek, som stämmer med massan man får ur stjärnornas rörelse runt det (M87*), och ur spektrallinjernas bredd (TON 618, den osäkraste). Event Horizon Telescope prövar storleken direkt: ringen runt M87* är cirka 42 mikrobågsekunder tvärs över, som väntat för 6,5 miljarder solmassor på 55 miljoner ljusårs avstånd.",
    ],
    status: {
      known: "Hur horisontens storlek beror på massan.",
      inferred: "Massorna hos de mest avlägsna hålen. För TON 618 är 66 miljarder solmassor en uppskattning utifrån ljuset från gasen runt det; sådana uppskattningar kan slå fel med en faktor på några gånger.",
      unknown: "Om det finns en gräns för hur massivt ett svart hål kan bli.",
    },
    quiz: [
      { q: "Ett svart hål har tio gånger så stor massa som ett annat. Hur förhåller sig deras Schwarzschildradier?", a: ["De är lika", "Det tyngres är tio gånger större", "Det tyngres är tusen gånger större"], correct: 1, why: "Radien är proportionell mot massan: r_s = 2GM/c²." },
      { q: "Hur ändras medeldensiteten innanför horisonten när massan växer?", a: ["Den stiger", "Den är oförändrad", "Den sjunker, som massan i kvadrat"], correct: 2, why: "Volymen växer som massan i kubik, så massa delat med volym sjunker som massan i kvadrat." },
      { q: "Ungefär hur stor skulle horisonten vara för ett svart hål med solens massa?", a: ["Cirka 3 km i radie", "Cirka 3 000 km i radie", "Stor som en atom"], correct: 0, why: "Cirka 2,95 km. (Solen själv är för lätt för att någonsin kollapsa till ett svart hål.)" },
    ],
  },
  kinds: {
    nav: "Sorter",
    title: "Olika sorters svarta hål",
    lead: "Svarta hål delas in efter massa. Två sorter är väl belagda, en är sällsynt och svår att bekräfta och en är en hypotes.",
    blocks: [
      ["fig", "kinds"],
      ["h", "Stellära svarta hål"],
      ["p", "När en stjärna som föddes med runt 20 solmassor eller mer får slut på kärnbränsle kollapsar dess kärna. Om den kollapsade kärnan är för tung för att bära upp sig själv som neutronstjärna blir den ett svart hål på ungefär 3 till 100 solmassor (stellar-mass black hole). Vintergatan tros innehålla i storleksordningen 100 miljoner sådana, men bara ett litet antal har hittats. Det närmaste kända, Gaia BH1, ligger cirka 1 560 ljusår bort och har cirka 10 solmassor."],
      ["h", "Gränsen mellan neutronstjärna och svart hål"],
      ["p", "Den största massa en neutronstjärna kan bära kallas Tolman–Oppenheimer–Volkoff-gränsen. Dess exakta värde är inte känt, eftersom det beror på hur materia beter sig vid tätheter som inget laboratorium kan nå. En uppskattning som bygger på den sammansmältning av neutronstjärnor som observerades 2017 ger cirka 2,0 till 2,3 solmassor. Därför anges den nedre gränsen för svarta hål som ”ungefär 3”: siffrorna har en verklig osäkerhet."],
      ["h", "Supermassiva svarta hål"],
      ["p", "Från hundratusen till tiotals miljarder solmassor, i centrum av de flesta stora galaxer. Vårt eget är Sagittarius A*: cirka 4,3 miljoner solmassor, cirka 27 000 ljusår bort (8,3 kiloparsek). Hur de blev så stora är inte klarlagt. De slukar gas och smälter samman med varandra, men om de började som resterna av de första stjärnorna eller som väldiga gasmoln som kollapsade direkt är en öppen fråga."],
      ["h", "Medeltunga svarta hål"],
      ["p", "Mellan cirka hundra och hundratusen solmassor borde det finnas en felande länk (intermediate-mass black holes), men få kandidater är bekräftade. Den tydligaste kom ur gravitationsvågssignalen GW190521: två hål på cirka 85 och 66 solmassor smälte samman till ett på cirka 142."],
      ["h", "Primordiala svarta hål"],
      ["p", "En hypotes: svarta hål som bildades ur mycket täta områden under den första sekunden efter big bang, inte ur stjärnor. De skulle kunna ha nästan vilken massa som helst, även långt under en stjärnas. Inget har hittats, och observationer begränsar hur många det kan finnas."],
    ],
    how: [
      "Stellära svarta hål vägs med hjälp av en följeslagarstjärnas bana eller gravitationsvågorna från en sammansmältning, supermassiva med hjälp av rörelsen hos stjärnor och gas runt dem. Siffran 100 miljoner i Vintergatan är en uppskattning utifrån hur många tunga stjärnor som har levt och dött, ingen räkning.",
    ],
    status: {
      known: "Stellära och supermassiva svarta hål finns i stort antal.",
      inferred: "Hur de supermassiva växte, och hur vanliga medeltunga svarta hål är.",
      unknown: "Om primordiala svarta hål finns över huvud taget, och exakt hur tung en neutronstjärna kan vara.",
    },
    quiz: [
      { q: "Hur bildas ett stellärt svart hål vanligen?", a: ["När vilken stjärna som helst, till exempel solen, brinner ut", "När kärnan i en mycket tung stjärna kollapsar", "När två planeter krockar"], correct: 1, why: "Bara stjärnor som föds med runt 20 solmassor eller mer lämnar ett svart hål efter sig. Solen slutar som vit dvärg." },
      { q: "Vilken sorts svart hål är fortfarande bara en hypotes?", a: ["Supermassiva", "Stellära", "Primordiala"], correct: 2, why: "Primordiala svarta hål är möjliga enligt teorin, men inget har hittats." },
      { q: "Varför är den övre massgränsen för neutronstjärnor osäker?", a: ["Ingen har försökt räkna ut den", "Den beror på hur materia beter sig vid tätheter som inget laboratorium kan nå", "Neutronstjärnor har aldrig observerats"], correct: 1, why: "Gränsen beror på egenskaperna hos extremt tät materia, och de är inte tillräckligt väl kända." },
    ],
  },
  time: {
    nav: "Tid och ljus",
    title: "Tid och ljus nära ett svart hål",
    lead: "Nära ett svart hål går tiden långsammare, och ljus förlorar energi på väg ut. Båda effekterna är uppmätta, i svagare form, även nära jorden och solen.",
    blocks: [
      ["p", "Tänk dig en klocka som hålls stilla på avståndet r från ett icke-roterande hål; det skulle krävas en väldig raketmotor för att sväva där. Jämfört med en klocka långt bort går den långsammare med faktorn"],
      ["f", "dτ/dt = √(1 − r_s / r)"],
      ["p", "Vid 2 r_s är faktorn cirka 0,71: medan en timme går långt bort visar den svävande klockan cirka 42 minuter. Det kallas gravitationell tidsdilatation (time dilation). Ju närmare horisonten, desto närmare noll kommer faktorn. Ljus som skickas utåt därifrån kommer fram med vågorna utsträckta med inversen av samma faktor: det är rödförskjutet (gravitational redshift)."],
      ["fig", "time"],
      ["h", "Två synvinklar, båda riktiga"],
      ["p", "En avlägsen observatör som ser något falla in ser det aldrig passera horisonten. Ljuset från det kommer fram allt senare och allt rödare, tills föremålet bleknar bort, till synes fastfruset strax utanför. Det fallande föremålet märker ingenting sådant. Enligt sin egen klocka passerar det horisonten efter en ändlig, ganska kort tid och fortsätter inåt. Det finns ingen motsägelse: de två jämför klockor som aldrig kan föras samman igen."],
      ["h", "Böjt ljus"],
      ["p", "Massa böjer ljusets väg. Effekten mättes första gången vid solförmörkelsen 1919: stjärnljus som passerar solens kant böjs av med 1,75 bågsekunder, som den allmänna relativitetsteorin förutsäger. Nära ett svart hål är böjningen så stark att ljus kan gå runt hålet, och bortre sidan av en ackretionsskiva syns upplyft ovanför och nedanför den mörka skuggan."],
      ["fig", "lensing"],
    ],
    how: [
      "Gravitationell tidsdilatation är inget exotiskt: atomklockor på olika höjd på jorden går mätbart olika fort. Nära ett svart hål var ljuset från stjärnan S2 rödförskjutet som förutsagt när stjärnan passerade närmast Sagittarius A* i maj 2018, cirka 120 AU från det och med cirka 7 650 km/s.",
    ],
    status: {
      known: "Tidsdilatation, rödförskjutning och ljusets böjning, uppmätta i svag och måttligt stark gravitation.",
      inferred: "Hur det ser ut strax utanför en horisont. Det beräknas ur teorin och stämmer med teleskopbilderna hittills.",
      unknown: "Ingenting kan observeras inifrån en horisont, så den fallande observatörens berättelse kan inte kontrolleras utifrån.",
    },
    quiz: [
      { q: "En klocka svävar vid 2 r_s. Jämfört med en klocka långt bort går den …", a: ["fortare", "med cirka 71 procent av takten", "inte alls"], correct: 1, why: "Faktorn är √(1 − 1/2) ≈ 0,707." },
      { q: "Vad ser en avlägsen observatör när något faller mot horisonten?", a: ["Det passerar snabbt och försvinner i en blixt", "Det tycks sakta in, bli rödare och blekna utan att riktigt passera", "Det studsar tillbaka"], correct: 1, why: "Ljuset från det kommer fram allt senare och alltmer rödförskjutet. Den som faller passerar själv på ändlig tid." },
      { q: "Teckningen av ljusböjningen på den här sidan är …", a: ["ett fotografi", "en schematisk teckning, ingen strålspårad beräkning", "en bild från Event Horizon Telescope"], correct: 1, why: "Den visar idén. De verkliga bilderna beskrivs i del 7 och är länkade från källorna." },
    ],
  },
  falling: {
    nav: "Att falla in",
    title: "Att falla in",
    lead: "Det som skulle döda dig nära ett svart hål är inte gravitationen i sig, utan skillnaden i gravitation mellan huvudet och fötterna.",
    blocks: [
      ["p", "I fritt fall känner du ingen tyngd. Men den del av dig som är närmast hålet dras hårdare än den som är längre bort, så du sträcks ut i fallets riktning och pressas ihop från sidorna. Det är en tidvattenkraft (tidal force). För en kropp med längden h på avståndet r är skillnaden i acceleration ungefär"],
      ["f", "Δa ≈ 2GM · h / r³"],
      ["p", "Utsträckningen har ett berömt namn: spagettifiering (spaghettification). På grund av r³ är den mycket starkare vid horisonten av ett litet hål än av ett stort: vid horisonten sjunker den som massan i kvadrat."],
      ["fig", "tidal"],
      ["p", "Nära ett stellärt hål är sträckningen över en 2 m lång kropp lika stor som jordens tyngdkraft redan tusentals kilometer ut, långt före horisonten: ingenting som består av atomer överlever närmandet. Vid horisonten av ett supermassivt hål som Sagittarius A* är sträckningen ungefär en tiotusendel av jordens tyngdkraft. Du skulle passera utan att känna något, men det finns ingen väg tillbaka."],
      ["h", "Innanför"],
      ["p", "Innanför horisonten säger den allmänna relativitetsteorin att allt rör sig mot centrum vad det än gör: singulariteten ligger i framtiden, som nästa tisdag, inte på en plats som man kan styra undan från. Även det längsta möjliga fallet från horisonten är kort: cirka 15 mikrosekunder per solmassa, vilket blir ungefär en minut för Sagittarius A*. Tidvattenkrafterna växer utan gräns på vägen. Om den bilden håller hela vägen in är inte känt."],
    ],
    how: [
      "Tidvattenkrafter är vanlig fysik: månens ger tidvatten på jorden. De syns också i arbete nära svarta hål. När en stjärna kommer för nära ett supermassivt hål slits den sönder, och teleskop fångar uppflammandet. Det inre är en annan sak: där finns bara teori, eftersom ingen signal kan komma ut och berätta.",
    ],
    status: {
      known: "Tidvattensträckningen utanför horisonten, och att den är svag vid horisonten av ett mycket massivt hål.",
      inferred: "Att stjärnor slits sönder så som beräknat: de observerade uppflammandena stämmer med modellerna.",
      unknown: "Allt om det inre, också om en singularitet verkligen bildas.",
    },
    quiz: [
      { q: "Var är tidvattensträckningen vid horisonten störst?", a: ["Vid ett stellärt svart hål", "Vid ett supermassivt svart hål", "Den är lika för alla"], correct: 0, why: "Vid horisonten sjunker sträckningen som massan i kvadrat, så det är de små hålen som är våldsamma." },
      { q: "Vad orsakar spagettifiering?", a: ["Hettan från ackretionsskivan", "Skillnaden i gravitation mellan en kropps närmaste och bortersta ände", "Fallets hastighet"], correct: 1, why: "Det är en tidvatteneffekt: den närmaste änden dras hårdare än den bortersta." },
      { q: "Vad säger observationerna om det inre av ett svart hål?", a: ["Dess temperatur", "Ingenting: ingen signal kan komma ut", "Att det innehåller ett maskhål"], correct: 1, why: "Allt som sägs om det inre kommer från teori." },
    ],
  },
  evidence: {
    nav: "Bevisen",
    title: "Hur vi hittar dem: bevisen",
    lead: "Svarta hål kan inte ses direkt, så beläggen för dem vilar på flera oberoende slags observationer som alla pekar åt samma håll.",
    blocks: [
      ["evidence"],
      ["h", "Väg en osynlig massa själv"],
      ["p", "Keplers tredje lag knyter en banas storlek och omloppstid till massan i dess centrum. I astronomernas enheter är den slående enkel: massan i solmassor är a³/T², med storleken a i astronomiska enheter och omloppstiden T i år. Banans form, excentriciteten, spelar ingen roll."],
      ["f", "M = 4π² a³ / (G T²)"],
      ["fig", "orbit"],
    ],
    evidence: {
      xray: {
        title: "Röntgendubbelstjärnor",
        predicted: "Gas som dras från en följeslagarstjärna mot ett svart hål bör bilda en skiva som är het nog att lysa i röntgenljus, och stjärnans bana bör avslöja en osynlig partner som är för tung för att vara en neutronstjärna.",
        measured: "Cygnus X-1 hittades av en raketburen detektor 1964 och knöts 1971–72 till en blå superjätte. Stjärnan svänger runt en osynlig följeslagare på cirka 21 solmassor, långt mer än någon neutronstjärna, cirka 7 200 ljusår från oss.",
      },
      stars: {
        title: "Stjärnor runt Sagittarius A*",
        predicted: "Om Vintergatan har ett centralt svart hål bör stjärnor nära det följa Keplerbanor runt en enda mörk punkt.",
        measured: "Två forskarlag har följt stjärnor i Vintergatans centrum sedan 1990-talet. Stjärnan S2 går ett varv på 16 år och kommer så nära som cirka 120 AU. Banorna kräver cirka 4,3 miljoner solmassor inom ett område som är mindre än solsystemet. Reinhard Genzel och Andrea Ghez delade halva Nobelpriset i fysik 2020 för detta; Roger Penrose fick den andra halvan för att ha visat att svarta hål är en robust förutsägelse av den allmänna relativitetsteorin.",
      },
      waves: {
        title: "Gravitationsvågor",
        predicted: "Två svarta hål som går i spiral mot varandra bör sända ut krusningar i rumtiden (gravitational waves) med ett stigande ”kvitter” som slutar när det nya, enda hålet kommer till ro.",
        measured: "Den 14 september 2015 registrerade de två LIGO-detektorerna just en sådan signal, GW150914: hål på cirka 36 och 29 solmassor smälte samman till ett på cirka 62, omkring 1,3 miljarder ljusår bort. Energi motsvarande cirka 3 solmassor gick ut som gravitationsvågor. Upptäckten tillkännagavs den 11 februari 2016, och Rainer Weiss, Barry Barish och Kip Thorne fick Nobelpriset i fysik 2017. År 2025 innehöll katalogen mer än 200 kandidatsignaler.",
      },
      images: {
        title: "Skuggan",
        predicted: "Het gas runt ett svart hål bör synas som en ljus ring runt en mörk ”skugga” som är cirka 2,6 gånger så bred som horisonten och formas av fotonsfären.",
        measured: "Event Horizon Telescope, ett nätverk av radioteleskop över hela jorden, publicerade den första bilden av M87* i april 2019 och av Sagittarius A* i maj 2022. Båda visar en ring av den förutsagda storleken. Bilderna återges inte här: följ källorna för att se dem.",
      },
      quasars: {
        title: "Kvasarer och jetstrålar",
        predicted: "Materia som faller mot ett supermassivt svart hål kan frigöra mycket mer energi per kilogram än kärnfusion: nog för att överglänsa en hel galax från ett område som inte är större än solsystemet.",
        measured: "År 1963 fann Maarten Schmidt att den stjärnlika radiokällan 3C 273 har rödförskjutningen 0,158. Den ligger långt utanför Vintergatan och måste därför vara enormt ljusstark. Mycket många sådana kvasarer är kända i dag, och många galaxer, bland dem M87, skjuter ut jetstrålar.",
      },
    },
    how: [
      "Vart och ett av beläggen skulle kunna ifrågasättas för sig; tillsammans är de svåra att förklara på något annat sätt. Olika metoder ger samma massa för Sagittarius A*, och gravitationsvågssignalerna stämmer med de former som beräknas ur den allmänna relativitetsteorin.",
    ],
    status: {
      known: "Mörka, kompakta massor med de egenskaper som beskrivs här finns.",
      inferred: "Att de har horisonter och inte någon exotisk yta. Observationerna talar alltmer emot alternativen.",
      unknown: "Om den allmänna relativitetsteorin stämmer exakt i den starkaste gravitationen. Testerna fortsätter.",
    },
    quiz: [
      { q: "Vad registrerade LIGO den 14 september 2015?", a: ["En röntgenblixt", "Gravitationsvågor från två svarta hål som smälte samman", "En bild av ett svart hål"], correct: 1, why: "Signalen GW150914 kom från två svarta hål på cirka 36 och 29 solmassor som smälte samman." },
      { q: "Vad behöver du veta om en bana för att få fram massan i dess centrum med Keplers tredje lag?", a: ["Omloppstiden och storleken", "Färgen på stjärnan i banan", "Bara excentriciteten"], correct: 0, why: "Massan följer av a³/T². Banans form ingår inte." },
      { q: "Vilket svart hål visade Event Horizon Telescope först, 2019?", a: ["Sagittarius A*", "Cygnus X-1", "M87*"], correct: 2, why: "M87* i april 2019; Sagittarius A* följde i maj 2022." },
    ],
  },
  hawking: {
    nav: "Finns de för alltid?",
    title: "Finns svarta hål för alltid?",
    lead: "Enligt en beräkning av Stephen Hawking från 1974 är svarta hål inte helt svarta: kvanteffekter får dem att glöda ytterst svagt och, med ofattbart lång tid på sig, avdunsta. Detta har aldrig observerats.",
    blocks: [
      ["f", "T = ħc³ / (8π G M k_B)"],
      ["p", "Temperaturen är omvänt proportionell mot massan: ju större hål, desto kallare. Ett hål med en solmassa har en temperatur på cirka 6 · 10⁻⁸ K, sextio miljarddels grad över absoluta nollpunkten. Det är mycket kallare än den kosmiska bakgrundsstrålningen (cosmic microwave background), det sken på 2,7 K som fyller hela rymden. Alla svarta hål vi känner till tar därför upp mer energi från bakgrunden än de strålar ut: i dag växer de, de krymper inte."],
      ["p", "Om ett hål kunde lämnas helt i fred är standarduppskattningen av dess livslängd"],
      ["f", "t ≈ 5120π G²M³ / (ħc⁴)"],
      ["p", "vilket ger cirka 2 · 10⁶⁷ år för en solmassa. Universum är 13,8 miljarder år gammalt, cirka 1,4 · 10¹⁰ år. På grund av M³ lever tyngre hål ännu mycket längre."],
      ["note", "Uppskattningen förutsätter ett icke-roterande, oladdat hål som lyser som en perfekt svartkropp med horisontens yta, enbart i ljus, och att ingenting faller in. Noggrannare beräkningar, som tar med andra partiklar och hur hålets egen gravitation filtrerar strålningen, ändrar siffrorna något men inte bilden."],
      ["fig", "hawking"],
      ["h", "Informationsparadoxen"],
      ["p", "Hawkingstrålningen verkar bara bero på hålets massa, rotation och laddning, inte på vad som föll in. Om ett hål avdunstar helt tycks informationen om vad det bildades av gå förlorad, och det tillåter inte kvantfysiken. Om och hur informationen kommer ut är ett öppet problem. De flesta fysiker tror i dag att den gör det, men det finns inget svar som alla är överens om och som har prövats."],
    ],
    how: [
      "Vi vet det inte genom observation. Förutsägelsen kommer av att kvantteori kombineras med den allmänna relativitetsteorin, och flera oberoende härledningar ger samma resultat, vilket är skälet till att den är allmänt betrodd. Laboratorieanaloger, till exempel ljudvågor i mycket kalla gaser, visar en liknande effekt, men de är inga svarta hål. En direkt upptäckt skulle kräva ett mycket litet och hett svart hål, till exempel ett primordialt i sitt slutskede, och något sådant har inte setts.",
    ],
    status: {
      known: "Ingenting genom direkt observation.",
      inferred: "Att svarta hål strålar så som Hawking beräknade: en stadig teoretisk förutsägelse.",
      unknown: "Vad som händer i slutet av avdunstningen, och vad som blir av informationen.",
    },
    quiz: [
      { q: "Har Hawkingstrålning från ett svart hål observerats?", a: ["Ja, 1974", "Ja, av Event Horizon Telescope", "Nej"], correct: 2, why: "Den förutsades 1974. För alla kända svarta hål är den alldeles för svag för att upptäckas." },
      { q: "Vilket svart hål är varmast?", a: ["Det lättare", "Det tyngre", "Alla har samma temperatur"], correct: 0, why: "Temperaturen är omvänt proportionell mot massan." },
      { q: "Varför krymper inte de kända svarta hålen i dag?", a: ["De tar upp mer från den kosmiska bakgrundsstrålningen än de avger", "Hawkingstrålning är omöjlig", "Jetstrålarna skyddar dem"], correct: 0, why: "De är kallare än bakgrunden på 2,7 K, så nettoflödet av energi går inåt." },
    ],
  },
  myths: {
    nav: "Missuppfattningar",
    title: "Vanliga missuppfattningar",
    lead: "Sex saker som ofta sägs om svarta hål, och vad fysiken säger. Öppna ett påstående för att läsa svaret.",
    blocks: [["myths"]],
    myths: {
      suck: { claim: "”Svarta hål suger in allt.”", verdict: "Nej.", text: "På avstånd drar ett svart hål inte hårdare än något annat objekt med samma massa, och saker kan kretsa runt det i miljarder år, som stjärnorna runt Sagittarius A* gör. Materia faller bara in om den förlorar sin banenergi, till exempel genom friktion i en ackretionsskiva." },
      lhc: { claim: "”Partikelacceleratorn LHC skulle kunna skapa ett svart hål som äter upp jorden.”", verdict: "Nej.", text: "I etablerad fysik är acceleratorns energi alldeles för låg för att skapa något svart hål. Även i spekulativa teorier där det vore möjligt skulle hålet vara mikroskopiskt och genast avdunsta genom Hawkingstrålning. Och naturen har redan gjort experimentet: kosmisk strålning med högre energier har träffat jorden, solen och täta stjärnor i miljarder år, och de finns kvar. En säkerhetsgranskning som publicerades 2008 kom fram till att det inte finns någon fara." },
      future: { claim: "”När man faller in ser man hela universums framtid.”", verdict: "Nej.", text: "Den som svävar strax utanför horisonten skulle se omvärlden uppsnabbad. Men den som faller fritt rusar bort från ljuset som följer efter in, och når centrum på en kort, ändlig tid. Bara ett begränsat stycke av omvärldens historia hinner ikapp före dess." },
      hole: { claim: "”Ett svart hål är ett hål.”", verdict: "Missvisande.", text: "Det är ingen öppning eller tunnel i rymden. Det är ett område med en klotformad gräns, horisonten, och väldigt mycket massa. Utifrån skulle det se ut som ett mörkt klot, inte som en tratt: de välbekanta trattbilderna är ett sätt att åskådliggöra krökt rum, inte vad man skulle se." },
      nothing: { claim: "”Ingenting kan någonsin komma ut från området nära ett svart hål.”", verdict: "Fel.", text: "Bara det som är innanför horisonten är fångat. Strax utanför lyser ackretionsskivor starkare än hela galaxer, och jetstrålar för bort materia med nära ljusets hastighet. Det är så svarta hål över huvud taget hittas." },
      wormholes: { claim: "”Vita hål och maskhål har observerats.”", verdict: "Nej.", text: "De är matematiska lösningar av Einsteins ekvationer: ett vitt hål är ett svart hål som körs baklänges i tiden, ett maskhål en tunnel mellan två områden. Inget av dem har observerats, och i den enklaste lösningen snörs tunneln av för fort för att något ska hinna passera. Ingenting tyder på att verkliga svarta hål, bildade genom kollaps, innehåller något av dem." },
    },
    how: [
      "Svaren följer av samma fysik som resten av sidan: långt bort är gravitationen vanlig, horisonten är en enkelriktad gräns och allt vi observerar kommer utifrån den.",
    ],
    status: {
      known: "Att saker kan kretsa säkert runt svarta hål, och att ljus och jetstrålar kommer utifrån horisonten.",
      inferred: "Att acceleratorn inte innebär någon risk: ett argument från teori och från att stjärnor och planeter har överlevt den kosmiska strålningen.",
      unknown: "Om vita hål eller maskhål över huvud taget kan finnas i naturen.",
    },
    quiz: [
      { q: "Varför kan stjärnor kretsa runt ett supermassivt svart hål i miljarder år?", a: ["För att dess gravitation en bit från horisonten verkar som vilken massas som helst", "För att det svarta hålet är avstängt", "Det kan de inte"], correct: 0, why: "En bana runt ett svart hål är lika stabil som en runt en stjärna, så länge den håller sig väl utanför några få r_s." },
      { q: "Har vita hål eller maskhål observerats?", a: ["Ja, båda", "Bara maskhål", "Nej: de är enbart matematiska lösningar"], correct: 2, why: "De löser ekvationerna, men ingenting sådant har setts." },
    ],
  },
  history: {
    nav: "Personer och milstolpar",
    title: "Personer och milstolpar",
    lead: "Idén är äldre än Einstein, men det tog två århundraden, en ny teori och nya slags teleskop att göra den till observerat faktum.",
    blocks: [
      ["milestones"],
      ["seealso", { link: "Black Hole vs Solar System", text: "är en simulering på den här webbplatsen av vad ett svart hål skulle göra med solsystemet (på engelska)." }],
    ],
    milestones: {
      michell: "John Michell föreslår ”mörka stjärnor” vars gravitation hindrar ljuset från att komma undan, i en uppsats som läses upp för Royal Society.",
      schwarzschild: "Karl Schwarzschild finner den första exakta lösningen av Einsteins nya ekvationer. Den innehåller radien som nu bär hans namn, men dess innebörd förstås inte på flera årtionden.",
      chandrasekhar: "Subrahmanyan Chandrasekhar visar att vita dvärgstjärnor har en största möjliga massa, cirka 1,4 solmassor med dagens siffror: en tyngre död stjärna måste kollapsa vidare.",
      oppenheimer: "Robert Oppenheimer och George Volkoff finner att även neutronstjärnor har en största massa. Oppenheimer och Hartland Snyder räknar sedan ut hur en tung stjärna kollapsar utan gräns: den första moderna beskrivningen av hur ett svart hål bildas.",
      kerr: "Roy Kerr löser Einsteins ekvationer för ett roterande svart hål. Samma år identifierar Maarten Schmidt den första kvasaren, 3C 273.",
      cygnus: "En raketflygning 1964 upptäcker röntgenkällan Cygnus X-1. Åren 1971–72 knyts den till en stjärna som kretsar runt en osynlig, tung följeslagare: det första allmänt accepterade svarta hålet.",
      penrose: "Roger Penrose bevisar att en singularitet inte går att undvika i den allmänna relativitetsteorin när en kollaps väl har gått tillräckligt långt. Svarta hål är ingen tillfällighet som kräver perfekt symmetri.",
      wheeler: "John Wheeler tar upp namnet ”svart hål” (black hole) i en föreläsning och får det att fastna. Termen hade förekommit i tryck redan 1964.",
      hawking: "Stephen Hawking visar att kvanteffekter får svarta hål att stråla.",
      sstars: "Forskarlag ledda av Reinhard Genzel och Andrea Ghez börjar följa stjärnor runt Vintergatans centrum. Under de följande årtiondena visar banorna att där finns ett kompakt objekt på cirka fyra miljoner solmassor; de två delar halva Nobelpriset i fysik 2020.",
      ligo: "LIGO registrerar gravitationsvågor från två svarta hål som smälter samman, den 14 september.",
      eht: "Event Horizon Telescope publicerar de första bilderna av omgivningen kring ett svart hål: M87* 2019 och Sagittarius A* 2022.",
    },
    how: [
      "Årtalen och namnen kommer från originalartiklarna och från Nobelprisets sammanfattningar, som finns bland källorna.",
    ],
    status: {
      known: "Vad som publicerades, och när.",
      inferred: "Vem som ska ha äran för en idé är ofta mindre entydigt än en lista antyder: flera av stegen togs av mer än en person.",
      unknown: "Vilken av dagens öppna frågor som blir nästa milstolpe.",
    },
    quiz: [
      { q: "Vem föreslog 1783 stjärnor vars gravitation skulle hålla kvar ljuset?", a: ["Albert Einstein", "John Michell", "Stephen Hawking"], correct: 1, why: "John Michell, i en uppsats som lästes upp för Royal Society 1783." },
      { q: "Vad bidrog Roy Kerr med 1963?", a: ["Lösningen för ett roterande svart hål", "Den första bilden av ett svart hål", "Upptäckten av gravitationsvågor"], correct: 0, why: "Kerrlösningen beskriver alla roterande, oladdade svarta hål." },
      { q: "Vilket var det första allmänt accepterade svarta hålet?", a: ["M87*", "Cygnus X-1", "TON 618"], correct: 1, why: "Cygnus X-1, en röntgenkälla som hittades 1964 och 1971–72 knöts till en stjärna med en osynlig, tung följeslagare." },
    ],
  },
};
