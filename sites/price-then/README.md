# Vad kostade det förr?

Räknar om ett belopp mellan två år med konsumentprisindex från SCB.

- **Data:**
  - SCB:s tabell `KPILevindexM`: konsumentprisindex och levnadskostnadsindex per månad från januari 1914, med juli 1914 = 100.
  - Hämtad med `scripts/sverige/build_sverige.py` till `kpi.js` (8,6 kB). Serien sträcker sig till november 2026.
- **Årsvärden:** medeltalet av de månadsvärden som finns för året. För innevarande år används månaderna hittills, och året visas som till exempel ”2026 (jan–nov)”.
- **Omräkning:** belopp × KPI(år 2) / KPI(år 1), med hur många gånger priserna ändrats och den genomsnittliga årliga förändringen. Belopp kan skrivas med mellanslag och decimalkomma.
- **Diagram:**
  - prisnivån sedan 1914 i logaritmisk skala, med de valda åren markerade
  - inflationen år för år
  - fakta: högsta inflation, största prisfall, antal år med sjunkande priser, snittinflation och de senaste åren
- **Exempel:** en hundralapp 1950, en lön på 15 000 kr 1985, en krona 1914, och 1 000 kr i dag räknat tillbaka till 1980.

**Kontroller:**
- Kvoten mellan 2025 och 1980 blir 4,18. Det stämmer med KPI med 1980 som bas (cirka 418 år 2025).
- Inflationen blir 8,4 % för 2022 och 8,5 % för 2023, som SCB:s officiella årstal.

KPI mäter en genomsnittlig hushållskorg. Sidan påpekar att enskilda varor och lönerna har utvecklats annorlunda.
