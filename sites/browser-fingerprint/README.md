# Vad avslöjar din webbläsare?

Visar vilket fingeravtryck webbläsaren lämnar, utan att något skickas eller sparas på en server.

- **22 egenskaper:**
  - webbläsare och system: User-Agent, Client Hints, språk och tidszon
  - skärm: storlek, pixeltäthet och färgdjup
  - hårdvara: processorkärnor, arbetsminne, pekskärm och grafikkort (WebGL)
  - avtryck: canvas och ljud (OfflineAudioContext), båda hashade med SHA-256
  - installerade typsnitt (60 testade genom att mäta textbredd)
  - antal kameror och mikrofoner (utan namn)
  - inställningar för tema och rörelse, DNT/GPC, kakor, lagringsutrymme, nätverkstyp, PDF-visare och avrundning i matematiska funktioner
- **Fingeravtryck:** SHA-256 av de stabila värdena. Det senaste id:t sparas bara i `localStorage`, för att visa om det ändras. I ett nytt webbläsarkontext, som motsvarar ett privat fönster, blev id:t detsamma i testet.
- **Unikhet:** grova schablonvärden i bitar per egenskap. Sidan förklarar att summan överskattar, eftersom egenskaperna hänger ihop, och nämner vad stora studier har funnit.
- **Tips:** Tor Browser, Mullvad Browser, Firefox `resistFingerprinting` och Brave.
