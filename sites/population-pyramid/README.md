# Befolkningspyramiden

Sveriges befolkning efter ålder och kön år för år.

- **Hela landet** (`pop.js`, 245 kB, byggd med `scripts/sverige/build_sverige.py`):
  - SCB:s folkmängd efter ålder och kön den 31 december 1860–2024 (`BefolkningR1860N`) och 2025 (`BefolkningR1860NCKM`).
  - Befolkningsframskrivningen 2026–2070 (`BefolkprognRevNb`, inrikes och utrikes födda tillsammans). Den ritas med ljusare färger, och året får en stjärna.
  - Åldrarna är 0–99 samt 100+.
- **Län och kommuner:**
  - Väljs i en lista med alla 21 län och 290 kommuner.
  - Data hämtas direkt från SCB:s API (`BefolkningNy`, 1968–2024) med en enkel POST som inte kräver förfrågan i förväg. Sidans CSP tillåter bara `api.scb.se` utöver sajten.
- **Visning:**
  - En pyramid med män till vänster och kvinnor till höger, en stapel per ettårsklass.
  - Värden visas när man håller muspekaren över pyramiden. Uppspelning går år för år.
  - Ett annat år kan visas som en linje för jämförelse, och pyramiden kan visa andelar i procent.
- **Nyckeltal:** folkmängd, medianålder (interpolerad), andel 0–19, 20–64 och 65+, försörjningskvot och antal som är 100 år eller äldre.

Kontroller:
- Folkmängden 2024 är 10 587 710, samma som summan av kommunerna i SQL-lekplatsens data.
- 2025 är 10 605 532 och framskrivningen för 2070 är 11 800 473.
- Antalet 100-åringar har ökat från 43 år 1950 till 2 990 år 2025.
- Gotland hade 60 971 invånare 2024, hämtat direkt från SCB.
