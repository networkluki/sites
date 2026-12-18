# Skärmläsarsimulatorn

Klistra in HTML och se och hör hur en skärmläsare tolkar den.

- **Förhandsvisning:**
  - Koden visas i en ram med `sandbox="allow-same-origin"`, så skript inte kan köras och formulär inte kan skickas.
  - Innan koden tolkas döps alla `on…`-attribut om, och efteråt tas de bort tillsammans med `script`, `iframe`, `object`, `embed`, `base` och `link`. `javascript:`-adresser byts mot `#`.
  - Sidan minns att ett element hade en klickhanterare, så att falska knappar kan hittas.
- **Tillgänglighetsträd (förenklat):**
  - Roll räknas ut från taggen eller `role`.
  - Namnet följer ungefär accname-reglerna: `aria-labelledby`, `aria-label`, `label`, `alt`, `legend`, `caption`, innehåll och `title`. Platshållare och filnamn används som sista utväg och ger varningar.
  - Tillstånd: markerad, obligatorisk, inte tillgänglig, expanderad, nedtryckt, ogiltig, aktuell, värde och `aria-describedby`.
  - Dolt innehåll (`hidden`, `aria-hidden`, `display:none` och `visibility:hidden`) hoppas över.
- **Uppläsning:**
  - Sidan läses i ordning som i en skärmläsares läsläge, med landmärken, listor och tabeller (cellerna läses med sin kolumnrubrik).
  - Talet kommer från webbläsarens talsyntes. Finns ingen röst för språket visas bara texten.
  - Snabbtangenterna i listan fungerar som i NVDA: ↓ ↑, H, K, F, B och D. Skift går bakåt och mellanslag läser upp.
- **Flikar:** rubriker, landmärken, länkar, formulärfält, tabbordning (`tabindex` större än 0 kommer först) och problem.
- **Problem som hittas:**
  - bilder utan alt eller med meningslös alt
  - länkar och knappar utan namn
  - vaga länktexter
  - fält utan etikett eller med bara platshållare
  - klickbara element som inte är knappar
  - stor fet text som inte är rubrik
  - saknad eller flera `h1`
  - överhoppade rubriknivåer
  - saknad `main`
  - `tabindex` större än 0
  - fokuserbart innehåll som är dolt med `aria-hidden`
  - tabeller utan `th`
  - dubbla `id`
  - saknad `lang`
- **Exempel:** en krånglig kafésida, samma sida rättad, och ett formulär med tabell. Exemplen är på svenska eller engelska efter sidans språk, och bilderna (`logo.svg`, `bulle.svg` och `skicka.svg`) ligger i mappen.

Det här är en förenkling. Riktiga skärmläsare formulerar sig olika och har fler lägen, så sidan uppmanar till att prova NVDA eller VoiceOver.
