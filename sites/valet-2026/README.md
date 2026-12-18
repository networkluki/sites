# Valet 2026 på kartan

Riksdagsvalet 13 september 2026 per kommun, med slutligt resultat från Valmyndigheten (resultat.val.se). Datan får användas fritt med angiven källa.

- **Vyer:** största parti per kommun i partifärg, med antal kommuner där varje parti är störst. Varje partis andel visas från ljust till partifärg, och förändringen sedan 2022 i procentenheter med en tvåsidig skala.
- **Detaljer:** klicka på en kommun för alla partiers andel 2026, med 2022 som streck och förändringen bredvid. Utan vald kommun visas hela Sverige med valdeltagande och mandat (före och efter).
- **Topplistor:** de starkaste och svagaste kommunerna för valt parti, eller störst ökning och minskning.
- **Data:** `data.js` (54 kB) byggs med `scripts/val/build_val.py` från en fil per riksdagsvalkrets (`RD_<valkrets>_S.json`) och Valmyndighetens fil med valgeografin. Valmyndighetens server tillåter inte anrop direkt från andra webbplatser, och därför ligger datan på sajten.
- **Kontroll:**
  - Summan av giltiga röster i de 290 kommunerna är 6 767 429, exakt rikets total.
  - Mandaten summerar till 349.
  - Valdeltagandet var 84,89 %.
- **Karta:** kommungränserna kommer från SCB (`../kommun-jamfor/map.js`).
