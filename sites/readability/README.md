# Läsbarhetskollen

Räknar ut hur lättläst en svensk eller engelsk text är och visar vad som gör den svår. Texten analyseras bara i webbläsaren.

- **LIX** = ord per mening + andelen långa ord (fler än sex bokstäver) i procent.
  - Meningar slutar med `.`, `!`, `?`, `:` eller `…` följt av mellanrum, med tom rad, eller med radbrytning före en dialograd.
  - Vanliga förkortningar som ”t.ex.”, ”bl.a.” och ”e.g.” räknas inte som meningsslut.
  - Skalan är den vanliga svenska indelningen från mycket lätt (under 30) till mycket svår (över 60).
- **OVIX** = log(ord) / log(2 − log(olika ord) / log(ord)). För texter under 100 ord står det att texten är för kort.
- **Flesch Reading Ease** (bara för engelska) räknar stavelser med en enkel regel för vokalgrupper och stumt e, så värdet är ungefärligt.
- **Språket** gissas från vanliga småord och å, ä och ö, men går att välja själv.
- **Markeringar:**
  - meningar över 25 och över 35 ord
  - ord över sex bokstäver
  - ord och fraser med enklare alternativ (cirka 35 på svenska och 30 på engelska, till exempel ”erhålla” blir ”få” och ”in order to” blir ”to”)
- **Tips:**
  - korta meningarna om snittet är över 20 ord
  - antal långa meningar
  - för många långa ord
  - möjliga substantiveringar (”-ning”, ”-andet”, ”-else”, eller ”-tion” och ”-ment” på engelska)
  - enklare ord
  - en påminnelse om att skriva aktivt och tilltala läsaren
- **Exempel:** en påhittad myndighetstext, samma innehåll på klarspråk och en kort barnbokstext, på svenska eller engelska efter sidans språk.

LIX-värdena för exemplen är kontrollerade mot en separat uträkning i Python: 75, 28 och 15.
