# Sverige just nu

Visar de senaste timvärdena från SMHI:s meteorologiska stationer på kommunkartan.

- **Mått:** temperatur (parameter 1), vind (4), byvind (21), nederbörd under en timme (7), luftfuktighet (6) och lufttryck (9). Data hämtas från `opendata-download-metobs.smhi.se` (`station-set/all/period/latest-hour`), uppdateras var tionde minut och visar 113–185 stationer beroende på mått.
- **Karta:** stationerna placeras med Lantmäteriets formler för Gauss–Krüger-projektionen (WGS84 → SWEREF 99 TM). Kommunkartan kommer från `../kommun-jamfor/map.js`, som nu också anger sina koordinatgränser (`b`).
- **Färger:** temperatur och lufttryck har en tvåsidig skala runt 0 °C respektive 1 013 hPa. Övriga mått har en enkelriktad skala.
- **Detaljer:** hovring visar station, värde, tid och höjd. Sidan visar också en översikt (antal, lägst, medel, högst) och de fem högsta och lägsta. Vid inzoomning syns värdena som text.

Källa: SMHI, öppna data (CC BY 4.0).
