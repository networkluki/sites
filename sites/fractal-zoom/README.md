# Fraktalzoomen

Zooma in i Mandelbrotmängden och Juliamängder. Allt räknas i webbläsaren.

- **Beräkning:**
  - Bildpunkterna räknas med 64-bitars flyttal i en pool av Web Workers (antal kärnor minus en, högst 8).
  - Bilden ritas i två steg: först grovt (6 × 6 bildpunkter i taget), sedan i full upplösning. Ingen bildpunkt ligger kvar i kön när en ny vy börjar.
  - Mandelbrots huvudkardioid och period 2-bubblan hoppas över direkt. En enkel periodicitetskontroll avbryter banor som har fastnat i en cykel.
  - Färgen kommer från ett mjukt (kontinuerligt) varvtal, n + 1 − log₂(ln|z|), med flyktgränsen |z|² > 65 536.
- **Antal varv** växer med zoomdjupet: (120 + 40·L + 25·L²) × detalj/3, där L = log₁₀(förstoring). Vid platsen ”Djup spiral” (förstoring 1,7 × 10¹⁰) behöver punkterna 1 069–3 568 varv, och gränsen blir 3 146.
- **Styrning:**
  - Klick zoomar in ×2. Skift- eller högerklick zoomar ut.
  - Dra för att flytta. Mushjulet zoomar kring markören, och två fingrar nyper.
  - Med tangentbordet flyttar pilarna, och + och − zoomar.
- **Mer:**
  - Juliamängden för mittpunkten.
  - Fem färgskalor, färgtäthet och detaljnivå. Färgbyte ritar om utan att räkna om.
  - Spara bilden som PNG, och kopiera en länk där vyn ligger i adressen (`#x=…&y=…&w=…`).
- **Gräns:** när en bildpunkt motsvarar mindre än ungefär 1,6 × 10⁻¹⁵ av koordinatens storlek visas en förklaring att decimalerna tar slut. På en vanlig skärm händer det ungefär vid förstoringen 10¹².

Platserna är vanliga utgångspunkter: hela mängden, sjöhästdalen, elefantdalen, minikopian på antennen vid −1,7549, och den välkända djupa punkten −0,743643887037158 + 0,131825904205312i.
