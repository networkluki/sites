# Datautforskaren

Släpp in en CSV-fil och få statistik, fördelningar, diagram och en tabell. Filen lämnar aldrig webbläsaren, och sidans CSP tillåter bara anrop till sajten själv.

- **Inläsning:**
  - fil, dra och släpp, eller inklistrad text, upp till 60 MB
  - UTF-8 med eller utan BOM. Ger UTF-8 fler än tre ersättningstecken läses filen i stället som Windows-1252, vilket är vanligt från äldre Excel.
- **Tolkning** (`parse.js`, en Web Worker):
  - CSV enligt RFC 4180, alltså citattecken, dubblerade citattecken och radbrytningar i fält.
  - Avgränsaren (`,` `;` tabb `|`) gissas från de första raderna.
  - Decimalkomma känns igen när avgränsaren inte är komma, och tusentalsavgränsare med mellanslag eller punkt tolkas.
  - En rubrikrad som bara består av tal behandlas som data, och kolumnerna numreras.
- **Typer:** tal, datum (`ÅÅÅÅ-MM-DD` med valfri tid eller `ÅÅÅÅ-MM`), sant/falskt och text. En kolumn får en typ när minst 90 % av de ifyllda värdena passar.
- **Statistik per kolumn:**
  - antal, saknade och ogiltiga värden
  - för tal: min, max, medel, median, standardavvikelse och ett histogram med 24 staplar
  - för datum: period
  - för text: antal olika värden och de vanligaste
- **Diagram:**
  - punktdiagram med Pearsons r och regressionslinje
  - linjediagram, där upprepade X ersätts av medelvärdet
  - stapeldiagram med antal, summa eller medel per grupp (de 25 största)
  - histogram
  - Typ och axlar föreslås automatiskt, värden visas när man håller muspekaren över diagrammet, och en textbeskrivning finns för skärmläsare.
- **Tabell:** de 200 första raderna, sortering per kolumn (med `aria-sort`) och fritextfilter.

**Exempelfiler** (byggs med `scripts/data-explorer/build_samples.py`):
- `kommuner.csv`: SCB och Valmyndigheten, 290 kommuner. Sparad med semikolon och decimalkomma, som från svenska Excel.
- `stockholm-temperatur.csv`: SMHI:s dygnsmedeltemperatur vid Stockholm-Observatoriekullen (station 98210) 2014–2023, 3 652 dygn.

Testat:
- Båda exemplen tolkas rätt.
- Text med tabb, citattecken och tomma fält läses in.
- En Windows-1252-fil med å, ä och ö och decimalkomma tolkas rätt.
- Korrelationen mellan invånare per km² och SD:s resultat 2026 blir −0,41.
