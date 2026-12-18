# XSS-labbet

Sex nivåer om cross-site scripting mot en avsiktligt sårbar låtsasapp, ”Smaklig”. Varje nivå visar den sårbara koden, ger tre ledtrådar och förklarar efteråt vilken sorts hål det var och hur det täpps till.

| Nivå | Hål | Exempel på lösning |
|---|---|---|
| 1. Sökrutan | reflekterad XSS via `innerHTML` | `<img src=x onerror=win()>` |
| 2. Gästboken | lagrad XSS. `<script>` via innerHTML körs inte, vilket nivån visar | `<img src=x onerror=win()>` |
| 3. Filtret | svartlista som bara tar bort `<script>` och `onerror` med små bokstäver | `<img src=x OnError=win()>` |
| 4. Attributet | `<` och `>` tas bort, men inte citattecken | `" onfocus="win()` och sedan klick i fältet |
| 5. Länken | HTML-escapad adress, men alla protokoll tillåts | `javascript:win()` och sedan klick på länken |
| 6. Adressfältet | DOM-baserad XSS från `location.search` | `namn=<img src=x onerror=win()>` |

## Säkerhet

- **Sandlådan:**
  - Appen (`lab.html` och `lab.js`) körs i en iframe med `sandbox="allow-scripts allow-forms"` och utan `allow-same-origin`.
  - Den får därför ett eget, ogenomskinligt ursprung och kommer inte åt sajten, kakor eller lagrad data.
  - Det enda som går tillbaka till sidan är ett meddelande (`postMessage`) när `win()` eller `alert()` körs. Huvudsidan godtar det bara från sin egen iframe och för den aktuella nivån.
- **Huvudsidans CSP:** sajtens vanliga regler gäller. Bara `lab.html` saknar CSP, med avsikt.
- **Den säkra versionen (`lab-safe.html`):**
  - Den använder samma `lab.js`, men skriver all text med `textContent` och DOM-egenskaper och tillåter bara `http:` och `https:` i länkar.
  - Den har en CSP utan `'unsafe-inline'`.
  - Efter varje klarad nivå kan man prova samma attack mot den.
- **Nivå 5:** Chromium kör inte `javascript:`-länkar i en sandlåda utan eget ursprung. Det enda som skulle få dem att fungera är `allow-same-origin`, och tillsammans med `allow-scripts` skulle labbet kunna ta sig ur sandlådan. Därför efterliknar den sårbara appen vad en vanlig sida gör när en sådan länk klickas. Det står också som kommentar i `lab.js`.

## Test

Ett Playwright-skript spelar igenom alla nivåer och kontrollerar att:
- varje exempel på lösning fungerar
- `<script>` via innerHTML inte körs på nivå 2
- filtret stoppar `onerror` med små bokstäver på nivå 3
- samma attacker inte gör något i den säkra versionen
- koden i labbet inte kommer åt huvudsidan

Framstegen sparas i `localStorage` (`xss:solved`) på huvudsidan, aldrig i labbet.
