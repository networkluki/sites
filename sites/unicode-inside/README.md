# Unicode inifrån

Visar vad text egentligen består av. Allt räknas i webbläsaren.

- **Längd på fyra sätt:**
  - grafem, alltså tecken så som de syns (`Intl.Segmenter`)
  - kodpunkter
  - UTF-16-enheter (`.length`)
  - UTF-8-byte (`TextEncoder`)
- **Tecken för tecken:**
  - Varje grafem visas med sina kodpunkter, UTF-8-byte och allmän kategori (`\p{gc=…}`).
  - Skriftsystemet visas när det inte är latin (`\p{Script=…}`).
  - Ett 70-tal specialtecken har egna namn, bland annat nollbreddstecken, riktningstecken, variantväljare, hudtoner, regionala bokstäver och taggtecken.
  - De första 300 tecknen visas.
- **Varningar:**
  - osynliga tecken (kategori Cf och några kända utfyllnadstecken)
  - tecken som vänder läsriktningen, där texten också visas i sin verkliga ordning
  - gömd text i taggtecken (U+E0020–E007E), utom i flaggor för delområden
  - ord som blandar alfabet, med hur de ser ut i latin
  - text som inte är NFC-normaliserad
  - ovanliga mellanslag
  - emoji som består av flera kodpunkter
- **Adresskollen:**
  - Webbläsarens URL-tolk gör om domänen till punycode.
  - Varje del av domänen kontrolleras för blandade alfabet och för tecken från andra alfabet som liknar latinska (cirka 50 kyrilliska, grekiska och armeniska tecken samt NFKC).
- **Verktyg:**
  - Ta bort osynliga tecken. Nollbreddssammanfogare och variantväljare i emoji behålls, liksom taggtecken i flaggor.
  - Normalisera till NFC.
  - Kopiera.
  - Göm ett meddelande i taggtecken, för att visa hur text kan smugglas förbi en människa men inte förbi ett program.
- **Exempel:** å på två sätt, en emoji-familj, en flagga och en hudton, osynliga tecken, en påhittad bankadress med ett kyrilliskt ”а”, ett baklänges filnamn och gömd text.

Listan över tecken som liknar latinska är kort och fångar bara de vanligaste knepen. Unicodes egen lista (confusables.txt) är mycket längre.
