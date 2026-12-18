# Kommunjämföraren

En karta över Sveriges 290 kommuner, färgad efter det mått du väljer. Klicka på två kommuner (eller sök) för att jämföra dem sida vid sida med riket.

## Mått

| Mått | SCB-tabell | Period |
|---|---|---|
| Folkmängd | BE0101A/BefolkManadCKM | senaste månaden |
| Befolkningsförändring på 10 år | BE0101C/BefArealTathetKon | till exempel 2015–2025 |
| Invånare per km² och landareal | BE0101C/BefArealTathetKon | senaste året |
| Medelålder | BE0101B/BefolkningMedelAlder | senaste året |
| Andel 0–17 år och 65+ | BE0101A/FolkmangdDecCKM | senaste året |
| Medianinkomst 20–64 år | HE0110A/SamForvInk1 | senaste året |
| Eftergymnasial utbildning 16–74 år | UF0506B/Utbildning | senaste året |
| Kommunalskatt (kommun + region) | OE0101/Kommunalskatter2000 | senaste året |

Kommunernas plats räknas från 1 = högst värde. Färgerna delar in kommunerna i sju lika stora grupper. Befolkningsförändringen visas i stället med fasta gränser runt noll, med rött för minskning och blått för ökning. Mörkt och ljust läge har var sin färgskala.

## Teknik

- **SCB:s API v1** anropas med POST och `Content-Type: text/plain`. Då behövs ingen CORS-förfrågan i förväg (preflight). SCB:s svar på en sådan förfrågan tillåter nämligen inte rubriken `content-type`.
- **Format:** svaren hämtas som `json-stat2`, som är kompakt. Totalt behövs 7 anrop och cirka 170 kB.
- **Cache:** resultatet sparas i `localStorage` i 12 timmar.
- **Karta:** `map.js` byggs från SCB:s [digitala gränser](https://www.scb.se/hitta-statistik/regional-statistik-och-kartor/regionala-indelningar/digitala-granser/) (licens CC0, Sweref99 TM). Koordinaterna skalas till 1 enhet = 400 m och lagras som relativa SVG-sökvägar. Filen är 56 kB, eller 23 kB packad med gzip. Länsgränserna är framtagna med mapshaper (`-innerlines`).
- **Zoom:** kartan går att zooma med mushjulet, nypa på pekskärm, dra för att flytta och snabbzooma till Stockholm, Västra Götaland och Skåne.
- **Säkerhet:** sidan har en Content-Security-Policy som bara tillåter anrop till `api.scb.se`.

Källa: Statistiska centralbyrån (SCB).
