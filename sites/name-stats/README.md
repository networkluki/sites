# Hur många heter som du?

Namnstatistik från SCB:s öppna API (v1, POST med `text/plain` och `json-stat2`).

- **Tilltalsnamn:** antal bärare per år 1999–2020 för kvinnor och män (tabell BE0001TNamn10, namn med minst 10 bärare) och medelålder (BE0001T08AR).
- **Nyfödda:** antal flickor och pojkar som fick namnet som tilltalsnamn 1998–2022 (BE0001Nyfodda).
- **Efternamn:** antal bärare 2020 (BE0001ENamn10).
- **Uppslag:** koder som inte finns ger HTTP 400 hos SCB. Därför frågar sidan efter kvinnor och män var för sig. Namn normaliseras (`anna-karin` → `Anna-Karin`), och sökningen sparas i adressen (`#f=Anna&s=Andersson`).

SCB uppdaterar inte längre de här tabellerna, och sidan säger det. Kontrollerat: Anna har 97 287 kvinnor (medelålder 47,3 år) och Andersson 223 428 bärare (2020).
