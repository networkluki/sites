# Riksdagskollen

Hur röstar partierna i riksdagen? Sidan räknar ihop riksdagens öppna voteringsdata direkt i webbläsaren.

## Vad finns på sidan

- **Partiernas röster:** hur stor andel av partiets röster som var ja, nej, avstår eller frånvarande. Här syns också hur ofta partiets linje var densamma som utfallet ("vinnande sida").
- **Vilka partier röstar lika:** en tabell med andelen omröstningar där två partiers linjer var desamma. Välj ett parti för att se vilka det oftast och minst ofta håller med. Det går att räkna bort omröstningar där något av partierna avstod.
- **Senaste besluten:** betänkanden som har röstats om, nyast först, och en sökruta. Öppna ett beslut för att se riksdagens sammanfattning, resultatet för varje förslagspunkt och hur varje parti röstade.
- **Ledamöternas närvaro:** andel omröstningar där ledamoten röstade. Listan går att söka i, filtrera på parti och sortera. Sidan förklarar att frånvaro ofta har naturliga skäl, till exempel kvittning, sjukdom, föräldraledighet eller uppdrag.

Under ett nytt riksmöte, när det finns färre än 100 omröstningar, visas föregående riksmöte och sidan säger det. Du kan alltid byta riksmöte själv.

## Data

[Riksdagens öppna data](https://data.riksdagen.se/) (CORS är öppet):

- `voteringlista/?rm=…&gruppering=parti|namn|votering_id|bet`: summor per parti, ledamot, omröstning och betänkande.
- `voteringlista/?…&parti=X&gruppering=votering_id`: varje partis röster per omröstning. Partiets linje är det som flest av partiets närvarande ledamöter röstade.
- `dokumentlista/?doktyp=bet&utformat=csv`: titlar och datum för betänkandena. Det är en liten CSV-fil (cirka 60 kB), medan JSON-varianten är flera MB.
- `dokumentlista/?bet=…&utformat=json`: riksdagens sammanfattning, som hämtas först när du öppnar ett beslut. HTML-koden i den läses bara som text.

Sidan har en Content-Security-Policy som bara tillåter anrop till `data.riksdagen.se`.
