# SQL-lekplatsen

Lär dig SQL med en riktig SQLite-databas i webbläsaren och riktiga data om Sverige.

- **Databasen:**
  - [sql.js](https://github.com/sql-js/sql.js) 1.17.0 (MIT), alltså SQLite kompilerad till WebAssembly.
  - Filerna ligger oförändrade i `../_kit/vendor/sqljs/`. Sidans CSP tillåter `'wasm-unsafe-eval'` för att WebAssembly ska få köras.
- **Tabeller** (`data.sql`, byggd med `scripts/sql/build_sql_data.py`):
  - `lan`: 21 län med folkmängd 2024
  - `kommuner`: 290 kommuner med län, folkmängd 2014 och 2024, landareal 2025 och antal giltiga röster 2026
  - `partier`: 9 rader
  - `valresultat`: 2 610 rader med procent per kommun och parti 2026 och 2022
- **Källor:**
  - SCB: BefolkningNy (folkmängd 31 december) och Areal2025 (landareal).
  - Valmyndigheten: slutligt resultat i riksdagsvalet 2026, samma data som [Valet 2026 på kartan](../valet-2026/).
  - Kontroll: kommunernas folkmängd 2024 summeras till 10 587 710, samma som länen, och de giltiga rösterna till 6 767 429, samma som riksresultatet.
- **14 uppgifter:**
  - De går från `SELECT *` via `WHERE`, `ORDER BY`, `COUNT`, `GROUP BY`, `JOIN` och `HAVING` till underfrågor, fönsterfunktioner (`RANK() OVER`) och ett vägt medelvärde som återskapar riksresultatet.
  - Varje uppgift har en ledtråd och en lösning.
- **Rättning:**
  - Svaret jämförs med facitfrågans resultat i samma databas. Antal kolumner, antal rader och värden måste stämma, och i uppgifter där ordningen spelar roll även ordningen.
  - Decimaltal får skilja högst 0,051, så ett oavrundat svar godtas där facit avrundar.
  - Alla 14 facitlösningar godkänns. Vanliga fel (fel ordning, fel antal kolumner, felstavad tabell) ger förklarande besked.
- **Mer:**
  - Ctrl+Enter kör frågan.
  - Klick på ett tabell- eller kolumnnamn lägger in det i frågan.
  - Utkast och framsteg sparas i `localStorage`.
  - Databasen kan ändras fritt och återställas.
