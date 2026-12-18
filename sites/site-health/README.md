# Sajtens hälsopanel

En hälsokoll för hela nqu97.github.io som körs i webbläsaren.

## Vad den visar

- **Översikt:** antal sidor, hur många som svarar, snittid, hur många som har CSP, snittbetyg, senaste ändring och nyaste sidan.
- **Senaste ändringarna:** de 12 senaste commits på main från GitHubs öppna API, med länkar till commit och PR. Panelen sparar bara meddelande, datum och kort id, aldrig namn eller e-postadresser. Svaret sparas i `localStorage` i 10 minuter, eftersom GitHub tillåter 60 anrop i timmen utan inloggning.
- **Alla sidor:** varje sida i `sites/manifest.json` plus startsidan hämtas från samma webbplats, sex åt gången. För varje sida visas HTTP-status, svarstid, storlek och sidbetyg, och med rutan "Kontrollera README" ikryssad även om README finns. Tabellen går att söka i, filtrera på tagg och sortera, och den kan visa bara sidor med anmärkningar.
- **Sidbetyg (0–100):** bygger på det sidan själv bestämmer över:

  | Kontroll | Poäng |
  |---|---|
  | Content-Security-Policy i `<meta>` | 25 |
  | CSP utan `'unsafe-inline'` och `'unsafe-eval'` för skript | 10 |
  | Inga inline-händelser (`onclick=` …) | 15 |
  | Inga inline-skript | 10 |
  | SRI (`integrity`) på externa skript | 10 |
  | Inget okrypterat `http://`-innehåll | 10 |
  | Referrer-policy i `<meta>` | 5 |
  | `target=_blank` har `rel=noopener` | 5 |
  | `lang`, `<title>`, beskrivning och viewport | 10 |

  Betygsgränserna är desamma som i MCP-verktyget `security_headers` (nqu97-mcp): A+ ≥ 95, A ≥ 80, B ≥ 65, C ≥ 50, D ≥ 35, annars F.
- **Värdens säkerhetsrubriker:** HTTP-rubrikerna från GitHub Pages betygsätts med samma funktion, `gradeHeaders`, som MCP-verktyget. De är lika för alla sidor och går inte att ändra på GitHub Pages, och därför räknas de inte in i sidbetygen.

Panelen hittar sin egen repo från adressen (`<namn>.github.io`), så den fungerar även om sajten kopieras till ett annat konto.

Sidan har en Content-Security-Policy som bara tillåter anrop till den egna webbplatsen och `api.github.com`.

## Del 2: tillgänglighet och laddtid (`a11y.js`)

Knappen **Kör tillgänglighetskollen** öppnar varje sida i en osynlig ram på samma webbplats (tre åt gången) och kontrollerar den efter laddning:

- **Kontrast:** WCAG 2.2, 4,5:1 för vanlig text och 3:1 för stor text, för upp till 400 textstycken per sida. Bakgrunden räknas ut genom de lager som verkligen ligger under texten, så att absolut placerade etiketter inte ger falsklarm. Text på bilder och övertoningar hoppas över, liksom emoji och symboler, visuellt dold skärmläsartext (1 px) och områden märkta `data-a11y-demo`. Det senare används där sidan medvetet visar besökarens egna färgprov, till exempel kontrasttabellen i regnbågsparningarna. Innehåll som ligger utanför en rullningsruta räknas mot rutans bakgrund.
- **Bilder utan `alt`**, knappar och länkar utan tillgängligt namn, samt formulärfält utan etikett (fält med `hidden`, som öppnas av en egen knapp, räknas inte).
- **Rubriker:** exakt en `h1` och inga överhoppade nivåer.
- **Övrigt:** `lang` på `html`, zoom som blockeras i viewport, dubbla `id` och `tabindex` större än 0.
- **Laddtid och storlek:** Navigation Timing och Resource Timing.

Varje sida får ett betyg (0–100) med exempel på problemen. Sidan visar också en sammanställning och en lista över de vanligaste problemen.

Första körningen gav följande för 118 sidor (cirka 78 s):

| Kontroll | Resultat |
|---|---|
| Snittbetyg | A (88) |
| Bilder utan alt | 0 |
| Knappar och länkar utan namn | 0 |
| Kontrastfel | 380, på 59 sidor |
| Sidor utan exakt en h1 | 59 |
| Sidor med fält utan etikett | 14 |
| Sidor som hindrar zoom | 4 |
| Snittladdtid lokalt | cirka 110 ms |

Efter rättningarna (alla sidor, kontrollerat i både mörkt och ljust tema med ett separat Playwright-skript):

| Kontroll | Före | Efter |
|---|---|---|
| Snittbetyg | A (88) | A+ (100) |
| Kontrastfel, mörkt tema | 235 på 32 sidor | 0 |
| Kontrastfel, ljust tema | 380 på 59 sidor | 0 |
| Sidor med fält utan etikett | 14 | 0 |
| Sidor utan exakt en h1 | 59 | 2 |
| Sidor med överhoppade rubriknivåer | 6 | 0 |
| Sidor som hindrar zoom | 4 | 0 |

De två sidorna med fler än en h1 är networkluki, som medvetet lämnas orörd, och markdown-editorn, där den andra h1:an är rubriken i användarens eget dokument i förhandsvisningen.
