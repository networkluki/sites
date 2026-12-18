# Rymdens tidslinje

Rymdutforskningen från de första raketerna till i dag (december 2026), på svenska och engelska.

- **126 händelser** i `data.js`, från Tsiolkovskijs raketekvation 1903 till Tianwen-2:s asteroidprov i december 2026.
  - De är grupperade i fem epoker, från "Drömmar och raketer" till "Den nya rymdåldern".
  - Varje händelse har datum och hur länge sedan den skedde, samt kategori, land eller aktör och en kort text.
  - Märkningar visar "★ Först", olyckor ("Till minne") och svenska händelser.
  - Vissa händelser har en länk till en relaterad sida på sajten, till exempel ISS-spåraren, solsystemet i 3D, vädret på Mars och exoplaneterna.
- **Sverige i rymden:**
  - Esrange (1966) och ESA (1975)
  - Viking (1986) och Odin (2001)
  - Christer Fuglesang (2006), MATS (2022), Esrange som rymdbas (2023) och Marcus Wandt (2024)
  - Artemis-avtalet (2024) och Försvarsmaktens första satellit (2026)
- **Filter:** sökning med markerade träffar, land eller aktör, fem kategorier, "Bara Sverige" och "Bara för första gången".
- **Årtionden:** en rad med årtionden som stannar under sidhuvudet. Den visar hur många händelser varje årtionde har och vilket du läser just nu.
- **Siffror högst upp** räknas fram från dagens datum:
  - år sedan Sputnik
  - dagar i följd med människor i rymden (sedan 2 november 2000)
  - år sedan någon gick på månen
  - 28 som har rest till månen, varav 12 har gått på den
- **Härnäst:** planerade händelser 2027–2031 enligt rymdorganisationerna.
- **Länkar till en händelse:** `#e-1969-07-20` hoppar till Apollo 11 och visar händelsen även om filtren döljer den.

## Källor

Händelserna fram till 2024 bygger på välkända uppgifter från NASA, ESA, Roskosmos, CNSA, JAXA, ISRO och Rymdstyrelsen.

Händelserna från 2025 och 2026, och de svenska datumen, kontrollerades mot källor i december 2026:
- Artemis II
- Romanteleskopet
- Starship flygning 14 och 15
- MMX
- Hera
- Voyager 1 en ljusdag bort
- BepiColombo
- Tianwen-2
- Sveriges militära satellit
- Artemis-avtalet
- MATS, Viking, Odin och Esrange

Källorna var pressmeddelanden från NASA, ESA, JAXA, DLR, SSC och Regeringskansliet samt nyhetsrapporter.

Chang'e 7 sköts upp till 2027 och är därför bara med under "Härnäst". Händelser som inte gick att bekräfta är inte med.

## Uppdatera

Lägg till en rad i `window.SPACE_EVENTS` i datumordning och ändra `window.SPACE_UPDATED`.

Fält:
- `d`: datum som `ÅÅÅÅ`, `ÅÅÅÅ-MM` eller `ÅÅÅÅ-MM-DD`
- `c`: kategori, en av `crew`, `robot`, `station`, `science` och `tech`
- `w`: land eller aktör, flera separeras med komma
- `f`: händelsen var först
- `x`: olycka
- `se`: svensk händelse
- `l`: relaterad sida på sajten
- `sv` och `en`: rubrik och text
